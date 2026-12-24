/**
 * Screener Fast execution engine.
 * - Executes ONLY an opportunity the owner selected, after the backend qualification passes twice (review + just before sending).
 * - Never autonomous, never withdraws, never retries an order blindly, never reports an unhedged result as a completed arbitrage.
 */
import crypto from 'crypto';
import { ExchangeAdapter, OrderResult } from './adapter.js';
import { ConnectionFacts, qualify, QualificationInput } from './qualification.js';
import { assertTransition, TERMINAL } from './state-machine.js';
import { FastStore } from './store.js';
import { PAPER_CAP_USD, ExecEvent, ExecState, ExecutionRecord, ExecutionReport, FastSettings, FeeInfo, OrderRecord, Qualification } from './types.js';
import { floorToStep } from './profitability.js';

export class EngineError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export interface EngineDeps {
  store: FastStore;
  /** Returns the adapter for one exchange. Paper mode must return a paper adapter; live mode a real one. */
  adapterFor: (userId: string, exchange: string, mode: 'paper' | 'live', settings: FastSettings) => Promise<ExchangeAdapter>;
  now?: () => number;
  orderTimeoutMs?: number;
  liveServerSwitch?: () => boolean; // SCREENER_FAST_LIVE=true
}

export interface RequestInput {
  pair: string;
  buyExchange: string;
  sellExchange: string;
  investment: number;
  idempotencyKey: string;
  mode?: 'paper' | 'live';
}

const STABLES = ['USDT', 'USDC'];
const READY_TTL_MS = 120_000;
const DUST = 1e-9;

export class FastEngine {
  private locks = new Map<string, Promise<unknown>>();
  private now: () => number;
  private orderTimeout: number;
  constructor(private d: EngineDeps) {
    this.now = d.now ?? Date.now;
    this.orderTimeout = d.orderTimeoutMs ?? 12_000;
  }

  /** One state-changing operation per owner at a time. */
  private async locked<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(userId) || Promise.resolve();
    let release!: () => void;
    const mine = new Promise<void>((r) => (release = r));
    this.locks.set(userId, prev.then(() => mine));
    await prev.catch(() => {});
    try { return await fn(); } finally { release(); }
  }

  private event(e: ExecutionRecord, type: string, message: string, data?: Record<string, unknown>) {
    const ev: ExecEvent = { at: new Date(this.now()).toISOString(), type, message, ...(data ? { data } : {}) };
    e.events.push(ev);
  }
  private move(e: ExecutionRecord, to: ExecState, message?: string) {
    assertTransition(e.state, to);
    const from = e.state;
    e.state = to;
    e.updatedAt = new Date(this.now()).toISOString();
    this.event(e, 'state', message || `${from} -> ${to}`, { from, to });
  }
  private day() { return new Date(this.now()).toISOString().slice(0, 10); }

  // ------------------------------------------------------------ gathering facts + qualification

  private async facts(userId: string, e: Pick<ExecutionRecord, 'pair' | 'buyExchange' | 'sellExchange' | 'mode' | 'investmentQuote'>, settings: FastSettings, freshAccess: boolean, excludeId?: string): Promise<QualificationInput> {
    const [base, quote] = e.pair.split('/');
    const mode = e.mode;
    const pairs = [e.pair];
    const safe = async <T>(fn: () => Promise<T>): Promise<T | null> => { try { return await fn(); } catch { return null; } };
    let buyA: ExchangeAdapter | null = null, sellA: ExchangeAdapter | null = null;
    if (/^[a-z0-9_]{2,30}$/.test(e.buyExchange) && /^[a-z0-9_]{2,30}$/.test(e.sellExchange)) {
      buyA = await safe(() => this.d.adapterFor(userId, e.buyExchange, mode, settings));
      sellA = await safe(() => this.d.adapterFor(userId, e.sellExchange, mode, settings));
    }
    const conn = async (a: ExchangeAdapter | null, ex: string): Promise<ConnectionFacts | null> => {
      if (!a) return null;
      if (!a.live) return { exchange: ex, connected: true, canTrade: true, withdrawDisabled: true };
      const rec = await this.d.store.getConnection(userId, ex);
      if (!rec) return null;
      if (freshAccess) {
        const acc = await safe(() => a.checkAccess());
        if (acc) return { exchange: ex, connected: acc.connected, canTrade: acc.canTrade, withdrawDisabled: acc.withdrawDisabled, withdrawAttested: rec.withdrawAttested, error: acc.error };
      }
      return { exchange: ex, connected: rec.status === 'connected', canTrade: rec.canTrade, withdrawDisabled: rec.withdrawDisabled, withdrawAttested: rec.withdrawAttested, error: rec.lastError };
    };
    const feeOf = async (a: ExchangeAdapter | null): Promise<FeeInfo | null> => {
      const f = a ? await safe(() => a.getFee(e.pair)) : null;
      if (!f) return null;
      return f.known && f.takerPct >= 0 ? f : { takerPct: settings.unknownFeePct, known: false };
    };
    const [buyBook, sellBook, buyRules, sellRules, buyFee, sellFee, balancesBuy, balancesSell, buyConn, sellConn, stopped, buyStats, sellStats] = await Promise.all([
      buyA ? safe(() => buyA!.getBook(e.pair)) : null, sellA ? safe(() => sellA!.getBook(e.pair)) : null,
      buyA ? safe(() => buyA!.getRules(e.pair)) : null, sellA ? safe(() => sellA!.getRules(e.pair)) : null,
      feeOf(buyA), feeOf(sellA),
      buyA ? safe(() => buyA!.getBalances(pairs)) : null, sellA ? safe(() => sellA!.getBalances(pairs)) : null,
      conn(buyA, e.buyExchange), conn(sellA, e.sellExchange), this.d.store.isStopped(userId),
      buyA?.getStats ? safe(() => buyA!.getStats!(e.pair)) : null, sellA?.getStats ? safe(() => sellA!.getStats!(e.pair)) : null,
    ]);
    const daily = await this.d.store.getDaily(userId, this.day());
    const all = await this.d.store.listExecutions(userId, 100);
    const stable = STABLES.includes(quote);
    const open = all.filter((x) => x.state === 'UNHEDGED' || x.state === 'RECOVERY' || x.state === 'PARTIALLY_FILLED');
    const openExposureUsd = open.reduce((a, x) => a + (x.report ? Math.abs(x.report.unmatchedQty) * (x.report.avgBuyPrice || x.report.avgSellPrice || 0) : x.investmentQuote), 0);
    const recent = all.filter((x) => x.id !== excludeId && x.pair === e.pair && x.buyExchange === e.buyExchange && x.sellExchange === e.sellExchange
      && x.investmentQuote === e.investmentQuote && (!TERMINAL.includes(x.state) && x.state !== 'DRAFT' && x.state !== 'READY' || (['COMPLETED', 'UNHEDGED', 'HEDGED', 'EXECUTING', 'CONFIRMED', 'RECONCILING', 'PARTIALLY_FILLED', 'RECOVERY'].includes(x.state) && this.now() - Date.parse(x.createdAt) < 30_000)));
    return {
      now: this.now(), ownerSelected: true, engineStopped: stopped, pair: e.pair, buyExchange: e.buyExchange, sellExchange: e.sellExchange,
      investmentQuote: e.investmentQuote, quotePriceUsd: stable ? 1 : 0, settings, buyBook, sellBook, buyRules, sellRules, buyFee, sellFee,
      buyConn, sellConn, balancesBuy, balancesSell, buyStats, sellStats,
      usage: { capitalUsedUsd: daily.capitalUsd, executionsToday: daily.executions, openExposureUsd, realisedTodayUsd: daily.realisedUsd || 0 },
      duplicate: recent.length > 0, mode,
    };
  }

  private async qualifyNow(userId: string, e: ExecutionRecord, settings: FastSettings, freshAccess: boolean): Promise<Qualification> {
    const input = await this.facts(userId, e, settings, freshAccess, e.id);
    if (e.mode === 'live' && !(this.d.liveServerSwitch?.() ?? process.env.SCREENER_FAST_LIVE === 'true')) {
      const q = qualify({ ...input, mode: 'live', settings: { ...settings, liveEnabled: false } });
      return q;
    }
    return qualify(input);
  }

  // ------------------------------------------------------------ public operations

  /** Owner picks an opportunity + amount. Backend qualifies it. Returns READY (with one-time confirm token) or REJECTED. */
  async request(userId: string, r: RequestInput): Promise<{ execution: ExecutionRecord; confirmToken?: string }> {
    return this.locked(userId, async () => {
      if (!r.idempotencyKey || !/^[A-Za-z0-9_-]{8,80}$/.test(r.idempotencyKey)) throw new EngineError('A valid idempotency key is required');
      if (!/^[A-Z0-9]{2,15}\/[A-Z0-9]{2,15}$/.test(r.pair)) throw new EngineError('Invalid trading pair');
      if (!Number.isFinite(r.investment) || r.investment <= 0 || r.investment > 10_000_000) throw new EngineError('Invalid investment amount');
      if (r.mode !== 'live' && r.investment > PAPER_CAP_USD) throw new EngineError(`Paper trading is capped at ${PAPER_CAP_USD} per trade. Use a smaller amount.`);
      const prior = await this.d.store.findByIdempotency(userId, r.idempotencyKey);
      if (prior) return { execution: prior }; // same request again: return the original, never create a second one
      const settings = await this.d.store.getSettings(userId);
      const nowIso = new Date(this.now()).toISOString();
      const e: ExecutionRecord = {
        id: `fx_${this.now()}_${crypto.randomBytes(4).toString('hex')}`, userId, idempotencyKey: r.idempotencyKey, state: 'DRAFT',
        mode: r.mode === 'live' ? 'live' : 'paper', pair: r.pair, buyExchange: r.buyExchange, sellExchange: r.sellExchange,
        investmentQuote: r.investment, quote: r.pair.split('/')[1], qualification: null, orders: [], events: [], createdAt: nowIso, updatedAt: nowIso,
      };
      this.event(e, 'created', 'Opportunity selected by the owner', { pair: e.pair, buy: e.buyExchange, sell: e.sellExchange, investment: e.investmentQuote, mode: e.mode });
      this.move(e, 'VALIDATING');
      let q: Qualification;
      try { q = await this.qualifyNow(userId, e, settings, e.mode === 'live'); }
      catch (err: any) { this.move(e, 'FAILED', `Validation error: ${String(err?.message || err).slice(0, 120)}`); await this.d.store.saveExecution(e); throw new EngineError('Could not validate this opportunity right now. Try again.', 503); }
      e.qualification = q;
      let token: string | undefined;
      if (q.eligible) {
        token = crypto.randomBytes(24).toString('hex');
        e.confirmTokenHash = crypto.createHash('sha256').update(token).digest('hex');
        this.move(e, 'READY', 'All checks passed. Waiting for your confirmation.');
      } else {
        this.move(e, 'REJECTED', `Rejected: ${q.failed.map((f) => f.label).join('; ')}`);
      }
      await this.d.store.saveExecution(e);
      return { execution: e, confirmToken: token };
    });
  }

  /** Re-run qualification on a READY request (fresh data) and issue a fresh confirm token. */
  async refresh(userId: string, id: string): Promise<{ execution: ExecutionRecord; confirmToken?: string }> {
    return this.locked(userId, async () => {
      const e = await this.mustGet(userId, id);
      if (e.state !== 'READY') throw new EngineError(`Cannot refresh a request in state ${e.state}`);
      const settings = await this.d.store.getSettings(userId);
      this.move(e, 'VALIDATING', 'Re-validating with fresh data');
      const q = await this.qualifyNow(userId, e, settings, e.mode === 'live');
      e.qualification = q;
      let token: string | undefined;
      if (q.eligible) {
        token = crypto.randomBytes(24).toString('hex');
        e.confirmTokenHash = crypto.createHash('sha256').update(token).digest('hex');
        this.move(e, 'READY', 'Still eligible.');
      } else { e.confirmTokenHash = undefined; this.move(e, 'REJECTED', `Rejected: ${q.failed.map((f) => f.label).join('; ')}`); }
      await this.d.store.saveExecution(e);
      return { execution: e, confirmToken: token };
    });
  }

  /** Owner changes the amount while reviewing: same opportunity, new size, everything recalculated and a new one-time token issued. */
  async reprice(userId: string, id: string, investment: number): Promise<{ execution: ExecutionRecord; confirmToken?: string }> {
    return this.locked(userId, async () => {
      const e = await this.mustGet(userId, id);
      if (e.state !== 'READY') throw new EngineError(`Cannot change the amount of a request in state ${e.state}. Start a new review instead.`);
      if (!Number.isFinite(investment) || investment <= 0 || investment > 10_000_000) throw new EngineError('Invalid investment amount');
      if (e.mode !== 'live' && investment > PAPER_CAP_USD) throw new EngineError(`Paper trading is capped at ${PAPER_CAP_USD} per trade. Use a smaller amount.`);
      const settings = await this.d.store.getSettings(userId);
      e.investmentQuote = investment;
      this.move(e, 'VALIDATING', `Amount changed to ${investment}; re-validating`);
      const q = await this.qualifyNow(userId, e, settings, e.mode === 'live');
      e.qualification = q;
      let token: string | undefined;
      if (q.eligible) {
        token = crypto.randomBytes(24).toString('hex');
        e.confirmTokenHash = crypto.createHash('sha256').update(token).digest('hex');
        this.move(e, 'READY', 'Eligible at the new amount.');
      } else { e.confirmTokenHash = undefined; this.move(e, 'REJECTED', `Rejected: ${q.failed.map((f) => f.label).join('; ')}`); }
      await this.d.store.saveExecution(e);
      return { execution: e, confirmToken: token };
    });
  }

  async cancel(userId: string, id: string): Promise<ExecutionRecord> {
    return this.locked(userId, async () => {
      const e = await this.mustGet(userId, id);
      if (!['DRAFT', 'READY', 'CONFIRMED'].includes(e.state)) throw new EngineError(`Cannot cancel a request in state ${e.state}. Orders already sent cannot be recalled.`);
      e.confirmTokenHash = undefined;
      this.move(e, 'CANCELLED', 'Cancelled by the owner');
      await this.d.store.saveExecution(e);
      return e;
    });
  }

  /**
   * The stop flag is raised immediately and WITHOUT waiting for the owner lock, so it takes effect even while an
   * execution is in flight (new submissions and automatic recovery check it). Then, under the lock, unsent reviews are
   * cancelled and any order that may still be resting on an exchange is cancelled and reported honestly.
   */
  async emergencyStop(userId: string, stopped: boolean): Promise<{ stopped: boolean; cancelled: number; outstanding: { executionId: string; exchange: string; orderId: string; status: string; cancelAttempted: boolean; filledQty: number }[]; exposure: { executionId: string; pair: string; unmatchedQty: number; exchange: string }[] }> {
    await this.d.store.setStopped(userId, stopped);
    return this.locked(userId, async () => {
      let cancelled = 0;
      const outstanding: { executionId: string; exchange: string; orderId: string; status: string; cancelAttempted: boolean; filledQty: number }[] = [];
      const exposure: { executionId: string; pair: string; unmatchedQty: number; exchange: string }[] = [];
      if (stopped) {
        const settings = await this.d.store.getSettings(userId);
        for (const e of await this.d.store.listExecutions(userId, 100)) {
          if (['DRAFT', 'READY', 'CONFIRMED'].includes(e.state)) {
            e.confirmTokenHash = undefined; this.move(e, 'CANCELLED', 'Emergency stop'); await this.d.store.saveExecution(e); cancelled++;
            continue;
          }
          let touched = false;
          for (const o of e.orders) {
            if (!['open', 'pending', 'unknown', 'timeout', 'partial'].includes(o.status)) continue;
            let attempted = false;
            if (o.exchangeOrderId && o.status !== 'pending') {
              try {
                const a = await this.d.adapterFor(userId, o.exchange, e.mode, settings);
                attempted = true;
                await a.cancelOrder(o.pair, o.exchangeOrderId);
                const after = await a.fetchOrder(o.pair, o.exchangeOrderId, o.id).catch(() => null);
                if (after) { o.status = after.status as OrderRecord['status']; o.filledQty = after.filledQty ?? o.filledQty; }
                this.event(e, 'emergency_cancel', `Emergency stop: cancel requested for ${o.leg} order on ${o.exchange}`, { status: o.status });
                touched = true;
              } catch (err: any) {
                this.event(e, 'emergency_cancel_failed', `Emergency stop: could not cancel ${o.leg} order on ${o.exchange}: ${String(err?.message || err).slice(0, 100)}`);
                touched = true;
              }
            }
            if (['open', 'pending', 'unknown', 'timeout', 'partial'].includes(o.status)) outstanding.push({ executionId: e.id, exchange: o.exchange, orderId: o.exchangeOrderId || o.id, status: o.status, cancelAttempted: attempted, filledQty: o.filledQty });
          }
          if (['UNHEDGED', 'RECOVERY', 'PARTIALLY_FILLED'].includes(e.state) && e.report && e.report.unmatchedQty > 0) {
            exposure.push({ executionId: e.id, pair: e.pair, unmatchedQty: e.report.unmatchedQty, exchange: e.report.unmatchedSide === 'base_long' ? e.buyExchange : e.sellExchange });
          }
          if (touched) { this.event(e, 'emergency_stop', 'Emergency stop recorded on this execution'); await this.d.store.saveExecution(e); }
        }
      }
      return { stopped, cancelled, outstanding, exposure };
    });
  }

  /** Owner confirms. The token proves this exact review was seen; qualification is re-run before anything is sent. */
  async confirm(userId: string, id: string, token: string): Promise<ExecutionRecord> {
    return this.locked(userId, async () => {
      const e = await this.mustGet(userId, id);
      if (e.state !== 'READY') throw new EngineError(`This request is ${e.state} and cannot be confirmed (it may already have been executed).`, 409);
      const given = crypto.createHash('sha256').update(String(token || '')).digest('hex');
      if (!e.confirmTokenHash || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(e.confirmTokenHash))) throw new EngineError('Invalid confirmation token. Review the opportunity again.', 403);
      if (this.now() - Date.parse(e.qualification?.evaluatedAt || e.createdAt) > READY_TTL_MS) throw new EngineError('The review is too old. Refresh it and confirm again.', 409);
      e.confirmTokenHash = undefined; // one-time
      this.move(e, 'CONFIRMED', 'Confirmed by the owner');
      await this.d.store.saveExecution(e);

      const settings = await this.d.store.getSettings(userId);
      // Revalidate immediately before sending (fresh data, fresh key permissions).
      let q: Qualification;
      try { q = await this.qualifyNow(userId, e, settings, true); }
      catch { this.move(e, 'FAILED', 'Revalidation could not run; nothing was sent'); await this.d.store.saveExecution(e); throw new EngineError('Could not revalidate. Nothing was sent.', 503); }
      e.qualification = q;
      if (!q.eligible || !q.calculation) {
        this.move(e, 'REJECTED', `Rejected at revalidation: ${q.failed.map((f) => f.label).join('; ')}`);
        await this.d.store.saveExecution(e);
        return e;
      }
      // Reserve daily capital/executions BEFORE sending, so a crash cannot leave the limits understated.
      await this.d.store.addDaily(userId, this.day(), e.investmentQuote, 0, 1);
      await this.run(userId, e, settings, q);
      // Realised P&L (actual fills and fees only) counts toward the daily loss limit; undeterminable results are not guessed.
      const rp = e.report?.realisedProfitQuote;
      if (rp != null && STABLES.includes(e.quote)) {
        await this.d.store.addDaily(userId, this.day(), 0, rp, 0);
      }
      return e;
    });
  }

  async reconcile(userId: string, id: string): Promise<ExecutionRecord> {
    return this.locked(userId, async () => {
      const e = await this.mustGet(userId, id);
      if (!['UNHEDGED', 'RECOVERY'].includes(e.state)) throw new EngineError(`Nothing to reconcile in state ${e.state}`);
      const settings = await this.d.store.getSettings(userId);
      this.move(e, 'RECONCILING', 'Owner requested reconciliation');
      await this.refreshOrders(userId, e, settings);
      this.finish(e);
      await this.d.store.saveExecution(e);
      return e;
    });
  }

  async get(userId: string, id: string) { return this.mustGet(userId, id); }
  async history(userId: string, limit = 50) { return this.d.store.listExecutions(userId, limit); }

  private async mustGet(userId: string, id: string): Promise<ExecutionRecord> {
    const e = await this.d.store.getExecution(userId, id);
    if (!e) throw new EngineError('Not found', 404);
    return e;
  }

  // ------------------------------------------------------------ execution

  private async sendOrder(a: ExchangeAdapter, o: OrderRecord): Promise<void> {
    const started = this.now();
    try {
      const res: OrderResult = await Promise.race([
        a.placeOrder({ pair: o.pair, side: o.side, type: o.type, qty: o.requestedQty, limitPrice: o.limitPrice, clientOrderId: o.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 32) }),
        new Promise<never>((_, rej) => setTimeout(() => rej(Object.assign(new Error('Order request timed out'), { code: 'TIMEOUT' })), this.orderTimeout)),
      ]);
      Object.assign(o, { exchangeOrderId: res.exchangeOrderId, status: res.status, filledQty: res.filledQty, avgPrice: res.avgPrice, feeQuote: res.feeQuote, feeKnown: res.feeKnown, error: res.error });
    } catch (err: any) {
      o.status = err?.code === 'TIMEOUT' ? 'timeout' : 'unknown';
      o.error = String(err?.message || err).slice(0, 160); // never includes credentials
    }
    o.updatedAt = new Date(this.now()).toISOString();
    void started;
  }

  private async run(userId: string, e: ExecutionRecord, settings: FastSettings, q: Qualification) {
    const c = q.calculation!;
    e.startedAt = new Date(this.now()).toISOString();
    this.move(e, 'EXECUTING', 'Sending both orders (price-capped, immediate-or-cancel)');
    const mk = (leg: 'buy' | 'sell', ex: string, side: 'buy' | 'sell', limit: number): OrderRecord => ({
      id: `${e.id}_${leg}`, executionId: e.id, leg, exchange: ex, pair: e.pair, side, type: 'limit_ioc', requestedQty: c.quantity, limitPrice: limit,
      status: 'pending', filledQty: 0, avgPrice: 0, feeQuote: 0, feeKnown: false, createdAt: new Date(this.now()).toISOString(), updatedAt: new Date(this.now()).toISOString(),
    });
    const buyO = mk('buy', e.buyExchange, 'buy', c.buy.limitPrice), sellO = mk('sell', e.sellExchange, 'sell', c.sell.limitPrice);
    e.orders.push(buyO, sellO);
    await this.d.store.saveExecution(e); // record intent BEFORE sending, so a crash is visible
    let buyA: ExchangeAdapter, sellA: ExchangeAdapter;
    try {
      [buyA, sellA] = await Promise.all([this.d.adapterFor(userId, e.buyExchange, e.mode, settings), this.d.adapterFor(userId, e.sellExchange, e.mode, settings)]);
    } catch {
      this.move(e, 'FAILED', 'Could not open the exchange connections; no orders were sent');
      await this.d.store.saveExecution(e); return;
    }
    // Orders are NOT atomic: both are sent together, then reality is assessed leg by leg. No blind retries.
    await Promise.all([this.sendOrder(buyA, buyO), this.sendOrder(sellA, sellO)]);
    this.event(e, 'orders', 'Both orders answered', { buy: buyO.status, sell: sellO.status });
    await this.refreshOrders(userId, e, settings, true);
    this.finish(e);
    // Recovery policy for unmatched exposure
    if (e.state === 'UNHEDGED') await this.maybeRecover(userId, e, settings);
    await this.d.store.saveExecution(e);
  }

  /** Look up orders whose outcome is unknown (timeout / lost reply). A lookup only: never places a second order. */
  private async refreshOrders(userId: string, e: ExecutionRecord, settings: FastSettings, firstPass = false) {
    for (const o of e.orders) {
      if (!['unknown', 'timeout', 'open', 'pending'].includes(o.status)) continue;
      try {
        const a = await this.d.adapterFor(userId, o.exchange, e.mode, settings);
        const r = await a.fetchOrder(o.pair, o.exchangeOrderId || '', o.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 32));
        if (r.status !== 'unknown') {
          Object.assign(o, { exchangeOrderId: r.exchangeOrderId || o.exchangeOrderId, status: r.status, filledQty: r.filledQty, avgPrice: r.avgPrice, feeQuote: r.feeQuote, feeKnown: r.feeKnown, error: undefined });
          o.updatedAt = new Date(this.now()).toISOString();
          this.event(e, 'reconcile', `${o.leg} order resolved as ${o.status}`, { filled: o.filledQty });
        } else if (!firstPass) this.event(e, 'reconcile', `${o.leg} order still unknown on ${o.exchange}`);
      } catch (err: any) {
        this.event(e, 'reconcile_error', `Could not read ${o.leg} order on ${o.exchange}: ${String(err?.message || err).slice(0, 100)}`);
      }
    }
  }

  /** Decide the final state from what actually filled. */
  private finish(e: ExecutionRecord) {
    const buy = e.orders.find((o) => o.leg === 'buy')!, sell = e.orders.find((o) => o.leg === 'sell')!;
    const unknown = e.orders.some((o) => ['unknown', 'timeout', 'pending', 'open'].includes(o.status));
    const matched = Math.min(buy.filledQty, sell.filledQty);
    const unmatched = Math.abs(buy.filledQty - sell.filledQty);
    const want = buy.requestedQty;
    const exposureFree = !unknown && unmatched <= Math.max(DUST, want * 1e-6);
    const none = buy.filledQty <= 0 && sell.filledQty <= 0 && !unknown;

    if (e.state === 'EXECUTING') {
      if (none) { this.move(e, 'FAILED', 'Neither order filled. No exposure.'); }
      else if (exposureFree && matched + DUST >= want) { this.move(e, 'HEDGED', 'Both legs filled'); }
      else if (matched > 0 && !unknown) { this.move(e, 'PARTIALLY_FILLED', 'Partial fills'); }
      else { this.move(e, 'UNHEDGED', unknown ? 'An order outcome is unknown; treating exposure as possible' : 'One leg filled without the other'); }
    }
    if (e.state === 'PARTIALLY_FILLED') {
      if (exposureFree) this.move(e, 'HEDGED', 'Matched quantity is fully hedged');
      else this.move(e, 'UNHEDGED', `Unmatched ${unmatched.toFixed(8)} ${e.pair.split('/')[0]}`);
    }
    if (e.state === 'HEDGED') this.move(e, 'RECONCILING', 'Reconciling fills and fees');
    if (e.state === 'RECONCILING') {
      e.report = this.buildReport(e);
      if (exposureFree && e.report.outcome === 'completed') this.move(e, 'COMPLETED', 'Completed with no open exposure');
      else if (none) this.move(e, 'FAILED', 'Nothing filled');
      else this.move(e, 'UNHEDGED', 'Exposure remains after reconciliation');
    }
    if (!e.report) e.report = this.buildReport(e);
    e.finishedAt = ['COMPLETED', 'FAILED'].includes(e.state) ? new Date(this.now()).toISOString() : e.finishedAt;
    e.report = this.buildReport(e);
  }

  private async maybeRecover(userId: string, e: ExecutionRecord, settings: FastSettings) {
    const buy = e.orders.find((o) => o.leg === 'buy')!, sell = e.orders.find((o) => o.leg === 'sell')!;
    const unknown = e.orders.some((o) => ['unknown', 'timeout', 'pending', 'open'].includes(o.status));
    const stopped = await this.d.store.isStopped(userId);
    if (settings.recoveryPolicy !== 'unwind_at_market' || unknown || stopped) {
      this.event(e, 'recovery_skipped', stopped ? 'Emergency stop is active: holding the position' : unknown ? 'An order outcome is unknown: holding and alerting, no automatic trading' : 'Recovery policy is hold-and-alert: position left untouched', { unmatched: Math.abs(buy.filledQty - sell.filledQty) });
      return;
    }
    const extra = buy.filledQty - sell.filledQty;
    const side: 'buy' | 'sell' = extra > 0 ? 'sell' : 'buy'; // bought more than sold -> sell the extra where we hold it (buy exchange); sold more -> buy back on the sell exchange
    const ex = extra > 0 ? e.buyExchange : e.sellExchange;
    const a = await this.d.adapterFor(userId, ex, e.mode, settings);
    const book = await a.getBook(e.pair).catch(() => null);
    const rules = await a.getRules(e.pair).catch(() => null);
    const qty = floorToStep(Math.abs(extra), rules?.qtyStep || 0);
    const ref = extra > 0 ? buy.avgPrice : sell.avgPrice;
    const levels = book ? (side === 'sell' ? book.bids : book.asks) : [];
    const px = levels[0]?.[0] || 0;
    const lossPct = ref > 0 && px > 0 ? (side === 'sell' ? (ref - px) / ref : (px - ref) / ref) * 100 : Infinity;
    if (!(qty > 0) || !(px > 0) || lossPct > settings.unwindMaxLossPct || (rules && qty < rules.minBaseQty)) {
      this.event(e, 'recovery_skipped', `Unwind not done: estimated loss ${Number.isFinite(lossPct) ? lossPct.toFixed(2) + '%' : 'unknown'} vs limit ${settings.unwindMaxLossPct}%, or the leftover is below the exchange minimum. Position held.`);
      return;
    }
    this.move(e, 'RECOVERY', `Unwinding ${qty} ${e.pair.split('/')[0]} at market on ${ex} (policy: unwind_at_market)`);
    const o: OrderRecord = {
      id: `${e.id}_recovery`, executionId: e.id, leg: 'recovery', exchange: ex, pair: e.pair, side, type: 'market', requestedQty: qty,
      status: 'pending', filledQty: 0, avgPrice: 0, feeQuote: 0, feeKnown: false, createdAt: new Date(this.now()).toISOString(), updatedAt: new Date(this.now()).toISOString(),
    };
    e.orders.push(o);
    await this.sendOrder(a, o); // single attempt, never retried
    this.event(e, 'recovery', `Recovery order ${o.status}`, { filled: o.filledQty });
    const buyQty = buy.filledQty + (o.side === 'buy' ? o.filledQty : 0), sellQty = sell.filledQty + (o.side === 'sell' ? o.filledQty : 0);
    // after a successful unwind, the unhedged remainder shrinks by the recovery fill
    const remaining = Math.abs((buy.filledQty - (o.side === 'sell' ? o.filledQty : 0)) - (sell.filledQty - (o.side === 'buy' ? o.filledQty : 0)));
    void buyQty; void sellQty;
    this.move(e, 'RECONCILING', 'Reconciling after recovery');
    e.report = this.buildReport(e);
    if (remaining <= Math.max(DUST, buy.requestedQty * 1e-6) && !['unknown', 'timeout'].includes(o.status)) {
      this.move(e, 'COMPLETED', 'Exposure closed by the recovery order (reduced size, see report)');
      e.finishedAt = new Date(this.now()).toISOString();
    } else this.move(e, 'UNHEDGED', 'Exposure remains after the recovery attempt. Manual attention needed.');
    e.report = this.buildReport(e);
  }

  buildReport(e: ExecutionRecord): ExecutionReport {
    const buy = e.orders.find((o) => o.leg === 'buy'), sell = e.orders.find((o) => o.leg === 'sell');
    const rec = e.orders.filter((o) => o.leg === 'recovery');
    const bq = buy?.filledQty || 0, sq = sell?.filledQty || 0;
    const recBuy = rec.filter((o) => o.side === 'buy').reduce((a, o) => a + o.filledQty, 0), recSell = rec.filter((o) => o.side === 'sell').reduce((a, o) => a + o.filledQty, 0);
    const netBase = bq + recBuy - sq - recSell; // >0: still holding extra base, <0: short of base vs. start
    const matched = Math.min(bq, sq);
    const fees = e.orders.reduce((a, o) => a + (o.feeKnown || o.filledQty === 0 ? o.feeQuote : o.feeQuote), 0);
    const feesKnown = e.orders.every((o) => o.filledQty === 0 || o.feeKnown);
    const cash = (o?: OrderRecord) => (o ? o.filledQty * o.avgPrice : 0);
    const flat = Math.abs(netBase) <= Math.max(DUST, (buy?.requestedQty || 0) * 1e-6) && !e.orders.some((o) => ['unknown', 'timeout', 'pending', 'open'].includes(o.status));
    const spent = e.orders.filter((o) => o.side === 'buy').reduce((a, o) => a + cash(o), 0), got = e.orders.filter((o) => o.side === 'sell').reduce((a, o) => a + cash(o), 0);
    const realised = flat && feesKnown && (bq > 0 || sq > 0) ? got - spent - fees : null;
    const est = e.qualification?.calculation?.netProfitQuote ?? 0;
    const outcome: ExecutionReport['outcome'] = e.state === 'CANCELLED' ? 'cancelled' : bq <= 0 && sq <= 0 && !e.orders.some((o) => ['unknown', 'timeout'].includes(o.status)) ? 'failed' : flat ? 'completed' : 'unhedged';
    const notes: string[] = [];
    if (!feesKnown) notes.push('Some actual fees could not be read from the exchange, so realised profit is not stated.');
    if (!flat) notes.push('This is NOT a completed arbitrage: part of the position is unhedged or an order outcome is unknown.');
    if (rec.length) notes.push('A recovery order was used; compare filled sizes against the requested amount.');
    return {
      requestedInvestmentQuote: e.investmentQuote, buyFilledQty: bq, sellFilledQty: sq, matchedQty: matched, unmatchedQty: Math.abs(netBase),
      unmatchedSide: Math.abs(netBase) <= DUST ? 'none' : netBase > 0 ? 'base_long' : 'base_short',
      avgBuyPrice: buy?.avgPrice || 0, avgSellPrice: sell?.avgPrice || 0, actualFeesQuote: fees, feesFullyKnown: feesKnown,
      estimatedNetProfitQuote: est, realisedProfitQuote: realised, realisedRoiPct: realised !== null && spent > 0 ? (realised / spent) * 100 : null,
      durationMs: e.startedAt ? Date.parse(e.finishedAt || new Date(this.now()).toISOString()) - Date.parse(e.startedAt) : 0, outcome, notes,
    };
  }
}
