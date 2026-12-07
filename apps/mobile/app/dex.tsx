import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Linking, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, AlertCircle, RefreshCw, Lock, ExternalLink } from 'lucide-react-native';
import { api } from '../src/services/api';

interface Venue { name: string; type: 'dex' | 'cex'; priceUsd: number; liquidityUsd?: number; url?: string }
interface DexOpp {
  id: string; kind: 'dex-dex' | 'dex-cex'; symbol: string; chain: string; buy: Venue; sell: Venue;
  grossPercent: number; netPercent: number; estimatedProfitUsd: number; liquidityUsd: number; gasUsd: number;
  requiresTransfer: boolean; detectedAt: string;
}

const REFRESH_MS = 30_000;

function fmtPrice(n: number) {
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(4);
  return n.toPrecision(4);
}

// Only open links that really point at DexScreener (server data is third-party).
function safeDexUrl(u?: string) {
  try {
    if (!u) return undefined;
    const m = /^https:\/\/([^/?#:@]+)(?:[/?#]|$)/i.exec(u);
    return m && /(^|\.)dexscreener\.com$/i.test(m[1]) ? u : undefined;
  } catch {
    return undefined;
  }
}

function VenueBox({ label, v, tone }: { label: string; v: Venue; tone: string }) {
  const link = v.type === 'dex' ? safeDexUrl(v.url) : undefined;
  return (
    <View className="flex-1 bg-slate-950 border border-slate-800 rounded-lg p-2.5">
      <Text className={`text-[10px] font-bold ${tone}`}>{label} · {v.type.toUpperCase()}</Text>
      <Text className="text-white font-bold text-xs mt-0.5 capitalize" numberOfLines={1}>{v.name}</Text>
      <Text className="text-slate-400 font-mono text-xs">${fmtPrice(v.priceUsd)}</Text>
      {v.liquidityUsd ? <Text className="text-slate-500 text-[10px]">Pool ${Math.round(v.liquidityUsd).toLocaleString()}</Text> : null}
      {link && (
        <TouchableOpacity onPress={() => Linking.openURL(link)} className="min-h-[48px] flex-row items-center gap-1 justify-start">
          <Text className="text-[#FFC107] text-xs font-semibold">Chart</Text>
          <ExternalLink color="#FFC107" size={12} />
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function DexScreen() {
  const router = useRouter();
  const { data: meData } = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const sub = meData?.user?.subscription;
  const isPaid = sub?.status === 'active' && sub?.tier !== 'free';

  const [opps, setOpps] = useState<DexOpp[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasData, setHasData] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  const [onlyProfitable, setOnlyProfitable] = useState(true);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const data = await api.call('/dex');
      if (mine !== seq.current) return;
      setOpps(data.opportunities || []);
      setTotal(data.totalFound ?? 0);
      setHasData(true);
      setFetchedAt(Date.now());
      setError(data.error ? 'The DEX data source is not responding right now. Showing the last data we received.' : null);
    } catch (e: any) {
      if (mine === seq.current) setError(e?.message || 'Could not refresh DEX data.');
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const shown = onlyProfitable ? opps.filter(o => o.netPercent > 0) : opps;
  const hidden = Math.max(0, total - opps.length);
  const secs = fetchedAt ? Math.max(0, Math.round((Date.now() - fetchedAt) / 1000)) : null;

  return (
    <View className="flex-1 bg-slate-950">
      <View className="flex-row items-center px-2 pt-12 pb-2 bg-slate-900 border-b border-slate-800">
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back" className="w-12 h-12 items-center justify-center">
          <ArrowLeft color="#FFC107" size={22} />
        </TouchableOpacity>
        <Text className="text-white font-bold text-lg ml-1">DEX Arbitrage</Text>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-3"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={loading && hasData} onRefresh={load} tintColor="#FFC107" />}
      >
        <View className="bg-slate-900 border border-slate-800 rounded-xl p-3 mb-3">
          <Text className="text-slate-400 text-[11px] leading-4">
            Compares the same token across DEX pools and against centralised exchanges. Pools must be 3+ days old, hold $50k+ liquidity and trade at a price close to the exchange price, which filters out most fake clones. Costs include swap fees, price impact and network gas.
          </Text>
        </View>

        <View className="flex-row items-center justify-between mb-3">
          <View className="flex-row items-center gap-2">
            <Switch value={onlyProfitable} onValueChange={setOnlyProfitable} trackColor={{ true: '#FFC107', false: '#334155' }} thumbColor="#fff" />
            <Text className="text-slate-400 text-xs">Profitable only</Text>
          </View>
          <TouchableOpacity onPress={load} disabled={loading} className="min-h-[48px] flex-row items-center gap-1 px-2" style={{ opacity: loading ? 0.6 : 1 }}>
            <RefreshCw color="#FFC107" size={12} />
            <Text className="text-[#FFC107] text-xs font-bold">{secs === null ? 'Loading…' : `Updated ${secs}s ago`}</Text>
          </TouchableOpacity>
        </View>

        {loading && !hasData && (
          <View className="items-center py-12"><ActivityIndicator color="#FFC107" /></View>
        )}

        {error && (
          <View className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 mb-3">
            <View className="flex-row items-center gap-2">
              <AlertCircle color="#f59e0b" size={16} />
              <Text className="flex-1 text-amber-400 text-xs">{error}</Text>
            </View>
            <TouchableOpacity onPress={load} className="min-h-[48px] items-center justify-center mt-1">
              <Text className="text-[#FFC107] font-bold text-sm">Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        {shown.map(o => (
          <View key={o.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-3">
            <View className="flex-row justify-between items-start mb-2">
              <View className="flex-1 pr-2">
                <View className="flex-row items-center flex-wrap gap-1.5">
                  <Text className="text-white font-bold text-base">{o.symbol}/USDT</Text>
                  <View className="bg-slate-800 px-1.5 rounded">
                    <Text className="text-slate-300 text-[10px] font-mono">{o.kind === 'dex-dex' ? 'DEX → DEX' : 'DEX ↔ CEX'}</Text>
                  </View>
                  <Text className="text-slate-400 text-[10px] capitalize">{o.chain}</Text>
                </View>
                <Text className="text-slate-400 text-[11px] mt-0.5">
                  {o.requiresTransfer ? 'Needs a deposit or withdrawal between DEX wallet and exchange' : 'Same chain, no transfer needed'}
                </Text>
              </View>
              <View className="items-end">
                <Text className={`text-lg font-extrabold font-mono ${o.netPercent >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {o.netPercent >= 0 ? '+' : ''}{o.netPercent}%
                </Text>
                <Text className="text-slate-500 text-[10px]">net of costs</Text>
              </View>
            </View>

            <View className="flex-row gap-2">
              <VenueBox label="BUY" v={o.buy} tone="text-emerald-400" />
              <VenueBox label="SELL" v={o.sell} tone="text-red-400" />
            </View>

            <Text className="text-slate-400 text-[11px] mt-2">
              Liquidity: <Text className="text-white font-mono font-semibold">${o.liquidityUsd.toLocaleString()}</Text>
              {' | '}Profit (per $1,000):{' '}
              <Text className={`font-mono font-bold ${o.estimatedProfitUsd >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {o.estimatedProfitUsd >= 0 ? '+' : '-'}${Math.abs(o.estimatedProfitUsd).toFixed(2)}
              </Text>
              {' | '}Gas ~${o.gasUsd.toFixed(2)}
            </Text>
            <Text className="text-slate-500 text-[10px] mt-1">Gross before costs: {o.grossPercent}%</Text>
          </View>
        ))}

        {!isPaid && hidden > 0 &&
          Array.from({ length: Math.min(3, hidden) }).map((_, i) => (
            <TouchableOpacity
              key={`locked-${i}`}
              onPress={() => router.push('/subscription' as any)}
              className="flex-row items-center gap-3 bg-slate-900 border border-slate-800 rounded-xl p-4 mb-3 min-h-[48px]"
            >
              <View className="w-11 h-11 rounded-xl bg-[#FFC107]/10 border border-[#FFC107]/30 items-center justify-center">
                <Lock color="#FFC107" size={20} />
              </View>
              <View className="flex-1">
                <Text className="text-white font-bold text-sm">Token hidden</Text>
                <Text className="text-slate-400 text-[11px]">Upgrade to see {hidden} more DEX gap{hidden === 1 ? '' : 's'}</Text>
              </View>
              <Text className="text-[#FFC107] text-xs font-bold">Upgrade →</Text>
            </TouchableOpacity>
          ))}

        {shown.length === 0 && !loading && !error && (
          <View className="bg-slate-900 border border-slate-800 rounded-xl p-8 items-center mt-2 mb-3">
            <AlertCircle color="#64748b" size={32} />
            <Text className="text-white font-bold text-sm mt-3">No profitable DEX gaps right now</Text>
            <Text className="text-slate-400 text-xs text-center mt-1">
              Gas and pool fees consume most small gaps. Turn off "Profitable only" to see the nearest misses.
            </Text>
          </View>
        )}

        <View className="flex-row items-start gap-2 bg-amber-500/5 border border-amber-500/25 rounded-xl p-3">
          <AlertCircle color="#f59e0b" size={16} />
          <Text className="flex-1 text-slate-400 text-[11px]">
            Always check the token contract yourself before trading. Some tokens block selling (honeypots) in ways price data cannot show, and pool liquidity can be withdrawn at any time.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
