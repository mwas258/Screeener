/**
 * Opt-in Binance spot depth feed (SCREENER_WS=true, long-running hosts only; never on Vercel).
 * Follows Binance's documented local-order-book procedure: buffer diff events, fetch a REST snapshot,
 * drop events with u <= lastUpdateId, then apply in sequence; any gap forces a re-snapshot.
 * UNVERIFIED against the live exchange from this build environment: tested only with payload-shape fixtures.
 * Reported latency is measured (receive time - exchange event time E); nothing is assumed.
 */
import { Backoff, ConnectionHealth, OrderBookSync, type Level } from './ws-primitives.js';

export interface WsLike { onopen: null | (() => void); onmessage: null | ((e: { data: any }) => void); onclose: null | (() => void); onerror: null | ((e: any) => void); close(): void }
export type WsFactory = (url: string) => WsLike;
export type SnapshotFetcher = (symbol: string) => Promise<{ lastUpdateId: number; bids: [string, string][]; asks: [string, string][] }>;

const toLevels = (a: unknown): Level[] => (Array.isArray(a) ? a : []).map((x: any) => [Number(x[0]), Number(x[1])] as Level).filter(([p, q]) => Number.isFinite(p) && Number.isFinite(q));
export const streamName = (symbol: string) => symbol.replace('/', '').toLowerCase() + '@depth@100ms';

export class BinanceDepthFeed {
  private books = new Map<string, OrderBookSync>(); // key: stream symbol e.g. "BTC/USDT"
  private snapshotting = new Set<string>();
  private ws: WsLike | null = null;
  private backoff = new Backoff(1000, 30_000);
  private health: ConnectionHealth;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private connected = false;
  constructor(private makeWs: WsFactory, private fetchSnapshot: SnapshotFetcher, private opts: { maxSymbols?: number; now?: () => number; url?: string } = {}) {
    this.health = new ConnectionHealth(opts.now ?? Date.now, 15_000);
  }
  private get now() { return this.opts.now ?? Date.now; }

  start() { this.stopped = false; this.connect(); }
  stop() { this.stopped = true; if (this.timer) clearTimeout(this.timer); this.ws?.close(); this.ws = null; this.connected = false; }

  /** Ask for a symbol; returns false when over the symbol cap. Subscribes lazily. */
  watch(symbol: string): boolean {
    if (this.books.has(symbol)) return true;
    if (this.books.size >= (this.opts.maxSymbols ?? 40)) return false;
    this.books.set(symbol, new OrderBookSync(1000, this.now));
    if (this.connected) this.reconnectSoon(); // stream list changed: reconnect with the new set
    return true;
  }
  private reconnectSoon() { if (this.timer) return; this.timer = setTimeout(() => { this.timer = null; this.ws?.close(); this.ws = null; this.connect(); }, 500); }

  private connect() {
    if (this.stopped || !this.books.size) { if (!this.stopped) this.timer = setTimeout(() => { this.timer = null; this.connect(); }, 1000); return; }
    const streams = [...this.books.keys()].map(streamName).join('/');
    const ws = this.makeWs(`${this.opts.url ?? 'wss://stream.binance.com:9443'}/stream?streams=${streams}`);
    this.ws = ws;
    ws.onopen = () => { this.connected = true; this.health.onOpen(); this.backoff.reset(); for (const s of this.books.keys()) void this.snapshot(s); };
    ws.onmessage = (e) => this.onMessage(String(e.data));
    const lost = () => {
      if (this.ws !== ws) return;
      this.connected = false; this.health.onClose(); this.ws = null;
      for (const b of this.books.values()) b.markDisconnected();
      if (!this.stopped) this.timer = setTimeout(() => { this.timer = null; this.connect(); }, this.backoff.next());
    };
    ws.onclose = lost; ws.onerror = lost;
  }

  onMessage(raw: string) {
    let m: any; try { m = JSON.parse(raw); } catch { return; }
    const d = m?.data ?? m;
    if (!d || d.e !== 'depthUpdate' || typeof d.s !== 'string') return;
    const symbol = [...this.books.keys()].find((k) => k.replace('/', '') === d.s);
    if (!symbol) return;
    const book = this.books.get(symbol)!;
    this.health.onMessage(Number(d.E));
    const r = book.applyUpdate(Number(d.U), Number(d.u), toLevels(d.b), toLevels(d.a), Number(d.E));
    if (r === 'gap' || (r === 'needs_snapshot' && !this.snapshotting.has(symbol) && !book.synced)) void this.snapshot(symbol);
  }

  private async snapshot(symbol: string) {
    if (this.snapshotting.has(symbol)) return;
    this.snapshotting.add(symbol);
    try {
      const s = await this.fetchSnapshot(symbol);
      this.books.get(symbol)?.applySnapshot(Number(s.lastUpdateId), toLevels(s.bids), toLevels(s.asks), 0);
    } catch { /* stays unsynced; REST fallback keeps serving */ }
    finally { this.snapshotting.delete(symbol); }
  }

  /** A synced, fresh, non-crossed book or null (caller falls back to REST). */
  get(symbol: string, maxAgeMs = 2500): { asks: Level[]; bids: Level[]; ageSec: number } | null {
    const b = this.books.get(symbol);
    if (!b || !this.connected || this.health.stale) return null;
    const t = b.top(100);
    if (!t) return null;
    const age = this.now() - b.receivedAt;
    if (age > maxAgeMs) return null;
    return { asks: t.asks, bids: t.bids, ageSec: age / 1000 };
  }

  status() {
    const synced = [...this.books.values()].filter((b) => b.synced).length;
    return { connected: this.connected && !this.health.stale, symbols: this.books.size, synced, medianLatencyMs: this.health.medianLatencyMs, reconnects: this.health.reconnects };
  }
}

/** Production wiring: Node 22+ global WebSocket and Binance's REST snapshot. Returns null when unsupported. */
export function createBinanceFeed(): BinanceDepthFeed | null {
  const WS = (globalThis as any).WebSocket;
  if (typeof WS !== 'function') return null;
  const makeWs: WsFactory = (url) => {
    const w = new WS(url); const h: WsLike = { onopen: null, onmessage: null, onclose: null, onerror: null, close: () => w.close() };
    w.onopen = () => h.onopen?.(); w.onmessage = (e: any) => h.onmessage?.(e); w.onclose = () => h.onclose?.(); w.onerror = (e: any) => h.onerror?.(e);
    return h;
  };
  const fetchSnapshot: SnapshotFetcher = async (symbol) => {
    const r = await fetch(`https://api.binance.com/api/v3/depth?symbol=${symbol.replace('/', '')}&limit=1000`);
    if (!r.ok) throw new Error(`snapshot ${r.status}`);
    return r.json() as any;
  };
  return new BinanceDepthFeed(makeWs, fetchSnapshot);
}
