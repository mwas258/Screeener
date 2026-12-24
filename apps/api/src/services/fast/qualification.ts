/**
 * Qualification service. The ONLY place that decides eligibility. The frontend just displays the result.
 * Pure: all live facts (books, balances, usage, connections) are passed in, so every rule is unit-testable.
 */
import { validateBook, computeProfitability } from './profitability.js';
import { evaluate } from '../evaluation/engine.js';
import { BookSnapshot, Balances, CheckResult, EvaluationSummary, FastSettings, FeeInfo, MarketRules, MarketStats, Qualification } from './types.js';

export interface ConnectionFacts {
  exchange: string;
  connected: boolean;
  canTrade: boolean;
  withdrawDisabled: boolean | null; // null = could not be verified
  withdrawAttested?: boolean; // owner attested it is off when the exchange cannot tell us
  error?: string;
}

export interface QualificationInput {
  now: number;
  ownerSelected: boolean;
  engineStopped: boolean;
  pair: string;
  buyExchange: string;
  sellExchange: string;
  investmentQuote: number;
  quotePriceUsd: number; // USD value of 1 quote unit (1 for USDT)
  settings: FastSettings;
  buyBook: BookSnapshot | null;
  sellBook: BookSnapshot | null;
  buyRules: MarketRules | null;
  sellRules: MarketRules | null;
  buyFee: FeeInfo | null;
  sellFee: FeeInfo | null;
  buyConn: ConnectionFacts | null;
  sellConn: ConnectionFacts | null;
  balancesBuy: Balances | null;
  balancesSell: Balances | null;
  buyStats?: MarketStats | null;
  sellStats?: MarketStats | null;
  usage: { capitalUsedUsd: number; executionsToday: number; openExposureUsd: number; realisedTodayUsd?: number };
  duplicate: boolean;
  mode: 'paper' | 'live';
}

export function qualify(i: QualificationInput): Qualification {
  const checks: CheckResult[] = [];
  const add = (id: string, label: string, ok: boolean, detail: string, critical = true) => checks.push({ id, label, ok, critical, detail });
  const [base, quote] = i.pair.split('/');
  const s = i.settings;
  const usd = i.investmentQuote * (i.quotePriceUsd || 0);

  add('owner_selected', 'Opportunity selected by the owner', i.ownerSelected, i.ownerSelected ? 'Selected and requested by you' : 'Not requested by the owner');
  add('engine_active', 'Engine not stopped', !i.engineStopped, i.engineStopped ? 'Emergency stop is active. Release it first.' : 'Engine is active');
  add('duplicate', 'No duplicate execution', !i.duplicate, i.duplicate ? 'The same request is already running or was already executed' : 'No matching earlier request');

  const pairOk = /^[A-Z0-9]{2,15}\/[A-Z0-9]{2,15}$/.test(i.pair) && i.buyExchange !== i.sellExchange && i.quotePriceUsd > 0;
  add('pair_supported', 'Supported trading pair', pairOk && Boolean(i.buyRules?.tradable) && Boolean(i.sellRules?.tradable),
    !pairOk ? 'Pair is invalid, both exchanges are the same, or the quote currency is not a supported stablecoin (USDT/USDC)' : i.buyRules?.tradable && i.sellRules?.tradable ? `${i.pair} is tradable on both exchanges` : `${i.pair} is not tradable on one of the exchanges`);
  const exAllowed = s.allowedExchanges.includes(i.buyExchange) && s.allowedExchanges.includes(i.sellExchange);
  add('exchange_allowed', 'Exchanges allowed in settings', exAllowed, exAllowed ? 'Both exchanges are allowed' : 'One of the exchanges is not in your allowed list');
  const pairAllowed = s.allowedPairs.length === 0 || s.allowedPairs.includes(i.pair);
  add('pair_allowed', 'Pair allowed in settings', pairAllowed, pairAllowed ? 'Allowed' : `${i.pair} is not in your allowed pairs`);

  const connOk = (c: ConnectionFacts | null) => Boolean(c && c.connected);
  add('connections', 'Valid exchange connections', connOk(i.buyConn) && connOk(i.sellConn),
    connOk(i.buyConn) && connOk(i.sellConn) ? 'Both exchanges connected' : `Not connected: ${[!connOk(i.buyConn) && i.buyExchange, !connOk(i.sellConn) && i.sellExchange].filter(Boolean).join(', ')}`);
  const permOk = (c: ConnectionFacts | null) => Boolean(c && c.canTrade && (c.withdrawDisabled === true || (c.withdrawDisabled === null && c.withdrawAttested)));
  const permDetail = (c: ConnectionFacts | null, n: string) =>
    !c ? `${n}: no connection` : !c.canTrade ? `${n}: key cannot trade` : c.withdrawDisabled === false ? `${n}: withdrawals are ENABLED on this key. Create a trade-only key.` : c.withdrawDisabled === null && !c.withdrawAttested ? `${n}: withdrawal permission could not be verified` : `${n}: trade-only`;
  const bothPerm = permOk(i.buyConn) && permOk(i.sellConn);
  add('api_permissions', 'Trade-only API permissions', bothPerm, bothPerm ? 'Trading allowed, withdrawals disabled' : `${permDetail(i.buyConn, i.buyExchange)}; ${permDetail(i.sellConn, i.sellExchange)}`);

  const age = (b: BookSnapshot | null) => (b ? (i.now - b.fetchedAt) / 1000 : Infinity);
  const fresh = age(i.buyBook) <= s.maxDataAgeSec && age(i.sellBook) <= s.maxDataAgeSec;
  add('data_fresh', 'Fresh market data', fresh,
    fresh ? `Data is ${Math.max(age(i.buyBook), age(i.sellBook)).toFixed(1)}s old (limit ${s.maxDataAgeSec}s)` : `Market data is too old or missing (limit ${s.maxDataAgeSec}s)`);
  const bookCheck = i.buyBook && i.sellBook ? [validateBook(i.buyBook.asks, 'asks'), validateBook(i.sellBook.bids, 'bids')] : null;
  const bookOk = Boolean(bookCheck && bookCheck.every((c) => c.ok));
  add('book_valid', 'Valid order-book data', bookOk, bookOk ? 'Order books are valid' : bookCheck ? bookCheck.find((c) => !c.ok)!.reason || 'Invalid order book' : 'Order books unavailable');

  // Limits that do not need market data
  const maxPer = usd <= s.maxInvestmentPerTradeUsd + 1e-9;
  add('max_per_trade', 'Within maximum capital per trade', maxPer, `$${usd.toFixed(2)} requested, limit $${s.maxInvestmentPerTradeUsd}`);
  const dailyCap = i.usage.capitalUsedUsd + usd <= s.maxDailyCapitalUsd + 1e-9;
  add('daily_capital', 'Within daily capital limit', dailyCap, `$${i.usage.capitalUsedUsd.toFixed(2)} used today + $${usd.toFixed(2)}, limit $${s.maxDailyCapitalUsd}`);
  const dailyCount = i.usage.executionsToday < s.maxDailyExecutions;
  add('daily_count', 'Within daily execution limit', dailyCount, `${i.usage.executionsToday} of ${s.maxDailyExecutions} used today`);
  const lossToday = Math.max(0, -(i.usage.realisedTodayUsd || 0));
  add('daily_loss', 'Within daily loss limit', lossToday < s.maxDailyLossUsd || s.maxDailyLossUsd === 0 && lossToday === 0, `$${lossToday.toFixed(2)} realised loss today, limit $${s.maxDailyLossUsd}`);
  const expOk = i.usage.openExposureUsd <= s.maxOpenExposureUsd + 1e-9 && (s.riskPolicy !== 'strict' || i.usage.openExposureUsd === 0);
  add('exposure', 'Exposure limits', expOk, i.usage.openExposureUsd > 0 ? `$${i.usage.openExposureUsd.toFixed(2)} of unhedged exposure is open` : 'No open unhedged exposure');
  add('mode_allowed', 'Execution mode allowed', i.mode === 'paper' || s.liveEnabled,
    i.mode === 'paper' ? 'Paper trading (no real money)' : s.liveEnabled ? 'Live trading enabled by you' : 'Live trading is not enabled in settings');

  let calculation = null as Qualification['calculation'];
  const haveData = i.buyBook && i.sellBook && i.buyRules && i.sellRules && bookOk;
  if (haveData && i.investmentQuote > 0) {
    const feeFallback: FeeInfo = { takerPct: s.unknownFeePct, known: false };
    calculation = computeProfitability({
      pair: i.pair, investmentQuote: i.investmentQuote, buyBook: i.buyBook!, sellBook: i.sellBook!,
      buyRules: i.buyRules!, sellRules: i.sellRules!, buyFee: i.buyFee || feeFallback, sellFee: i.sellFee || feeFallback,
      availableQuoteBuy: i.balancesBuy?.[quote] ?? 0, availableBaseSell: i.balancesSell?.[base] ?? 0, settings: s,
    });
  }
  const c = calculation;
  const qp = i.quotePriceUsd || 0;
  add('balances', 'Sufficient balances', Boolean(c && c.availableQuoteBuy + 1e-9 >= c.requiredCapitalQuote && c.availableBaseSell + 1e-12 >= c.quantity && c.quantity > 0),
    !c ? 'Cannot check without market data' : `${quote} on ${i.buyExchange}: ${c.availableQuoteBuy.toFixed(2)} (need ${c.requiredCapitalQuote.toFixed(2)}); ${base} on ${i.sellExchange}: ${c.availableBaseSell} (need ${c.quantity})`);
  add('liquidity', 'Enough order-book liquidity', Boolean(c && c.buy.fullyFillable && c.sell.fullyFillable && c.quantity > 0),
    !c ? 'Cannot check without market data' : c.buy.fullyFillable && c.sell.fullyFillable ? `Full quantity fills (${c.buy.levelsUsed} buy / ${c.sell.levelsUsed} sell levels)` : 'The order books cannot fill the requested quantity');
  const minQty = c ? Math.max(i.buyRules!.minBaseQty, i.sellRules!.minBaseQty) : 0;
  const minCost = c ? Math.max(i.buyRules!.minQuoteCost, i.sellRules!.minQuoteCost) : 0;
  add('min_order_size', 'Minimum order size met', Boolean(c && c.quantity > 0 && c.quantity >= minQty && c.buy.notional >= i.buyRules!.minQuoteCost && c.sell.notional >= i.sellRules!.minQuoteCost),
    !c ? 'Cannot check without market data' : `Quantity ${c.quantity} (min ${minQty}), value ${c.buy.notional.toFixed(2)} ${quote} (min ${minCost})`);
  add('precision', 'Quantity and price precision valid', Boolean(c && c.quantity > 0),
    !c ? 'Cannot check without market data' : c.quantity > 0 ? `Quantity rounded to the exchange step: ${c.quantity} ${base}` : 'Amount is smaller than one exchange quantity step');
  const slip = c ? Math.max(c.buy.slippagePct, c.sell.slippagePct) : Infinity;
  add('slippage', 'Within maximum slippage', Boolean(c) && slip <= s.maxSlippagePct, c ? `Worst side ${slip.toFixed(3)}% (limit ${s.maxSlippagePct}%)` : 'Cannot check without market data');
  const feesKnown = c ? c.buy.feeKnown && c.sell.feeKnown : false;
  add('fees', 'Fees known', feesKnown || (s.riskPolicy === 'standard' && Boolean(c)),
    !c ? 'Cannot check without market data' : feesKnown ? 'Real trading fees read from the exchanges' : s.riskPolicy === 'standard' ? 'Some fees are estimated (conservative default used)' : 'Some fees could not be read and strict risk policy is on');
  const netUsd = c ? c.netProfitQuote * qp : 0;
  add('net_profit', 'Minimum net profit', Boolean(c) && netUsd >= s.minNetProfitUsd && c!.netProfitQuote > 0, c ? `Estimated net $${netUsd.toFixed(2)} (min $${s.minNetProfitUsd})` : 'Cannot check without market data');
  add('net_roi', 'Minimum net ROI', Boolean(c) && c!.netRoiPct >= s.minNetRoiPct && c!.netProfitQuote > 0, c ? `Estimated net ROI ${c.netRoiPct.toFixed(3)}% (min ${s.minNetRoiPct}%)` : 'Cannot check without market data');
  add('worst_case', 'Still profitable at the order price caps', Boolean(c) && c!.worstCaseNetQuote > 0, c ? `Worst case net ${c.worstCaseNetQuote.toFixed(4)} ${quote}` : 'Cannot check without market data');

  // The Evaluation Engine runs on the very same books, fees and rules, so Screener Fast and the Calculator agree.
  // Strict policy: anything short of FAVOURABLE/CONDITIONAL blocks (unknown is not a pass). Standard policy: only a failed mandatory condition blocks.
  let evaluation: EvaluationSummary | undefined;
  if (haveData && usd > 0) {
    const bk = i.buyBook!, sk = i.sellBook!;
    const ev = evaluate({
      pair: i.pair, buyExchange: i.buyExchange, sellExchange: i.sellExchange, asks: bk.asks, bids: sk.bids, quoteUsd: qp, capitalUsd: usd, mode: 'prefunded',
      buyFeePct: i.buyFee?.known ? i.buyFee.takerPct : null, sellFeePct: i.sellFee?.known ? i.sellFee.takerPct : null, transferFeeUsd: null, transferAvailable: null,
      buyBookAgeSec: (i.now - bk.fetchedAt) / 1000, sellBookAgeSec: (i.now - sk.fetchedAt) / 1000,
      buyConnected: connOk(i.buyConn), sellConnected: connOk(i.sellConn), pairValid: pairOk,
      volumeBuyUsd: i.buyStats?.volumeUsd ?? null, volumeSellUsd: i.sellStats?.volumeUsd ?? null,
      minOrderQuoteBuy: i.buyRules!.minQuoteCost, minOrderQuoteSell: i.sellRules!.minQuoteCost, minOrderBaseBuy: i.buyRules!.minBaseQty, minOrderBaseSell: i.sellRules!.minBaseQty,
      buyTradable: i.buyRules!.tradable, sellTradable: i.sellRules!.tradable,
      volatilityPct: i.buyStats?.volatilityPct != null || i.sellStats?.volatilityPct != null ? Math.max(i.buyStats?.volatilityPct ?? 0, i.sellStats?.volatilityPct ?? 0) : null,
      config: { minNetProfitUsd: s.minNetProfitUsd, minNetRoiPct: s.minNetRoiPct, maxSlippagePct: s.maxSlippagePct, maxBookAgeSec: s.maxDataAgeSec, unknownFeePct: s.unknownFeePct, rebalanceCostPct: s.rebalanceCostPct, maxCapitalUsd: s.maxInvestmentPerTradeUsd },
    });
    evaluation = {
      verdict: ev.verdict, reason: ev.verdictReason, netProfitUsd: ev.selected.netProfitUsd, netRoiPct: ev.selected.netRoiPct,
      breakEvenSpreadPct: ev.selected.breakEvenSpreadPct, grossSpreadPct: ev.selected.grossSpreadPct,
      maxProfitableUsd: ev.sizes.maxProfitableUsd, optimalUsd: ev.sizes.optimalUsd, recommendedUsd: ev.sizes.recommendedUsd,
      attention: ev.params.filter((p) => p.status !== 'PASS').map((p) => ({ id: p.id, name: p.name, status: p.status, actual: p.actual, required: p.required, reason: p.reason, action: p.action })),
    };
    const strict = s.riskPolicy === 'strict';
    const blocked = ev.verdict === 'NOT FAVOURABLE' || (strict && ev.verdict === 'INSUFFICIENT DATA');
    add('evaluation', 'Opportunity evaluation', !blocked, `${ev.verdict}: ${ev.verdictReason}`);
  } else {
    add('evaluation', 'Opportunity evaluation', false, 'Cannot evaluate without valid market data');
  }

  const failed = checks.filter((x) => !x.ok && x.critical);
  return { eligible: failed.length === 0, evaluation, passed: checks.filter((x) => x.ok), failed, calculation, evaluatedAt: new Date(i.now).toISOString() };
}
