import type { Evaluation, Param, Verdict } from '../evaluation/engine.js';

export type OppState = 'DETECTED' | 'EVALUATING' | 'QUALIFIED' | 'CONDITIONAL' | 'REJECTED' | 'MONITORING' | 'EXPIRED' | 'UNAVAILABLE';
export type Strategy = 'cross_prefunded' | 'cross_transfer';
export type ReqMode = 'mandatory' | 'preferred';

/** User-configurable screening requirements. Anything unknown is never treated as a pass. */
export interface ScreenerSettings {
  strategy: Strategy;
  capitalUsd: number;
  minNetProfitUsd: number;
  minNetRoiPct: number;
  minVolumeUsd: number; // 0 = engine default (max(100k, 50x size))
  minDepthUsd: number; // order-book depth on the thinner side, within the 100 levels read
  maxSlippagePct: number;
  maxImpactPct: number;
  maxQuoteAgeSec: number;
  minFillPct: number;
  exchanges: string[]; // empty = all enabled
  assets: string[]; // empty = all
  requirements: Record<'netProfit' | 'netRoi' | 'volume' | 'depth' | 'slippage' | 'impact' | 'quoteAge' | 'fill', ReqMode>;
}

export const DEFAULT_SCREENER_SETTINGS: ScreenerSettings = {
  strategy: 'cross_prefunded', capitalUsd: 1000, minNetProfitUsd: 1, minNetRoiPct: 0.1, minVolumeUsd: 0, minDepthUsd: 1000,
  maxSlippagePct: 0.3, maxImpactPct: 1, maxQuoteAgeSec: 10, minFillPct: 99.5, exchanges: [], assets: [],
  requirements: { netProfit: 'mandatory', netRoi: 'mandatory', volume: 'mandatory', depth: 'preferred', slippage: 'preferred', impact: 'preferred', quoteAge: 'mandatory', fill: 'mandatory' },
};

export interface QualityFactor { id: string; label: string; weight: number; score: number; points: number; note: string }
export interface Quality { score: number; factors: QualityFactor[]; rankable: boolean }

export interface Transition { at: number; from: OppState | null; to: OppState; reason: string }

export interface Opportunity {
  id: string; // buyExchange>sellExchange:pair:strategy
  asset: string; pair: string; buyExchange: string; sellExchange: string; strategy: Strategy;
  state: OppState;
  detectedAt: number; updatedAt: number; lastSeenAt: number;
  expirationReason: string | null;
  verdict: Verdict | null;
  netProfitUsd: number | null; netRoiPct: number | null; grossSpreadPct: number | null; executableSpreadPct: number | null; breakEvenSpreadPct: number | null;
  buyPrice: number | null; sellPrice: number | null; // executable VWAPs
  maxProfitableUsd: number | null; optimalUsd: number | null; recommendedUsd: number | null; availableUsd: number | null;
  fillPct: number | null; slippagePct: number | null; impactPct: number | null;
  volumeUsd: number | null; depthUsd: number | null;
  quoteAgeSec: number | null;
  quality: Quality | null;
  passed: string[]; failed: Param[]; warnings: Param[];
  reasons: string[]; // rejection reasons / why not qualified
  suggestions: string[];
  history: Transition[];
}

export interface ExchangeHealth { id: string; name: string; status: 'connected' | 'error' | 'disabled'; restLatencyMs: number | null; lastOkAt: number | null; error: string | null; pairs: number }

export interface Overview {
  mode: 'REST polling' | 'REST + WebSocket'; // WebSocket only when a feed is actually synced
  websocket: { active: boolean; note: string; exchanges?: string[]; medianLatencyMs?: number | null };
  exchanges: ExchangeHealth[]; connected: number; failing: number;
  pairsMonitored: number; crossListedPairs: number; candidates: number;
  detected: number; qualified: number; conditional: number; rejected: number; expired: number;
  latency: { marketDataMs: number | null; detectionMs: number | null; evaluationMs: number | null; endToEndMs: number | null; marketDataAgeSec: number | null };
  apiRequests: { lastScan: number; total: number };
  lastSyncAt: string | null; scans: number;
}

export type { Evaluation };
