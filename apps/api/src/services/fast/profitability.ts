/**
 * Profitability engine. Pure functions: no network, no clock, so it is fully testable.
 * Uses executable order-book depth (VWAP), never the displayed spread alone, and never assumes unknown fees are zero.
 */
import { BookSnapshot, Calculation, FastSettings, FeeInfo, LegCalc, Level, MarketRules } from './types.js';

export function decimalsOf(step: number): number {
  if (!(step > 0)) return 8;
  const s = step.toString();
  if (s.includes('e-')) return Number(s.split('e-')[1]);
  return (s.split('.')[1] || '').length;
}

export function floorToStep(x: number, step: number): number {
  if (!(step > 0)) return x;
  const d = decimalsOf(step);
  return Number((Math.floor(x / step + 1e-9) * step).toFixed(d));
}
export function ceilToStep(x: number, step: number): number {
  if (!(step > 0)) return x;
  const d = decimalsOf(step);
  return Number((Math.ceil(x / step - 1e-9) * step).toFixed(d));
}

/** Walk levels for an exact base quantity. */
export function walkQty(levels: Level[], qty: number) {
  let left = qty, cost = 0, used = 0, worst = 0;
  for (const [price, amount] of levels) {
    if (left <= 1e-12) break;
    const take = Math.min(amount, left);
    cost += take * price; left -= take; used++; worst = price;
  }
  return { cost, filled: qty - Math.max(left, 0), used, worst, complete: left <= 1e-9 };
}

/** Largest base quantity purchasable with `budget` quote (fee-inclusive) walking asks. */
export function qtyForBudget(asks: Level[], budget: number, feePct: number): number {
  let left = budget / (1 + feePct / 100), qty = 0;
  for (const [price, amount] of asks) {
    if (left <= 0) break;
    const cost = price * amount;
    if (cost <= left) { qty += amount; left -= cost; } else { qty += left / price; left = 0; }
  }
  return qty;
}

export interface BookCheck { ok: boolean; reason?: string }
export function validateBook(levels: Level[], side: 'asks' | 'bids'): BookCheck {
  if (!Array.isArray(levels) || levels.length === 0) return { ok: false, reason: `${side} are empty` };
  let prev = side === 'asks' ? -Infinity : Infinity;
  for (const l of levels) {
    if (!Array.isArray(l) || !(l[0] > 0) || !(l[1] > 0) || !Number.isFinite(l[0]) || !Number.isFinite(l[1])) return { ok: false, reason: `${side} contain an invalid level` };
    if (side === 'asks' ? l[0] < prev : l[0] > prev) return { ok: false, reason: `${side} are not sorted` };
    prev = l[0];
  }
  return { ok: true };
}

export interface ProfitInput {
  pair: string;
  investmentQuote: number;
  buyBook: BookSnapshot;
  sellBook: BookSnapshot;
  buyRules: MarketRules;
  sellRules: MarketRules;
  buyFee: FeeInfo;
  sellFee: FeeInfo;
  availableQuoteBuy: number;
  availableBaseSell: number;
  settings: Pick<FastSettings, 'rebalanceCostPct'>;
}

const emptyLeg = (exchange: string): LegCalc => ({
  exchange, vwap: 0, bestPrice: 0, levelsUsed: 0, depthBase: 0, quantity: 0, notional: 0, feePct: 0, feeQuote: 0,
  feeKnown: false, slippagePct: 0, limitPrice: 0, fullyFillable: false,
});

export function computeProfitability(p: ProfitInput): Calculation {
  const [base, quote] = p.pair.split('/');
  const notes: string[] = [];
  const asks = p.buyBook.asks, bids = p.sellBook.bids;
  const buy = emptyLeg(p.buyBook.exchange), sell = emptyLeg(p.sellBook.exchange);
  const blank: Calculation = {
    pair: p.pair, quote, base, requestedInvestmentQuote: p.investmentQuote, quantity: 0, buy, sell,
    grossProfitQuote: 0, slippageCostQuote: 0, otherCostsQuote: 0, totalCostsQuote: 0, netProfitQuote: 0, worstCaseNetQuote: 0,
    netRoiPct: 0, requiredCapitalQuote: 0, availableQuoteBuy: p.availableQuoteBuy, availableBaseSell: p.availableBaseSell,
    feasible: false, notes,
  };
  if (!(p.investmentQuote > 0) || !validateBook(asks, 'asks').ok || !validateBook(bids, 'bids').ok) {
    notes.push('Order-book data is missing or invalid, so nothing can be calculated.');
    return blank;
  }
  buy.exchange = p.buyBook.exchange; sell.exchange = p.sellBook.exchange;
  buy.bestPrice = asks[0][0]; sell.bestPrice = bids[0][0];
  buy.depthBase = asks.reduce((a, l) => a + l[1], 0);
  sell.depthBase = bids.reduce((a, l) => a + l[1], 0);
  buy.feePct = p.buyFee.takerPct; sell.feePct = p.sellFee.takerPct;
  buy.feeKnown = p.buyFee.known; sell.feeKnown = p.sellFee.known;
  if (!p.buyFee.known) notes.push(`Buy fee on ${buy.exchange} could not be read; ${p.buyFee.takerPct}% assumed (conservative).`);
  if (!p.sellFee.known) notes.push(`Sell fee on ${sell.exchange} could not be read; ${p.sellFee.takerPct}% assumed (conservative).`);

  // Quantity: what the budget buys, rounded DOWN to the coarser of both exchanges' quantity steps.
  const step = Math.max(p.buyRules.qtyStep || 0, p.sellRules.qtyStep || 0);
  const rawQty = qtyForBudget(asks, p.investmentQuote, buy.feePct);
  const qty = floorToStep(rawQty, step);
  blank.quantity = qty;
  buy.quantity = sell.quantity = qty;
  if (qty <= 0) { notes.push('The amount is too small to buy any whole tradable quantity.'); return blank; }

  const b = walkQty(asks, qty), s = walkQty(bids, qty);
  // If the whole visible ask book costs less than the requested amount, the request cannot be honoured at any price.
  const askDepthCost = asks.reduce((a, l) => a + l[0] * l[1], 0) * (1 + buy.feePct / 100);
  const depthShort = askDepthCost < p.investmentQuote * 0.99;
  if (depthShort) notes.push(`The buy-side order book only holds about ${askDepthCost.toFixed(2)} ${quote}, less than the ${p.investmentQuote} ${quote} requested.`);
  buy.fullyFillable = b.complete && !depthShort; sell.fullyFillable = s.complete;
  buy.levelsUsed = b.used; sell.levelsUsed = s.used;
  buy.notional = b.cost; sell.notional = s.cost;
  buy.vwap = b.filled > 0 ? b.cost / b.filled : 0;
  sell.vwap = s.filled > 0 ? s.cost / s.filled : 0;
  buy.slippagePct = buy.bestPrice > 0 ? ((buy.vwap - buy.bestPrice) / buy.bestPrice) * 100 : 0;
  sell.slippagePct = sell.bestPrice > 0 ? ((sell.bestPrice - sell.vwap) / sell.bestPrice) * 100 : 0;
  buy.feeQuote = b.cost * (buy.feePct / 100);
  sell.feeQuote = s.cost * (sell.feePct / 100);

  // Price caps for the orders: never accept anything worse than the deepest level the calculation relied on.
  buy.limitPrice = ceilToStep(b.worst, p.buyRules.priceTick);
  sell.limitPrice = floorToStep(s.worst, p.sellRules.priceTick);

  const gross = s.cost - b.cost; // already at executable VWAP, so depth/slippage impact is inside it
  const slippageCost = Math.max(0, (buy.vwap - buy.bestPrice) * qty) + Math.max(0, (sell.bestPrice - sell.vwap) * qty);
  const other = b.cost * (p.settings.rebalanceCostPct / 100);
  const fees = buy.feeQuote + sell.feeQuote;
  const net = gross - fees - other;
  const worstGross = sell.limitPrice * qty - buy.limitPrice * qty;
  const worstNet = worstGross - buy.limitPrice * qty * (buy.feePct / 100) - sell.limitPrice * qty * (sell.feePct / 100) - other;
  const required = b.cost + buy.feeQuote;

  notes.push('Spot trading only: no funding costs apply. Funds are pre-positioned on both exchanges, so no transfer happens during the trade; the rebalance allowance covers moving funds back later.');
  Object.assign(blank, {
    grossProfitQuote: gross, slippageCostQuote: slippageCost, otherCostsQuote: other, totalCostsQuote: fees + other,
    netProfitQuote: net, worstCaseNetQuote: worstNet, requiredCapitalQuote: required,
    netRoiPct: required > 0 ? (net / required) * 100 : 0,
  });
  blank.feasible =
    buy.fullyFillable && sell.fullyFillable &&
    qty >= (Math.max(p.buyRules.minBaseQty, p.sellRules.minBaseQty) || 0) &&
    b.cost >= (p.buyRules.minQuoteCost || 0) && s.cost >= (p.sellRules.minQuoteCost || 0) &&
    required <= p.availableQuoteBuy + 1e-9 && qty <= p.availableBaseSell + 1e-12;
  return blank;
}
