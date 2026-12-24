/** Screener Fast: shared types. Owner-controlled, execution-only arbitrage engine. */

export type Level = [number, number]; // [price, base amount]

export type ExecState =
  | 'DRAFT' | 'VALIDATING' | 'REJECTED' | 'READY' | 'CONFIRMED' | 'EXECUTING' | 'PARTIALLY_FILLED'
  | 'HEDGED' | 'RECONCILING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'UNHEDGED' | 'RECOVERY';

export type RecoveryPolicy = 'hold_and_alert' | 'unwind_at_market';
export type RiskPolicy = 'strict' | 'standard';

/** Exchanges the owner can tick on. Any of them can be used in paper mode; live also needs an API connection. */
export const FAST_EXCHANGES = ['binance', 'bybit', 'okx', 'kucoin', 'gateio', 'mexc', 'bitget', 'htx', 'kraken', 'coinbase', 'cryptocom', 'bingx', 'bitmart', 'lbank'];
/** Paper trading never uses more than this per exchange or per trade, until the owner resets the paper wallet. */
export const PAPER_CAP_USD = 10_000;

export interface FastSettings {
  minNetRoiPct: number;
  minNetProfitUsd: number;
  maxInvestmentPerTradeUsd: number;
  maxDailyCapitalUsd: number;
  maxDailyExecutions: number;
  maxDailyLossUsd: number; // stop trading for the day once realised losses reach this
  maxSlippagePct: number;
  maxDataAgeSec: number;
  allowedExchanges: string[];
  allowedPairs: string[]; // empty = any pair the owner selects on an allowed exchange
  riskPolicy: RiskPolicy;
  recoveryPolicy: RecoveryPolicy;
  unwindMaxLossPct: number; // only for unwind_at_market
  maxOpenExposureUsd: number; // unhedged exposure allowed before everything is blocked
  rebalanceCostPct: number; // conservative allowance for moving funds back between exchanges later
  unknownFeePct: number; // used when the real fee cannot be read (never assumed zero)
  liveEnabled: boolean; // real money; also needs the server switch SCREENER_FAST_LIVE=true
  paperQuoteBalanceUsd: number; // paper-trading wallet per exchange
}

export const DEFAULT_SETTINGS: FastSettings = {
  minNetRoiPct: 0.3,
  minNetProfitUsd: 1,
  maxInvestmentPerTradeUsd: 200,
  maxDailyCapitalUsd: 1000,
  maxDailyExecutions: 10,
  maxDailyLossUsd: 50,
  maxSlippagePct: 0.15,
  maxDataAgeSec: 5,
  allowedExchanges: ['binance', 'bybit', 'okx'],
  allowedPairs: [],
  riskPolicy: 'strict',
  recoveryPolicy: 'hold_and_alert',
  unwindMaxLossPct: 1,
  maxOpenExposureUsd: 500,
  rebalanceCostPct: 0.05,
  unknownFeePct: 0.2,
  liveEnabled: false,
  paperQuoteBalanceUsd: 1000,
};

export interface MarketRules {
  minBaseQty: number;
  minQuoteCost: number; // minimum notional in quote currency
  qtyStep: number; // quantity precision as a step (e.g. 0.0001)
  priceTick: number; // price precision as a tick (e.g. 0.01)
  tradable: boolean;
}

export interface BookSnapshot {
  exchange: string;
  pair: string;
  asks: Level[];
  bids: Level[];
  fetchedAt: number; // ms epoch
}

export interface Balances {
  [asset: string]: number;
}

export interface FeeInfo {
  takerPct: number;
  known: boolean; // false => the conservative default was used
}

export interface LegCalc {
  exchange: string;
  vwap: number;
  bestPrice: number;
  levelsUsed: number;
  depthBase: number; // total base quantity in the walked book
  quantity: number; // after precision rounding
  notional: number; // quote
  feePct: number;
  feeQuote: number;
  feeKnown: boolean;
  slippagePct: number;
  limitPrice: number; // worst price we will accept (price-capped order)
  fullyFillable: boolean;
}

export interface Calculation {
  pair: string;
  quote: string;
  base: string;
  requestedInvestmentQuote: number;
  quantity: number;
  buy: LegCalc;
  sell: LegCalc;
  grossProfitQuote: number;
  slippageCostQuote: number;
  otherCostsQuote: number;
  totalCostsQuote: number; // fees + slippage + other
  netProfitQuote: number;
  worstCaseNetQuote: number; // if both orders fill at their price caps
  netRoiPct: number;
  requiredCapitalQuote: number;
  availableQuoteBuy: number;
  availableBaseSell: number;
  feasible: boolean;
  notes: string[];
}

export interface CheckResult {
  id: string;
  label: string;
  ok: boolean;
  critical: boolean;
  detail: string;
}

export interface MarketStats { volumeUsd: number | null; volatilityPct: number | null }

/** Summary of the Evaluation Engine run on the same books, fees and rules (shown in the review screen). */
export interface EvaluationSummary {
  verdict: 'FAVOURABLE' | 'CONDITIONAL' | 'NOT FAVOURABLE' | 'INSUFFICIENT DATA';
  reason: string;
  netProfitUsd: number; netRoiPct: number; breakEvenSpreadPct: number; grossSpreadPct: number;
  maxProfitableUsd: number | null; optimalUsd: number | null; recommendedUsd: number | null;
  attention: { id: string; name: string; status: string; actual: string; required: string; reason: string; action: string }[];
}

export interface Qualification {
  eligible: boolean;
  evaluation?: EvaluationSummary;
  passed: CheckResult[];
  failed: CheckResult[];
  calculation: Calculation | null;
  evaluatedAt: string;
}

export interface OrderRecord {
  id: string;
  executionId: string;
  leg: 'buy' | 'sell' | 'recovery';
  exchange: string;
  pair: string;
  side: 'buy' | 'sell';
  type: 'limit_ioc' | 'market';
  requestedQty: number;
  limitPrice?: number;
  exchangeOrderId?: string;
  status: 'pending' | 'open' | 'filled' | 'partial' | 'rejected' | 'cancelled' | 'unknown' | 'timeout';
  filledQty: number;
  avgPrice: number;
  feeQuote: number;
  feeKnown: boolean;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExecEvent {
  at: string;
  type: string;
  message: string;
  data?: Record<string, unknown>;
}

export interface ExecutionRecord {
  id: string;
  userId: string;
  idempotencyKey: string;
  confirmTokenHash?: string;
  state: ExecState;
  mode: 'paper' | 'live';
  pair: string;
  buyExchange: string;
  sellExchange: string;
  investmentQuote: number;
  quote: string;
  qualification: Qualification | null;
  orders: OrderRecord[];
  events: ExecEvent[];
  report?: ExecutionReport;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface ExecutionReport {
  requestedInvestmentQuote: number;
  buyFilledQty: number;
  sellFilledQty: number;
  matchedQty: number;
  unmatchedQty: number;
  unmatchedSide: 'base_long' | 'base_short' | 'none';
  avgBuyPrice: number;
  avgSellPrice: number;
  actualFeesQuote: number;
  feesFullyKnown: boolean;
  estimatedNetProfitQuote: number;
  realisedProfitQuote: number | null; // null when it cannot be determined (unhedged / unknown fees)
  realisedRoiPct: number | null;
  durationMs: number;
  outcome: 'completed' | 'unhedged' | 'failed' | 'cancelled';
  notes: string[];
}
