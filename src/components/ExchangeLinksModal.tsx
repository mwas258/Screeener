import { useEffect, useState } from 'react';
import { ExternalLink, Link2, Search, X } from 'lucide-react';

interface ExchangeLink {
  id: string;
  name: string;
  url: string;
  isReferral: boolean;
  active: boolean;
}

export default function ExchangeLinksModal({ onClose }: { onClose: () => void }) {
  const [links, setLinks] = useState<ExchangeLink[]>([]);
  const [hasReferrals, setHasReferrals] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/exchanges/links');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (cancelled) return;
        setLinks(data.links || []);
        setHasReferrals(Boolean(data.hasReferrals));
      } catch {
        if (!cancelled) setError('Could not load exchange links. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();
  const shown = q ? links.filter(l => l.name.toLowerCase().includes(q) || l.id.includes(q)) : links;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Exchange signup links"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md max-h-[85dvh] flex flex-col bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-t-3xl sm:rounded-3xl shadow-2xl"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[color:var(--color-border)]">
          <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--color-primary-text)]">
            <Link2 className="w-4 h-4 text-[color:var(--color-gold-text)]" /> Exchange signup links
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3 space-y-2">
          <p className="text-[11px] text-[color:var(--color-secondary-text)] leading-relaxed">
            You need an account on both exchanges to trade a spread. Open each exchange&apos;s official site to register, and always complete identity
            verification there.
          </p>
          <div className="relative">
            <Search className="w-4 h-4 text-[color:var(--color-disabled-text)] absolute left-3 top-2.5" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search exchanges…"
              className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-2xl pl-9 pr-3 py-2 text-xs text-[color:var(--color-primary-text)] placeholder-[color:var(--color-disabled-text)] focus:outline-none focus:border-[color:var(--color-gold)]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
          {loading && <div className="text-xs text-[color:var(--color-secondary-text)] text-center py-6">Loading…</div>}
          {error && <div className="text-xs text-[color:var(--color-warning-text)] text-center py-6">{error}</div>}
          {!loading && !error && shown.length === 0 && <div className="text-xs text-[color:var(--color-secondary-text)] text-center py-6">No exchanges match.</div>}
          {shown.map(l => (
            <div key={l.id} className="flex items-center justify-between gap-3 bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl px-3 py-2.5">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[color:var(--color-primary-text)] truncate">{l.name}</div>
                {l.active && <div className="text-[10px] text-[color:var(--color-positive-text)]">Scanned live</div>}
              </div>
              <a
                href={l.url}
                target="_blank"
                rel={`noopener noreferrer${l.isReferral ? ' sponsored' : ''}`}
                className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] text-xs font-bold transition-colors"
              >
                Sign up <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>

        {hasReferrals && (
          <div className="px-4 py-2.5 border-t border-[color:var(--color-border)] text-[10px] text-[color:var(--color-disabled-text)]">
            Some of these are referral links. If you register through them we may earn a commission, at no extra cost to you.
          </div>
        )}
      </div>
    </div>
  );
}
