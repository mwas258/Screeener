import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ExternalLink, RefreshCw, Search } from 'lucide-react';

interface Coin {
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
interface CexRow {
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
interface DexRow {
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
interface Detail {
  symbol: string;
  isMeme: boolean;
  stats: {
    name: string;
    rank: number | null;
    marketCapUsd: number | null;
    fdvUsd: number | null;
    change24hPercent: number | null;
    circulatingSupply: number | null;
    totalSupply: number | null;
    maxSupply: number | null;
    athUsd: number | null;
    athChangePercent: number | null;
    volume24hUsd: number | null;
  } | null;
  cex: CexRow[];
  dex: DexRow[];
  lowestPriceUsd: number | null;
  highestPriceUsd: number | null;
  priceGapPercent: number;
}

export function fmtPrice(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '-';
  if (v >= 1) return '$' + v.toLocaleString(undefined, { maximumFractionDigits: 4 });
  return '$' + v.toLocaleString(undefined, { maximumSignificantDigits: 4, maximumFractionDigits: 10 });
}
function fmtBig(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '-';
  if (v >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T';
  if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (v >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  if (v >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
  return '$' + v.toFixed(0);
}
function fmtNum(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '-';
  return v.toLocaleString(undefined, { maximumFractionDigits: 0 });
}
function Change({ v }: { v: number | null | undefined }) {
  if (v == null || !Number.isFinite(v)) return <span className="text-[#707B8D]">-</span>;
  return <span className={v >= 0 ? 'text-[#31C48D]' : 'text-[#F16C75]'}>{v >= 0 ? '+' : ''}{v.toFixed(2)}%</span>;
}

const FILTERS = [
  ['all', 'All'],
  ['memes', 'Memes'],
  ['top', 'Top cap'],
] as const;

export default function MarketsView() {
  const [coins, setCoins] = useState<Coin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [visible, setVisible] = useState(60);

  const loadCoins = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/markets');
      if (!res.ok) throw new Error(`Markets returned ${res.status}`);
      const data = await res.json();
      setCoins(data.coins || []);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Could not load markets');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (symbol: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await fetch(`/api/markets/${encodeURIComponent(symbol)}`);
      if (!res.ok) throw new Error(`Coin lookup returned ${res.status}`);
      setDetail(await res.json());
    } catch (e: any) {
      setDetailError(e?.message || 'Could not load this coin');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoins();
  }, [loadCoins]);

  useEffect(() => {
    if (selected) {
      setDetail(null);
      loadDetail(selected);
    }
  }, [selected, loadDetail]);

  const q = query.trim().toUpperCase();
  const shown = useMemo(() => {
    let list = coins;
    if (filter === 'memes') list = list.filter(c => c.isMeme);
    if (filter === 'top') list = list.filter(c => c.rank).sort((a, b) => (a.rank || 0) - (b.rank || 0));
    if (q) list = list.filter(c => c.symbol.includes(q) || (c.name || '').toUpperCase().includes(q));
    return list;
  }, [coins, filter, q]);

  // ---------------- Detail screen ----------------
  if (selected) {
    const lowest = detail?.lowestPriceUsd;
    const highest = detail?.highestPriceUsd;
    const st = detail?.stats;
    return (
      <div className="space-y-3">
        <button onClick={() => { setSelected(null); setDetail(null); }} className="flex items-center gap-1.5 text-xs font-bold text-[#FFC107]">
          <ArrowLeft className="w-4 h-4" /> All coins
        </button>

        <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xl font-extrabold text-[#F5F7FA]">{selected}</div>
              <div className="text-xs text-[#A4ADBC] truncate">{st?.name || (detail?.isMeme ? 'Meme coin' : 'Crypto asset')}</div>
            </div>
            <button onClick={() => loadDetail(selected)} aria-label="Refresh" className="p-2 rounded-xl bg-[#232325] border border-[#3F3F42] text-[#FFC107]">
              <RefreshCw className={`w-4 h-4 ${detailLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          {detail && (
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <Stat label="Lowest price" value={fmtPrice(lowest)} />
              <Stat label="Highest price" value={fmtPrice(highest)} />
              <Stat label="Gap across venues" value={`${detail.priceGapPercent}%`} accent />
              <Stat label="Listed on" value={`${detail.cex.length} CEX · ${detail.dex.length} DEX`} />
            </div>
          )}
        </div>

        {st && (
          <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-4 grid grid-cols-2 gap-2 text-xs">
            <Stat label="Rank" value={st.rank ? `#${st.rank}` : '-'} />
            <Stat label="Market cap" value={fmtBig(st.marketCapUsd)} />
            <Stat label="24h change" value={<Change v={st.change24hPercent} />} />
            <Stat label="24h volume (global)" value={fmtBig(st.volume24hUsd)} />
            <Stat label="Circulating supply" value={fmtNum(st.circulatingSupply)} />
            <Stat label="Max supply" value={st.maxSupply ? fmtNum(st.maxSupply) : '∞ / n.a.'} />
            <Stat label="All-time high" value={fmtPrice(st.athUsd)} />
            <Stat label="From ATH" value={<Change v={st.athChangePercent} />} />
          </div>
        )}

        {detailLoading && !detail && <div className="py-10 text-center text-xs text-[#707B8D]">Loading every exchange and pool…</div>}
        {detailError && <div role="alert" className="text-xs text-[#F0A83E] bg-[#F0A83E]/10 border border-[#F0A83E]/30 rounded-xl px-3 py-2">{detailError}</div>}

        {detail && detail.cex.length > 0 && (
          <Section title={`Centralised exchanges (${detail.cex.length})`}>
            {detail.cex.map(r => (
              <div key={r.exchange} className="bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#F5F7FA]">{r.exchange} <span className="text-[11px] font-normal text-[#A4ADBC]">{r.pair}</span></span>
                  <span className={`font-mono text-sm font-bold tabular-nums ${r.priceUsd === lowest ? 'text-[#31C48D]' : r.priceUsd === highest ? 'text-[#FFC107]' : 'text-[#F5F7FA]'}`}>
                    {fmtPrice(r.priceUsd)}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1 text-[11px] text-[#A4ADBC]">
                  <Cell k="Bid" v={fmtPrice(r.bid)} />
                  <Cell k="Ask" v={fmtPrice(r.ask)} />
                  <Cell k="24h vol" v={fmtBig(r.volumeUsd)} />
                  <Cell k="Depth ±1%" v={r.bidDepthUsd == null ? 'n/a' : fmtBig(r.bidDepthUsd + (r.askDepthUsd || 0))} />
                </div>
              </div>
            ))}
            <p className="text-[10px] text-[#707B8D] px-1">Green = cheapest, yellow = most expensive. Depth is the USD resting in the order book within 1% of the price.</p>
          </Section>
        )}

        {detail && detail.dex.length > 0 && (
          <Section title={`DEX pools (${detail.dex.length})`}>
            {detail.dex.map((r, i) => (
              <div key={r.dex + r.chain + i} className="bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#F5F7FA] capitalize truncate">{r.dex} <span className="text-[11px] font-normal text-[#A4ADBC]">on {r.chain} · {r.pair}</span></span>
                  <span className="font-mono text-sm font-bold tabular-nums text-[#F5F7FA] shrink-0">{fmtPrice(r.priceUsd)}</span>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1 text-[11px] text-[#A4ADBC]">
                  <Cell k="Liquidity" v={fmtBig(r.liquidityUsd)} />
                  <Cell k="24h vol" v={fmtBig(r.volumeUsd24h)} />
                  <Cell k="24h" v={<Change v={r.change24hPercent} />} />
                  <Cell k="FDV" v={fmtBig(r.fdvUsd)} />
                </div>
                {r.url && (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#FFC107]">
                    Open pool <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
            <p className="text-[10px] text-[#707B8D] px-1">Small pools can be fake or unsellable (honeypots). Check liquidity and the contract before buying.</p>
          </Section>
        )}

        {detail && detail.cex.length === 0 && detail.dex.length === 0 && (
          <div className="py-8 text-center text-xs text-[#707B8D]">No exchange or pool with real liquidity lists {selected} right now.</div>
        )}
      </div>
    );
  }

  // ---------------- List screen ----------------
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl px-3 h-11">
        <Search className="w-4 h-4 text-[#A4ADBC]" />
        <input
          value={query}
          onChange={e => { setQuery(e.target.value); setVisible(60); }}
          placeholder="Search any coin (BTC, PEPE, BOOP…)"
          className="flex-1 bg-transparent outline-none text-sm text-[#F5F7FA] placeholder:text-[#707B8D]"
          aria-label="Search coins"
        />
      </div>

      <div role="tablist" aria-label="Coin filter" className="grid grid-cols-3 gap-1 bg-[#232325] border border-[#3F3F42] rounded-2xl p-1 text-xs">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={filter === key}
            onClick={() => { setFilter(key); setVisible(60); }}
            className={`py-2 rounded-xl font-bold transition-all ${filter === key ? 'bg-[#FFC107] text-[#1A1A1A]' : 'text-[#A4ADBC]'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-2 text-xs text-[#F0A83E] bg-[#F0A83E]/10 border border-[#F0A83E]/30 rounded-xl px-3 py-2">
          <span>{error}</span>
          <button onClick={loadCoins} className="font-bold underline shrink-0">Retry</button>
        </div>
      )}
      {loading && coins.length === 0 && <div className="py-10 text-center text-xs text-[#707B8D]">Loading coins from every exchange…</div>}

      {shown.slice(0, visible).map(c => (
        <button
          key={c.symbol}
          type="button"
          onClick={() => setSelected(c.symbol)}
          className="w-full flex items-center gap-3 bg-[#2C2C2E] hover:bg-[#363639] border border-[#3F3F42] rounded-2xl px-3 py-2.5 text-left"
        >
          <span className="w-9 h-9 rounded-full bg-[#232325] border border-[#3F3F42] flex items-center justify-center text-[10px] font-bold text-[#FFC107] shrink-0">
            {c.symbol.slice(0, 4)}
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-bold text-[#F5F7FA] truncate">
              {c.symbol} {c.rank ? <span className="text-[10px] font-normal text-[#A4ADBC]">#{c.rank}</span> : null}
            </span>
            <span className="block text-[11px] text-[#A4ADBC] truncate">
              {c.name ? c.name + ' · ' : ''}{c.exchangeCount} exchanges · vol {fmtBig(c.volumeUsd)}
            </span>
          </span>
          <span className="text-right shrink-0">
            <span className="block text-sm font-bold text-[#F5F7FA] font-mono tabular-nums">{fmtPrice(c.priceUsd)}</span>
            <span className="block text-[11px] font-mono tabular-nums"><Change v={c.change24hPercent} /></span>
          </span>
        </button>
      ))}

      {shown.length > visible && (
        <button onClick={() => setVisible(v => v + 60)} className="w-full py-2.5 rounded-2xl bg-[#2C2C2E] border border-[#3F3F42] text-xs font-semibold text-[#FFC107]">
          Show more
        </button>
      )}

      {/* Tokens that only exist on DEXes (new memes) are not in any exchange list: look them up directly. */}
      {q && /^[A-Z0-9]{1,15}$/.test(q) && (
        <button onClick={() => setSelected(q)} className="w-full py-3 rounded-2xl bg-[#FFC107] text-[#1A1A1A] text-sm font-bold">
          Look up “{q}” on exchanges &amp; DEXes
        </button>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-bold text-[#F5F7FA] uppercase tracking-wider px-1">{title}</div>
      {children}
    </div>
  );
}
function Stat({ label, value, accent }: { label: string; value: ReactNode; accent?: boolean }) {
  return (
    <div className="bg-[#232325] border border-[#3F3F42] rounded-xl p-2.5">
      <div className="text-[10px] text-[#A4ADBC]">{label}</div>
      <div className={`font-mono font-bold tabular-nums text-sm ${accent ? 'text-[#FFC107]' : 'text-[#F5F7FA]'}`}>{value}</div>
    </div>
  );
}
function Cell({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div>
      <div className="text-[10px] text-[#707B8D]">{k}</div>
      <div className="font-mono tabular-nums text-[#F5F7FA] truncate">{v}</div>
    </div>
  );
}
