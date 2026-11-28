/**
 * Liquidity / fill check: walks the real order books to see whether a trade of a given size can actually be filled,
 * at what average price, and the largest size that still makes money after fees.
 */
import { getClient } from './crypto-arbitrage-service.js';

export type Level = [number, number]; // [price, amount in base coin]

export interface FillSim {
  buyFillPct: number; // % of the money that could be spent on asks
  sellFillPct: number; // % of the bought coins that could be sold into bids
  avgBuy: number;
  avgSell: number;
  coinsBought: number;
  coinsSold: number;
  spentQuote: number;
  receivedQuote: number;
}

/** Buy with `capitalQuote` against asks, then sell what was bought into bids. */
export function simulateFill(asks: Level[], bids: Level[], capitalQuote: number): FillSim {
  let left = capitalQuote;
  let coins = 0;
  let spent = 0;
  for (const [price, amount] of asks) {
    if (left <= 0) break;
    const cost = price * amount;
    if (cost <= left) { coins += amount; spent += cost; left -= cost; }
    else { const part = left / price; coins += part; spent += left; left = 0; }
  }
  let toSell = coins;
  let sold = 0;
  let received = 0;
  for (const [price, amount] of bids) {
    if (toSell <= 0) break;
    const take = Math.min(amount, toSell);
    sold += take; received += take * price; toSell -= take;
  }
  return {
    buyFillPct: capitalQuote > 0 ? (spent / capitalQuote) * 100 : 0,
    sellFillPct: coins > 0 ? (sold / coins) * 100 : 0,
    avgBuy: coins > 0 ? spent / coins : 0,
    avgSell: sold > 0 ? received / sold : 0,
    coinsBought: coins, coinsSold: sold, spentQuote: spent, receivedQuote: received,
  };
}

export interface FillCheckResult {
  verdict: 'enough' | 'partial' | 'insufficient';
  message: string;
  capitalUsd: number;
  fillablePercent: number; // the smaller of buy and sell fill
  fillableUsd: number;
  buyFillPercent: number;
  sellFillPercent: number;
  bestAsk: number; bestBid: number; avgBuyPrice: number; avgSellPrice: number;
  buySlippagePercent: number; sellSlippagePercent: number;
  netProfitUsd: number; // on the part that fills, after fees (network fee not included)
  maxProfitableUsd: number; // largest size that is fully filled AND still profitable after fees
  quoteAsset: string;
  volumeBuyUsd: number | null; // 24h traded value on the buy exchange
  volumeSellUsd: number | null;
  checks: {
    liquidity: { ok: boolean; detail: string };
    volume: { ok: boolean; detail: string };
    trade: { ok: boolean; detail: string };
  };
  allGood: boolean;
}

export function analyseFill(
  asks: Level[], bids: Level[], capitalUsd: number, quoteUsd: number,
  buyFeePct: number, sellFeePct: number, quoteAsset = 'USDT',
  volumeBuyUsd: number | null = null, volumeSellUsd: number | null = null
): FillCheckResult {
  const bestAsk = asks[0]?.[0] || 0;
  const bestBid = bids[0]?.[0] || 0;
  const capQuote = capitalUsd / quoteUsd;
  const sim = simulateFill(asks, bids, capQuote);
  const fillable = Math.min(sim.buyFillPct, sim.sellFillPct);
  const profitAt = (s: FillSim) =>
    (s.receivedQuote * (1 - sellFeePct / 100) - s.spentQuote * (1 + buyFeePct / 100)) * quoteUsd;

  // Largest fully-filled size that still profits: bisection over capital (profit per $ falls as size grows).
  const totalAskQuote = asks.reduce((a, [p, q]) => a + p * q, 0);
  let lo = 0, hi = totalAskQuote;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const s = simulateFill(asks, bids, mid);
    const ok = s.sellFillPct >= 99.99 && s.buyFillPct >= 99.99 && profitAt(s) > 0;
    if (ok) lo = mid; else hi = mid;
  }
  const maxProfitableUsd = Math.floor(lo * quoteUsd);

  const verdict: FillCheckResult['verdict'] = fillable >= 99.5 ? 'enough' : fillable >= 40 ? 'partial' : 'insufficient';
  const fillableUsd = Math.round((capitalUsd * fillable) / 100);
  const message =
    verdict === 'enough'
      ? `Enough liquidity: the full $${capitalUsd.toLocaleString()} fills on both exchanges.`
      : verdict === 'partial'
        ? `Not enough liquidity for the full size: only about $${fillableUsd.toLocaleString()} (${fillable.toFixed(0)}%) can be filled.`
        : `Too thin: only about ${fillable.toFixed(0)}% of this size can be filled. Reduce your trade size.`;

  const note = verdict !== 'insufficient' && maxProfitableUsd < capitalUsd
    ? ` After fees and price impact this size ${profitAt(sim) > 0 ? 'earns less per dollar' : 'loses money'}; it stays profitable only up to about $${maxProfitableUsd.toLocaleString()}.`
    : '';
  // The three checks shown as ticks: enough order-book depth, enough daily volume, and worth trading after costs.
  const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
  const minVol = volumeBuyUsd != null && volumeSellUsd != null ? Math.min(volumeBuyUsd, volumeSellUsd) : null;
  const needVol = Math.max(100_000, capitalUsd * 50);
  const volOk = minVol != null && minVol >= needVol;
  const liqOk = verdict === 'enough';
  const profitable = profitAt(sim) > 0 && maxProfitableUsd >= capitalUsd;
  const checks = {
    liquidity: { ok: liqOk, detail: liqOk ? `Order books fill the full ${money(capitalUsd)}` : `Only ${fillable.toFixed(0)}% fills (about ${money(fillableUsd)})` },
    volume: {
      ok: volOk,
      detail: minVol == null ? 'Daily volume unavailable right now' : volOk ? `${money(minVol)} traded in 24h on the thinner side` : `Only ${money(minVol)} traded in 24h (want ${money(needVol)}+)`,
    },
    trade: {
      ok: liqOk && volOk && profitable,
      detail: !profitable
        ? `Not profitable at this size after fees and price impact (max ${money(maxProfitableUsd)})`
        : liqOk && volOk ? `Profit ${profitAt(sim) > 0 ? '+' : '-'}${money(Math.abs(profitAt(sim)))} after fees and slippage` : 'Profitable on paper, but liquidity or volume is too low',
    },
  };
  return {
    verdict, message: message + note, capitalUsd, fillablePercent: Number(fillable.toFixed(1)), fillableUsd,
    buyFillPercent: Number(sim.buyFillPct.toFixed(1)), sellFillPercent: Number(sim.sellFillPct.toFixed(1)),
    bestAsk, bestBid, avgBuyPrice: sim.avgBuy, avgSellPrice: sim.avgSell,
    buySlippagePercent: bestAsk > 0 && sim.avgBuy > 0 ? Number((((sim.avgBuy - bestAsk) / bestAsk) * 100).toFixed(3)) : 0,
    sellSlippagePercent: bestBid > 0 && sim.avgSell > 0 ? Number((((bestBid - sim.avgSell) / bestBid) * 100).toFixed(3)) : 0,
    netProfitUsd: Number(profitAt(sim).toFixed(2)),
    maxProfitableUsd, quoteAsset,
    volumeBuyUsd, volumeSellUsd, checks, allGood: checks.liquidity.ok && checks.volume.ok && checks.trade.ok,
  };
}

async function book(exchangeId: string, pair: string): Promise<{ asks: Level[]; bids: Level[]; client: any }> {
  const client = await getClient(exchangeId);
  if (!client) throw new Error(`Exchange "${exchangeId}" is not available.`);
  const b: any = await Promise.race([
    client.fetchOrderBook(pair, 100),
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000)),
  ]).catch(() => { throw new Error(`Could not read the ${pair} order book on ${exchangeId} right now.`); });
  return { asks: (b.asks || []) as Level[], bids: (b.bids || []) as Level[], client };
}

export async function runFillCheck(p: {
  pair: string; buyExchangeId: string; sellExchangeId: string; capitalUsd: number; buyFeePercent: number; sellFeePercent: number;
}): Promise<FillCheckResult> {
  const [buy, sell] = await Promise.all([book(p.buyExchangeId, p.pair), book(p.sellExchangeId, p.pair)]);
  const tick = (c: any) =>
    Promise.race([c.fetchTicker(p.pair), new Promise<null>(r => setTimeout(() => r(null), 4000))]).catch(() => null) as Promise<any>;
  const [tb, ts] = await Promise.all([tick(buy.client), tick(sell.client)]);
  const quote = p.pair.split('/')[1] || 'USDT';
  let quoteUsd = 1;
  if (!['USDT', 'USDC'].includes(quote)) {
    try {
      const t: any = await buy.client.fetchTicker(`${quote}/USDT`);
      quoteUsd = t?.bid > 0 && t?.ask > 0 ? (t.bid + t.ask) / 2 : t?.last || 0;
    } catch { quoteUsd = 0; }
    if (!(quoteUsd > 0)) throw new Error(`Could not price ${quote} in USD right now.`);
  }
  const volUsd = (t: any) => {
    if (!t) return null;
    const qv = Number(t.quoteVolume) || (Number(t.baseVolume) && Number(t.last) ? Number(t.baseVolume) * Number(t.last) : 0);
    return qv > 0 ? qv * quoteUsd : null;
  };
  return analyseFill(buy.asks, sell.bids, p.capitalUsd, quoteUsd, p.buyFeePercent, p.sellFeePercent, quote, volUsd(tb), volUsd(ts));
}
