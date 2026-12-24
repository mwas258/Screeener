import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EvaluationReport } from './EvaluationReport';

/** Live screener: server discovers, evaluates (one Evaluation Engine) and ranks; this view only presents. Settings persist on this device. */
const KEY = 'af.screener.settings.v1';
const DEFAULTS: any = {
  strategy: 'cross_prefunded', capitalUsd: 1000, minNetProfitUsd: 1, minNetRoiPct: 0.1, minVolumeUsd: 0, minDepthUsd: 1000, maxSlippagePct: 0.3, maxImpactPct: 1,
  maxQuoteAgeSec: 10, minFillPct: 99.5, exchanges: [], assets: [],
  requirements: { netProfit: 'mandatory', netRoi: 'mandatory', volume: 'mandatory', depth: 'preferred', slippage: 'preferred', impact: 'preferred', quoteAge: 'mandatory', fill: 'mandatory' },
};
const load = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; } };
const SORTS: [string, string][] = [['quality', 'Quality'], ['netProfit', 'Net profit'], ['netRoi', 'Net ROI'], ['liquidity', 'Liquidity'], ['slippage', 'Lowest slippage'], ['newest', 'Newest']];
const STATES: [string, string][] = [['', 'All'], ['QUALIFIED', 'Qualified'], ['CONDITIONAL', 'Conditional'], ['REJECTED', 'Rejected'], ['MONITORING', 'Monitoring'], ['EXPIRED', 'Expired']];
const STATE_CLS: Record<string, string> = {
  QUALIFIED: 'bg-[color:var(--color-positive)] text-[color:var(--color-primary-bg)]', CONDITIONAL: 'bg-[color:var(--color-gold-text)] text-[color:var(--color-primary-bg)]',
  REJECTED: 'bg-[color:var(--color-negative)] text-white', MONITORING: 'bg-[color:var(--color-border)] text-[color:var(--color-primary-text)]',
  DETECTED: 'bg-[color:var(--color-border)] text-[color:var(--color-primary-text)]', EVALUATING: 'bg-[color:var(--color-border)] text-[color:var(--color-primary-text)]',
  EXPIRED: 'bg-[color:var(--color-border)] text-[color:var(--color-secondary-text)]', UNAVAILABLE: 'bg-[color:var(--color-border)] text-[color:var(--color-secondary-text)]',
};
const money = (n: number | null | undefined, d = 2) => (n == null || !Number.isFinite(n) ? '—' : `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 100 ? d : 0, minimumFractionDigits: Math.abs(n) < 100 ? d : 0 })}`);
const pc = (n: number | null | undefined, d = 3) => (n == null || !Number.isFinite(n) ? '—' : `${n.toFixed(d)}%`);
const ago = (t: number) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `${s}s` : `${Math.round(s / 60)}m`; };

const Card = React.memo(function Card({ o, onOpen }: { o: any; onOpen: (o: any) => void }) {
  return (
    <button onClick={() => onOpen(o)} className="w-full text-left bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl p-3 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-extrabold text-[color:var(--color-primary-text)]">{o.pair}</span>
        <span className="flex items-center gap-1.5">
          {o.quality && o.quality.rankable && <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] text-[color:var(--color-gold-text)]">Q {o.quality.score}</span>}
          <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${STATE_CLS[o.state] || ''}`}>{o.state}</span>
        </span>
      </div>
      <div className="text-[11px] text-[color:var(--color-secondary-text)]">Buy <b className="text-[color:var(--color-primary-text)]">{o.buyExchange}</b> → Sell <b className="text-[color:var(--color-primary-text)]">{o.sellExchange}</b></div>
      <div className="grid grid-cols-3 gap-2 text-[10px]">
        <div><div className="text-[color:var(--color-secondary-text)]">Net profit</div><div className={`font-mono font-bold ${(o.netProfitUsd ?? 0) > 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}`}>{money(o.netProfitUsd)}</div></div>
        <div><div className="text-[color:var(--color-secondary-text)]">Net ROI</div><div className="font-mono font-bold text-[color:var(--color-primary-text)]">{pc(o.netRoiPct, 2)}</div></div>
        <div><div className="text-[color:var(--color-secondary-text)]">Exec. spread</div><div className="font-mono font-bold text-[color:var(--color-primary-text)]">{pc(o.executableSpreadPct, 2)}</div></div>
        <div><div className="text-[color:var(--color-secondary-text)]">Optimal size</div><div className="font-mono font-bold text-[color:var(--color-primary-text)]">{o.optimalUsd != null ? money(o.optimalUsd, 0) : '—'}</div></div>
        <div><div className="text-[color:var(--color-secondary-text)]">Available</div><div className="font-mono font-bold text-[color:var(--color-primary-text)]">{o.availableUsd != null ? money(o.availableUsd, 0) : '—'}</div></div>
        <div><div className="text-[color:var(--color-secondary-text)]">Quote age</div><div className="font-mono font-bold text-[color:var(--color-primary-text)]">{o.quoteAgeSec != null ? `${o.quoteAgeSec.toFixed(1)}s` : '—'}</div></div>
      </div>
      {o.reasons?.[0] && o.state !== 'QUALIFIED' && <div className="text-[10px] text-[color:var(--color-secondary-text)] line-clamp-2">{o.reasons[0]}</div>}
    </button>
  );
}, (a, b) => a.o.updatedAt === b.o.updatedAt && a.o.netProfitUsd === b.o.netProfitUsd && a.o.quoteAgeSec === b.o.quoteAgeSec && a.o.quality?.score === b.o.quality?.score);

function Detail({ o, settings, token, isAdmin, onBack, onFast, onUnauthorized }: any) {
  const [ev, setEv] = useState<any>(null); const [loading, setLoading] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'prefunded' | 'transfer'>(o.strategy === 'cross_transfer' ? 'transfer' : 'prefunded');
  const [cap, setCap] = useState<number>(Math.max(10, Math.round(o.recommendedUsd || settings.capitalUsd)));
  const [nonce, setNonce] = useState(0); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const [buyId, sellId] = [o.buyExchange, o.sellExchange];
  const run = useCallback(async () => {
    const r = await fetch('/api/evaluate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pair: o.pair, buyExchangeId: buyId, sellExchangeId: sellId, capitalUsd: cap, mode, config: { minNetProfitUsd: settings.minNetProfitUsd, minNetRoiPct: settings.minNetRoiPct, maxSlippagePct: settings.maxSlippagePct, maxImpactPct: settings.maxImpactPct, minFillPct: settings.minFillPct, maxBookAgeSec: settings.maxQuoteAgeSec, minVolumeUsd: settings.minVolumeUsd || undefined, maxCapitalUsd: Math.max(cap, settings.capitalUsd) } }) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Could not evaluate.'); return d;
  }, [o.pair, buyId, sellId, cap, mode, settings]);
  useEffect(() => { let off = false; setLoading(true); const t = setTimeout(async () => { try { const d = await run(); if (!off) { setEv(d); setErr(null); } } catch (e: any) { if (!off) { setEv(null); setErr(e.message); } } finally { if (!off) setLoading(false); } }, 400); return () => { off = true; clearTimeout(t); }; }, [run, nonce]);
  const exec = async () => { setBusy(true); setMsg(null); try { const f = await run(); setEv(f); if (!f.executeAllowed) { setMsg(`Blocked after a fresh check: ${f.verdictReason}`); return; } onFast(o.pair, buyId, sellId, cap); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  void token; void onUnauthorized;
  return (
    <div className="space-y-3">
      <button onClick={onBack} className="text-xs font-bold text-[color:var(--color-gold-text)]">← Back to live list</button>
      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-4 space-y-2">
        <div className="flex items-center justify-between"><span className="text-base font-extrabold text-[color:var(--color-primary-text)]">{o.pair}</span><span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${STATE_CLS[o.state]}`}>{o.state}</span></div>
        <div className="text-[11px] text-[color:var(--color-secondary-text)]">{o.buyExchange} → {o.sellExchange} · detected {ago(o.detectedAt)} ago · updated {ago(o.updatedAt)} ago{o.expirationReason ? ` · ${o.expirationReason}` : ''}</div>
        {o.quality && (
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--color-secondary-text)] mb-1">Quality score {o.quality.rankable ? o.quality.score : '0 (not rankable)'} / 100</div>
            {o.quality.factors.map((f: any) => (
              <div key={f.id} className="mb-1"><div className="flex justify-between text-[10px]"><span className="text-[color:var(--color-primary-text)]">{f.label}</span><span className="font-mono text-[color:var(--color-secondary-text)]">{o.quality.rankable ? f.points.toFixed(1) : '0'} / {f.weight}</span></div>
                <div className="h-1.5 rounded-full bg-[color:var(--color-secondary-bg)] overflow-hidden"><div className="h-1.5 bg-[color:var(--color-gold)]" style={{ width: `${Math.round(f.score * 100)}%` }} /></div><div className="text-[9px] text-[color:var(--color-secondary-text)]">{f.note}</div></div>
            ))}
            <div className="text-[9px] text-[color:var(--color-secondary-text)]">A score never overrides a failed mandatory check, stale data or negative profit.</div>
          </div>
        )}
        {o.reasons.length > 0 && <div className="p-2 rounded-xl bg-[color:var(--color-negative)]/10 border border-[color:var(--color-negative)]/30">{o.reasons.map((r: string, i: number) => <div key={i} className="text-[11px] text-[color:var(--color-negative-text)]">• {r}</div>)}</div>}
        {o.suggestions.length > 0 && <div className="text-[11px] text-[color:var(--color-primary-text)]"><b>Suggested improvements</b>{o.suggestions.map((r: string, i: number) => <div key={i} className="text-[color:var(--color-secondary-text)]">• {r}</div>)}</div>}
        <div className="text-[10px] text-[color:var(--color-secondary-text)]"><b>Status history</b>{[...o.history].reverse().slice(0, 8).map((h: any, i: number) => <div key={i}>{new Date(h.at).toLocaleTimeString()} · {h.from ? `${h.from} → ` : ''}{h.to} · {h.reason}</div>)}</div>
      </div>
      <EvaluationReport ev={ev} loading={loading} error={err} mode={mode} setMode={setMode} capital={cap} onUseSize={(n) => setCap(Math.max(10, Math.round(n)))} onRecheck={() => setNonce((n) => n + 1)}
        onExecute={isAdmin ? exec : undefined} canExecute executing={busy} execMessage={msg} />
    </div>
  );
}

export default function ScreenerLive({ token, isPaid, isAdmin, onUpgrade, onUnauthorized, onFast, modeSwitch }: any) {
  const [settings, setSettings] = useState<any>(load);
  const [sort, setSort] = useState('quality'); const [state, setState] = useState('');
  const [data, setData] = useState<any>(null); const [err, setErr] = useState<string | null>(null); const [showFilters, setShowFilters] = useState(false);
  const [sel, setSel] = useState<string | null>(null); const [last, setLast] = useState(0);
  const timer = useRef<any>(null);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ } }, [settings]);
  const pull = useCallback(async () => {
    try {
      const r = await fetch('/api/screener/view', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ settings, sort, state: state || undefined }) });
      if (r.status === 401) { onUnauthorized?.(); return; }
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Screener unavailable');
      setData(d); setErr(null); setLast(Date.now());
    } catch (e: any) { setErr(e.message); }
  }, [settings, sort, state, token, onUnauthorized]);
  useEffect(() => { // continuous updates; paused in a background tab so exchange rate limits are respected
    let stop = false; const tick = async () => { if (!document.hidden) await pull(); if (!stop) timer.current = setTimeout(tick, 5000); };
    const t0 = setTimeout(tick, 300); return () => { stop = true; clearTimeout(timer.current); clearTimeout(t0); };
  }, [pull]);
  const opps: any[] = data?.opportunities || []; const ov = data?.overview;
  const selected = useMemo(() => opps.find((o) => o.id === sel) || null, [opps, sel]);
  const set = (k: string, v: any) => setSettings((s: any) => ({ ...s, [k]: v }));
  const numF = (k: string, label: string, step = '0.1') => (
    <label className="flex items-center justify-between gap-2 text-[11px] text-[color:var(--color-primary-text)]"><span>{label}</span>
      <input type="number" step={step} value={settings[k]} onChange={(e) => set(k, e.target.value === '' ? '' : Number(e.target.value))} className="w-24 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-lg px-2 py-1 font-mono text-xs text-right" /></label>
  );
  const req = (k: string, label: string) => (
    <button key={k} onClick={() => set('requirements', { ...settings.requirements, [k]: settings.requirements[k] === 'mandatory' ? 'preferred' : 'mandatory' })} className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${settings.requirements[k] === 'mandatory' ? 'bg-[color:var(--color-gold-text)] text-[color:var(--color-primary-bg)] border-transparent' : 'border-[color:var(--color-border)] text-[color:var(--color-primary-text)]'}`}>{label}: {settings.requirements[k] === 'mandatory' ? 'must' : 'prefer'}</button>
  );
  if (selected) return <Detail o={selected} settings={settings} token={token} isAdmin={isAdmin} onBack={() => setSel(null)} onFast={onFast} onUnauthorized={onUnauthorized} />;
  return (
    <div className="space-y-3">
      {modeSwitch}
      {/* A. live market overview: every figure here is measured */}
      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-3 space-y-2">
        <div className="flex items-center justify-between"><span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--color-secondary-text)]">Live market overview</span><span className="text-[10px] text-[color:var(--color-secondary-text)]">{last ? `updated ${ago(last)} ago` : 'connecting…'}</span></div>
        {err && <div className="text-[11px] text-[color:var(--color-negative-text)]">{err}</div>}
        {ov ? (
          <>
            <div className="grid grid-cols-4 gap-1.5 text-center">
              {([['Exchanges', `${ov.connected}/${ov.connected + ov.failing}`], ['Pairs', ov.pairsMonitored.toLocaleString()], ['Qualified', ov.qualified], ['Rejected', ov.rejected]] as const).map(([k, v]) => (
                <div key={k} className="bg-[color:var(--color-secondary-bg)] rounded-xl py-1.5"><div className="text-sm font-extrabold font-mono text-[color:var(--color-primary-text)]">{v}</div><div className="text-[9px] text-[color:var(--color-secondary-text)]">{k}</div></div>
              ))}
            </div>
            <div className="text-[10px] text-[color:var(--color-secondary-text)]">
              Source: <b>{ov.mode}</b> (WebSocket feeds are not active on this server). Exchange response {ov.latency.marketDataMs != null ? `${ov.latency.marketDataMs} ms` : 'n/a'} · detection {ov.latency.detectionMs} ms · evaluation {ov.latency.evaluationMs ?? '—'} ms/opp · end-to-end {ov.latency.endToEndMs} ms · data age {ov.latency.marketDataAgeSec}s · {ov.apiRequests.lastScan} order-book requests last scan · {ov.detected} detected, {ov.conditional} conditional, {ov.expired} expired
            </div>
            {ov.exchanges.filter((e: any) => e.status === 'error').map((e: any) => <div key={e.id} className="text-[10px] text-[color:var(--color-negative-text)]">⚠ {e.name} is failing{e.error ? `: ${e.error}` : ''}. Its opportunities are marked unavailable.</div>)}
          </>
        ) : !err && <div className="text-[11px] text-[color:var(--color-secondary-text)]">Reading the markets…</div>}
      </div>

      {/* B. filters */}
      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-3">
        <button onClick={() => setShowFilters(!showFilters)} className="w-full flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[color:var(--color-secondary-text)]"><span>Filters & requirements</span><span>{showFilters ? '−' : '+'}</span></button>
        {showFilters && (
          <div className="mt-2 space-y-1.5">
            <div className="flex gap-2">{([['cross_prefunded', 'Pre-funded'], ['cross_transfer', 'Transfer']] as const).map(([k, l]) => <button key={k} onClick={() => set('strategy', k)} className={`flex-1 py-1.5 rounded-xl text-[11px] font-bold border ${settings.strategy === k ? 'bg-[color:var(--color-gold-text)] text-[color:var(--color-primary-bg)] border-transparent' : 'border-[color:var(--color-border)] text-[color:var(--color-primary-text)]'}`}>{l}</button>)}</div>
            <div className="text-[9px] text-[color:var(--color-secondary-text)]">Triangular and DEX strategies stay in their own views because they have different execution mechanics and costs.</div>
            {numF('capitalUsd', 'Investment capital ($)', '50')}{numF('minNetProfitUsd', 'Min net profit ($)')}{numF('minNetRoiPct', 'Min net ROI (%)', '0.05')}{numF('minVolumeUsd', 'Min 24h volume ($, 0 = auto)', '10000')}
            {numF('minDepthUsd', 'Min order-book depth ($)', '500')}{numF('maxSlippagePct', 'Max slippage (%)', '0.05')}{numF('maxImpactPct', 'Max market impact (%)', '0.1')}{numF('maxQuoteAgeSec', 'Max quote age (s)', '1')}{numF('minFillPct', 'Min expected fill (%)', '0.5')}
            <label className="text-[11px] text-[color:var(--color-primary-text)] block">Exchanges (ids, comma separated; empty = all)<input value={settings.exchanges.join(',')} onChange={(e) => set('exchanges', e.target.value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean))} className="mt-1 w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-lg px-2 py-1 font-mono text-xs" /></label>
            <label className="text-[11px] text-[color:var(--color-primary-text)] block">Assets (e.g. BTC,ETH; empty = all)<input value={settings.assets.join(',')} onChange={(e) => set('assets', e.target.value.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean))} className="mt-1 w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-lg px-2 py-1 font-mono text-xs" /></label>
            <div className="text-[10px] text-[color:var(--color-secondary-text)]">Tap to switch a requirement between <b>must</b> (failing it rejects) and <b>prefer</b> (failing it only warns). Unknown values never count as passing.</div>
            <div className="flex flex-wrap gap-1.5">{[['netProfit', 'Profit'], ['netRoi', 'ROI'], ['volume', 'Volume'], ['depth', 'Depth'], ['slippage', 'Slippage'], ['impact', 'Impact'], ['quoteAge', 'Quote age'], ['fill', 'Fill']].map(([k, l]) => req(k, l))}</div>
            <button onClick={() => setSettings({ ...DEFAULTS })} className="text-[10px] font-bold text-[color:var(--color-gold-text)]">Reset to defaults</button>
          </div>
        )}
      </div>

      {/* E. sorting + state */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">{SORTS.map(([k, l]) => <button key={k} onClick={() => setSort(k)} className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold border ${sort === k ? 'bg-[color:var(--color-gold-text)] text-[color:var(--color-primary-bg)] border-transparent' : 'border-[color:var(--color-border)] text-[color:var(--color-primary-text)]'}`}>{l}</button>)}</div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">{STATES.map(([k, l]) => <button key={k} onClick={() => setState(k)} className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold border ${state === k ? 'bg-[color:var(--color-secondary-bg)] border-[color:var(--color-gold-text)] text-[color:var(--color-gold-text)]' : 'border-[color:var(--color-border)] text-[color:var(--color-secondary-text)]'}`}>{l}</button>)}</div>

      {/* C. list: qualified first, then conditional, never by gross spread */}
      <div className="space-y-2">
        {opps.map((o) => <Card key={o.id} o={o} onOpen={(x) => setSel(x.id)} />)}
        {data && opps.length === 0 && <div className="text-center text-[11px] text-[color:var(--color-secondary-text)] py-6">No opportunities match right now. The list updates by itself; nothing is shown unless it is real.</div>}
        {data?.limited && <button onClick={onUpgrade} className="w-full py-2.5 rounded-2xl border border-[color:var(--color-gold-text)] text-[11px] font-bold text-[color:var(--color-gold-text)]">Showing the top 3 of {data.total}. Upgrade to see all.</button>}
        {!isPaid && !data?.limited && null}
      </div>
    </div>
  );
}
