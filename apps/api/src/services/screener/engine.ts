/**
 * Screener discovery engine. Data comes from an injected MarketSource, detection from the market index, and EVERY number
 * from the one Evaluation Engine (../evaluation/engine). Nothing here calculates profit on its own.
 */
import { evaluate, verdictOf, type Param, type Level } from '../evaluation/engine.js';
import { MarketIndex, type Candidate, type Quote } from './detector.js';
import { OpportunityStore } from './lifecycle.js';
import { qualityScore, sortOpps, type SortKey } from './ranking.js';
import { STABLE_QUOTES } from './normalize.js';
import { DEFAULT_SCREENER_SETTINGS, type ExchangeHealth, type Opportunity, type Overview, type ScreenerSettings } from './types.js';

export interface BookRead { asks: Level[]; bids: Level[]; ageSec: number | null }
export interface ExchangeMeta { id: string; name: string; enabled: boolean; ok: boolean; pingMs: number | null; lastOkAt: number | null; error: string | null; takerFeePct: number | null; withdrawalFeeUsd: number | null; errors: number }
export interface MarketRules { minQuote: number | null; minBase: number | null; active: boolean | null }
export interface MarketSource {
  snapshot(): Promise<{ quotes: Quote[]; exchanges: ExchangeMeta[]; fetchedAt: number; requests: number }>;
  book(exchange: string, symbol: string): Promise<BookRead | null>;
  rules(exchange: string, symbol: string): MarketRules | null;
  transferOpen(buyEx: string, sellEx: string, base: string): Promise<boolean | null>;
  requestCount(): number;
  feedStatus?(): { active: boolean; exchanges: string[]; symbols: number; synced: number; medianLatencyMs: number | null; reconnects: number };
}

const REQUIREMENT_PARAMS: Record<keyof ScreenerSettings['requirements'], string[]> = {
  netProfit: ['netProfit', 'minProfit'], netRoi: ['netRoi'], volume: ['volume'], depth: ['minDepth'], slippage: ['slippage'], impact: ['impact'], quoteAge: ['bookFresh'], fill: ['buyDepth', 'sellDepth', 'fillPct'],
};

export function cleanSettings(raw: unknown): ScreenerSettings {
  const d = DEFAULT_SCREENER_SETTINGS; const r: any = raw && typeof raw === 'object' ? raw : {};
  const num = (v: unknown, def: number, min: number, max: number) => { const n = Number(v); return Number.isFinite(n) && v !== '' && v !== null && n >= min && n <= max ? n : def; };
  const list = (v: unknown, re: RegExp) => (Array.isArray(v) ? Array.from(new Set(v.map((x) => String(x).trim()).filter((x) => re.test(x)))).slice(0, 50) : []);
  const req: any = { ...d.requirements };
  if (r.requirements && typeof r.requirements === 'object') for (const k of Object.keys(req)) if (r.requirements[k] === 'mandatory' || r.requirements[k] === 'preferred') req[k] = r.requirements[k];
  return {
    strategy: r.strategy === 'cross_transfer' ? 'cross_transfer' : 'cross_prefunded',
    capitalUsd: num(r.capitalUsd, d.capitalUsd, 10, 10_000_000), minNetProfitUsd: num(r.minNetProfitUsd, d.minNetProfitUsd, 0, 1e7), minNetRoiPct: num(r.minNetRoiPct, d.minNetRoiPct, 0, 1000),
    minVolumeUsd: num(r.minVolumeUsd, d.minVolumeUsd, 0, 1e12), minDepthUsd: num(r.minDepthUsd, d.minDepthUsd, 0, 1e12), maxSlippagePct: num(r.maxSlippagePct, d.maxSlippagePct, 0, 50),
    maxImpactPct: num(r.maxImpactPct, d.maxImpactPct, 0, 50), maxQuoteAgeSec: num(r.maxQuoteAgeSec, d.maxQuoteAgeSec, 1, 600), minFillPct: num(r.minFillPct, d.minFillPct, 1, 100),
    exchanges: list(r.exchanges, /^[a-z0-9_]{2,30}$/), assets: list(r.assets, /^[A-Za-z0-9]{1,20}$/).map((a) => a.toUpperCase()), requirements: req,
  };
}

export interface ScanOptions { maxEvaluations?: number; minTopSpreadPct?: number }
const key = (s: ScreenerSettings) => JSON.stringify(s);

export class ScreenerEngine {
  readonly store: OpportunityStore;
  private index = new MarketIndex();
  private lastOverview: Overview | null = null;
  private scans = 0;
  private lastScanKey = '';
  private inflight: Promise<void> | null = null;
  private lastScanAt = 0;
  private rejectedSeen = new Map<string, number>();
  constructor(private source: MarketSource, private now: () => number = Date.now, private minScanGapMs = 4000) {
    this.store = new OpportunityStore(now);
  }

  /** Scan at most once per gap; concurrent callers share one scan (no duplicate API work). */
  async refresh(settings: ScreenerSettings, opts: ScanOptions = {}): Promise<void> {
    const k = key(settings);
    if (this.inflight) return this.inflight;
    if (this.now() - this.lastScanAt < this.minScanGapMs && k === this.lastScanKey) return;
    this.inflight = this.scan(settings, opts).finally(() => { this.inflight = null; this.lastScanAt = this.now(); this.lastScanKey = k; });
    return this.inflight;
  }

  async scan(settings: ScreenerSettings, opts: ScanOptions = {}): Promise<void> {
    const t0 = this.now();
    const reqBefore = this.source.requestCount();
    const snap = await this.source.snapshot();
    const tMarket = this.now();
    const meta = new Map(snap.exchanges.map((e) => [e.id, e]));
    this.lastQuotes.clear();
    for (const q of snap.quotes) { const m = /^([A-Z0-9]+)\/USDT$/.exec(q.symbol); if (m && !this.lastQuotes.has(m[1])) this.lastQuotes.set(m[1], (q.bid + q.ask) / 2); }
    const down = new Set(snap.exchanges.filter((e) => e.enabled && !e.ok).map((e) => e.id));

    this.index.build(snap.quotes.filter((q) => !down.has(q.exchange)), { exchanges: settings.exchanges, assets: settings.assets, now: snap.fetchedAt, maxAgeMs: Math.max(settings.maxQuoteAgeSec * 1000 * 6, 60_000) });
    const cands = this.index.candidates(opts.minTopSpreadPct ?? 0);
    const tDetect = this.now();

    // Previously qualified opportunities are re-evaluated first, then the widest remaining gaps; the rest are MONITORING.
    const budget = opts.maxEvaluations ?? 40;
    const prior = new Set(this.store.all().filter((o) => o.state === 'QUALIFIED' || o.state === 'CONDITIONAL').map((o) => o.id));
    const ordered = [...cands].sort((a, b) => Number(prior.has(this.idOf(b, settings))) - Number(prior.has(this.idOf(a, settings))) || b.topSpreadPct - a.topSpreadPct);
    const toEval = ordered.slice(0, budget);
    const rest = ordered.slice(budget);

    for (const c of rest) {
      const { opp } = this.store.upsert(this.idOf(c, settings), () => this.blank(c, settings));
      this.store.transition(opp, 'MONITORING', 'detected; waiting for an evaluation slot (rate-limit aware)');
    }
    let evalMs = 0;
    for (const c of toEval) {
      const id = this.idOf(c, settings);
      const { opp } = this.store.upsert(id, () => this.blank(c, settings));
      this.store.transition(opp, 'EVALUATING', 'evaluating on live order books');
      const te = this.now();
      await this.evaluateOne(opp, c, settings, meta, snap.fetchedAt);
      evalMs += this.now() - te;
    }
    this.store.sweep(down);
    const tEnd = this.now();
    this.scans++;
    this.lastOverview = this.makeOverview(snap, meta, cands.length, { marketDataMs: Math.max(0, tMarket - t0), detectionMs: tDetect - tMarket, evaluationMs: toEval.length ? Math.round(evalMs / toEval.length) : null, endToEndMs: tEnd - t0 }, this.source.requestCount() - reqBefore);
  }

  private idOf(c: Candidate, s: ScreenerSettings) { return `${c.buy.exchange}>${c.sell.exchange}:${c.key}:${s.strategy}`; }
  private blank(c: Candidate, s: ScreenerSettings): Opportunity {
    const t = this.now();
    return { id: this.idOf(c, s), asset: c.base, pair: c.key, buyExchange: c.buy.exchange, sellExchange: c.sell.exchange, strategy: s.strategy, state: 'DETECTED', detectedAt: t, updatedAt: t, lastSeenAt: t, expirationReason: null,
      verdict: null, netProfitUsd: null, netRoiPct: null, grossSpreadPct: c.topSpreadPct, executableSpreadPct: null, breakEvenSpreadPct: null, buyPrice: null, sellPrice: null,
      maxProfitableUsd: null, optimalUsd: null, recommendedUsd: null, availableUsd: null, fillPct: null, slippagePct: null, impactPct: null, volumeUsd: null, depthUsd: null, quoteAgeSec: null,
      quality: null, passed: [], failed: [], warnings: [], reasons: [], suggestions: [], history: [] };
  }

  private async evaluateOne(o: Opportunity, c: Candidate, s: ScreenerSettings, meta: Map<string, ExchangeMeta>, fetchedAt: number) {
    const bm = meta.get(c.buy.exchange), sm = meta.get(c.sell.exchange);
    const reject = (reason: string, why: string[] = [reason]) => {
      o.verdict = 'NOT FAVOURABLE'; o.reasons = why; o.quality = qualityScore({ netProfitUsd: 0, netRoiPct: 0, fillPct: 0, depthUsd: null, capitalUsd: s.capitalUsd, slippagePct: 0, maxSlippagePct: s.maxSlippagePct, quoteAgeSec: null, maxQuoteAgeSec: s.maxQuoteAgeSec, volumeUsd: null, volatilityPct: null, exchangesHealthy: false, exchangeErrors: 0 }, false);
      this.store.transition(o, 'REJECTED', reason);
    };
    if (c.suspect) return reject('Prices differ too much: probably two different assets sharing the ticker, or a dead book', [`${c.base} on ${c.buy.exchange} and ${c.sell.exchange} differ by more than 25%. This is treated as a symbol mismatch, not an opportunity.`]);
    const quoteUsd = STABLE_QUOTES.has(c.quote) ? 1 : this.quoteUsdFromIndex(c.quote);
    if (!(quoteUsd > 0)) return reject(`Cannot price ${c.quote} in USD`);
    const [bb, sb] = await Promise.all([this.source.book(c.buy.exchange, c.key), this.source.book(c.sell.exchange, c.key)]);
    const brules = this.source.rules(c.buy.exchange, c.key), srules = this.source.rules(c.sell.exchange, c.key);
    const transferOpen = s.strategy === 'cross_transfer' ? await this.source.transferOpen(c.buy.exchange, c.sell.exchange, c.base) : null;
    const vol = (q: Quote) => (q.quoteVolume > 0 ? q.quoteVolume * quoteUsd : null);
    const range = (q: Quote) => (q.high && q.low && q.last ? ((q.high - q.low) / q.last) * 100 : null);
    const rb = range(c.buy), rs = range(c.sell);
    const ev = evaluate({
      pair: c.key, buyExchange: bm?.name || c.buy.exchange, sellExchange: sm?.name || c.sell.exchange, asks: bb?.asks ?? [], bids: sb?.bids ?? [], quoteUsd, capitalUsd: s.capitalUsd,
      mode: s.strategy === 'cross_transfer' ? 'transfer' : 'prefunded',
      buyFeePct: bm?.takerFeePct ?? null, sellFeePct: sm?.takerFeePct ?? null, transferFeeUsd: bm?.withdrawalFeeUsd ?? null, transferAvailable: transferOpen,
      buyBookAgeSec: bb?.ageSec ?? null, sellBookAgeSec: sb?.ageSec ?? null, quotedPriceAgeSec: Math.max(0, (this.now() - fetchedAt) / 1000),
      buyConnected: Boolean(bb && bm?.ok), sellConnected: Boolean(sb && sm?.ok), pairValid: true,
      volumeBuyUsd: vol(c.buy), volumeSellUsd: vol(c.sell),
      minOrderQuoteBuy: brules?.minQuote ?? null, minOrderQuoteSell: srules?.minQuote ?? null, minOrderBaseBuy: brules?.minBase ?? null, minOrderBaseSell: srules?.minBase ?? null,
      buyTradable: brules?.active ?? null, sellTradable: srules?.active ?? null, volatilityPct: rb == null && rs == null ? null : Math.max(rb ?? 0, rs ?? 0),
      config: { minNetProfitUsd: s.minNetProfitUsd, minNetRoiPct: s.minNetRoiPct, maxSlippagePct: s.maxSlippagePct, maxImpactPct: s.maxImpactPct, minFillPct: s.minFillPct, maxBookAgeSec: s.maxQuoteAgeSec, minVolumeUsd: s.minVolumeUsd > 0 ? s.minVolumeUsd : null, maxCapitalUsd: s.capitalUsd },
    });
    // order-book depth the user can require (the thinner side, in USD)
    const q = quoteUsd;
    const askDepth = (bb?.asks ?? []).reduce((a, [p, x]) => a + p * x, 0) * q, bidDepth = (sb?.bids ?? []).reduce((a, [p, x]) => a + p * x, 0) * q;
    const depthUsd = bb && sb ? Math.min(askDepth, bidDepth) : null;
    const params: Param[] = [...ev.params];
    params.push({ id: 'minDepth', group: 'LIQUIDITY', name: 'Minimum order-book depth', mandatory: true,
      status: depthUsd == null ? 'UNKNOWN' : depthUsd >= s.minDepthUsd ? 'PASS' : 'FAIL', actual: depthUsd == null ? 'unknown' : `$${Math.round(depthUsd).toLocaleString()}`, required: `≥ $${Math.round(s.minDepthUsd).toLocaleString()}`,
      difference: depthUsd == null ? '—' : `$${Math.round(depthUsd - s.minDepthUsd).toLocaleString()}`, reason: 'The thinner order book holds less than the depth you require.', action: 'Choose a deeper market or lower the minimum depth.' });
    for (const [req, ids] of Object.entries(REQUIREMENT_PARAMS) as [keyof ScreenerSettings['requirements'], string[]][]) for (const p of params) if (ids.includes(p.id)) p.mandatory = s.requirements[req] === 'mandatory';
    const v = verdictOf(params, `$${ev.selected.netProfitUsd.toFixed(2)} (${ev.selected.netRoiPct.toFixed(2)}%)`);
    const sel = ev.selected;
    const slip = Math.max(sel.buySlippagePct, sel.sellSlippagePct), impact = Math.max(sel.buyImpactPct, sel.sellImpactPct);
    o.verdict = v.verdict; o.netProfitUsd = sel.netProfitUsd; o.netRoiPct = sel.netRoiPct; o.grossSpreadPct = sel.grossSpreadPct; o.executableSpreadPct = sel.executableSpreadPct; o.breakEvenSpreadPct = sel.breakEvenSpreadPct;
    o.buyPrice = sel.avgBuy || null; o.sellPrice = sel.avgSell || null; o.maxProfitableUsd = ev.sizes.maxProfitableUsd; o.optimalUsd = ev.sizes.optimalUsd; o.recommendedUsd = ev.sizes.recommendedUsd;
    o.availableUsd = depthUsd; o.depthUsd = depthUsd; o.fillPct = sel.fillPct; o.slippagePct = slip; o.impactPct = impact;
    o.volumeUsd = (() => { const a = vol(c.buy), b = vol(c.sell); return a != null && b != null ? Math.min(a, b) : null; })();
    o.quoteAgeSec = bb?.ageSec != null && sb?.ageSec != null ? Math.max(bb.ageSec, sb.ageSec) : null;
    o.passed = params.filter((p) => p.status === 'PASS').map((p) => p.name);
    o.failed = params.filter((p) => p.status === 'FAIL' || (p.status === 'UNKNOWN' && p.mandatory));
    o.warnings = params.filter((p) => p.status === 'WARNING' || (!p.mandatory && (p.status === 'FAIL' || p.status === 'UNKNOWN')));
    o.reasons = v.verdict === 'FAVOURABLE' ? [] : [v.verdictReason, ...ev.whyFailed];
    o.suggestions = [...new Set([...o.failed, ...o.warnings].map((p) => p.action).filter(Boolean))].slice(0, 6);
    if (ev.alternative) o.suggestions.unshift(`Try $${ev.alternative.investmentUsd.toLocaleString()}: ${ev.alternative.why}`);
    const health = (e?: ExchangeMeta) => (e && e.ok ? e.errors : 99);
    const rankable = v.verdict === 'FAVOURABLE' || v.verdict === 'CONDITIONAL';
    o.quality = qualityScore({ netProfitUsd: sel.netProfitUsd, netRoiPct: sel.netRoiPct, fillPct: sel.fillPct, depthUsd, capitalUsd: s.capitalUsd, slippagePct: slip, maxSlippagePct: s.maxSlippagePct, quoteAgeSec: o.quoteAgeSec, maxQuoteAgeSec: s.maxQuoteAgeSec, volumeUsd: o.volumeUsd, volatilityPct: rb == null && rs == null ? null : Math.max(rb ?? 0, rs ?? 0), exchangesHealthy: Boolean(bm?.ok && sm?.ok), exchangeErrors: Math.min(4, Math.max(health(bm) === 99 ? 0 : health(bm), health(sm) === 99 ? 0 : health(sm))) }, rankable);
    o.expirationReason = null;
    const to = v.verdict === 'FAVOURABLE' ? 'QUALIFIED' : v.verdict === 'CONDITIONAL' ? 'CONDITIONAL' : 'REJECTED';
    this.store.transition(o, to, v.verdictReason);
  }
  private quoteUsdFromIndex(quote: string): number { return this.lastQuotes.get(quote) ?? 0; }
  private lastQuotes = new Map<string, number>();

  private makeOverview(snap: { exchanges: ExchangeMeta[]; fetchedAt: number }, meta: Map<string, ExchangeMeta>, candidates: number, lat: { marketDataMs: number; detectionMs: number; evaluationMs: number | null; endToEndMs: number }, requests: number): Overview {
    const feed = this.source.feedStatus?.();
    const all = this.store.all();
    const count = (st: string) => all.filter((o) => o.state === st).length;
    const ex: ExchangeHealth[] = snap.exchanges.filter((e) => e.enabled).map((e) => ({ id: e.id, name: e.name, status: e.ok ? 'connected' : 'error', restLatencyMs: e.pingMs, lastOkAt: e.lastOkAt, error: e.error, pairs: 0 }));
    const pings = ex.map((e) => e.restLatencyMs).filter((x): x is number => x != null);
    return {
      mode: feed?.active ? 'REST + WebSocket' : 'REST polling',
      websocket: feed?.active
        ? { active: true, note: `Live depth stream connected for ${feed.exchanges.join(', ')} (${feed.synced}/${feed.symbols} books synced, ${feed.medianLatencyMs != null ? `measured event latency ${feed.medianLatencyMs} ms` : 'latency not yet measured'}, ${feed.reconnects} reconnects). All other exchanges use REST polling.`, exchanges: feed.exchanges, medianLatencyMs: feed.medianLatencyMs }
        : { active: false, note: 'Native exchange WebSocket feeds are not connected on this host. Figures below are measured REST polling times, not WebSocket latency.' },
      exchanges: ex, connected: ex.filter((e) => e.status === 'connected').length, failing: ex.filter((e) => e.status === 'error').length,
      pairsMonitored: this.index.pairsMonitored, crossListedPairs: this.index.crossListed, candidates,
      detected: all.length, qualified: count('QUALIFIED'), conditional: count('CONDITIONAL'), rejected: count('REJECTED'), expired: count('EXPIRED') + count('UNAVAILABLE'),
      latency: { marketDataMs: pings.length ? Math.round(pings.reduce((a, b) => a + b, 0) / pings.length) : null, detectionMs: lat.detectionMs, evaluationMs: lat.evaluationMs, endToEndMs: lat.endToEndMs, marketDataAgeSec: Math.max(0, Math.round((this.now() - snap.fetchedAt) / 100) / 10) },
      apiRequests: { lastScan: requests, total: this.source.requestCount() }, lastSyncAt: snap.fetchedAt ? new Date(snap.fetchedAt).toISOString() : null, scans: this.scans,
    };
  }

  view(sort: SortKey = 'quality', filter?: { state?: string }) {
    let list = this.store.all();
    if (filter?.state) list = list.filter((o) => o.state === filter.state);
    return { overview: this.lastOverview, opportunities: sortOpps(list, sort) };
  }
  get(id: string) { return this.store.get(id); }
}
