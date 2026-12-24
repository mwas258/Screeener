import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';

/** Opportunity report from the Evaluation Engine. Every figure comes from `ev.selected`, one order-book simulation. */
const money = (n: number | null | undefined, d = 2) => (n == null || !Number.isFinite(n) ? '—' : `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: Math.abs(n) < 100 ? d : 0, maximumFractionDigits: Math.abs(n) < 100 ? d : 0 })}`);
const pc = (n: number | null | undefined, d = 3) => (n == null || !Number.isFinite(n) ? '—' : `${n.toFixed(d)}%`);
const px = (n: number) => (n >= 100 ? n.toFixed(2) : n >= 1 ? n.toFixed(4) : n.toFixed(6));
const VERDICT: Record<string, { color: string; icon: string }> = {
  'FAVOURABLE': { color: '#31C48D', icon: '✅' }, 'CONDITIONAL': { color: '#F5B301', icon: '⚠️' },
  'NOT FAVOURABLE': { color: '#F16C75', icon: '⛔' }, 'INSUFFICIENT DATA': { color: '#94A3B8', icon: '❔' },
};
const STATUS: Record<string, { bg: string; fg: string }> = {
  PASS: { bg: '#31C48D', fg: '#0B0D10' }, WARNING: { bg: '#F5B301', fg: '#0B0D10' }, FAIL: { bg: '#F16C75', fg: '#fff' }, UNKNOWN: { bg: '#475569', fg: '#fff' },
};

function Row({ k, v, color }: { k: string; v: string; color?: string }) {
  return <View className="flex-row justify-between py-1"><Text className="text-slate-400 text-[11px] flex-1 pr-2">{k}</Text><Text style={color ? { color } : undefined} className="text-white font-mono font-bold text-[11px]">{v}</Text></View>;
}

export function EvaluationReport({ ev, loading, error, mode, setMode, capital, onUseSize, onRecheck, onExecute, executing, execMessage }: {
  ev: any; loading: boolean; error: string | null; mode: 'prefunded' | 'transfer'; setMode: (m: 'prefunded' | 'transfer') => void; capital: number;
  onUseSize: (n: number) => void; onRecheck: () => void; onExecute?: () => void; executing?: boolean; execMessage?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const s = ev?.selected; const v = ev ? VERDICT[ev.verdict] : null;
  const groups: string[] = ev ? Array.from(new Set<string>(ev.params.map((p: any) => p.group))) : [];
  const neg = (n: number) => `-${money(n).replace('-', '')}`;
  return (
    <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4">
      <View className="flex-row justify-between items-center mb-2">
        <Text className="text-slate-400 text-xs uppercase font-semibold">Opportunity evaluation</Text>
        <TouchableOpacity onPress={onRecheck} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}><Text className="text-amber-400 text-[11px] font-bold">{loading ? 'Checking…' : 'Re-check now'}</Text></TouchableOpacity>
      </View>
      <View className="flex-row gap-2 mb-3">
        {([['prefunded', 'Pre-funded'], ['transfer', 'Transfer coins']] as const).map(([m, label]) => (
          <TouchableOpacity key={m} onPress={() => setMode(m)} className={`flex-1 py-2 rounded-xl items-center border ${mode === m ? 'bg-amber-400 border-transparent' : 'border-slate-700'}`}><Text className={`text-xs font-bold ${mode === m ? 'text-black' : 'text-white'}`}>{label}</Text></TouchableOpacity>
        ))}
      </View>
      {error && <Text className="text-rose-400 text-xs mb-2">{error}</Text>}
      {!ev && !error && <Text className="text-slate-400 text-xs">{loading ? 'Reading both order books…' : 'Open a spread from Home or Scanner to evaluate it against the real order books.'}</Text>}
      {ev && s && v && (
        <>
          <View style={{ borderColor: v.color, borderWidth: 2, borderRadius: 14, padding: 12, marginBottom: 12 }}>
            <Text style={{ color: v.color }} className="text-base font-extrabold">{v.icon} {ev.verdict}</Text>
            <Text className="text-slate-300 text-[11px] mt-0.5">{ev.verdictReason}</Text>
          </View>
          <View className="flex-row gap-2 mb-3">
            <View className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-2"><Text className="text-emerald-400 text-[9px] font-bold">BUY · {ev.buyExchange}</Text><Text className="text-white font-mono font-bold text-xs">{ev.pair}</Text><Text className="text-slate-400 text-[10px]">best ask ${px(s.bestAsk)}</Text><Text className="text-white text-[10px] font-bold">executable ${px(s.avgBuy)}</Text></View>
            <View className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-2"><Text className="text-rose-400 text-[9px] font-bold">SELL · {ev.sellExchange}</Text><Text className="text-white font-mono font-bold text-xs">{ev.pair}</Text><Text className="text-slate-400 text-[10px]">best bid ${px(s.bestBid)}</Text><Text className="text-white text-[10px] font-bold">executable ${px(s.avgSell)}</Text></View>
          </View>
          <View className="bg-slate-950 rounded-xl p-3 border border-slate-800 flex-row justify-between items-center mb-3">
            <View>
              <Text className="text-slate-400 text-[10px] uppercase">Net profit at {money(capital, 0)}</Text>
              <Text style={{ color: s.netProfitUsd > 0 ? '#31C48D' : '#F16C75' }} className="font-mono font-extrabold text-lg">{s.netProfitUsd > 0 ? '+' : ''}{money(s.netProfitUsd)} <Text className="text-xs font-normal">({pc(s.netRoiPct, 2)})</Text></Text>
            </View>
            <View className="items-end"><Text className="text-slate-400 text-[10px]">fills</Text><Text className="text-white font-mono font-bold text-xs">{s.buyFillPct.toFixed(0)}% / {s.sellFillPct.toFixed(0)}%</Text></View>
          </View>
          <Row k="Gross spread (top of book)" v={pc(s.grossSpreadPct)} />
          <Row k="Executable spread (after depth)" v={pc(s.executableSpreadPct)} />
          <Row k="Break-even spread at this size" v={pc(s.breakEvenSpreadPct)} />
          <Row k="Gross trading profit" v={money(s.grossTradingProfitUsd)} />
          <View className="h-px bg-slate-800 my-1" />
          <Row k={`Buy slippage (${pc(s.buySlippagePct)})`} v={neg(s.buySlippageUsd)} color="#F16C75" />
          <Row k={`Sell slippage (${pc(s.sellSlippagePct)})`} v={neg(s.sellSlippageUsd)} color="#F16C75" />
          <Row k="Buy fee" v={neg(s.buyFeeUsd)} color="#F16C75" />
          <Row k="Sell fee" v={neg(s.sellFeeUsd)} color="#F16C75" />
          {ev.mode === 'transfer' ? <Row k="Withdrawal + network fee" v={neg(s.withdrawalFeeUsd)} color="#F16C75" /> : <Row k="Rebalancing allowance" v={neg(s.rebalanceUsd)} color="#F16C75" />}
          <Row k="Total trading costs" v={neg(s.totalCostsUsd)} color="#F16C75" />

          <View className="flex-row gap-2 mt-3 mb-2">
            {([['Max profitable', ev.sizes.maxProfitableUsd, null], ['Optimal', ev.sizes.optimalUsd, ev.sizes.optimalNetProfitUsd], ['Recommended', ev.sizes.recommendedUsd, ev.sizes.recommendedNetProfitUsd]] as const).map(([label, size, net]) => (
              <TouchableOpacity key={label} disabled={size == null} onPress={() => size != null && onUseSize(size)} className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-2" style={{ opacity: size == null ? 0.6 : 1 }}>
                <Text className="text-slate-400 text-[9px] font-bold uppercase">{label}</Text>
                <Text className="text-white font-mono font-extrabold text-sm">{size == null ? 'none' : money(size, 0)}</Text>
                {net != null && <Text className="text-emerald-400 text-[10px]">≈ +{money(net)}</Text>}
                {size != null && <Text className="text-slate-500 text-[9px]">tap to use</Text>}
              </TouchableOpacity>
            ))}
          </View>
          {(ev.sizes.breakEvenMinUsd != null || ev.sizes.breakEvenMaxUsd != null) && <Text className="text-slate-500 text-[10px] mb-2">Break-even investment: net profit is above zero between {money(ev.sizes.breakEvenMinUsd, 0)} and {money(ev.sizes.breakEvenMaxUsd, 0)}.</Text>}

          {ev.whyFailed.length > 0 && (
            <View className="p-2.5 rounded-xl mb-2" style={{ backgroundColor: 'rgba(241,108,117,0.1)', borderColor: 'rgba(241,108,117,0.3)', borderWidth: 1 }}>
              <Text className="text-rose-400 text-[10px] font-bold uppercase mb-1">Why this size does not work</Text>
              {ev.whyFailed.map((w: string, i: number) => <Text key={i} className="text-rose-300 text-[11px]">• {w}</Text>)}
            </View>
          )}
          {ev.alternative && (
            <TouchableOpacity onPress={() => onUseSize(ev.alternative.investmentUsd)} className="p-2.5 rounded-xl mb-2 border border-amber-400">
              <Text className="text-amber-400 text-[11px] font-bold">Try {money(ev.alternative.investmentUsd, 0)} instead → {ev.alternative.verdict}</Text>
              <Text className="text-slate-400 text-[10px]">{ev.alternative.why} {ev.alternative.passesMandatory ? 'It passes every mandatory check.' : 'It still has a failed or unknown mandatory check.'} Tap to switch (your capital limit is not changed).</Text>
            </TouchableOpacity>
          )}

          {groups.map((g) => (
            <View key={g} className="mt-2">
              <Text className="text-slate-500 text-[9px] font-bold tracking-widest mb-1">{g}</Text>
              {ev.params.filter((p: any) => p.group === g).map((p: any) => (
                <View key={p.id} className="mb-1.5">
                  <View className="flex-row items-center gap-2">
                    <View style={{ backgroundColor: STATUS[p.status].bg, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}><Text style={{ color: STATUS[p.status].fg, fontSize: 8, fontWeight: '900' }}>{p.status}</Text></View>
                    <Text className="text-white text-[11px] font-semibold flex-1">{p.name}{p.mandatory ? ' *' : ''}</Text>
                    <Text className="text-slate-400 font-mono text-[10px] max-w-[45%] text-right">{p.actual}</Text>
                  </View>
                  {p.status !== 'PASS' && (
                    <View className="ml-1 mt-1 pl-2 border-l-2 border-slate-700">
                      <Text className="text-slate-400 text-[10px]">Actual: {p.actual} · Required: {p.required}{p.difference && p.difference !== '—' ? ` · Difference: ${p.difference}` : ''}</Text>
                      <Text className="text-slate-400 text-[10px]">Reason: {p.reason}</Text>
                      <Text className="text-slate-300 text-[10px]">Do this: {p.action}</Text>
                    </View>
                  )}
                </View>
              ))}
            </View>
          ))}
          <Text className="text-slate-600 text-[9px] mt-1">* mandatory. UNKNOWN is never counted as a pass.</Text>

          <TouchableOpacity onPress={() => setOpen(!open)} className="mt-2"><Text className="text-amber-400 text-[10px] font-bold">{open ? 'Hide' : 'Show'} assumptions and size curve</Text></TouchableOpacity>
          {open && (
            <View className="mt-1">
              {ev.assumptions.map((a: string, i: number) => <Text key={i} className="text-slate-500 text-[10px]">• {a}</Text>)}
              <ScrollView horizontal>
                <View>
                  <Text className="text-slate-400 font-mono text-[10px]">Size       Net        ROI     Fill   Slip</Text>
                  {ev.sizes.curve.map((c: any) => <Text key={c.investmentUsd} style={{ color: c.netProfitUsd > 0 ? '#31C48D' : '#F16C75' }} className="font-mono text-[10px]">{money(c.investmentUsd, 0).padEnd(9)} {money(c.netProfitUsd).padEnd(10)} {pc(c.netRoiPct, 2).padEnd(7)} {`${c.fillPct}%`.padEnd(6)} {c.slippagePct}%</Text>)}
                </View>
              </ScrollView>
            </View>
          )}

          {onExecute && (
            <View className="mt-3">
              <TouchableOpacity onPress={onExecute} disabled={!ev.executeAllowed || executing} className="bg-[#B6F23A] rounded-2xl py-3.5 items-center" style={{ minHeight: 48, opacity: !ev.executeAllowed || executing ? 0.4 : 1 }}>
                <Text className="text-[#0B0D10] font-extrabold text-sm">{executing ? 'Re-checking order books…' : '⚡ Execute with Screener Fast'}</Text>
              </TouchableOpacity>
              <Text className="text-slate-500 text-[10px] text-center mt-1">{!ev.executeAllowed ? 'Disabled: a mandatory condition failed or is unknown.' : 'Fresh order books are read again right before you continue, and Screener Fast re-validates on the server.'}</Text>
              {execMessage ? <Text className="text-rose-400 text-[11px] text-center mt-1">{execMessage}</Text> : null}
            </View>
          )}
        </>
      )}
    </View>
  );
}
