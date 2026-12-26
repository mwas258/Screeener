import React, { useEffect, useState } from 'react';

/** Home: the best opportunities that passed the Evaluation Engine right now (same numbers as the Screener's Live engine). */
const KEY = 'af.screener.settings.v1';
const money = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? '—' : `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`);

export default function VerifiedStrip({ token, onOpen, onUnauthorized }: { token: string; onOpen: () => void; onUnauthorized?: () => void }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stop = false; let t: any;
    const pull = async () => {
      if (document.hidden) return;
      let settings: any = {}; try { settings = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* defaults */ }
      try {
        const r = await fetch('/api/screener/view', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ settings, sort: 'quality' }) });
        if (r.status === 401) { onUnauthorized?.(); return; }
        const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'unavailable');
        if (!stop) { setData(d); setErr(null); }
      } catch (e: any) { if (!stop) setErr(e.message); }
    };
    const loop = async () => { await pull(); if (!stop) t = setTimeout(loop, 10000); };
    loop(); return () => { stop = true; clearTimeout(t); };
  }, [token, onUnauthorized]);
  const good = (data?.opportunities || []).filter((o: any) => o.state === 'QUALIFIED' || o.state === 'CONDITIONAL').slice(0, 3);
  return (
    <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-gold)]/40 rounded-3xl p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--color-gold-text)]">Verified now</span>
        <button onClick={onOpen} className="text-[10px] font-bold text-[color:var(--color-gold-text)]">Open Live engine →</button>
      </div>
      {err && <div className="text-[10px] text-[color:var(--color-secondary-text)]">Verification unavailable: {err}</div>}
      {!err && !data && <div className="text-[11px] text-[color:var(--color-secondary-text)]">Checking real order books…</div>}
      {data && good.length === 0 && <div className="text-[11px] text-[color:var(--color-secondary-text)]">Nothing passes the checks right now. The raw spreads below are before fees, slippage and depth, so most will not.</div>}
      {good.map((o: any) => (
        <button key={o.id} onClick={onOpen} className="w-full flex items-center justify-between gap-2 bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-2xl px-3 py-2 text-left">
          <div className="min-w-0"><div className="text-xs font-extrabold text-[color:var(--color-primary-text)]">{o.pair} <span className="text-[9px] font-black text-[color:var(--color-gold-text)]">{o.state}</span></div><div className="text-[10px] text-[color:var(--color-secondary-text)] truncate">{o.buyExchange} → {o.sellExchange}</div></div>
          <div className="text-right"><div className="text-xs font-mono font-bold text-[color:var(--color-positive-text)]">{money(o.netProfitUsd)}</div><div className="text-[9px] text-[color:var(--color-secondary-text)]">net · Q {o.quality?.score ?? 0}</div></div>
        </button>
      ))}
    </div>
  );
}
