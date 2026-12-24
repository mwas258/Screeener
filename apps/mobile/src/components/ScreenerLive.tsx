import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import { EvaluationReport } from './EvaluationReport';

/** Live screener: the server discovers, evaluates (one Evaluation Engine) and ranks; this screen presents. Settings persist on the device. */
const KEY = 'af_screener_settings_v1';
const DEFAULTS: any = {
  strategy: 'cross_prefunded', capitalUsd: 1000, minNetProfitUsd: 1, minNetRoiPct: 0.1, minVolumeUsd: 0, minDepthUsd: 1000, maxSlippagePct: 0.3, maxImpactPct: 1, maxQuoteAgeSec: 10, minFillPct: 99.5, exchanges: [], assets: [],
  requirements: { netProfit: 'mandatory', netRoi: 'mandatory', volume: 'mandatory', depth: 'preferred', slippage: 'preferred', impact: 'preferred', quoteAge: 'mandatory', fill: 'mandatory' },
};
const SORTS: [string, string][] = [['quality', 'Quality'], ['netProfit', 'Net profit'], ['netRoi', 'Net ROI'], ['liquidity', 'Liquidity'], ['slippage', 'Lowest slippage'], ['newest', 'Newest']];
const STATES: [string, string][] = [['', 'All'], ['QUALIFIED', 'Qualified'], ['CONDITIONAL', 'Conditional'], ['REJECTED', 'Rejected'], ['MONITORING', 'Monitoring'], ['EXPIRED', 'Expired']];
const COLOR: Record<string, string> = { QUALIFIED: '#31C48D', CONDITIONAL: '#F5B301', REJECTED: '#F16C75', MONITORING: '#64748B', DETECTED: '#64748B', EVALUATING: '#64748B', EXPIRED: '#475569', UNAVAILABLE: '#475569' };
const money = (n: number | null | undefined, d = 2) => (n == null || !Number.isFinite(n) ? '—' : `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 100 ? d : 0, minimumFractionDigits: Math.abs(n) < 100 ? d : 0 })}`);
const pc = (n: number | null | undefined, d = 3) => (n == null || !Number.isFinite(n) ? '—' : `${n.toFixed(d)}%`);
const ago = (t: number) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `${s}s` : `${Math.round(s / 60)}m`; };

const Chip = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
  <TouchableOpacity onPress={onPress} className={`px-3 py-1.5 rounded-full border mr-2 ${on ? 'bg-amber-400 border-transparent' : 'border-slate-700'}`}><Text className={`text-[11px] font-bold ${on ? 'text-black' : 'text-slate-300'}`}>{label}</Text></TouchableOpacity>
);

const Card = React.memo(function Card({ o, onOpen }: { o: any; onOpen: (id: string) => void }) {
  return (
    <TouchableOpacity onPress={() => onOpen(o.id)} className="bg-slate-900 border border-slate-800 rounded-2xl p-3 mb-2">
      <View className="flex-row justify-between items-center">
        <Text className="text-white font-extrabold text-sm">{o.pair}</Text>
        <View className="flex-row items-center gap-1.5">
          {o.quality?.rankable && <View className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5"><Text className="text-amber-400 text-[10px] font-black">Q {o.quality.score}</Text></View>}
          <View style={{ backgroundColor: COLOR[o.state] || '#64748B', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}><Text style={{ color: o.state === 'QUALIFIED' || o.state === 'CONDITIONAL' ? '#0B0D10' : '#fff', fontSize: 9, fontWeight: '900' }}>{o.state}</Text></View>
        </View>
      </View>
      <Text className="text-slate-400 text-[11px] mt-0.5">Buy <Text className="text-white font-bold">{o.buyExchange}</Text> → Sell <Text className="text-white font-bold">{o.sellExchange}</Text></Text>
      <View className="flex-row flex-wrap mt-2">
        {[['Net profit', money(o.netProfitUsd), (o.netProfitUsd ?? 0) > 0 ? '#31C48D' : '#F16C75'], ['Net ROI', pc(o.netRoiPct, 2), '#fff'], ['Exec. spread', pc(o.executableSpreadPct, 2), '#fff'], ['Optimal size', o.optimalUsd != null ? money(o.optimalUsd, 0) : '—', '#fff'], ['Available', o.availableUsd != null ? money(o.availableUsd, 0) : '—', '#fff'], ['Quote age', o.quoteAgeSec != null ? `${o.quoteAgeSec.toFixed(1)}s` : '—', '#fff']].map(([k, v, c]) => (
          <View key={k} style={{ width: '33%' }} className="mb-1"><Text className="text-slate-500 text-[10px]">{k}</Text><Text style={{ color: c }} className="font-mono font-bold text-[11px]">{v}</Text></View>
        ))}
      </View>
      {o.reasons?.[0] && o.state !== 'QUALIFIED' ? <Text className="text-slate-500 text-[10px]" numberOfLines={2}>{o.reasons[0]}</Text> : null}
    </TouchableOpacity>
  );
}, (a, b) => a.o.updatedAt === b.o.updatedAt && a.o.netProfitUsd === b.o.netProfitUsd && a.o.quoteAgeSec === b.o.quoteAgeSec && a.o.quality?.score === b.o.quality?.score);

function Detail({ o, settings, isAdmin, onBack }: any) {
  const router = useRouter();
  const [ev, setEv] = useState<any>(null); const [loading, setLoading] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'prefunded' | 'transfer'>(o.strategy === 'cross_transfer' ? 'transfer' : 'prefunded');
  const [cap, setCap] = useState<number>(Math.max(10, Math.round(o.recommendedUsd || settings.capitalUsd)));
  const [nonce, setNonce] = useState(0); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const run = useCallback(() => api.evaluate({ pair: o.pair, buyExchangeId: o.buyExchange, sellExchangeId: o.sellExchange, capitalUsd: cap, mode, config: { minNetProfitUsd: settings.minNetProfitUsd, minNetRoiPct: settings.minNetRoiPct, maxSlippagePct: settings.maxSlippagePct, maxImpactPct: settings.maxImpactPct, minFillPct: settings.minFillPct, maxBookAgeSec: settings.maxQuoteAgeSec, minVolumeUsd: settings.minVolumeUsd || undefined, maxCapitalUsd: Math.max(cap, settings.capitalUsd) } }), [o.pair, o.buyExchange, o.sellExchange, cap, mode, settings]);
  useEffect(() => { let off = false; setLoading(true); const t = setTimeout(async () => { try { const d = await run(); if (!off) { setEv(d); setErr(null); } } catch (e: any) { if (!off) { setEv(null); setErr(e.message); } } finally { if (!off) setLoading(false); } }, 400); return () => { off = true; clearTimeout(t); }; }, [run, nonce]);
  const exec = async () => { setBusy(true); setMsg(null); try { const f = await run(); setEv(f); if (!f.executeAllowed) { setMsg(`Blocked after a fresh check: ${f.verdictReason}`); return; } router.push({ pathname: '/fast', params: { pair: o.pair, buy: o.buyExchange, sell: o.sellExchange, amount: String(cap) } } as any); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  return (
    <ScrollView className="flex-1 bg-slate-950 px-4 pt-3" contentContainerStyle={{ paddingBottom: 40 }}>
      <TouchableOpacity onPress={onBack} className="mb-2"><Text className="text-amber-400 text-xs font-bold">← Back to live list</Text></TouchableOpacity>
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4">
        <View className="flex-row justify-between"><Text className="text-white text-base font-extrabold">{o.pair}</Text><Text style={{ color: COLOR[o.state] }} className="text-[10px] font-black">{o.state}</Text></View>
        <Text className="text-slate-400 text-[11px]">{o.buyExchange} → {o.sellExchange} · detected {ago(o.detectedAt)} ago · updated {ago(o.updatedAt)} ago{o.expirationReason ? ` · ${o.expirationReason}` : ''}</Text>
        {o.quality && (
          <View className="mt-2">
            <Text className="text-slate-400 text-[10px] font-bold uppercase mb-1">Quality score {o.quality.rankable ? o.quality.score : '0 (not rankable)'} / 100</Text>
            {o.quality.factors.map((f: any) => (
              <View key={f.id} className="mb-1.5">
                <View className="flex-row justify-between"><Text className="text-white text-[10px]">{f.label}</Text><Text className="text-slate-400 font-mono text-[10px]">{o.quality.rankable ? f.points.toFixed(1) : '0'} / {f.weight}</Text></View>
                <View className="h-1.5 rounded-full bg-slate-800 overflow-hidden"><View style={{ width: `${Math.round(f.score * 100)}%`, backgroundColor: '#F5B301' }} className="h-1.5" /></View>
                <Text className="text-slate-500 text-[9px]">{f.note}</Text>
              </View>
            ))}
            <Text className="text-slate-600 text-[9px]">A score never overrides a failed mandatory check, stale data or negative profit.</Text>
          </View>
        )}
        {o.reasons.length > 0 && <View className="mt-2 p-2 rounded-xl" style={{ backgroundColor: 'rgba(241,108,117,0.1)' }}>{o.reasons.map((r: string, i: number) => <Text key={i} className="text-rose-300 text-[11px]">• {r}</Text>)}</View>}
        {o.suggestions.length > 0 && <View className="mt-2"><Text className="text-white text-[11px] font-bold">Suggested improvements</Text>{o.suggestions.map((r: string, i: number) => <Text key={i} className="text-slate-400 text-[11px]">• {r}</Text>)}</View>}
        <View className="mt-2"><Text className="text-white text-[11px] font-bold">Status history</Text>{[...o.history].reverse().slice(0, 8).map((h: any, i: number) => <Text key={i} className="text-slate-500 text-[10px]">{new Date(h.at).toLocaleTimeString()} · {h.from ? `${h.from} → ` : ''}{h.to} · {h.reason}</Text>)}</View>
      </View>
      <EvaluationReport ev={ev} loading={loading} error={err} mode={mode} setMode={setMode} capital={cap} onUseSize={(n) => setCap(Math.max(10, Math.round(n)))} onRecheck={() => setNonce((n) => n + 1)} onExecute={isAdmin ? exec : undefined} executing={busy} execMessage={msg} />
    </ScrollView>
  );
}

export default function ScreenerLive({ isAdmin, isPaid }: { isAdmin: boolean; isPaid: boolean }) {
  const [settings, setSettings] = useState<any>(DEFAULTS); const [ready, setReady] = useState(false);
  const [sort, setSort] = useState('quality'); const [state, setState] = useState('');
  const [show, setShow] = useState(false); const [sel, setSel] = useState<string | null>(null);
  useEffect(() => { SecureStore.getItemAsync(KEY).then((v) => { if (v) { try { setSettings({ ...DEFAULTS, ...JSON.parse(v) }); } catch { /* keep defaults */ } } }).finally(() => setReady(true)); }, []);
  useEffect(() => { if (ready) SecureStore.setItemAsync(KEY, JSON.stringify(settings)).catch(() => {}); }, [settings, ready]);
  const { data, error } = useQuery({
    queryKey: ['screener-live', settings, sort, state], enabled: ready, queryFn: () => api.call('/screener/view', 'POST', { settings, sort, state: state || undefined }),
    refetchInterval: 5000, refetchIntervalInBackground: false, placeholderData: (p: any) => p, staleTime: 0,
  });
  const set = (k: string, v: any) => setSettings((s: any) => ({ ...s, [k]: v }));
  const opps: any[] = data?.opportunities || []; const ov = data?.overview;
  const selected = useMemo(() => opps.find((o) => o.id === sel) || null, [opps, sel]);
  const num = (k: string, label: string) => (
    <View className="flex-row justify-between items-center py-1"><Text className="text-slate-300 text-[12px] flex-1">{label}</Text>
      <TextInput keyboardType="decimal-pad" value={String(settings[k])} onChangeText={(t) => set(k, t === '' ? '' : Number(t.replace(',', '.')) || 0)} className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-xs w-24 text-right" /></View>
  );
  if (selected) return <Detail o={selected} settings={settings} isAdmin={isAdmin} onBack={() => setSel(null)} />;
  return (
    <ScrollView className="flex-1 bg-slate-950 px-4 pt-3" contentContainerStyle={{ paddingBottom: 40 }}>
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-3 mb-3">
        <Text className="text-slate-400 text-[11px] font-bold uppercase mb-2">Live market overview</Text>
        {error ? <Text className="text-rose-400 text-[11px]">{(error as any).message}</Text> : null}
        {ov ? (
          <>
            <View className="flex-row gap-1.5 mb-2">{[['Exchanges', `${ov.connected}/${ov.connected + ov.failing}`], ['Pairs', ov.pairsMonitored.toLocaleString()], ['Qualified', ov.qualified], ['Rejected', ov.rejected]].map(([k, v]) => <View key={String(k)} className="flex-1 bg-slate-950 rounded-xl py-1.5 items-center"><Text className="text-white font-extrabold font-mono text-sm">{String(v)}</Text><Text className="text-slate-500 text-[9px]">{k}</Text></View>)}</View>
            <Text className="text-slate-500 text-[10px]">Source: {ov.mode} (WebSocket feeds are not active on this server). Exchange response {ov.latency.marketDataMs != null ? `${ov.latency.marketDataMs} ms` : 'n/a'} · detection {ov.latency.detectionMs} ms · evaluation {ov.latency.evaluationMs ?? '—'} ms/opp · end-to-end {ov.latency.endToEndMs} ms · data age {ov.latency.marketDataAgeSec}s · {ov.apiRequests.lastScan} order-book requests last scan · {ov.detected} detected, {ov.conditional} conditional, {ov.expired} expired</Text>
            {ov.exchanges.filter((e: any) => e.status === 'error').map((e: any) => <Text key={e.id} className="text-rose-400 text-[10px]">⚠ {e.name} is failing{e.error ? `: ${e.error}` : ''}. Its opportunities are marked unavailable.</Text>)}
          </>
        ) : !error ? <Text className="text-slate-500 text-[11px]">Reading the markets…</Text> : null}
      </View>

      <TouchableOpacity onPress={() => setShow(!show)} className="bg-slate-900 border border-slate-800 rounded-2xl px-3 py-2.5 mb-3 flex-row justify-between"><Text className="text-slate-400 text-[11px] font-bold uppercase">Filters & requirements</Text><Text className="text-slate-400">{show ? '−' : '+'}</Text></TouchableOpacity>
      {show && (
        <View className="bg-slate-900 border border-slate-800 rounded-2xl p-3 mb-3">
          <View className="flex-row mb-2">{[['cross_prefunded', 'Pre-funded'], ['cross_transfer', 'Transfer']].map(([k, l]) => <Chip key={k} label={l} on={settings.strategy === k} onPress={() => set('strategy', k)} />)}</View>
          <Text className="text-slate-500 text-[10px] mb-1">Triangular and DEX strategies stay in their own screens because they have different execution mechanics and costs.</Text>
          {num('capitalUsd', 'Investment capital ($)')}{num('minNetProfitUsd', 'Min net profit ($)')}{num('minNetRoiPct', 'Min net ROI (%)')}{num('minVolumeUsd', 'Min 24h volume ($, 0 = auto)')}{num('minDepthUsd', 'Min order-book depth ($)')}{num('maxSlippagePct', 'Max slippage (%)')}{num('maxImpactPct', 'Max market impact (%)')}{num('maxQuoteAgeSec', 'Max quote age (s)')}{num('minFillPct', 'Min expected fill (%)')}
          <Text className="text-slate-400 text-[11px] mt-2 mb-1">Exchanges (ids, comma separated; empty = all)</Text>
          <TextInput autoCapitalize="none" value={settings.exchanges.join(',')} onChangeText={(t) => set('exchanges', t.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean))} className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-xs" />
          <Text className="text-slate-400 text-[11px] mt-2 mb-1">Assets (e.g. BTC,ETH; empty = all)</Text>
          <TextInput autoCapitalize="characters" value={settings.assets.join(',')} onChangeText={(t) => set('assets', t.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean))} className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono text-xs" />
          <Text className="text-slate-500 text-[10px] mt-2 mb-1">Tap to switch a requirement between must (failing it rejects) and prefer (failing it only warns). Unknown values never count as passing.</Text>
          <View className="flex-row flex-wrap">{[['netProfit', 'Profit'], ['netRoi', 'ROI'], ['volume', 'Volume'], ['depth', 'Depth'], ['slippage', 'Slippage'], ['impact', 'Impact'], ['quoteAge', 'Quote age'], ['fill', 'Fill']].map(([k, l]) => (
            <TouchableOpacity key={k} onPress={() => set('requirements', { ...settings.requirements, [k]: settings.requirements[k] === 'mandatory' ? 'preferred' : 'mandatory' })} className={`px-2.5 py-1.5 rounded-lg border mr-1.5 mb-1.5 ${settings.requirements[k] === 'mandatory' ? 'bg-amber-400 border-transparent' : 'border-slate-700'}`}><Text className={`text-[10px] font-bold ${settings.requirements[k] === 'mandatory' ? 'text-black' : 'text-slate-300'}`}>{l}: {settings.requirements[k] === 'mandatory' ? 'must' : 'prefer'}</Text></TouchableOpacity>
          ))}</View>
          <TouchableOpacity onPress={() => setSettings({ ...DEFAULTS })}><Text className="text-amber-400 text-[11px] font-bold mt-1">Reset to defaults</Text></TouchableOpacity>
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-2">{SORTS.map(([k, l]) => <Chip key={k} label={l} on={sort === k} onPress={() => setSort(k)} />)}</ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">{STATES.map(([k, l]) => <Chip key={k} label={l} on={state === k} onPress={() => setState(k)} />)}</ScrollView>
      {opps.map((o) => <Card key={o.id} o={o} onOpen={setSel} />)}
      {data && opps.length === 0 && <Text className="text-slate-500 text-center text-[11px] py-6">No opportunities match right now. The list updates by itself; nothing is shown unless it is real.</Text>}
      {data?.limited ? <Text className="text-amber-400 text-center text-[11px] font-bold py-2">Showing the top 3 of {data.total}. Upgrade to see all.</Text> : null}
      {void isPaid}
    </ScrollView>
  );
}
