import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, ArrowRight, Link2, Lock, RefreshCw } from 'lucide-react';

interface TriLeg { action: 'Buy' | 'Sell'; symbol: string; price: number }
interface TriOpp {
  id: string;
  exchangeId: string;
  exchangeName: string;
  path: string;
  legs: TriLeg[];
  grossPercent: number;
  netPercent: number;
  estimatedProfitUsd: number;
  liquidityUsd: number;
  detectedAt: string;
}

interface Props {
  token: string;
  isPaid: boolean;
  /** Segmented control that switches between cross-exchange and triangular scanning. */
  modeSwitch: ReactNode;
  onUpgrade: () => void;
  onUnauthorized: () => void;
  onOpenExchangeLinks: () => void;
}

const REFRESH_MS = 10_000;

function fmtPrice(n: number) {
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(4);
  return n.toPrecision(4);
}

export default function TriangularView({ token, isPaid, modeSwitch, onUpgrade, onUnauthorized, onOpenExchangeLinks }: Props) {
  const [opps, setOpps] = useState<TriOpp[]>([]);
  const [total, setTotal] = useState(0);
  const [exchangeIds, setExchangeIds] = useState<string[]>([]);
  const [exchange, setExchange] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  const [onlyProfitable, setOnlyProfitable] = useState(true);
  const seq = useRef(0);
  // Parent passes a new callback every render; keep it in a ref so it never retriggers the polling effect.
  const unauthorizedRef = useRef(onUnauthorized);
  unauthorizedRef.current = onUnauthorized;

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = await fetch(`/api/triangular?exchange=${encodeURIComponent(exchange)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.status === 401) return unauthorizedRef.current();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (mine !== seq.current) return; // a newer request already answered
      setOpps(data.opportunities || []);
      setTotal(data.totalFound ?? 0);
      setExchangeIds(data.exchangeIds || []);
      setFetchedAt(Date.now());
      setError(null);
    } catch {
      if (mine === seq.current) setError('Could not refresh triangular loops. Showing the last data we received.');
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [exchange, token]);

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

  return (
    <div className="space-y-3.5">
      {modeSwitch}

      <button
        type="button"
        onClick={onOpenExchangeLinks}
        className="w-full flex items-center justify-center gap-2 h-10 rounded-2xl bg-[color:var(--color-card-surface)] hover:bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] text-xs font-bold text-[color:var(--color-gold-text)] transition-colors"
      >
        <Link2 className="w-4 h-4" /> Exchange signup links
      </button>

      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl p-3 text-[11px] text-[color:var(--color-secondary-text)] leading-relaxed">
        Triangular arbitrage trades a loop <span className="text-[color:var(--color-primary-text)] font-semibold">inside one exchange</span> (USDT → coin → coin → USDT).
        Nothing is transferred between exchanges, so there are no withdrawal fees or delays. Profit shown is after three taker fees.
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
        {['all', ...exchangeIds].map(id => (
          <button
            key={id}
            onClick={() => setExchange(id)}
            className={`px-3 py-1.5 rounded-xl font-semibold shrink-0 capitalize transition-all ${
              exchange === id
                ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold shadow-md shadow-[color:var(--color-gold)]/20'
                : 'bg-[color:var(--color-card-surface)] text-[color:var(--color-secondary-text)] border border-[color:var(--color-border)] hover:text-[color:var(--color-primary-text)]'
            }`}
          >
            {id === 'all' ? 'All exchanges' : id}
          </button>
        ))}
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
                <div className="text-sm font-bold text-[color:var(--color-primary-text)] flex flex-wrap items-center gap-x-1.5">
                  {o.path.split(' -> ').map((step, i, arr) => (
                    <span key={i} className="inline-flex items-center gap-1.5">
                      {step}
                      {i < arr.length - 1 && <ArrowRight className="w-3 h-3 text-[color:var(--color-disabled-text)]" />}
                    </span>
                  ))}
                </div>
                <div className="text-[11px] text-[color:var(--color-secondary-text)] mt-0.5 capitalize">on {o.exchangeName}</div>
              </div>
              <div className="text-right shrink-0">
                <div className={`text-lg font-extrabold font-mono tabular-nums ${o.netPercent >= 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}`}>
                  {o.netPercent >= 0 ? '+' : ''}
                  {o.netPercent}%
                </div>
                <div className="text-[10px] text-[color:var(--color-disabled-text)]">net of fees</div>
              </div>
            </div>

            <ol className="grid grid-cols-3 gap-1.5 text-[11px]">
              {o.legs.map((l, i) => (
                <li key={i} className="bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-xl p-2">
                  <div className={`text-[9px] font-bold tracking-wider ${l.action === 'Buy' ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}`}>
                    {i + 1}. {l.action.toUpperCase()}
                  </div>
                  <div className="font-bold text-[color:var(--color-primary-text)] truncate">{l.symbol}</div>
                  <div className="font-mono text-[color:var(--color-secondary-text)] tabular-nums">{fmtPrice(l.price)}</div>
                </li>
              ))}
            </ol>

            <div className="flex items-center justify-between text-[11px] text-[color:var(--color-secondary-text)]">
              <span>
                Liquidity: <span className="font-mono font-semibold text-[color:var(--color-primary-text)]">${o.liquidityUsd.toLocaleString()}</span>
                {' | '}Profit (per $1,000):{' '}
                <span className={`font-mono font-bold ${o.estimatedProfitUsd >= 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}`}>
                  {o.estimatedProfitUsd >= 0 ? '+' : '-'}${Math.abs(o.estimatedProfitUsd).toFixed(2)}
                </span>
              </span>
            </div>
            <div className="text-[10px] text-[color:var(--color-disabled-text)]">Gross before fees: {o.grossPercent}%</div>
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
                <span className="block text-sm font-bold text-[color:var(--color-primary-text)]">Loop hidden</span>
                <span className="block text-[11px] text-[color:var(--color-secondary-text)]">Upgrade to see {hidden} more triangular loop{hidden === 1 ? '' : 's'}</span>
              </span>
              <span className="text-xs font-bold text-[color:var(--color-gold-text)] shrink-0">Upgrade →</span>
            </button>
          ))}

        {shown.length === 0 && !loading && !error && (
          <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-8 text-center space-y-2">
            <AlertCircle className="w-8 h-8 text-[color:var(--color-disabled-text)] mx-auto" />
            <div className="text-xs font-bold text-[color:var(--color-primary-text)]">No profitable loops right now</div>
            <div className="text-[11px] text-[color:var(--color-secondary-text)] max-w-xs mx-auto">
              Single-exchange loops close within seconds, so most of the time none cover three fees. Untick &quot;Profitable only&quot; to see the nearest misses.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
