/** Symbol normalisation and asset-identity checks. Similar tickers are NOT assumed to be the same asset. */
const ALIASES: Record<string, string> = { XBT: 'BTC', XDG: 'DOGE', BCHABC: 'BCH', BCC: 'BCH' };
const LEVERAGE_ROOTS = /^(BTC|ETH|BNB|XRP|LINK|ADA|DOT|SOL|LTC|EOS|TRX|XLM|DOGE|BCH|UNI|AAVE|SUSHI|1INCH|FIL|XTZ|MATIC|AVAX|FTT)(UP|DOWN|BULL|BEAR|[2-9]L|[2-9]S)$/;
export const STABLE_QUOTES = new Set(['USDT', 'USDC']);
export const SUPPORTED_QUOTES = new Set(['USDT', 'USDC', 'BTC', 'ETH', 'BNB']);

export interface NormalSymbol { base: string; quote: string; key: string; spot: boolean }

export function normalizeSymbol(raw: string): NormalSymbol | null {
  if (typeof raw !== 'string' || raw.includes(':') || raw.includes('-') && !raw.includes('/')) return null; // swaps/futures/options
  const m = /^([A-Za-z0-9]{1,20})\/([A-Za-z0-9]{2,10})$/.exec(raw.trim());
  if (!m) return null;
  const base = (ALIASES[m[1].toUpperCase()] || m[1].toUpperCase());
  const quote = m[2].toUpperCase();
  if (/^[A-Z0-9]{2,6}(UP|DOWN|BULL|BEAR|[2-9]L|[2-9]S)$/.test(base) && LEVERAGE_ROOTS.test(base)) return null; // leveraged tokens are different instruments
  return { base, quote, key: `${base}/${quote}`, spot: true };
}

/**
 * A price ratio this large between exchanges for the "same" ticker means two different assets share a symbol
 * (or one book is dead). Real arbitrage never looks like this, so it is refused instead of reported.
 */
export const MAX_PLAUSIBLE_RATIO = 1.25;
export function identitySuspect(buyAsk: number, sellBid: number): boolean {
  return buyAsk > 0 && sellBid > 0 && (sellBid / buyAsk > MAX_PLAUSIBLE_RATIO || buyAsk / sellBid > MAX_PLAUSIBLE_RATIO);
}

/** Two exchanges share a transferable network only if both publish one in common. Unknown stays unknown. */
export function commonNetwork(a: string[] | null, b: string[] | null): boolean | null {
  if (!a || !b || !a.length || !b.length) return null;
  const set = new Set(a.map((x) => x.toUpperCase()));
  return b.some((x) => set.has(x.toUpperCase()));
}
