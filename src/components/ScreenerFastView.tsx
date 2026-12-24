import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Zap, CheckCircle2, XCircle, Wallet, BarChart3, DollarSign, Plug, Settings as Cog, History as Clock, Octagon, ChevronRight, AlertTriangle, Loader } from 'lucide-react';
import { ExchangeLogo } from './ExchangeLogo';

// ---- Tiny shims so the Android screen's layout code (NativeWind classes) runs unchanged on the web ----
const InText = createContext(false);
type P = { className?: string; style?: React.CSSProperties; children?: React.ReactNode; [k: string]: any };
const View = ({ className = '', style, children }: P) => (
  <div style={style} className={`flex ${/\bflex-row\b/.test(className) ? '' : 'flex-col'} min-w-0 ${className}`}>{children}</div>
);
const Text = ({ className = '', style, children }: P) => {
  const inside = useContext(InText);
  return <InText.Provider value={true}>{inside ? <span style={style} className={className}>{children}</span> : <div style={style} className={className}>{children}</div>}</InText.Provider>;
};
const ScrollView = ({ className = '', horizontal, children, contentContainerStyle }: P) => (
  <div style={contentContainerStyle} className={`${horizontal ? 'flex flex-row overflow-x-auto' : 'flex flex-col overflow-y-auto'} ${className}`}>{children}</div>
);
const TouchableOpacity = ({ className = '', style, onPress, disabled, children, accessibilityLabel }: P) => (
  <button type="button" aria-label={accessibilityLabel} disabled={disabled} onClick={onPress} style={style} className={`flex ${/\bflex-row\b/.test(className) ? '' : 'flex-col'} text-left ${className}`}>{children}</button>
);
const TextInput = ({ className = '', value, onChangeText, placeholder, keyboardType, secureTextEntry, autoCapitalize }: P) => (
  <input
    className={className} value={value} placeholder={placeholder} onChange={(e) => onChangeText?.(e.target.value)}
    type={secureTextEntry ? 'password' : 'text'} inputMode={keyboardType === 'decimal-pad' ? 'decimal' : undefined}
    autoComplete="off" autoCapitalize={autoCapitalize === 'characters' ? 'characters' : 'none'} spellCheck={false}
  />
);
const Switch = ({ value, onValueChange }: P) => <input type="checkbox" checked={!!value} onChange={(e) => onValueChange?.(e.target.checked)} className="w-5 h-5 shrink-0" />;
const Alert = {
  alert(title: string, message: string, buttons?: { text: string; style?: string; onPress?: () => void }[]) {
    if (!buttons) return window.alert(`${title}\n\n${message}`); // info only
    if (window.confirm(`${title}\n\n${message}`)) buttons.find((b) => b.style !== 'cancel')?.onPress?.();
  },
};

let TOKEN = '';
const api = {
  fast: async (path: string, method = 'GET', body?: unknown) => {
    const res = await fetch(`/api/fast${path}`, {
      method,
      headers: { Authorization: `Bearer ${TOKEN}`, ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },
};

type Mode = 'paper' | 'live';
type Page = 'fast' | 'history' | 'connections' | 'settings' | 'review' | 'executing' | 'result' | 'details' | 'stop';
const ACTIVE = ['CONFIRMED', 'EXECUTING', 'PARTIALLY_FILLED', 'RECONCILING', 'RECOVERY'];
const SITES: Record<string, string> = { binance: 'https://www.binance.com', bybit: 'https://www.bybit.com', okx: 'https://www.okx.com', kucoin: 'https://www.kucoin.com', gateio: 'https://www.gate.io', mexc: 'https://www.mexc.com', bitget: 'https://www.bitget.com', kraken: 'https://www.kraken.com', coinbase: 'https://www.coinbase.com', htx: 'https://www.htx.com', lbank: 'https://www.lbank.com' };
const n = (x: any, d = 2) => (x == null || !Number.isFinite(Number(x)) ? '—' : Number(Number(x).toFixed(d)).toLocaleString(undefined, { maximumFractionDigits: d }));
const usd = (x: any, d = 2) => (x == null || !Number.isFinite(Number(x)) ? '—' : `$${n(x, d)}`);
const ago = (iso: string) => { const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000); return s < 90 ? 'just now' : s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : `${Math.round(s / 86400)}d ago`; };

// Look & feel (matches the Screener Fast design)
const bg = 'min-h-full bg-[#0B0D10] text-white';
const card = 'bg-[#15191E] border border-[#262E38] rounded-2xl p-4 mb-3';
const field = 'bg-[#0B0D10] border border-[#262E38] rounded-xl px-3 py-2.5 text-white text-sm text-right';
const GREEN = '#35D07F', BLUE = '#B6F23A', AMBER = '#FFB547', RED = '#FF5C5C', MUTED = '#8F9BA8';

function Btn({ label, onPress, disabled, kind = 'green', icon }: { label: string; onPress: () => void; disabled?: boolean; kind?: 'green' | 'blue' | 'red' | 'outline' | 'outlineRed'; icon?: React.ReactNode }) {
  const cls = kind === 'green' ? 'bg-[#35D07F]' : kind === 'blue' ? 'bg-[#B6F23A]' : kind === 'red' ? 'bg-[#FF5C5C]' : kind === 'outlineRed' ? 'border border-[#FF5C5C]' : 'border border-[#B6F23A]';
  const txt = kind === 'green' ? 'text-[#052e16]' : kind === 'outlineRed' ? 'text-[#FF5C5C]' : kind === 'outline' ? 'text-[#B6F23A]' : kind === 'blue' ? 'text-[#0B0D10]' : 'text-white';
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} className={`${cls} rounded-xl py-3.5 items-center flex-row justify-center gap-2 mb-2 ${disabled ? 'opacity-50' : ''}`}>
      {icon}<Text className={`${txt} font-bold text-sm`}>{label}</Text>
    </TouchableOpacity>
  );
}
const Row = ({ k, v, color, bold }: { k: string; v: any; color?: string; bold?: boolean }) => (
  <View className="flex-row justify-between py-1.5"><Text className="text-slate-300 text-[13px]">{k}</Text><Text style={color ? { color } : undefined} className={`text-[13px] ${bold ? 'font-bold text-white' : 'text-slate-100'}`}>{v}</Text></View>
);
const Banner = ({ tone, icon, text }: { tone: 'green' | 'amber' | 'red'; icon: React.ReactNode; text: string }) => {
  const c = tone === 'green' ? 'bg-[#0F3D2A] border-[#35D07F]' : tone === 'amber' ? 'bg-[#3D2F0A] border-[#FFB547]' : 'bg-[#3D1111] border-[#FF5C5C]';
  const t = tone === 'green' ? 'text-[#4ADE80]' : tone === 'amber' ? 'text-[#FBBF24]' : 'text-[#F87171]';
  return <View className={`${c} border rounded-xl py-3 flex-row items-center justify-center gap-2 mb-3`}>{icon}<Text className={`${t} font-extrabold text-base tracking-wide`}>{text}</Text></View>;
};
const Header = ({ title, onBack }: { title: string; onBack?: () => void }) => (
  <View className="flex-row items-center mb-3 min-h-[36px]">
    {onBack ? <TouchableOpacity accessibilityLabel="Back" onPress={onBack} className="w-9 h-9 items-start justify-center"><Text className="text-white text-2xl">‹</Text></TouchableOpacity> : <View className="w-9" />}
    <Text className="flex-1 text-center text-white text-lg font-bold">{title}</Text><View className="w-9" />
  </View>
);

export const ScreenerFastView: React.FC<{ token: string; opportunities: any[]; onBack: () => void; preset?: { pair: string; buy: string; sell: string; amount: number } | null }> = ({ token: authToken, opportunities, onBack, preset }) => {
  TOKEN = authToken;
  const isAdmin = true; // the server enforces admin-only access on every call
  const me = { ok: true };
  const [page, setPage] = useState<Page>('fast');
  const [mode, setMode] = useState<Mode>('paper');
  const [st, setSt] = useState<any>(null);
  const [exec, setExec] = useState<any>(null);
  const [token, setToken] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ pair: '', buy: '', sell: '', amount: '100', est: null as null | { pct: number; usd: number } });
  const [filter, setFilter] = useState<'all' | 'completed' | 'partial' | 'failed' | 'cancelled' | 'unhedged' | 'recovery'>('all');
  const [stopResult, setStopResult] = useState<any>(null);
  useEffect(() => { if (preset?.pair) setForm((f: any) => ({ ...f, pair: preset.pair, buy: preset.buy, sell: preset.sell, amount: String(preset.amount || 100), est: null })); }, [preset?.pair, preset?.buy, preset?.sell, preset?.amount]);
  const keyRef = useRef('');

  const load = useCallback(async () => { try { setSt(await api.fast(`/state?mode=${mode}`)); setErr(''); } catch (e: any) { setErr(e.message); } }, [mode]);
  useEffect(() => { if (isAdmin) load(); }, [load, isAdmin]);
  useEffect(() => {
    if (!exec || !ACTIVE.includes(exec.state)) return;
    const t = setInterval(async () => { try { const o = (await api.fast(`/executions/${exec.id}`)).execution; setExec(o); if (!ACTIVE.includes(o.state)) { setPage('result'); load(); } } catch { /* keep */ } }, 2000);
    return () => clearInterval(t);
  }, [exec, load]);

  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const opps: any[] = useMemo(() => (opportunities || []).slice(0, 10), [opportunities]);

  void me;

  const review = () => run(async () => {
    if (!keyRef.current) keyRef.current = `k${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
    const o = await api.fast('/requests', 'POST', { pair: form.pair.trim().toUpperCase(), buyExchange: form.buy, sellExchange: form.sell, investment: Number(form.amount), idempotencyKey: keyRef.current, mode });
    setExec(o.execution); setToken(o.confirmToken || ''); setPage('review'); keyRef.current = '';
  });
  const doConfirm = () => run(async () => { const o = await api.fast(`/requests/${exec.id}/confirm`, 'POST', { token }); setExec(o.execution); setToken(''); setPage(ACTIVE.includes(o.execution.state) ? 'executing' : 'result'); load(); });
  const confirm = () => Alert.alert(mode === 'live' ? 'Trade with REAL money?' : 'Run paper trade?', mode === 'live' ? 'Two orders on two exchanges are not atomic. One can fill while the other fails.' : 'No real money is used.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Confirm', style: mode === 'live' ? 'destructive' : 'default', onPress: doConfirm }]);
  const setStop = (stopped: boolean) => run(async () => { const r = await api.fast('/stop', 'POST', { stopped }); setStopResult(stopped ? r : null); await load(); setPage(stopped ? 'stop' : 'fast'); });
  const changeAmount = (amount: number) => run(async () => {
    if (exec?.state === 'READY') { const o = await api.fast(`/requests/${exec.id}/amount`, 'POST', { investment: amount }); setExec(o.execution); setToken(o.confirmToken || ''); }
    else { keyRef.current = `k${Date.now()}${Math.random().toString(36).slice(2, 10)}`; const o = await api.fast('/requests', 'POST', { pair: exec.pair, buyExchange: exec.buyExchange, sellExchange: exec.sellExchange, investment: amount, idempotencyKey: keyRef.current, mode: exec.mode }); setExec(o.execution); setToken(o.confirmToken || ''); keyRef.current = ''; }
  });
  const openExec = (h: any) => run(async () => { const o = (await api.fast(`/executions/${h.id}`)).execution; setExec(o); setToken(''); setPage(ACTIVE.includes(o.state) ? 'executing' : o.report ? 'result' : 'review'); });

  const mainTabs: [Page, string, any][] = [['fast', 'Fast', Zap], ['history', 'History', Clock], ['connections', 'Connections', Plug], ['settings', 'Settings', Cog]];
  const showTabs = ['fast', 'history', 'connections', 'settings'].includes(page);

  const content = (() => {
    if (!st && !err) return <Text className="text-slate-400 text-center mt-10">Loading…</Text>;
    if (!st && err && ['fast', 'history', 'connections', 'settings'].includes(page)) return <View className={card}><Text className="text-white font-bold mb-1">Screener Fast could not load</Text><Text className="text-slate-300 text-[13px] mb-3">{err}</Text><Btn kind="blue" label="Try again" onPress={load} /></View>;
    switch (page) {
      case 'fast': return st && <Dashboard st={st} mode={mode} setMode={setMode} opps={opps} form={form} setForm={setForm} busy={busy} onReview={review} go={setPage} />;
      case 'review': return exec && <ReviewPage exec={exec} onAmount={changeAmount} amount={form.amount} busy={busy} canConfirm={!!token && exec.state === 'READY'} onConfirm={confirm}
        onBack={() => setPage('fast')} onCancel={() => run(async () => { await api.fast(`/requests/${exec.id}/cancel`, 'POST'); setPage('fast'); load(); })}
        onRefresh={() => run(async () => { const o = await api.fast(`/requests/${exec.id}/refresh`, 'POST'); setExec(o.execution); setToken(o.confirmToken || ''); })} />;
      case 'executing': return exec && <ExecutingPage exec={exec} onBack={() => setPage('fast')} onDetails={() => setPage('details')} onStop={() => setPage('stop')} />;
      case 'result': return exec && <ResultPage exec={exec} onDone={() => { setPage('fast'); load(); }} onReport={() => setPage('details')} />;
      case 'details': return exec && <DetailsPage exec={exec} busy={busy} onBack={() => setPage(ACTIVE.includes(exec.state) ? 'executing' : 'result')} onReconcile={() => run(async () => setExec((await api.fast(`/requests/${exec.id}/reconcile`, 'POST')).execution))} />;
      case 'history': return <HistoryPage items={st?.history || []} filter={filter} setFilter={setFilter} onOpen={openExec} />;
      case 'connections': return st && <ConnectionsPage st={st} mode={mode} run={run} busy={busy} reload={load} />;
      case 'settings': return st && <SettingsPage s={st.settings} flags={st.flags} run={run} busy={busy} reload={load} onStop={() => setPage('stop')} />;
      case 'stop': return <StopPage busy={busy} stopped={!!st?.stopped} onActivate={() => setStop(true)} onRelease={() => setStop(false)} onCancel={() => setPage('fast')} result={stopResult} />;
    }
  })();

  return (
    <View className={bg}>
      <ScrollView className="flex-1 px-4 pt-3 pb-24">
        {page === 'fast' && <TouchableOpacity accessibilityLabel="Back to profile" onPress={onBack} className="mb-2"><Text className="text-slate-400 text-xs">‹ Back to profile</Text></TouchableOpacity>}
        {st?.stopped && page !== 'stop' && (
          <TouchableOpacity onPress={() => setPage('stop')} className="bg-[#3D1111] border border-[#FF5C5C] rounded-xl p-3 mb-3"><Text className="text-[#F87171] font-bold text-sm">Emergency stop is ON. Nothing can execute. Tap to manage.</Text></TouchableOpacity>
        )}
        {!!err && <View className="bg-[#3D1111] border border-[#FF5C5C] rounded-xl p-3 mb-3"><Text className="text-[#F87171] text-sm">{err}</Text></View>}
        {content}
      </ScrollView>
      {showTabs && (
        <View className="flex-row bg-[#0E1626] border-t border-[#262E38] pb-3 pt-2 mb-16">
          {mainTabs.map(([id, label, Icon]) => (
            <TouchableOpacity key={id} onPress={() => setPage(id)} className="flex-1 items-center gap-1"><Icon size={20} color={page === id ? BLUE : MUTED} /><Text style={{ color: page === id ? BLUE : MUTED }} className="text-[11px]">{label}</Text></TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
};

function Tile({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return <View className="bg-[#15191E] border border-[#262E38] rounded-2xl p-4 flex-1"><View className="mb-2">{icon}</View><Text className="text-slate-300 text-xs">{label}</Text><Text className="text-white text-xl font-extrabold mt-0.5">{value}</Text></View>;
}

function Dashboard({ st, mode, setMode, opps, form, setForm, busy, onReview, go }: any) {
  const allowed: string[] = st.settings.allowedExchanges;
  const connected = mode === 'paper' ? allowed.length : allowed.filter((e) => st.connections.some((c: any) => c.exchange === e && c.status === 'connected')).length;
  const balance = Object.values(st.balances || {}).reduce((a: number, b: any) => a + (b ? (Number(b.USDT) || 0) + (Number(b.USDC) || 0) : 0), 0);
  const sel = form.pair && form.buy && form.sell;
  const ready = !st.stopped;
  return (
    <>
      <View className="flex-row items-center justify-between mb-3"><Text className="text-white text-xl font-extrabold">Screeneri</Text>
        <View className="flex-row gap-1">{(['paper', 'live'] as Mode[]).map((m) => <TouchableOpacity key={m} onPress={() => setMode(m)} className={`px-3 py-1 rounded-lg border ${mode === m ? (m === 'live' ? 'bg-[#FF5C5C] border-transparent' : 'bg-[#B6F23A] border-transparent') : 'border-[#262E38]'}`}><Text className={`${mode === m && m === 'paper' ? 'text-black' : 'text-white'} text-[11px] font-bold uppercase`}>{m}</Text></TouchableOpacity>)}</View></View>
      <View className="bg-[#1D232A] border border-[#323C48] rounded-2xl p-4 mb-3 flex-row items-center gap-3">
        <Zap size={40} color="#60A5FA" fill="#B6F23A" />
        <View className="flex-1"><Text className="text-white text-xl font-extrabold">Screener Fast</Text><Text className="text-slate-300 text-xs">Arbitrage execution console</Text>
          <Text className="text-slate-400 text-[10px] mt-0.5">{mode === 'live' ? 'LIVE · real money' : 'PAPER · no real money'}</Text></View>
        <View className={`px-2.5 py-1 rounded-full ${ready ? 'bg-[#14532D]' : 'bg-[#7F1D1D]'}`}><Text className={`text-[10px] font-extrabold ${ready ? 'text-[#4ADE80]' : 'text-[#FCA5A5]'}`}>{ready ? 'READY' : 'STOPPED'}</Text></View>
      </View>
      <View className="flex-row gap-3 mb-3">
        <Tile icon={<CheckCircle2 size={22} color={GREEN} />} label="Connected Exchanges" value={`${connected} / ${allowed.length}`} />
        <Tile icon={<Wallet size={22} color={BLUE} />} label="Available Balance" value={usd(balance)} />
      </View>
      <View className="flex-row gap-3 mb-3">
        <Tile icon={<BarChart3 size={22} color={BLUE} />} label="Today Executed" value={String(st.daily.executions)} />
        <Tile icon={<DollarSign size={22} color={GREEN} />} label="Capital Allocated" value={usd(st.daily.capitalUsd)} />
      </View>
      <View className="flex-row gap-3 mb-3">
        <Tile icon={<DollarSign size={22} color={(st.daily.realisedUsd || 0) < 0 ? RED : GREEN} />} label="Today's Realised P&L" value={usd(st.daily.realisedUsd || 0)} />
        <Tile icon={<AlertTriangle size={22} color={st.attention ? AMBER : GREEN} />} label="Needs Attention" value={String(st.attention || 0)} />
      </View>
      <View className={card}>
        <View className="flex-row justify-between items-center mb-2"><Text className="text-white font-bold">Selected Opportunity</Text>
          {opps.length > 0 && <View className="flex-row items-center gap-1"><View className="w-2 h-2 rounded-full bg-[#22C55E]" /><Text className="text-slate-300 text-xs">Live</Text></View>}</View>
        {opps.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
            {opps.map((o: any, i: number) => (
              <TouchableOpacity key={i} onPress={() => setForm((f: any) => ({ ...f, pair: o.pair, buy: String(o.buyExchange?.id || '').toLowerCase(), sell: String(o.sellExchange?.id || '').toLowerCase(), est: { pct: o.netSpreadPercent, usd: o.estimatedNetProfitUsd } }))} className={`mr-2 px-3 py-2 rounded-xl border ${form.pair === o.pair && form.buy === o.buyExchange?.id ? 'border-[#B6F23A] bg-[#1D232A]' : 'border-[#262E38]'}`}>
                <Text className="text-white text-xs font-bold">{o.pair}</Text><Text className="text-slate-400 text-[10px]">{o.buyExchange?.name} → {o.sellExchange?.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
        {sel ? (
          <View className="bg-[#0B0D10] rounded-xl p-3 mb-3">
            <View className="flex-row justify-between items-center"><View><Text className="text-white font-bold text-base">{form.pair}</Text><Text className="text-slate-400 text-[11px]">Buy {form.buy} → Sell {form.sell}</Text></View>
              {form.est && <Text className="text-[#22C55E] text-lg font-extrabold">{form.est.pct >= 0 ? '+' : ''}{n(form.est.pct)}%</Text>}</View>
            {form.est && <Text className="text-slate-500 text-[10px] mt-1">Scanner estimate (on $1,000). The real net profit and ROI come from the server check after you tap Review.</Text>}
          </View>
        ) : <Text className="text-slate-500 text-xs mb-3">Pick an opportunity above, or type one in below.</Text>}
        <View className="flex-row gap-2 mb-2">
          <TextInput className={`${field} flex-1 text-left`} placeholder="Pair e.g. BTC/USDT" placeholderTextColor={MUTED} autoCapitalize="characters" value={form.pair} onChangeText={(v: any) => setForm({ ...form, pair: v, est: null })} />
          <TextInput className={`${field} w-28`} placeholder="Amount" placeholderTextColor={MUTED} keyboardType="decimal-pad" value={form.amount} onChangeText={(v: any) => setForm({ ...form, amount: v })} />
        </View>
        <View className="flex-row gap-2 mb-3">
          <TextInput className={`${field} flex-1 text-left`} placeholder="Buy exchange" placeholderTextColor={MUTED} autoCapitalize="none" value={form.buy} onChangeText={(v: any) => setForm({ ...form, buy: v.toLowerCase(), est: null })} />
          <TextInput className={`${field} flex-1 text-left`} placeholder="Sell exchange" placeholderTextColor={MUTED} autoCapitalize="none" value={form.sell} onChangeText={(v: any) => setForm({ ...form, sell: v.toLowerCase(), est: null })} />
        </View>
        <Btn kind="green" icon={<Zap size={16} color="#052e16" />} label={busy ? 'Checking…' : 'Review Opportunity'} disabled={busy || !sel || !(Number(form.amount) > 0)} onPress={onReview} />
      </View>
      <TouchableOpacity onPress={() => go('settings')} className={`${card} flex-row items-center justify-between`}><View className="flex-row items-center gap-3"><Cog size={18} color={BLUE} /><Text className="text-white font-semibold">Execution Settings</Text></View><ChevronRight size={18} color={MUTED} /></TouchableOpacity>
      <TouchableOpacity onPress={() => go('stop')} className="border border-[#FF5C5C] rounded-xl py-3 items-center flex-row justify-center gap-2"><Octagon size={16} color={RED} /><Text className="text-[#F87171] font-bold text-sm">Emergency Stop</Text></TouchableOpacity>
    </>
  );
}

function ReviewPage({ exec, onAmount, amount, busy, canConfirm, onConfirm, onCancel, onRefresh, onBack }: any) {
  const [amt, setAmt] = useState(String(exec.investmentQuote));
  useEffect(() => setAmt(String(exec.investmentQuote)), [exec.id, exec.investmentQuote]);
  useEffect(() => {
    const v = Number(amt);
    if (!(v > 0) || v === exec.investmentQuote) return;
    const t = setTimeout(() => onAmount?.(v), 900); // recalculates shortly after you stop typing
    return () => clearTimeout(t);
  }, [amt]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = exec.qualification; const c = q?.calculation; const ok = !!q?.eligible;
  const ex = (name: string) => <ExchangeLogo name={name} websiteUrl={SITES[name]} size={30} />;
  const depthTotal = c ? Math.max(c.buy.depthBase, c.sell.depthBase, 1e-12) : 1;
  return (
    <>
      <Header title="Opportunity Review" onBack={onBack} />
      <Banner tone={ok ? 'green' : 'red'} icon={ok ? <CheckCircle2 size={20} color={GREEN} /> : <XCircle size={20} color={RED} />} text={ok ? 'QUALIFIED' : 'NOT QUALIFIED'} />
      <View className="mb-3"><Text className="text-white text-2xl font-extrabold">{exec.pair}</Text><Text className="text-slate-500 text-[10px]">{exec.mode === 'live' ? 'LIVE · real money' : 'PAPER · no real money'} · ref {exec.id}</Text></View>
      <View className="flex-row gap-3 mb-3">
        <View className={`${card} flex-1 mb-0`}><Text className="text-[#60A5FA] text-xs mb-1">Buy on</Text><View className="flex-row items-center gap-2">{ex(exec.buyExchange)}<Text className="text-white font-bold capitalize">{exec.buyExchange}</Text></View></View>
        <View className={`${card} flex-1 mb-0`}><Text className="text-[#FBBF24] text-xs mb-1">Sell on</Text><View className="flex-row items-center gap-2">{ex(exec.sellExchange)}<Text className="text-white font-bold capitalize">{exec.sellExchange}</Text></View></View>
      </View>
      {c && (
        <>
          <View className="flex-row gap-3 mb-3">
            <View className={`${card} flex-1 mb-0`}><Text className="text-slate-300 text-xs">Buy VWAP</Text><Text className="text-white text-lg font-extrabold">{usd(c.buy.vwap, 4)}</Text></View>
            <View className={`${card} flex-1 mb-0`}><Text className="text-slate-300 text-xs">Sell VWAP</Text><Text className="text-white text-lg font-extrabold">{usd(c.sell.vwap, 4)}</Text></View>
          </View>
          <View className={card}>
            <Text className="text-white font-semibold mb-2">Order Book Depth</Text>
            <View className="flex-row gap-3"><View className="flex-1"><View className="h-1.5 bg-[#262E38] rounded-full overflow-hidden"><View style={{ width: `${Math.min(100, (c.buy.depthBase / depthTotal) * 100)}%` }} className="h-1.5 bg-[#22C55E]" /></View><Text className="text-slate-300 text-[11px] mt-1">{n(c.buy.depthBase, 3)} {c.base}</Text></View>
              <View className="flex-1"><View className="h-1.5 bg-[#262E38] rounded-full overflow-hidden"><View style={{ width: `${Math.min(100, (c.sell.depthBase / depthTotal) * 100)}%` }} className="h-1.5 bg-[#B6F23A]" /></View><Text className="text-slate-300 text-[11px] mt-1 text-right">{n(c.sell.depthBase, 3)} {c.base}</Text></View></View>
            <Text className="text-slate-500 text-[10px] mt-1">Quantity {n(c.quantity, 8)} {c.base} · uses {c.buy.levelsUsed}/{c.sell.levelsUsed} levels</Text>
          </View>
          <View className={card}>
            <Text className="text-white font-semibold mb-1">Profitability Calculation</Text>
            <Row k="Investment" v={`${n(exec.investmentQuote)} ${c.quote}`} />
            <Row k="Required / available" v={`${n(c.requiredCapitalQuote)} / ${n(c.availableQuoteBuy)} ${c.quote}`} />
            <Row k="Gross Profit" v={n(c.grossProfitQuote)} color={GREEN} />
            <Row k={`Buy Fees ${n(c.buy.feePct, 3)}%${c.buy.feeKnown ? '' : ' (est.)'}`} v={`-${n(c.buy.feeQuote)}`} color={RED} />
            <Row k={`Sell Fees ${n(c.sell.feePct, 3)}%${c.sell.feeKnown ? '' : ' (est.)'}`} v={`-${n(c.sell.feeQuote)}`} color={RED} />
            <Row k={`Slippage (${n(c.buy.slippagePct, 3)}% / ${n(c.sell.slippagePct, 3)}%)`} v={`-${n(c.slippageCostQuote)}`} color={RED} />
            <Row k="Other costs allowance" v={`-${n(c.otherCostsQuote)}`} color={RED} />
            <View className={`rounded-xl p-3 mt-2 ${c.netProfitQuote > 0 ? 'bg-[#0F3D2A] border border-[#35D07F]' : 'bg-[#3D1111] border border-[#FF5C5C]'}`}>
              <Row bold k="Est. Net Profit" v={`${n(c.netProfitQuote)} ${c.quote}`} color={c.netProfitQuote > 0 ? '#4ADE80' : '#F87171'} />
              <Row bold k="Est. Net ROI" v={`${n(c.netRoiPct, 3)}%`} color={c.netProfitQuote > 0 ? '#4ADE80' : '#F87171'} />
            </View>
            {c.notes.map((t: string, i: number) => <Text key={i} className="text-slate-500 text-[10px] mt-1">{t}</Text>)}
          </View>
        </>
      )}
      {!ok && q && <View className={`${card} border-[#FF5C5C]`}><Text className="text-[#F87171] font-bold mb-1">Rejection reasons</Text>{q.failed.map((f: any) => <Text key={f.id} className="text-slate-200 text-xs mb-1"><Text className="font-bold">{f.label}: </Text>{f.detail}</Text>)}</View>}
      {q?.evaluation && (
        <View className={card}>
          <Text className="text-white font-semibold mb-1">Evaluation: <Text style={{ color: q.evaluation.verdict === 'FAVOURABLE' ? '#35D07F' : q.evaluation.verdict === 'CONDITIONAL' ? '#FFB547' : q.evaluation.verdict === 'NOT FAVOURABLE' ? '#FF5C5C' : '#8F9BA8' }}>{q.evaluation.verdict}</Text></Text>
          <Text className="text-slate-300 text-[12px] mb-1">{q.evaluation.reason}</Text>
          <Text className="text-slate-500 text-[11px]">Spread {n(q.evaluation.grossSpreadPct, 3)}% vs break-even {n(q.evaluation.breakEvenSpreadPct, 3)}% at this size · max profitable {q.evaluation.maxProfitableUsd != null ? usd(q.evaluation.maxProfitableUsd, 0) : 'none'} · optimal {q.evaluation.optimalUsd != null ? usd(q.evaluation.optimalUsd, 0) : 'none'} · recommended {q.evaluation.recommendedUsd != null ? usd(q.evaluation.recommendedUsd, 0) : 'none'}</Text>
          {q.evaluation.attention.map((p: any) => (
            <View key={p.id} className="mt-1.5"><Text className="text-white text-[12px] font-bold">{p.status} · {p.name}</Text><Text className="text-slate-400 text-[11px]">Actual {p.actual} · Required {p.required}</Text><Text className="text-slate-400 text-[11px]">{p.reason} {p.action}</Text></View>
          ))}
        </View>
      )}
      {q && (
        <View className={card}>{[...q.passed, ...q.failed].map((k: any) => (
          <View key={k.id} className="flex-row gap-2 py-1">{k.ok ? <CheckCircle2 size={16} color={GREEN} /> : <XCircle size={16} color={RED} />}<View className="flex-1"><Text className="text-white text-[13px]">{k.label}</Text><Text className="text-slate-500 text-[11px]">{k.detail}</Text></View></View>
        ))}</View>
      )}
      <View className="flex-row items-center justify-between mb-2"><Text className="text-slate-300 text-sm">Execute with:</Text><TextInput className={`${field} w-36 font-bold`} keyboardType="decimal-pad" value={amt} onChangeText={setAmt} /></View>
      <Text className="text-slate-500 text-[11px] mb-2">Change the amount and every figure is recalculated.</Text>
      {exec.mode === 'live' && ok && <Text className="text-[#F87171] text-[11px] mb-2">Real money. Two orders on two exchanges are not atomic: one can fill while the other fails.</Text>}
      <Btn kind="green" label={busy ? 'Working…' : 'Confirm Execution'} disabled={busy || !canConfirm} onPress={onConfirm} />
      <Btn kind="outline" label="Re-check now" disabled={busy} onPress={onRefresh} />
      <Btn kind="outlineRed" label="Cancel" disabled={busy} onPress={onCancel} />
    </>
  );
}

type StepState = 'done' | 'active' | 'wait' | 'fail';
function Step({ title, sub, state, last }: { title: string; sub: string; state: StepState; last?: boolean }) {
  const color = state === 'done' ? GREEN : state === 'active' ? AMBER : state === 'fail' ? RED : '#334155';
  return (
    <View className="flex-row">
      <View className="items-center mr-4 w-8">
        <View style={{ borderColor: color, backgroundColor: state === 'done' ? GREEN : 'transparent' }} className="w-8 h-8 rounded-full border-2 items-center justify-center">
          {state === 'done' ? <Text className="text-[#052e16] font-extrabold">✓</Text> : state === 'fail' ? <Text style={{ color }} className="font-extrabold">✕</Text> : state === 'active' ? <Loader size={14} color={color} /> : null}
        </View>
        {!last && <View style={{ backgroundColor: state === 'done' ? GREEN : '#334155' }} className="w-0.5 flex-1 min-h-[26px]" />}
      </View>
      <View className="flex-1 pb-4"><Text className="text-white font-bold text-[15px]">{title}</Text><Text style={{ color: state === 'fail' ? '#F87171' : state === 'done' ? '#4ADE80' : '#94A3B8' }} className="text-[13px]">{sub}</Text></View>
    </View>
  );
}
function legStep(o: any): { s: StepState; t: string } {
  if (!o) return { s: 'wait', t: 'Pending…' };
  if (o.status === 'filled') return { s: 'done', t: `Filled ${n(o.filledQty, 6)} @ ${n(o.avgPrice, 4)}` };
  if (o.status === 'partial') return { s: 'fail', t: `Partial fill ${n(o.filledQty, 6)} of ${n(o.requestedQty, 6)}` };
  if (['rejected', 'cancelled', 'timeout', 'unknown'].includes(o.status)) return { s: 'fail', t: `${o.status}${o.error ? ': ' + o.error : ''}` };
  return { s: 'active', t: 'Submitting order…' };
}

function ExecutingPage({ exec, onBack, onDetails, onStop }: any) {
  const buy = exec.orders.find((o: any) => o.leg === 'buy'), sell = exec.orders.find((o: any) => o.leg === 'sell');
  const b = legStep(buy), s = legStep(sell);
  const recon = exec.state === 'RECONCILING' ? { s: 'active' as StepState, t: 'Checking final fills…' } : { s: 'wait' as StepState, t: 'Awaiting fills…' };
  const val = exec.events.find((e: any) => /passed|revalid|confirmed/i.test(e.message));
  return (
    <>
      <Header title="Executing Opportunity" onBack={onBack} />
      <Banner tone="amber" icon={<Loader size={18} color={AMBER} />} text="IN PROGRESS" />
      <View className={`${card} flex-row items-center gap-3`}><ExchangeLogo name={exec.buyExchange} websiteUrl={SITES[exec.buyExchange]} size={36} /><View><Text className="text-white text-xl font-extrabold">{exec.pair}</Text><Text className="text-slate-300 text-xs capitalize">{exec.buyExchange} → {exec.sellExchange}</Text></View></View>
      <View className={card}>
        <Step title="Pre-trade Validation" sub={val ? 'Passed' : 'Passed (server re-check)'} state="done" />
        <Step title="Buy Leg" sub={b.t} state={buy ? b.s : 'active'} />
        <Step title="Sell Leg" sub={s.t} state={sell ? s.s : buy && b.s === 'done' ? 'active' : 'wait'} />
        <Step title="Reconciliation" sub={recon.t} state={recon.s} last />
      </View>
      <View className={`${card} items-center`}><Text className="text-slate-400 text-xs">Execution Reference</Text><Text className="text-white text-xl font-extrabold">{exec.id}</Text></View>
      <Btn kind="outline" label="View Details" onPress={onDetails} />
      <Btn kind="outlineRed" label="Emergency Stop" onPress={onStop} />
    </>
  );
}

function ResultPage({ exec, onDone, onReport }: any) {
  const r = exec.report; const ok = exec.state === 'COMPLETED' && r?.outcome === 'completed';
  const bad = ['UNHEDGED', 'RECOVERY'].includes(exec.state) || r?.outcome === 'unhedged';
  const tone = ok ? GREEN : bad ? RED : AMBER;
  const title = ok ? 'Execution Completed' : bad ? 'Unhedged Position' : exec.state === 'CANCELLED' ? 'Execution Cancelled' : exec.state === 'REJECTED' ? 'Not Executed' : 'Execution Failed';
  const subtitle = ok ? 'Successful Arbitrage' : bad ? 'NOT a completed arbitrage. One side did not complete.' : 'No completed arbitrage';
  return (
    <>
      <Header title="Execution Result" onBack={onDone} />
      <View className="items-center my-4">
        <View style={{ borderColor: tone }} className="w-24 h-24 rounded-full border-4 items-center justify-center mb-3">{ok ? <CheckCircle2 size={56} color={tone} /> : bad ? <AlertTriangle size={50} color={tone} /> : <XCircle size={54} color={tone} />}</View>
        <Text className="text-white text-2xl font-extrabold">{title}</Text><Text style={{ color: tone }} className="text-sm mt-1 text-center">{subtitle}</Text>
      </View>
      {r && (
        <>
          <View style={{ borderColor: tone, backgroundColor: ok ? '#0F3D2A' : '#15191E' }} className="border rounded-2xl p-4 items-center mb-3">
            <Text className="text-slate-200 text-sm">Realised Net Profit</Text>
            <Text style={{ color: r.realisedProfitQuote == null ? '#94A3B8' : r.realisedProfitQuote >= 0 ? '#4ADE80' : '#F87171' }} className="text-4xl font-extrabold my-1">{r.realisedProfitQuote == null ? 'Not determinable' : `${r.realisedProfitQuote >= 0 ? '+' : ''}${n(r.realisedProfitQuote)} ${exec.quote}`}</Text>
            {r.realisedRoiPct != null && <Text style={{ color: '#4ADE80' }} className="text-sm">{r.realisedRoiPct >= 0 ? '+' : ''}{n(r.realisedRoiPct, 3)}%</Text>}
          </View>
          <View className={card}>
            <Row k="Requested Amount" v={usd(r.requestedInvestmentQuote)} />
            <Row k="Filled Amount" v={usd(r.buyFilledQty * r.avgBuyPrice)} />
            <Row k="Avg Buy Price" v={usd(r.avgBuyPrice, 4)} />
            <Row k="Avg Sell Price" v={usd(r.avgSellPrice, 4)} />
            <Row k="Fees" v={usd(r.actualFeesQuote)} />
            <Row k="Execution Time" v={`${n(r.durationMs / 1000, 2)} sec`} />
            {r.unmatchedQty > 0 && <Row k="Unmatched quantity" v={n(r.unmatchedQty, 8)} color={RED} />}
          </View>
        </>
      )}
      <Btn kind="green" label="Done" onPress={onDone} />
      <Btn kind="outline" label="View Report" onPress={onReport} />
    </>
  );
}

function DetailsPage({ exec, busy, onBack, onReconcile }: any) {
  const r = exec.report;
  return (
    <>
      <Header title="Execution Report" onBack={onBack} />
      <View className={card}><View className="flex-row justify-between"><Text className="text-white font-bold">{exec.pair}</Text><Text className="text-white font-bold">{exec.state}</Text></View><Text className="text-slate-500 text-[11px]">Ref {exec.id} · {exec.buyExchange} → {exec.sellExchange} · {exec.mode}</Text></View>
      {r && <View className={card}>
        <Row k="Outcome" v={r.outcome} bold /><Row k="Requested" v={usd(r.requestedInvestmentQuote)} /><Row k="Filled (buy / sell)" v={`${n(r.buyFilledQty, 8)} / ${n(r.sellFilledQty, 8)}`} />
        <Row k="Matched / unmatched" v={`${n(r.matchedQty, 8)} / ${n(r.unmatchedQty, 8)}`} /><Row k="Actual fees" v={usd(r.actualFeesQuote, 4)} /><Row k="Estimated profit" v={usd(r.estimatedNetProfitQuote, 4)} />
        <Row k="Realised profit" v={r.realisedProfitQuote == null ? 'Not determinable' : usd(r.realisedProfitQuote, 4)} bold />
        {r.notes.map((t: string, i: number) => <Text key={i} className="text-slate-500 text-[11px] mt-1">{t}</Text>)}</View>}
      <View className={card}><Text className="text-white font-semibold mb-1">Orders</Text>
        {exec.orders.length === 0 && <Text className="text-slate-500 text-xs">No orders were placed.</Text>}
        {exec.orders.map((o: any) => <View key={o.id} className="py-1.5 border-b border-[#262E38]"><Text className="text-white text-xs font-semibold capitalize">{o.leg} · {o.exchange} · {o.status}</Text><Text className="text-slate-400 text-[11px]">Filled {n(o.filledQty, 8)} / {n(o.requestedQty, 8)} @ {n(o.avgPrice, 6)} · {o.exchangeOrderId || o.id}</Text>{!!o.error && <Text className="text-[#F87171] text-[11px]">{o.error}</Text>}</View>)}</View>
      <View className={card}><Text className="text-white font-semibold mb-1">Events</Text>{exec.events.map((e: any, i: number) => <Text key={i} className="text-slate-300 text-[11px] mb-0.5"><Text className="text-slate-500">{new Date(e.at).toLocaleTimeString()} </Text>{e.message}</Text>)}</View>
      <Btn kind="outline" label="Reconcile with exchange" disabled={busy} onPress={onReconcile} />
    </>
  );
}

function HistoryPage({ items, filter, setFilter, onOpen }: any) {
  const group = (s: string) => (s === 'COMPLETED' ? 'completed' : s === 'UNHEDGED' ? 'unhedged' : s === 'RECOVERY' ? 'recovery' : s === 'CANCELLED' ? 'cancelled' : ['PARTIALLY_FILLED', 'HEDGED'].includes(s) ? 'partial' : ['FAILED', 'REJECTED'].includes(s) ? 'failed' : 'other');
  const list = items.filter((h: any) => filter === 'all' || group(h.state) === filter);
  return (
    <>
      <Header title="Execution History" />
      <View className="flex-row gap-2 mb-3 flex-wrap">{(['all', 'completed', 'partial', 'failed', 'cancelled', 'unhedged', 'recovery'] as const).map((f) => <TouchableOpacity key={f} onPress={() => setFilter(f)} className={`px-4 py-2 rounded-xl ${filter === f ? 'bg-[#B6F23A]' : 'bg-[#15191E] border border-[#262E38]'}`}><Text className={`${filter === f ? 'text-black' : 'text-white'} text-xs font-bold capitalize`}>{f}</Text></TouchableOpacity>)}</View>
      {list.length === 0 && <Text className="text-slate-500 text-sm text-center mt-6">Nothing here yet.</Text>}
      {list.map((h: any) => {
        const g = group(h.state); const col = g === 'completed' ? GREEN : g === 'failed' || g === 'unhedged' ? RED : g === 'partial' || g === 'recovery' ? AMBER : MUTED;
        return (
          <TouchableOpacity key={h.id} onPress={() => onOpen(h)} className={`${card} flex-row gap-3`}>
            <View style={{ borderColor: col }} className="w-9 h-9 rounded-full border-2 items-center justify-center"><Text style={{ color: col }} className="font-extrabold">{g === 'completed' ? '✓' : g === 'failed' ? '✕' : '!'}</Text></View>
            <View className="flex-1">
              <View className="flex-row justify-between"><Text style={{ color: col }} className="font-bold capitalize">{g === 'other' ? h.state.toLowerCase() : g}</Text><Text className="text-slate-500 text-xs">{ago(h.createdAt)}</Text></View>
              <Text className="text-slate-300 text-[12px]">{h.pair} • {h.buyExchange} → {h.sellExchange} • {h.mode}</Text>
              <View className="flex-row justify-between mt-1"><Text className="text-white text-[13px] font-semibold">{usd(h.investmentQuote)}{h.report ? ` → ${usd(h.report.buyFilledQty * h.report.avgBuyPrice)}` : ''}</Text>
                {h.report?.realisedRoiPct != null && <Text style={{ color: h.report.realisedRoiPct >= 0 ? '#4ADE80' : '#F87171' }} className="text-[13px] font-bold">{h.report.realisedRoiPct >= 0 ? '+' : ''}{n(h.report.realisedRoiPct, 3)}%</Text>}</View>
            </View>
          </TouchableOpacity>
        );
      })}
    </>
  );
}

function ConnectionsPage({ st, mode, run, busy, reload }: any) {
  const [manage, setManage] = useState(false);
  const [f, setF] = useState({ exchange: st.settings.allowedExchanges[0] || 'binance', apiKey: '', secret: '', password: '', attest: false });
  const allowed: string[] = st.settings.allowedExchanges;
  const bad = mode === 'live' ? allowed.filter((e) => !st.connections.some((c: any) => c.exchange === e && c.status === 'connected')).length : 0;
  return (
    <>
      <Header title="Exchange Connections" />
      <Banner tone={bad === 0 ? 'green' : 'amber'} icon={bad === 0 ? <CheckCircle2 size={18} color={GREEN} /> : <AlertTriangle size={18} color={AMBER} />} text={bad === 0 ? (mode === 'paper' ? 'Paper mode: simulated' : 'All systems online') : `${bad} need attention`} />
      {allowed.map((ex) => {
        const c = st.connections.find((x: any) => x.exchange === ex);
        return (
          <View key={ex} className={card}>
            <View className="flex-row items-center gap-3"><ExchangeLogo name={ex} websiteUrl={SITES[ex]} size={34} />
              <View className="flex-1"><Text className="text-white font-bold capitalize">{ex}</Text><Text style={{ color: mode === 'paper' || c?.status === 'connected' ? '#4ADE80' : '#F87171' }} className="text-xs">{mode === 'paper' ? 'Paper (simulated)' : c ? `${c.status}${c.canTrade ? '' : ' · cannot trade'}` : 'Not connected'}</Text>
                {c && <Text className="text-slate-500 text-[10px]">Key …{c.keyHint} · {c.withdrawDisabled === true ? 'withdrawals disabled ✓' : c.withdrawDisabled === false ? 'WITHDRAWALS ENABLED ✗' : c.withdrawAttested ? 'withdrawals off (you confirmed)' : 'withdrawals unverified'}{c.lastError ? ` · ${c.lastError}` : ''}</Text>}</View></View>
            {c && <View className="flex-row gap-2 mt-3"><View className="flex-1"><Btn kind="outline" label="Reconnect" disabled={busy} onPress={() => run(async () => { await api.fast(`/connections/${ex}/test`, 'POST'); reload(); })} /></View>
              <View className="flex-1"><Btn kind="outlineRed" label="Disconnect" disabled={busy} onPress={() => Alert.alert('Disconnect?', `Delete the saved ${ex} key.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Disconnect', style: 'destructive', onPress: () => run(async () => { await api.fast(`/connections/${ex}`, 'DELETE'); reload(); }) }])} /></View></View>}
          </View>
        );
      })}
      <Btn kind="outline" label={manage ? 'Hide' : 'Manage Connections'} onPress={() => setManage(!manage)} />
      {manage && (
        <View className={card}>
          <Text className="text-white font-bold mb-1">Add exchange</Text>
          <Text className="text-slate-400 text-xs mb-2">Use a trade-only API key with withdrawals OFF, and restrict it to your server IP if possible. Keys are encrypted before storage and never shown again.</Text>
          {!st.flags.vaultConfigured && <Text className="text-[#F87171] text-xs mb-2">Secure storage is not set up (SCREENER_FAST_ENC_KEY). Keys cannot be saved yet.</Text>}
          <TextInput className={`${field} mb-2 text-left`} placeholder="Exchange id (binance, bybit, okx…)" placeholderTextColor={MUTED} autoCapitalize="none" value={f.exchange} onChangeText={(v: any) => setF({ ...f, exchange: v.toLowerCase() })} />
          <TextInput className={`${field} mb-2 text-left`} placeholder="API key" placeholderTextColor={MUTED} autoCapitalize="none" autoCorrect={false} value={f.apiKey} onChangeText={(v: any) => setF({ ...f, apiKey: v })} />
          <TextInput className={`${field} mb-2 text-left`} placeholder="API secret" placeholderTextColor={MUTED} autoCapitalize="none" autoCorrect={false} secureTextEntry value={f.secret} onChangeText={(v: any) => setF({ ...f, secret: v })} />
          <TextInput className={`${field} mb-2 text-left`} placeholder="Passphrase (only if required)" placeholderTextColor={MUTED} autoCapitalize="none" secureTextEntry value={f.password} onChangeText={(v: any) => setF({ ...f, password: v })} />
          <View className="flex-row items-center gap-2 mb-3"><Switch value={f.attest} onValueChange={(v: boolean) => setF({ ...f, attest: v })} /><Text className="text-slate-400 text-[11px] flex-1">I confirm withdrawals are disabled on this key (needed only if the exchange cannot report it).</Text></View>
          <Btn kind="green" label="Save & test" disabled={busy || !f.apiKey || !f.secret || !st.flags.vaultConfigured} onPress={() => run(async () => { await api.fast('/connections', 'POST', { exchange: f.exchange, apiKey: f.apiKey, secret: f.secret, password: f.password || undefined, withdrawAttested: f.attest }); setF({ ...f, apiKey: '', secret: '', password: '' }); reload(); })} />
        </View>
      )}
    </>
  );
}

const EXCHANGE_OPTIONS = ['binance', 'bybit', 'okx', 'kucoin', 'gateio', 'mexc', 'bitget', 'htx', 'kraken', 'coinbase', 'cryptocom', 'bingx', 'bitmart', 'lbank'];

function SettingsPage({ s, flags, run, busy, reload, onStop }: any) {
  const [v, setV] = useState<any>({ ...s, exSel: [...s.allowedExchanges], pairText: s.allowedPairs.join(',') });
  const num = (k: string, label: string) => (
    <View className="flex-row items-center justify-between py-1.5"><Text className="text-slate-200 text-[13px] flex-1 pr-2">{label}</Text><TextInput className={`${field} w-28`} keyboardType="decimal-pad" value={String(v[k])} onChangeText={(t: any) => setV({ ...v, [k]: t })} /></View>
  );
  const chip = (label: string, active: boolean, on: () => void) => <TouchableOpacity onPress={on} className={`px-3 py-2 rounded-xl border ${active ? 'bg-[#B6F23A] border-transparent' : 'border-[#262E38]'}`}><Text className={`${active ? 'text-black' : 'text-white'} text-xs font-bold`}>{label}</Text></TouchableOpacity>;
  const save = () => run(async () => {
    const body: any = { ...v, allowedExchanges: v.exSel, allowedPairs: v.pairText.split(',').map((x: string) => x.trim().toUpperCase()).filter(Boolean) };
    delete body.exSel; delete body.pairText;
    for (const k of ['minNetRoiPct', 'minNetProfitUsd', 'maxInvestmentPerTradeUsd', 'maxDailyCapitalUsd', 'maxDailyExecutions', 'maxSlippagePct', 'maxDataAgeSec', 'maxOpenExposureUsd', 'maxDailyLossUsd', 'unwindMaxLossPct', 'paperQuoteBalanceUsd']) body[k] = Number(body[k]);
    await api.fast('/settings', 'PUT', body); reload();
  });
  return (
    <>
      <Header title="Execution Settings" />
      <View className={card}><Text className="text-white font-bold mb-1">Profitability Thresholds</Text>{num('minNetRoiPct', 'Minimum Net ROI (%)')}{num('minNetProfitUsd', 'Minimum Net Profit (USD)')}</View>
      <View className={card}><Text className="text-white font-bold mb-1">Capital Limits</Text>{num('maxInvestmentPerTradeUsd', 'Max per Trade (USD)')}{num('maxDailyCapitalUsd', 'Daily Capital Limit (USD)')}{num('maxDailyExecutions', 'Max Executions Per Day')}{num('maxOpenExposureUsd', 'Max Open Exposure (USD)')}{num('maxDailyLossUsd', 'Max Daily Loss (USD)')}</View>
      <View className={card}><Text className="text-white font-bold mb-1">Execution Quality</Text>{num('maxSlippagePct', 'Maximum Slippage (%)')}{num('maxDataAgeSec', 'Max Data Age (seconds)')}</View>
      <View className={card}>
        <Text className="text-white font-bold mb-2">Risk Policy</Text>
        <View className="flex-row gap-2 mb-3">{chip('Strict', v.riskPolicy === 'strict', () => setV({ ...v, riskPolicy: 'strict' }))}{chip('Standard', v.riskPolicy === 'standard', () => setV({ ...v, riskPolicy: 'standard' }))}</View>
        <Text className="text-slate-400 text-[11px] mb-1">If one leg fails</Text>
        <View className="flex-row gap-2 mb-2">{chip('Hold & alert', v.recoveryPolicy === 'hold_and_alert', () => setV({ ...v, recoveryPolicy: 'hold_and_alert' }))}{chip('Unwind at market', v.recoveryPolicy === 'unwind_at_market', () => setV({ ...v, recoveryPolicy: 'unwind_at_market' }))}</View>
        {v.recoveryPolicy === 'unwind_at_market' && num('unwindMaxLossPct', 'Unwind max loss (%)')}
        <Text className="text-slate-400 text-[11px] mt-2 mb-1">Exchanges to use (tick at least two)</Text><View className="flex-row flex-wrap gap-2 mb-2">{EXCHANGE_OPTIONS.map((x) => chip(`${v.exSel.includes(x) ? '✓ ' : ''}${x}`, v.exSel.includes(x), () => setV({ ...v, exSel: v.exSel.includes(x) ? v.exSel.filter((y: string) => y !== x) : [...v.exSel, x] })))}</View><Text className="text-slate-400 text-[11px] mt-2 mb-1">Paper wallet per exchange (USD, max 10,000)</Text><TextInput className={`${field} text-left`} keyboardType="decimal-pad" value={String(v.paperQuoteBalanceUsd)} onChangeText={(t: any) => setV({ ...v, paperQuoteBalanceUsd: t })} /><Text className="text-slate-400 text-[11px] mt-2 mt-1">Paper trades are capped at 10,000 each. The paper wallet does not refill by itself.</Text><Btn kind="outline" label="Reset paper wallet" disabled={busy} onPress={() => Alert.alert('Reset paper wallet?', 'Paper balances go back to the starting amount. Real money is never touched.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', onPress: () => run(async () => { await api.fast('/paper/reset', 'POST'); reload(); }) }])} />
        <Text className="text-slate-400 text-[11px] mt-2 mb-1">Allowed pairs (empty = any)</Text><TextInput className={`${field} text-left`} autoCapitalize="characters" value={v.pairText} onChangeText={(t: any) => setV({ ...v, pairText: t })} />
      </View>
      <View className={`${card} flex-row items-center gap-3`}><Switch value={!!v.liveEnabled} onValueChange={(x: boolean) => setV({ ...v, liveEnabled: x })} /><View className="flex-1"><Text className="text-white text-sm font-bold">Enable live (real-money) trading</Text><Text className="text-slate-500 text-[11px]">Also needs the server switch, currently {flags.liveServerSwitch ? 'ON' : 'OFF'}. Leave off until tested in paper mode.</Text></View></View>
      <Btn kind="blue" label="Save Settings" onPress={save} disabled={busy} />
      <Btn kind="outline" label="View Risk Policy" onPress={() => Alert.alert('Risk policy', 'Strict: refuse when any qualification check fails. Standard: same checks, with warnings for soft limits. Live orders are price-capped immediate-or-cancel and sent together. Withdrawals are never used. A failed leg follows your "If one leg fails" choice.')} />
      <Btn kind="outline" label="Reset Settings" disabled={busy} onPress={() => Alert.alert('Reset settings?', 'Restores safe defaults. Live trading stays off.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: () => run(async () => { await api.fast('/settings', 'DELETE'); reload(); }) }])} />
      <Btn kind="outlineRed" label="Emergency Stop" onPress={onStop} />
    </>
  );
}

function StopPage({ busy, stopped, onActivate, onRelease, onCancel, result }: any) {
  return (
    <>
      <Header title="Emergency Stop" onBack={onCancel} />
      <View className="bg-[#2A1117] border border-[#FF5C5C] rounded-2xl p-5 items-center mb-4">
        <AlertTriangle size={56} color={RED} />
        <Text className="text-[#F87171] text-3xl font-extrabold mt-2">{stopped ? 'Engine Stopped' : 'Emergency Stop'}</Text>
        <Text className="text-slate-200 text-center text-sm mt-2 mb-4">{stopped ? 'Nothing can execute until you release the stop.' : 'This blocks all new executions and tries to cancel pending orders. It cannot undo a leg that already filled.'}</Text>
        {['No new trades will be started', 'Pending orders are cancelled where the exchange allows', 'Stays stopped until you release it'].map((t) => (
          <View key={t} className="flex-row items-center gap-2 self-start mb-1.5"><CheckCircle2 size={16} color={RED} /><Text className="text-slate-300 text-[13px]">{t}</Text></View>
        ))}
        {result && <View className="self-stretch mt-3"><Text className="text-white text-sm font-bold">{(result.outstanding || []).length === 0 ? 'No outstanding orders found.' : `${result.outstanding.length} order(s) still outstanding`}</Text>
          {(result.outstanding || []).map((o: any, i: number) => <Text key={i} className="text-[#FCA5A5] text-[12px]">• {o.exchange || ''} {o.side || ''} {o.symbol || o.pair || ''} — {o.status || o.state || 'unknown'}</Text>)}
          {(result.exposure || []).map((e: any, i: number) => <Text key={'e' + i} className="text-amber-300 text-[12px]">⚠ Exposure: {typeof e === 'string' ? e : JSON.stringify(e)}</Text>)}
          <Text className="text-slate-400 text-[11px] mt-1">{result.cancelled ?? 0} cancelled. Check History before releasing the stop.</Text></View>}
        <Text className="text-slate-500 text-[11px] mt-3 text-center">A leg that already filled stays filled. Check History for any unhedged position.</Text>
      </View>
      {stopped ? <Btn kind="green" label="Release Emergency Stop" disabled={busy} onPress={onRelease} /> : <Btn kind="red" label="Activate Emergency Stop" disabled={busy} onPress={onActivate} />}
      <Btn kind="outlineRed" label="Cancel" onPress={onCancel} />
    </>
  );
}

export default ScreenerFastView;
