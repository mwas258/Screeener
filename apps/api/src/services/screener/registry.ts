/** One engine per distinct settings set (bounded), all sharing one market source and its caches. */
import { ScreenerEngine, cleanSettings } from './engine.js';
import { CcxtSource, WsBackedSource } from './source.js';
import { createBinanceFeed } from './ws-binance.js';
import type { SortKey } from './ranking.js';

// Native feed is strictly opt-in and never on Vercel (serverless cannot hold a socket).
function makeSource() {
  if (process.env.SCREENER_WS === 'true' && !process.env.VERCEL) {
    const feed = createBinanceFeed();
    if (feed) { feed.start(); return new WsBackedSource(feed); }
    console.warn('[screener] SCREENER_WS=true but this Node has no global WebSocket (needs Node 22+); using REST polling.');
  }
  return new CcxtSource();
}
const source = makeSource();
const engines = new Map<string, { engine: ScreenerEngine; used: number }>();
const SORTS: SortKey[] = ['netProfit', 'netRoi', 'quality', 'liquidity', 'slippage', 'newest'];

export async function getScreener(rawSettings: unknown, sort?: unknown, state?: string) {
  const settings = cleanSettings(rawSettings);
  const k = JSON.stringify(settings);
  let e = engines.get(k);
  if (!e) {
    if (engines.size >= 20) { let oldest: string | null = null, t = Infinity; for (const [key, v] of engines) if (v.used < t) { t = v.used; oldest = key; } if (oldest) engines.delete(oldest); }
    e = { engine: new ScreenerEngine(source), used: 0 }; engines.set(k, e);
  }
  e.used = Date.now();
  await e.engine.refresh(settings);
  const key = SORTS.includes(sort as SortKey) ? (sort as SortKey) : 'quality';
  return { ...e.engine.view(key, { state }), settings, sort: key };
}
