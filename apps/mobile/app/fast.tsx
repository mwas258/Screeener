import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Alert, Switch, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Zap, ChevronLeft, ChevronRight, CheckCircle2, XCircle, History as HistoryIcon, Link2, Settings as Cog, ShieldCheck, Wallet, TrendingUp, DollarSign, AlertTriangle, Clock } from 'lucide-react-native';
import { api } from '../src/services/api';
import { ExchangeLogo } from '../src/components/ExchangeLogo';

type Mode = 'paper' | 'live';
type Screen = 'console' | 'review' | 'execution' | 'result' | 'history' | 'exchanges' | 'settings' | 'emergency';
const ACTIVE = ['CONFIRMED', 'EXECUTING', 'PARTIALLY_FILLED', 'RECONCILING', 'RECOVERY'];
const PARTIAL = ['UNHEDGED', 'PARTIALLY_FILLED', 'RECOVERY'];
const SITE: Record<string, string> = { binance: 'binance.com', bybit: 'bybit.com', okx: 'okx.com', kucoin: 'kucoin.com', gateio: 'gate.io', mexc: 'mexc.com', bitget: 'bitget.com', kraken: 'kraken.com', lbank: 'lbank.com' };
const logo = (ex: string, size = 36) => <ExchangeLogo name={ex} websiteUrl={`https://${SITE[ex] || `${ex}.com`}`} size={size} />;

// Palette from the design mockup
const C = { bg: 'bg-[#0B0D10]', card: 'bg-[#15191E]', line: 'border-[#262E38]', green: 'bg-[#B6F23A]', field: 'bg-[#1D232A]' };
const card = `${C.card} border ${C.line} rounded-2xl p-4 mb-3`;
const field = `${C.field} border ${C.line} rounded-xl px-3 py-2.5 text-[#F4F6F8] text-sm`;
const n = (x: any, d = 2) => (x == null || !Number.isFinite(Number(x)) ? '—' : Number(x).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
const usd = (x: any, d = 2) => (x == null || !Number.isFinite(Number(x)) ? '—' : `$${n(x, d)}`);

const Row = ({ k, v, tone }: { k: string; v: any; tone?: 'pos' | 'neg' }) => (
  <View className="flex-row justify-between py-1.5"><Text className="text-[#C7CED6] text-[13px]">{k}</Text><Text className={`text-[13px] font-semibold ${tone === 'pos' ? 'text-[#35D07F]' : tone === 'neg' ? 'text-[#FF5C5C]' : 'text-[#F4F6F8]'}`}>{v}</Text></View>
);
const Btn = ({ label, onPress, disabled, kind = 'green', icon }: { label: string; onPress: () => void; disabled?: boolean; kind?: 'green' | 'outline' | 'red' | 'redOutline' | 'blue'; icon?: React.ReactNode }) => {
  const cls = kind === 'green' ? `${C.green}` : kind === 'red' ? 'bg-[#FF5C5C]' : kind === 'blue' ? 'bg-[#B6F23A]' : kind === 'redOutline' ? 'border border-[#FF5C5C]' : 'border border-[#B6F23A]/70';
  const txt = kind === 'green' || kind === 'blue' ? 'text-black' : kind === 'redOutline' ? 'text-[#FF5C5C]' : kind === 'outline' ? 'text-[#B6F23A]' : 'text-[#F4F6F8]';
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.85} className={`flex-row items-center justify-center gap-2 py-3.5 rounded-xl ${cls} ${disabled ? 'opacity-50' : ''}`}>
      {icon}<Text className={`text-[15px] font-bold ${txt}`}>{label}</Text>
    </TouchableOpacity>
  );
};
const Coin = ({ pair }: { pair: string }) => (
  <View className="w-11 h-11 rounded-full bg-[#F7931A] items-center justify-center"><Text className="text-[#F4F6F8] font-extrabold">{(pair.split('/')[0] || '?').slice(0, 1)}</Text></View>
);

export default function FastScreen() {
  const router = useRouter();
  const qp = useLocalSearchParams<Record<string, string>>();
  const insets = useSafeAreaInsets();
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const isAdmin = (me?.user as any)?.role === 'admin';
  const [screen, setScreen] = useState<Screen>('console');
  const [mode, setMode] = useState<Mode>('paper');
  const [st, setSt] = useState<any>(null);
  const [exec, setExec] = useState<any>(null);
  const [token, setToken] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(false);
  const [stopResult, setStopResult] = useState<any>(null);
  const [filter, setFilter] = useState<'all' | 'completed' | 'partial' | 'failed'>('all');
  const [form, setForm] = useState({ pair: '', buy: '', sell: '', amount: '100' });
  useEffect(() => { if (qp.pair && qp.buy && qp.sell) setForm((f) => ({ ...f, pair: String(qp.pair), buy: String(qp.buy).toLowerCase(), sell: String(qp.sell).toLowerCase(), amount: String(qp.amount || f.amount) })); }, [qp.pair, qp.buy, qp.sell, qp.amount]);
  const keyRef = useRef('');
  const { data: scan } = useQuery({ queryKey: ['fast_scan'], queryFn: () => api.getOpportunities({ sport: 'all' }), enabled: isAdmin });

  const load = useCallback(async () => { try { setSt(await api.fast(`/state?mode=${mode}`)); setErr(''); } catch (e: any) { setErr(e.message); } }, [mode]);
  useEffect(() => { if (isAdmin) load(); }, [load, isAdmin]);
  useEffect(() => {
    if (!exec || !ACTIVE.includes(exec.state)) return;
    const t = setInterval(async () => {
      try { const o = (await api.fast(`/executions/${exec.id}`)).execution; setExec(o); if (!ACTIVE.includes(o.state)) { setScreen('result'); load(); } } catch { /* keep last */ }
    }, 2500);
    return () => clearInterval(t);
  }, [exec, load]);

  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const back = () => { if (screen === 'console') router.back(); else if (screen === 'result' || screen === 'execution') { setScreen('console'); load(); } else setScreen('console'); };

  if (me && !isAdmin) return <View className={`flex-1 ${C.bg} items-center justify-center p-6`}><Text className="text-[#C7CED6] text-center">Screener Fast is available to the account owner only.</Text></View>;

  const review = () => run(async () => {
    if (!keyRef.current) keyRef.current = `k${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
    const o = await api.fast('/requests', 'POST', { pair: form.pair.trim().toUpperCase(), buyExchange: form.buy, sellExchange: form.sell, investment: Number(form.amount), idempotencyKey: keyRef.current, mode });
    setExec(o.execution); setToken(o.confirmToken || ''); setScreen('review'); keyRef.current = '';
  });
  const doConfirm = () => run(async () => { const o = await api.fast(`/requests/${exec.id}/confirm`, 'POST', { token }); setExec(o.execution); setToken(''); setScreen(ACTIVE.includes(o.execution.state) ? 'execution' : 'result'); load(); });
  const confirm = () => mode === 'live'
    ? Alert.alert('Trade with REAL money?', 'Two orders on two exchanges are not atomic. One can fill while the other fails.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Confirm', style: 'destructive', onPress: doConfirm }])
    : doConfirm();
  const stop = (stopped: boolean) => run(async () => { const r = await api.fast('/stop', 'POST', { stopped }); setStopResult(stopped ? r : null); await load(); setScreen(stopped ? 'emergency' : 'console'); });
  const changeAmount = (amount: number) => run(async () => {
    if (exec?.state === 'READY') { const o = await api.fast(`/requests/${exec.id}/amount`, 'POST', { investment: amount }); setExec(o.execution); setToken(o.confirmToken || ''); }
    else { keyRef.current = `k${Date.now()}${Math.random().toString(36).slice(2, 10)}`; const o = await api.fast('/requests', 'POST', { pair: exec.pair, buyExchange: exec.buyExchange, sellExchange: exec.sellExchange, investment: amount, idempotencyKey: keyRef.current, mode: exec.mode }); setExec(o.execution); setToken(o.confirmToken || ''); keyRef.current = ''; }
  });
  const openExec = (h: any) => run(async () => { const o = (await api.fast(`/executions/${h.id}`)).execution; setExec(o); setToken(''); setScreen(ACTIVE.includes(o.state) ? 'execution' : o.report ? 'result' : 'review'); });

  const titles: Record<Screen, string> = { console: 'Screeneri', review: 'Opportunity Review', execution: 'Executing Opportunity', result: 'Execution Result', history: 'Execution History', exchanges: 'Exchange Connections', settings: 'Execution Settings', emergency: 'Emergency Stop' };
  const isTab = ['console', 'history', 'exchanges', 'settings'].includes(screen);
  const tabs: [Screen, string, any][] = [['console', 'Fast', Zap], ['history', 'History', HistoryIcon], ['exchanges', 'Connections', Link2], ['settings', 'Settings', Cog]];

  return (
    <View className={`flex-1 ${C.bg}`} style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center justify-center px-4 py-3">
        <TouchableOpacity accessibilityLabel="Back" onPress={back} className="absolute left-3 p-2"><ChevronLeft color="#fff" size={22} /></TouchableOpacity>
        <Text className="text-[#F4F6F8] text-[17px] font-bold">{titles[screen]}</Text>
        {screen === 'console' && <View className={`absolute right-4 px-2 py-1 rounded-lg ${mode === 'live' ? 'bg-[#FF5C5C]/20' : 'bg-[#B6F23A]/20'}`}><Text className={`text-[10px] font-bold ${mode === 'live' ? 'text-[#FF5C5C]' : 'text-[#B6F23A]'}`}>{mode === 'live' ? 'LIVE' : 'PAPER'}</Text></View>}
      </View>

      <ScrollView className="flex-1 px-4" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
        {st?.stopped && (
          <View className="bg-[#FF5C5C]/10 border border-[#FF5C5C]/40 rounded-2xl p-3 mb-3 flex-row items-center">
            <Text className="text-[#FF5C5C] text-sm font-semibold flex-1">Emergency stop is ON. Nothing can execute.</Text>
            <TouchableOpacity onPress={() => stop(false)} className="px-3 py-2 border border-[#5A6573] rounded-xl"><Text className="text-[#F4F6F8] text-xs font-bold">Release</Text></TouchableOpacity>
          </View>
        )}
        {!!err && <View className="bg-[#FF5C5C]/10 border border-[#FF5C5C]/40 rounded-xl p-3 mb-3"><Text className="text-[#FF5C5C] text-sm">{err}</Text></View>}
        {!st && !!err && <TouchableOpacity onPress={load} className="bg-[#B6F23A] rounded-xl py-3 items-center mb-3" style={{ minHeight: 48 }}><Text className="text-[#0B0D10] font-extrabold">Try again</Text></TouchableOpacity>}

        {screen === 'console' && <Console st={st} mode={mode} setMode={setMode} exec={exec} form={form} setForm={setForm} scan={scan} busy={busy} onReview={review} onSettings={() => setScreen('settings')} onStop={() => setScreen('emergency')} />}
        {screen === 'review' && exec && <Review exec={exec} busy={busy} onAmount={changeAmount} canConfirm={!!token && exec.state === 'READY'} onConfirm={confirm}
          onCancel={() => run(async () => { await api.fast(`/requests/${exec.id}/cancel`, 'POST'); setScreen('console'); load(); })}
          onRefresh={() => run(async () => { const o = await api.fast(`/requests/${exec.id}/refresh`, 'POST'); setExec(o.execution); setToken(o.confirmToken || ''); })} />}
        {screen === 'execution' && exec && <Progress exec={exec} details={details} setDetails={setDetails} />}
        {screen === 'result' && exec && <Result exec={exec} busy={busy} details={details} setDetails={setDetails} onDone={() => { setScreen('console'); load(); }} onReconcile={() => run(async () => setExec((await api.fast(`/requests/${exec.id}/reconcile`, 'POST')).execution))} />}
        {screen === 'history' && <HistoryList items={st?.history || []} filter={filter} setFilter={setFilter} onOpen={openExec} />}
        {screen === 'exchanges' && st && <Exchanges st={st} mode={mode} run={run} busy={busy} reload={load} />}
        {screen === 'settings' && st && <SettingsPane s={st.settings} flags={st.flags} run={run} busy={busy} reload={load} onStop={() => setScreen('emergency')} />}
        {screen === 'emergency' && <Emergency stopped={!!st?.stopped} result={stopResult} busy={busy} onActivate={() => stop(true)} onRelease={() => stop(false)} onCancel={() => setScreen('console')} />}
      </ScrollView>

      {isTab && (
        <View className={`flex-row border-t ${C.line} ${C.card}`} style={{ paddingBottom: Math.max(insets.bottom, 6) }}>
          {tabs.map(([id, label, Icon]) => (
            <TouchableOpacity key={id} onPress={() => setScreen(id)} className="flex-1 items-center py-2.5">
              <Icon size={21} color={screen === id ? '#B6F23A' : '#8F9BA8'} />
              <Text className={`text-[11px] mt-1 ${screen === id ? 'text-[#B6F23A] font-bold' : 'text-[#8F9BA8]'}`}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

function Console({ st, mode, setMode, exec, form, setForm, scan, busy, onReview, onSettings, onStop }: any) {
  if (!st) return <Text className="text-[#8F9BA8] text-center mt-10 text-sm">Loading… if this stays here, read the red message above.</Text>;
  const connected = mode === 'paper' ? st.settings.allowedExchanges.length : st.connections.filter((c: any) => c.status === 'connected').length;
  const total = st.settings.allowedExchanges.length;
  const stable = ['USDT', 'USDC', 'USD', 'BUSD'];
  const bal = Object.values(st.balances as Record<string, Record<string, number> | null>).reduce((a, b) => a + (b ? stable.reduce((s, k) => s + (Number(b[k]) || 0), 0) : 0), 0);
  const calc = exec?.qualification?.calculation;
  const opps: any[] = ((scan as any)?.opportunities || []).slice(0, 8);
  const tile = (icon: React.ReactNode, label: string, value: string) => (
    <View className={`${card} flex-1 mb-0`}>{icon}<Text className="text-[#C7CED6] text-[12px] mt-2">{label}</Text><Text className="text-[#F4F6F8] text-xl font-extrabold">{value}</Text></View>
  );
  return (
    <View>
      <View className="bg-[#1D232A] border border-[#3C4A1E] rounded-2xl p-4 mb-3 flex-row items-center">
        <Zap color="#B6F23A" size={34} fill="#B6F23A" />
        <View className="flex-1 ml-3"><Text className="text-[#F4F6F8] text-xl font-extrabold">Screener Fast</Text><Text className="text-[#C7CED6] text-xs">Arbitrage execution console</Text></View>
        <View className={`px-2.5 py-1 rounded-lg ${st.stopped ? 'bg-[#FF5C5C]' : 'bg-[#B6F23A]'}`}><Text className="text-black text-[11px] font-extrabold">{st.stopped ? 'STOPPED' : 'READY'}</Text></View>
      </View>
      <View className="flex-row gap-3 mb-3">{tile(<ShieldCheck color="#B6F23A" size={20} />, 'Connected Exchanges', `${connected} / ${total}`)}{tile(<Wallet color="#60A5FA" size={20} />, 'Available Balance', usd(bal))}</View>
      <View className="flex-row gap-3 mb-3">{tile(<TrendingUp color="#B6F23A" size={20} />, 'Today Executed', String(st.daily.executions))}{tile(<DollarSign color="#B6F23A" size={20} />, 'Capital Allocated', usd(st.daily.capitalUsd))}</View>
      <View className="flex-row gap-3 mb-3">{tile(<DollarSign color={(st.daily.realisedUsd || 0) >= 0 ? '#35D07F' : '#FF5C5C'} size={20} />, "Today's Realised P&L", usd(st.daily.realisedUsd || 0))}{tile(<AlertTriangle color={st.attention ? '#FFB547' : '#8F9BA8'} size={20} />, 'Needs Attention', String(st.attention || 0))}</View>

      <View className={card}>
        <View className="flex-row justify-between items-center mb-2"><Text className="text-[#F4F6F8] font-bold text-[15px]">Selected Opportunity</Text>
          <View className="flex-row gap-1">{(['paper', 'live'] as Mode[]).map((m) => <TouchableOpacity key={m} onPress={() => setMode(m)} className={`px-2.5 py-1 rounded-lg ${mode === m ? 'bg-[#B6F23A]' : 'border border-[#323C48]'}`}><Text className={`text-[11px] font-bold ${mode === m ? 'text-black' : 'text-[#C7CED6]'}`}>{m}</Text></TouchableOpacity>)}</View></View>
        {opps.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
            {opps.map((o, i) => (
              <TouchableOpacity key={i} onPress={() => setForm((f: any) => ({ ...f, pair: o.pair || f.pair, buy: String(o.buyExchange?.id || o.buyExchange?.name || '').toLowerCase(), sell: String(o.sellExchange?.id || o.sellExchange?.name || '').toLowerCase() }))} className="mr-2 px-3 py-2 rounded-xl border border-[#323C48]">
                <Text className="text-[#F4F6F8] text-xs font-semibold">{o.pair}</Text><Text className="text-[#8F9BA8] text-[10px]">{o.buyExchange?.name} → {o.sellExchange?.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
        <View className="flex-row items-center mb-3">
          <Coin pair={form.pair || '?'} />
          <View className="ml-3 flex-1"><Text className="text-[#F4F6F8] text-lg font-extrabold">{form.pair || 'Choose a pair'}</Text><Text className="text-[#8F9BA8] text-[12px]">{form.buy && form.sell ? `Buy ${form.buy.toUpperCase()} → Sell ${form.sell.toUpperCase()}` : 'Pick from the scanner or type below'}</Text></View>
        </View>
        <View className="flex-row gap-2 mb-2">
          <TextInput className={`${field} flex-1`} placeholder="BTC/USDT" placeholderTextColor="#8F9BA8" autoCapitalize="characters" value={form.pair} onChangeText={(v) => setForm({ ...form, pair: v })} />
          <TextInput className={`${field} w-28`} placeholder="Amount" placeholderTextColor="#8F9BA8" keyboardType="decimal-pad" value={form.amount} onChangeText={(v) => setForm({ ...form, amount: v })} />
        </View>
        <View className="flex-row gap-2 mb-3">
          <TextInput className={`${field} flex-1`} placeholder="Buy exchange" placeholderTextColor="#8F9BA8" autoCapitalize="none" value={form.buy} onChangeText={(v) => setForm({ ...form, buy: v.toLowerCase() })} />
          <TextInput className={`${field} flex-1`} placeholder="Sell exchange" placeholderTextColor="#8F9BA8" autoCapitalize="none" value={form.sell} onChangeText={(v) => setForm({ ...form, sell: v.toLowerCase() })} />
        </View>
        <View className="flex-row gap-3 pt-3 border-t border-[#262E38]">
          <View className="flex-1"><Text className="text-[#8F9BA8] text-[12px]">Est. Net Profit</Text><Text className={`text-xl font-extrabold ${calc ? (calc.netProfitQuote > 0 ? 'text-[#35D07F]' : 'text-[#FF5C5C]') : 'text-[#6F7B88]'}`}>{calc ? usd(calc.netProfitQuote) : '—'}</Text></View>
          <View className="flex-1"><Text className="text-[#8F9BA8] text-[12px]">Est. ROI</Text><Text className={`text-xl font-extrabold ${calc ? (calc.netRoiPct > 0 ? 'text-[#35D07F]' : 'text-[#FF5C5C]') : 'text-[#6F7B88]'}`}>{calc ? `${n(calc.netRoiPct, 2)}%` : '—'}</Text></View>
        </View>
        <Text className="text-[#6F7B88] text-[10px] mt-1">Figures appear after the server reviews an opportunity.</Text>
      </View>

      <Btn label={busy ? 'Checking…' : 'Review Opportunity'} disabled={busy || !form.pair || !form.buy || !form.sell || !(Number(form.amount) > 0)} onPress={onReview} icon={<Zap size={17} color="#020617" />} />
      <TouchableOpacity onPress={onSettings} className={`${card} mt-3 flex-row items-center`}><Cog color="#60A5FA" size={18} /><Text className="text-[#F4F6F8] font-semibold flex-1 ml-3">Execution Settings</Text><ChevronRight color="#8F9BA8" size={18} /></TouchableOpacity>
      <Btn kind="redOutline" label="Emergency Stop" onPress={onStop} icon={<AlertTriangle size={16} color="#FF5C5C" />} />
    </View>
  );
}

function Review({ exec, busy, canConfirm, onConfirm, onCancel, onRefresh, onAmount }: any) {
  const [amt, setAmt] = useState(String(exec.investmentQuote));
  useEffect(() => setAmt(String(exec.investmentQuote)), [exec.id, exec.investmentQuote]);
  useEffect(() => {
    const v = Number(amt);
    if (!(v > 0) || v === exec.investmentQuote || exec.state === 'CONFIRMED') return;
    const t = setTimeout(() => onAmount(v), 900); // recalculates shortly after you stop typing
    return () => clearTimeout(t);
  }, [amt]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = exec.qualification; const c = q?.calculation; const ok = !!q?.eligible;
  const [base, quote] = String(exec.pair).split('/');
  const depthBuy = c ? c.buy.depthBase * c.buy.vwap : 0; const depthSell = c ? c.sell.depthBase * c.sell.vwap : 0; const maxD = Math.max(depthBuy, depthSell, 1);
  const short = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(0)}k` : `$${v.toFixed(0)}`);
  return (
    <View>
      <View className={`rounded-xl py-3 mb-3 flex-row items-center justify-center gap-2 border ${ok ? 'bg-[#35D07F]/10 border-[#35D07F]' : 'bg-[#FF5C5C]/10 border-[#FF5C5C]'}`}>
        {ok ? <CheckCircle2 color="#B6F23A" size={20} /> : <XCircle color="#FF5C5C" size={20} />}
        <Text className={`text-[17px] font-extrabold ${ok ? 'text-[#35D07F]' : 'text-[#FF5C5C]'}`}>{ok ? 'QUALIFIED' : 'NOT QUALIFIED'}</Text>
      </View>
      <View className={`${card} flex-row items-center`}><Coin pair={exec.pair} /><Text className="text-[#F4F6F8] text-2xl font-extrabold ml-3">{exec.pair}</Text><Text className="text-[#6F7B88] text-xs ml-auto">{exec.mode}</Text></View>
      <View className="flex-row gap-3 mb-3">
        {[['Buy on', exec.buyExchange], ['Sell on', exec.sellExchange]].map(([l, ex]) => (
          <View key={l} className={`${card} flex-1 mb-0`}><Text className="text-[#8F9BA8] text-[12px]">{l}</Text><View className="flex-row items-center gap-2 mt-1">{logo(ex, 28)}<Text className="text-[#F4F6F8] font-extrabold text-[15px] capitalize flex-1" numberOfLines={1}>{ex}</Text></View></View>
        ))}
      </View>
      {!ok && q && <View className={`${card} border-[#FF5C5C]/60`}><Text className="text-[#FF5C5C] font-bold text-sm mb-2">Rejection reasons</Text>{q.failed.map((f: any) => <Text key={f.id} className="text-[#E3E7EB] text-[13px] mb-1.5"><Text className="font-bold">{f.label}: </Text>{f.detail}</Text>)}</View>}
      {q?.evaluation && (
        <View className={card}>
          <Text className="text-[#F4F6F8] font-bold text-[14px] mb-1">Evaluation: <Text style={{ color: q.evaluation.verdict === 'FAVOURABLE' ? '#35D07F' : q.evaluation.verdict === 'CONDITIONAL' ? '#FFB547' : q.evaluation.verdict === 'NOT FAVOURABLE' ? '#FF5C5C' : '#8F9BA8' }}>{q.evaluation.verdict}</Text></Text>
          <Text className="text-[#E3E7EB] text-[12px] mb-1">{q.evaluation.reason}</Text>
          <Text className="text-[#8F9BA8] text-[11px]">Spread {n(q.evaluation.grossSpreadPct, 3)}% vs break-even {n(q.evaluation.breakEvenSpreadPct, 3)}% at this size · max profitable {q.evaluation.maxProfitableUsd != null ? usd(q.evaluation.maxProfitableUsd, 0) : 'none'} · optimal {q.evaluation.optimalUsd != null ? usd(q.evaluation.optimalUsd, 0) : 'none'} · recommended {q.evaluation.recommendedUsd != null ? usd(q.evaluation.recommendedUsd, 0) : 'none'}</Text>
          {q.evaluation.attention.map((p: any) => (
            <View key={p.id} className="mt-1.5"><Text className="text-[#F4F6F8] text-[12px] font-bold">{p.status} · {p.name}</Text><Text className="text-[#8F9BA8] text-[11px]">Actual {p.actual} · Required {p.required}</Text><Text className="text-[#8F9BA8] text-[11px]">{p.reason} {p.action}</Text></View>
          ))}
        </View>
      )}
      {c && (
        <>
          <View className="flex-row gap-3 mb-3">
            <View className={`${card} flex-1 mb-0`}><Text className="text-[#8F9BA8] text-[12px]">Buy VWAP</Text><Text className="text-[#F4F6F8] text-lg font-extrabold">{usd(c.buy.vwap, c.buy.vwap < 10 ? 5 : 2)}</Text></View>
            <View className={`${card} flex-1 mb-0`}><Text className="text-[#8F9BA8] text-[12px]">Sell VWAP</Text><Text className="text-[#F4F6F8] text-lg font-extrabold">{usd(c.sell.vwap, c.sell.vwap < 10 ? 5 : 2)}</Text></View>
          </View>
          <View className={card}>
            <Text className="text-[#F4F6F8] font-bold text-[14px] mb-2">Order Book Depth</Text>
            <View className="flex-row gap-3">
              {[[depthBuy, '#B6F23A'], [depthSell, '#B6F23A']].map(([d, col], i) => (
                <View key={i} className="flex-1"><View className="h-2 rounded-full bg-[#262E38] overflow-hidden"><View style={{ width: `${Math.max(4, ((d as number) / maxD) * 100)}%`, backgroundColor: col as string, height: 8 }} /></View><Text className="text-[#C7CED6] text-[12px] mt-1 text-right">{short(d as number)}</Text></View>
              ))}
            </View>
          </View>
          <View className={card}>
            <Text className="text-[#F4F6F8] font-bold text-[14px] mb-1">Profitability Calculation</Text>
            <Row k="Investment" v={usd(exec.investmentQuote)} />
            <Row k="Quantity" v={`${n(c.quantity, 6)} ${base}`} />
            <Row k="Gross Profit" v={usd(c.grossProfitQuote)} tone={c.grossProfitQuote > 0 ? 'pos' : 'neg'} />
            <Row k={`Buy Fees (${n(c.buy.feePct, 2)}%${c.buy.feeKnown ? '' : ' est.'})`} v={`-${usd(c.buy.feeQuote)}`} tone="neg" />
            <Row k={`Sell Fees (${n(c.sell.feePct, 2)}%${c.sell.feeKnown ? '' : ' est.'})`} v={`-${usd(c.sell.feeQuote)}`} tone="neg" />
            <Row k="Slippage Reserve" v={`-${usd(c.slippageCostQuote)}`} tone="neg" />
            {c.otherCostsQuote > 0 && <Row k="Other costs" v={`-${usd(c.otherCostsQuote)}`} tone="neg" />}
            <View className={`mt-2 rounded-xl p-3 border ${c.netProfitQuote > 0 ? 'border-[#35D07F]/60 bg-[#35D07F]/10' : 'border-[#FF5C5C]/60 bg-[#FF5C5C]/10'}`}>
              <Row k="Est. Net Profit" v={usd(c.netProfitQuote)} tone={c.netProfitQuote > 0 ? 'pos' : 'neg'} />
              <Row k="Est. Net ROI" v={`${n(c.netRoiPct, 3)}%`} tone={c.netProfitQuote > 0 ? 'pos' : 'neg'} />
            </View>
            <Row k="Needed / available" v={`${usd(c.requiredCapitalQuote)} / ${usd(c.availableQuoteBuy)}`} />
            <Row k="Data checked" v={new Date(q.evaluatedAt).toLocaleTimeString()} />
            {c.notes.map((t: string, i: number) => <Text key={i} className="text-[#6F7B88] text-[11px] mt-1">{t}</Text>)}
          </View>
        </>
      )}
      {q && (
        <View className={card}>
          {[...q.passed, ...q.failed].map((k: any) => (
            <View key={k.id} className="flex-row gap-2 py-1.5 items-start">
              {k.ok ? <CheckCircle2 size={18} color="#B6F23A" /> : <XCircle size={18} color="#FF5C5C" />}
              <View className="flex-1"><Text className="text-[#F4F6F8] text-[13px]">{k.label}</Text>{!k.ok && <Text className="text-[#FF5C5C] text-[11px]">{k.detail}</Text>}</View>
            </View>
          ))}
        </View>
      )}
      <View className={`${card} flex-row items-center justify-between`}><Text className="text-[#C7CED6] text-[13px]">Execute with:</Text><TextInput className={`${field} w-36 text-right font-bold`} keyboardType="decimal-pad" value={amt} onChangeText={setAmt} editable={!busy} /></View>
      <Text className="text-[#6F7B88] text-[11px] -mt-2 mb-3">Change the amount and every figure is recalculated.</Text>
      {exec.mode === 'live' && ok && <Text className="text-[#FF5C5C] text-[11px] mb-2">Real money. Two orders on two exchanges are not atomic: one can fill while the other fails.</Text>}
      <Btn label={busy ? 'Working…' : 'Confirm Execution'} onPress={onConfirm} disabled={busy || !canConfirm} />
      <View className="h-2" />
      <Btn kind="redOutline" label="Cancel" onPress={onCancel} disabled={busy} />
      <TouchableOpacity onPress={onRefresh} disabled={busy} className="py-3 items-center"><Text className="text-[#B6F23A] text-sm font-semibold">Re-check with fresh data</Text></TouchableOpacity>
    </View>
  );
}

function legStep(o: any, label: string) {
  if (!o) return { label, sub: 'Pending…', st: 'wait' as const };
  if (o.status === 'filled') return { label, sub: `Filled ${n(o.filledQty, 6)} @ ${n(o.avgPrice, 4)}`, st: 'done' as const };
  if (o.status === 'partial') return { label, sub: `Partial ${n(o.filledQty, 6)} / ${n(o.requestedQty, 6)}`, st: 'warn' as const };
  if (['rejected', 'cancelled', 'timeout', 'unknown'].includes(o.status)) return { label, sub: o.error || o.status, st: 'fail' as const };
  return { label, sub: 'Submitting order…', st: 'active' as const };
}
const Dot = ({ st }: { st: 'done' | 'active' | 'wait' | 'warn' | 'fail' }) => (
  <View className={`w-7 h-7 rounded-full items-center justify-center border-2 ${st === 'done' ? 'bg-[#35D07F] border-[#35D07F]' : st === 'active' ? 'border-[#FFB547]' : st === 'warn' ? 'border-[#FFB547] bg-[#FFB547]/20' : st === 'fail' ? 'bg-[#FF5C5C] border-[#FF5C5C]' : 'border-[#4A5563]'}`}>
    {st === 'done' ? <CheckCircle2 size={16} color="#020617" /> : st === 'fail' ? <XCircle size={16} color="#fff" /> : st === 'active' ? <ActivityIndicator size="small" color="#FFB547" /> : null}
  </View>
);

function Progress({ exec, details, setDetails }: any) {
  const buy = exec.orders.find((o: any) => o.leg === 'buy'); const sell = exec.orders.find((o: any) => o.leg === 'sell');
  const steps = [
    { label: 'Pre-trade Validation', sub: 'Passed', st: 'done' as const },
    legStep(buy, 'Buy Leg'), legStep(sell, 'Sell Leg'),
    { label: 'Reconciliation', sub: exec.state === 'RECONCILING' ? 'Checking fills…' : 'Awaiting fills…', st: exec.state === 'RECONCILING' ? ('active' as const) : ('wait' as const) },
  ];
  return (
    <View>
      <View className="rounded-xl py-3 mb-3 flex-row items-center justify-center gap-2 border border-[#FFB547] bg-[#FFB547]/10"><ActivityIndicator color="#FFB547" /><Text className="text-[#FFB547] text-[17px] font-extrabold">IN PROGRESS</Text></View>
      <View className={`${card} flex-row items-center`}><Coin pair={exec.pair} /><View className="ml-3"><Text className="text-[#F4F6F8] text-xl font-extrabold">{exec.pair}</Text><Text className="text-[#8F9BA8] text-[12px] capitalize">{exec.buyExchange} → {exec.sellExchange}</Text></View></View>
      <View className="px-1 mb-3">
        {steps.map((s, i) => (
          <View key={s.label} className="flex-row">
            <View className="items-center mr-4"><Dot st={s.st} />{i < steps.length - 1 && <View className={`w-0.5 flex-1 min-h-[28px] ${s.st === 'done' ? 'bg-[#35D07F]' : 'bg-[#3A4452]'}`} />}</View>
            <View className="pb-5 flex-1"><Text className="text-[#F4F6F8] text-[15px] font-bold">{s.label}</Text><Text className={`text-[13px] ${s.st === 'done' ? 'text-[#35D07F]' : s.st === 'fail' ? 'text-[#FF5C5C]' : s.st === 'warn' ? 'text-[#FFB547]' : 'text-[#8F9BA8]'}`}>{s.sub}</Text></View>
          </View>
        ))}
      </View>
      <View className={`${card} items-center`}><Text className="text-[#8F9BA8] text-[12px]">Execution Reference</Text><Text className="text-[#F4F6F8] text-xl font-extrabold">{exec.id}</Text></View>
      <Btn kind="outline" label={details ? 'Hide Details' : 'View Details'} onPress={() => setDetails(!details)} />
      {details && <Detail exec={exec} />}
    </View>
  );
}

function Detail({ exec }: any) {
  return (
    <View className="mt-3">
      {exec.orders.map((o: any) => (
        <View key={o.id} className={card}><Text className="text-[#F4F6F8] font-bold text-[13px] capitalize">{o.leg} · {o.exchange} · {o.status}</Text>
          <Text className="text-[#C7CED6] text-[12px]">Filled {n(o.filledQty, 8)} / {n(o.requestedQty, 8)} · avg {n(o.avgPrice, 6)}</Text>
          <Text className="text-[#6F7B88] text-[11px]">Order ID {o.exchangeOrderId || o.id}</Text>{!!o.error && <Text className="text-[#FF5C5C] text-[12px]">{o.error}</Text>}</View>
      ))}
      <View className={card}><Text className="text-[#F4F6F8] font-bold text-[13px] mb-1">Events</Text>{exec.events.map((e: any, i: number) => <Text key={i} className="text-[#C7CED6] text-[11px] mb-0.5"><Text className="text-[#6F7B88]">{new Date(e.at).toLocaleTimeString()} </Text>{e.message}</Text>)}</View>
    </View>
  );
}

function Result({ exec, busy, details, setDetails, onDone, onReconcile }: any) {
  const r = exec.report; const s = exec.state;
  const good = s === 'COMPLETED'; const bad = s === 'UNHEDGED' || s === 'FAILED' || s === 'RECOVERY';
  const tone = good ? '#B6F23A' : bad ? '#FF5C5C' : '#94A3B8';
  const head = good ? 'Execution Completed' : s === 'UNHEDGED' ? 'Unhedged Position' : s === 'FAILED' ? 'Execution Failed' : s === 'CANCELLED' ? 'Cancelled' : s;
  const subline = good ? 'Successful Arbitrage' : s === 'UNHEDGED' ? 'NOT a completed arbitrage: one side is unmatched' : r?.notes?.[0] || '';
  return (
    <View>
      <View className="items-center my-4">
        <View style={{ borderColor: tone }} className="w-24 h-24 rounded-full border-4 items-center justify-center">{good ? <CheckCircle2 size={52} color={tone} /> : bad ? <XCircle size={52} color={tone} /> : <Clock size={48} color={tone} />}</View>
        <Text className="text-[#F4F6F8] text-2xl font-extrabold mt-3">{head}</Text>
        {!!subline && <Text style={{ color: tone }} className="text-[13px] mt-0.5 text-center">{subline}</Text>}
      </View>
      {r && (
        <>
          <View className={`rounded-2xl p-4 mb-3 border items-center ${r.realisedProfitQuote != null && r.realisedProfitQuote > 0 ? 'border-[#35D07F] bg-[#35D07F]/10' : 'border-[#262E38] bg-[#15191E]'}`}>
            <Text className="text-[#E3E7EB] text-[14px] font-semibold">Realised Net Profit</Text>
            <Text className={`text-[34px] font-extrabold ${r.realisedProfitQuote == null ? 'text-[#8F9BA8]' : r.realisedProfitQuote >= 0 ? 'text-[#35D07F]' : 'text-[#FF5C5C]'}`}>{r.realisedProfitQuote == null ? 'Not determinable' : `${r.realisedProfitQuote >= 0 ? '+' : ''}${usd(r.realisedProfitQuote)}`}</Text>
            {r.realisedRoiPct != null && <Text className={r.realisedRoiPct >= 0 ? 'text-[#35D07F]' : 'text-[#FF5C5C]'}>{r.realisedRoiPct >= 0 ? '+' : ''}{n(r.realisedRoiPct, 3)}%</Text>}
          </View>
          <View className={card}>
            <Row k="Requested Amount" v={usd(r.requestedInvestmentQuote)} />
            <Row k="Filled Amount" v={usd(r.buyFilledQty * r.avgBuyPrice)} />
            <Row k="Matched / Unmatched" v={`${n(r.matchedQty, 6)} / ${n(r.unmatchedQty, 6)}`} tone={r.unmatchedQty > 0 ? 'neg' : undefined} />
            <Row k="Avg Buy Price" v={usd(r.avgBuyPrice, r.avgBuyPrice < 10 ? 5 : 2)} />
            <Row k="Avg Sell Price" v={usd(r.avgSellPrice, r.avgSellPrice < 10 ? 5 : 2)} />
            <Row k="Fees" v={usd(r.actualFeesQuote)} />
            <Row k="Estimated vs realised" v={`${usd(r.estimatedNetProfitQuote)} / ${r.realisedProfitQuote == null ? '—' : usd(r.realisedProfitQuote)}`} />
            <Row k="Execution Time" v={`${n(r.durationMs / 1000, 2)} sec`} />
            {(r.notes || []).map((t: string, i: number) => <Text key={i} className="text-[#6F7B88] text-[11px] mt-1">{t}</Text>)}
          </View>
        </>
      )}
      <Btn label="Done" onPress={onDone} />
      <View className="h-2" />
      <Btn kind="outline" label={details ? 'Hide Report' : 'View Report'} onPress={() => setDetails(!details)} />
      {details && <Detail exec={exec} />}
      {(s === 'UNHEDGED' || s === 'RECONCILING') && <View className="mt-3"><Btn kind="outline" label="Reconcile with exchanges" onPress={onReconcile} disabled={busy} /></View>}
    </View>
  );
}

function ago(iso: string) { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; }
function HistoryList({ items, filter, setFilter, onOpen }: any) {
  const shown = items.filter((h: any) => filter === 'all' || (filter === 'completed' && h.state === 'COMPLETED') || (filter === 'partial' && ['PARTIALLY_FILLED', 'HEDGED'].includes(h.state)) || (filter === 'failed' && ['FAILED', 'REJECTED'].includes(h.state)) || (filter === 'cancelled' && h.state === 'CANCELLED') || (filter === 'unhedged' && h.state === 'UNHEDGED') || (filter === 'recovery' && h.state === 'RECOVERY'));
  return (
    <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
        {(['all', 'completed', 'partial', 'failed', 'cancelled', 'unhedged', 'recovery'] as const).map((f) => <TouchableOpacity key={f} onPress={() => setFilter(f)} className={`mr-2 px-4 py-2 rounded-xl items-center border ${filter === f ? 'bg-[#B6F23A] border-[#B6F23A]' : `${C.card} ${C.line}`}`}><Text className={`text-[12px] font-bold capitalize ${filter === f ? 'text-black' : 'text-[#C7CED6]'}`}>{f}</Text></TouchableOpacity>)}
      </ScrollView>
      {shown.length === 0 && <Text className="text-[#6F7B88] text-sm text-center mt-6">No executions here yet.</Text>}
      {shown.map((h: any) => {
        const good = h.state === 'COMPLETED'; const part = PARTIAL.includes(h.state); const roi = h.report?.realisedRoiPct; const col = good ? 'text-[#35D07F]' : part ? 'text-[#FFB547]' : 'text-[#FF5C5C]';
        const pnl = h.report?.realisedProfitQuote;
        return (
          <TouchableOpacity key={h.id} onPress={() => onOpen(h)} className={`${card} flex-row items-center`}>
            {good ? <CheckCircle2 color="#B6F23A" size={26} /> : part ? <Clock color="#FFB547" size={26} /> : <XCircle color="#FF5C5C" size={26} />}
            <View className="flex-1 ml-3"><View className="flex-row justify-between"><Text className={`font-extrabold text-[15px] ${col}`}>{good ? 'Completed' : h.state === 'UNHEDGED' ? 'Unhedged' : h.state === 'RECOVERY' ? 'Recovery' : part ? 'Partial' : h.state === 'REJECTED' ? 'Rejected' : h.state === 'CANCELLED' ? 'Cancelled' : 'Failed'}</Text><Text className="text-[#8F9BA8] text-[12px]">{ago(h.createdAt)}</Text></View>
              <Text className="text-[#C7CED6] text-[12px] capitalize">{h.pair} · {h.buyExchange} → {h.sellExchange}</Text>
              <View className="flex-row justify-between mt-0.5"><Text className="text-[#F4F6F8] text-[13px] font-semibold">{usd(h.investmentQuote)}</Text><Text className={`text-[13px] font-bold ${pnl == null ? 'text-[#6F7B88]' : pnl >= 0 ? 'text-[#35D07F]' : 'text-[#FF5C5C]'}`}>{pnl == null ? h.mode : `${pnl >= 0 ? '+' : ''}${usd(pnl)}${roi != null ? ` (${roi >= 0 ? '+' : ''}${n(roi, 2)}%)` : ''}`}</Text></View></View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Exchanges({ st, mode, run, busy, reload }: any) {
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ exchange: st.settings.allowedExchanges[0] || 'binance', apiKey: '', secret: '', password: '', attest: false });
  const online = st.connections.filter((c: any) => c.status === 'connected').length;
  return (
    <View>
      <View className={`rounded-xl p-3 mb-3 flex-row items-center gap-2 border ${mode === 'paper' || (st.connections.length && online === st.connections.length) ? 'bg-[#35D07F]/10 border-[#35D07F]' : 'bg-[#FFB547]/10 border-[#FFB547]'}`}>
        <CheckCircle2 size={20} color={mode === 'paper' || (st.connections.length && online === st.connections.length) ? '#B6F23A' : '#FFB547'} />
        <Text className="text-[#F4F6F8] font-bold text-[14px]">{mode === 'paper' ? 'Paper mode: simulated exchanges' : st.connections.length === 0 ? 'No exchanges connected' : online === st.connections.length ? 'All systems online' : `${online} of ${st.connections.length} online`}</Text>
      </View>
      {st.connections.map((c: any) => (
        <View key={c.exchange} className={card}>
          <View className="flex-row items-center">{logo(c.exchange, 38)}<View className="flex-1 ml-3"><Text className="text-[#F4F6F8] font-extrabold text-[16px] capitalize">{c.exchange}</Text>
            <Text className={`text-[12px] ${c.status === 'connected' ? 'text-[#35D07F]' : 'text-[#FF5C5C]'}`}>{c.status === 'connected' ? 'Connected' : c.status} · …{c.keyHint}</Text></View></View>
          <Text className="text-[#8F9BA8] text-[11px] mt-2">{c.canTrade ? 'Can trade' : 'Cannot trade'} · {c.withdrawDisabled === true ? 'Withdrawals disabled ✓' : c.withdrawDisabled === false ? 'WITHDRAWALS ENABLED ✗' : c.withdrawAttested ? 'Withdrawals off (you confirmed)' : 'Withdrawal status unverified'}{c.lastCheckedAt ? ` · checked ${ago(c.lastCheckedAt)}` : ''}{c.lastError ? ` · ${c.lastError}` : ''}</Text>
          <View className="flex-row gap-2 mt-3"><View className="flex-1"><Btn kind="outline" label={c.status === 'connected' ? 'Test' : 'Reconnect'} disabled={busy} onPress={() => run(async () => { await api.fast(`/connections/${c.exchange}/test`, 'POST'); reload(); })} /></View>
            <View className="flex-1"><Btn kind="redOutline" label="Disconnect" disabled={busy} onPress={() => Alert.alert('Remove connection?', `Delete the saved ${c.exchange} key.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => run(async () => { await api.fast(`/connections/${c.exchange}`, 'DELETE'); reload(); }) }])} /></View></View>
        </View>
      ))}
      {!adding ? <Btn kind="outline" label="Manage Connections" onPress={() => setAdding(true)} /> : (
        <View className={card}>
          <Text className="text-[#F4F6F8] font-bold text-sm mb-1">Add exchange</Text>
          <Text className="text-[#8F9BA8] text-[11px] mb-2">Use a trade-only API key with withdrawals OFF, restricted to your server IP if possible. Keys are encrypted and never shown again.</Text>
          {!st.flags.vaultConfigured && <Text className="text-[#FF5C5C] text-[11px] mb-2">Secure storage is not set up (SCREENER_FAST_ENC_KEY). Keys cannot be saved yet.</Text>}
          <TextInput className={`${field} mb-2`} placeholder="Exchange id (binance, mexc, okx…)" placeholderTextColor="#8F9BA8" autoCapitalize="none" value={f.exchange} onChangeText={(v) => setF({ ...f, exchange: v.toLowerCase() })} />
          <TextInput className={`${field} mb-2`} placeholder="API key" placeholderTextColor="#8F9BA8" autoCapitalize="none" autoCorrect={false} value={f.apiKey} onChangeText={(v) => setF({ ...f, apiKey: v })} />
          <TextInput className={`${field} mb-2`} placeholder="API secret" placeholderTextColor="#8F9BA8" autoCapitalize="none" autoCorrect={false} secureTextEntry value={f.secret} onChangeText={(v) => setF({ ...f, secret: v })} />
          <TextInput className={`${field} mb-2`} placeholder="Passphrase (only if required)" placeholderTextColor="#8F9BA8" autoCapitalize="none" secureTextEntry value={f.password} onChangeText={(v) => setF({ ...f, password: v })} />
          <View className="flex-row items-center gap-2 mb-3"><Switch value={f.attest} onValueChange={(v) => setF({ ...f, attest: v })} /><Text className="text-[#8F9BA8] text-[11px] flex-1">I confirm withdrawals are disabled on this key (needed only if the exchange cannot report it).</Text></View>
          <Btn label="Save & test" disabled={busy || !f.apiKey || !f.secret || !st.flags.vaultConfigured} onPress={() => run(async () => { await api.fast('/connections', 'POST', { exchange: f.exchange, apiKey: f.apiKey, secret: f.secret, password: f.password || undefined, withdrawAttested: f.attest }); setF({ ...f, apiKey: '', secret: '', password: '' }); setAdding(false); reload(); })} />
        </View>
      )}
    </View>
  );
}

const EXCHANGE_OPTIONS = ['binance', 'bybit', 'okx', 'kucoin', 'gateio', 'mexc', 'bitget', 'htx', 'kraken', 'coinbase', 'cryptocom', 'bingx', 'bitmart', 'lbank'];

function SettingsPane({ s, flags, run, busy, reload, onStop }: any) {
  const [v, setV] = useState<any>({ ...s, exSel: [...s.allowedExchanges], pairText: s.allowedPairs.join(',') });
  const num = (k: string, label: string) => (
    <View className="flex-row items-center justify-between py-2 border-b border-[#262E38]"><Text className="text-[#E3E7EB] text-[14px] flex-1">{label}</Text><TextInput className={`${field} w-24 text-right`} keyboardType="decimal-pad" value={String(v[k])} onChangeText={(t) => setV({ ...v, [k]: t })} /></View>
  );
  const save = () => run(async () => {
    const body: any = { ...v, allowedExchanges: v.exSel, allowedPairs: v.pairText.split(',').map((x: string) => x.trim().toUpperCase()).filter(Boolean) };
    delete body.exSel; delete body.pairText;
    for (const k of ['minNetRoiPct', 'minNetProfitUsd', 'maxInvestmentPerTradeUsd', 'maxDailyCapitalUsd', 'maxDailyExecutions', 'maxDailyLossUsd', 'maxSlippagePct', 'maxDataAgeSec', 'maxOpenExposureUsd', 'unwindMaxLossPct', 'paperQuoteBalanceUsd']) body[k] = Number(body[k]);
    await api.fast('/settings', 'PUT', body); reload();
  });
  const chip = (label: string, active: boolean, on: () => void) => <TouchableOpacity onPress={on} className={`px-3 py-2 rounded-xl border ${active ? 'bg-[#B6F23A] border-[#B6F23A]' : 'border-[#323C48]'}`}><Text className={`text-xs font-bold ${active ? 'text-black' : 'text-[#C7CED6]'}`}>{label}</Text></TouchableOpacity>;
  return (
    <View>
      <View className={card}><Text className="text-[#F4F6F8] font-bold text-[15px] mb-1">Profitability Thresholds</Text>{num('minNetRoiPct', 'Minimum Net ROI (%)')}{num('minNetProfitUsd', 'Minimum Net Profit (USD)')}</View>
      <View className={card}><Text className="text-[#F4F6F8] font-bold text-[15px] mb-1">Capital Limits</Text>{num('maxInvestmentPerTradeUsd', 'Max per Trade (USD)')}{num('maxDailyCapitalUsd', 'Daily Capital Limit (USD)')}{num('maxDailyExecutions', 'Max Executions Per Day')}{num('maxDailyLossUsd', 'Max Daily Loss (USD)')}{num('maxOpenExposureUsd', 'Max Open Exposure (USD)')}</View>
      <View className={card}><Text className="text-[#F4F6F8] font-bold text-[15px] mb-1">Market Safety</Text>{num('maxSlippagePct', 'Maximum Slippage (%)')}{num('maxDataAgeSec', 'Max Data Age (seconds)')}</View>
      <View className={card}>
        <Text className="text-[#F4F6F8] font-bold text-[15px] mb-2">Risk Policy</Text>
        <View className="flex-row gap-2 mb-3">{chip('Strict', v.riskPolicy === 'strict', () => setV({ ...v, riskPolicy: 'strict' }))}{chip('Standard', v.riskPolicy === 'standard', () => setV({ ...v, riskPolicy: 'standard' }))}</View>
        <Text className="text-[#8F9BA8] text-[12px] mb-1">If one leg fails</Text>
        <View className="flex-row gap-2 mb-2">{chip('Hold & alert', v.recoveryPolicy === 'hold_and_alert', () => setV({ ...v, recoveryPolicy: 'hold_and_alert' }))}{chip('Unwind at market', v.recoveryPolicy === 'unwind_at_market', () => setV({ ...v, recoveryPolicy: 'unwind_at_market' }))}</View>
        {v.recoveryPolicy === 'unwind_at_market' && num('unwindMaxLossPct', 'Unwind max loss (%)')}
      </View>
      <View className={card}>
        <Text className="text-[#F4F6F8] font-bold text-[15px] mb-2">Allowed Markets</Text>
        <Text className="text-[#8F9BA8] text-[12px] mb-1">Exchanges to use (tick at least two)</Text><View className="flex-row flex-wrap gap-2 mb-2">{EXCHANGE_OPTIONS.map((x) => chip(`${v.exSel.includes(x) ? '✓ ' : ''}${x}`, v.exSel.includes(x), () => setV({ ...v, exSel: v.exSel.includes(x) ? v.exSel.filter((y: string) => y !== x) : [...v.exSel, x] })))}</View><Text className="text-[#8F9BA8] text-[12px] mb-1">Paper wallet per exchange (USD, max 10,000)</Text><TextInput className={`${field} text-left`} keyboardType="decimal-pad" value={String(v.paperQuoteBalanceUsd)} onChangeText={(t: any) => setV({ ...v, paperQuoteBalanceUsd: t })} /><Text className="text-[#8F9BA8] text-[12px] mt-1">Paper trades are capped at 10,000 each. The paper wallet does not refill by itself.</Text><Btn kind="outline" label="Reset paper wallet" disabled={busy} onPress={() => Alert.alert('Reset paper wallet?', 'Paper balances go back to the starting amount. Real money is never touched.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', onPress: () => run(async () => { await api.fast('/paper/reset', 'POST'); reload(); }) }])} />
        <Text className="text-[#8F9BA8] text-[12px] mb-1">Pairs (empty = any)</Text><TextInput className={field} autoCapitalize="characters" value={v.pairText} onChangeText={(t) => setV({ ...v, pairText: t })} />
      </View>
      <View className={`${card} flex-row items-center gap-3`}><Switch value={!!v.liveEnabled} onValueChange={(x) => setV({ ...v, liveEnabled: x })} /><View className="flex-1"><Text className="text-[#F4F6F8] text-sm font-bold">Enable live (real-money) trading</Text><Text className="text-[#6F7B88] text-[11px]">Also needs the server switch, currently {flags.liveServerSwitch ? 'ON' : 'OFF'}. Leave off until tested in paper mode.</Text></View></View>
      <Btn kind="blue" label="Save Settings" onPress={save} disabled={busy} />
      <View className="h-2" />
      <Btn kind="outline" label="Reset Settings" disabled={busy} onPress={() => Alert.alert('Reset settings?', 'All limits go back to the safe defaults and live trading is switched off.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: () => run(async () => { const r = await api.fast('/settings', 'DELETE'); setV({ ...r.settings, exText: r.settings.allowedExchanges.join(','), pairText: r.settings.allowedPairs.join(',') }); reload(); }) }])} />
      <View className="h-2" />
      <Btn kind="outline" label="View Risk Policy" onPress={() => Alert.alert('Risk policy', 'Nothing trades without your confirmation.\nEvery trade is re-checked on the server just before sending.\nUnknown fees are never treated as zero.\nBoth orders are price-capped and immediate-or-cancel.\nIf only one side fills, the trade is flagged UNHEDGED and never reported as a completed arbitrage.\nFailed orders are never retried automatically.\nDaily capital, trade count and loss limits block further trades.\nThe emergency stop blocks everything instantly.')} />
      <View className="h-2" />
      <Btn kind="redOutline" label="Emergency Stop" onPress={onStop} />
    </View>
  );
}

function Emergency({ stopped, result, busy, onActivate, onRelease, onCancel }: any) {
  return (
    <View>
      <View className="rounded-2xl border border-[#FF5C5C]/60 bg-[#FF5C5C]/10 p-5 items-center mb-4">
        <AlertTriangle size={54} color="#FF5C5C" />
        <Text className="text-[#FF5C5C] text-[28px] font-extrabold mt-2">Emergency Stop</Text>
        <Text className="text-[#E3E7EB] text-center text-[14px] mt-2">No new trade can start and any review waiting for confirmation is cancelled. A trade already in progress is not interrupted, so check it with Reconcile.</Text>
        <View className="self-stretch mt-4 gap-2">
          {['No new trades will be started', 'Pending reviews are cancelled', 'You can release the stop at any time'].map((t) => (
            <View key={t} className="flex-row items-center gap-2"><CheckCircle2 size={18} color="#FF5C5C" /><Text className="text-[#E3E7EB] text-[13px] flex-1">{t}</Text></View>
          ))}
        </View>
      </View>
      {stopped && result && (
        <View className={card}>
          <Text className="text-[#F4F6F8] font-bold text-[14px] mb-1">Status after stop</Text>
          <Text className="text-[#C7CED6] text-[13px]">{result.cancelled} waiting review(s) cancelled.</Text>
          {result.outstanding?.length ? result.outstanding.map((o: any) => <Text key={o.orderId} className="text-[#FFB547] text-[13px] mt-1">Order still open on {o.exchange}: {o.orderId} ({o.status}{o.cancelAttempted ? ', cancel was attempted' : ''}). Check the exchange.</Text>) : <Text className="text-[#C7CED6] text-[13px] mt-1">No open orders were found.</Text>}
          {result.exposure?.length ? result.exposure.map((x: any) => <Text key={x.executionId} className="text-[#FF5C5C] text-[13px] mt-1">Unmatched {n(x.unmatchedQty, 6)} on {x.exchange} ({x.pair}). Nothing was sold automatically.</Text>) : <Text className="text-[#C7CED6] text-[13px] mt-1">No unmatched exposure recorded.</Text>}
        </View>
      )}
      {stopped ? <Btn label="Release Emergency Stop" onPress={onRelease} /> : <Btn kind="red" label="Activate Emergency Stop" onPress={onActivate} disabled={busy} />}
      <View className="h-2" /><Btn kind="redOutline" label="Cancel" onPress={onCancel} />
    </View>
  );
}
