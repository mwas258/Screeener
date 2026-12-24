import type { Quality, QualityFactor } from './types.js';

export interface RankInput {
  netProfitUsd: number; netRoiPct: number; fillPct: number; depthUsd: number | null; capitalUsd: number;
  slippagePct: number; maxSlippagePct: number; quoteAgeSec: number | null; maxQuoteAgeSec: number;
  volumeUsd: number | null; volatilityPct: number | null; exchangesHealthy: boolean; exchangeErrors: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Transparent 0-100 score. Each factor's weight and points are returned so the UI can show the contribution. */
export function qualityScore(i: RankInput, rankable: boolean): Quality {
  const f = (id: string, label: string, weight: number, score: number, note: string): QualityFactor => ({ id, label, weight, score: Number(score.toFixed(3)), points: Number((weight * score).toFixed(2)), note });
  const factors: QualityFactor[] = [
    f('profit', 'Expected net profit', 25, clamp01(Math.log10(1 + Math.max(0, i.netProfitUsd)) / Math.log10(1 + 100)), `$${i.netProfitUsd.toFixed(2)} (full marks at $100)`),
    f('roi', 'Net ROI', 15, clamp01(i.netRoiPct / 1), `${i.netRoiPct.toFixed(3)}% (full marks at 1%)`),
    f('depth', 'Depth and fill', 15, clamp01(i.fillPct / 100) * (i.depthUsd == null ? 0.5 : clamp01(i.depthUsd / Math.max(1, i.capitalUsd * 5))), i.depthUsd == null ? 'depth unknown (half credit)' : `fill ${i.fillPct.toFixed(1)}%, depth $${Math.round(i.depthUsd).toLocaleString()}`),
    f('slippage', 'Slippage', 10, 1 - clamp01(i.slippagePct / Math.max(1e-9, i.maxSlippagePct)), `${i.slippagePct.toFixed(3)}% of ${i.maxSlippagePct}% allowed`),
    f('fresh', 'Quote freshness', 10, i.quoteAgeSec == null ? 0 : 1 - clamp01(i.quoteAgeSec / Math.max(1, i.maxQuoteAgeSec)), i.quoteAgeSec == null ? 'age unknown (no credit)' : `${i.quoteAgeSec.toFixed(1)}s old`),
    f('volume', 'Trading volume', 10, i.volumeUsd == null ? 0 : clamp01(Math.log10(Math.max(1, i.volumeUsd) / 1e5) / 2), i.volumeUsd == null ? 'unknown (no credit)' : `$${Math.round(i.volumeUsd).toLocaleString()} in 24h (full at $10M)`),
    f('volatility', 'Price volatility', 5, i.volatilityPct == null ? 0 : 1 - clamp01(i.volatilityPct / 10), i.volatilityPct == null ? 'unknown (no credit)' : `${i.volatilityPct.toFixed(1)}% 24h range`),
    f('reliability', 'Connectivity and reliability', 10, i.exchangesHealthy ? clamp01(1 - i.exchangeErrors * 0.25) : 0, i.exchangesHealthy ? `${i.exchangeErrors} recent exchange error(s)` : 'an exchange is failing'),
  ];
  const raw = factors.reduce((a, x) => a + x.points, 0);
  // A score can never rescue an opportunity: only qualified/conditional ones are rankable, everything else is shown as 0.
  return { score: rankable ? Math.round(raw) : 0, factors, rankable };
}

/** Qualified first, then conditional; inside a group by the chosen key. Never by gross spread by default. */
export type SortKey = 'netProfit' | 'netRoi' | 'quality' | 'liquidity' | 'slippage' | 'newest';
export function sortOpps<T extends { state: string; netProfitUsd: number | null; netRoiPct: number | null; quality: Quality | null; depthUsd: number | null; slippagePct: number | null; detectedAt: number }>(list: T[], key: SortKey = 'quality'): T[] {
  const group = (s: string) => (s === 'QUALIFIED' ? 0 : s === 'CONDITIONAL' ? 1 : s === 'MONITORING' || s === 'DETECTED' || s === 'EVALUATING' ? 2 : 3);
  const v = (o: T): number => {
    switch (key) {
      case 'netProfit': return o.netProfitUsd ?? -Infinity;
      case 'netRoi': return o.netRoiPct ?? -Infinity;
      case 'liquidity': return o.depthUsd ?? -Infinity;
      case 'slippage': return -(o.slippagePct ?? Infinity);
      case 'newest': return o.detectedAt;
      default: return (o.quality?.score ?? 0) * 1e6 + (o.netProfitUsd ?? 0); // tie-break by net profit
    }
  };
  return [...list].sort((a, b) => group(a.state) - group(b.state) || v(b) - v(a));
}
