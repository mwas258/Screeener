/**
 * Intelligent Opportunity Evaluation Engine (pure functions: no network, no clock).
 *
 * ONE simulation (`simulate`) produces every profit figure. The report, the verdict, the size search and the
 * Execute gate all read that same result, so two screens can never disagree.
 *
 * Accounting (quote currency, then converted to USD with quoteUsd). For the coins that are actually sold:
 *   net = soldQty*avgSell - soldQty*avgBuy - buyFee - sellFee - transfer - rebalance
 *       = grossTrading - slippage - fees - transfer - rebalance          (identity checked in tests)
 * where grossTrading = soldQty*(bestBid-bestAsk) and slippage = buy slippage + sell slippage (VWAP vs best price).
 * Slippage is a reported component of the same prices, never subtracted a second time.
 * Unknown fees are never zero: the conservative `unknownFeePct` is used and the parameter is UNKNOWN, not PASS.
 */

export type Level = [number, number]; // [price, base amount]
export type Status = 'PASS' | 'WARNING' | 'FAIL' | 'UNKNOWN';
export type Verdict = 'FAVOURABLE' | 'CONDITIONAL' | 'NOT FAVOURABLE' | 'INSUFFICIENT DATA';
export type Mode = 'prefunded' | 'transfer';

export interface EvalConfig {
  minNetProfitUsd: number;
  minNetRoiPct: number;
  maxSlippagePct: number; // per side, VWAP vs best price
  maxImpactPct: number; // per side, worst level reached vs best price
  minFillPct: number;
  maxBookAgeSec: number;
  minVolumeUsd: number | null; // null = max(100,000, 50 x trade size)
  maxVolatilityPct: number; // 24h high-low range
  unknownFeePct: number;
  rebalanceCostPct: number; // prefunded only: allowance for moving funds back later
  maxCapitalUsd: number | null; // user's capital limit; null = the trade size entered
}

export const DEFAULT_EVAL_CONFIG: EvalConfig = {
  minNetProfitUsd: 1, minNetRoiPct: 0.1, maxSlippagePct: 0.3, maxImpactPct: 1, minFillPct: 99.5, maxBookAgeSec: 10,
  minVolumeUsd: null, maxVolatilityPct: 8, unknownFeePct: 0.2, rebalanceCostPct: 0.05, maxCapitalUsd: null,
};

export interface EvalInput {
  pair: string;
  buyExchange: string;
  sellExchange: string;
  asks: Level[]; // buy-side book (asks, best first)
  bids: Level[]; // sell-side book (bids, best first)
  quoteUsd: number; // USD value of 1 quote unit (1 for USDT/USDC)
  capitalUsd: number;
  mode: Mode;
  buyFeePct: number | null; // null = unknown
  sellFeePct: number | null;
  transferFeeUsd: number | null; // total withdrawal + network cost of one transfer (transfer mode); never split twice
  transferAvailable: boolean | null; // withdrawal on the buy exchange AND deposit on the sell exchange
  buyBookAgeSec: number | null;
  sellBookAgeSec: number | null;
  quotedPriceAgeSec?: number | null; // age of the price that triggered the opportunity
  buyConnected: boolean;
  sellConnected: boolean;
  pairValid: boolean;
  volumeBuyUsd: number | null;
  volumeSellUsd: number | null;
  minOrderQuoteBuy?: number | null; minOrderQuoteSell?: number | null; // min notional in quote units
  minOrderBaseBuy?: number | null; minOrderBaseSell?: number | null;
  buyTradable?: boolean | null; sellTradable?: boolean | null; // false = trading disabled on that market
  volatilityPct: number | null;
  config?: Partial<EvalConfig>;
}

export interface Sim {
  capitalUsd: number;
  buyFillPct: number; sellFillPct: number; fillPct: number;
  boughtQty: number; soldQty: number; unsoldQty: number; transferCoins: number;
  bestAsk: number; bestBid: number; avgBuy: number; avgSell: number;
  buyImpactPct: number; sellImpactPct: number; // worst level touched vs best
  buySlippagePct: number; sellSlippagePct: number; // VWAP vs best
  grossSpreadPct: number; // top of book
  deployedUsd: number;
  grossTradingProfitUsd: number;
  buySlippageUsd: number; sellSlippageUsd: number; slippageUsd: number;
  buyFeeUsd: number; sellFeeUsd: number; withdrawalFeeUsd: number; rebalanceUsd: number; otherCostsUsd: number;
  totalCostsUsd: number; // slippage + fees + transfer + rebalance
  netProfitUsd: number; netRoiPct: number;
  breakEvenSpreadPct: number; // gross top-of-book spread needed for net = 0 at this size
  executableSpreadPct: number; // (avgSell - avgBuy)/avgBuy
}

const EPS = 1e-12;

function walkBudget(asks: Level[], budgetNet: number) {
  let left = budgetNet, qty = 0, notional = 0, worst = 0;
  for (const [p, a] of asks) {
    if (left <= EPS) break;
    const cost = p * a;
    if (cost <= left) { qty += a; notional += cost; left -= cost; } else { const part = left / p; qty += part; notional += left; left = 0; }
    worst = p;
  }
  return { qty, notional, worst, unspent: left };
}
function walkQty(bids: Level[], qty: number) {
  let left = qty, sold = 0, received = 0, worst = 0;
  for (const [p, a] of bids) {
    if (left <= EPS) break;
    const take = Math.min(a, left);
    sold += take; received += take * p; left -= take; worst = p;
  }
  return { sold, received, worst };
}

export interface SimInputs {
  asks: Level[]; bids: Level[]; quoteUsd: number; mode: Mode;
  buyFeePct: number; sellFeePct: number; transferFeeUsd: number; rebalanceCostPct: number;
}

/** The single authoritative execution simulation for one investment size (in USD). */
export function simulate(i: SimInputs, capitalUsd: number): Sim {
  const bestAsk = i.asks[0]?.[0] || 0, bestBid = i.bids[0]?.[0] || 0;
  const empty: Sim = {
    capitalUsd, buyFillPct: 0, sellFillPct: 0, fillPct: 0, boughtQty: 0, soldQty: 0, unsoldQty: 0, transferCoins: 0, bestAsk, bestBid,
    avgBuy: 0, avgSell: 0, buyImpactPct: 0, sellImpactPct: 0, buySlippagePct: 0, sellSlippagePct: 0,
    grossSpreadPct: bestAsk > 0 ? ((bestBid - bestAsk) / bestAsk) * 100 : 0, deployedUsd: 0, grossTradingProfitUsd: 0,
    buySlippageUsd: 0, sellSlippageUsd: 0, slippageUsd: 0, buyFeeUsd: 0, sellFeeUsd: 0, withdrawalFeeUsd: 0, rebalanceUsd: 0, otherCostsUsd: 0,
    totalCostsUsd: 0, netProfitUsd: 0, netRoiPct: 0, breakEvenSpreadPct: 0, executableSpreadPct: 0,
  };
  if (!(capitalUsd > 0) || !(bestAsk > 0) || !(bestBid > 0) || !(i.quoteUsd > 0)) return empty;
  const q = i.quoteUsd;
  const budgetQ = capitalUsd / q;
  const buyFee = i.buyFeePct / 100, sellFee = i.sellFeePct / 100;

  // Buy: the fee comes out of the budget, the rest walks the asks.
  const buy = walkBudget(i.asks, budgetQ / (1 + buyFee));
  const boughtQty = buy.qty;
  if (!(boughtQty > 0)) return empty;
  const avgBuy = buy.notional / boughtQty;
  const buyFeeQ = buy.notional * buyFee;
  const spentQ = buy.notional + buyFeeQ;
  const buyFillPct = Math.min(100, (spentQ / budgetQ) * 100);

  // Transfer mode: a fixed cost, paid in coins out of what was bought.
  const transferQ = i.mode === 'transfer' ? i.transferFeeUsd / q : 0;
  const transferCoins = i.mode === 'transfer' ? Math.min(boughtQty, transferQ / (avgBuy * (1 + buyFee))) : 0;
  const sellable = boughtQty - transferCoins;

  // Sell what is left into the bids.
  const sell = walkQty(i.bids, sellable);
  const soldQty = sell.sold;
  const avgSell = soldQty > 0 ? sell.received / soldQty : 0;
  const sellFillPct = sellable > 0 ? (soldQty / sellable) * 100 : 0;
  const unsoldQty = Math.max(0, sellable - soldQty);

  // Costs attributed to the coins actually sold (plus the coins burned by the transfer fee).
  const buyNotionalSold = soldQty * avgBuy;
  const buyFeeSoldQ = buyNotionalSold * buyFee;
  const sellFeeQ = sell.received * sellFee;
  const transferCostQ = transferCoins * avgBuy * (1 + buyFee);
  const rebalanceQ = i.mode === 'prefunded' ? buyNotionalSold * (i.rebalanceCostPct / 100) : 0;
  const netQ = sell.received - buyNotionalSold - buyFeeSoldQ - sellFeeQ - transferCostQ - rebalanceQ;

  const grossQ = soldQty * (bestBid - bestAsk);
  const buySlipQ = soldQty * (avgBuy - bestAsk);
  const sellSlipQ = soldQty * (bestBid - avgSell);
  const netUsd = netQ * q;
  const deployedUsd = spentQ * q;
  const totalCostsQ = buySlipQ + sellSlipQ + buyFeeSoldQ + sellFeeQ + transferCostQ + rebalanceQ;
  const basisQ = (soldQty + transferCoins) * bestAsk; // cost basis at the best ask
  return {
    capitalUsd, buyFillPct, sellFillPct, fillPct: Math.min(buyFillPct, sellFillPct), boughtQty, soldQty, unsoldQty, transferCoins,
    bestAsk, bestBid, avgBuy, avgSell,
    buyImpactPct: buy.worst > 0 ? ((buy.worst - bestAsk) / bestAsk) * 100 : 0,
    sellImpactPct: sell.worst > 0 ? ((bestBid - sell.worst) / bestBid) * 100 : 0,
    buySlippagePct: ((avgBuy - bestAsk) / bestAsk) * 100,
    sellSlippagePct: soldQty > 0 ? ((bestBid - avgSell) / bestBid) * 100 : 0,
    grossSpreadPct: ((bestBid - bestAsk) / bestAsk) * 100,
    deployedUsd, grossTradingProfitUsd: grossQ * q,
    buySlippageUsd: buySlipQ * q, sellSlippageUsd: sellSlipQ * q, slippageUsd: (buySlipQ + sellSlipQ) * q,
    buyFeeUsd: buyFeeSoldQ * q, sellFeeUsd: sellFeeQ * q, withdrawalFeeUsd: transferCostQ * q, rebalanceUsd: rebalanceQ * q, otherCostsUsd: 0,
    totalCostsUsd: totalCostsQ * q,
    netProfitUsd: netUsd, netRoiPct: deployedUsd > 0 ? (netUsd / deployedUsd) * 100 : 0,
    breakEvenSpreadPct: basisQ > 0 ? (totalCostsQ / basisQ) * 100 : 0,
    executableSpreadPct: avgBuy > 0 && avgSell > 0 ? ((avgSell - avgBuy) / avgBuy) * 100 : 0,
  };
}

// ---------------------------------------------------------------- parameters

export interface Param {
  id: string;
  group: 'MARKET DATA' | 'PROFITABILITY' | 'LIQUIDITY' | 'EXECUTION' | 'RISK';
  name: string;
  status: Status;
  mandatory: boolean;
  actual: string;
  required: string;
  difference: string;
  reason: string;
  action: string;
}

export interface SizePoint { investmentUsd: number; netProfitUsd: number; netRoiPct: number; fillPct: number; slippagePct: number; verdictOk: boolean }

export interface Evaluation {
  pair: string; buyExchange: string; sellExchange: string; mode: Mode;
  verdict: Verdict;
  verdictReason: string;
  selected: Sim; // the one result every figure comes from
  params: Param[];
  failed: Param[]; // FAIL and WARNING, with explanations
  sizes: {
    maxProfitableUsd: number | null; // A: largest size meeting the minimum net profit (fully filled)
    optimalUsd: number | null; // B: highest expected net profit
    recommendedUsd: number | null; // C: highest net profit that also passes liquidity, volume, impact and capital limits
    optimalNetProfitUsd: number | null; recommendedNetProfitUsd: number | null;
    breakEvenMinUsd: number | null; breakEvenMaxUsd: number | null; // sizes between which net >= 0
    curve: SizePoint[];
  };
  alternative: null | { investmentUsd: number; netProfitUsd: number; netRoiPct: number; verdict: Verdict; passesMandatory: boolean; why: string };
  whyFailed: string[];
  executeAllowed: boolean;
  config: EvalConfig;
  assumptions: string[];
}

const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: n !== 0 && Math.abs(n) < 100 ? 2 : 0 })}`;
const pct = (n: number, d = 3) => `${n.toFixed(d)}%`;

function mk(p: Omit<Param, 'difference'> & { difference?: string }): Param { return { difference: '—', ...p } as Param; }

function resolve(input: EvalInput) {
  const config: EvalConfig = { ...DEFAULT_EVAL_CONFIG, ...(input.config || {}) };
  const assumptions: string[] = [];
  const buyKnown = input.buyFeePct != null && input.buyFeePct >= 0, sellKnown = input.sellFeePct != null && input.sellFeePct >= 0;
  const buyFeePct = buyKnown ? (input.buyFeePct as number) : config.unknownFeePct;
  const sellFeePct = sellKnown ? (input.sellFeePct as number) : config.unknownFeePct;
  if (!buyKnown) assumptions.push(`Buy fee unknown on ${input.buyExchange}: assumed ${config.unknownFeePct}% (never zero).`);
  if (!sellKnown) assumptions.push(`Sell fee unknown on ${input.sellExchange}: assumed ${config.unknownFeePct}% (never zero).`);
  let transferFeeUsd = 0;
  if (input.mode === 'transfer') {
    if (input.transferFeeUsd == null) { transferFeeUsd = 5; assumptions.push('Transfer fee unknown: assumed $5 (never zero).'); }
    else transferFeeUsd = input.transferFeeUsd;
  } else assumptions.push('Pre-funded: both exchanges already hold the funds, so no withdrawal or network fee is charged. A small rebalancing allowance is included instead.');
  const sim: SimInputs = { asks: input.asks, bids: input.bids, quoteUsd: input.quoteUsd, mode: input.mode, buyFeePct, sellFeePct, transferFeeUsd, rebalanceCostPct: config.rebalanceCostPct };
  return { config, assumptions, sim, buyKnown, sellKnown };
}

function validBook(levels: Level[], side: 'asks' | 'bids'): boolean {
  if (!Array.isArray(levels) || !levels.length) return false;
  let prev = side === 'asks' ? -Infinity : Infinity;
  for (const l of levels) {
    if (!Array.isArray(l) || !(l[0] > 0) || !(l[1] > 0) || !Number.isFinite(l[0]) || !Number.isFinite(l[1])) return false;
    if (side === 'asks' ? l[0] < prev : l[0] > prev) return false;
    prev = l[0];
  }
  return true;
}

function sizeOk(s: Sim, cfg: EvalConfig, minVolume: number | null, volume: number | null): boolean {
  return s.fillPct >= cfg.minFillPct && s.netProfitUsd >= cfg.minNetProfitUsd && s.netRoiPct >= cfg.minNetRoiPct
    && Math.max(s.buySlippagePct, s.sellSlippagePct) <= cfg.maxSlippagePct && Math.max(s.buyImpactPct, s.sellImpactPct) <= cfg.maxImpactPct
    && (minVolume == null || (volume != null && volume >= minVolume));
}

/** Tests many sizes against the real books, then refines. Cheap: each point is one pass over <=100 levels. */
export function searchSizes(sim: SimInputs, cfg: EvalConfig, capitalUsd: number) {
  const q = sim.quoteUsd;
  const askDepthUsd = sim.asks.reduce((a, [p, x]) => a + p * x, 0) * q;
  const bidDepthUsd = sim.bids.reduce((a, [, x]) => a + x, 0) * (sim.asks[0]?.[0] || 0) * q;
  const hi = Math.max(10, Math.min(askDepthUsd, bidDepthUsd) * 1.05);
  const base = [50, 100, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 25000, 50000, 75000, 100000, 250000, 500000, 1_000_000, 2_500_000, 5_000_000];
  const geo: number[] = [];
  for (let k = 0; k <= 30; k++) geo.push(10 * Math.pow(hi / 10, k / 30));
  const sizes = Array.from(new Set([...base.filter((x) => x <= hi), ...geo.map((x) => Math.round(x)), capitalUsd].filter((x) => x >= 10 && x <= hi * 1.0001 || x === capitalUsd))).sort((a, b) => a - b);
  const pts = sizes.map((s) => ({ s, r: simulate(sim, s) }));
  const fullyFilled = (r: Sim) => r.fillPct >= cfg.minFillPct;

  // B: highest net profit (grid, then ternary refinement between the neighbours of the best point)
  let bi = 0;
  pts.forEach((p, i) => { if (p.r.netProfitUsd > pts[bi].r.netProfitUsd) bi = i; });
  let optimal: { s: number; r: Sim } | null = pts[bi].r.netProfitUsd > 0 ? pts[bi] : null;
  if (optimal) {
    let lo = pts[Math.max(0, bi - 1)].s, up = pts[Math.min(pts.length - 1, bi + 1)].s;
    for (let k = 0; k < 40; k++) {
      const m1 = lo + (up - lo) / 3, m2 = up - (up - lo) / 3;
      if (simulate(sim, m1).netProfitUsd < simulate(sim, m2).netProfitUsd) lo = m1; else up = m2;
    }
    const s = Math.round((lo + up) / 2);
    const r = simulate(sim, s);
    if (r.netProfitUsd >= optimal.r.netProfitUsd && fullyFilled(r)) optimal = { s, r };
  }

  // A: largest size that is fully filled and still meets the minimum net profit
  const meets = (r: Sim) => fullyFilled(r) && r.netProfitUsd >= cfg.minNetProfitUsd;
  let ai = -1;
  pts.forEach((p, i) => { if (meets(p.r)) ai = i; });
  let maxProfitable: number | null = null;
  if (ai >= 0) {
    let lo = pts[ai].s, up = ai + 1 < pts.length ? pts[ai + 1].s : lo;
    for (let k = 0; k < 40 && up > lo; k++) { const m = (lo + up) / 2; if (meets(simulate(sim, m))) lo = m; else up = m; }
    maxProfitable = Math.floor(lo);
  }

  // break-even range (net >= 0, fully filled)
  const nonNeg = pts.filter((p) => fullyFilled(p.r) && p.r.netProfitUsd >= 0);
  let beMin: number | null = null, beMax: number | null = null;
  if (nonNeg.length) {
    const first = pts.findIndex((p) => fullyFilled(p.r) && p.r.netProfitUsd >= 0);
    let lo = first > 0 ? pts[first - 1].s : pts[first].s, up = pts[first].s;
    for (let k = 0; k < 40 && up > lo; k++) { const m = (lo + up) / 2; if (fullyFilled(simulate(sim, m)) && simulate(sim, m).netProfitUsd >= 0) up = m; else lo = m; }
    beMin = Math.ceil(up);
    const lastI = pts.reduce((a, p, i) => (fullyFilled(p.r) && p.r.netProfitUsd >= 0 ? i : a), -1);
    let l2 = pts[lastI].s, u2 = lastI + 1 < pts.length ? pts[lastI + 1].s : l2;
    for (let k = 0; k < 40 && u2 > l2; k++) { const m = (l2 + u2) / 2; const r = simulate(sim, m); if (fullyFilled(r) && r.netProfitUsd >= 0) l2 = m; else u2 = m; }
    beMax = Math.floor(l2);
  }

  return { pts, optimal, maxProfitable, beMin, beMax, hi };
}


/** Final verdict from the parameter list. Shared by the evaluator and the Screener (which can mark some parameters preferred). */
export function verdictOf(params: Param[], profitText = ''): { verdict: Verdict; verdictReason: string; failedMand: Param[]; unknownMand: Param[]; attention: Param[] } {
  const failedMand = params.filter((p) => p.mandatory && p.status === 'FAIL');
  const unknownMand = params.filter((p) => p.mandatory && p.status === 'UNKNOWN');
  const attention = params.filter((p) => !(p.mandatory && (p.status === 'FAIL' || p.status === 'UNKNOWN')) && p.status !== 'PASS');
  let verdict: Verdict, verdictReason: string;
  if (failedMand.length) { verdict = 'NOT FAVOURABLE'; verdictReason = `Mandatory condition failed: ${failedMand.map((p) => p.name).join(', ')}.`; }
  else if (unknownMand.length) { verdict = 'INSUFFICIENT DATA'; verdictReason = `Cannot be established reliably: ${unknownMand.map((p) => p.name).join(', ')}.`; }
  else if (attention.length) { verdict = 'CONDITIONAL'; verdictReason = `Profitable after all costs, but needs attention: ${attention.map((p) => p.name).join(', ')}.`; }
  else { verdict = 'FAVOURABLE'; verdictReason = `All mandatory conditions pass and expected net profit is ${profitText}.`; }
  return { verdict, verdictReason, failedMand, unknownMand, attention };
}

export function evaluate(input: EvalInput, _depth = 0): Evaluation {
  const { config: cfg, assumptions, sim, buyKnown, sellKnown } = resolve(input);
  const capital = input.capitalUsd;
  const limit = cfg.maxCapitalUsd ?? capital;
  const booksOk = validBook(input.asks, 'asks') && validBook(input.bids, 'bids');
  const s = booksOk ? simulate(sim, capital) : simulate({ ...sim, asks: [], bids: [] }, capital);
  const minVolume = cfg.minVolumeUsd ?? Math.max(100_000, capital * 50);
  const volMin = input.volumeBuyUsd != null && input.volumeSellUsd != null ? Math.min(input.volumeBuyUsd, input.volumeSellUsd) : null;

  const params: Param[] = [];
  const add = (p: Omit<Param, 'difference'> & { difference?: string }) => params.push(mk(p));

  // ---- MARKET DATA
  const worstAge = input.buyBookAgeSec == null || input.sellBookAgeSec == null ? null : Math.max(input.buyBookAgeSec, input.sellBookAgeSec);
  add({ id: 'priceFresh', group: 'MARKET DATA', name: 'Price freshness', mandatory: false,
    status: input.quotedPriceAgeSec == null ? 'UNKNOWN' : input.quotedPriceAgeSec <= cfg.maxBookAgeSec * 3 ? 'PASS' : 'FAIL',
    actual: input.quotedPriceAgeSec == null ? 'unknown' : `${input.quotedPriceAgeSec.toFixed(0)}s old`, required: `≤ ${cfg.maxBookAgeSec * 3}s`,
    difference: input.quotedPriceAgeSec == null ? '—' : `${(input.quotedPriceAgeSec - cfg.maxBookAgeSec * 3).toFixed(0)}s`,
    reason: input.quotedPriceAgeSec == null ? 'The age of the scanner price is not known.' : 'The scanner price is older than allowed.',
    action: 'Refresh the scanner and re-check.' });
  add({ id: 'bookFresh', group: 'MARKET DATA', name: 'Order-book freshness', mandatory: true,
    status: worstAge == null ? 'UNKNOWN' : worstAge <= cfg.maxBookAgeSec ? 'PASS' : 'FAIL',
    actual: worstAge == null ? 'unknown' : `${worstAge.toFixed(1)}s old`, required: `≤ ${cfg.maxBookAgeSec}s`,
    difference: worstAge == null ? '—' : `${(worstAge - cfg.maxBookAgeSec).toFixed(1)}s`,
    reason: worstAge == null ? 'The order-book timestamp is not known, so staleness cannot be ruled out.' : 'An order book is older than the allowed age; its prices may no longer be real.',
    action: 'Re-run the check to fetch fresh order books.' });
  add({ id: 'connectivity', group: 'MARKET DATA', name: 'Exchange connectivity', mandatory: true,
    status: input.buyConnected && input.sellConnected ? 'PASS' : 'FAIL',
    actual: `${input.buyExchange}: ${input.buyConnected ? 'ok' : 'down'}, ${input.sellExchange}: ${input.sellConnected ? 'ok' : 'down'}`, required: 'both reachable',
    reason: 'At least one exchange did not answer.', action: 'Wait and retry, or pick another exchange.' });
  add({ id: 'pairValid', group: 'MARKET DATA', name: 'Trading pair validity', mandatory: true,
    status: input.pairValid && booksOk ? 'PASS' : 'FAIL',
    actual: input.pairValid && booksOk ? `${input.pair} has valid books` : booksOk ? `${input.pair} is not a valid pair` : 'an order book is empty or malformed', required: 'valid pair with sorted, positive order books',
    reason: 'The pair or its order book could not be validated.', action: 'Choose another market.' });

  // ---- PROFITABILITY
  add({ id: 'grossSpread', group: 'PROFITABILITY', name: 'Gross spread', mandatory: false,
    status: !booksOk ? 'UNKNOWN' : s.grossSpreadPct <= 0 ? 'FAIL' : s.grossSpreadPct > s.breakEvenSpreadPct ? 'PASS' : 'WARNING',
    actual: pct(s.grossSpreadPct), required: `> break-even ${pct(s.breakEvenSpreadPct)}`, difference: pct(s.grossSpreadPct - s.breakEvenSpreadPct),
    reason: s.grossSpreadPct <= 0 ? 'The best bid is not above the best ask.' : 'The headline spread is smaller than the real cost of trading it.',
    action: 'A positive gross spread alone is not a signal; look at net profit.' });
  add({ id: 'grossProfit', group: 'PROFITABILITY', name: 'Gross profit', mandatory: false,
    status: !booksOk ? 'UNKNOWN' : s.grossTradingProfitUsd > 0 ? 'PASS' : 'FAIL',
    actual: usd(s.grossTradingProfitUsd), required: '> $0', difference: usd(s.grossTradingProfitUsd),
    reason: 'There is no price difference to trade at the top of the books.', action: 'Wait for a wider spread.' });
  add({ id: 'netProfit', group: 'PROFITABILITY', name: 'Net profit', mandatory: true,
    status: !booksOk ? 'UNKNOWN' : s.netProfitUsd >= cfg.minNetProfitUsd ? 'PASS' : 'FAIL',
    actual: usd(s.netProfitUsd), required: `≥ ${usd(cfg.minNetProfitUsd)}`, difference: usd(s.netProfitUsd - cfg.minNetProfitUsd),
    reason: s.netProfitUsd < 0 ? 'Costs and slippage are larger than the price gap at this size.' : 'Net profit after all costs is below the minimum you set.',
    action: 'Try the recommended size below, or wait for a wider spread.' });
  add({ id: 'netRoi', group: 'PROFITABILITY', name: 'Net ROI', mandatory: true,
    status: !booksOk ? 'UNKNOWN' : s.netRoiPct >= cfg.minNetRoiPct ? 'PASS' : 'FAIL',
    actual: pct(s.netRoiPct), required: `≥ ${pct(cfg.minNetRoiPct)}`, difference: pct(s.netRoiPct - cfg.minNetRoiPct),
    reason: 'Return on the capital deployed is below your minimum.', action: 'Use a size where profit per dollar is higher.' });
  add({ id: 'breakEven', group: 'PROFITABILITY', name: 'Break-even spread', mandatory: false,
    status: !booksOk ? 'UNKNOWN' : s.grossSpreadPct > s.breakEvenSpreadPct ? 'PASS' : 'FAIL',
    actual: `spread ${pct(s.grossSpreadPct)}`, required: `> ${pct(s.breakEvenSpreadPct)}`, difference: pct(s.grossSpreadPct - s.breakEvenSpreadPct),
    reason: 'The spread does not cover fees, slippage and other costs at this size.', action: 'Reduce size to cut slippage, or wait.' });
  add({ id: 'minProfit', group: 'PROFITABILITY', name: 'Minimum required profitability', mandatory: true,
    status: !booksOk ? 'UNKNOWN' : s.netProfitUsd >= cfg.minNetProfitUsd && s.netRoiPct >= cfg.minNetRoiPct ? 'PASS' : 'FAIL',
    actual: `${usd(s.netProfitUsd)} / ${pct(s.netRoiPct)}`, required: `${usd(cfg.minNetProfitUsd)} and ${pct(cfg.minNetRoiPct)}`,
    reason: 'Both the profit and the return requirements must be met together.', action: 'Adjust the size or the thresholds.' });

  // ---- LIQUIDITY (order-book depth, 24h volume, profit and eligibility are separate things)
  const fillStatus = (f: number): Status => (!booksOk ? 'UNKNOWN' : f >= cfg.minFillPct ? 'PASS' : f >= 90 ? 'WARNING' : 'FAIL');
  add({ id: 'buyDepth', group: 'LIQUIDITY', name: 'Buy-side order-book depth', mandatory: true, status: fillStatus(s.buyFillPct),
    actual: `${s.buyFillPct.toFixed(1)}% fills`, required: `≥ ${cfg.minFillPct}%`, difference: `${(s.buyFillPct - cfg.minFillPct).toFixed(1)}%`,
    reason: `The asks on ${input.buyExchange} cannot absorb this order.`, action: 'Reduce the investment size.' });
  add({ id: 'sellDepth', group: 'LIQUIDITY', name: 'Sell-side order-book depth', mandatory: true, status: fillStatus(s.sellFillPct),
    actual: `${s.sellFillPct.toFixed(1)}% fills`, required: `≥ ${cfg.minFillPct}%`, difference: `${(s.sellFillPct - cfg.minFillPct).toFixed(1)}%`,
    reason: `The bids on ${input.sellExchange} cannot absorb the coins you would sell.`, action: 'Reduce the investment size.' });
  add({ id: 'fillPct', group: 'LIQUIDITY', name: 'Expected fill percentage', mandatory: true, status: fillStatus(s.fillPct),
    actual: `${s.fillPct.toFixed(1)}%`, required: `≥ ${cfg.minFillPct}%`, difference: `${(s.fillPct - cfg.minFillPct).toFixed(1)}%`,
    reason: s.unsoldQty > 0 ? `About ${s.unsoldQty.toPrecision(4)} coins would stay unsold, leaving an unhedged position.` : 'Part of the order would not fill.', action: 'Reduce the investment size.' });
  add({ id: 'volume', group: 'LIQUIDITY', name: '24-hour trading volume', mandatory: true,
    status: volMin == null ? 'UNKNOWN' : volMin >= minVolume ? 'PASS' : 'FAIL',
    actual: volMin == null ? 'unknown' : usd(volMin), required: `≥ ${usd(minVolume)}`, difference: volMin == null ? '—' : usd(volMin - minVolume),
    reason: volMin == null ? '24-hour volume could not be read.' : 'Trading volume is below the configured minimum.',
    action: volMin == null ? 'Retry; do not trade without knowing the volume.' : 'Find another market or wait for volume to improve.' });
  const impact = Math.max(s.buyImpactPct, s.sellImpactPct);
  add({ id: 'impact', group: 'LIQUIDITY', name: 'Maximum market impact', mandatory: false,
    status: !booksOk ? 'UNKNOWN' : impact <= cfg.maxImpactPct ? 'PASS' : impact <= cfg.maxImpactPct * 2 ? 'WARNING' : 'FAIL',
    actual: pct(impact), required: `≤ ${pct(cfg.maxImpactPct)}`, difference: pct(impact - cfg.maxImpactPct),
    reason: 'The order reaches far into the book, moving the price against you.', action: 'Reduce the investment size.' });

  // ---- EXECUTION
  const feesKnown = buyKnown && sellKnown;
  add({ id: 'fees', group: 'EXECUTION', name: 'Trading fees', mandatory: true, status: feesKnown ? 'PASS' : 'UNKNOWN',
    actual: `buy ${pct(sim.buyFeePct, 2)}, sell ${pct(sim.sellFeePct, 2)}${feesKnown ? '' : ' (assumed)'}`, required: 'exact fees known',
    reason: 'A fee could not be read, so a conservative fee was assumed. Unknown is not treated as a pass.', action: 'Enter your real fee tier, then re-check.' });
  const slip = Math.max(s.buySlippagePct, s.sellSlippagePct);
  add({ id: 'slippage', group: 'EXECUTION', name: 'Slippage', mandatory: false,
    status: !booksOk ? 'UNKNOWN' : slip <= cfg.maxSlippagePct ? 'PASS' : slip <= cfg.maxSlippagePct * 2 ? 'WARNING' : 'FAIL',
    actual: `buy ${pct(s.buySlippagePct)}, sell ${pct(s.sellSlippagePct)}`, required: `≤ ${pct(cfg.maxSlippagePct)} each side`, difference: pct(slip - cfg.maxSlippagePct),
    reason: 'The average fill price is much worse than the best displayed price.', action: 'Reduce the investment size.' });
  const minQuote = Math.max(input.minOrderQuoteBuy || 0, input.minOrderQuoteSell || 0), minBase = Math.max(input.minOrderBaseBuy || 0, input.minOrderBaseSell || 0);
  const ruleUnknown = input.minOrderQuoteBuy == null && input.minOrderBaseBuy == null && input.minOrderQuoteSell == null && input.minOrderBaseSell == null;
  const belowMin = (s.boughtQty > 0 && (s.boughtQty < minBase || s.deployedUsd / input.quoteUsd < minQuote)) || (s.soldQty > 0 && s.soldQty < minBase);
  add({ id: 'minOrder', group: 'EXECUTION', name: 'Minimum order size', mandatory: true,
    status: ruleUnknown ? 'UNKNOWN' : belowMin ? 'FAIL' : 'PASS',
    actual: ruleUnknown ? 'unknown' : `${s.boughtQty.toPrecision(4)} coins / ${usd(s.deployedUsd)}`, required: ruleUnknown ? 'exchange minimums' : `≥ ${minBase || 0} coins / ${usd(minQuote * input.quoteUsd)}`,
    reason: ruleUnknown ? 'The exchange minimum order size could not be read.' : 'The order is smaller than the exchange allows.', action: 'Increase the investment size.' });
  const tradable = input.buyTradable === false || input.sellTradable === false ? false : input.buyTradable == null || input.sellTradable == null ? null : true;
  add({ id: 'restrictions', group: 'EXECUTION', name: 'Exchange trading restrictions', mandatory: true,
    status: tradable == null ? 'UNKNOWN' : tradable ? 'PASS' : 'FAIL', actual: tradable == null ? 'unknown' : tradable ? 'trading enabled' : 'trading disabled', required: 'spot trading enabled on both',
    reason: tradable === false ? 'Trading is disabled on one of the markets.' : 'Market status could not be read.', action: 'Choose another market.' });
  add({ id: 'withdrawal', group: 'EXECUTION', name: 'Deposit and withdrawal availability', mandatory: input.mode === 'transfer',
    status: input.mode === 'prefunded' ? 'PASS' : input.transferAvailable == null ? 'UNKNOWN' : input.transferAvailable ? 'PASS' : 'FAIL',
    actual: input.mode === 'prefunded' ? 'not needed (pre-funded)' : input.transferAvailable == null ? 'unknown' : input.transferAvailable ? 'open' : 'suspended', required: input.mode === 'prefunded' ? 'not required' : 'withdrawal and deposit open',
    reason: input.mode === 'transfer' ? 'A transfer is needed and its availability is not confirmed open.' : '', action: 'Check the wallet status on both exchanges, or use pre-funded balances.' });

  // ---- RISK
  const vol = input.volatilityPct;
  add({ id: 'volatility', group: 'RISK', name: 'Price volatility', mandatory: false,
    status: vol == null ? 'UNKNOWN' : vol <= cfg.maxVolatilityPct ? 'PASS' : vol <= cfg.maxVolatilityPct * 1.5 ? 'WARNING' : 'FAIL',
    actual: vol == null ? 'unknown' : `${vol.toFixed(1)}% 24h range`, required: `≤ ${cfg.maxVolatilityPct}%`, difference: vol == null ? '—' : `${(vol - cfg.maxVolatilityPct).toFixed(1)}%`,
    reason: vol == null ? '24-hour range could not be read.' : 'The price moved a lot in 24 hours, so it can move against the two legs.', action: 'Use a smaller size or wait for calmer markets.' });
  const uncertain = [worstAge != null && worstAge > cfg.maxBookAgeSec / 2, slip > cfg.maxSlippagePct / 2, s.fillPct < 100, impact > cfg.maxImpactPct / 2];
  add({ id: 'execRisk', group: 'RISK', name: 'Execution uncertainty', mandatory: false,
    status: !booksOk ? 'UNKNOWN' : uncertain.some(Boolean) ? 'WARNING' : 'PASS',
    actual: uncertain.filter(Boolean).length ? `${uncertain.filter(Boolean).length} warning sign(s)` : 'low', required: 'no warning signs',
    reason: 'The two legs are separate orders; ageing books, slippage or thin depth raise the chance one leg fills worse than simulated.', action: 'Use limit-capped orders and a smaller size.' });
  add({ id: 'transferRisk', group: 'RISK', name: 'Transfer risk', mandatory: false,
    status: input.mode === 'prefunded' ? 'PASS' : 'WARNING', actual: input.mode === 'prefunded' ? 'no transfer' : 'transfer takes minutes; price can move', required: 'no transfer or short',
    reason: 'While coins move between exchanges the spread can disappear.', action: 'Prefer pre-funded balances.' });
  add({ id: 'capital', group: 'RISK', name: 'Available capital and trading limits', mandatory: true,
    status: capital <= limit + 1e-9 && capital >= 10 ? 'PASS' : 'FAIL', actual: usd(capital), required: `${usd(10)} to ${usd(limit)}`,
    difference: capital > limit ? usd(capital - limit) : '—', reason: 'The size is outside your configured capital limit.', action: 'Choose a size inside your limit.' });

  // ---- verdict
  const { verdict, verdictReason, failedMand, unknownMand } = verdictOf(params, `${usd(s.netProfitUsd)} (${pct(s.netRoiPct, 2)})`);

  const failed = params.filter((p) => p.status === 'FAIL' || p.status === 'WARNING');

  // ---- size search + better size
  let sizes: Evaluation['sizes'] = { maxProfitableUsd: null, optimalUsd: null, recommendedUsd: null, optimalNetProfitUsd: null, recommendedNetProfitUsd: null, breakEvenMinUsd: null, breakEvenMaxUsd: null, curve: [] };
  let alternative: Evaluation['alternative'] = null;
  const whyFailed: string[] = [];
  if (booksOk) {
    const r = searchSizes(sim, cfg, capital);
    // C: highest net profit among sizes that pass every size-dependent requirement and stay inside the user's limit
    let rec: { s: number; r: Sim } | null = null;
    const volOkAt = (usdSize: number) => volMin != null && volMin >= Math.max(cfg.minVolumeUsd ?? 0, 100_000, usdSize * 50);
    const cands = r.pts.map((p) => p).filter((p) => p.s <= limit + 1e-9);
    if (!cands.find((p) => p.s === limit) && limit >= 10 && limit <= r.hi) cands.push({ s: limit, r: simulate(sim, limit) });
    for (const c of cands) {
      if (!sizeOk(c.r, cfg, null, null) || !volOkAt(c.s)) continue;
      if (!rec || c.r.netProfitUsd > rec.r.netProfitUsd) rec = c;
    }
    sizes = {
      maxProfitableUsd: r.maxProfitable, optimalUsd: r.optimal ? r.optimal.s : null, recommendedUsd: rec ? rec.s : null,
      optimalNetProfitUsd: r.optimal ? r.optimal.r.netProfitUsd : null, recommendedNetProfitUsd: rec ? rec.r.netProfitUsd : null,
      breakEvenMinUsd: r.beMin, breakEvenMaxUsd: r.beMax,
      curve: r.pts.filter((_, i) => i % Math.max(1, Math.floor(r.pts.length / 24)) === 0 || r.pts[i].s === capital).map((p) => ({
        investmentUsd: p.s, netProfitUsd: Number(p.r.netProfitUsd.toFixed(2)), netRoiPct: Number(p.r.netRoiPct.toFixed(3)), fillPct: Number(p.r.fillPct.toFixed(1)),
        slippagePct: Number(Math.max(p.r.buySlippagePct, p.r.sellSlippagePct).toFixed(3)), verdictOk: sizeOk(p.r, cfg, null, null),
      })),
    };
    if (verdict !== 'FAVOURABLE' && _depth === 0) {
      if (s.netProfitUsd < cfg.minNetProfitUsd) {
        whyFailed.push(`At ${usd(capital)} the order costs ${usd(s.totalCostsUsd)} (slippage ${usd(s.slippageUsd)}, fees ${usd(s.buyFeeUsd + s.sellFeeUsd)}${input.mode === 'transfer' ? `, transfer ${usd(s.withdrawalFeeUsd)}` : `, rebalancing ${usd(s.rebalanceUsd)}`}) against ${usd(s.grossTradingProfitUsd)} of price gap, leaving ${usd(s.netProfitUsd)}.`);
        if (s.breakEvenSpreadPct > s.grossSpreadPct) whyFailed.push(`The spread (${pct(s.grossSpreadPct)}) must exceed ${pct(s.breakEvenSpreadPct)} at this size.`);
      }
      for (const p of failedMand) whyFailed.push(`${p.name}: ${p.reason}`);
      if (rec && Math.abs(rec.s - capital) > 0.5) {
        const alt = evaluate({ ...input, capitalUsd: rec.s, config: { ...input.config, maxCapitalUsd: Math.max(limit, rec.s) } }, 1); // full re-check at the new size
        alternative = {
          investmentUsd: rec.s, netProfitUsd: alt.selected.netProfitUsd, netRoiPct: alt.selected.netRoiPct, verdict: alt.verdict,
          passesMandatory: !alt.params.some((p) => p.mandatory && p.status !== 'PASS'),
          why: `At ${usd(rec.s)} slippage and fixed costs shrink, giving ${usd(alt.selected.netProfitUsd)} net. Your own limit of ${usd(limit)} was not changed.`,
        };
      } else if (!rec) whyFailed.push('No tested size passes every requirement right now, so no smaller size is recommended.');
    }
  }
  const executeAllowed = (verdict === 'FAVOURABLE' || verdict === 'CONDITIONAL') && !failedMand.length && !unknownMand.length;
  return { pair: input.pair, buyExchange: input.buyExchange, sellExchange: input.sellExchange, mode: input.mode, verdict, verdictReason, selected: s, params, failed, sizes, alternative, whyFailed, executeAllowed, config: cfg, assumptions };
}
