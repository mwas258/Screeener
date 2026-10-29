/**
 * Pure Cryptocurrency Arbitrage Calculation Engine
 * 
 * Computes exact cross-exchange buy-low / sell-high margins:
 * 1. Gross Spread: ((SellBid - BuyAsk) / BuyAsk) * 100%
 * 2. Deducts:
 *    - Exchange A (Buy) Taker Fee
 *    - Blockchain Network / Withdrawal Fee
 *    - Exchange B (Sell) Taker Fee
 *    - Market Impact / Slippage
 * 3. Net Profit ($) and Net ROI (%)
 * 4. Required Breakeven Spread (%)
 */

import { CryptoCalculationInput, CryptoCalculationResult } from './types.js';

export function calculateCryptoArbitrage(input: CryptoCalculationInput): CryptoCalculationResult {
  const {
    capitalUsd,
    buyAskPrice,
    buyTakerFeePercent = 0.10, // standard 0.1% spot fee
    sellBidPrice,
    sellTakerFeePercent = 0.10,
    networkFeeUsd = 1.0, // standard USDT TRON/BSC withdrawal
    slippagePercent = 0.05, // default 0.05% orderbook slippage
  } = input;

  const warnings: string[] = [];

  // Validation
  if (capitalUsd <= 0 || !Number.isFinite(capitalUsd)) {
    return {
      isArbitrage: false,
      capitalUsd: Math.max(0, capitalUsd || 0),
      coinAmountBought: 0,
      buyCostUsd: 0,
      buyFeeUsd: 0,
      networkFeeUsd: 0,
      coinAmountAfterTransfer: 0,
      grossRevenueUsd: 0,
      sellFeeUsd: 0,
      netRevenueUsd: 0,
      netProfitUsd: 0,
      netRoiPercent: 0,
      grossSpreadPercent: 0,
      breakevenSpreadPercent: 0,
      warnings: ['Capital must be a positive number.'],
    };
  }

  if (buyAskPrice <= 0 || sellBidPrice <= 0 || !Number.isFinite(buyAskPrice) || !Number.isFinite(sellBidPrice)) {
    return {
      isArbitrage: false,
      capitalUsd,
      coinAmountBought: 0,
      buyCostUsd: 0,
      buyFeeUsd: 0,
      networkFeeUsd: 0,
      coinAmountAfterTransfer: 0,
      grossRevenueUsd: 0,
      sellFeeUsd: 0,
      netRevenueUsd: 0,
      netProfitUsd: 0,
      netRoiPercent: 0,
      grossSpreadPercent: 0,
      breakevenSpreadPercent: 0,
      warnings: ['Buy and sell prices must be strictly positive.'],
    };
  }

  // 1. Gross Spread
  const priceDiff = sellBidPrice - buyAskPrice;
  const grossSpreadPercent = Number(((priceDiff / buyAskPrice) * 100).toFixed(4));

  // 2. Buy Execution on Exchange A
  const buyFeeUsd = Number((capitalUsd * (buyTakerFeePercent / 100)).toFixed(4));
  const capitalForAsset = capitalUsd - buyFeeUsd;
  const coinAmountBought = Number((capitalForAsset / buyAskPrice).toFixed(8));

  // 3. Network Transfer & Withdrawal
  const coinNetworkFee = Number((networkFeeUsd / buyAskPrice).toFixed(8));
  const coinAmountAfterTransfer = Math.max(0, Number((coinAmountBought - coinNetworkFee).toFixed(8)));

  // 4. Sell Execution on Exchange B
  const grossRevenueUsd = Number((coinAmountAfterTransfer * sellBidPrice).toFixed(4));
  const sellFeeUsd = Number((grossRevenueUsd * (sellTakerFeePercent / 100)).toFixed(4));
  const slippageUsd = Number((grossRevenueUsd * (slippagePercent / 100)).toFixed(4));

  // 5. Net Return & Net Profit
  const netRevenueUsd = Number((grossRevenueUsd - sellFeeUsd - slippageUsd).toFixed(2));
  const netProfitUsd = Number((netRevenueUsd - capitalUsd).toFixed(2));
  const netRoiPercent = Number(((netProfitUsd / capitalUsd) * 100).toFixed(3));

  // 6. Breakeven Spread Calculation
  const totalFeePercent = buyTakerFeePercent + sellTakerFeePercent + slippagePercent;
  const networkFeePercent = (networkFeeUsd / capitalUsd) * 100;
  const breakevenSpreadPercent = Number((totalFeePercent + networkFeePercent).toFixed(3));

  const isArbitrage = netProfitUsd > 0 && grossSpreadPercent > breakevenSpreadPercent;

  if (!isArbitrage) {
    if (grossSpreadPercent > 0) {
      warnings.push(`Gross spread (+${grossSpreadPercent}%) is insufficient to cover fees and network transfer (Breakeven requires +${breakevenSpreadPercent}%).`);
    } else {
      warnings.push(`Negative spread (${grossSpreadPercent}%). Selling price is lower than buying price.`);
    }
  }

  if (networkFeeUsd > capitalUsd * 0.05) {
    warnings.push(`Network withdrawal fee ($${networkFeeUsd}) represents >5% of your trade size. Consider a larger capital base to amortize network costs.`);
  }

  return {
    isArbitrage,
    capitalUsd,
    coinAmountBought,
    buyCostUsd: capitalUsd,
    buyFeeUsd,
    networkFeeUsd,
    coinAmountAfterTransfer,
    grossRevenueUsd,
    sellFeeUsd,
    netRevenueUsd,
    netProfitUsd,
    netRoiPercent,
    grossSpreadPercent,
    breakevenSpreadPercent,
    warnings,
  };
}

/**
 * Universal calculation adapter supporting both crypto inputs and legacy multi-outcome format
 */
export function calculateArbitrage(params: any): any {
  if (params && 'buyAskPrice' in params && 'sellBidPrice' in params) {
    return calculateCryptoArbitrage(params);
  }

  // Handle standard 2-exchange crypto spread input format
  if (params && params.totalStake && params.outcomes && params.outcomes.length >= 2) {
    const buy = params.outcomes[0];
    const sell = params.outcomes[1];
    return calculateCryptoArbitrage({
      pair: params.pair || 'BTC/USDT',
      capitalUsd: params.totalStake,
      buyExchange: buy.bookmaker || buy.name,
      buyAskPrice: buy.odds || 80000,
      buyTakerFeePercent: buy.commissionPercent || 0.1,
      sellExchange: sell.bookmaker || sell.name,
      sellBidPrice: sell.odds || 80250,
      sellTakerFeePercent: sell.commissionPercent || 0.1,
      networkFeeUsd: 1.0,
      slippagePercent: 0.05,
    });
  }

  return calculateCryptoArbitrage({
    pair: 'BTC/USDT',
    capitalUsd: 1000,
    buyExchange: 'Binance',
    buyAskPrice: 80000,
    buyTakerFeePercent: 0.1,
    sellExchange: 'Bybit',
    sellBidPrice: 80250,
    sellTakerFeePercent: 0.1,
    networkFeeUsd: 1.0,
    slippagePercent: 0.05,
  });
}
