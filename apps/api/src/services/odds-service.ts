/**
 * Cryptocurrency Arbitrage Provider Adapter
 * Seamlessly adapted for cryptocurrency spot arbitrage across 50+ exchanges.
 */

export * from './crypto-arbitrage-service.js';
import {
  scanCryptoArbitrage,
  getCryptoOpportunityById,
  verifyCryptoOpportunity,
  EXCHANGES_REGISTRY,
} from './crypto-arbitrage-service.js';

export const providerConfig = {
  apiKey: '',
  baseUrl: 'https://api.binance.com, https://api.bybit.com, https://www.okx.com',
  providerName: 'CCXT & Multi-Exchange REST API (Binance, Bybit, OKX)',
  rateLimitRemaining: 1200,
  lastSyncTime: new Date().toISOString(),
  status: 'connected' as const,
  errorMessage: undefined,
};

export async function getArbitrageOpportunities(options?: {
  sport?: string;
  pair?: string;
  market?: string;
  minMargin?: number;
  bookmaker?: string;
  userTier?: 'free' | 'normal' | 'pro';
}) {
  const pair = options?.pair || (options?.sport && options.sport !== 'all' ? options.sport : undefined);
  const minSpread = options?.minMargin;

  const result = await scanCryptoArbitrage({
    pair,
    minSpread,
    userTier: options?.userTier,
  });

  return {
    opportunities: result.opportunities,
    providerStatus: {
      ...providerConfig,
      lastSyncTime: result.lastSyncAt,
    },
    exchanges: result.exchanges,
    totalFound: result.totalFound,
    filteredCount: result.opportunities.length,
  };
}

export const getOpportunityById = getCryptoOpportunityById;
export const verifyOpportunityOdds = verifyCryptoOpportunity;
export function setProviderApiKey(_apiKey: string) {
  // Read-only public orderbook tickers used - no sensitive API secrets needed
}
