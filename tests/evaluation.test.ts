import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, simulate, searchSizes, DEFAULT_EVAL_CONFIG, type EvalInput, type Level } from '../apps/api/src/services/evaluation/engine.js';

const ladder = (p: number, step: number, n: number, amt: number): Level[] => Array.from({ length: n }, (_, i) => [p + step * i, amt] as Level);
const base = (over: Partial<EvalInput> = {}): EvalInput => ({
  pair: 'BTC/USDT', buyExchange: 'Binance', sellExchange: 'Bybit',
  asks: ladder(100, 0.02, 300, 50), bids: ladder(101.5, -0.02, 300, 50), quoteUsd: 1, capitalUsd: 1000, mode: 'prefunded',
  buyFeePct: 0.1, sellFeePct: 0.1, transferFeeUsd: null, transferAvailable: null, buyBookAgeSec: 1, sellBookAgeSec: 1, quotedPriceAgeSec: 2,
  buyConnected: true, sellConnected: true, pairValid: true, volumeBuyUsd: 5e6, volumeSellUsd: 5e6,
  minOrderQuoteBuy: 5, minOrderQuoteSell: 5, minOrderBaseBuy: 0.0001, minOrderBaseSell: 0.0001, buyTradable: true, sellTradable: true, volatilityPct: 3, ...over,
});
const sim = (asks: Level[], bids: Level[], over: any = {}) => ({ asks, bids, quoteUsd: 1, mode: 'prefunded' as const, buyFeePct: 0.1, sellFeePct: 0.1, transferFeeUsd: 0, rebalanceCostPct: 0, ...over });
const status = (e: ReturnType<typeof evaluate>, id: string) => e.params.find((p) => p.id === id)!.status;

test('independent hand calculation: single-level books, 0.1% fees', () => {
  const r = simulate(sim([[100, 1000]], [[102, 1000]]), 1000);
  const qty = 1000 / (100 * 1.001);                       // fee paid on top of the notional
  const expected = qty * 102 * (1 - 0.001) - 1000;        // closed form, written differently from the engine
  assert.ok(Math.abs(r.netProfitUsd - expected) < 1e-6, `${r.netProfitUsd} vs ${expected}`);
  assert.ok(Math.abs(r.avgBuy - 100) < 1e-9 && Math.abs(r.avgSell - 102) < 1e-9);
  assert.equal(r.slippageUsd, 0);
});

test('positive net-profit opportunity is FAVOURABLE and every figure agrees', () => {
  const e = evaluate(base());
  assert.equal(e.verdict, 'FAVOURABLE'); assert.ok(e.selected.netProfitUsd > 10); assert.equal(e.executeAllowed, true);
});

test('negative net profit (spread smaller than fees) is NOT FAVOURABLE and execute is blocked', () => {
  const e = evaluate(base({ asks: ladder(100, 0.01, 300, 50), bids: ladder(100.1, -0.01, 300, 50) }));
  assert.equal(e.verdict, 'NOT FAVOURABLE'); assert.ok(e.selected.netProfitUsd < 0); assert.equal(e.executeAllowed, false);
  assert.equal(status(e, 'netProfit'), 'FAIL');
});

test('large gross spread but negative executable profit: thin books make the headline spread unreal', () => {
  // best prices show a 5% spread, but only $50 sits there; the rest of a $1,000 order walks into much worse levels
  const asks: Level[] = [[100, 0.5], [104, 100]]; const bids: Level[] = [[105, 0.5], [97, 100]];
  const e = evaluate(base({ asks, bids }));
  assert.ok(e.selected.grossSpreadPct > 4.9);
  assert.ok(e.selected.netProfitUsd < 0, `net ${e.selected.netProfitUsd}`);
  assert.equal(e.verdict, 'NOT FAVOURABLE');
  assert.ok(e.selected.sellSlippagePct > 3);
});

test('insufficient buy liquidity', () => {
  const e = evaluate(base({ asks: [[100, 1], [100.1, 1]] }));
  assert.ok(e.selected.buyFillPct < 25); assert.equal(status(e, 'buyDepth'), 'FAIL'); assert.equal(e.verdict, 'NOT FAVOURABLE');
});

test('insufficient sell liquidity leaves unsold coins', () => {
  const e = evaluate(base({ bids: [[101.5, 1], [101.4, 1]] }));
  assert.ok(e.selected.sellFillPct < 25); assert.ok(e.selected.unsoldQty > 0); assert.equal(status(e, 'sellDepth'), 'FAIL'); assert.equal(e.verdict, 'NOT FAVOURABLE');
});

test('high slippage is reported on each side independently', () => {
  const e = evaluate(base({ asks: [[100, 2], [101, 5], [103, 500]], bids: [[102, 500]], capitalUsd: 1000 }));
  assert.ok(e.selected.buySlippagePct > 0.5); assert.equal(e.selected.sellSlippagePct, 0);
  assert.notEqual(status(e, 'slippage'), 'PASS');
});

test('high trading fees turn a good spread into a loss', () => {
  const low = evaluate(base({ buyFeePct: 0.1, sellFeePct: 0.1 })); const high = evaluate(base({ buyFeePct: 1, sellFeePct: 1 }));
  assert.ok(high.selected.netProfitUsd < low.selected.netProfitUsd - 15);
  assert.equal(high.verdict, 'NOT FAVOURABLE');
});

test('missing fee information is never treated as zero and never as a pass', () => {
  const known = evaluate(base()); const unknown = evaluate(base({ buyFeePct: null, sellFeePct: null }));
  assert.equal(status(unknown, 'fees'), 'UNKNOWN'); assert.ok(unknown.selected.netProfitUsd < known.selected.netProfitUsd);
  assert.ok(unknown.selected.buyFeeUsd > 0 && unknown.selected.sellFeeUsd > 0);
  assert.equal(unknown.verdict, 'INSUFFICIENT DATA'); assert.equal(unknown.executeAllowed, false);
});

test('stale order books fail freshness; missing timestamp is UNKNOWN, not PASS', () => {
  assert.equal(status(evaluate(base({ buyBookAgeSec: 45 })), 'bookFresh'), 'FAIL');
  assert.equal(evaluate(base({ buyBookAgeSec: 45 })).executeAllowed, false);
  const u = evaluate(base({ sellBookAgeSec: null }));
  assert.equal(status(u, 'bookFresh'), 'UNKNOWN'); assert.equal(u.verdict, 'INSUFFICIENT DATA');
});

test('partial fill: only the filled part is counted, the rest is reported unsold', () => {
  const r = simulate(sim([[100, 1000]], [[102, 4]]), 1000);
  assert.ok(Math.abs(r.soldQty - 4) < 1e-9); assert.ok(r.unsoldQty > 5); assert.ok(r.sellFillPct < 50);
  const expected = 4 * 102 * 0.999 - 4 * 100 * 1.001; // profit on the 4 coins that actually sold
  assert.ok(Math.abs(r.netProfitUsd - expected) < 1e-6);
});

test('transfer mode charges the withdrawal fee, pre-funded mode does not', () => {
  const pre = evaluate(base({ capitalUsd: 500 })); const tr = evaluate(base({ capitalUsd: 500, mode: 'transfer', transferFeeUsd: 4, transferAvailable: true }));
  assert.equal(pre.selected.withdrawalFeeUsd, 0); assert.ok(tr.selected.withdrawalFeeUsd > 3.9 && tr.selected.withdrawalFeeUsd < 4.1);
  assert.ok(pre.selected.rebalanceUsd > 0); assert.equal(tr.selected.rebalanceUsd, 0);
});

test('unavailable withdrawal network blocks a transfer trade; unknown is not a pass; pre-funded does not need it', () => {
  assert.equal(evaluate(base({ mode: 'transfer', transferFeeUsd: 2, transferAvailable: false })).verdict, 'NOT FAVOURABLE');
  const u = evaluate(base({ mode: 'transfer', transferFeeUsd: 2, transferAvailable: null }));
  assert.equal(status(u, 'withdrawal'), 'UNKNOWN'); assert.equal(u.verdict, 'INSUFFICIENT DATA');
  assert.equal(status(evaluate(base({ transferAvailable: false })), 'withdrawal'), 'PASS');
  const unknownFee = evaluate(base({ mode: 'transfer', transferFeeUsd: null, transferAvailable: true }));
  assert.ok(unknownFee.selected.withdrawalFeeUsd > 0); // never assumed zero
});

test('minimum order size violation', () => {
  const e = evaluate(base({ capitalUsd: 20, minOrderQuoteBuy: 50 }));
  assert.equal(status(e, 'minOrder'), 'FAIL'); assert.equal(e.verdict, 'NOT FAVOURABLE');
  assert.equal(status(evaluate(base({ minOrderQuoteBuy: null, minOrderQuoteSell: null, minOrderBaseBuy: null, minOrderBaseSell: null })), 'minOrder'), 'UNKNOWN');
});

test('different investment amounts are each re-simulated from the books', () => {
  const small = simulate(sim(ladder(100, 0.5, 100, 2), ladder(103, -0.5, 100, 2)), 200);
  const big = simulate(sim(ladder(100, 0.5, 100, 2), ladder(103, -0.5, 100, 2)), 5000);
  assert.ok(big.buySlippagePct > small.buySlippagePct); assert.ok(big.netRoiPct < small.netRoiPct);
  assert.ok(big.netProfitUsd !== small.netProfitUsd);
});

test('maximum profitable size is not the same as the optimal size', () => {
  const asks = ladder(100, 0.05, 400, 5), bids = ladder(101, -0.05, 400, 5);
  const r = searchSizes(sim(asks, bids, { rebalanceCostPct: 0.05 }), DEFAULT_EVAL_CONFIG, 1000);
  assert.ok(r.optimal && r.maxProfitable);
  assert.ok(r.maxProfitable! > r.optimal!.s * 1.5, `max ${r.maxProfitable} optimal ${r.optimal!.s}`);
  const atOpt = simulate(sim(asks, bids, { rebalanceCostPct: 0.05 }), r.optimal!.s), atMax = simulate(sim(asks, bids, { rebalanceCostPct: 0.05 }), r.maxProfitable!);
  assert.ok(atOpt.netProfitUsd > atMax.netProfitUsd);              // optimal earns more
  assert.ok(atMax.netProfitUsd >= DEFAULT_EVAL_CONFIG.minNetProfitUsd - 1e-6); // max still meets the minimum
  const beyond = simulate(sim(asks, bids, { rebalanceCostPct: 0.05 }), r.maxProfitable! * 1.02);
  assert.ok(beyond.netProfitUsd < DEFAULT_EVAL_CONFIG.minNetProfitUsd || beyond.fillPct < 99.5);
});

test('unprofitable selected size: a smaller size is found, fully re-checked, and the user limit is not overridden', () => {
  const input = base({ asks: ladder(100, 0.05, 400, 5), bids: ladder(101, -0.05, 400, 5), capitalUsd: 8000 });
  const e = evaluate(input);
  assert.equal(e.verdict, 'NOT FAVOURABLE');
  assert.ok(e.alternative, 'alternative expected'); assert.ok(e.alternative!.investmentUsd < 8000);
  assert.ok(e.alternative!.netProfitUsd > e.selected.netProfitUsd);
  assert.ok(e.sizes.recommendedUsd! <= 8000);
  assert.ok(e.whyFailed.length > 0);
  const lowLimit = evaluate({ ...input, capitalUsd: 8000, config: { maxCapitalUsd: 3000 } });
  assert.equal(status(lowLimit, 'capital'), 'FAIL'); assert.ok(lowLimit.sizes.recommendedUsd! <= 3000);
});

test('recommended size respects volume: thin 24h volume leaves no recommendation', () => {
  const e = evaluate(base({ volumeBuyUsd: 14_459, volumeSellUsd: 14_459 }));
  const v = e.params.find((p) => p.id === 'volume')!;
  assert.equal(v.status, 'FAIL'); assert.match(v.actual, /14,459/); assert.match(v.required, /100,000/);
  assert.equal(e.sizes.recommendedUsd, null); assert.equal(e.verdict, 'NOT FAVOURABLE');
});

test('conflicting parameters: great profit but a mandatory failure is still NOT FAVOURABLE; warnings only give CONDITIONAL', () => {
  assert.equal(evaluate(base({ buyTradable: false })).verdict, 'NOT FAVOURABLE');
  const cond = evaluate(base({ volatilityPct: 10 })); // 8% limit, 12% = 1.5x -> WARNING
  assert.equal(status(cond, 'volatility'), 'WARNING'); assert.equal(cond.verdict, 'CONDITIONAL'); assert.equal(cond.executeAllowed, true);
  const unk = evaluate(base({ volatilityPct: null })); assert.equal(status(unk, 'volatility'), 'UNKNOWN'); assert.equal(unk.verdict, 'CONDITIONAL');
});

test('a positive gross spread alone never makes it FAVOURABLE', () => {
  const e = evaluate(base({ asks: ladder(100, 0.001, 300, 50), bids: ladder(100.12, -0.001, 300, 50) }));
  assert.ok(e.selected.grossSpreadPct > 0.1); assert.notEqual(e.verdict, 'FAVOURABLE');
});

test('failed parameters carry actual, required, difference, reason and action', () => {
  const e = evaluate(base({ volumeBuyUsd: 14_459, volumeSellUsd: 14_459 }));
  for (const p of e.failed) for (const k of ['actual', 'required', 'difference', 'reason', 'action'] as const) assert.ok(p[k] && p[k].length > 0, `${p.id}.${k}`);
});

test('single source of truth: components add up to net profit, break-even matches, report numbers are the selected simulation', () => {
  const e = evaluate(base({ asks: ladder(100, 0.03, 300, 20), bids: ladder(101.2, -0.03, 300, 20), capitalUsd: 3000, mode: 'transfer', transferFeeUsd: 3, transferAvailable: true }));
  const s = e.selected;
  const rebuilt = s.grossTradingProfitUsd - s.slippageUsd - s.buyFeeUsd - s.sellFeeUsd - s.withdrawalFeeUsd - s.rebalanceUsd - s.otherCostsUsd;
  assert.ok(Math.abs(rebuilt - s.netProfitUsd) < 1e-6, `${rebuilt} vs ${s.netProfitUsd}`);
  assert.ok(Math.abs(s.totalCostsUsd - (s.slippageUsd + s.buyFeeUsd + s.sellFeeUsd + s.withdrawalFeeUsd + s.rebalanceUsd)) < 1e-6);
  // net > 0 exactly when the gross spread beats the break-even spread
  assert.equal(s.netProfitUsd > 0, s.grossSpreadPct > s.breakEvenSpreadPct);
  // parameters read the same simulation
  const np = e.params.find((p) => p.id === 'netProfit')!; assert.match(np.actual.replace(/,/g, ''), new RegExp(Math.abs(Math.round(s.netProfitUsd)).toString()));
  // re-running the size search at the selected size reproduces the same net profit
  assert.ok(Math.abs(simulate({ asks: ladder(100, 0.03, 300, 20), bids: ladder(101.2, -0.03, 300, 20), quoteUsd: 1, mode: 'transfer', buyFeePct: 0.1, sellFeePct: 0.1, transferFeeUsd: 3, rebalanceCostPct: 0.05 }, 3000).netProfitUsd - s.netProfitUsd) < 1e-9);
});

test('the reported contradiction cannot recur: profit and maximum size come from one simulation', () => {
  // thin sell side: $1,000 order loses money; any "profit" shown must equal the same simulated figure
  const asks = ladder(100, 0.02, 300, 50), bids: Level[] = [[101, 3], [96, 5000]];
  const e = evaluate(base({ asks, bids, capitalUsd: 1000 }));
  assert.ok(e.selected.netProfitUsd < 0);
  assert.ok(e.sizes.maxProfitableUsd === null || e.sizes.maxProfitableUsd < 1000);
  const atMax = e.sizes.maxProfitableUsd ? simulate({ asks, bids, quoteUsd: 1, mode: 'prefunded', buyFeePct: 0.1, sellFeePct: 0.1, transferFeeUsd: 0, rebalanceCostPct: 0.05 }, e.sizes.maxProfitableUsd) : null;
  if (atMax) assert.ok(atMax.netProfitUsd >= 1 - 1e-6);
});

test('non-USDT quote currencies are converted with quoteUsd', () => {
  const a = simulate(sim([[100, 1000]], [[102, 1000]]), 1000);
  const b = simulate(sim([[100, 1000]], [[102, 1000]], { quoteUsd: 2 }), 2000);
  assert.ok(Math.abs(b.netProfitUsd - a.netProfitUsd * 2) < 1e-6);
});

test('malformed books are rejected, not simulated', () => {
  const e = evaluate(base({ asks: [[100, 1], [99, 1]] }));
  assert.equal(status(e, 'pairValid'), 'FAIL'); assert.equal(e.executeAllowed, false);
  assert.equal(evaluate(base({ buyConnected: false, asks: [] })).executeAllowed, false);
});
