import React from 'react';
import { Zap } from 'lucide-react';

/** Opportunity report from the Evaluation Engine. Every number here comes from `ev.selected`, one simulation. */
const money = (n: number | null | undefined, d = 2) => (n == null || !Number.isFinite(n) ? '—' : `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: Math.abs(n) < 100 ? d : 0, maximumFractionDigits: Math.abs(n) < 100 ? d : 0 })}`);
const pc = (n: number | null | undefined, d = 3) => (n == null || !Number.isFinite(n) ? '—' : `${n.toFixed(d)}%`);
const px = (n: number) => (n >= 100 ? n.toFixed(2) : n >= 1 ? n.toFixed(4) : n.toFixed(6));

const VERDICT: Record<string, { cls: string; icon: string; blurb: string }> = {
  'FAVOURABLE': { cls: 'text-[color:var(--color-positive-text)] border-[color:var(--color-positive)]', icon: '✅', blurb: 'Safe to consider' },
  'CONDITIONAL': { cls: 'text-[color:var(--color-gold-text)] border-[color:var(--color-gold-text)]', icon: '⚠️', blurb: 'Profitable, but check the warnings' },
  'NOT FAVOURABLE': { cls: 'text-[color:var(--color-negative-text)] border-[color:var(--color-negative)]', icon: '⛔', blurb: 'Do not trade this as it stands' },
  'INSUFFICIENT DATA': { cls: 'text-[color:var(--color-secondary-text)] border-[color:var(--color-border)]', icon: '❔', blurb: 'Not enough reliable data to judge' },
};
const STATUS_CLS: Record<string, string> = {
  PASS: 'bg-[color:var(--color-positive)] text-[color:var(--color-primary-bg)]',
  WARNING: 'bg-[color:var(--color-gold-text)] text-[color:var(--color-primary-bg)]',
  FAIL: 'bg-[color:var(--color-negative)] text-white',
  UNKNOWN: 'bg-[color:var(--color-border)] text-[color:var(--color-primary-text)]',
};

function Row({ k, v, tone }: { k: string; v: React.ReactNode; tone?: 'pos' | 'neg' }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-[11px]">
      <span className="text-[color:var(--color-secondary-text)]">{k}</span>
      <span className={`font-mono font-bold tabular-nums text-right ${tone === 'pos' ? 'text-[color:var(--color-positive-text)]' : tone === 'neg' ? 'text-[color:var(--color-negative-text)]' : 'text-[color:var(--color-primary-text)]'}`}>{v}</span>
    </div>
  );
}

export function EvaluationReport({ ev, loading, error, mode, setMode, capital, onUseSize, onExecute, canExecute, executing, execMessage, onRecheck }: {
  ev: any; loading: boolean; error: string | null; mode: 'prefunded' | 'transfer'; setMode: (m: 'prefunded' | 'transfer') => void; capital: number;
  onUseSize: (n: number) => void; onExecute?: () => void; canExecute?: boolean; executing?: boolean; execMessage?: string | null; onRecheck: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const s = ev?.selected;
  const v = ev ? VERDICT[ev.verdict] : null;
  const groups = ev ? Array.from(new Set<string>(ev.params.map((p: any) => p.group))) : [];
  return (
    <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-4 space-y-3" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--color-secondary-text)]">Opportunity evaluation</span>
        <button onClick={onRecheck} className="text-[10px] font-bold text-[color:var(--color-gold-text)]">{loading ? 'Checking order books…' : 'Re-check now'}</button>
      </div>
      <div className="flex gap-2" role="group" aria-label="Funding mode">
        {([['prefunded', 'Pre-funded'], ['transfer', 'Transfer coins']] as const).map(([m, label]) => (
          <button key={m} onClick={() => setMode(m)} className={`flex-1 py-1.5 rounded-xl text-[11px] font-bold border ${mode === m ? 'bg-[color:var(--color-gold-text)] text-[color:var(--color-primary-bg)] border-transparent' : 'border-[color:var(--color-border)] text-[color:var(--color-primary-text)]'}`}>{label}</button>
        ))}
      </div>
      {error && <div className="text-[11px] text-[color:var(--color-negative-text)]">{error}</div>}
      {!ev && !error && <div className="text-[11px] text-[color:var(--color-secondary-text)]">{loading ? 'Reading both order books…' : 'Open an opportunity from the Scanner and tap Calculate to evaluate it against the real order books.'}</div>}
      {ev && s && v && (
        <>
          {/* 15. final verdict first, so the answer is never buried */}
          <div className={`rounded-2xl border-2 p-3 ${v.cls}`}>
            <div className="text-base font-extrabold">{v.icon} {ev.verdict}</div>
            <div className="text-[11px] opacity-90 mt-0.5">{ev.verdictReason}</div>
          </div>

          {/* 1-2 asset and prices */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-xl p-2">
              <div className="text-[9px] font-bold text-[color:var(--color-positive-text)] tracking-wider">BUY · {ev.buyExchange}</div>
              <div className="font-mono font-bold text-[color:var(--color-primary-text)]">{ev.pair}</div>
              <div className="text-[10px] text-[color:var(--color-secondary-text)]">best ask ${px(s.bestAsk)}</div>
              <div className="text-[10px] font-bold text-[color:var(--color-primary-text)]">executable ${px(s.avgBuy)}</div>
            </div>
            <div className="bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-xl p-2">
              <div className="text-[9px] font-bold text-[color:var(--color-negative-text)] tracking-wider">SELL · {ev.sellExchange}</div>
              <div className="font-mono font-bold text-[color:var(--color-primary-text)]">{ev.pair}</div>
              <div className="text-[10px] text-[color:var(--color-secondary-text)]">best bid ${px(s.bestBid)}</div>
              <div className="text-[10px] font-bold text-[color:var(--color-primary-text)]">executable ${px(s.avgSell)}</div>
            </div>
          </div>

          {/* 7-8 net result */}
          <div className="bg-[color:var(--color-secondary-bg)] rounded-2xl p-3 border border-[color:var(--color-border)] flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] text-[color:var(--color-secondary-text)] uppercase tracking-wider">Net profit at {money(capital, 0)}</div>
              <div className={`text-xl font-mono font-extrabold tabular-nums ${s.netProfitUsd > 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}`}>
                {s.netProfitUsd > 0 ? '+' : ''}{money(s.netProfitUsd)} <span className="text-xs font-normal">({pc(s.netRoiPct, 2)})</span>
              </div>
            </div>
            <div className="text-right text-[10px] text-[color:var(--color-secondary-text)]">fills<br /><span className="font-mono font-bold text-[color:var(--color-primary-text)]">{s.buyFillPct.toFixed(0)}% / {s.sellFillPct.toFixed(0)}%</span></div>
          </div>

          <div className="divide-y divide-[color:var(--color-border)]">
            <div className="pb-1.5">
              <Row k="Gross spread (top of book)" v={pc(s.grossSpreadPct)} />
              <Row k="Executable spread (after order-book depth)" v={pc(s.executableSpreadPct)} />
              <Row k="Break-even spread at this size" v={pc(s.breakEvenSpreadPct)} />
              <Row k="Gross trading profit" v={money(s.grossTradingProfitUsd)} />
            </div>
            <div className="py-1.5">
              <Row k={`Buy slippage (${pc(s.buySlippagePct)})`} v={`-${money(s.buySlippageUsd).replace('-', '')}`} tone="neg" />
              <Row k={`Sell slippage (${pc(s.sellSlippagePct)})`} v={`-${money(s.sellSlippageUsd).replace('-', '')}`} tone="neg" />
              <Row k="Buy fee" v={`-${money(s.buyFeeUsd).replace('-', '')}`} tone="neg" />
              <Row k="Sell fee" v={`-${money(s.sellFeeUsd).replace('-', '')}`} tone="neg" />
              {ev.mode === 'transfer' ? <Row k="Withdrawal + network fee" v={`-${money(s.withdrawalFeeUsd).replace('-', '')}`} tone="neg" /> : <Row k="Rebalancing allowance" v={`-${money(s.rebalanceUsd).replace('-', '')}`} tone="neg" />}
              <Row k="Total trading costs" v={`-${money(s.totalCostsUsd).replace('-', '')}`} tone="neg" />
            </div>
          </div>

          {/* 10-12 sizes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {([
              ['Maximum profitable', ev.sizes.maxProfitableUsd, 'Largest size still meeting your minimum profit', null],
              ['Optimal', ev.sizes.optimalUsd, 'Highest expected net profit', ev.sizes.optimalNetProfitUsd],
              ['Recommended', ev.sizes.recommendedUsd, 'Best size that also passes liquidity, volume and limits', ev.sizes.recommendedNetProfitUsd],
            ] as const).map(([label, size, hint, net]) => (
              <button key={label} disabled={size == null} onClick={() => size != null && onUseSize(size)} className="text-left bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-xl p-2 disabled:opacity-60">
                <div className="text-[9px] font-bold uppercase tracking-wider text-[color:var(--color-secondary-text)]">{label}</div>
                <div className="text-sm font-mono font-extrabold text-[color:var(--color-primary-text)]">{size == null ? 'none' : money(size, 0)}</div>
                {net != null && <div className="text-[10px] text-[color:var(--color-positive-text)]">≈ +{money(net)}</div>}
                <div className="text-[9px] text-[color:var(--color-secondary-text)] leading-tight">{hint}{size != null ? ' · tap to use' : ''}</div>
              </button>
            ))}
          </div>
          {(ev.sizes.breakEvenMinUsd != null || ev.sizes.breakEvenMaxUsd != null) && (
            <div className="text-[10px] text-[color:var(--color-secondary-text)]">Break-even investment: net profit is above zero between {money(ev.sizes.breakEvenMinUsd, 0)} and {money(ev.sizes.breakEvenMaxUsd, 0)}.</div>
          )}

          {/* 8. why the selected size failed and what to try */}
          {ev.whyFailed.length > 0 && (
            <div className="p-2.5 bg-[color:var(--color-negative)]/10 border border-[color:var(--color-negative)]/30 rounded-2xl space-y-1">
              <div className="text-[10px] font-bold uppercase text-[color:var(--color-negative-text)]">Why this size does not work</div>
              {ev.whyFailed.map((w: string, i: number) => <div key={i} className="text-[11px] text-[color:var(--color-negative-text)]">• {w}</div>)}
            </div>
          )}
          {ev.alternative && (
            <button onClick={() => onUseSize(ev.alternative.investmentUsd)} className="w-full text-left p-2.5 border border-[color:var(--color-gold-text)] rounded-2xl">
              <div className="text-[11px] font-bold text-[color:var(--color-gold-text)]">Try {money(ev.alternative.investmentUsd, 0)} instead → {ev.alternative.verdict}</div>
              <div className="text-[10px] text-[color:var(--color-secondary-text)]">{ev.alternative.why} {ev.alternative.passesMandatory ? 'It passes every mandatory check.' : 'It still has a failed or unknown mandatory check.'} Tap to switch (your capital limit is not changed).</div>
            </button>
          )}

          {/* 13-14 checklist */}
          <div className="space-y-2">
            {groups.map((g) => (
              <div key={g}>
                <div className="text-[9px] font-bold tracking-widest text-[color:var(--color-secondary-text)] mb-1">{g}</div>
                <div className="space-y-1" role="list">
                  {ev.params.filter((p: any) => p.group === g).map((p: any) => (
                    <div key={p.id} role="listitem" className="text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className={`shrink-0 px-1.5 py-0.5 rounded text-[8px] font-black ${STATUS_CLS[p.status]}`}>{p.status}</span>
                        <span className="text-[color:var(--color-primary-text)] font-semibold">{p.name}{p.mandatory ? ' *' : ''}</span>
                        <span className="ml-auto font-mono text-[10px] text-[color:var(--color-secondary-text)] text-right">{p.actual}</span>
                      </div>
                      {(p.status === 'FAIL' || p.status === 'WARNING' || p.status === 'UNKNOWN') && (
                        <div className="ml-1 mt-1 mb-1.5 pl-2 border-l-2 border-[color:var(--color-border)] text-[10px] text-[color:var(--color-secondary-text)] space-y-0.5">
                          <div><b>Actual:</b> {p.actual} · <b>Required:</b> {p.required}{p.difference && p.difference !== '—' ? ` · Difference: ${p.difference}` : ''}</div>
                          <div><b>Reason:</b> {p.reason}</div>
                          <div><b>Do this:</b> {p.action}</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div className="text-[9px] text-[color:var(--color-secondary-text)]">* mandatory. UNKNOWN is never counted as a pass.</div>
          </div>

          <button onClick={() => setOpen(!open)} className="text-[10px] font-bold text-[color:var(--color-gold-text)]">{open ? 'Hide' : 'Show'} assumptions and size curve</button>
          {open && (
            <div className="text-[10px] text-[color:var(--color-secondary-text)] space-y-1">
              {ev.assumptions.map((a: string, i: number) => <div key={i}>• {a}</div>)}
              <div className="overflow-x-auto"><table className="w-full font-mono text-[10px]"><thead><tr className="text-left"><th>Size</th><th>Net</th><th>ROI</th><th>Fill</th><th>Slip</th></tr></thead>
                <tbody>{ev.sizes.curve.map((c: any) => <tr key={c.investmentUsd}><td>{money(c.investmentUsd, 0)}</td><td className={c.netProfitUsd > 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}>{money(c.netProfitUsd)}</td><td>{pc(c.netRoiPct, 2)}</td><td>{c.fillPct}%</td><td>{c.slippagePct}%</td></tr>)}</tbody></table></div>
              <div>Order books are read just now from both exchanges (top 100 levels). 24-hour volume, order-book depth, profit and eligibility are checked separately.</div>
            </div>
          )}

          {onExecute && (
            <div>
              <button onClick={onExecute} disabled={!canExecute || !ev.executeAllowed || executing} className="w-full py-3 bg-[#B6F23A] text-[#0B0D10] font-bold rounded-2xl flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed">
                <Zap className="w-4 h-4" /> {executing ? 'Re-checking order books…' : 'Execute with Screener Fast'}
              </button>
              <div className="text-[10px] text-[color:var(--color-secondary-text)] mt-1 text-center">
                {!ev.executeAllowed ? 'Disabled: a mandatory condition failed or is unknown.' : 'Fresh order books are read again right before you continue, and Screener Fast re-validates on the server.'}
              </div>
              {execMessage && <div className="text-[11px] text-[color:var(--color-negative-text)] mt-1 text-center">{execMessage}</div>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
