/**
 * Markets tab data: one coin -> every exchange that lists it (price, volume, depth) + DEX pools + market-cap stats.
 * Exchange data comes from the shared ccxt cache; DEX pools from DexScreener; rank / market cap / supply from CoinGecko's
 * public API (no key). Everything is cached briefly so a busy page doesn't hammer the free APIs.
 */
import { getMarketTickers, fetchDepthUsd } from './crypto-arbitrage-service.js';

type FetchJson = (url: string) => Promise<any>;
const fetchJson: FetchJson = async url => {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

const MEMES = new Set([
  'DOGE', 'SHIB', 'PEPE', 'BONK', 'WIF', 'FLOKI', 'MEME', 'TURBO', 'BOME', 'POPCAT', 'MEW', 'BRETT', 'PNUT', 'NEIRO', 'GOAT',
  'FARTCOIN', 'TRUMP', 'MOODENG', 'ACT', 'DOGS', 'CATI', 'HMSTR', 'PEOPLE', 'BABYDOGE', 'MOG', 'SPX', 'GIGA', 'PENGU',
  'WOJAK', 'LADYS', 'BOOP', 'MOTHER', 'MYRO', 'SLERF', 'ELON', 'KISHU', 'AKITA', 'SATS', '1000SATS', '1000PEPE', '1000BONK', '1000SHIB', 'CHEEMS', 'TOSHI', 'DEGEN', 'PONKE', 'BOB', 'MUBARAK', 'BANANA', 'TST', 'SIREN',
]);
const LEVERAGED = /(\d[LS]$|BULL$|BEAR$)/;

export interface CoinSummary {
  symbol: string;
  priceUsd: number;
  volumeUsd: number;
  exchangeCount: number;
  isMeme: boolean;
  name?: string;
  rank?: number;
  marketCapUsd?: number;
  change24hPercent?: number;
}

interface CgCoin {
  id: string;
  symbol: string;
  name: string;
  market_cap_rank?: number;
  market_cap?: number;
  price_change_percentage_24h?: number;
  circulating_supply?: number;
  total_supply?: number;
  max_supply?: number | null;
  ath?: number;
  ath_change_percentage?: number;
  fully_diluted_valuation?: number | null;
  total_volume?: number;
  image?: string;
}

let cgTop: { at: number; bySymbol: Map<string, CgCoin> } | undefined;
async function coingeckoTop(): Promise<Map<string, CgCoin>> {
  if (cgTop && Date.now() - cgTop.at < 5 * 60_000) return cgTop.bySymbol;
  try {
    const rows: CgCoin[] = await fetchJson(
      'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&price_change_percentage=24h'
    );
    const bySymbol = new Map<string, CgCoin>();
    for (const r of rows) {
      const key = r.symbol.toUpperCase();
      if (!bySymbol.has(key)) bySymbol.set(key, r); // highest market cap wins a ticker clash
    }
    cgTop = { at: Date.now(), bySymbol };
  } catch {
    cgTop = { at: Date.now() - 4 * 60_000, bySymbol: cgTop?.bySymbol ?? new Map() }; // retry in a minute, keep stale data
  }
  return cgTop.bySymbol;
}

const cgSymbolCache = new Map<string, { at: number; coin: CgCoin | null }>();
async function coingeckoCoin(symbol: string): Promise<CgCoin | null> {
  const top = await coingeckoTop();
  const hit = top.get(symbol);
  if (hit) return hit;
  const cached = cgSymbolCache.get(symbol);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.coin;
  let coin: CgCoin | null = null;
  try {
    const search = await fetchJson(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(symbol)}`);
    const match = (search?.coins ?? []).find((c: any) => String(c.symbol).toUpperCase() === symbol);
    if (match) {
      const rows: CgCoin[] = await fetchJson(
        `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(match.id)}&price_change_percentage=24h`
      );
      coin = rows[0] ?? null;
    }
  } catch {
    coin = null;
  }
  cgSymbolCache.set(symbol, { at: Date.now(), coin });
  return coin;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};

export async function listCoins(): Promise<{ coins: CoinSummary[]; lastSyncAt: string }> {
  const exchanges = await getMarketTickers();
  const byBase = new Map<string, { prices: number[]; volume: number; ex: Set<string> }>();
  for (const ex of exchanges) {
    const bestPerBase = new Map<string, { mid: number; vol: number }>();
    for (const [sym, t] of Object.entries(ex.tickers)) {
      const [base, quote] = sym.split('/');
      if (quote !== 'USDT' && quote !== 'USDC') continue;
      if (LEVERAGED.test(base)) continue;
      const vol = t.quoteVolume || 0;
      const cur = bestPerBase.get(base);
      if (!cur || vol > cur.vol) bestPerBase.set(base, { mid: (t.bid + t.ask) / 2, vol });
    }
    for (const [base, v] of bestPerBase) {
      if (v.vol < 1000) continue;
      const e = byBase.get(base) ?? { prices: [], volume: 0, ex: new Set<string>() };
      e.prices.push(v.mid);
      e.volume += v.vol;
      e.ex.add(ex.id);
      byBase.set(base, e);
    }
  }
  const top = await coingeckoTop();
  const coins: CoinSummary[] = [...byBase.entries()].map(([symbol, e]) => {
    const cg = top.get(symbol);
    return {
      symbol,
      priceUsd: median(e.prices),
      volumeUsd: Math.round(e.volume),
      exchangeCount: e.ex.size,
      isMeme: MEMES.has(symbol),
      name: cg?.name,
      rank: cg?.market_cap_rank,
      marketCapUsd: cg?.market_cap,
      change24hPercent: cg?.price_change_percentage_24h,
    };
  });
  // Highest market cap first; coins without a known market cap (new or DEX-only listings) follow, by trading volume.
  coins.sort((a, b) => {
    const ca = a.marketCapUsd ?? -1;
    const cb = b.marketCapUsd ?? -1;
    if (ca !== cb) return cb - ca;
    return b.volumeUsd - a.volumeUsd;
  });
  return { coins: coins.slice(0, 400), lastSyncAt: new Date().toISOString() };
}

export interface CexRow {
  exchange: string;
  pair: string;
  bid: number;
  ask: number;
  priceUsd: number;
  spreadPercent: number;
  volumeUsd: number;
  bidDepthUsd: number | null;
  askDepthUsd: number | null;
}
export interface DexRow {
  dex: string;
  chain: string;
  pair: string;
  priceUsd: number;
  liquidityUsd: number;
  volumeUsd24h: number;
  change24hPercent: number | null;
  fdvUsd: number | null;
  url?: string;
}

const detailCache = new Map<string, { at: number; body: any }>();

export async function coinDetail(rawSymbol: string, fetcher: FetchJson = fetchJson) {
  const symbol = rawSymbol.toUpperCase();
  const cached = detailCache.get(symbol);
  if (cached && Date.now() - cached.at < 20_000) return cached.body;

  const exchanges = await getMarketTickers();
  const cexBase: Array<Omit<CexRow, 'bidDepthUsd' | 'askDepthUsd'>> = [];
  for (const ex of exchanges) {
    let best: { pair: string; t: any } | undefined;
    for (const quote of ['USDT', 'USDC']) {
      const t = ex.tickers[`${symbol}/${quote}`];
      if (t && (!best || t.quoteVolume > best.t.quoteVolume)) best = { pair: `${symbol}/${quote}`, t };
    }
    if (!best) continue;
    const mid = (best.t.bid + best.t.ask) / 2;
    cexBase.push({
      exchange: ex.name,
      pair: best.pair,
      bid: best.t.bid,
      ask: best.t.ask,
      priceUsd: mid,
      spreadPercent: Number((((best.t.ask - best.t.bid) / best.t.bid) * 100).toFixed(3)),
      volumeUsd: Math.round(best.t.quoteVolume || 0),
    });
  }
  const exIdByName = new Map(exchanges.map(e => [e.name, e.id]));
  const [depths, dex, cg] = await Promise.all([
    Promise.all(cexBase.map(r => fetchDepthUsd(exIdByName.get(r.exchange)!, r.pair))),
    (async (): Promise<DexRow[]> => {
      try {
        const body = await fetcher(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(symbol)}`);
        const pairs: any[] = Array.isArray(body?.pairs) ? body.pairs : [];
        return pairs
          .filter(p => String(p.baseToken?.symbol).toUpperCase() === symbol && Number(p.priceUsd) > 0 && Number(p.liquidity?.usd) >= 1000)
          .sort((a, b) => Number(b.liquidity?.usd) - Number(a.liquidity?.usd))
          .slice(0, 15)
          .map(p => ({
            dex: String(p.dexId),
            chain: String(p.chainId),
            pair: `${p.baseToken.symbol}/${p.quoteToken?.symbol ?? '?'}`,
            priceUsd: Number(p.priceUsd),
            liquidityUsd: Math.round(Number(p.liquidity?.usd) || 0),
            volumeUsd24h: Math.round(Number(p.volume?.h24) || 0),
            change24hPercent: Number.isFinite(Number(p.priceChange?.h24)) ? Number(p.priceChange.h24) : null,
            fdvUsd: Number(p.fdv) > 0 ? Number(p.fdv) : null,
            url: typeof p.url === 'string' ? p.url : undefined,
          }));
      } catch {
        return [];
      }
    })(),
    coingeckoCoin(symbol),
  ]);

  const cex: CexRow[] = cexBase
    .map((r, i) => ({ ...r, bidDepthUsd: depths[i]?.bidUsd ?? null, askDepthUsd: depths[i]?.askUsd ?? null }))
    .sort((a, b) => a.priceUsd - b.priceUsd);

  const allPrices = [...cex.map(r => r.priceUsd), ...dex.map(r => r.priceUsd)];
  const body = {
    symbol,
    isMeme: MEMES.has(symbol),
    stats: cg
      ? {
          name: cg.name,
          image: cg.image,
          rank: cg.market_cap_rank ?? null,
          marketCapUsd: cg.market_cap ?? null,
          fdvUsd: cg.fully_diluted_valuation ?? null,
          change24hPercent: cg.price_change_percentage_24h ?? null,
          circulatingSupply: cg.circulating_supply ?? null,
          totalSupply: cg.total_supply ?? null,
          maxSupply: cg.max_supply ?? null,
          athUsd: cg.ath ?? null,
          athChangePercent: cg.ath_change_percentage ?? null,
          volume24hUsd: cg.total_volume ?? null,
        }
      : null,
    cex,
    dex,
    lowestPriceUsd: allPrices.length ? Math.min(...allPrices) : null,
    highestPriceUsd: allPrices.length ? Math.max(...allPrices) : null,
    priceGapPercent: allPrices.length > 1 ? Number((((Math.max(...allPrices) - Math.min(...allPrices)) / Math.min(...allPrices)) * 100).toFixed(2)) : 0,
    lastSyncAt: new Date().toISOString(),
  };
  detailCache.set(symbol, { at: Date.now(), body });
  return body;
}
