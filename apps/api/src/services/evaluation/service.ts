/** Fetches live order books, volume, market rules and wallet status, then hands everything to the pure engine. */
import { getClient } from '../crypto-arbitrage-service.js';
import { evaluate, type Evaluation, type EvalConfig, type Mode, type Level } from './engine.js';

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function readSide(exchangeId: string, pair: string) {
  const client = await getClient(exchangeId);
  if (!client) return { connected: false as const };
  const started = Date.now();
  try {
    const book: any = await withTimeout(client.fetchOrderBook(pair, 100), 6000);
    const fetchedAt = Date.now();
    const ts = typeof book?.timestamp === 'number' ? book.timestamp : null;
    // Age of the data: the exchange timestamp when it gives one, otherwise how long our own request took.
    const ageSec = ts ? Math.max(0, (fetchedAt - ts) / 1000) : (fetchedAt - started) / 1000;
    const [ticker, rules, currencies] = await Promise.all([
      withTimeout(client.fetchTicker(pair), 4000).catch(() => null) as Promise<any>,
      (async () => {
        try { if (!client.markets) await withTimeout(client.loadMarkets(), 8000); return client.markets?.[pair] || null; } catch { return null; }
      })(),
      withTimeout(client.fetchCurrencies?.() ?? Promise.resolve(null), 5000).catch(() => null) as Promise<any>,
    ]);
    return { connected: true as const, client, asks: (book.asks || []) as Level[], bids: (book.bids || []) as Level[], ageSec, ticker, market: rules, currencies };
  } catch {
    return { connected: false as const };
  }
}

function volumeUsd(t: any, quoteUsd: number): number | null {
  if (!t) return null;
  const qv = Number(t.quoteVolume) || (Number(t.baseVolume) && Number(t.last) ? Number(t.baseVolume) * Number(t.last) : 0);
  return qv > 0 ? qv * quoteUsd : null;
}
function rangePct(t: any): number | null {
  const hi = Number(t?.high), lo = Number(t?.low), last = Number(t?.last);
  return hi > 0 && lo > 0 && last > 0 && hi >= lo ? ((hi - lo) / last) * 100 : null;
}
/** true = open, false = suspended, null = cannot tell. */
export function walletOpen(side: any, coin: string, dir: 'withdraw' | 'deposit'): boolean | null {
  const c = side?.currencies?.[coin];
  if (!c) return null;
  const flag = dir === 'withdraw' ? c.withdraw : c.deposit;
  const nets = c.networks ? Object.values(c.networks) as any[] : [];
  const netFlags = nets.map((n) => (dir === 'withdraw' ? n.withdraw : n.deposit)).filter((x) => typeof x === 'boolean');
  if (netFlags.length) return netFlags.some(Boolean);
  return typeof flag === 'boolean' ? flag : null;
}

export interface EvaluateRequest {
  pair: string; buyExchangeId: string; sellExchangeId: string; buyExchangeName?: string; sellExchangeName?: string;
  capitalUsd: number; mode?: Mode;
  buyFeePct?: number | null; sellFeePct?: number | null; transferFeeUsd?: number | null; quotedPriceAgeSec?: number | null;
  config?: Partial<EvalConfig>;
}

export async function runEvaluation(r: EvaluateRequest): Promise<Evaluation & { checkedAt: string }> {
  const [buy, sell] = await Promise.all([readSide(r.buyExchangeId, r.pair), readSide(r.sellExchangeId, r.pair)]);
  const [base, quote = 'USDT'] = r.pair.split('/');
  let quoteUsd = 1;
  if (!['USDT', 'USDC'].includes(quote) && buy.connected) {
    try {
      const t: any = await withTimeout(buy.client.fetchTicker(`${quote}/USDT`), 4000);
      quoteUsd = t?.bid > 0 && t?.ask > 0 ? (t.bid + t.ask) / 2 : Number(t?.last) || 0;
    } catch { quoteUsd = 0; }
  }
  const mode: Mode = r.mode === 'transfer' ? 'transfer' : 'prefunded';
  const mk = (s: any) => s.connected ? s.market : null;
  const rule = (m: any, k: 'amount' | 'cost') => (m?.limits?.[k]?.min > 0 ? Number(m.limits[k].min) : m ? 0 : null);
  const tradable = (m: any): boolean | null => (m == null ? null : m.active === false ? false : true);
  const transferAvailable = mode === 'transfer' && buy.connected && sell.connected
    ? (() => { const w = walletOpen(buy, base, 'withdraw'), d = walletOpen(sell, base, 'deposit'); return w == null || d == null ? null : w && d; })()
    : null;
  const ev = evaluate({
    pair: r.pair, buyExchange: r.buyExchangeName || r.buyExchangeId, sellExchange: r.sellExchangeName || r.sellExchangeId,
    asks: buy.connected ? buy.asks : [], bids: sell.connected ? sell.bids : [],
    quoteUsd: quoteUsd > 0 ? quoteUsd : 1, capitalUsd: r.capitalUsd, mode,
    buyFeePct: r.buyFeePct ?? null, sellFeePct: r.sellFeePct ?? null, transferFeeUsd: r.transferFeeUsd ?? null, transferAvailable,
    buyBookAgeSec: buy.connected ? buy.ageSec : null, sellBookAgeSec: sell.connected ? sell.ageSec : null, quotedPriceAgeSec: r.quotedPriceAgeSec ?? null,
    buyConnected: buy.connected, sellConnected: sell.connected, pairValid: quoteUsd > 0 && /^[A-Z0-9]{1,15}\/[A-Z0-9]{2,10}$/.test(r.pair),
    volumeBuyUsd: buy.connected ? volumeUsd(buy.ticker, quoteUsd || 1) : null, volumeSellUsd: sell.connected ? volumeUsd(sell.ticker, quoteUsd || 1) : null,
    minOrderQuoteBuy: rule(mk(buy), 'cost'), minOrderQuoteSell: rule(mk(sell), 'cost'), minOrderBaseBuy: rule(mk(buy), 'amount'), minOrderBaseSell: rule(mk(sell), 'amount'),
    buyTradable: tradable(mk(buy)), sellTradable: tradable(mk(sell)),
    volatilityPct: buy.connected && sell.connected ? (() => { const a = rangePct(buy.ticker), b = rangePct(sell.ticker); return a == null && b == null ? null : Math.max(a ?? 0, b ?? 0); })() : null,
    config: r.config,
  });
  return { ...ev, checkedAt: new Date().toISOString() };
}
