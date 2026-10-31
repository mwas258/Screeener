import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, ExternalLink, Lock, RefreshCw } from 'lucide-react';

interface Venue {
  name: string;
  type: 'dex' | 'cex';
  priceUsd: number;
  liquidityUsd?: number;
  url?: string;
}
interface DexOpp {
  id: string;
  kind: 'dex-dex' | 'dex-cex';
  symbol: string;
  chain: string;
  buy: Venue;
  sell: Venue;
  grossPercent: number;
  netPercent: number;
  estimatedProfitUsd: number;
  liquidityUsd: number;
  gasUsd: number;
  requiresTransfer: boolean;
  detectedAt: string;
}

interface Props {
  token: string;
  isPaid: boolean;
  onUpgrade: () => void;
  onUnauthorized: () => void;
  onCount?: (n: number) => void;
}

const REFRESH_MS = 30_000;

function fmtPrice(n: number) {
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(4);
  return n.toPrecision(4);
}

// Only open links that really point at DexScreener (the server data is third-party).
function safeDexUrl(u?: string) {
  try {
    if (!u) return undefined;
    const url = new URL(u);
    return url.protocol === 'https:' && /(^|\.)dexscreener\.com$/.test(url.hostname) ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export default function DexView({ token, isPaid, onUpgrade, onUnauthorized, onCount }: Props) {
  const [opps, setOpps] = useState<DexOpp[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  const [onlyProfitable, setOnlyProfitable] = useState(true);
  const seq = useRef(0);
  const unauthorizedRef = useRef(onUnauthorized);
  unauthorizedRef.current = onUnauthorized;
  const countRef = useRef(onCount);
  countRef.current = onCount;

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = await fetch('/api/dex', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (res.status === 401) return unauthorizedRef.current();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (mine !== seq.current) return;
      setOpps(data.opportunities || []);
      setTotal(data.totalFound ?? 0);
      countRef.current?.(data.totalFound ?? 0);
      setFetchedAt(Date.now());
      setError(data.error ? 'The DEX data source is not responding right now. Showing the last data we received.' : null);
    } catch {
      if (mine === seq.current) setError('Could not refresh DEX data. Showing the last data we received.');
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const shown = onlyProfitable ? opps.filter(o => o.netPercent > 0) : opps;
  const hidden = Math.max(0, total - opps.length);
  const secs = fetchedAt ? Math.max(0, Math.round((Date.now() - fetchedAt) / 1000)) : null;

  const VenueBox = ({ label, v, tone }: { label: string; v: Venue; tone: string }) => {
    const link = v.type === 'dex' ? safeDexUrl(v.url) : undefined;
    return (
      <div className="bg-[#232325] border border-[#3F3F42] rounded-xl p-2 text-[11px] min-w-0">
        <div className={`text-[9px] font-bold tracking-wider ${tone}`}>
          {label} · {v.type.toUpperCase()}
        </div>
        <div className="font-bold text-[#F5F7FA] truncate capitalize">{v.name}</div>
        <div className="font-mono text-[#A4ADBC] tabular-nums">${fmtPrice(v.priceUsd)}</div>
        {v.liquidityUsd ? <div className="text-[10px] text-[#707B8D]">Pool ${Math.round(v.liquidityUsd).toLocaleString()}</div> : null}
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[#FFC107] font-semibold">
            Chart <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl p-3 text-[11px] text-[#A4ADBC] leading-relaxed">
        Compares the same token across DEX pools and against centralised exchanges. Pools must be 3+ days old, hold $50k+ liquidity and trade at
        a price close to the exchange price, which filters out most fake clones. Costs include swap fees, price impact and network gas.
      </div>

      <div className="flex items-center justify-between text-[11px] text-[#A4ADBC] px-1">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={onlyProfitable} onChange={e => setOnlyProfitable(e.target.checked)} className="accent-[#FFC107]" />
          Profitable only
        </label>
        <button onClick={load} disabled={loading} className="flex items-center gap-1 text-[#FFC107] font-bold disabled:opacity-60">
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          {secs === null ? 'Loading…' : `Updated ${secs}s ago`}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs text-[#F0A83E] bg-[#F0A83E]/10 border border-[#F0A83E]/30 rounded-xl px-3 py-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      <div className="space-y-3">
        {shown.map(o => (
          <div key={o.id} className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#F5F7FA] flex items-center gap-2 flex-wrap">
                  {o.symbol}/USDT
                  <span className="text-[10px] bg-[#232325] text-[#A4ADBC] border border-[#3F3F42] px-1.5 py-0.5 rounded-lg font-mono">
                    {o.kind === 'dex-dex' ? 'DEX → DEX' : 'DEX ↔ CEX'}
                  </span>
                  <span className="text-[10px] text-[#A4ADBC] capitalize">{o.chain}</span>
                </div>
                <div className="text-[11px] text-[#A4ADBC] mt-0.5">
                  {o.requiresTransfer ? 'Needs a deposit or withdrawal between DEX wallet and exchange' : 'Same chain, no transfer needed'}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className={`text-lg font-extrabold font-mono tabular-nums ${o.netPercent >= 0 ? 'text-[#31C48D]' : 'text-[#F87171]'}`}>
                  {o.netPercent >= 0 ? '+' : ''}
                  {o.netPercent}%
                </div>
                <div className="text-[10px] text-[#707B8D]">net of costs</div>
              </div>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <VenueBox label="BUY" v={o.buy} tone="text-[#31C48D]" />
              <ArrowRight className="w-4 h-4 text-[#707B8D]" />
              <VenueBox label="SELL" v={o.sell} tone="text-[#F87171]" />
            </div>

            <div className="text-[11px] text-[#A4ADBC]">
              Liquidity: <span className="font-mono font-semibold text-[#F5F7FA]">${o.liquidityUsd.toLocaleString()}</span>
              {' | '}Profit (per $1,000):{' '}
              <span className={`font-mono font-bold ${o.estimatedProfitUsd >= 0 ? 'text-[#31C48D]' : 'text-[#F87171]'}`}>
                {o.estimatedProfitUsd >= 0 ? '+' : '-'}${Math.abs(o.estimatedProfitUsd).toFixed(2)}
              </span>
              {' | '}Gas ~${o.gasUsd.toFixed(2)}
            </div>
            <div className="text-[10px] text-[#707B8D]">Gross before costs: {o.grossPercent}%</div>
          </div>
        ))}

        {!isPaid &&
          hidden > 0 &&
          Array.from({ length: Math.min(3, hidden) }).map((_, i) => (
            <button
              key={`locked-${i}`}
              type="button"
              onClick={onUpgrade}
              className="w-full flex items-center gap-3 bg-[#2C2C2E] border border-[#3F3F42] hover:border-[#FFC107]/40 rounded-3xl p-4 text-left transition-all"
            >
              <span className="w-11 h-11 rounded-2xl bg-[#FFC107]/10 border border-[#FFC107]/30 flex items-center justify-center text-[#FFC107] shrink-0">
                <Lock className="w-5 h-5" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-[#F5F7FA]">Token hidden</span>
                <span className="block text-[11px] text-[#A4ADBC]">Upgrade to see {hidden} more DEX gap{hidden === 1 ? '' : 's'}</span>
              </span>
              <span className="text-xs font-bold text-[#FFC107] shrink-0">Upgrade →</span>
            </button>
          ))}

        {shown.length === 0 && !loading && !error && (
          <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-8 text-center space-y-2">
            <AlertCircle className="w-8 h-8 text-[#707B8D] mx-auto" />
            <div className="text-xs font-bold text-[#F5F7FA]">No profitable DEX gaps right now</div>
            <div className="text-[11px] text-[#A4ADBC] max-w-xs mx-auto">
              Gas and pool fees consume most small gaps. Untick &quot;Profitable only&quot; to see the nearest misses.
            </div>
          </div>
        )}
      </div>

      <div className="flex items-start gap-2 text-[11px] text-[#A4ADBC] bg-[#F0A83E]/5 border border-[#F0A83E]/25 rounded-2xl p-3">
        <AlertCircle className="w-4 h-4 text-[#F0A83E] shrink-0 mt-0.5" />
        <span>
          Always check the token contract yourself before trading. Some tokens block selling (honeypots) in ways price data cannot show, and
          pool liquidity can be withdrawn at any time.
        </span>
      </div>
    </div>
  );
}
