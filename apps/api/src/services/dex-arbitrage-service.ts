/**
 * DEX arbitrage scanner (read-only, public data from the DexScreener API: https://api.dexscreener.com, no key).
 *
 * Two kinds of gap are reported, both for tokens that already trade on the CEXes we scan:
 *   dex-dex  buy in one pool and sell in another pool of the SAME token on the SAME chain (no bridge needed)
 *   dex-cex  buy on a DEX and sell on a CEX, or the reverse (needs a deposit/withdrawal between them)
 *
 * Fake-token defences: a pool only counts if its token is the dominant one for that ticker on its chain, its price is
 * within 12% of the CEX price for that ticker, and it has real liquidity, volume and age.
 */
import { getCexReferences, type CexReference } from './crypto-arbitrage-service.js';

const API = 'https://api.dexscreener.com';
const MIN_POOL_LIQUIDITY_USD = 50_000;
const MIN_POOL_VOLUME_24H_USD = 20_000;
const MIN_POOL_AGE_MS = 3 * 86_400_000;
const MAX_DEVIATION_FROM_CEX = 0.12;
const MAX_PLAUSIBLE_GROSS_PERCENT = 15;
const DEX_FEE_PERCENT = 0.3; // typical AMM swap fee per swap
const TRADE_USD = 1000;
const MAX_SYMBOLS = 25;
const MAX_CHAINS_PER_SYMBOL = 3;
const CACHE_TTL_MS = 60_000;
const CONCURRENCY = 6;

// Quote tokens whose USD price DexScreener can derive reliably.
const TRUSTED_QUOTES = new Set(['USDT', 'USDC', 'DAI', 'WETH', 'ETH', 'WBNB', 'BNB', 'SOL', 'WSOL', 'WBTC', 'WMATIC', 'USDC.E', 'USDBC']);
// Symbols that are themselves quote/stable/wrapped assets: nothing to arbitrage against a USDT book.
const SKIP_SYMBOLS = new Set(['USDT', 'USDC', 'DAI', 'BUSD', 'TUSD', 'FDUSD', 'USDE', 'PYUSD', 'WBTC', 'WETH', 'WBNB', 'WSOL']);
// Rough cost of one swap + one transfer leg, in USD, by chain.
const GAS_USD: Record<string, number> = {
  ethereum: 8, bsc: 0.3, base: 0.1, arbitrum: 0.3, polygon: 0.1, solana: 0.05, avalanche: 0.3, optimism: 0.2,
};

export interface DexPair {
  chainId: string;
  dexId: string;
  url?: string;
  pairAddress: string;
  baseToken: { address: string; symbol: string };
  quoteToken: { address: string; symbol: string };
  priceUsd?: string;
  liquidity?: { usd?: number };
  volume?: { h24?: number };
  pairCreatedAt?: number;
}

export interface DexVenue {
  name: string; // "uniswap on ethereum" / "Binance"
  type: 'dex' | 'cex';
  priceUsd: number;
  liquidityUsd?: number;
  url?: string;
}

export interface DexOpportunity {
  id: string;
  kind: 'dex-dex' | 'dex-cex';
  symbol: string;
  chain: string;
  buy: DexVenue;
  sell: DexVenue;
  grossPercent: number;
  netPercent: number;
  estimatedProfitUsd: number; // on $1,000
  liquidityUsd: number; // thinnest DEX pool involved
  gasUsd: number;
  requiresTransfer: boolean;
  detectedAt: string;
}

export type FetchJson = (url: string) => Promise<any>;

const defaultFetchJson: FetchJson = async url => {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`DexScreener HTTP ${res.status}`);
  return res.json();
};

const asPairs = (body: any): DexPair[] => (Array.isArray(body) ? body : Array.isArray(body?.pairs) ? body.pairs : []);
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    })
  );
  return out;
}

/** A pool we are willing to trade against: real liquidity/volume/age, trusted quote, price near the CEX price. */
function usablePool(p: DexPair, symbol: string, tokenAddress: string, cexMid: number, now: number): boolean {
  const price = num(p.priceUsd);
  return (
    p.baseToken?.symbol?.toUpperCase() === symbol &&
    p.baseToken.address?.toLowerCase() === tokenAddress &&
    TRUSTED_QUOTES.has(p.quoteToken?.symbol?.toUpperCase() ?? '') &&
    price > 0 &&
    Math.abs(price - cexMid) / cexMid <= MAX_DEVIATION_FROM_CEX &&
    num(p.liquidity?.usd) >= MIN_POOL_LIQUIDITY_USD &&
    num(p.volume?.h24) >= MIN_POOL_VOLUME_24H_USD &&
    !!p.pairCreatedAt &&
    now - p.pairCreatedAt >= MIN_POOL_AGE_MS
  );
}

const venueName = (p: DexPair) => `${p.dexId} (${p.chainId})`;
const impactPercent = (liquidityUsd: number) => ((2 * TRADE_USD) / liquidityUsd) * 100; // constant-product estimate

/** Pure: turn the pools of one token on one chain (plus the CEX reference) into opportunities. Exported for tests. */
export function opportunitiesForToken(symbol: string, chain: string, pools: DexPair[], cex: CexReference, now = Date.now()): DexOpportunity[] {
  if (pools.length === 0) return [];
  const gas = GAS_USD[chain] ?? 1;
  const out: DexOpportunity[] = [];
  const mk = (
    kind: DexOpportunity['kind'],
    buy: DexVenue,
    sell: DexVenue,
    gross: number,
    feesPercent: number,
    impactPct: number,
    gasUsd: number,
    liq: number,
    transfer: boolean
  ) => {
    if (!(gross > 0) || gross > MAX_PLAUSIBLE_GROSS_PERCENT) return; // only real gaps; huge ones are bad data
    const net = gross - feesPercent - impactPct - (gasUsd / TRADE_USD) * 100;
    out.push({
      id: `dex_${kind}_${symbol}_${chain}_${buy.name}_${sell.name}`.replace(/[^A-Za-z0-9_]/g, '_'),
      kind,
      symbol,
      chain,
      buy,
      sell,
      grossPercent: Number(gross.toFixed(3)),
      netPercent: Number(net.toFixed(3)),
      estimatedProfitUsd: Number(((net / 100) * TRADE_USD).toFixed(2)),
      liquidityUsd: Math.round(liq),
      gasUsd,
      requiresTransfer: transfer,
      detectedAt: new Date(now).toISOString(),
    });
  };

  const toVenue = (p: DexPair): DexVenue => ({ name: venueName(p), type: 'dex', priceUsd: num(p.priceUsd), liquidityUsd: num(p.liquidity?.usd), url: p.url });
  const sorted = [...pools].sort((a, b) => num(a.priceUsd) - num(b.priceUsd));

  // dex-dex: cheapest pool -> dearest pool (distinct pools, same chain, no bridge)
  const lo = sorted[0];
  const hi = sorted[sorted.length - 1];
  if (sorted.length >= 2 && lo.pairAddress !== hi.pairAddress) {
    const gross = ((num(hi.priceUsd) - num(lo.priceUsd)) / num(lo.priceUsd)) * 100;
    const liq = Math.min(num(lo.liquidity?.usd), num(hi.liquidity?.usd));
    mk('dex-dex', toVenue(lo), toVenue(hi), gross, DEX_FEE_PERCENT * 2, impactPercent(num(lo.liquidity?.usd)) + impactPercent(num(hi.liquidity?.usd)), gas * 2, liq, false);
  }

  // dex-cex: use the deepest pool as the DEX price
  const deepest = [...pools].sort((a, b) => num(b.liquidity?.usd) - num(a.liquidity?.usd))[0];
  const dexP = num(deepest.priceUsd);
  const dexLiq = num(deepest.liquidity?.usd);
  const dexImpact = impactPercent(dexLiq);
  // buy on DEX, sell on CEX
  mk(
    'dex-cex',
    toVenue(deepest),
    { name: cex.bidExchange, type: 'cex', priceUsd: cex.bestBid },
    ((cex.bestBid - dexP) / dexP) * 100,
    DEX_FEE_PERCENT + cex.takerFeePercent,
    dexImpact,
    gas * 2,
    dexLiq,
    true
  );
  // buy on CEX, sell on DEX
  mk(
    'dex-cex',
    { name: cex.askExchange, type: 'cex', priceUsd: cex.bestAsk },
    toVenue(deepest),
    ((dexP - cex.bestAsk) / cex.bestAsk) * 100,
    DEX_FEE_PERCENT + cex.takerFeePercent,
    dexImpact,
    gas * 2,
    dexLiq,
    true
  );
  return out;
}

export async function scanDexOpportunitiesWith(fetchJson: FetchJson, cexRefs: Map<string, CexReference>, now = Date.now()): Promise<DexOpportunity[]> {
  const symbols = Array.from(cexRefs.values())
    .filter(r => !SKIP_SYMBOLS.has(r.symbol) && /^[A-Z0-9]{2,12}$/.test(r.symbol))
    .sort((a, b) => b.volumeUsd - a.volumeUsd)
    .slice(0, MAX_SYMBOLS);

  const perSymbol = await mapLimit(symbols, CONCURRENCY, async ref => {
    try {
      // Stage 1: which token address is the real one on each chain? The dominant (deepest) one whose price matches the CEX.
      const found = asPairs(await fetchJson(`${API}/latest/dex/search?q=${encodeURIComponent(ref.symbol)}`));
      const groups = new Map<string, { chain: string; address: string; liq: number }>();
      for (const p of found) {
        if (p.baseToken?.symbol?.toUpperCase() !== ref.symbol || !p.baseToken.address) continue;
        if (!usablePool(p, ref.symbol, p.baseToken.address.toLowerCase(), ref.mid, now)) continue;
        const key = `${p.chainId}:${p.baseToken.address.toLowerCase()}`;
        const g = groups.get(key) ?? { chain: p.chainId, address: p.baseToken.address, liq: 0 };
        g.liq += num(p.liquidity?.usd);
        groups.set(key, g);
      }
      const chosen = Array.from(groups.values()).sort((a, b) => b.liq - a.liq).slice(0, MAX_CHAINS_PER_SYMBOL);

      // Stage 2: every pool of that exact token on that chain.
      const lists = await Promise.all(
        chosen.map(async g => {
          try {
            const pools = asPairs(await fetchJson(`${API}/token-pairs/v1/${encodeURIComponent(g.chain)}/${encodeURIComponent(g.address)}`));
            const good = pools.filter(p => usablePool(p, ref.symbol, g.address.toLowerCase(), ref.mid, now));
            return opportunitiesForToken(ref.symbol, g.chain, good, ref, now);
          } catch {
            return [] as DexOpportunity[];
          }
        })
      );
      return lists.flat();
    } catch {
      return [] as DexOpportunity[]; // one symbol failing must not hide the others
    }
  });

  return perSymbol.flat().sort((a, b) => b.netPercent - a.netPercent);
}

// ---- cached public entry point ----
let cache: { at: number; opportunities: DexOpportunity[] } | undefined;
let inFlight: Promise<void> | undefined;

export async function scanDexArbitrage(): Promise<{ opportunities: DexOpportunity[]; lastSyncAt: string; error?: string }> {
  if (!cache || Date.now() - cache.at > CACHE_TTL_MS) {
    inFlight ??= (async () => {
      const refs = await getCexReferences();
      const opportunities = await scanDexOpportunitiesWith(defaultFetchJson, refs);
      cache = { at: Date.now(), opportunities };
    })()
      .catch(err => {
        console.error('[dex] scan failed:', err?.message || err);
      })
      .finally(() => {
        inFlight = undefined;
      });
    await inFlight;
  }
  if (!cache) return { opportunities: [], lastSyncAt: new Date().toISOString(), error: 'DEX data source unreachable' };
  return { opportunities: cache.opportunities.slice(0, 100), lastSyncAt: new Date(cache.at).toISOString() };
}
