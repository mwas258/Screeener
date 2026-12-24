import test from 'node:test';
import assert from 'node:assert/strict';
import { ScreenerEngine, cleanSettings, type MarketSource, type ExchangeMeta, type BookRead } from '../apps/api/src/services/screener/engine.js';
import { DEFAULT_SCREENER_SETTINGS } from '../apps/api/src/services/screener/types.js';
import { normalizeSymbol, identitySuspect, commonNetwork } from '../apps/api/src/services/screener/normalize.js';
import { MarketIndex, type Quote } from '../apps/api/src/services/screener/detector.js';
import { qualityScore, sortOpps } from '../apps/api/src/services/screener/ranking.js';
import { OpportunityStore, EXPIRE_AFTER_MS } from '../apps/api/src/services/screener/lifecycle.js';
import { Backoff, OrderBookSync, ConnectionHealth, RateLimiter, BoundedQueue } from '../apps/api/src/services/screener/ws-primitives.js';

// ---- TEST FIXTURES ONLY: deterministic order books used to exercise the engine. They are never served by the API. ----
const ladder = (p: number, step: number, n: number, amt: number): [number, number][] => Array.from({ length: n }, (_, i) => [p + step * i, amt]);
const clock = { t: 1_700_000_000_000 };
const NOW = () => clock.t;
const ex = (id: string, over: Partial<ExchangeMeta> = {}): ExchangeMeta => ({ id, name: id.toUpperCase(), enabled: true, ok: true, pingMs: 120, lastOkAt: clock.t, error: null, takerFeePct: 0.1, withdrawalFeeUsd: 2, errors: 0, ...over });
const q = (exchange: string, symbol: string, bid: number, ask: number, over: Partial<Quote> = {}): Quote => ({ exchange, symbol, bid, ask, quoteVolume: 5e6, high: bid * 1.02, low: bid * 0.98, last: bid, ts: clock.t, ...over });

function source(quotes: Quote[], books: Record<string, BookRead | null>, exchanges: ExchangeMeta[] = [ex('binance'), ex('bybit'), ex('okx')], rules = { minQuote: 5, minBase: 0.0001, active: true as boolean | null }): MarketSource & { reqs: number } {
  const s: any = {
    reqs: 0,
    async snapshot() { return { quotes, exchanges, fetchedAt: clock.t, requests: 0 }; },
    async book(e: string, sym: string) { s.reqs++; return books[`${e}|${sym}`] ?? null; },
    rules() { return rules; },
    async transferOpen() { return null; },
    requestCount() { return s.reqs; },
  };
  return s;
}
const good = (): { quotes: Quote[]; books: Record<string, BookRead> } => ({
  quotes: [q('binance', 'BTC/USDT', 99.9, 100), q('bybit', 'BTC/USDT', 101.5, 101.6)],
  books: { 'binance|BTC/USDT': { asks: ladder(100, 0.02, 300, 50), bids: ladder(99.9, -0.02, 300, 50), ageSec: 0.4 }, 'bybit|BTC/USDT': { asks: ladder(101.6, 0.02, 300, 50), bids: ladder(101.5, -0.02, 300, 50), ageSec: 0.5 } },
});
const settings = (o: any = {}) => cleanSettings({ ...DEFAULT_SCREENER_SETTINGS, ...o });
const run = async (src: MarketSource, s = settings()) => { const e = new ScreenerEngine(src, NOW, 0); await e.scan(s); return e; };

test('a real positive executable spread is QUALIFIED with measured (not hardcoded) timings and request counts', async () => {
  const g = good(); const src = source(g.quotes, g.books);
  const e = await run(src);
  const o = e.view().opportunities[0];
  assert.equal(o.state, 'QUALIFIED'); assert.equal(o.buyExchange, 'binance'); assert.equal(o.sellExchange, 'bybit');
  assert.ok(o.netProfitUsd! > 5); assert.ok(o.quality!.score > 0); assert.ok(o.recommendedUsd! > 0);
  const ov = e.view().overview!;
  assert.equal(ov.mode, 'REST polling'); assert.equal(ov.websocket.active, false);
  assert.ok(ov.latency.endToEndMs! >= 0); assert.equal(ov.apiRequests.lastScan, 2); assert.equal(ov.qualified, 1);
});

test('negative net profit (spread below fees) is REJECTED and never ranked', async () => {
  const g = good(); g.quotes = [q('binance', 'BTC/USDT', 99.9, 100), q('bybit', 'BTC/USDT', 100.1, 100.2)];
  g.books['binance|BTC/USDT'] = { asks: ladder(100, 0.01, 300, 50), bids: ladder(99.9, -0.01, 300, 50), ageSec: 0.3 };
  g.books['bybit|BTC/USDT'] = { asks: ladder(100.2, 0.01, 300, 50), bids: ladder(100.1, -0.01, 300, 50), ageSec: 0.3 };
  const o = (await run(source(g.quotes, g.books))).view().opportunities[0];
  assert.equal(o.state, 'REJECTED'); assert.equal(o.quality!.score, 0); assert.ok(o.netProfitUsd! < 0); assert.ok(o.reasons.length > 0);
});

test('stale order books are rejected', async () => {
  const g = good(); g.books['binance|BTC/USDT'].ageSec = 40;
  const o = (await run(source(g.quotes, g.books))).view().opportunities[0];
  assert.equal(o.state, 'REJECTED'); assert.ok(o.failed.some((p) => p.id === 'bookFresh'));
});

test('insufficient liquidity and high slippage are caught', async () => {
  const g = good(); g.books['bybit|BTC/USDT'] = { asks: ladder(101.6, 0.02, 3, 1), bids: [[101.5, 0.5], [101.4, 0.5]], ageSec: 0.3 };
  const o = (await run(source(g.quotes, g.books))).view().opportunities[0];
  assert.equal(o.state, 'REJECTED'); assert.ok(o.failed.some((p) => ['sellDepth', 'fillPct'].includes(p.id)));
  const g2 = good(); g2.books['binance|BTC/USDT'] = { asks: [[100, 3], [101.2, 5], [103, 900]], bids: ladder(99.9, -0.02, 50, 50), ageSec: 0.3 };
  const o2 = (await run(source(g2.quotes, g2.books))).view().opportunities[0];
  assert.ok(o2.slippagePct! > 0.3);
});

test('different exchange fees change the result', async () => {
  const g = good();
  const cheap = (await run(source(g.quotes, g.books, [ex('binance', { takerFeePct: 0.05 }), ex('bybit', { takerFeePct: 0.05 })]))).view().opportunities[0];
  const dear = (await run(source(g.quotes, g.books, [ex('binance', { takerFeePct: 0.6 }), ex('bybit', { takerFeePct: 0.6 })]))).view().opportunities[0];
  assert.ok(cheap.netProfitUsd! > dear.netProfitUsd! + 8);
});

test('missing fee or missing book data is never a pass: INSUFFICIENT DATA / not qualified', async () => {
  const g = good();
  const noFee = (await run(source(g.quotes, g.books, [ex('binance', { takerFeePct: null }), ex('bybit')]))).view().opportunities[0];
  assert.notEqual(noFee.state, 'QUALIFIED'); assert.equal(noFee.verdict, 'INSUFFICIENT DATA');
  const noBook = (await run(source(g.quotes, { 'bybit|BTC/USDT': g.books['bybit|BTC/USDT'] }))).view().opportunities[0];
  assert.equal(noBook.state, 'REJECTED'); assert.ok(noBook.failed.some((p) => p.id === 'connectivity'));
});

test('exchange outage: opportunities on that exchange become UNAVAILABLE and leave the qualified list', async () => {
  const g = good(); const e = new ScreenerEngine(source(g.quotes, g.books), NOW, 0); await e.scan(settings());
  assert.equal(e.view().overview!.qualified, 1);
  const e2 = source(g.quotes, g.books, [ex('binance'), ex('bybit', { ok: false, error: 'timeout' }), ex('okx')]);
  (e as any).source = e2; await e.scan(settings());
  assert.equal(e.view().opportunities[0].state, 'UNAVAILABLE'); assert.equal(e.view().overview!.qualified, 0); assert.equal(e.view().overview!.failing, 1);
});

test('opportunities expire when the gap closes, keep a transition history, and are never left qualified', async () => {
  const g = good(); const e = new ScreenerEngine(source(g.quotes, g.books), NOW, 0); await e.scan(settings());
  const id = e.view().opportunities[0].id;
  (e as any).source = source([q('binance', 'BTC/USDT', 99.9, 100), q('bybit', 'BTC/USDT', 99.95, 100.05)], g.books);
  clock.t += EXPIRE_AFTER_MS + 1000; await e.scan(settings());
  const o = e.get(id)!; assert.equal(o.state, 'EXPIRED'); assert.ok(o.expirationReason);
  assert.deepEqual(o.history.map((h) => h.to).slice(0, 3), ['DETECTED', 'EVALUATING', 'QUALIFIED']); assert.equal(e.view().overview!.qualified, 0);
});

test('duplicates: the same opportunity seen twice is one record', async () => {
  const g = good(); const e = new ScreenerEngine(source(g.quotes, g.books), NOW, 0);
  await e.scan(settings()); await e.scan(settings());
  assert.equal(e.store.size, 1);
});

test('symbol mapping: aliases, futures, leveraged tokens and look-alike tickers', async () => {
  assert.equal(normalizeSymbol('XBT/USDT')!.key, 'BTC/USDT');
  assert.equal(normalizeSymbol('BTC/USDT:USDT'), null); assert.equal(normalizeSymbol('BTCUSDT'), null); assert.equal(normalizeSymbol('ETHUP/USDT'), null);
  assert.equal(identitySuspect(100, 160), true); assert.equal(identitySuspect(100, 101), false);
  assert.equal(commonNetwork(['TRC20'], ['BEP20']), false); assert.equal(commonNetwork(null, ['BEP20']), null);
  const g = good(); g.quotes = [q('binance', 'ABC/USDT', 0.99, 1), q('bybit', 'ABC/USDT', 1.9, 1.95)]; // same ticker, different asset
  const o = (await run(source(g.quotes, g.books))).view().opportunities[0];
  assert.equal(o.state, 'REJECTED'); assert.match(o.reasons[0], /different assets|symbol mismatch/i);
});

test('market index: only compatible same-pair quotes are compared, crossed and stale quotes are excluded', () => {
  const idx = new MarketIndex();
  idx.build([q('a', 'BTC/USDT', 100, 101), q('b', 'BTC/USDT', 102, 103), q('b', 'ETH/USDT', 10, 11), q('c', 'BTC/USDC', 105, 106), q('a', 'BTC/USDT', 5, 4, { exchange: 'x' }), q('d', 'BTC/USDT', 110, 111, { ts: clock.t - 10 * 60_000 })], { now: clock.t, maxAgeMs: 60_000 });
  const c = idx.candidates();
  assert.equal(c.length, 1); assert.equal(c[0].buy.exchange, 'a'); assert.equal(c[0].sell.exchange, 'b'); assert.ok(c.every((x) => x.key === 'BTC/USDT'));
});

test('ranking: a huge gross spread does not outrank a better net result; qualified before conditional; rejected score 0', () => {
  const base = { state: 'QUALIFIED', detectedAt: 1, depthUsd: 1e5, slippagePct: 0.05 };
  const mk = (id: string, state: string, net: number, score: number, gross: number) => ({ id, ...base, state, netProfitUsd: net, netRoiPct: net / 100, quality: { score, factors: [], rankable: true }, grossSpreadPct: gross });
  const list = [mk('bigGross', 'CONDITIONAL', 5, 40, 12), mk('best', 'QUALIFIED', 40, 80, 0.5), mk('rej', 'REJECTED', -3, 0, 20), mk('ok', 'QUALIFIED', 10, 55, 0.8)];
  assert.deepEqual(sortOpps(list as any, 'quality').map((x: any) => x.id), ['best', 'ok', 'bigGross', 'rej']);
  assert.deepEqual(sortOpps(list as any, 'netProfit').map((x: any) => x.id), ['best', 'ok', 'bigGross', 'rej']);
  const ranked = qualityScore({ netProfitUsd: 50, netRoiPct: 1, fillPct: 100, depthUsd: 1e6, capitalUsd: 1000, slippagePct: 0, maxSlippagePct: 0.3, quoteAgeSec: 0, maxQuoteAgeSec: 10, volumeUsd: 1e7, volatilityPct: 0, exchangesHealthy: true, exchangeErrors: 0 }, true);
  assert.ok(ranked.score >= 85); assert.equal(Math.round(ranked.factors.reduce((a, f) => a + f.weight, 0)), 100);
  assert.equal(qualityScore({ ...{ netProfitUsd: 50, netRoiPct: 1, fillPct: 100, depthUsd: 1e6, capitalUsd: 1000, slippagePct: 0, maxSlippagePct: 0.3, quoteAgeSec: 0, maxQuoteAgeSec: 10, volumeUsd: 1e7, volatilityPct: 0, exchangesHealthy: true, exchangeErrors: 0 } }, false).score, 0);
  assert.ok(qualityScore({ netProfitUsd: 5, netRoiPct: 0.1, fillPct: 100, depthUsd: null, capitalUsd: 1000, slippagePct: 0.1, maxSlippagePct: 0.3, quoteAgeSec: null, maxQuoteAgeSec: 10, volumeUsd: null, volatilityPct: null, exchangesHealthy: true, exchangeErrors: 0 }, true).factors.filter((f) => f.score === 0).length >= 3, 'unknown factors earn no credit');
});

test('requirements: a preferred failure only warns (CONDITIONAL); a mandatory failure rejects; unknown volume is not a pass', async () => {
  const g = good();
  const thin = (await run(source(g.quotes, g.books), settings({ minDepthUsd: 1e9 }))).view().opportunities[0];       // depth is preferred by default
  assert.equal(thin.state, 'CONDITIONAL'); assert.ok(thin.warnings.some((p) => p.id === 'minDepth'));
  const strict = (await run(source(g.quotes, g.books), settings({ minDepthUsd: 1e9, requirements: { depth: 'mandatory' } }))).view().opportunities[0];
  assert.equal(strict.state, 'REJECTED');
  const noVol = good(); noVol.quotes = noVol.quotes.map((x) => ({ ...x, quoteVolume: 0 }));
  const u = (await run(source(noVol.quotes, noVol.books))).view().opportunities[0];
  assert.notEqual(u.state, 'QUALIFIED'); assert.equal(u.verdict, 'INSUFFICIENT DATA');
});

test('volatility: very volatile pairs get a warning, not a silent pass', async () => {
  const g = good(); g.quotes = g.quotes.map((x) => ({ ...x, high: x.bid * 1.3, low: x.bid * 0.8 }));
  const o = (await run(source(g.quotes, g.books))).view().opportunities[0];
  assert.ok(o.warnings.some((p) => p.id === 'volatility') || o.failed.some((p) => p.id === 'volatility'));
  assert.notEqual(o.state, 'QUALIFIED');
});

test('evaluation budget: extra candidates are MONITORING (not silently dropped) and do not cost API requests', async () => {
  const quotes: Quote[] = [], books: Record<string, BookRead> = {};
  for (let i = 0; i < 6; i++) { const sym = `C${i}/USDT`; quotes.push(q('binance', sym, 99.9, 100), q('bybit', sym, 101 + i * 0.1, 101.2 + i * 0.1)); books[`binance|${sym}`] = { asks: ladder(100, 0.02, 100, 50), bids: ladder(99.9, -0.02, 100, 50), ageSec: 0.3 }; books[`bybit|${sym}`] = { asks: ladder(101.2, 0.02, 100, 50), bids: ladder(101 + i * 0.1, -0.02, 100, 50), ageSec: 0.3 }; }
  const src = source(quotes, books); const e = new ScreenerEngine(src, NOW, 0); await e.scan(settings(), { maxEvaluations: 2 });
  const states = e.view().opportunities.map((o) => o.state);
  assert.equal(states.filter((s) => s === 'MONITORING').length, 4); assert.equal(src.reqs, 4); // 2 evaluations x 2 books
});

test('settings are validated; bad values fall back to safe defaults', () => {
  const s = cleanSettings({ capitalUsd: -5, minNetProfitUsd: 'x', exchanges: ['binance', '<script>'], assets: ['btc', ''], strategy: 'weird', requirements: { volume: 'preferred', netProfit: 'nope' } });
  assert.equal(s.capitalUsd, 1000); assert.equal(s.minNetProfitUsd, 1); assert.deepEqual(s.exchanges, ['binance']); assert.deepEqual(s.assets, ['BTC']);
  assert.equal(s.strategy, 'cross_prefunded'); assert.equal(s.requirements.volume, 'preferred'); assert.equal(s.requirements.netProfit, 'mandatory');
});

test('transfer strategy: unknown wallet status blocks qualification', async () => {
  const g = good();
  const o = (await run(source(g.quotes, g.books), settings({ strategy: 'cross_transfer' }))).view().opportunities[0];
  assert.notEqual(o.state, 'QUALIFIED'); assert.equal(o.verdict, 'INSUFFICIENT DATA');
});

// ---------------- WebSocket building blocks ----------------
test('order-book sync: snapshot + updates, duplicates ignored, out-of-sequence update forces a resync', () => {
  const b = new OrderBookSync(1000, NOW);
  assert.equal(b.applyUpdate(11, 12, [[100, 1]], []), 'needs_snapshot'); // buffered before snapshot
  b.applySnapshot(10, [[99, 5], [98, 5]], [[101, 5], [102, 5]]);
  assert.equal(b.synced, true); assert.equal(b.lastUpdateId, 12); assert.equal(b.top()!.bids[0][0], 100); // buffered update applied after snapshot
  assert.equal(b.applyUpdate(13, 13, [[100, 0]], []), 'applied'); assert.equal(b.top()!.bids[0][0], 99);
  assert.equal(b.applyUpdate(13, 13, [[99, 9]], []), 'duplicate'); assert.equal(b.duplicates, 1);
  assert.equal(b.applyUpdate(5, 6, [], []), 'stale');
  assert.equal(b.applyUpdate(20, 21, [[99, 1]], []), 'gap'); assert.equal(b.synced, false); assert.equal(b.top(), null); assert.equal(b.gaps, 1);
  b.applySnapshot(25, [[99, 5]], [[101, 5]]); assert.equal(b.synced, true);
});
test('order-book sync: crossed book is refused and disconnects invalidate the book', () => {
  const b = new OrderBookSync(1000, NOW); b.applySnapshot(1, [[101, 1]], [[100, 1]]); assert.equal(b.top(), null);
  b.applySnapshot(2, [[99, 1]], [[100, 1]]); assert.ok(b.top()); b.markDisconnected(); assert.equal(b.synced, false); assert.equal(b.top(), null);
});
test('reconnection backoff grows with jitter, is capped, and resets', () => {
  const bo = new Backoff(500, 30_000, () => 0.5); const seq = [bo.next(), bo.next(), bo.next(), bo.next()];
  assert.ok(seq[1] > seq[0] && seq[2] > seq[1]); for (let i = 0; i < 30; i++) assert.ok(bo.next() <= 30_000); bo.reset(); assert.ok(bo.next() <= 500);
  const lo = new Backoff(500, 30_000, () => 0), hi = new Backoff(500, 30_000, () => 1); assert.ok(lo.next() < hi.next());
});
test('connection health: staleness, measured latency from exchange event time, uptime after a disconnect', () => {
  let t = 1000; const h = new ConnectionHealth(() => t, 15_000);
  assert.equal(h.stale, true); h.onOpen(); t += 100; h.onMessage(t - 40); t += 100; h.onMessage(t - 60); assert.equal(h.stale, false); assert.equal(h.medianLatencyMs, 60);
  t += 20_000; assert.equal(h.stale, true); h.onClose(); t += 5000; h.onOpen(); assert.ok(h.uptimePct()! < 100); assert.equal(h.reconnects, 1);
  assert.equal(new ConnectionHealth().medianLatencyMs, null); // nothing measured, nothing invented
});
test('rate limiter and bounded queue give backpressure; 100k updates are handled quickly', () => {
  let t = 0; const rl = new RateLimiter(2, 2, () => t); assert.ok(rl.tryTake() && rl.tryTake()); assert.equal(rl.tryTake(), false); t += 1000; assert.ok(rl.tryTake());
  const bq = new BoundedQueue<number>(1000); const started = Date.now(); for (let i = 0; i < 100_000; i++) bq.push(i);
  assert.equal(bq.size, 1000); assert.equal(bq.dropped, 99_000); assert.ok(Date.now() - started < 1500);
  const b = new OrderBookSync(1000, NOW); b.applySnapshot(0, ladder(100, -0.01, 100, 1), ladder(100.5, 0.01, 100, 1));
  const t0 = Date.now(); for (let i = 1; i <= 20_000; i++) b.applyUpdate(i, i, [[99.9 - (i % 50) * 0.01, i % 7]], []); assert.ok(Date.now() - t0 < 2000); assert.equal(b.lastUpdateId, 20_000);
});
test('opportunity store frees expired records after the retention window', () => {
  let t = 0; const st = new OpportunityStore(() => t); const mkOpp = (id: string): any => ({ id, state: 'DETECTED', history: [], buyExchange: 'a', sellExchange: 'b', updatedAt: 0, lastSeenAt: 0 });
  st.upsert('x', () => mkOpp('x')); t += EXPIRE_AFTER_MS + 1; st.sweep(); assert.equal(st.get('x')!.state, 'EXPIRED'); t += 6 * 60_000; assert.equal(st.sweep().purged, 1); assert.equal(st.size, 0);
});
