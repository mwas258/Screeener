import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Alert, Switch } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../src/services/api';

type Mode = 'paper' | 'live';
type View_ = 'console' | 'review' | 'execution' | 'history' | 'exchanges' | 'settings';
const ACTIVE = ['CONFIRMED', 'EXECUTING', 'PARTIALLY_FILLED', 'RECONCILING', 'RECOVERY'];
const COLOR: Record<string, string> = { COMPLETED: 'text-emerald-400', HEDGED: 'text-emerald-400', READY: 'text-sky-400', REJECTED: 'text-rose-400', FAILED: 'text-rose-400', UNHEDGED: 'text-rose-400', RECOVERY: 'text-amber-400', CANCELLED: 'text-slate-400' };
const n = (x: any, d = 4) => (x == null || !Number.isFinite(Number(x)) ? '—' : Number(Number(x).toFixed(d)).toLocaleString(undefined, { maximumFractionDigits: d }));
const card = 'bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-3';
const field = 'bg-slate-950 border border-slate-800 rounded-xl px-3 py-3 text-white text-sm';
const gold = 'bg-[#FFC107]';

const Row = ({ k, v, bold }: { k: string; v: any; bold?: boolean }) => (
  <View className="flex-row justify-between py-1"><Text className="text-slate-400 text-xs flex-1">{k}</Text><Text className={`text-xs ${bold ? 'text-white font-bold' : 'text-slate-200'}`}>{v}</Text></View>
);
const Btn = ({ label, onPress, disabled, kind = 'ghost' }: { label: string; onPress: () => void; disabled?: boolean; kind?: 'gold' | 'ghost' | 'danger' }) => (
  <TouchableOpacity onPress={onPress} disabled={disabled} className={`flex-1 py-3 rounded-xl items-center ${kind === 'gold' ? gold : kind === 'danger' ? 'bg-rose-600' : 'border border-slate-700'} ${disabled ? 'opacity-50' : ''}`}>
    <Text className={`text-sm font-bold ${kind === 'gold' ? 'text-slate-900' : 'text-white'}`}>{label}</Text>
  </TouchableOpacity>
);

export default function FastScreen() {
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const isAdmin = (me?.user as any)?.role === 'admin';
  const [view, setView] = useState<View_>('console');
  const [mode, setMode] = useState<Mode>('paper');
  const [st, setSt] = useState<any>(null);
  const [exec, setExec] = useState<any>(null);
  const [token, setToken] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ pair: '', buy: '', sell: '', amount: '100' });
  const keyRef = useRef('');
  const { data: scan } = useQuery({ queryKey: ['fast_scan'], queryFn: () => api.getOpportunities({ sport: 'all' }), enabled: isAdmin });

  const load = useCallback(async () => {
    try { setSt(await api.fast(`/state?mode=${mode}`)); setErr(''); } catch (e: any) { setErr(e.message); }
  }, [mode]);
  useEffect(() => { if (isAdmin) load(); }, [load, isAdmin]);
  useEffect(() => {
    if (!exec || !ACTIVE.includes(exec.state)) return;
    const t = setInterval(async () => { try { setExec((await api.fast(`/executions/${exec.id}`)).execution); } catch { /* keep */ } }, 2500);
    return () => clearInterval(t);
  }, [exec]);

  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };

  if (me && !isAdmin) return <View className="flex-1 bg-slate-950 items-center justify-center p-6"><Text className="text-slate-300 text-center">Screener Fast is available to the account owner only.</Text></View>;

  const review = () => run(async () => {
    if (!keyRef.current) keyRef.current = `k${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
    const o = await api.fast('/requests', 'POST', { pair: form.pair.trim().toUpperCase(), buyExchange: form.buy, sellExchange: form.sell, investment: Number(form.amount), idempotencyKey: keyRef.current, mode });
    setExec(o.execution); setToken(o.confirmToken || ''); setView('review'); keyRef.current = '';
  });
  const confirm = () => Alert.alert(mode === 'live' ? 'Trade with REAL money?' : 'Run paper trade?', mode === 'live' ? 'Two orders on two exchanges are not atomic. One can fill while the other fails.' : 'No real money is used.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', style: mode === 'live' ? 'destructive' : 'default', onPress: () => run(async () => { const o = await api.fast(`/requests/${exec.id}/confirm`, 'POST', { token }); setExec(o.execution); setToken(''); setView('execution'); load(); }) },
  ]);
  const stop = (stopped: boolean) => run(async () => { await api.fast('/stop', 'POST', { stopped }); load(); });

  const tabs: [View_, string][] = [['console', 'Console'], ['history', 'History'], ['exchanges', 'Exchanges'], ['settings', 'Settings']];
  const opps: any[] = ((scan as any)?.opportunities || []).slice(0, 8);

  return (
    <ScrollView className="flex-1 bg-slate-950 px-4 pt-3" keyboardShouldPersistTaps="handled">
      <View className="flex-row items-center justify-between mb-3">
        <Text className="text-white text-lg font-extrabold">Screener Fast</Text>
        <View className={`px-2 py-1 rounded-lg ${mode === 'live' ? 'bg-rose-500/20' : 'bg-sky-500/20'}`}><Text className={`text-[10px] font-bold ${mode === 'live' ? 'text-rose-400' : 'text-sky-400'}`}>{mode === 'live' ? 'LIVE · REAL MONEY' : 'PAPER · NO REAL MONEY'}</Text></View>
      </View>
      {st?.stopped && (
        <View className="bg-rose-500/10 border border-rose-500/40 rounded-2xl p-3 mb-3 flex-row items-center">
          <Text className="text-rose-300 text-sm font-semibold flex-1">Emergency stop is ON. Nothing can execute.</Text>
          <TouchableOpacity onPress={() => stop(false)} className="px-3 py-2 border border-slate-600 rounded-xl"><Text className="text-white text-xs font-bold">Release</Text></TouchableOpacity>
        </View>
      )}
      {!!err && <View className="bg-rose-500/10 border border-rose-500/40 rounded-xl p-3 mb-3"><Text className="text-rose-300 text-sm">{err}</Text></View>}

      <View className="flex-row gap-1.5 mb-3">
        {tabs.map(([id, label]) => (
          <TouchableOpacity key={id} onPress={() => setView(id)} className={`flex-1 py-2 rounded-xl items-center border ${view === id ? `${gold} border-transparent` : 'border-slate-800'}`}>
            <Text className={`text-[11px] font-bold ${view === id ? 'text-slate-900' : 'text-slate-400'}`}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {view === 'console' && st && (
        <>
          <View className="flex-row gap-3">
            <View className={`${card} flex-1`}><Text className="text-slate-400 text-xs">Engine</Text><Text className="text-white font-bold">{st.stopped ? 'Stopped' : 'Ready'}</Text></View>
            <View className={`${card} flex-1`}><Text className="text-slate-400 text-xs">Today</Text><Text className="text-white font-bold">{st.daily.executions}/{st.settings.maxDailyExecutions}</Text><Text className="text-slate-500 text-[10px]">${n(st.daily.capitalUsd, 2)} of ${st.settings.maxDailyCapitalUsd}</Text></View>
          </View>
          <View className={card}>
            <View className="flex-row justify-between items-center mb-2">
              <Text className="text-white font-bold text-sm">Exchanges & balances</Text>
              <View className="flex-row gap-1">{(['paper', 'live'] as Mode[]).map((m) => <TouchableOpacity key={m} onPress={() => setMode(m)} className={`px-2.5 py-1 rounded-lg border ${mode === m ? `${gold} border-transparent` : 'border-slate-700'}`}><Text className={`text-[11px] font-bold ${mode === m ? 'text-slate-900' : 'text-slate-300'}`}>{m}</Text></TouchableOpacity>)}</View>
            </View>
            {st.settings.allowedExchanges.map((ex: string) => {
              const c = st.connections.find((x: any) => x.exchange === ex); const b = st.balances[ex];
              return <View key={ex} className="flex-row justify-between py-1"><Text className="text-white text-sm capitalize">{ex} <Text className="text-slate-500 text-[10px]">{mode === 'paper' ? 'paper' : c ? c.status : 'not connected'}</Text></Text><Text className="text-slate-400 text-xs">{b ? Object.entries(b).slice(0, 2).map(([k, v]) => `${n(v, 3)} ${k}`).join(' · ') : '—'}</Text></View>;
            })}
          </View>
          <View className={card}>
            <Text className="text-white font-bold text-sm mb-2">Select an opportunity</Text>
            {opps.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-2">
                {opps.map((o, i) => (
                  <TouchableOpacity key={i} onPress={() => setForm((f) => ({ ...f, pair: o.pair || f.pair, buy: String(o.buyExchange?.id || o.buyExchange?.name || '').toLowerCase(), sell: String(o.sellExchange?.id || o.sellExchange?.name || '').toLowerCase() }))} className="mr-2 px-3 py-2 rounded-xl border border-slate-700">
                    <Text className="text-white text-xs font-semibold">{o.pair}</Text><Text className="text-slate-400 text-[10px]">{o.buyExchange?.name} → {o.sellExchange?.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
            <View className="flex-row gap-2 mb-2">
              <TextInput className={`${field} flex-1`} placeholder="Pair e.g. BTC/USDT" placeholderTextColor="#707B8D" autoCapitalize="characters" value={form.pair} onChangeText={(v) => setForm({ ...form, pair: v })} />
              <TextInput className={`${field} w-28`} placeholder="Amount" placeholderTextColor="#707B8D" keyboardType="decimal-pad" value={form.amount} onChangeText={(v) => setForm({ ...form, amount: v })} />
            </View>
            <View className="flex-row gap-2 mb-3">
              <TextInput className={`${field} flex-1`} placeholder="Buy exchange" placeholderTextColor="#707B8D" autoCapitalize="none" value={form.buy} onChangeText={(v) => setForm({ ...form, buy: v.toLowerCase() })} />
              <TextInput className={`${field} flex-1`} placeholder="Sell exchange" placeholderTextColor="#707B8D" autoCapitalize="none" value={form.sell} onChangeText={(v) => setForm({ ...form, sell: v.toLowerCase() })} />
            </View>
            <Btn kind="gold" label={busy ? 'Checking…' : 'Review opportunity'} disabled={busy || !form.pair || !form.buy || !form.sell || !(Number(form.amount) > 0)} onPress={review} />
            <Text className="text-slate-500 text-[10px] mt-2">The server runs every check. You confirm on the next screen. Nothing trades automatically.</Text>
          </View>
          <View className="flex-row mb-8"><Btn kind="danger" label="Emergency stop" disabled={busy || st.stopped} onPress={() => stop(true)} /></View>
        </>
      )}

      {view === 'review' && exec && <ReviewView exec={exec} busy={busy} canConfirm={!!token && exec.state === 'READY'} onConfirm={confirm}
        onCancel={() => run(async () => { await api.fast(`/requests/${exec.id}/cancel`, 'POST'); setView('console'); load(); })}
        onRefresh={() => run(async () => { const o = await api.fast(`/requests/${exec.id}/refresh`, 'POST'); setExec(o.execution); setToken(o.confirmToken || ''); })} />}
      {view === 'execution' && exec && <ExecView exec={exec} busy={busy} onReconcile={() => run(async () => setExec((await api.fast(`/requests/${exec.id}/reconcile`, 'POST')).execution))} onStop={() => stop(true)} />}

      {view === 'history' && (
        <View className="mb-8">
          {(st?.history || []).length === 0 && <Text className="text-slate-500 text-sm">No executions yet.</Text>}
          {(st?.history || []).map((h: any) => (
            <TouchableOpacity key={h.id} className={card} onPress={() => run(async () => { const o = (await api.fast(`/executions/${h.id}`)).execution; setExec(o); setToken(''); setView(ACTIVE.includes(o.state) || o.report ? 'execution' : 'review'); })}>
              <View className="flex-row justify-between"><Text className="text-white font-bold text-sm">{h.pair}</Text><Text className={`text-xs font-bold ${COLOR[h.state] || 'text-slate-300'}`}>{h.state}</Text></View>
              <Text className="text-slate-400 text-[11px]">{h.buyExchange} → {h.sellExchange} · {n(h.investmentQuote, 2)} {h.quote} · {h.mode}</Text>
              {h.report?.realisedProfitQuote != null && <Text className="text-slate-300 text-xs mt-1">Realised {n(h.report.realisedProfitQuote)} {h.quote}</Text>}
            </TouchableOpacity>
          ))}
        </View>
      )}
      {view === 'exchanges' && st && <ExchangesView st={st} run={run} busy={busy} reload={load} />}
      {view === 'settings' && st && <SettingsView s={st.settings} flags={st.flags} run={run} busy={busy} reload={load} />}
    </ScrollView>
  );
}

function ReviewView({ exec, busy, canConfirm, onConfirm, onCancel, onRefresh }: any) {
  const q = exec.qualification; const c = q?.calculation; const ok = !!q?.eligible;
  return (
    <View className="mb-8">
      <View className={card}><Text className={`font-bold ${ok ? 'text-emerald-400' : 'text-rose-400'}`}>{ok ? '✓ Eligible to execute' : '✗ Not eligible'}</Text><Text className="text-slate-400 text-xs">{exec.pair} · {exec.buyExchange} → {exec.sellExchange} · {exec.mode}</Text></View>
      {!ok && q && <View className={`${card} border-rose-500/40`}><Text className="text-rose-400 font-bold text-sm mb-1">Rejection reasons</Text>{q.failed.map((f: any) => <Text key={f.id} className="text-slate-200 text-xs mb-1"><Text className="font-bold">{f.label}: </Text>{f.detail}</Text>)}</View>}
      {c && (
        <View className={card}>
          <Text className="text-white font-bold text-sm mb-1">Calculation</Text>
          <Row k="Quantity" v={`${n(c.quantity, 8)} ${c.base}`} />
          <Row k={`Buy VWAP (${c.buy.exchange})`} v={`${n(c.buy.vwap, 6)} (best ${n(c.buy.bestPrice, 6)})`} />
          <Row k={`Sell VWAP (${c.sell.exchange})`} v={`${n(c.sell.vwap, 6)} (best ${n(c.sell.bestPrice, 6)})`} />
          <Row k="Order-book depth" v={`${n(c.buy.depthBase, 3)} / ${n(c.sell.depthBase, 3)} ${c.base}`} />
          <Row k="Requested / needed" v={`${n(exec.investmentQuote, 2)} / ${n(c.requiredCapitalQuote, 2)} ${c.quote}`} />
          <Row k="Available (buy side)" v={`${n(c.availableQuoteBuy, 2)} ${c.quote}`} />
          <Row k="Gross profit" v={n(c.grossProfitQuote)} />
          <Row k={`Buy fee ${n(c.buy.feePct, 3)}%${c.buy.feeKnown ? '' : ' (est.)'}`} v={n(c.buy.feeQuote)} />
          <Row k={`Sell fee ${n(c.sell.feePct, 3)}%${c.sell.feeKnown ? '' : ' (est.)'}`} v={n(c.sell.feeQuote)} />
          <Row k="Slippage (buy / sell)" v={`${n(c.buy.slippagePct, 3)}% / ${n(c.sell.slippagePct, 3)}%`} />
          <Row k="Other costs allowance" v={n(c.otherCostsQuote)} />
          <Row bold k="Estimated net profit" v={`${n(c.netProfitQuote)} ${c.quote}`} />
          <Row bold k="Estimated net ROI" v={`${n(c.netRoiPct, 3)}%`} />
          <Row k="Data checked" v={new Date(q.evaluatedAt).toLocaleTimeString()} />
          {c.notes.map((t: string, i: number) => <Text key={i} className="text-slate-500 text-[10px] mt-1">{t}</Text>)}
        </View>
      )}
      {q && <View className={card}><Text className="text-white font-bold text-sm mb-1">Qualification checklist</Text>
        {[...q.passed, ...q.failed].map((k: any) => <View key={k.id} className="flex-row gap-2 py-1"><Text className={k.ok ? 'text-emerald-400' : 'text-rose-400'}>{k.ok ? '✓' : '✗'}</Text><View className="flex-1"><Text className="text-white text-xs font-semibold">{k.label}</Text><Text className="text-slate-500 text-[11px]">{k.detail}</Text></View></View>)}</View>}
      <View className="flex-row gap-2"><Btn label="Cancel" onPress={onCancel} disabled={busy} /><Btn label="Re-check" onPress={onRefresh} disabled={busy} /><Btn kind="gold" label="Confirm" onPress={onConfirm} disabled={busy || !canConfirm} /></View>
    </View>
  );
}

function ExecView({ exec, busy, onReconcile, onStop }: any) {
  const r = exec.report; const buy = exec.orders.find((o: any) => o.leg === 'buy'); const sell = exec.orders.find((o: any) => o.leg === 'sell');
  const leg = (label: string, o: any) => (
    <View className={`${card} flex-1`}><Text className="text-slate-400 text-xs">{label}</Text><Text className="text-white font-bold text-sm">{o ? o.status : 'waiting'}</Text>
      {o && <><Text className="text-slate-300 text-[11px]">Filled {n(o.filledQty, 8)} / {n(o.requestedQty, 8)}</Text><Text className="text-slate-300 text-[11px]">Avg {n(o.avgPrice, 6)}</Text><Text className="text-slate-500 text-[10px]">{o.exchangeOrderId || o.id}</Text>{!!o.error && <Text className="text-rose-400 text-[11px]">{o.error}</Text>}</>}</View>
  );
  return (
    <View className="mb-8">
      <View className={card}><View className="flex-row justify-between"><Text className="text-white font-bold">{exec.pair}</Text><Text className={`font-bold text-sm ${COLOR[exec.state] || 'text-slate-300'}`}>{exec.state}</Text></View><Text className="text-slate-500 text-[10px]">Ref {exec.id}</Text>
        {exec.state === 'UNHEDGED' && <Text className="text-rose-400 text-xs mt-2">One side did not complete, so you hold an unmatched position. This is NOT a completed arbitrage.</Text>}</View>
      <View className="flex-row gap-3">{leg('Buy leg', buy)}{leg('Sell leg', sell)}</View>
      {r && <View className={card}><Text className="text-white font-bold text-sm mb-1">Execution report · {r.outcome}</Text>
        <Row k="Requested" v={`${n(r.requestedInvestmentQuote, 2)} ${exec.quote}`} />
        <Row k="Filled (buy / sell)" v={`${n(r.buyFilledQty, 8)} / ${n(r.sellFilledQty, 8)}`} />
        <Row k="Matched / unmatched" v={`${n(r.matchedQty, 8)} / ${n(r.unmatchedQty, 8)}`} />
        <Row k="Avg buy / sell" v={`${n(r.avgBuyPrice, 6)} / ${n(r.avgSellPrice, 6)}`} />
        <Row k="Actual fees" v={n(r.actualFeesQuote)} /><Row k="Estimated profit" v={n(r.estimatedNetProfitQuote)} />
        <Row bold k="Realised profit" v={r.realisedProfitQuote == null ? 'Not determinable' : `${n(r.realisedProfitQuote)} ${exec.quote}`} />
        <Row k="Realised ROI" v={r.realisedRoiPct == null ? '—' : `${n(r.realisedRoiPct, 3)}%`} /><Row k="Duration" v={`${n(r.durationMs / 1000, 1)}s`} />
        {r.notes.map((t: string, i: number) => <Text key={i} className="text-slate-500 text-[10px] mt-1">{t}</Text>)}</View>}
      <View className={card}><Text className="text-white font-bold text-sm mb-1">Events</Text>{exec.events.map((e: any, i: number) => <Text key={i} className="text-slate-300 text-[11px] mb-0.5"><Text className="text-slate-500">{new Date(e.at).toLocaleTimeString()} </Text>{e.message}</Text>)}</View>
      <View className="flex-row gap-2"><Btn label="Reconcile" onPress={onReconcile} disabled={busy} /><Btn kind="danger" label="Emergency stop" onPress={onStop} disabled={busy || !ACTIVE.includes(exec.state)} /></View>
    </View>
  );
}

function ExchangesView({ st, run, busy, reload }: any) {
  const [f, setF] = useState({ exchange: st.settings.allowedExchanges[0] || 'binance', apiKey: '', secret: '', password: '', attest: false });
  return (
    <View className="mb-8">
      <View className={card}><Text className="text-white font-semibold text-sm">Use a trade-only API key.</Text><Text className="text-slate-400 text-xs mt-1">Turn OFF withdrawals on the exchange and restrict the key to your server IP if possible. Keys are encrypted before storage and never shown again.</Text>
        {!st.flags.vaultConfigured && <Text className="text-rose-400 text-xs mt-1">Secure storage is not set up (SCREENER_FAST_ENC_KEY). Keys cannot be saved yet.</Text>}</View>
      {st.connections.map((c: any) => (
        <View key={c.exchange} className={card}>
          <View className="flex-row justify-between"><Text className="text-white font-bold capitalize">{c.exchange} <Text className="text-slate-500 text-xs">…{c.keyHint}</Text></Text><Text className={`text-xs font-bold ${c.status === 'connected' ? 'text-emerald-400' : 'text-rose-400'}`}>{c.status}</Text></View>
          <Text className="text-slate-400 text-[11px] mt-1">{c.canTrade ? 'Can trade' : 'Cannot trade'} · {c.withdrawDisabled === true ? 'Withdrawals disabled ✓' : c.withdrawDisabled === false ? 'WITHDRAWALS ENABLED ✗' : c.withdrawAttested ? 'Withdrawals off (you confirmed)' : 'Withdrawal status unverified'}{c.lastError ? ` · ${c.lastError}` : ''}</Text>
          <View className="flex-row gap-2 mt-2"><Btn label="Test" disabled={busy} onPress={() => run(async () => { await api.fast(`/connections/${c.exchange}/test`, 'POST'); reload(); })} />
            <Btn kind="danger" label="Remove" disabled={busy} onPress={() => Alert.alert('Remove connection?', `Delete the saved ${c.exchange} key.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => run(async () => { await api.fast(`/connections/${c.exchange}`, 'DELETE'); reload(); }) }])} /></View>
        </View>
      ))}
      <View className={card}>
        <Text className="text-white font-bold text-sm mb-2">Add exchange</Text>
        <TextInput className={`${field} mb-2`} placeholder="Exchange id (binance, bybit, okx…)" placeholderTextColor="#707B8D" autoCapitalize="none" value={f.exchange} onChangeText={(v) => setF({ ...f, exchange: v.toLowerCase() })} />
        <TextInput className={`${field} mb-2`} placeholder="API key" placeholderTextColor="#707B8D" autoCapitalize="none" autoCorrect={false} value={f.apiKey} onChangeText={(v) => setF({ ...f, apiKey: v })} />
        <TextInput className={`${field} mb-2`} placeholder="API secret" placeholderTextColor="#707B8D" autoCapitalize="none" autoCorrect={false} secureTextEntry value={f.secret} onChangeText={(v) => setF({ ...f, secret: v })} />
        <TextInput className={`${field} mb-2`} placeholder="Passphrase (only if required)" placeholderTextColor="#707B8D" autoCapitalize="none" secureTextEntry value={f.password} onChangeText={(v) => setF({ ...f, password: v })} />
        <View className="flex-row items-center gap-2 mb-3"><Switch value={f.attest} onValueChange={(v) => setF({ ...f, attest: v })} /><Text className="text-slate-400 text-[11px] flex-1">I confirm withdrawals are disabled on this key (needed only if the exchange cannot report it).</Text></View>
        <Btn kind="gold" label="Save & test" disabled={busy || !f.apiKey || !f.secret || !st.flags.vaultConfigured} onPress={() => run(async () => { await api.fast('/connections', 'POST', { exchange: f.exchange, apiKey: f.apiKey, secret: f.secret, password: f.password || undefined, withdrawAttested: f.attest }); setF({ ...f, apiKey: '', secret: '', password: '' }); reload(); })} />
      </View>
    </View>
  );
}

function SettingsView({ s, flags, run, busy, reload }: any) {
  const [v, setV] = useState<any>({ ...s, allowedExchangesText: s.allowedExchanges.join(','), allowedPairsText: s.allowedPairs.join(',') });
  const num = (k: string, label: string) => (
    <View className="w-[48%]"><Text className="text-slate-400 text-[11px] mb-1">{label}</Text><TextInput className={field} keyboardType="decimal-pad" value={String(v[k])} onChangeText={(t) => setV({ ...v, [k]: t })} /></View>
  );
  const save = () => run(async () => {
    const body: any = { ...v, allowedExchanges: v.allowedExchangesText.split(',').map((x: string) => x.trim().toLowerCase()).filter(Boolean), allowedPairs: v.allowedPairsText.split(',').map((x: string) => x.trim().toUpperCase()).filter(Boolean) };
    delete body.allowedExchangesText; delete body.allowedPairsText;
    for (const k of ['minNetRoiPct', 'minNetProfitUsd', 'maxInvestmentPerTradeUsd', 'maxDailyCapitalUsd', 'maxDailyExecutions', 'maxSlippagePct', 'maxDataAgeSec', 'maxOpenExposureUsd', 'unwindMaxLossPct']) body[k] = Number(body[k]);
    await api.fast('/settings', 'PUT', body); reload();
  });
  const chip = (label: string, active: boolean, on: () => void) => <TouchableOpacity onPress={on} className={`px-3 py-2 rounded-xl border ${active ? `${gold} border-transparent` : 'border-slate-700'}`}><Text className={`text-xs font-bold ${active ? 'text-slate-900' : 'text-slate-300'}`}>{label}</Text></TouchableOpacity>;
  return (
    <View className="mb-8">
      <View className={`${card} flex-row flex-wrap justify-between gap-y-3`}>
        {num('minNetRoiPct', 'Min net ROI %')}{num('minNetProfitUsd', 'Min net profit $')}
        {num('maxInvestmentPerTradeUsd', 'Max per trade $')}{num('maxDailyCapitalUsd', 'Max daily capital $')}
        {num('maxDailyExecutions', 'Max trades / day')}{num('maxSlippagePct', 'Max slippage %')}
        {num('maxDataAgeSec', 'Max data age (s)')}{num('maxOpenExposureUsd', 'Max open exposure $')}
        <View className="w-full"><Text className="text-slate-400 text-[11px] mb-1">Allowed exchanges (comma separated)</Text><TextInput className={field} autoCapitalize="none" value={v.allowedExchangesText} onChangeText={(t) => setV({ ...v, allowedExchangesText: t })} /></View>
        <View className="w-full"><Text className="text-slate-400 text-[11px] mb-1">Allowed pairs (empty = any)</Text><TextInput className={field} autoCapitalize="characters" value={v.allowedPairsText} onChangeText={(t) => setV({ ...v, allowedPairsText: t })} /></View>
        <View className="w-full"><Text className="text-slate-400 text-[11px] mb-1">Risk policy</Text><View className="flex-row gap-2">{chip('Strict', v.riskPolicy === 'strict', () => setV({ ...v, riskPolicy: 'strict' }))}{chip('Standard', v.riskPolicy === 'standard', () => setV({ ...v, riskPolicy: 'standard' }))}</View></View>
        <View className="w-full"><Text className="text-slate-400 text-[11px] mb-1">If one leg fails</Text><View className="flex-row gap-2">{chip('Hold & alert', v.recoveryPolicy === 'hold_and_alert', () => setV({ ...v, recoveryPolicy: 'hold_and_alert' }))}{chip('Unwind at market', v.recoveryPolicy === 'unwind_at_market', () => setV({ ...v, recoveryPolicy: 'unwind_at_market' }))}</View></View>
        {v.recoveryPolicy === 'unwind_at_market' && num('unwindMaxLossPct', 'Unwind max loss %')}
      </View>
      <View className={`${card} flex-row items-center gap-3`}><Switch value={!!v.liveEnabled} onValueChange={(x) => setV({ ...v, liveEnabled: x })} /><View className="flex-1"><Text className="text-white text-sm font-bold">Enable live (real-money) trading</Text><Text className="text-slate-500 text-[11px]">Also needs the server switch, currently {flags.liveServerSwitch ? 'ON' : 'OFF'}. Leave off until tested in paper mode.</Text></View></View>
      <View className="flex-row"><Btn kind="gold" label="Save settings" onPress={save} disabled={busy} /></View>
    </View>
  );
}
