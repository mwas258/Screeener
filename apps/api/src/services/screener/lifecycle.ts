import type { Opportunity, OppState } from './types.js';

const MAX_HISTORY = 25;
export const EXPIRE_AFTER_MS = 20_000; // not seen as a candidate for this long
export const PURGE_AFTER_MS = 5 * 60_000; // expired records are kept this long for the history view, then freed

/** Opportunity store with status transitions. Expired opportunities can never stay in the qualified list. */
export class OpportunityStore {
  private map = new Map<string, Opportunity>();
  constructor(private now: () => number = Date.now, private maxItems = 2000) {}

  get(id: string) { return this.map.get(id); }
  all(): Opportunity[] { return [...this.map.values()]; }

  transition(o: Opportunity, to: OppState, reason: string) {
    if (o.state === to && o.history.length) return;
    o.history.push({ at: this.now(), from: o.history.length ? o.state : null, to, reason });
    if (o.history.length > MAX_HISTORY) o.history.shift();
    o.state = to; o.updatedAt = this.now();
  }

  /** Insert or return the existing record (duplicate detection by id). */
  upsert(id: string, init: () => Opportunity): { opp: Opportunity; isNew: boolean } {
    const hit = this.map.get(id);
    if (hit) { hit.lastSeenAt = this.now(); if (hit.state === 'EXPIRED' || hit.state === 'UNAVAILABLE') { hit.expirationReason = null; this.transition(hit, 'DETECTED', 'seen again'); } return { opp: hit, isNew: false }; }
    const o = init(); o.lastSeenAt = this.now();
    this.map.set(id, o); this.transition(o, 'DETECTED', 'first detected');
    if (this.map.size > this.maxItems) this.evictOldest();
    return { opp: o, isNew: true };
  }

  /** Mark everything not seen recently as EXPIRED, and free records that have been expired for a while. */
  sweep(unavailableExchanges: Set<string> = new Set()): { expired: number; purged: number } {
    const t = this.now(); let expired = 0, purged = 0;
    for (const [id, o] of this.map) {
      if (o.state === 'EXPIRED' || o.state === 'UNAVAILABLE') { if (t - o.updatedAt > PURGE_AFTER_MS) { this.map.delete(id); purged++; } continue; }
      if (unavailableExchanges.has(o.buyExchange) || unavailableExchanges.has(o.sellExchange)) {
        o.expirationReason = `Exchange unavailable: ${[o.buyExchange, o.sellExchange].filter((e) => unavailableExchanges.has(e)).join(', ')}`;
        this.transition(o, 'UNAVAILABLE', o.expirationReason); expired++; continue;
      }
      if (t - o.lastSeenAt > EXPIRE_AFTER_MS) { o.expirationReason = 'The price gap closed or the quote is no longer a candidate'; this.transition(o, 'EXPIRED', o.expirationReason); expired++; }
    }
    return { expired, purged };
  }
  private evictOldest() {
    let oldest: [string, Opportunity] | null = null;
    for (const e of this.map) if (!oldest || e[1].updatedAt < oldest[1].updatedAt) oldest = e;
    if (oldest) this.map.delete(oldest[0]);
  }
  get size() { return this.map.size; }
}
