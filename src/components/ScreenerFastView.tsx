import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Zap, ShieldAlert, CheckCircle2, XCircle, ArrowLeft, Octagon, RefreshCw, Plug, Settings as Cog, History, Trash2 } from 'lucide-react';
import { ExchangeLogo } from './ExchangeLogo';

type Mode = 'paper' | 'live';
type View = 'dashboard' | 'review' | 'execution' | 'history' | 'connections' | 'settings';
interface Check { id: string; label: string; ok: boolean; detail: string }
interface Leg { exchange: string; vwap: number; bestPrice: number; depthBase: number; quantity: number; notional: number; feePct: number; feeQuote: number; feeKnown: boolean; slippagePct: number; levelsUsed: number }
interface Calc { pair: string; quote: string; base: string; quantity: number; buy: Leg; sell: Leg; grossProfitQuote: number; slippageCostQuote: number; otherCostsQuote: number; totalCostsQuote: number; netProfitQuote: number; netRoiPct: number; requiredCapitalQuote: number; availableQuoteBuy: number; notes: string[] }
interface Order { id: string; leg: string; exchange: string; side: string; status: string; requestedQty: number; filledQty: number; avgPrice: number; exchangeOrderId?: string; error?: string }
interface Report { requestedInvestmentQuote: number; buyFilledQty: number; sellFilledQty: number; matchedQty: number; unmatchedQty: number; avgBuyPrice: number; avgSellPrice: number; actualFeesQuote: number; estimatedNetProfitQuote: number; realisedProfitQuote: number | null; realisedRoiPct: number | null; durationMs: number; outcome: string; notes: string[] }
interface Exec { id: string; state: string; mode: Mode; pair: string; buyExchange: string; sellExchange: string; investmentQuote: number; quote: string; qualification: { eligible: boolean; passed: Check[]; failed: Check[]; calculation: Calc | null; evaluatedAt: string } | null; orders: Order[]; events: { at: string; type: string; message: string }[]; report?: Report; createdAt: string }
interface Settings { minNetRoiPct: number; minNetProfitUsd: number; maxInvestmentPerTradeUsd: number; maxDailyCapitalUsd: number; maxDailyExecutions: number; maxSlippagePct: number; maxDataAgeSec: number; allowedExchanges: string[]; allowedPairs: string[]; riskPolicy: 'strict' | 'standard'; recoveryPolicy: 'hold_and_alert' | 'unwind_at_market'; unwindMaxLossPct: number; maxOpenExposureUsd: number; liveEnabled: boolean }
interface Conn { exchange: string; keyHint: string; status: string; canTrade: boolean; withdrawDisabled: boolean | null; withdrawAttested: boolean; lastCheckedAt?: string; lastError?: string }
interface State { settings: Settings; stopped: boolean; daily: { capitalUsd: number; executions: number }; balances: Record<string, Record<string, number> | null>; history: Exec[]; connections: Conn[]; flags: { vaultConfigured: boolean; liveServerSwitch: boolean }; mode: Mode }
interface Opp { pair: string; buyExchange: { id: string; name?: string }; sellExchange: { id: string; name?: string } }

const card = 'bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl p-4';
const input = 'w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-3 py-2.5 text-sm text-[color:var(--color-primary-text)]';
const btn = 'px-4 py-2.5 rounded-xl text-sm font-bold disabled:opacity-50';
const gold = 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)]';
const sub = 'text-xs text-[color:var(--color-secondary-text)]';
const n = (x: number | null | undefined, d = 4) => (x == null || !Number.isFinite(x) ? '—' : Number(x.toFixed(d)).toLocaleString(undefined, { maximumFractionDigits: d }));
const STATE_COLOR: Record<string, string> = { COMPLETED: 'text-emerald-500', HEDGED: 'text-emerald-500', READY: 'text-sky-500', REJECTED: 'text-rose-500', FAILED: 'text-rose-500', UNHEDGED: 'text-rose-500', RECOVERY: 'text-amber-500', CANCELLED: 'text-slate-400' };
const ACTIVE = ['CONFIRMED', 'EXECUTING', 'PARTIALLY_FILLED', 'RECONCILING', 'RECOVERY'];

export const ScreenerFastView: React.FC<{ token: string; opportunities: Opp[]; onBack: () => void }> = ({ token, opportunities, onBack }) => {
  const [view, setView] = useState<View>('dashboard');
  const [mode, setMode] = useState<Mode>('paper');
  const [st, setSt] = useState<State | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [exec, setExec] = useState<Exec | null>(null);
  const [confirmToken, setConfirmToken] = useState('');
  const [form, setForm] = useState({ pair: '', buy: '', sell: '', amount: '100' });
  const keyRef = useRef('');

  const call = useCallback(async (path: string, method = 'GET', body?: unknown) => {
    const res = await fetch(`/api/fast${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }, [token]);

  const load = useCallback(async () => {
    try { setSt(await call(`/state?mode=${mode}`)); setErr(''); } catch (e: any) { setErr(e.message); }
  }, [call, mode]);
  useEffect(() => { load(); }, [load]);

  // Poll while something is executing
  useEffect(() => {
    if (!exec || !ACTIVE.includes(exec.state)) return;
    const t = setInterval(async () => { try { setExec((await call(`/executions/${exec.id}`)).execution); } catch { /* keep last */ } }, 2500);
    return () => clearInterval(t);
  }, [exec, call]);

  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const newKey = () => (keyRef.current = `k${Date.now()}${Math.random().toString(36).slice(2, 10)}`);

  const review = () => run(async () => {
    if (!keyRef.current) newKey();
    const out = await call('/requests', 'POST', { pair: form.pair.trim().toUpperCase(), buyExchange: form.buy, sellExchange: form.sell, investment: Number(form.amount), idempotencyKey: keyRef.current, mode });
    setExec(out.execution); setConfirmToken(out.confirmToken || ''); setView('review'); keyRef.current = '';
  });
  const refresh = () => run(async () => { const o = await call(`/requests/${exec!.id}/refresh`, 'POST'); setExec(o.execution); setConfirmToken(o.confirmToken || ''); });
  const confirm = () => run(async () => { const o = await call(`/requests/${exec!.id}/confirm`, 'POST', { token: confirmToken }); setExec(o.execution); setConfirmToken(''); setView('execution'); load(); });
  const cancel = () => run(async () => { setExec((await call(`/requests/${exec!.id}/cancel`, 'POST')).execution); setView('dashboard'); load(); });
  const stop = (stopped: boolean) => run(async () => { await call('/stop', 'POST', { stopped }); load(); });
  const open = (e: Exec) => run(async () => { const o = (await call(`/executions/${e.id}`)).execution as Exec; setExec(o); setConfirmToken(''); setView(ACTIVE.includes(o.state) || o.report ? 'execution' : 'review'); });

  const pick = (i: number) => { const o = opportunities[i]; if (o) setForm((f) => ({ ...f, pair: o.pair, buy: o.buyExchange.id, sell: o.sellExchange.id })); };

  const tabs: { id: View; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Console', icon: <Zap size={15} /> }, { id: 'history', label: 'History', icon: <History size={15} /> },
    { id: 'connections', label: 'Exchanges', icon: <Plug size={15} /> }, { id: 'settings', label: 'Settings', icon: <Cog size={15} /> },
  ];

  return (
    <div className="space-y-4 p-4 pb-24">
      <div className="flex items-center gap-2">
        <button aria-label="Back" onClick={onBack} className="p-2 rounded-xl border border-[color:var(--color-border)]"><ArrowLeft size={16} /></button>
        <h1 className="text-xl font-extrabold flex items-center gap-2"><Zap size={20} className="text-[color:var(--color-gold-text)]" /> Screener Fast</h1>
        <span className={`ml-auto px-2 py-1 rounded-lg text-[11px] font-bold ${mode === 'live' ? 'bg-rose-500/15 text-rose-500' : 'bg-sky-500/15 text-sky-500'}`}>{mode === 'live' ? 'LIVE · REAL MONEY' : 'PAPER · NO REAL MONEY'}</span>
      </div>

      {st?.stopped && (
        <div role="alert" className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-center gap-2 text-sm">
          <Octagon size={18} className="text-rose-500 shrink-0" /><span className="flex-1 font-semibold">Emergency stop is ON. Nothing can execute.</span>
          <button disabled={busy} onClick={() => stop(false)} className={`${btn} border border-[color:var(--color-border)]`}>Release</button>
        </div>
      )}
      {err && <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-500">{err}</div>}

      <div className="grid grid-cols-4 gap-1.5">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setView(t.id)} className={`flex flex-col items-center gap-1 py-2 rounded-xl text-[11px] font-semibold border ${view === t.id ? `${gold} border-transparent` : 'border-[color:var(--color-border)] text-[color:var(--color-secondary-text)]'}`}>{t.icon}{t.label}</button>
        ))}
      </div>

      {view === 'dashboard' && st && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className={card}><div className={sub}>Engine</div><div className="font-bold">{st.stopped ? 'Stopped' : 'Ready'}</div></div>
            <div className={card}><div className={sub}>Today</div><div className="font-bold">{st.daily.executions}/{st.settings.maxDailyExecutions} trades</div><div className={sub}>${n(st.daily.capitalUsd, 2)} of ${st.settings.maxDailyCapitalUsd}</div></div>
          </div>
          <div className={card}>
            <div className="flex items-center justify-between mb-2"><h2 className="font-bold text-sm">Exchanges & balances</h2>
              <div className="flex gap-1">{(['paper', 'live'] as Mode[]).map((m) => <button key={m} onClick={() => setMode(m)} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${mode === m ? gold : 'border-[color:var(--color-border)]'}`}>{m}</button>)}</div></div>
            <div className="space-y-2">
              {st.settings.allowedExchanges.map((ex) => {
                const c = st.connections.find((x) => x.exchange === ex); const b = st.balances[ex];
                return (
                  <div key={ex} className="flex items-center gap-2 text-sm"><ExchangeLogo name={ex} size={22} />
                    <span className="font-semibold capitalize">{ex}</span>
                    <span className={`text-[11px] px-1.5 rounded ${mode === 'paper' || c?.status === 'connected' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/15 text-slate-400'}`}>{mode === 'paper' ? 'paper' : c ? c.status : 'not connected'}</span>
                    <span className="ml-auto text-xs text-[color:var(--color-secondary-text)] text-right">{b ? Object.entries(b).slice(0, 3).map(([k, v]) => `${n(v, 4)} ${k}`).join(' · ') : '—'}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className={`${card} space-y-3`}>
            <h2 className="font-bold text-sm">Select an opportunity</h2>
            {opportunities.length > 0 && (
              <select aria-label="Pick from scanner" className={input} defaultValue="" onChange={(e) => e.target.value !== '' && pick(Number(e.target.value))}>
                <option value="">Pick from the live scanner…</option>
                {opportunities.slice(0, 15).map((o, i) => <option key={i} value={i}>{o.pair} · {o.buyExchange.name || o.buyExchange.id} → {o.sellExchange.name || o.sellExchange.id}</option>)}
              </select>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input aria-label="Pair" className={input} placeholder="Pair e.g. BTC/USDT" value={form.pair} onChange={(e) => setForm({ ...form, pair: e.target.value })} />
              <input aria-label="Amount" className={input} inputMode="decimal" placeholder="Amount (quote)" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              <input aria-label="Buy exchange" className={input} placeholder="Buy exchange" value={form.buy} onChange={(e) => setForm({ ...form, buy: e.target.value.toLowerCase() })} />
              <input aria-label="Sell exchange" className={input} placeholder="Sell exchange" value={form.sell} onChange={(e) => setForm({ ...form, sell: e.target.value.toLowerCase() })} />
            </div>
            <button disabled={busy || !form.pair || !form.buy || !form.sell || !(Number(form.amount) > 0)} onClick={review} className={`${btn} ${gold} w-full`}>{busy ? 'Checking…' : 'Review opportunity'}</button>
            <p className={sub}>The server runs every check. You confirm on the next screen. Nothing is traded automatically.</p>
          </div>
          <button disabled={busy || st.stopped} onClick={() => stop(true)} className={`${btn} w-full bg-rose-600 text-white flex items-center justify-center gap-2`}><Octagon size={16} /> Emergency stop</button>
        </>
      )}

      {view === 'review' && exec && <Review exec={exec} busy={busy} canConfirm={Boolean(confirmToken) && exec.state === 'READY'} onConfirm={confirm} onCancel={cancel} onRefresh={refresh} />}
      {view === 'execution' && exec && <Execution exec={exec} busy={busy} onReconcile={() => run(async () => setExec((await call(`/requests/${exec.id}/reconcile`, 'POST')).execution))} onStop={() => stop(true)} />}

      {view === 'history' && (
        <div className="space-y-2">
          <div className="flex justify-between items-center"><h2 className="font-bold text-sm">Execution history</h2><button aria-label="Refresh" onClick={load}><RefreshCw size={14} /></button></div>
          {(st?.history || []).length === 0 && <p className={sub}>No executions yet.</p>}
          {(st?.history || []).map((h) => (
            <button key={h.id} onClick={() => open(h)} className={`${card} w-full text-left`}>
              <div className="flex justify-between"><span className="font-bold text-sm">{h.pair}</span><span className={`text-xs font-bold ${STATE_COLOR[h.state] || ''}`}>{h.state}</span></div>
              <div className={sub}>{h.buyExchange} → {h.sellExchange} · {n(h.investmentQuote, 2)} {h.quote} · {h.mode} · {new Date(h.createdAt).toLocaleString()}</div>
              {h.report?.realisedProfitQuote != null && <div className="text-xs mt-1">Realised {n(h.report.realisedProfitQuote, 4)} {h.quote}</div>}
            </button>
          ))}
        </div>
      )}
      {view === 'connections' && st && <Connections st={st} call={call} reload={load} run={run} busy={busy} />}
      {view === 'settings' && st && <SettingsForm s={st.settings} flags={st.flags} call={call} reload={load} run={run} busy={busy} />}
    </div>
  );
};

const Row: React.FC<{ k: string; v: React.ReactNode; strong?: boolean }> = ({ k, v, strong }) => (
  <div className="flex justify-between gap-3 text-sm py-1"><span className="text-[color:var(--color-secondary-text)]">{k}</span><span className={strong ? 'font-bold' : ''}>{v}</span></div>
);

const Review: React.FC<{ exec: Exec; busy: boolean; canConfirm: boolean; onConfirm: () => void; onCancel: () => void; onRefresh: () => void }> = ({ exec, busy, canConfirm, onConfirm, onCancel, onRefresh }) => {
  const q = exec.qualification; const c = q?.calculation; const eligible = Boolean(q?.eligible);
  return (
    <div className="space-y-3">
      <div className={`${card} flex items-center gap-3`}>
        {eligible ? <CheckCircle2 className="text-emerald-500" /> : <XCircle className="text-rose-500" />}
        <div><div className="font-bold">{eligible ? 'Eligible to execute' : 'Not eligible'}</div><div className={sub}>{exec.pair} · {exec.buyExchange} → {exec.sellExchange} · {exec.mode}</div></div>
      </div>
      {!eligible && q && (
        <div className={`${card} border-rose-500/40`}><h3 className="font-bold text-sm mb-1 text-rose-500">Rejection reasons</h3>
          <ul className="space-y-1">{q.failed.map((f) => <li key={f.id} className="text-sm"><b>{f.label}:</b> {f.detail}</li>)}</ul></div>
      )}
      {c && (
        <div className={card}>
          <h3 className="font-bold text-sm mb-1">Calculation</h3>
          <Row k="Quantity" v={`${n(c.quantity, 8)} ${c.base}`} />
          <Row k={`Buy VWAP (${c.buy.exchange})`} v={`${n(c.buy.vwap, 6)} (best ${n(c.buy.bestPrice, 6)})`} />
          <Row k={`Sell VWAP (${c.sell.exchange})`} v={`${n(c.sell.vwap, 6)} (best ${n(c.sell.bestPrice, 6)})`} />
          <Row k="Order-book depth" v={`${n(c.buy.depthBase, 4)} / ${n(c.sell.depthBase, 4)} ${c.base}`} />
          <Row k="Requested / needed" v={`${n(exec.investmentQuote, 2)} / ${n(c.requiredCapitalQuote, 2)} ${c.quote}`} />
          <Row k="Available (buy side)" v={`${n(c.availableQuoteBuy, 2)} ${c.quote}`} />
          <Row k="Gross profit" v={`${n(c.grossProfitQuote, 4)} ${c.quote}`} />
          <Row k={`Buy fee ${n(c.buy.feePct, 3)}%${c.buy.feeKnown ? '' : ' (estimated)'}`} v={n(c.buy.feeQuote, 4)} />
          <Row k={`Sell fee ${n(c.sell.feePct, 3)}%${c.sell.feeKnown ? '' : ' (estimated)'}`} v={n(c.sell.feeQuote, 4)} />
          <Row k="Slippage (buy / sell)" v={`${n(c.buy.slippagePct, 3)}% / ${n(c.sell.slippagePct, 3)}%`} />
          <Row k="Other costs allowance" v={n(c.otherCostsQuote, 4)} />
          <Row strong k="Estimated net profit" v={`${n(c.netProfitQuote, 4)} ${c.quote}`} />
          <Row strong k="Estimated net ROI" v={`${n(c.netRoiPct, 3)}%`} />
          {q && <Row k="Data checked" v={new Date(q.evaluatedAt).toLocaleTimeString()} />}
          {c.notes.map((t, i) => <p key={i} className={`${sub} mt-1`}>{t}</p>)}
        </div>
      )}
      {q && (
        <div className={card}><h3 className="font-bold text-sm mb-1">Qualification checklist</h3>
          {[...q.passed, ...q.failed].map((k) => (
            <div key={k.id} className="flex gap-2 py-1 text-sm">{k.ok ? <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" /> : <XCircle size={16} className="text-rose-500 shrink-0 mt-0.5" />}<div><div className="font-semibold">{k.label}</div><div className={sub}>{k.detail}</div></div></div>
          ))}</div>
      )}
      {exec.mode === 'live' && eligible && <p className="text-xs text-rose-500 flex gap-1"><ShieldAlert size={14} /> Real money. Two market orders on two exchanges are not atomic: one can fill while the other fails.</p>}
      <div className="grid grid-cols-3 gap-2">
        <button disabled={busy} onClick={onCancel} className={`${btn} border border-[color:var(--color-border)]`}>Cancel</button>
        <button disabled={busy} onClick={onRefresh} className={`${btn} border border-[color:var(--color-border)]`}>Re-check</button>
        <button disabled={busy || !canConfirm} onClick={onConfirm} className={`${btn} ${gold}`}>{busy ? '…' : 'Confirm'}</button>
      </div>
    </div>
  );
};

const Execution: React.FC<{ exec: Exec; busy: boolean; onReconcile: () => void; onStop: () => void }> = ({ exec, busy, onReconcile, onStop }) => {
  const r = exec.report; const buy = exec.orders.find((o) => o.leg === 'buy'); const sell = exec.orders.find((o) => o.leg === 'sell');
  const active = ACTIVE.includes(exec.state);
  return (
    <div className="space-y-3">
      <div className={card}><div className="flex justify-between"><span className="font-bold">{exec.pair}</span><span className={`font-bold text-sm ${STATE_COLOR[exec.state] || ''}`}>{exec.state}</span></div>
        <div className={sub}>Ref {exec.id} · {exec.buyExchange} → {exec.sellExchange}</div>
        {exec.state === 'UNHEDGED' && <p className="text-sm text-rose-500 mt-2">One side did not complete, so you hold an unmatched position. This is NOT a completed arbitrage. Review the report and recovery events below.</p>}</div>
      <div className="grid grid-cols-2 gap-3">
        {[['Buy leg', buy], ['Sell leg', sell]].map(([label, o]) => { const x = o as Order | undefined; return (
          <div key={label as string} className={card}><div className={sub}>{label as string}</div><div className="font-bold text-sm">{x ? x.status : 'waiting'}</div>
            {x && <div className="text-xs mt-1 space-y-0.5"><div>Filled {n(x.filledQty, 8)} / {n(x.requestedQty, 8)}</div><div>Avg {n(x.avgPrice, 6)}</div><div className="break-all text-[color:var(--color-secondary-text)]">{x.exchangeOrderId || x.id}</div>{x.error && <div className="text-rose-500">{x.error}</div>}</div>}</div>); })}
      </div>
      {r && (
        <div className={card}><h3 className="font-bold text-sm mb-1">Execution report · {r.outcome}</h3>
          <Row k="Requested" v={`${n(r.requestedInvestmentQuote, 2)} ${exec.quote}`} />
          <Row k="Filled (buy / sell)" v={`${n(r.buyFilledQty, 8)} / ${n(r.sellFilledQty, 8)}`} />
          <Row k="Matched / unmatched" v={`${n(r.matchedQty, 8)} / ${n(r.unmatchedQty, 8)}`} />
          <Row k="Avg buy / sell price" v={`${n(r.avgBuyPrice, 6)} / ${n(r.avgSellPrice, 6)}`} />
          <Row k="Actual fees" v={`${n(r.actualFeesQuote, 4)} ${exec.quote}`} />
          <Row k="Estimated profit" v={n(r.estimatedNetProfitQuote, 4)} />
          <Row strong k="Realised profit" v={r.realisedProfitQuote == null ? 'Not determinable' : `${n(r.realisedProfitQuote, 4)} ${exec.quote}`} />
          <Row k="Realised ROI" v={r.realisedRoiPct == null ? '—' : `${n(r.realisedRoiPct, 3)}%`} />
          <Row k="Duration" v={`${n(r.durationMs / 1000, 1)}s`} />
          {r.notes.map((t, i) => <p key={i} className={`${sub} mt-1`}>{t}</p>)}</div>
      )}
      <div className={card}><h3 className="font-bold text-sm mb-1">Events</h3>
        <ul className="space-y-1 max-h-56 overflow-y-auto">{exec.events.map((e, i) => <li key={i} className="text-xs"><span className="text-[color:var(--color-secondary-text)]">{new Date(e.at).toLocaleTimeString()}</span> {e.message}</li>)}</ul></div>
      <div className="grid grid-cols-2 gap-2">
        <button disabled={busy} onClick={onReconcile} className={`${btn} border border-[color:var(--color-border)]`}>Reconcile</button>
        <button disabled={busy || !active} onClick={onStop} className={`${btn} bg-rose-600 text-white`}>Emergency stop</button>
      </div>
    </div>
  );
};

type Runner = (fn: () => Promise<void>) => Promise<void>;
const Connections: React.FC<{ st: State; call: (p: string, m?: string, b?: unknown) => Promise<any>; reload: () => void; run: Runner; busy: boolean }> = ({ st, call, reload, run, busy }) => {
  const [f, setF] = useState({ exchange: st.settings.allowedExchanges[0] || 'binance', apiKey: '', secret: '', password: '', attest: false });
  return (
    <div className="space-y-3">
      <div className={`${card} text-xs space-y-1`}><p className="font-semibold text-sm">Use a trade-only API key.</p>
        <p className={sub}>Turn OFF withdrawals on the exchange, and restrict the key to your server IP if the exchange allows it. Keys are encrypted before they are stored and are never shown again.</p>
        {!st.flags.vaultConfigured && <p className="text-rose-500">Secure storage is not set up (SCREENER_FAST_ENC_KEY). Keys cannot be saved yet.</p>}</div>
      {st.connections.map((c) => (
        <div key={c.exchange} className={card}><div className="flex items-center gap-2"><span className="font-bold capitalize">{c.exchange}</span><span className="text-xs">…{c.keyHint}</span>
          <span className={`ml-auto text-xs font-bold ${c.status === 'connected' ? 'text-emerald-500' : 'text-rose-500'}`}>{c.status}</span></div>
          <div className={sub}>{c.canTrade ? 'Can trade' : 'Cannot trade'} · {c.withdrawDisabled === true ? 'Withdrawals disabled ✓' : c.withdrawDisabled === false ? 'WITHDRAWALS ENABLED ✗' : c.withdrawAttested ? 'Withdrawals off (you confirmed)' : 'Withdrawal status unverified'}{c.lastError ? ` · ${c.lastError}` : ''}</div>
          <div className="flex gap-2 mt-2"><button disabled={busy} onClick={() => run(async () => { await call(`/connections/${c.exchange}/test`, 'POST'); reload(); })} className={`${btn} border border-[color:var(--color-border)] flex-1`}>Test</button>
            <button aria-label="Remove connection" disabled={busy} onClick={() => run(async () => { await call(`/connections/${c.exchange}`, 'DELETE'); reload(); })} className={`${btn} border border-rose-500/40 text-rose-500`}><Trash2 size={14} /></button></div></div>
      ))}
      <div className={`${card} space-y-2`}><h3 className="font-bold text-sm">Add exchange</h3>
        <select aria-label="Exchange" className={input} value={f.exchange} onChange={(e) => setF({ ...f, exchange: e.target.value })}>{['binance', 'bybit', 'okx', 'kucoin', 'gateio', 'mexc', 'bitget', 'kraken'].map((x) => <option key={x}>{x}</option>)}</select>
        <input aria-label="API key" className={input} autoComplete="off" placeholder="API key" value={f.apiKey} onChange={(e) => setF({ ...f, apiKey: e.target.value })} />
        <input aria-label="API secret" className={input} type="password" autoComplete="new-password" placeholder="API secret" value={f.secret} onChange={(e) => setF({ ...f, secret: e.target.value })} />
        <input aria-label="API passphrase" className={input} type="password" autoComplete="new-password" placeholder="Passphrase (only if the exchange uses one)" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <label className="flex gap-2 text-xs items-start"><input type="checkbox" checked={f.attest} onChange={(e) => setF({ ...f, attest: e.target.checked })} /><span>I confirm withdrawals are disabled on this key (needed only when the exchange cannot report it).</span></label>
        <button disabled={busy || !f.apiKey || !f.secret || !st.flags.vaultConfigured} onClick={() => run(async () => { await call('/connections', 'POST', { exchange: f.exchange, apiKey: f.apiKey, secret: f.secret, password: f.password || undefined, withdrawAttested: f.attest }); setF({ ...f, apiKey: '', secret: '', password: '' }); reload(); })} className={`${btn} ${gold} w-full`}>Save & test</button></div>
    </div>
  );
};

const SettingsForm: React.FC<{ s: Settings; flags: State['flags']; call: (p: string, m?: string, b?: unknown) => Promise<any>; reload: () => void; run: Runner; busy: boolean }> = ({ s, flags, call, reload, run, busy }) => {
  const [v, setV] = useState<Settings>(s);
  useEffect(() => setV(s), [s]);
  const num = (k: keyof Settings, label: string, step = '0.01') => (
    <label className="block text-xs"><span className={sub}>{label}</span><input className={input} type="number" step={step} value={v[k] as number} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} /></label>
  );
  return (
    <div className="space-y-3">
      <div className={`${card} grid grid-cols-2 gap-3`}>
        {num('minNetRoiPct', 'Min net ROI %')}{num('minNetProfitUsd', 'Min net profit $')}
        {num('maxInvestmentPerTradeUsd', 'Max per trade $')}{num('maxDailyCapitalUsd', 'Max daily capital $')}
        {num('maxDailyExecutions', 'Max trades / day', '1')}{num('maxSlippagePct', 'Max slippage %')}
        {num('maxDataAgeSec', 'Max data age (s)', '1')}{num('maxOpenExposureUsd', 'Max open exposure $')}
        <label className="block text-xs col-span-2"><span className={sub}>Allowed exchanges (comma separated)</span><input className={input} value={v.allowedExchanges.join(',')} onChange={(e) => setV({ ...v, allowedExchanges: e.target.value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) })} /></label>
        <label className="block text-xs col-span-2"><span className={sub}>Allowed pairs (comma separated, empty = any)</span><input className={input} value={v.allowedPairs.join(',')} onChange={(e) => setV({ ...v, allowedPairs: e.target.value.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) })} /></label>
        <label className="block text-xs"><span className={sub}>Risk policy</span><select className={input} value={v.riskPolicy} onChange={(e) => setV({ ...v, riskPolicy: e.target.value as Settings['riskPolicy'] })}><option value="strict">Strict (reject unknown fees)</option><option value="standard">Standard (conservative estimate)</option></select></label>
        <label className="block text-xs"><span className={sub}>If one leg fails</span><select className={input} value={v.recoveryPolicy} onChange={(e) => setV({ ...v, recoveryPolicy: e.target.value as Settings['recoveryPolicy'] })}><option value="hold_and_alert">Hold and alert me</option><option value="unwind_at_market">Unwind at market (limited loss)</option></select></label>
        {v.recoveryPolicy === 'unwind_at_market' && num('unwindMaxLossPct', 'Unwind max loss %')}
      </div>
      <div className={`${card} space-y-2`}>
        <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={v.liveEnabled} onChange={(e) => setV({ ...v, liveEnabled: e.target.checked })} /><span><b>Enable live (real-money) trading</b><br /><span className={sub}>Also requires the server switch. Server switch is currently <b>{flags.liveServerSwitch ? 'ON' : 'OFF'}</b>. Leave this off until you have tested in paper mode.</span></span></label>
      </div>
      <button disabled={busy} onClick={() => run(async () => { await call('/settings', 'PUT', v); reload(); })} className={`${btn} ${gold} w-full`}>Save settings</button>
    </div>
  );
};

export default ScreenerFastView;
