/** Production MarketSource: shared ticker cache (one request per exchange) + TTL'd, rate-limited, de-duplicated order books. */
import { getClient, getMarketSnapshot } from '../crypto-arbitrage-service.js';
import { walletOpen } from '../evaluation/service.js';
import { RateLimiter } from './ws-primitives.js';
import type { BookRead, ExchangeMeta, MarketRules, MarketSource } from './engine.js';
import type { Quote } from './detector.js';
import type { Level } from '../evaluation/engine.js';

const BOOK_TTL_MS = 3000;
const MAX_CONCURRENT = 6;
const CURRENCIES_TTL_MS = 10 * 60_000;

export class CcxtSource implements MarketSource {
  private books = new Map<string, { at: number; read: BookRead | null; p?: Promise<BookRead | null> }>();
  private limiters = new Map<string, RateLimiter>();
  private errors = new Map<string, number[]>();
  private requests = 0;
  private active = 0;
  private waiters: (() => void)[] = [];
  private currencies = new Map<string, { at: number; data: any }>();

  requestCount() { return this.requests; }

  async snapshot() {
    const snap = await getMarketSnapshot();
    const now = Date.now();
    const quotes: Quote[] = [];
    for (const t of snap.tickers) for (const [symbol, v] of Object.entries(t.tickers)) quotes.push({ exchange: t.id, symbol, bid: v.bid, ask: v.ask, quoteVolume: v.quoteVolume, high: v.high, low: v.low, last: v.last, ts: v.timestamp });
    const synced = new Set(snap.tickers.map((t) => t.id));
    await Promise.all(snap.tickers.filter((t) => !this.primed.has(t.id)).map(async (t) => { this.primed.add(t.id); await this.primeRules(t.id, Object.keys(t.tickers)); }));
    const exchanges: ExchangeMeta[] = snap.exchanges.map((e) => ({
      id: e.id, name: e.name, enabled: e.enabled,
      ok: e.enabled && synced.has(e.id) && e.status !== 'error' && Boolean(e.lastSyncAt), // never "connected" just because a default says so
      pingMs: e.lastPingMs, lastOkAt: e.lastSyncAt ? Date.parse(e.lastSyncAt) : null, error: e.error, takerFeePct: Number.isFinite(e.takerFeePercent) ? e.takerFeePercent : null,
      withdrawalFeeUsd: e.withdrawalFeeUsd, errors: (this.errors.get(e.id) || []).filter((x) => now - x < 5 * 60_000).length,
    }));
    return { quotes, exchanges, fetchedAt: snap.fetchedAt, requests: this.requests };
  }

  private async slot<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= MAX_CONCURRENT) await new Promise<void>((r) => this.waiters.push(r));
    this.active++;
    try { return await fn(); } finally { this.active--; this.waiters.shift()?.(); }
  }

  async book(exchange: string, symbol: string): Promise<BookRead | null> {
    const k = `${exchange}|${symbol}`;
    const hit = this.books.get(k);
    const now = Date.now();
    if (hit?.p) return hit.p; // same book requested twice at once: share the request
    if (hit && now - hit.at < BOOK_TTL_MS) return hit.read;
    const lim = this.limiters.get(exchange) || this.limiters.set(exchange, new RateLimiter(8, 8)).get(exchange)!;
    if (!lim.tryTake()) return hit?.read && now - hit.at < BOOK_TTL_MS * 3 ? hit.read : null; // rate limited: skip, do not hammer the exchange
    const p = this.slot(async () => {
      const started = Date.now();
      try {
        const client = await getClient(exchange);
        if (!client) return null;
        this.requests++;
        const b: any = await Promise.race([client.fetchOrderBook(symbol, 100), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000))]);
        const done = Date.now();
        const ts = typeof b?.timestamp === 'number' ? b.timestamp : null;
        const read: BookRead = { asks: (b.asks || []) as Level[], bids: (b.bids || []) as Level[], ageSec: ts ? Math.max(0, (done - ts) / 1000) : (done - started) / 1000 };
        this.books.set(k, { at: done, read });
        return read;
      } catch {
        const arr = this.errors.get(exchange) || []; arr.push(Date.now()); this.errors.set(exchange, arr.slice(-50));
        this.books.set(k, { at: Date.now(), read: null });
        return null;
      }
    });
    this.books.set(k, { at: now, read: hit?.read ?? null, p });
    const r = await p;
    if (this.books.size > 3000) for (const [key, v] of this.books) if (now - v.at > 60_000) this.books.delete(key);
    return r;
  }

  rules(exchange: string, symbol: string): MarketRules | null {
    return this.rulesCache.get(`${exchange}|${symbol}`) ?? null;
  }
  private rulesCache = new Map<string, MarketRules>();
  private primed = new Set<string>();
  /** Reads market limits from the markets ccxt already loaded; called once per exchange after sync. */
  async primeRules(exchange: string, symbols: string[]) {
    const client = await getClient(exchange);
    for (const s of symbols) {
      const m = client?.markets?.[s];
      if (!m) continue;
      this.rulesCache.set(`${exchange}|${s}`, { minQuote: m.limits?.cost?.min > 0 ? Number(m.limits.cost.min) : 0, minBase: m.limits?.amount?.min > 0 ? Number(m.limits.amount.min) : 0, active: m.active === false ? false : m.spot === false ? false : true });
    }
  }

  async transferOpen(buyEx: string, sellEx: string, base: string): Promise<boolean | null> {
    const get = async (ex: string) => {
      const c = this.currencies.get(ex);
      if (c && Date.now() - c.at < CURRENCIES_TTL_MS) return c.data;
      try {
        const client = await getClient(ex);
        this.requests++;
        const data = await Promise.race([client?.fetchCurrencies?.() ?? Promise.resolve(null), new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
        this.currencies.set(ex, { at: Date.now(), data });
        return data;
      } catch { this.currencies.set(ex, { at: Date.now(), data: null }); return null; }
    };
    const [a, b] = await Promise.all([get(buyEx), get(sellEx)]);
    const w = walletOpen({ currencies: a }, base, 'withdraw'), d = walletOpen({ currencies: b }, base, 'deposit');
    return w == null || d == null ? null : w && d;
  }
}

/** CcxtSource whose Binance books come from the live depth stream when it is synced and fresh; REST otherwise. */
import type { BinanceDepthFeed } from './ws-binance.js';
export class WsBackedSource extends CcxtSource {
  constructor(private feed: BinanceDepthFeed) { super(); }
  async book(exchange: string, symbol: string): Promise<BookRead | null> {
    if (exchange === 'binance') {
      this.feed.watch(symbol);
      const b = this.feed.get(symbol);
      if (b) return b;
    }
    return super.book(exchange, symbol);
  }
  feedStatus() {
    const s = this.feed.status();
    return { active: s.connected && s.synced > 0, exchanges: ['binance'], symbols: s.symbols, synced: s.synced, medianLatencyMs: s.medianLatencyMs, reconnects: s.reconnects };
  }
}
