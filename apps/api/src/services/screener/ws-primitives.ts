/**
 * Building blocks for a native WebSocket market-data layer. They are exchange-agnostic and fully unit-tested.
 * NOTE: no exchange socket is connected yet. Vercel serverless functions cannot hold a persistent connection, so the
 * Screener currently runs on shared REST polling and says so. These pieces are what an always-on host (Render/Docker)
 * would use; each exchange's real feed still has to be verified against that exchange before it is switched on.
 */

/** Exponential backoff with full jitter. `rand` is injectable for tests. */
export class Backoff {
  private attempt = 0;
  constructor(private baseMs = 500, private maxMs = 30_000, private rand: () => number = Math.random) {}
  next(): number {
    const ceil = Math.min(this.maxMs, this.baseMs * 2 ** this.attempt++);
    return Math.floor(ceil / 2 + this.rand() * (ceil / 2)); // equal jitter: never zero, never above the ceiling
  }
  reset() { this.attempt = 0; }
}

export type Level = [number, number];
export type SyncResult = 'applied' | 'duplicate' | 'stale' | 'gap' | 'needs_snapshot';

/**
 * Snapshot + incremental order-book synchroniser with sequence validation.
 * - updates before a snapshot are buffered; those older than the snapshot are dropped
 * - an update whose first id is not exactly lastId+1 is a GAP: the book is marked unsynced and must be re-snapshotted
 * - a repeated update id is a duplicate and ignored
 * - amount 0 removes a level
 */
export class OrderBookSync {
  private bids = new Map<number, number>();
  private asks = new Map<number, number>();
  private lastId = -1;
  private buffer: { first: number; last: number; bids: Level[]; asks: Level[]; ts: number }[] = [];
  synced = false;
  gaps = 0; duplicates = 0; resyncs = 0;
  exchangeTs = 0; receivedAt = 0;
  constructor(private maxBuffer = 1000, private now: () => number = Date.now) {}

  applySnapshot(lastUpdateId: number, bids: Level[], asks: Level[], ts = 0) {
    this.bids.clear(); this.asks.clear();
    for (const [p, a] of bids) if (a > 0) this.bids.set(p, a);
    for (const [p, a] of asks) if (a > 0) this.asks.set(p, a);
    this.lastId = lastUpdateId; this.synced = true; this.resyncs++;
    this.exchangeTs = ts; this.receivedAt = this.now();
    const pending = this.buffer; this.buffer = [];
    for (const u of pending) { const r = this.applyUpdate(u.first, u.last, u.bids, u.asks, u.ts); if (r === 'gap') break; }
  }

  applyUpdate(first: number, last: number, bids: Level[], asks: Level[], ts = 0): SyncResult {
    if (!this.synced) {
      if (this.buffer.length >= this.maxBuffer) { this.buffer.shift(); } // bounded queue: oldest dropped
      this.buffer.push({ first, last, bids, asks, ts });
      return 'needs_snapshot';
    }
    if (last <= this.lastId) { if (last === this.lastId) this.duplicates++; return last === this.lastId ? 'duplicate' : 'stale'; }
    if (first > this.lastId + 1) { this.synced = false; this.gaps++; this.buffer = [{ first, last, bids, asks, ts }]; return 'gap'; }
    for (const [p, a] of bids) a > 0 ? this.bids.set(p, a) : this.bids.delete(p);
    for (const [p, a] of asks) a > 0 ? this.asks.set(p, a) : this.asks.delete(p);
    this.lastId = last; this.exchangeTs = ts || this.exchangeTs; this.receivedAt = this.now();
    return 'applied';
  }
  /** Connection lost: the book is no longer trustworthy until the next snapshot. */
  markDisconnected() { this.synced = false; this.buffer = []; }
  /** Sorted top-of-book views, or null when not synced or crossed (bid >= ask means corrupt). */
  top(depth = 100): { bids: Level[]; asks: Level[] } | null {
    if (!this.synced) return null;
    const b = [...this.bids.entries()].sort((x, y) => y[0] - x[0]).slice(0, depth) as Level[];
    const a = [...this.asks.entries()].sort((x, y) => x[0] - y[0]).slice(0, depth) as Level[];
    if (!b.length || !a.length || b[0][0] >= a[0][0]) return null;
    return { bids: b, asks: a };
  }
  get lastUpdateId() { return this.lastId; }
}

/** Heartbeat / freshness monitor. Reports measured values only. */
export class ConnectionHealth {
  private lastMsg = 0; private connectedAt = 0; private downMs = 0; private downSince = 0; reconnects = 0;
  private lat: number[] = [];
  constructor(private now: () => number = Date.now, private staleAfterMs = 15_000) {}
  onOpen() { const t = this.now(); if (this.downSince) { this.downMs += t - this.downSince; this.downSince = 0; } this.connectedAt = t; this.lastMsg = t; }
  onClose() { this.downSince = this.now(); this.reconnects++; }
  /** exchangeTs = the exchange's event time (ms), when it provides one. */
  onMessage(exchangeTs?: number) {
    const t = this.now(); this.lastMsg = t;
    if (exchangeTs && exchangeTs > 0) { this.lat.push(t - exchangeTs); if (this.lat.length > 200) this.lat.shift(); }
  }
  get stale() { return this.lastMsg === 0 || this.now() - this.lastMsg > this.staleAfterMs; }
  /** Median measured event latency (receive time - exchange event time), or null if none measured. */
  get medianLatencyMs(): number | null { if (!this.lat.length) return null; const s = [...this.lat].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }
  uptimePct(): number | null {
    if (!this.connectedAt) return null;
    const t = this.now(); const total = t - this.connectedAt + this.downMs; const down = this.downMs + (this.downSince ? t - this.downSince : 0);
    return total > 0 ? Math.max(0, 100 - (down / total) * 100) : null;
  }
}

/** Token bucket for exchange rate limits. */
export class RateLimiter {
  private tokens: number; private last: number;
  constructor(private perSec: number, private burst: number, private now: () => number = Date.now) { this.tokens = burst; this.last = now(); }
  tryTake(n = 1): boolean {
    const t = this.now(); this.tokens = Math.min(this.burst, this.tokens + ((t - this.last) / 1000) * this.perSec); this.last = t;
    if (this.tokens >= n) { this.tokens -= n; return true; }
    return false;
  }
}

/** Bounded queue: when full, the oldest item is dropped (backpressure) and counted. */
export class BoundedQueue<T> {
  private items: T[] = []; dropped = 0;
  constructor(private max: number) {}
  push(x: T) { if (this.items.length >= this.max) { this.items.shift(); this.dropped++; } this.items.push(x); }
  drain(): T[] { const o = this.items; this.items = []; return o; }
  get size() { return this.items.length; }
}
