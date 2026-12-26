/**
 * Real-time Cryptocurrency Arbitrage Service
 * 
 * Supports 50+ Exchanges via CCXT and Official Public REST APIs.
 * Initial testing enabled: Binance, Bybit, OKX.
 * Scans every spot X/USDT market listed on two or more enabled exchanges (auto-discovered, liquidity-filtered).
 * Read-only access: no trades placed, no funds moved.
 */

import {
  ExchangeInfo,
  CryptoArbitrageOpportunity,
  CryptoExchangeQuote,
} from '../../../../packages/shared/src/types.js';
import { calculateCryptoArbitrage } from '../../../../packages/shared/src/arbitrage.js';

export interface ExchangeRuntimeState extends ExchangeInfo {
  enabled: boolean;
  lastPingMs?: number;
  lastSyncAt?: string;
  errorMessage?: string;
}

// 50+ Exchanges Registry
export const EXCHANGES_REGISTRY: Record<string, ExchangeRuntimeState> = {
  // --- INITIAL TESTING EXCHANGES (ACTIVE BY DEFAULT) ---
  binance: {
    id: 'binance',
    name: 'Binance',
    status: 'connected',
    isInitialTesting: true,
    enabled: true,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://www.binance.com',
    supportedPairsCount: 1650,
  },
  bybit: {
    id: 'bybit',
    name: 'Bybit',
    status: 'connected',
    isInitialTesting: true,
    enabled: true,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://www.bybit.com',
    supportedPairsCount: 820,
  },
  okx: {
    id: 'okx',
    name: 'OKX',
    status: 'connected',
    isInitialTesting: true,
    enabled: true,
    makerFeePercent: 0.08,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://www.okx.com',
    supportedPairsCount: 650,
  },

  // --- 50+ ADDITIONAL GLOBAL EXCHANGES (READY TO BE ENABLED) ---
  coinbase: {
    id: 'coinbase',
    name: 'Coinbase Advanced',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.40,
    takerFeePercent: 0.60,
    withdrawalFeeUsd: 2.5,
    websiteUrl: 'https://www.coinbase.com',
    supportedPairsCount: 410,
  },
  kraken: {
    id: 'kraken',
    name: 'Kraken',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.16,
    takerFeePercent: 0.26,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://www.kraken.com',
    supportedPairsCount: 520,
  },
  kucoin: {
    id: 'kucoin',
    name: 'KuCoin',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://www.kucoin.com',
    supportedPairsCount: 950,
  },
  gateio: {
    id: 'gateio',
    name: 'Gate.io',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.15,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://www.gate.io',
    supportedPairsCount: 1800,
  },
  bitfinex: {
    id: 'bitfinex',
    name: 'Bitfinex',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.10,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 3.0,
    websiteUrl: 'https://www.bitfinex.com',
    supportedPairsCount: 420,
  },
  htx: {
    id: 'htx',
    name: 'HTX (Huobi)',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.20,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://www.htx.com',
    supportedPairsCount: 780,
  },
  bitstamp: {
    id: 'bitstamp',
    name: 'Bitstamp',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.30,
    takerFeePercent: 0.40,
    withdrawalFeeUsd: 2.5,
    websiteUrl: 'https://www.bitstamp.net',
    supportedPairsCount: 190,
  },
  mexc: {
    id: 'mexc',
    name: 'MEXC Global',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.00,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://www.mexc.com',
    supportedPairsCount: 1950,
  },
  bitget: {
    id: 'bitget',
    name: 'Bitget',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://www.bitget.com',
    supportedPairsCount: 680,
  },
  cryptocom: {
    id: 'cryptocom',
    name: 'Crypto.com Exchange',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.15,
    takerFeePercent: 0.25,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://crypto.com/exchange',
    supportedPairsCount: 380,
  },
  gemini: {
    id: 'gemini',
    name: 'Gemini',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.20,
    takerFeePercent: 0.40,
    withdrawalFeeUsd: 3.0,
    websiteUrl: 'https://www.gemini.com',
    supportedPairsCount: 140,
  },
  bingx: {
    id: 'bingx',
    name: 'BingX',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://bingx.com',
    supportedPairsCount: 620,
  },
  whitebit: {
    id: 'whitebit',
    name: 'WhiteBIT',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://whitebit.com',
    supportedPairsCount: 310,
  },
  lbank: {
    id: 'lbank',
    name: 'LBank',
    status: 'available',
    isInitialTesting: false,
    enabled: true,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://www.lbank.com',
    supportedPairsCount: 750,
  },
  phemex: {
    id: 'phemex',
    name: 'Phemex',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://phemex.com',
    supportedPairsCount: 340,
  },
  coinex: {
    id: 'coinex',
    name: 'CoinEx',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.16,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://www.coinex.com',
    supportedPairsCount: 720,
  },
  xt: {
    id: 'xt',
    name: 'XT.COM',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.10,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://www.xt.com',
    supportedPairsCount: 610,
  },
  deribit: {
    id: 'deribit',
    name: 'Deribit',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.05,
    takerFeePercent: 0.05,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://www.deribit.com',
    supportedPairsCount: 50,
  },
  poloniex: {
    id: 'poloniex',
    name: 'Poloniex',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.14,
    takerFeePercent: 0.15,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://poloniex.com',
    supportedPairsCount: 390,
  },
  upbit: {
    id: 'upbit',
    name: 'Upbit',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.05,
    takerFeePercent: 0.05,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://upbit.com',
    supportedPairsCount: 220,
  },
  bithumb: {
    id: 'bithumb',
    name: 'Bithumb',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.04,
    takerFeePercent: 0.04,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://www.bithumb.com',
    supportedPairsCount: 180,
  },
  bitvavo: {
    id: 'bitvavo',
    name: 'Bitvavo',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.15,
    takerFeePercent: 0.25,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://bitvavo.com',
    supportedPairsCount: 230,
  },
  bitflyer: {
    id: 'bitflyer',
    name: 'bitFlyer',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.15,
    takerFeePercent: 0.15,
    withdrawalFeeUsd: 3.0,
    websiteUrl: 'https://bitflyer.com',
    supportedPairsCount: 60,
  },
  probit: {
    id: 'probit',
    name: 'ProBit Global',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.20,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://www.probit.com',
    supportedPairsCount: 500,
  },
  indodax: {
    id: 'indodax',
    name: 'Indodax',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.20,
    takerFeePercent: 0.30,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://indodax.com',
    supportedPairsCount: 190,
  },
  paribu: {
    id: 'paribu',
    name: 'Paribu',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.25,
    takerFeePercent: 0.35,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://www.paribu.com',
    supportedPairsCount: 110,
  },
  btcturk: {
    id: 'btcturk',
    name: 'BtcTurk PRO',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.10,
    takerFeePercent: 0.18,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://pro.btcturk.com',
    supportedPairsCount: 90,
  },
  bitso: {
    id: 'bitso',
    name: 'Bitso',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.10,
    takerFeePercent: 0.15,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://bitso.com',
    supportedPairsCount: 80,
  },
  mercadobitcoin: {
    id: 'mercadobitcoin',
    name: 'Mercado Bitcoin',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.30,
    takerFeePercent: 0.70,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://www.mercadobitcoin.com.br',
    supportedPairsCount: 130,
  },
  bitkub: {
    id: 'bitkub',
    name: 'Bitkub',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.25,
    takerFeePercent: 0.25,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://www.bitkub.com',
    supportedPairsCount: 75,
  },
  woo: {
    id: 'woo',
    name: 'WOO X',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.05,
    takerFeePercent: 0.05,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://x.woo.org',
    supportedPairsCount: 220,
  },
  cex: {
    id: 'cex',
    name: 'CEX.IO',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.15,
    takerFeePercent: 0.25,
    withdrawalFeeUsd: 2.5,
    websiteUrl: 'https://cex.io',
    supportedPairsCount: 140,
  },
  digifinex: {
    id: 'digifinex',
    name: 'DigiFinex',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.15,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://www.digifinex.com',
    supportedPairsCount: 480,
  },
  ascendex: {
    id: 'ascendex',
    name: 'AscendEX',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://ascendex.com',
    supportedPairsCount: 300,
  },
  latoken: {
    id: 'latoken',
    name: 'LATOKEN',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.22,
    takerFeePercent: 0.22,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://latoken.com',
    supportedPairsCount: 420,
  },
  exmo: {
    id: 'exmo',
    name: 'EXMO',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.30,
    takerFeePercent: 0.30,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://exmo.me',
    supportedPairsCount: 160,
  },
  coinstore: {
    id: 'coinstore',
    name: 'Coinstore',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.20,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://www.coinstore.com',
    supportedPairsCount: 310,
  },
  coinone: {
    id: 'coinone',
    name: 'Coinone',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.20,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://coinone.co.kr',
    supportedPairsCount: 170,
  },
  bitbank: {
    id: 'bitbank',
    name: 'bitbank',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.02,
    takerFeePercent: 0.12,
    withdrawalFeeUsd: 2.5,
    websiteUrl: 'https://bitbank.cc',
    supportedPairsCount: 35,
  },
  zaif: {
    id: 'zaif',
    name: 'Zaif',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 2.5,
    websiteUrl: 'https://zaif.jp',
    supportedPairsCount: 25,
  },
  tokocrypto: {
    id: 'tokocrypto',
    name: 'Tokocrypto',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.10,
    takerFeePercent: 0.10,
    withdrawalFeeUsd: 1.5,
    websiteUrl: 'https://www.tokocrypto.com',
    supportedPairsCount: 280,
  },
  wazirx: {
    id: 'wazirx',
    name: 'WazirX',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.20,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://wazirx.com',
    supportedPairsCount: 210,
  },
  coindcx: {
    id: 'coindcx',
    name: 'CoinDCX',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.20,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://coindcx.com',
    supportedPairsCount: 320,
  },
  bitpanda: {
    id: 'bitpanda',
    name: 'Bitpanda',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.15,
    takerFeePercent: 0.25,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://www.bitpanda.com',
    supportedPairsCount: 220,
  },
  tradeogre: {
    id: 'tradeogre',
    name: 'TradeOgre',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.20,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 1.0,
    websiteUrl: 'https://tradeogre.com',
    supportedPairsCount: 90,
  },
  bit2me: {
    id: 'bit2me',
    name: 'Bit2Me',
    status: 'available',
    isInitialTesting: false,
    enabled: false,
    makerFeePercent: 0.10,
    takerFeePercent: 0.20,
    withdrawalFeeUsd: 2.0,
    websiteUrl: 'https://bit2me.com',
    supportedPairsCount: 160,
  },
};

// Supported Pairs to Track
export const TRACKED_PAIRS = [
  'BTC/USDT',
  'ETH/USDT',
  'SOL/USDT',
  'XRP/USDT',
  'BNB/USDT',
  'DOGE/USDT',
];

// Market discovery: every spot X/USDT market that is listed on at least two enabled exchanges is scanned.
const QUOTE_ASSET = 'USDT';
const MIN_QUOTE_VOLUME_USD = 10_000; // 24h volume below this is too thin to trade (and often stale quotes)
const MAX_BOOK_SPREAD_PERCENT = 5; // a bid/ask gap wider than this on ONE exchange means a dead book
const MAX_PLAUSIBLE_GROSS_PERCENT = 25; // bigger "spreads" are almost always two different tokens sharing a ticker
const MAX_OPPORTUNITIES = 600;
// Every quote currency we match across exchanges (BTC/ETH on Binance vs BTC/ETH elsewhere, not only X/USDT).
const QUOTE_ASSETS = ['USDT', 'USDC', 'BTC', 'ETH', 'BNB'];
const STABLE_QUOTES = new Set(['USDT', 'USDC']);

// Latest raw spot tickers per exchange (every quote currency, not only USDT). Triangular scanning reads these,
// so it costs no extra exchange requests.
interface RawTicker { bid: number; ask: number; quoteVolume: number; timestamp: number; high?: number; low?: number; last?: number }
const rawTickersByExchange: Map<string, { at: number; tickers: Record<string, RawTicker> }> = new Map();

// In-memory cache for live quotes and detected arbitrage opportunities
let latestQuotes: Map<string, Map<string, CryptoExchangeQuote>> = new Map();
let cachedCryptoOpportunities: CryptoArbitrageOpportunity[] = [];
let lastFetchedAt: number = 0;
const CACHE_TTL_MS = 3000; // 3 seconds refresh
const STALE_OK_MS = 30_000; // serve a scan up to this old instantly while a fresh one loads

// ccxt is large (100+ exchange classes). Load it on first use, never at import time: on serverless hosts a heavy
// top-level import slows every cold start and, if it fails, would take down unrelated routes such as sign-in.
let ccxtModule: any;
async function loadCcxt(): Promise<any> {
  if (!ccxtModule) {
    const mod: any = await import('ccxt');
    ccxtModule = mod.default ?? mod;
  }
  return ccxtModule;
}

const ccxtClients: Record<string, any> = {};
const DEFAULT_CCXT_IDS = ['binance', 'bybit', 'okx'];

export async function getClient(exchangeId: string): Promise<any | undefined> {
  if (ccxtClients[exchangeId]) return ccxtClients[exchangeId];
  const lib = await loadCcxt();
  if (!DEFAULT_CCXT_IDS.includes(exchangeId) && !lib[exchangeId]) return undefined;
  const Ctor = lib[exchangeId];
  if (typeof Ctor !== 'function') return undefined;
  ccxtClients[exchangeId] = new Ctor({ enableRateLimit: true, timeout: 12000, options: { defaultType: 'spot' } });
  return ccxtClients[exchangeId];
}

/**
 * Real connectivity probe: fetches one live ticker and reports latency.
 * Used by the test runner so "connected" means a request actually succeeded.
 */
export async function pingExchange(exchangeId: string, pair = 'BTC/USDT'): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const started = Date.now();
  let client: any;
  try { client = await getClient(exchangeId); } catch { client = undefined; }
  if (!client) return { ok: false, latencyMs: 0, error: 'No client for this exchange' };
  try {
    const t = await client.fetchTicker(pair);
    const ok = Boolean(t && t.bid > 0 && t.ask > 0);
    const latencyMs = Date.now() - started;
    const ex = EXCHANGES_REGISTRY[exchangeId];
    if (ex) {
      ex.status = ok ? 'connected' : 'error';
      ex.lastPingMs = latencyMs;
      ex.errorMessage = ok ? undefined : 'Empty ticker';
    }
    return { ok, latencyMs, error: ok ? undefined : 'Empty ticker' };
  } catch (err: any) {
    const ex = EXCHANGES_REGISTRY[exchangeId];
    if (ex) {
      ex.status = 'error';
      ex.errorMessage = err?.message || 'Unreachable';
    }
    return { ok: false, latencyMs: Date.now() - started, error: err?.message || 'Unreachable' };
  }
}

/**
 * Fetch live tickers from an exchange using CCXT or direct REST API
 */
/** USD price of a quote currency (BTC, ETH, BNB) from this exchange's own X/USDT book. */
function usdtMid(tickers: Record<string, any>, ccy: string): number {
  const t = tickers[ccy + '/USDT'];
  return t && t.bid > 0 && t.ask > 0 ? (t.bid + t.ask) / 2 : 0;
}

async function fetchExchangeQuotes(exchangeId: string): Promise<CryptoExchangeQuote[]> {
  const exConfig = EXCHANGES_REGISTRY[exchangeId];
  if (!exConfig || !exConfig.enabled) return [];

  const startTime = Date.now();
  const quotes: CryptoExchangeQuote[] = [];

  try {
    // If we have an instantiated CCXT client
    const client = await getClient(exchangeId);

    if (client) {
      const toQuote = (pair: string, ticker: any, quoteUsd = 1): (CryptoExchangeQuote & { pair: string }) | null => {
        if (!ticker || !(ticker.bid > 0) || !(ticker.ask > 0) || ticker.ask < ticker.bid) return null;
        return {
          exchangeId,
          exchangeName: exConfig.name,
          pair,
          bidPrice: ticker.bid,
          askPrice: ticker.ask,
          bidVolume: Number(ticker.bidVolume) > 0 ? ticker.bidVolume : 0, // 0 = unknown: never invent liquidity
          askVolume: Number(ticker.askVolume) > 0 ? ticker.askVolume : 0,
          // Rough indication only (5% of 24h volume). Without a volume the liquidity is unknown (0), not a made-up number.
          liquidityUsd: Number(ticker.quoteVolume) > 0 ? Number((ticker.quoteVolume * quoteUsd * 0.05).toFixed(2)) : 0,
          takerFeePercent: exConfig.takerFeePercent,
          makerFeePercent: exConfig.makerFeePercent,
          lastUpdated: new Date(ticker.timestamp || Date.now()).toISOString(),
        } as CryptoExchangeQuote & { pair: string };
      };

      if (client.has?.fetchTickers) {
        // One request returns every market on the exchange: discover all X/USDT spot pairs automatically.
        const tickers: Record<string, any> = await client.fetchTickers();
        const compact: Record<string, RawTicker> = {};
        for (const [symbol, t] of Object.entries(tickers)) {
          if (symbol.includes(':') || !symbol.includes('/')) continue;
          if (!(t?.bid > 0) || !(t?.ask > 0) || t.ask < t.bid) continue;
          compact[symbol] = { bid: t.bid, ask: t.ask, quoteVolume: Number(t.quoteVolume) || 0, timestamp: t.timestamp || Date.now(), high: Number(t.high) || undefined, low: Number(t.low) || undefined, last: Number(t.last) || undefined };
        }
        rawTickersByExchange.set(exchangeId, { at: Date.now(), tickers: compact });
        for (const [symbol, ticker] of Object.entries(tickers)) {
          if (symbol.includes(':') || !symbol.includes('/')) continue; // spot only, no futures/swaps
          const quoteCcy = symbol.split('/')[1];
          if (!QUOTE_ASSETS.includes(quoteCcy)) continue;
          const market = client.markets?.[symbol];
          if (market && (market.spot === false || market.active === false)) continue;
          const quoteUsd = STABLE_QUOTES.has(quoteCcy) ? 1 : usdtMid(tickers, quoteCcy);
          if (!quoteUsd) continue;
          if (!(Number(ticker?.quoteVolume) * quoteUsd >= MIN_QUOTE_VOLUME_USD)) continue;
          if (ticker.bid > 0 && ((ticker.ask - ticker.bid) / ticker.bid) * 100 > MAX_BOOK_SPREAD_PERCENT) continue;
          const q = toQuote(symbol, ticker, quoteUsd);
          if (q) quotes.push(q);
        }
      } else {
        // Exchange cannot list all tickers at once: fall back to the major pairs.
        const results = await Promise.all(
          TRACKED_PAIRS.map(async pair => {
            try {
              return toQuote(pair, await client.fetchTicker(pair));
            } catch {
              return null; // not listed here, or a transient timeout
            }
          })
        );
        for (const res of results) if (res) quotes.push(res);
      }

      exConfig.status = 'connected';
      exConfig.lastPingMs = Date.now() - startTime;
      exConfig.lastSyncAt = new Date().toISOString();
      exConfig.errorMessage = undefined;
    }
  } catch (err: any) {
    exConfig.status = 'error';
    exConfig.errorMessage = err.message || 'Error connecting to exchange API';
  }

  return quotes;
}

async function refreshMarketData(now: number): Promise<void> {
    const activeExchangeIds = Object.keys(EXCHANGES_REGISTRY).filter(
      id => EXCHANGES_REGISTRY[id].enabled
    );

    // Fetch in parallel from all enabled exchanges
    // A slow exchange must not hold everyone else up: each gets 7 s, then it is skipped for this round.
    const fetchPromises = activeExchangeIds.map(id =>
      Promise.race([fetchExchangeQuotes(id), new Promise<never[]>(resolve => setTimeout(() => resolve([]), 7000))])
    );
    const allQuotesResults = await Promise.all(fetchPromises);

    // Group by pair: Map<pair, Map<exchangeId, quote>>
    const newQuotesByPair: Map<string, Map<string, CryptoExchangeQuote>> = new Map();
    for (const exchangeQuotes of allQuotesResults) {
      for (const quote of exchangeQuotes as any[]) {
        if (quote.pair && quote.bidPrice > 0 && quote.askPrice > 0) {
          if (!newQuotesByPair.has(quote.pair)) newQuotesByPair.set(quote.pair, new Map());
          newQuotesByPair.get(quote.pair)!.set(quote.exchangeId, quote);
        }
      }
    }

    latestQuotes = newQuotesByPair;

    // Detect Arbitrage Spreads across all exchange pairs
    const detected: CryptoArbitrageOpportunity[] = [];

    for (const pair of latestQuotes.keys()) {
      const pairQuotes = latestQuotes.get(pair);
      if (!pairQuotes || pairQuotes.size < 2) continue;

      const [baseAsset, quoteAsset] = pair.split('/');
      const quotesList = Array.from(pairQuotes.values());
      // USD value of one unit of the quote currency, so a BTC- or ETH-quoted pair is sized as $1,000 too.
      let quoteUsd = 1;
      if (!STABLE_QUOTES.has(quoteAsset)) {
        const refs = Array.from(latestQuotes.get(quoteAsset + '/USDT')?.values() ?? []);
        if (!refs.length) continue;
        quoteUsd = refs.reduce((sum, r) => sum + (r.bidPrice + r.askPrice) / 2, 0) / refs.length;
        if (!(quoteUsd > 0)) continue;
      }

      // Compare every exchange A (where we could buy) with every exchange B (where we could sell)
      for (let i = 0; i < quotesList.length; i++) {
        for (let j = 0; j < quotesList.length; j++) {
          if (i === j) continue;

          const buyQuote = quotesList[i]; // Buy at buyQuote.askPrice
          const sellQuote = quotesList[j]; // Sell at sellQuote.bidPrice

          const priceDiff = sellQuote.bidPrice - buyQuote.askPrice;
          const grossSpreadPercent = Number(((priceDiff / buyQuote.askPrice) * 100).toFixed(3));
          if (grossSpreadPercent <= 0 || grossSpreadPercent > MAX_PLAUSIBLE_GROSS_PERCENT) continue; // no edge, or same ticker / different token

          // Run detailed crypto arbitrage calculation with real fees
          const standardCapital = 1000; // $1,000 standard position
          const netCalc = calculateCryptoArbitrage({
            pair,
            capitalUsd: standardCapital / quoteUsd,
            buyExchange: buyQuote.exchangeName,
            buyAskPrice: buyQuote.askPrice,
            buyTakerFeePercent: buyQuote.takerFeePercent,
            sellExchange: sellQuote.exchangeName,
            sellBidPrice: sellQuote.bidPrice,
            sellTakerFeePercent: sellQuote.takerFeePercent,
            networkFeeUsd: 1.0 / quoteUsd, // ~$1 withdrawal fee, expressed in the quote currency
            slippagePercent: 0.05,
          });

          const oppId = `arb_${pair.replace('/', '_')}_${buyQuote.exchangeId}_${sellQuote.exchangeId}`;
          const timeSinceBuy = now - new Date(buyQuote.lastUpdated).getTime();
          const timeSinceSell = now - new Date(sellQuote.lastUpdated).getTime();
          const isStale = timeSinceBuy > 15000 || timeSinceSell > 15000;

          const opp: CryptoArbitrageOpportunity = {
            id: oppId,
            pair,
            baseAsset,
            quoteAsset,
            buyExchange: {
              id: buyQuote.exchangeId,
              name: buyQuote.exchangeName,
              askPrice: buyQuote.askPrice,
              liquidityUsd: buyQuote.liquidityUsd,
              takerFeePercent: buyQuote.takerFeePercent,
              lastUpdated: buyQuote.lastUpdated,
            },
            sellExchange: {
              id: sellQuote.exchangeId,
              name: sellQuote.exchangeName,
              bidPrice: sellQuote.bidPrice,
              liquidityUsd: sellQuote.liquidityUsd,
              takerFeePercent: sellQuote.takerFeePercent,
              lastUpdated: sellQuote.lastUpdated,
            },
            priceDifference: Number(priceDiff.toPrecision(6)),
            grossSpreadPercent,
            netSpreadPercent: Number(netCalc.netRoiPercent.toFixed(3)),
            estimatedNetProfitUsd: Number((netCalc.netProfitUsd * quoteUsd).toFixed(4)),
            liquidityAvailableUsd: Math.min(buyQuote.liquidityUsd, sellQuote.liquidityUsd),
            networkFeeUsd: 1.0,
            slippagePercent: 0.05,
            transferRisk: grossSpreadPercent > 2.0 ? 'medium' : 'low',
            isStale,
            staleReason: isStale ? 'Exchange orderbook snapshot is older than 15 seconds' : undefined,
            detectedAt: new Date().toISOString(),
            lastVerifiedAt: new Date().toISOString(),
            tierRequirement: grossSpreadPercent > 0.8 ? 'pro' : 'normal',
          };

          detected.push(opp);
        }
      }
    }

    // Sort by highest net spread
    detected.sort((a, b) => b.grossSpreadPercent - a.grossSpreadPercent);
    // One row per coin: the best route for each pair, and USDT/USDC markets of the same coin collapse to the better one.
    const seen = new Set<string>();
    const unique = detected.filter(o => {
      const key = `${o.baseAsset}/${STABLE_QUOTES.has(o.quoteAsset) ? 'STABLE' : o.quoteAsset}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    cachedCryptoOpportunities = unique.slice(0, MAX_OPPORTUNITIES);
    lastFetchedAt = now;
}

let refreshInFlight: Promise<void> | undefined;

/** Refresh exchange data if the cache expired. Concurrent callers share one refresh instead of each hitting every exchange. */
async function ensureMarketDataFresh(): Promise<void> {
  const now = Date.now();
  if (now - lastFetchedAt > CACHE_TTL_MS) {
    refreshInFlight ??= refreshMarketData(now).finally(() => {
      refreshInFlight = undefined;
    });
    // Stale-while-revalidate: if we already have a recent scan (< 30 s old), answer instantly from it and refresh behind the scenes.
    if (cachedCryptoOpportunities.length > 0 && now - lastFetchedAt < STALE_OK_MS) {
      refreshInFlight.catch(() => undefined);
      return;
    }
    await refreshInFlight;
  }
}

/** Latest spot tickers per enabled exchange (refreshes the shared cache first). Used by the Markets tab. */
export async function getMarketTickers(): Promise<Array<{ id: string; name: string; tickers: Record<string, RawTicker> }>> {
  await ensureMarketDataFresh();
  const out: Array<{ id: string; name: string; tickers: Record<string, RawTicker> }> = [];
  for (const [id, entry] of rawTickersByExchange) {
    const ex = EXCHANGES_REGISTRY[id];
    if (ex?.enabled) out.push({ id, name: ex.name, tickers: entry.tickers });
  }
  return out;
}

/** What the Screener reads: shared ticker cache plus measured exchange health (no extra requests when the cache is fresh). */
export async function getMarketSnapshot() {
  await ensureMarketDataFresh();
  const exchanges = Object.values(EXCHANGES_REGISTRY).map((e) => ({ id: e.id, name: e.name, enabled: e.enabled, status: e.status as string, lastPingMs: e.lastPingMs ?? null, lastSyncAt: e.lastSyncAt ?? null, error: e.errorMessage ?? null, takerFeePercent: e.takerFeePercent, withdrawalFeeUsd: (e as any).withdrawalFeeUsd ?? null }));
  const tickers = [...rawTickersByExchange].map(([id, v]) => ({ id, at: v.at, tickers: v.tickers }));
  return { exchanges, tickers, fetchedAt: lastFetchedAt };
}

/** Order-book depth within +-1% of mid, in USD, for one pair on one exchange. null if the exchange doesn't answer in time. */
export async function fetchDepthUsd(exchangeId: string, pair: string): Promise<{ bidUsd: number; askUsd: number } | null> {
  try {
    const client = await getClient(exchangeId);
    if (!client) return null;
    const book: any = await Promise.race([
      client.fetchOrderBook(pair, 50),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000)),
    ]);
    const bestBid = book.bids?.[0]?.[0];
    const bestAsk = book.asks?.[0]?.[0];
    if (!(bestBid > 0) || !(bestAsk > 0)) return null;
    const mid = (bestBid + bestAsk) / 2;
    let bidUsd = 0;
    let askUsd = 0;
    for (const [price, amount] of book.bids) if (price >= mid * 0.99) bidUsd += price * amount;
    for (const [price, amount] of book.asks) if (price <= mid * 1.01) askUsd += price * amount;
    return { bidUsd: Math.round(bidUsd), askUsd: Math.round(askUsd) };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Triangular arbitrage: USDT -> A -> B -> USDT on a SINGLE exchange (no transfers, so no withdrawal risk)
// ---------------------------------------------------------------------------
export interface TriangularLeg {
  action: 'Buy' | 'Sell';
  symbol: string;
  price: number;
}

export interface TriangularOpportunity {
  id: string;
  exchangeId: string;
  exchangeName: string;
  path: string; // "USDT -> BTC -> ETH -> USDT"
  legs: TriangularLeg[];
  grossPercent: number; // before fees
  netPercent: number; // after three taker fees
  estimatedProfitUsd: number; // on a $1,000 start
  liquidityUsd: number; // thinnest leg, in USD
  detectedAt: string;
}

const TRI_MAX_BOOK_SPREAD_PERCENT = 1.5;
const TRI_MAX_PLAUSIBLE_GROSS_PERCENT = 5;
const TRI_MAX_TICKER_AGE_MS = 60_000;
const TRI_MAX_RESULTS = 100;

/** Pure calculation over one exchange's tickers; exported for testing. */
export function findTriangularOpportunities(
  exchangeId: string,
  exchangeName: string,
  tickers: Record<string, RawTicker>,
  takerFeePercent: number,
  now = Date.now()
): TriangularOpportunity[] {
  const fresh = (t?: RawTicker) => !!t && now - t.timestamp <= TRI_MAX_TICKER_AGE_MS;
  const tight = (t: RawTicker) => ((t.ask - t.bid) / t.bid) * 100 <= TRI_MAX_BOOK_SPREAD_PERCENT;
  const usable = (t?: RawTicker): t is RawTicker => fresh(t) && !!t && tight(t);

  const usdt: Record<string, RawTicker> = {};
  for (const [sym, t] of Object.entries(tickers)) {
    if (sym.endsWith('/USDT') && usable(t) && t.quoteVolume >= MIN_QUOTE_VOLUME_USD) usdt[sym.split('/')[0]] = t;
  }

  const feeFactor = Math.pow(1 - takerFeePercent / 100, 3);
  const out: TriangularOpportunity[] = [];

  for (const [sym, cross] of Object.entries(tickers)) {
    const [x, y] = sym.split('/'); // X/Y: price of one X in Y
    if (!y || y === 'USDT' || x === 'USDT' || !usdt[x] || !usdt[y] || !usable(cross)) continue;
    const xu = usdt[x];
    const yu = usdt[y];
    const crossUsd = cross.quoteVolume * ((yu.bid + yu.ask) / 2);
    if (crossUsd < MIN_QUOTE_VOLUME_USD) continue;
    const liquidityUsd = Math.min(xu.quoteVolume, yu.quoteVolume, crossUsd) * 0.05;

    const candidates: { path: string; mult: number; legs: TriangularLeg[] }[] = [
      {
        // buy Y with USDT, buy X with Y, sell X for USDT
        path: `USDT -> ${y} -> ${x} -> USDT`,
        mult: (1 / yu.ask) * (1 / cross.ask) * xu.bid,
        legs: [
          { action: 'Buy', symbol: `${y}/USDT`, price: yu.ask },
          { action: 'Buy', symbol: sym, price: cross.ask },
          { action: 'Sell', symbol: `${x}/USDT`, price: xu.bid },
        ],
      },
      {
        // buy X with USDT, sell X for Y, sell Y for USDT
        path: `USDT -> ${x} -> ${y} -> USDT`,
        mult: (1 / xu.ask) * cross.bid * yu.bid,
        legs: [
          { action: 'Buy', symbol: `${x}/USDT`, price: xu.ask },
          { action: 'Sell', symbol: sym, price: cross.bid },
          { action: 'Sell', symbol: `${y}/USDT`, price: yu.bid },
        ],
      },
    ];

    for (const c of candidates) {
      const grossPercent = (c.mult - 1) * 100;
      if (!isFinite(grossPercent) || Math.abs(grossPercent) > TRI_MAX_PLAUSIBLE_GROSS_PERCENT) continue;
      const netPercent = (c.mult * feeFactor - 1) * 100;
      out.push({
        id: `tri_${exchangeId}_${c.path.replace(/[ >-]+/g, '_')}`,
        exchangeId,
        exchangeName,
        path: c.path,
        legs: c.legs,
        grossPercent: Number(grossPercent.toFixed(3)),
        netPercent: Number(netPercent.toFixed(3)),
        estimatedProfitUsd: Number((netPercent * 10).toFixed(2)), // % of $1,000
        liquidityUsd: Math.round(liquidityUsd),
        detectedAt: new Date(now).toISOString(),
      });
    }
  }
  return out;
}

export async function scanTriangularArbitrage(options?: { exchangeId?: string }): Promise<{
  opportunities: TriangularOpportunity[];
  exchangeIds: string[];
  lastSyncAt: string;
}> {
  await ensureMarketDataFresh();
  const all: TriangularOpportunity[] = [];
  const exchangeIds: string[] = [];
  for (const [id, entry] of rawTickersByExchange) {
    const ex = EXCHANGES_REGISTRY[id];
    if (!ex || !ex.enabled) continue;
    exchangeIds.push(id);
    if (options?.exchangeId && options.exchangeId !== 'all' && options.exchangeId !== id) continue;
    all.push(...findTriangularOpportunities(id, ex.name, entry.tickers, ex.takerFeePercent));
  }
  all.sort((a, b) => b.netPercent - a.netPercent);
  return { opportunities: all.slice(0, TRI_MAX_RESULTS), exchangeIds, lastSyncAt: new Date(lastFetchedAt || Date.now()).toISOString() };
}

/**
 * Scans real market data across all enabled exchanges and builds arbitrage opportunities
 */
export async function scanCryptoArbitrage(options?: {
  pair?: string;
  minSpread?: number;
  userTier?: 'free' | 'normal' | 'pro';
}): Promise<{
  opportunities: CryptoArbitrageOpportunity[];
  exchanges: ExchangeRuntimeState[];
  activeExchangesCount: number;
  totalFound: number;
  lastSyncAt: string;
}> {
  await ensureMarketDataFresh();

  // Filter by pair or minSpread
  let filtered = [...cachedCryptoOpportunities];

  if (options?.pair && options.pair !== 'all') {
    filtered = filtered.filter(opp => opp.pair === options.pair);
  }

  if (options?.minSpread !== undefined && options.minSpread > 0) {
    filtered = filtered.filter(opp => opp.grossSpreadPercent >= options.minSpread!);
  }

  // Filter by user entitlement tier
  if (options?.userTier === 'free') {
    filtered = filtered.slice(0, 1);
  } else if (options?.userTier === 'normal') {
    filtered = filtered.filter(opp => opp.tierRequirement === 'normal');
  }

  const activeCount = Object.values(EXCHANGES_REGISTRY).filter(e => e.enabled).length;

  return {
    opportunities: filtered,
    exchanges: Object.values(EXCHANGES_REGISTRY),
    activeExchangesCount: activeCount,
    totalFound: cachedCryptoOpportunities.length,
    lastSyncAt: new Date(lastFetchedAt).toISOString(),
  };
}

/**
 * Toggle exchange enabled/disabled state
 */
export function toggleExchangeEnabled(exchangeId: string, enabled: boolean): ExchangeRuntimeState | null {
  const ex = EXCHANGES_REGISTRY[exchangeId];
  if (!ex) return null;
  ex.enabled = enabled;
  ex.status = enabled ? (ex.isInitialTesting ? 'connected' : 'enabled') : 'available';
  // Trigger cache refresh
  lastFetchedAt = 0;
  return ex;
}

/**
 * Best CEX prices per base asset (from the latest USDT-pair scan). DEX scanning uses these to confirm a token is the
 * real asset (not a same-ticker clone) and to find DEX<->CEX gaps.
 */
export interface CexReference {
  symbol: string;
  mid: number;
  bestBid: number;
  bestAsk: number;
  bidExchange: string;
  askExchange: string;
  takerFeePercent: number;
  volumeUsd: number;
}

export async function getCexReferences(): Promise<Map<string, CexReference>> {
  await ensureMarketDataFresh();
  const out = new Map<string, CexReference>();
  for (const [pair, byExchange] of latestQuotes) {
    const quotes = Array.from(byExchange.values());
    if (quotes.length === 0) continue;
    const bid = quotes.reduce((a, b) => (b.bidPrice > a.bidPrice ? b : a));
    const ask = quotes.reduce((a, b) => (b.askPrice < a.askPrice ? b : a));
    const symbol = pair.split('/')[0];
    out.set(symbol, {
      symbol,
      mid: (bid.bidPrice + ask.askPrice) / 2,
      bestBid: bid.bidPrice,
      bestAsk: ask.askPrice,
      bidExchange: bid.exchangeName,
      askExchange: ask.exchangeName,
      takerFeePercent: Math.max(bid.takerFeePercent, ask.takerFeePercent),
      volumeUsd: quotes.reduce((n, q) => n + q.liquidityUsd, 0),
    });
  }
  return out;
}

/**
 * Get single opportunity by ID
 */
export function getCryptoOpportunityById(id: string): CryptoArbitrageOpportunity | undefined {
  return cachedCryptoOpportunities.find(o => o.id === id);
}

/**
 * Re-verifies a specific crypto opportunity by refetching fresh orderbook prices
 */
export async function verifyCryptoOpportunity(id: string): Promise<CryptoArbitrageOpportunity | null> {
  const opp = cachedCryptoOpportunities.find(o => o.id === id);
  if (!opp) return null;

  try {
    const buyClient = await getClient(opp.buyExchange.id);
    const sellClient = await getClient(opp.sellExchange.id);

    if (buyClient && sellClient) {
      const [buyTicker, sellTicker] = await Promise.all([
        buyClient.fetchTicker(opp.pair),
        sellClient.fetchTicker(opp.pair),
      ]);

      if (buyTicker?.ask && sellTicker?.bid) {
        opp.buyExchange.askPrice = buyTicker.ask;
        opp.buyExchange.lastUpdated = new Date().toISOString();
        opp.sellExchange.bidPrice = sellTicker.bid;
        opp.sellExchange.lastUpdated = new Date().toISOString();
        opp.priceDifference = Number((sellTicker.bid - buyTicker.ask).toFixed(2));
        opp.grossSpreadPercent = Number((((sellTicker.bid - buyTicker.ask) / buyTicker.ask) * 100).toFixed(3));
        opp.lastVerifiedAt = new Date().toISOString();
        opp.isStale = false;
        opp.staleReason = undefined;

        const calc = calculateCryptoArbitrage({
          pair: opp.pair,
          capitalUsd: 1000,
          buyExchange: opp.buyExchange.name,
          buyAskPrice: buyTicker.ask,
          buyTakerFeePercent: opp.buyExchange.takerFeePercent,
          sellExchange: opp.sellExchange.name,
          sellBidPrice: sellTicker.bid,
          sellTakerFeePercent: opp.sellExchange.takerFeePercent,
          networkFeeUsd: 1.0,
          slippagePercent: 0.05,
        });

        opp.netSpreadPercent = Number(calc.netRoiPercent.toFixed(3));
        opp.estimatedNetProfitUsd = calc.netProfitUsd;
      }
    }
  } catch (err) {
    console.error('Error verifying opportunity:', err);
  }

  return opp;
}
