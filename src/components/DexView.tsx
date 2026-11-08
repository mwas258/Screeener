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
      <div className="bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-xl p-2 text-[11px] min-w-0">
        <div className={`text-[9px] font-bold tracking-wider ${tone}`}>
          {label} · {v.type.toUpperCase()}
        </div>
        <div className="font-bold text-[color:var(--color-primary-text)] truncate capitalize">{v.name}</div>
        <div className="font-mono text-[color:var(--color-secondary-text)] tabular-nums">${fmtPrice(v.priceUsd)}</div>
        {v.liquidityUsd ? <div className="text-[10px] text-[color:var(--color-disabled-text)]">Pool ${Math.round(v.liquidityUsd).toLocaleString()}</div> : null}
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[color:var(--color-gold-text)] font-semibold">
            Chart <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl p-3 text-[11px] text-[color:var(--color-secondary-text)] leading-relaxed">
        Compares the same token across DEX pools and against centralised exchanges. Pools must be 3+ days old, hold $50k+ liquidity and trade at
        a price close to the exchange price, which filters out most fake clones. Costs include swap fees, price impact and network gas.
      </div>

      <div className="flex items-center justify-between text-[11px] text-[color:var(--color-secondary-text)] px-1">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={onlyProfitable} onChange={e => setOnlyProfitable(e.target.checked)} className="accent-[color:var(--color-gold)]" />
          Profitable only
        </label>
        <button onClick={load} disabled={loading} className="flex items-center gap-1 text-[color:var(--color-gold-text)] font-bold disabled:opacity-60">
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          {secs === null ? 'Loading…' : `Updated ${secs}s ago`}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs text-[color:var(--color-warning-text)] bg-[color:var(--color-warning)]/10 border border-[color:var(--color-warning)]/30 rounded-xl px-3 py-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      <div className="space-y-3">
        {shown.map(o => (
          <div key={o.id} className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[color:var(--color-primary-text)] flex items-center gap-2 flex-wrap">
                  {o.symbol}/USDT
                  <span className="text-[10px] bg-[color:var(--color-secondary-bg)] text-[color:var(--color-secondary-text)] border border-[color:var(--color-border)] px-1.5 py-0.5 rounded-lg font-mono">
                    {o.kind === 'dex-dex' ? 'DEX → DEX' : 'DEX ↔ CEX'}
                  </span>
                  <span className="text-[10px] text-[color:var(--color-secondary-text)] capitalize">{o.chain}</span>
                </div>
                <div className="text-[11px] text-[color:var(--color-secondary-text)] mt-0.5">
                  {o.requiresTransfer ? 'Needs a deposit or withdrawal between DEX wallet and exchange' : 'Same chain, no transfer needed'}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className={`text-lg font-extrabold font-mono tabular-nums ${o.netPercent >= 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}`}>
                  {o.netPercent >= 0 ? '+' : ''}
                  {o.netPercent}%
                </div>
                <div className="text-[10px] text-[color:var(--color-disabled-text)]">net of costs</div>
              </div>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <VenueBox label="BUY" v={o.buy} tone="text-[color:var(--color-positive-text)]" />
              <ArrowRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
              <VenueBox label="SELL" v={o.sell} tone="text-[color:var(--color-negative-text)]" />
            </div>

            <div className="text-[11px] text-[color:var(--color-secondary-text)]">
              Liquidity: <span className="font-mono font-semibold text-[color:var(--color-primary-text)]">${o.liquidityUsd.toLocaleString()}</span>
              {' | '}Profit (per $1,000):{' '}
              <span className={`font-mono font-bold ${o.estimatedProfitUsd >= 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}`}>
                {o.estimatedProfitUsd >= 0 ? '+' : '-'}${Math.abs(o.estimatedProfitUsd).toFixed(2)}
              </span>
              {' | '}Gas ~${o.gasUsd.toFixed(2)}
            </div>
            <div className="text-[10px] text-[color:var(--color-disabled-text)]">Gross before costs: {o.grossPercent}%</div>
          </div>
        ))}

        {!isPaid &&
          hidden > 0 &&
          Array.from({ length: Math.min(3, hidden) }).map((_, i) => (
            <button
              key={`locked-${i}`}
              type="button"
              onClick={onUpgrade}
              className="w-full flex items-center gap-3 bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] hover:border-[color:var(--color-gold)]/40 rounded-3xl p-4 text-left transition-all"
            >
              <span className="w-11 h-11 rounded-2xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/30 flex items-center justify-center text-[color:var(--color-gold-text)] shrink-0">
                <Lock className="w-5 h-5" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-[color:var(--color-primary-text)]">Token hidden</span>
                <span className="block text-[11px] text-[color:var(--color-secondary-text)]">Upgrade to see {hidden} more DEX gap{hidden === 1 ? '' : 's'}</span>
              </span>
              <span className="text-xs font-bold text-[color:var(--color-gold-text)] shrink-0">Upgrade →</span>
            </button>
          ))}

        {shown.length === 0 && !loading && !error && (
          <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-8 text-center space-y-2">
            <AlertCircle className="w-8 h-8 text-[color:var(--color-disabled-text)] mx-auto" />
            <div className="text-xs font-bold text-[color:var(--color-primary-text)]">No profitable DEX gaps right now</div>
            <div className="text-[11px] text-[color:var(--color-secondary-text)] max-w-xs mx-auto">
              Gas and pool fees consume most small gaps. Untick &quot;Profitable only&quot; to see the nearest misses.
            </div>
          </div>
        )}
      </div>

      <div className="flex items-start gap-2 text-[11px] text-[color:var(--color-secondary-text)] bg-[color:var(--color-warning)]/5 border border-[color:var(--color-warning)]/25 rounded-2xl p-3">
        <AlertCircle className="w-4 h-4 text-[color:var(--color-warning-text)] shrink-0 mt-0.5" />
        <span>
          Always check the token contract yourself before trading. Some tokens block selling (honeypots) in ways price data cannot show, and
          pool liquidity can be withdrawn at any time.
        </span>
      </div>
    </div>
  );
}
