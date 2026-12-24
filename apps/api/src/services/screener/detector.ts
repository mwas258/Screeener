import { normalizeSymbol, SUPPORTED_QUOTES, identitySuspect } from './normalize.js';

export interface Quote { exchange: string; symbol: string; bid: number; ask: number; quoteVolume: number; high?: number; low?: number; last?: number; ts: number; spot?: boolean }
export interface Candidate { key: string; base: string; quote: string; buy: Quote; sell: Quote; topSpreadPct: number; suspect: boolean }

/** Market index: normalised pair -> quotes per exchange. Built once per refresh, so detection is O(pairs x exchanges^2), not all-vs-all. */
export class MarketIndex {
  private bySymbol = new Map<string, Quote[]>();
  pairsMonitored = 0;
  build(quotes: Iterable<Quote>, opts: { exchanges?: string[]; assets?: string[]; now?: number; maxAgeMs?: number } = {}) {
    this.bySymbol.clear(); this.pairsMonitored = 0;
    const ex = opts.exchanges?.length ? new Set(opts.exchanges) : null;
    const assets = opts.assets?.length ? new Set(opts.assets.map((a) => a.toUpperCase())) : null;
    for (const q of quotes) {
      if (ex && !ex.has(q.exchange)) continue;
      if (q.spot === false) continue;
      const n = normalizeSymbol(q.symbol);
      if (!n || !SUPPORTED_QUOTES.has(n.quote)) continue;
      if (assets && !assets.has(n.base)) continue;
      if (!(q.bid > 0) || !(q.ask > 0) || q.ask <= q.bid * 0.999999 && q.ask < q.bid) continue; // crossed book on one exchange: skip
      if (q.ask < q.bid) continue;
      if (opts.now && opts.maxAgeMs && q.ts && opts.now - q.ts > opts.maxAgeMs) continue; // stale quote
      const list = this.bySymbol.get(n.key) || []; list.push(q); this.bySymbol.set(n.key, list); this.pairsMonitored++;
    }
  }
  get crossListed() { let c = 0; for (const l of this.bySymbol.values()) if (l.length >= 2) c++; return c; }
  /** Every ordered exchange pair where one exchange's bid is above another's ask. */
  candidates(minTopSpreadPct = 0): Candidate[] {
    const out: Candidate[] = [];
    for (const [key, list] of this.bySymbol) {
      if (list.length < 2) continue;
      const [base, quote] = key.split('/');
      for (const buy of list) for (const sell of list) {
        if (buy.exchange === sell.exchange || !(sell.bid > buy.ask)) continue;
        const top = ((sell.bid - buy.ask) / buy.ask) * 100;
        if (top < minTopSpreadPct) continue;
        out.push({ key, base, quote, buy, sell, topSpreadPct: top, suspect: identitySuspect(buy.ask, sell.bid) });
      }
    }
    return out.sort((a, b) => b.topSpreadPct - a.topSpreadPct);
  }
}
