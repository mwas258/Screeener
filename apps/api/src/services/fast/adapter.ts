/**
 * Exchange adapters. The engine only talks to this interface, so paper trading, tests and live trading share one code path.
 * - PaperAdapter: simulated wallet + fills against order books. No real money. Default for dev, tests and until live is enabled.
 * - CcxtAdapter: real orders through ccxt with the owner's trade-only API key (withdrawals are never called).
 */
import { Balances, BookSnapshot, FeeInfo, Level, MarketRules, MarketStats } from './types.js';

export interface OrderRequest {
  pair: string;
  side: 'buy' | 'sell';
  type: 'limit_ioc' | 'market';
  qty: number;
  limitPrice?: number;
  clientOrderId: string;
}
export interface OrderResult {
  exchangeOrderId: string;
  status: 'open' | 'filled' | 'partial' | 'rejected' | 'cancelled' | 'unknown';
  filledQty: number;
  avgPrice: number;
  feeQuote: number;
  feeKnown: boolean;
  error?: string;
}
export interface AccessInfo { connected: boolean; canTrade: boolean; withdrawDisabled: boolean | null; error?: string }

export interface ExchangeAdapter {
  readonly id: string;
  readonly live: boolean;
  getRules(pair: string): Promise<MarketRules | null>;
  getBook(pair: string): Promise<BookSnapshot>;
  getFee(pair: string): Promise<FeeInfo>;
  getBalances(pairs?: string[]): Promise<Balances>;
  /** 24h volume and range for the evaluation engine. Optional: null means unknown (never treated as a pass). */
  getStats?(pair: string): Promise<MarketStats>;
  checkAccess(): Promise<AccessInfo>;
  placeOrder(req: OrderRequest): Promise<OrderResult>;
  fetchOrder(pair: string, exchangeOrderId: string, clientOrderId: string): Promise<OrderResult>;
  cancelOrder(pair: string, exchangeOrderId: string): Promise<void>;
}

/** 24h quote volume (stablecoin quote assumed 1:1 USD) and 24h high-low range from a ccxt ticker. */
export function tickerStats(t: any): MarketStats {
  if (!t) return { volumeUsd: null, volatilityPct: null };
  const qv = Number(t.quoteVolume) || (Number(t.baseVolume) && Number(t.last) ? Number(t.baseVolume) * Number(t.last) : 0);
  const hi = Number(t.high), lo = Number(t.low), last = Number(t.last);
  return { volumeUsd: qv > 0 ? qv : null, volatilityPct: hi > 0 && lo > 0 && last > 0 && hi >= lo ? ((hi - lo) / last) * 100 : null };
}

// ---------------------------------------------------------------- Paper

export type BookProvider = (exchange: string, pair: string) => Promise<{ asks: Level[]; bids: Level[] }>;
export type PaperFault = 'reject' | 'timeout' | 'partial' | 'throw' | 'unknown_after_send';

export class PaperAdapter implements ExchangeAdapter {
  readonly live = false;
  wallet: Balances = {};
  /** Test hook: make the next placeOrder (optionally only for one side) misbehave. */
  fault: { kind: PaperFault; side?: 'buy' | 'sell'; fraction?: number } | null = null;
  rules: MarketRules = { minBaseQty: 0.0001, minQuoteCost: 5, qtyStep: 0.0001, priceTick: 0.01, tradable: true };
  feePct = 0.1;
  feeKnown = true;
  private orders = new Map<string, OrderResult>();
  private seeded = new Set<string>();
  private n = 0;
  constructor(public id: string, private provider: BookProvider, private startQuote: number, private now: () => number = Date.now, private statsProvider?: (exchange: string, pair: string) => Promise<MarketStats>) {
    this.wallet.USDT = startQuote;
  }

  async getRules(): Promise<MarketRules | null> { return this.rules; }
  async getStats(pair: string): Promise<MarketStats> { return this.statsProvider ? this.statsProvider(this.id, pair) : { volumeUsd: null, volatilityPct: null }; }
  async getFee(): Promise<FeeInfo> { return { takerPct: this.feePct, known: this.feeKnown }; }
  async checkAccess(): Promise<AccessInfo> { return { connected: true, canTrade: true, withdrawDisabled: true }; }
  async getBook(pair: string): Promise<BookSnapshot> {
    const b = await this.provider(this.id, pair);
    return { exchange: this.id, pair, asks: b.asks, bids: b.bids, fetchedAt: this.now() };
  }
  async getBalances(pairs: string[] = []): Promise<Balances> {
    for (const pair of pairs) {
      const [base, quote] = pair.split('/');
      if (!this.seeded.has(pair)) {
        this.seeded.add(pair);
        if (this.wallet[base] === undefined) {
          const b = await this.provider(this.id, pair);
          const mid = ((b.asks[0]?.[0] || 0) + (b.bids[0]?.[0] || 0)) / 2;
          this.wallet[base] = mid > 0 ? this.startQuote / mid : 0; // paper inventory worth the same as the paper quote balance
        }
        if (this.wallet[quote] === undefined) this.wallet[quote] = this.startQuote;
      }
    }
    return { ...this.wallet };
  }

  async placeOrder(req: OrderRequest): Promise<OrderResult> {
    const f = this.fault && (!this.fault.side || this.fault.side === req.side) ? this.fault : null;
    if (f) this.fault = null;
    if (f?.kind === 'throw') throw new Error('Simulated exchange outage');
    if (f?.kind === 'timeout') { const e: any = new Error('Simulated timeout'); e.code = 'TIMEOUT'; throw e; }
    const id = `paper-${this.id}-${++this.n}`;
    if (f?.kind === 'reject') return { exchangeOrderId: id, status: 'rejected', filledQty: 0, avgPrice: 0, feeQuote: 0, feeKnown: true, error: 'Simulated rejection (insufficient liquidity or invalid order)' };
    const [base, quote] = req.pair.split('/');
    const book = await this.provider(this.id, req.pair);
    const levels = req.side === 'buy' ? book.asks : book.bids;
    const want = f?.kind === 'partial' ? req.qty * (f.fraction ?? 0.5) : req.qty;
    let left = want, cost = 0, filled = 0;
    for (const [price, amount] of levels) {
      if (left <= 1e-12) break;
      if (req.type === 'limit_ioc' && req.limitPrice !== undefined && (req.side === 'buy' ? price > req.limitPrice : price < req.limitPrice)) break;
      const take = Math.min(amount, left);
      cost += take * price; filled += take; left -= take;
    }
    const fee = cost * (this.feePct / 100);
    if (req.side === 'buy') {
      if ((this.wallet[quote] ?? 0) + 1e-9 < cost + fee) return { exchangeOrderId: id, status: 'rejected', filledQty: 0, avgPrice: 0, feeQuote: 0, feeKnown: true, error: 'Insufficient balance' };
      this.wallet[quote] = (this.wallet[quote] ?? 0) - cost - fee; this.wallet[base] = (this.wallet[base] ?? 0) + filled;
    } else {
      if ((this.wallet[base] ?? 0) + 1e-12 < filled) return { exchangeOrderId: id, status: 'rejected', filledQty: 0, avgPrice: 0, feeQuote: 0, feeKnown: true, error: 'Insufficient balance' };
      this.wallet[base] = (this.wallet[base] ?? 0) - filled; this.wallet[quote] = (this.wallet[quote] ?? 0) + cost - fee;
    }
    const res: OrderResult = {
      exchangeOrderId: id, status: filled <= 0 ? 'cancelled' : filled + 1e-12 >= req.qty ? 'filled' : 'partial',
      filledQty: filled, avgPrice: filled > 0 ? cost / filled : 0, feeQuote: fee, feeKnown: this.feeKnown,
    };
    this.orders.set(id, res);
    if (f?.kind === 'unknown_after_send') return { ...res, status: 'unknown', filledQty: 0, avgPrice: 0, feeQuote: 0 }; // fill happened but the reply "got lost"
    return res;
  }
  async fetchOrder(_pair: string, id: string): Promise<OrderResult> {
    return this.orders.get(id) || { exchangeOrderId: id, status: 'unknown', filledQty: 0, avgPrice: 0, feeQuote: 0, feeKnown: false };
  }
  async cancelOrder(): Promise<void> { /* IOC orders never rest */ }
}

// ---------------------------------------------------------------- Live (ccxt)

export interface LiveCreds { apiKey: string; secret: string; password?: string }

export class CcxtAdapter implements ExchangeAdapter {
  readonly live = true;
  private client: any;
  constructor(public id: string, private creds: LiveCreds) {}

  private async c(): Promise<any> {
    if (!this.client) {
      const mod: any = await import('ccxt');
      const lib = mod.default ?? mod;
      const Ctor = lib[this.id];
      if (typeof Ctor !== 'function') throw new Error(`Unsupported exchange: ${this.id}`);
      this.client = new Ctor({ apiKey: this.creds.apiKey, secret: this.creds.secret, password: this.creds.password, enableRateLimit: true, timeout: 10000, options: { defaultType: 'spot' } });
      await this.client.loadMarkets();
    }
    return this.client;
  }

  async getRules(pair: string): Promise<MarketRules | null> {
    const c = await this.c();
    const m = c.markets?.[pair];
    if (!m || !m.spot || m.active === false) return null;
    const prec = (v: any) => (typeof v === 'number' && v > 0 ? (c.precisionMode === 2 /* DECIMAL_PLACES */ ? Math.pow(10, -v) : v) : 0);
    return {
      minBaseQty: m.limits?.amount?.min || 0, minQuoteCost: m.limits?.cost?.min || 0,
      qtyStep: prec(m.precision?.amount) || 0.00000001, priceTick: prec(m.precision?.price) || 0.00000001, tradable: true,
    };
  }
  async getBook(pair: string): Promise<BookSnapshot> {
    const c = await this.c();
    const b = await c.fetchOrderBook(pair, 100);
    return { exchange: this.id, pair, asks: b.asks, bids: b.bids, fetchedAt: Date.now() };
  }
  async getStats(pair: string): Promise<MarketStats> {
    try { return tickerStats(await (await this.c()).fetchTicker(pair)); } catch { return { volumeUsd: null, volatilityPct: null }; }
  }
  async getFee(pair: string): Promise<FeeInfo> {
    const c = await this.c();
    try {
      const f = await c.fetchTradingFee(pair);
      if (typeof f?.taker === 'number') return { takerPct: f.taker * 100, known: true };
    } catch { /* fall through */ }
    return { takerPct: -1, known: false }; // engine substitutes the conservative default
  }
  async getBalances(): Promise<Balances> {
    const c = await this.c();
    const b = await c.fetchBalance();
    const out: Balances = {};
    for (const [k, v] of Object.entries(b.free || {})) if (typeof v === 'number' && v > 0) out[k] = v;
    return out;
  }
  async checkAccess(): Promise<AccessInfo> {
    try {
      const c = await this.c();
      await c.fetchBalance(); // proves the key is valid
      let withdrawDisabled: boolean | null = null;
      try {
        if (this.id === 'binance') {
          const r = await c.sapiGetAccountApiRestrictions();
          withdrawDisabled = r.enableWithdrawals === false;
          return { connected: true, canTrade: r.enableSpotAndMarginTrading !== false, withdrawDisabled };
        }
        if (this.id === 'bybit') {
          const r = await c.privateGetV5UserQueryApi();
          const perms = r?.result?.permissions || {};
          const wallet: string[] = perms.Wallet || [];
          withdrawDisabled = !wallet.includes('Withdraw');
          return { connected: true, canTrade: (perms.Spot || []).includes('SpotTrade'), withdrawDisabled };
        }
      } catch { /* cannot verify: owner must attest */ }
      return { connected: true, canTrade: true, withdrawDisabled };
    } catch (e: any) {
      return { connected: false, canTrade: false, withdrawDisabled: null, error: String(e?.message || e).slice(0, 200).replace(this.creds.secret, '***') };
    }
  }

  async placeOrder(req: OrderRequest): Promise<OrderResult> {
    const c = await this.c();
    const params: any = { clientOrderId: req.clientOrderId };
    let o: any;
    if (req.type === 'limit_ioc') {
      params.timeInForce = 'IOC';
      o = await c.createOrder(req.pair, 'limit', req.side, req.qty, req.limitPrice, params);
    } else {
      o = await c.createOrder(req.pair, 'market', req.side, req.qty, undefined, params);
    }
    return this.map(o);
  }
  async fetchOrder(pair: string, id: string, clientOrderId: string): Promise<OrderResult> {
    const c = await this.c();
    try { return this.map(await c.fetchOrder(id, pair)); } catch (e) {
      // order id unknown (e.g. timeout before we got it): look it up by our client id among recent orders
      const recent: any[] = await c.fetchOrders(pair, Date.now() - 3600_000, 50).catch(() => []);
      const hit = recent.find((o) => o.clientOrderId === clientOrderId);
      if (hit) return this.map(hit);
      throw e;
    }
  }
  async cancelOrder(pair: string, id: string): Promise<void> {
    const c = await this.c();
    await c.cancelOrder(id, pair);
  }
  private map(o: any): OrderResult {
    const filled = Number(o.filled) || 0;
    const amount = Number(o.amount) || 0;
    const st = String(o.status || '');
    const status: OrderResult['status'] =
      st === 'rejected' || st === 'expired' && filled === 0 ? (st === 'rejected' ? 'rejected' : 'cancelled')
      : filled > 0 && amount > 0 && filled + 1e-12 >= amount ? 'filled'
      : filled > 0 ? 'partial'
      : st === 'canceled' || st === 'expired' ? 'cancelled' : st === 'open' ? 'open' : 'unknown';
    const fee = o.fee?.cost ?? (Array.isArray(o.fees) ? o.fees.reduce((a: number, f: any) => a + (f.cost || 0), 0) : undefined);
    const quoteFee = typeof fee === 'number' && (!o.fee?.currency || (o.symbol || '').endsWith(`/${o.fee.currency}`));
    return {
      exchangeOrderId: String(o.id), status, filledQty: filled, avgPrice: Number(o.average) || (filled > 0 ? Number(o.cost) / filled : 0) || 0,
      feeQuote: quoteFee ? fee : 0, feeKnown: filled === 0 || quoteFee,
    };
  }
}
