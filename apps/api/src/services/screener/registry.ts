/** One engine per distinct settings set (bounded), all sharing one market source and its caches. */
import { ScreenerEngine, cleanSettings } from './engine.js';
import { CcxtSource } from './source.js';
import type { SortKey } from './ranking.js';

const source = new CcxtSource();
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
