/**
 * Live airdrop candidates.
 * Source: DeFiLlama public protocols API. Protocols with real usage (TVL) but no
 * token yet are the classic airdrop candidates. These are NOT confirmed airdrops;
 * every entry is labelled "speculative" and says so.
 * Cached in memory, fetched with a timeout, and always falls back to whatever was
 * last fetched (or nothing - the curated list still works).
 */
import { AirdropOpportunity } from '../../../../packages/shared/src/types.js';
import { calculateAirdropScore } from './airdrop-service.js';

const SOURCE_URL = 'https://api.llama.fi/protocols';
const TTL_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 8000;
const MIN_TVL = 20_000_000;
const MAX_ITEMS = 40;
const EXCLUDED = new Set(['CEX', 'Bridge', 'Chain', 'CeDeFi', 'Wrapped', 'Basis Trading', 'Reserve Currency']);

let cache: AirdropOpportunity[] = [];
let fetchedAt = 0;
let inflight: Promise<void> | null = null;
const firstSeen = new Map<string, string>();
let seededOnce = false;

export function getLiveAirdrops(): AirdropOpportunity[] {
  return cache;
}
export function liveFetchedAt(): string | null {
  return fetchedAt ? new Date(fetchedAt).toISOString() : null;
}

function toAirdrop(p: any, nowIso: string, markNew: boolean): AirdropOpportunity | null {
  if (!p?.slug || !p?.name) return null;
  if (p.symbol && p.symbol !== '-') return null; // already has a token
  if (EXCLUDED.has(p.category)) return null;
  const tvl = Number(p.tvl) || 0;
  if (tvl < MIN_TVL) return null;
  const id = `live-${p.slug}`;
  if (!firstSeen.has(id)) firstSeen.set(id, markNew ? nowIso : new Date(0).toISOString());
  const seen = firstSeen.get(id)!;
  const isNew = Date.now() - new Date(seen).getTime() < 7 * 86400_000;
  const chains: string[] = Array.isArray(p.chains) ? p.chains : [];
  const network = chains[0] || 'Multi-chain';
  const tvlM = tvl / 1e6;
  const breakdown = calculateAirdropScore({
    vcFundingUsdMillions: 0,
    tier1VCCount: 0,
    hasActiveTestnet: false,
    tvlOrVolumeEstimateUsdMillions: tvlM,
    costIsFree: false,
    hasClearTasks: false,
    hasSybilProtection: false,
    smartContractRiskLevel: tvlM >= 100 ? 'medium' : 'high',
  });
  const url = p.url || `https://defillama.com/protocol/${p.slug}`;
  const tvlLabel = tvlM >= 1000 ? `$${(tvlM / 1000).toFixed(1)}B` : `$${Math.round(tvlM)}M`;
  return {
    id,
    name: p.name,
    network,
    category: 'speculative',
    rewardStatus: 'speculative',
    summary: `${p.name} (${p.category || 'DeFi'}) has about ${tvlLabel} of real user deposits and no token yet. The team has NOT announced an airdrop - this is only a watch-list candidate.`,
    detailedAnalysis: `Listed on DeFiLlama with ${tvlLabel} TVL across ${chains.slice(0, 5).join(', ') || 'multiple chains'} and no token symbol. Protocols in this position sometimes reward early users, but many never do. Check the official site and X account for any announcement before spending money. Nothing here is a promise of rewards.`,
    score: breakdown.totalScore,
    scoreBreakdown: breakdown,
    websiteUrl: url,
    campaignUrl: url,
    twitterHandle: p.twitter ? String(p.twitter) : undefined,
    eligibilityRequirements: ['No official criteria published. Using the product normally is the only known signal.'],
    tasks: [
      { id: 'visit', title: 'Check the official site and X account', description: 'Confirm the real domain and look for any token or points announcement.', directUrl: url, isMandatory: true, estimatedMinutes: 5 },
      { id: 'use', title: 'Use the product with a small amount', description: 'Only if you are comfortable with the smart-contract risk. Never approve unlimited spending.', isMandatory: false, estimatedMinutes: 15 },
    ],
    costRequirement: 'capital_deposit',
    costEstimateLabel: 'Needs real funds (use a small amount)',
    riskLevel: tvlM >= 100 ? 'medium' : 'high',
    riskReason: 'Unconfirmed airdrop. You would be depositing real funds into a DeFi protocol.',
    estimatedEffort: 'medium',
    deadline: 'No date announced',
    isExpiringSoon: false,
    backers: [],
    lastVerifiedAt: nowIso,
    verificationSource: 'DeFiLlama public data (unconfirmed airdrop candidate)',
    securityWarnings: ['Not a confirmed airdrop.', 'Beware fake claim sites and unlimited token approvals.'],
    logoUrl: `https://icons.llamao.fi/icons/protocols/${p.slug}`,
    isLive: true,
    isNew,
    firstSeenAt: seen,
  };
}

export async function refreshLiveAirdrops(force = false): Promise<void> {
  if (!force && cache.length && Date.now() - fetchedAt < TTL_MS) return;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      const res = await fetch(SOURCE_URL, { signal: ctrl.signal, headers: { accept: 'application/json' } });
      clearTimeout(t);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: any[] = await res.json();
      if (!Array.isArray(data)) throw new Error('unexpected payload');
      const nowIso = new Date().toISOString();
      const picked = data
        .filter((p) => (!p.symbol || p.symbol === '-') && !EXCLUDED.has(p.category) && (Number(p.tvl) || 0) >= MIN_TVL)
        .sort((a, b) => (Number(b.tvl) || 0) - (Number(a.tvl) || 0))
        .slice(0, MAX_ITEMS);
      // First ever fetch seeds the baseline so nothing is flagged "new" on a cold start.
      const markNew = seededOnce;
      const mapped = picked.map((p) => toAirdrop(p, nowIso, markNew)).filter(Boolean) as AirdropOpportunity[];
      if (mapped.length) {
        cache = mapped;
        fetchedAt = Date.now();
        seededOnce = true;
      }
    } catch (err) {
      console.warn('[airdrops] live refresh failed, keeping previous data:', (err as Error).message);
      if (!fetchedAt) fetchedAt = Date.now() - TTL_MS + 5 * 60 * 1000; // retry in ~5 min
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
