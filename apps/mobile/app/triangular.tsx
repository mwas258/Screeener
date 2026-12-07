import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, AlertCircle, RefreshCw, Lock } from 'lucide-react-native';
import { api } from '../src/services/api';

interface TriLeg { action: 'Buy' | 'Sell'; symbol: string; price: number }
interface TriOpp {
  id: string; exchangeId: string; exchangeName: string; path: string; legs: TriLeg[];
  grossPercent: number; netPercent: number; estimatedProfitUsd: number; liquidityUsd: number; detectedAt: string;
}

const REFRESH_MS = 10_000;

function fmtPrice(n: number) {
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(4);
  return n.toPrecision(4);
}

export default function TriangularScreen() {
  const router = useRouter();
  const { data: meData } = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const sub = meData?.user?.subscription;
  const isPaid = sub?.status === 'active' && sub?.tier !== 'free';

  const [opps, setOpps] = useState<TriOpp[]>([]);
  const [total, setTotal] = useState(0);
  const [exchangeIds, setExchangeIds] = useState<string[]>([]);
  const [exchange, setExchange] = useState('all');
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
      const data = await api.call(`/triangular?exchange=${encodeURIComponent(exchange)}`);
      if (mine !== seq.current) return;
      setOpps(data.opportunities || []);
      setTotal(data.totalFound ?? 0);
      setExchangeIds(data.exchangeIds || []);
      setHasData(true);
      setFetchedAt(Date.now());
      setError(null);
    } catch (e: any) {
      if (mine === seq.current) setError(e?.message || 'Could not refresh triangular loops.');
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [exchange]);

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
        <Text className="text-white font-bold text-lg ml-1">Triangular Arbitrage</Text>
      </View>

      <View className="px-4 py-2 bg-slate-900 border-b border-slate-800">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {['all', ...exchangeIds].map(id => (
            <TouchableOpacity
              key={id}
              onPress={() => setExchange(id)}
              className={`px-4 min-h-[48px] items-center justify-center rounded-lg border ${
                exchange === id ? 'bg-[#FFC107] border-[#FFC107]' : 'bg-slate-950 border-slate-800'
              }`}
            >
              <Text className={`text-xs font-semibold capitalize ${exchange === id ? 'text-slate-950 font-bold' : 'text-slate-400'}`}>
                {id === 'all' ? 'All exchanges' : id}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-3"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={loading && hasData} onRefresh={load} tintColor="#FFC107" />}
      >
        <View className="bg-slate-900 border border-slate-800 rounded-xl p-3 mb-3">
          <Text className="text-slate-400 text-[11px] leading-4">
            Triangular arbitrage trades a loop <Text className="text-white font-semibold">inside one exchange</Text> (USDT → coin → coin → USDT). Nothing is transferred between exchanges, so there are no withdrawal fees or delays. Profit shown is after three taker fees.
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
                <Text className="text-white font-bold text-sm">{o.path.split(' -> ').join(' → ')}</Text>
                <Text className="text-slate-400 text-[11px] mt-0.5 capitalize">on {o.exchangeName}</Text>
              </View>
              <View className="items-end">
                <Text className={`text-lg font-extrabold font-mono ${o.netPercent >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {o.netPercent >= 0 ? '+' : ''}{o.netPercent}%
                </Text>
                <Text className="text-slate-500 text-[10px]">net of fees</Text>
              </View>
            </View>

            <View className="flex-row gap-1.5">
              {o.legs.map((l, i) => (
                <View key={i} className="flex-1 bg-slate-950 border border-slate-800 rounded-lg p-2">
                  <Text className={`text-[10px] font-bold ${l.action === 'Buy' ? 'text-emerald-400' : 'text-red-400'}`}>
                    {i + 1}. {l.action.toUpperCase()}
                  </Text>
                  <Text className="text-white font-bold text-[11px]" numberOfLines={1}>{l.symbol}</Text>
                  <Text className="text-slate-400 font-mono text-[11px]">{fmtPrice(l.price)}</Text>
                </View>
              ))}
            </View>

            <Text className="text-slate-400 text-[11px] mt-2">
              Liquidity: <Text className="text-white font-mono font-semibold">${o.liquidityUsd.toLocaleString()}</Text>
              {' | '}Profit (per $1,000):{' '}
              <Text className={`font-mono font-bold ${o.estimatedProfitUsd >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {o.estimatedProfitUsd >= 0 ? '+' : '-'}${Math.abs(o.estimatedProfitUsd).toFixed(2)}
              </Text>
            </Text>
            <Text className="text-slate-500 text-[10px] mt-1">Gross before fees: {o.grossPercent}%</Text>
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
                <Text className="text-white font-bold text-sm">Loop hidden</Text>
                <Text className="text-slate-400 text-[11px]">Upgrade to see {hidden} more triangular loop{hidden === 1 ? '' : 's'}</Text>
              </View>
              <Text className="text-[#FFC107] text-xs font-bold">Upgrade →</Text>
            </TouchableOpacity>
          ))}

        {shown.length === 0 && !loading && !error && (
          <View className="bg-slate-900 border border-slate-800 rounded-xl p-8 items-center mt-2">
            <AlertCircle color="#64748b" size={32} />
            <Text className="text-white font-bold text-sm mt-3">No profitable loops right now</Text>
            <Text className="text-slate-400 text-xs text-center mt-1">
              Single-exchange loops close within seconds, so most of the time none cover three fees. Turn off "Profitable only" to see the nearest misses.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
