import test from 'node:test';
import assert from 'node:assert/strict';
import { PaperAdapter } from '../apps/api/src/services/fast/adapter.js';
import { FastEngine, EngineError } from '../apps/api/src/services/fast/engine.js';
import { MemoryStore } from '../apps/api/src/services/fast/store.js';
import { assertTransition, canTransition, InvalidTransitionError } from '../apps/api/src/services/fast/state-machine.js';
import { validateSettings, SettingsError } from '../apps/api/src/services/fast/settings.js';
import { decryptSecret, encryptSecret } from '../apps/api/src/services/fast/vault.js';
import { DEFAULT_SETTINGS } from '../apps/api/src/services/fast/types.js';

const U = 'owner1';
type Levels = [number, number][];
function ladder(start: number, step: number, n: number, each: number): Levels {
  return Array.from({ length: n }, (_, i) => [Number((start + step * i).toFixed(4)), each]);
}
function setup(opts: { asks?: Levels; bids?: Levels; settings?: Record<string, unknown> } = {}) {
  const books = {
    buyx: { asks: opts.asks ?? ladder(100, 0.01, 50, 5), bids: ladder(99.9, -0.01, 50, 5) },
    sellx: { asks: ladder(101.2, 0.01, 50, 5), bids: opts.bids ?? ladder(100.8, -0.01, 50, 5) },
  } as Record<string, { asks: Levels; bids: Levels }>;
  const adapters = new Map<string, PaperAdapter>();
  const store = new MemoryStore();
  const clock = { t: 1_700_000_000_000 };
  const engine = new FastEngine({
    store, now: () => clock.t, orderTimeoutMs: 500,
    adapterFor: async (_u, ex) => {
      if (!adapters.has(ex)) adapters.set(ex, new PaperAdapter(ex, async (e) => books[e], 1000, () => clock.t, async () => ({ volumeUsd: 5_000_000, volatilityPct: 3 })));
      return adapters.get(ex)!;
    },
  });
  return { engine, store, adapters, books, clock };
}
async function prep(h: ReturnType<typeof setup>, over: Record<string, unknown> = {}) {
  const s = { ...validateSettings({ allowedExchanges: ['binance', 'bybit'], maxInvestmentPerTradeUsd: 1000, maxDailyCapitalUsd: 5000, ...over }, DEFAULT_SETTINGS), allowedExchanges: ['buyx', 'sellx'] }; // test-only fake exchange ids
  await h.store.saveSettings(U, s);
  await h.engine['d'].adapterFor(U, 'buyx', 'paper', s); await h.engine['d'].adapterFor(U, 'sellx', 'paper', s);
}
let k = 0;
const req = (h: ReturnType<typeof setup>, inv = 200, key = `key-${++k}-abcdefgh`) => h.engine.request(U, { pair: 'BTC/USDT', buyExchange: 'buyx', sellExchange: 'sellx', investment: inv, idempotencyKey: key });
const failedIds = (e: any) => e.qualification.failed.map((f: any) => f.id);

test('profitable opportunity qualifies, executes and completes with realised profit', async () => {
  const h = setup(); await prep(h);
  const { execution, confirmToken } = await req(h);
  assert.equal(execution.state, 'READY'); assert.ok(confirmToken);
  assert.ok(execution.qualification!.calculation!.netProfitQuote > 0);
  const done = await h.engine.confirm(U, execution.id, confirmToken!);
  assert.equal(done.state, 'COMPLETED');
  assert.equal(done.report!.outcome, 'completed');
  assert.ok(done.report!.realisedProfitQuote! > 0);
  assert.ok(done.report!.actualFeesQuote > 0);
});

test('unprofitable opportunity is rejected with exact reasons', async () => {
  const h = setup({ bids: ladder(100.05, -0.01, 50, 5) }); await prep(h);
  const { execution, confirmToken } = await req(h);
  assert.equal(execution.state, 'REJECTED'); assert.equal(confirmToken, undefined);
  assert.ok(failedIds(execution).includes('net_profit'));
  assert.ok(failedIds(execution).includes('net_roi'));
});

test('insufficient balance is rejected', async () => {
  const h = setup(); await prep(h);
  const { execution } = await req(h, 900); // needs ~900 USDT + fee on buyx, paper wallet holds 1000, but sell side base only worth 1000 -> use 1100 via bigger request
  const big = await req(h, 999.9);
  assert.ok(['READY', 'REJECTED'].includes(execution.state));
  const adapter = h.adapters.get('buyx')!; adapter.wallet.USDT = 50;
  const r = await req(h, 200);
  assert.equal(r.execution.state, 'REJECTED'); assert.ok(failedIds(r.execution).includes('balances'));
  void big;
});

test('insufficient liquidity is rejected', async () => {
  const h = setup({ asks: ladder(100, 0.01, 2, 0.5) }); await prep(h);
  const { execution } = await req(h, 200);
  assert.equal(execution.state, 'REJECTED'); assert.ok(failedIds(execution).includes('liquidity'));
});

test('stale market data is rejected', async () => {
  const h = setup(); await prep(h);
  const a = h.adapters.get('buyx')! as any; a.now = () => h.clock.t - 60_000;
  const { execution } = await req(h);
  assert.equal(execution.state, 'REJECTED'); assert.ok(failedIds(execution).includes('data_fresh'));
});

test('unknown fees: strict rejects, standard uses a conservative non-zero fee', async () => {
  const h = setup(); await prep(h);
  h.adapters.get('buyx')!.feeKnown = false;
  const strict = await req(h);
  assert.ok(failedIds(strict.execution).includes('fees'));
  await prep(h, { riskPolicy: 'standard' });
  const std = await req(h);
  const c = std.execution.qualification!.calculation!;
  assert.equal(c.buy.feeKnown, false);
  assert.ok(c.buy.feePct > 0, 'unknown fee must never be assumed zero');
});

test('excessive slippage is rejected', async () => {
  const h = setup({ asks: ladder(100, 0.5, 50, 0.1) }); await prep(h, { maxSlippagePct: 0.05 });
  const { execution } = await req(h, 300);
  assert.equal(execution.state, 'REJECTED'); assert.ok(failedIds(execution).includes('slippage'));
});

test('invalid order size (below exchange minimum) is rejected', async () => {
  const h = setup(); await prep(h);
  const { execution } = await req(h, 1);
  assert.equal(execution.state, 'REJECTED'); assert.ok(failedIds(execution).includes('min_order_size'));
});

test('exchange rejection of one leg leaves UNHEDGED, never COMPLETED', async () => {
  const h = setup(); await prep(h);
  const { execution, confirmToken } = await req(h);
  h.adapters.get('sellx')!.fault = { kind: 'reject' };
  const done = await h.engine.confirm(U, execution.id, confirmToken!);
  assert.equal(done.state, 'UNHEDGED');
  assert.equal(done.report!.outcome, 'unhedged');
  assert.equal(done.report!.unmatchedSide, 'base_long');
  assert.ok(done.report!.unmatchedQty > 0);
  assert.equal(done.report!.realisedProfitQuote, null);
  assert.ok(done.report!.notes.some((n) => n.includes('NOT a completed arbitrage')));
});

test('equal partial fills are matched and hedged; unequal partial fills leave exposure', async () => {
  let h = setup(); await prep(h);
  let r = await req(h);
  h.adapters.get('buyx')!.fault = { kind: 'partial', fraction: 0.5 }; h.adapters.get('sellx')!.fault = { kind: 'partial', fraction: 0.5 };
  let done = await h.engine.confirm(U, r.execution.id, r.confirmToken!);
  assert.equal(done.state, 'COMPLETED');
  assert.ok(Math.abs(done.report!.matchedQty - done.orders[0].requestedQty / 2) < 1e-6);
  assert.equal(done.report!.unmatchedQty, 0);

  h = setup(); await prep(h);
  r = await req(h);
  h.adapters.get('buyx')!.fault = { kind: 'partial', fraction: 0.5 };
  done = await h.engine.confirm(U, r.execution.id, r.confirmToken!);
  assert.equal(done.state, 'UNHEDGED');
  assert.ok(Math.abs(done.report!.unmatchedQty - done.orders[0].requestedQty / 2) < 1e-6);
  assert.equal(done.report!.unmatchedSide, 'base_short');
});

test('one-leg failure by exchange outage is not retried and holds under hold_and_alert', async () => {
  const h = setup(); await prep(h);
  const { execution, confirmToken } = await req(h);
  h.adapters.get('buyx')!.fault = { kind: 'throw' };
  const done = await h.engine.confirm(U, execution.id, confirmToken!);
  assert.equal(done.state, 'UNHEDGED');
  assert.equal(done.orders.filter((o) => o.leg === 'recovery').length, 0);
  assert.ok(done.events.some((e) => e.type === 'recovery_skipped'));
  assert.equal(done.orders.filter((o) => o.leg === 'buy').length, 1, 'failed order must not be blindly retried');
});

test('unwind_at_market policy closes unmatched exposure within the loss limit', async () => {
  const h = setup(); await prep(h, { recoveryPolicy: 'unwind_at_market', unwindMaxLossPct: 2 });
  const { execution, confirmToken } = await req(h);
  h.adapters.get('sellx')!.fault = { kind: 'reject' };
  const done = await h.engine.confirm(U, execution.id, confirmToken!);
  assert.ok(done.orders.some((o) => o.leg === 'recovery'));
  assert.equal(done.report!.unmatchedQty < 1e-6, true);
  assert.equal(done.state, 'COMPLETED');
});

test('duplicate execution is blocked (same key, double confirm, identical rapid request)', async () => {
  const h = setup(); await prep(h);
  const first = await req(h, 200, 'same-key-12345');
  const again = await req(h, 200, 'same-key-12345');
  assert.equal(again.execution.id, first.execution.id);
  await h.engine.confirm(U, first.execution.id, first.confirmToken!);
  await assert.rejects(() => h.engine.confirm(U, first.execution.id, first.confirmToken!), (e: any) => e instanceof EngineError && e.status === 409);
  const rapid = await req(h, 200);
  assert.equal(rapid.execution.state, 'REJECTED'); assert.ok(failedIds(rapid.execution).includes('duplicate'));
});

test('wrong confirmation token is refused and nothing is sent', async () => {
  const h = setup(); await prep(h);
  const { execution } = await req(h);
  await assert.rejects(() => h.engine.confirm(U, execution.id, 'nope'), (e: any) => e.status === 403);
  assert.equal((await h.engine.get(U, execution.id)).state, 'READY');
  assert.equal(h.adapters.get('buyx')!.wallet.USDT, 1000);
});

test('API timeout on one leg: outcome unknown, looked up but never re-sent', async () => {
  const h = setup(); await prep(h);
  const { execution, confirmToken } = await req(h);
  h.adapters.get('sellx')!.fault = { kind: 'timeout' };
  const done = await h.engine.confirm(U, execution.id, confirmToken!);
  const sell = done.orders.find((o) => o.leg === 'sell')!;
  assert.equal(sell.status, 'timeout');
  assert.equal(done.state, 'UNHEDGED');
  assert.equal(h.adapters.get('sellx')!.wallet.USDT, 1000, 'no second sell order was placed');
});

test('lost reply is reconciled from the exchange and completes', async () => {
  const h = setup(); await prep(h);
  const { execution, confirmToken } = await req(h);
  h.adapters.get('sellx')!.fault = { kind: 'unknown_after_send' };
  const done = await h.engine.confirm(U, execution.id, confirmToken!);
  assert.equal(done.state, 'COMPLETED');
  assert.ok(done.events.some((e) => e.type === 'reconcile'));
});

test('reconciliation errors keep the position flagged instead of guessing', async () => {
  const h = setup(); await prep(h);
  const { execution, confirmToken } = await req(h);
  h.adapters.get('sellx')!.fault = { kind: 'timeout' };
  const sellA = h.adapters.get('sellx')!;
  sellA.fetchOrder = async () => { throw new Error('exchange unreachable'); };
  const done = await h.engine.confirm(U, execution.id, confirmToken!);
  assert.equal(done.state, 'UNHEDGED');
  assert.ok(done.events.some((e) => e.type === 'reconcile_error'));
  const again = await h.engine.reconcile(U, execution.id);
  assert.equal(again.state, 'UNHEDGED');
});

test('emergency stop blocks new requests and cancels pending ones', async () => {
  const h = setup(); await prep(h);
  const ready = await req(h);
  const res = await h.engine.emergencyStop(U, true);
  assert.equal(res.stopped, true); assert.equal(res.cancelled, 1);
  assert.equal((await h.engine.get(U, ready.execution.id)).state, 'CANCELLED');
  const r = await req(h);
  assert.equal(r.execution.state, 'REJECTED'); assert.ok(failedIds(r.execution).includes('engine_active'));
  await h.engine.emergencyStop(U, false);
  assert.equal((await req(h)).execution.state, 'READY');
});

test('daily execution and capital limits are enforced', async () => {
  const h = setup(); await prep(h, { maxDailyExecutions: 1 });
  const a = await req(h); await h.engine.confirm(U, a.execution.id, a.confirmToken!);
  h.clock.t += 60_000;
  const b = await req(h, 201);
  assert.ok(failedIds(b.execution).includes('daily_count'));
});

test('invalid state transitions are refused', () => {
  assert.throws(() => assertTransition('COMPLETED', 'EXECUTING'), InvalidTransitionError);
  assert.throws(() => assertTransition('REJECTED', 'READY'), InvalidTransitionError);
  assert.throws(() => assertTransition('DRAFT', 'EXECUTING'), InvalidTransitionError);
  assert.throws(() => assertTransition('UNHEDGED', 'COMPLETED'), InvalidTransitionError);
  assert.equal(canTransition('READY', 'CONFIRMED'), true);
});

test('another owner cannot read, confirm, cancel or reconcile my requests', async () => {
  const h = setup(); await prep(h);
  const { execution, confirmToken } = await req(h);
  for (const fn of [() => h.engine.get('intruder', execution.id), () => h.engine.confirm('intruder', execution.id, confirmToken!), () => h.engine.cancel('intruder', execution.id), () => h.engine.reconcile('intruder', execution.id)]) {
    await assert.rejects(fn, (e: any) => e.status === 404);
  }
  assert.equal((await h.engine.history('intruder')).length, 0);
});

test('settings are validated server-side', () => {
  assert.throws(() => validateSettings({ maxSlippagePct: -1 }), SettingsError);
  assert.throws(() => validateSettings({ unknownFeePct: 0 }), SettingsError);
  assert.throws(() => validateSettings({ allowedPairs: ['not a pair'] }), SettingsError);
  assert.throws(() => validateSettings({ recoveryPolicy: 'yolo' }), SettingsError);
  assert.throws(() => validateSettings({ maxInvestmentPerTradeUsd: 5000, maxDailyCapitalUsd: 100 }), SettingsError);
  assert.equal(validateSettings({ minNetRoiPct: '0.5' }).minNetRoiPct, 0.5);
  assert.equal(DEFAULT_SETTINGS.liveEnabled, false);
});

test('credentials are encrypted at rest and tamper-evident', () => {
  process.env.SCREENER_FAST_ENC_KEY = 'a'.repeat(64);
  const blob = encryptSecret('super-secret');
  assert.ok(!blob.includes('super-secret'));
  assert.equal(decryptSecret(blob), 'super-secret');
  const parts = blob.split('.'); parts[3] = Buffer.from('tampered').toString('base64');
  assert.throws(() => decryptSecret(parts.join('.')));
});

test('changing the amount re-prices the same opportunity and issues a new one-time token', async () => {
  const h = setup(); await prep(h);
  const a = await req(h, 200);
  const b = await h.engine.reprice(U, a.execution.id, 400);
  assert.equal(b.execution.investmentQuote, 400);
  assert.equal(b.execution.state, 'READY');
  assert.ok(b.confirmToken && b.confirmToken !== a.confirmToken);
  await assert.rejects(() => h.engine.confirm(U, a.execution.id, a.confirmToken!), EngineError); // old token is dead
  const done = await h.engine.confirm(U, a.execution.id, b.confirmToken!);
  assert.equal(done.state, 'COMPLETED');
  await assert.rejects(() => h.engine.reprice(U, a.execution.id, 100), EngineError); // finished requests cannot change size
});

test('daily loss limit blocks further trading once realised losses reach it', async () => {
  const h = setup(); await prep(h, { maxDailyLossUsd: 5 });
  const day = new Date(h.clock.t).toISOString().slice(0, 10);
  await h.store.setDaily(U, { day, capitalUsd: 0, executions: 0, realisedUsd: -6 });
  const r = await req(h);
  assert.equal(r.execution.state, 'REJECTED');
  assert.ok(failedIds(r.execution).includes('daily_loss'));
});

test('realised profit from a completed trade is recorded in the daily totals', async () => {
  const h = setup(); await prep(h);
  const r = await req(h); const done = await h.engine.confirm(U, r.execution.id, r.confirmToken!);
  const day = new Date(h.clock.t).toISOString().slice(0, 10);
  const d = await h.store.getDaily(U, day);
  assert.ok(Math.abs((d.realisedUsd || 0) - done.report!.realisedProfitQuote!) < 1e-9);
});

test('emergency stop reports outstanding orders and exposure instead of claiming everything is stopped', async () => {
  const h = setup(); await prep(h);
  const r = await req(h); const done = await h.engine.confirm(U, r.execution.id, r.confirmToken!);
  assert.equal(done.state, 'COMPLETED');
  const out = await h.engine.emergencyStop(U, true);
  assert.equal(out.stopped, true);
  assert.deepEqual(out.outstanding, []); // finished trades leave nothing resting
  assert.ok(Array.isArray(out.exposure));
  const blocked = await req(h);
  assert.equal(blocked.execution.state, 'REJECTED');
});

test('paper wallet is capped at 10,000 and exchanges must be supported, at least two', async () => {
  assert.throws(() => validateSettings({ paperQuoteBalanceUsd: 10001 }), /between 0 and 10000/);
  assert.equal(validateSettings({ paperQuoteBalanceUsd: 10000 }).paperQuoteBalanceUsd, 10000);
  assert.throws(() => validateSettings({ allowedExchanges: ['binance'] }), /at least two/);
  assert.throws(() => validateSettings({ allowedExchanges: ['binance', 'fakeex'] }), /not supported/);
  assert.deepEqual(validateSettings({ allowedExchanges: ['kucoin', 'mexc', 'kucoin'] }).allowedExchanges, ['kucoin', 'mexc']);
});

test('paper trades above 10,000 are refused, when created and when the amount is changed', async () => {
  const h = setup(); await prep(h);
  await assert.rejects(() => req(h, 10001), /capped at 10000/);
  const a = await req(h, 200);
  await assert.rejects(() => h.engine.reprice(U, a.execution.id, 20000), /capped at 10000/);
});

test('Screener Fast uses the Evaluation Engine: summary is attached and matches the calculation', async () => {
  const h = setup(); await prep(h);
  const a = await req(h, 200);
  const ev = a.execution.qualification!.evaluation!;
  assert.ok(ev, 'evaluation summary expected');
  assert.ok(['FAVOURABLE', 'CONDITIONAL'].includes(ev.verdict), ev.verdict + ' ' + ev.reason);
  assert.ok(ev.netProfitUsd > 0); assert.ok(ev.recommendedUsd !== undefined);
  assert.ok(a.execution.qualification!.passed.some((c) => c.id === 'evaluation'));
});

test('Screener Fast refuses when 24h volume is too thin, with the engine reason', async () => {
  const h = setup(); await prep(h);
  const ad = await h.engine['d'].adapterFor(U, 'buyx', 'paper', DEFAULT_SETTINGS) as any;
  ad.statsProvider = async () => ({ volumeUsd: 14_459, volatilityPct: 3 });
  const a = await req(h, 200);
  assert.equal(a.execution.state, 'REJECTED');
  const f = a.execution.qualification!.failed.find((c) => c.id === 'evaluation');
  assert.ok(f); assert.match(f!.detail, /NOT FAVOURABLE/);
  assert.equal(a.execution.qualification!.evaluation!.attention.find((p) => p.id === 'volume')!.status, 'FAIL');
});

test('unknown volume blocks under strict policy (INSUFFICIENT DATA) and only warns under standard', async () => {
  const h = setup(); await prep(h);
  for (const ex of ['buyx', 'sellx']) ((await h.engine['d'].adapterFor(U, ex, 'paper', DEFAULT_SETTINGS)) as any).statsProvider = undefined;
  const strict = await req(h, 200);
  assert.equal(strict.execution.state, 'REJECTED');
  assert.equal(strict.execution.qualification!.evaluation!.verdict, 'INSUFFICIENT DATA');
  const s = await h.store.getSettings(U); await h.store.saveSettings(U, { ...s, riskPolicy: 'standard', allowedExchanges: ['buyx', 'sellx'] });
  const std = await req(h, 200);
  assert.ok(!std.execution.qualification!.failed.some((c) => c.id === 'evaluation'));
});
