import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { TrendingUp, Gift, Calculator } from 'lucide-react-native';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { api } from '../../src/services/api';
import { openInCalculator } from '../../src/navigation';
import { ExchangeLogo } from '../../src/components/ExchangeLogo';
import { adLevelFor, AD_EVERY_N } from '../../../../packages/shared/src/pricing';

function VerifiedNow() {
  const router = useRouter();
  const { data, error } = useQuery({
    queryKey: ['home-verified'],
    queryFn: async () => {
      let settings: any = {};
      try { const v = await SecureStore.getItemAsync('af_screener_settings_v1'); if (v) settings = JSON.parse(v); } catch { /* defaults */ }
      return api.call('/screener/view', 'POST', { settings, sort: 'quality' });
    },
    refetchInterval: 10000, refetchIntervalInBackground: false, retry: 1,
  });
  const good = (data?.opportunities || []).filter((o: any) => o.state === 'QUALIFIED' || o.state === 'CONDITIONAL').slice(0, 3);
  return (
    <View className="bg-slate-900 border rounded-2xl p-3 mb-5" style={{ borderColor: 'rgba(255,193,7,0.4)' }}>
      <View className="flex-row justify-between items-center mb-2">
        <Text className="text-[#FFC107] font-bold text-[11px] uppercase tracking-wider">Verified now</Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/scanner' as any)}><Text className="text-[#FFC107] text-[10px] font-bold">Open Live engine →</Text></TouchableOpacity>
      </View>
      {error ? <Text className="text-slate-500 text-[10px]">Verification unavailable: {(error as any).message}</Text> : null}
      {!error && !data ? <Text className="text-slate-400 text-[11px]">Checking real order books…</Text> : null}
      {data && good.length === 0 ? <Text className="text-slate-400 text-[11px]">Nothing passes the checks right now. The raw spreads below are before fees, slippage and depth, so most will not.</Text> : null}
      {good.map((o: any) => (
        <TouchableOpacity key={o.id} onPress={() => router.push('/(tabs)/scanner' as any)} className="flex-row justify-between items-center bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 mb-1.5">
          <View className="flex-1 pr-2"><Text className="text-white font-extrabold text-xs">{o.pair} <Text className="text-[#FFC107] text-[9px]">{o.state}</Text></Text><Text className="text-slate-400 text-[10px]" numberOfLines={1}>{o.buyExchange} → {o.sellExchange}</Text></View>
          <View className="items-end"><Text className="text-emerald-400 font-mono font-bold text-xs">${Number(o.netProfitUsd).toFixed(2)}</Text><Text className="text-slate-500 text-[9px]">net · Q {o.quality?.score ?? 0}</Text></View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { data: meData } = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const adLevel = adLevelFor(meData?.user?.subscription);

  // Live feed: keeps showing the previous scan while the next one loads, and refreshes by itself.
  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['opportunities_home'],
    queryFn: () => api.getOpportunities({}),
    refetchInterval: 8000,
    staleTime: 4000,
    placeholderData: keepPreviousData,
  });

  const opportunities: any[] = (data?.opportunities as any[]) || [];
  const exchanges: any[] = ((data as any)?.exchanges || []).filter((e: any) => e.enabled);
  const total = (data as any)?.totalFound ?? opportunities.length;

  const urlOf = (id?: string) => ((data as any)?.exchanges || []).find((e: any) => e.id === id)?.websiteUrl as string | undefined;

  const shortcuts = [
    { label: 'Scanner', sub: 'Top Spreads', Icon: TrendingUp, color: '#63A7F5', to: '/(tabs)/scanner' },
    { label: 'Airdrops', sub: 'Waves Radar', Icon: Gift, color: '#FFC107', to: '/(tabs)/airdrops' },
    { label: 'Calculator', sub: 'Net Profit', Icon: Calculator, color: '#31C48D', to: '/(tabs)/calculator' },
  ];

  return (
    <ScrollView
      className="flex-1 bg-slate-950 px-4 pt-4"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor="#FFC107" />}
    >
      {/* 1. Shortcuts */}
      <View className="flex-row gap-2 mb-5">
        {shortcuts.map(({ label, sub, Icon, color, to }) => (
          <TouchableOpacity
            key={label}
            activeOpacity={0.8}
            onPress={() => router.push(to as any)}
            className="flex-1 bg-slate-900 border border-slate-800 rounded-2xl p-3"
          >
            <Icon color={color} size={20} />
            <Text className="text-white font-bold text-xs mt-2">{label}</Text>
            <Text className="text-slate-400 text-[10px] mt-0.5">{sub}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* 2. Exchanges: swipe sideways */}
      <Text className="text-white font-bold text-xs uppercase tracking-wider mb-2">Exchanges</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-5" contentContainerStyle={{ gap: 8 }}>
        {exchanges.length === 0 && <Text className="text-slate-400 text-xs py-3">Connecting to exchanges…</Text>}
        {exchanges.map((ex: any) => (
          <View key={ex.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-2.5 items-center" style={{ width: 104 }}>
            <View className="mb-1.5"><ExchangeLogo name={ex.name} websiteUrl={ex.websiteUrl} size={28} /></View>
            <View className="flex-row items-center gap-1">
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: ex.status === 'error' ? '#F16C75' : '#31C48D' }} />
              <Text className="text-white font-bold text-xs" numberOfLines={1}>{ex.name}</Text>
            </View>
            <Text className="text-slate-400 text-[10px] mt-0.5">
              {ex.status === 'error' ? 'offline' : ex.lastPingMs ? `${ex.lastPingMs}ms` : 'live'}
            </Text>
          </View>
        ))}
      </ScrollView>

      {/* Verified now: only opportunities that passed the Evaluation Engine (same numbers as the Screener's Live engine) */}
      <VerifiedNow />

      {/* 3. Raw spreads: vertical list (top of book, before costs) */}
      <View className="flex-row items-center justify-between mb-2">
        <Text className="text-white font-bold text-xs uppercase tracking-wider">Raw spreads <Text className="text-slate-400 normal-case font-normal">(before fees & depth)</Text></Text>
        <Text className="text-slate-400 text-[11px]">
          {Math.min(opportunities.length, 60)} shown{total > opportunities.length ? ` of ${total}` : ''}
        </Text>
      </View>

      {isLoading && opportunities.length === 0 && <ActivityIndicator color="#FFC107" className="my-6" />}

      {opportunities.slice(0, 60).map((opp: any, idx: number) => (
        <React.Fragment key={opp.id}>
          {adLevel !== 'none' && idx > 0 && idx % AD_EVERY_N[adLevel] === 0 && (
            <TouchableOpacity
              onPress={() => router.push('/subscription' as any)}
              className="border border-dashed border-slate-700 rounded-2xl p-3 mb-2 items-center"
            >
              <Text className="text-slate-500 text-[9px] uppercase mb-1">Sponsored</Text>
              <Text className="text-white text-xs"><Text className="text-[#FFC107] font-bold">Tired of ads? </Text>Go Pro Monthly to remove them all.</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => openInCalculator(router, opp)}
            className="flex-row items-center gap-3 bg-slate-900 border border-slate-800 rounded-2xl px-3 py-3 mb-2"
          >
            <View className="w-9 h-9 rounded-full bg-slate-950 border border-slate-800 items-center justify-center">
              <Text className="text-[#FFC107] text-[10px] font-bold">{String(opp.baseAsset || '').slice(0, 4)}</Text>
            </View>
            <View className="flex-1">
              <Text className="text-white font-bold text-sm" numberOfLines={1}>{opp.pair}</Text>
              <View className="flex-row items-center gap-1">
                <ExchangeLogo name={opp.buyExchange?.name} websiteUrl={urlOf(opp.buyExchange?.id)} size={14} />
                <Text className="text-slate-400 text-[11px]" numberOfLines={1}>{opp.buyExchange?.name} →</Text>
                <ExchangeLogo name={opp.sellExchange?.name} websiteUrl={urlOf(opp.sellExchange?.id)} size={14} />
                <Text className="text-slate-400 text-[11px]" numberOfLines={1}>{opp.sellExchange?.name}</Text>
              </View>
            </View>
            <View className="items-end">
              <Text className="text-emerald-400 font-bold text-sm">+{opp.grossSpreadPercent}%</Text>
              <Text className="text-slate-400 text-[11px]">
                net {opp.netSpreadPercent >= 0 ? '+' : ''}{Number(opp.netSpreadPercent).toFixed(2)}%
              </Text>
            </View>
          </TouchableOpacity>
        </React.Fragment>
      ))}

      {!isLoading && opportunities.length === 0 && (
        <Text className="text-slate-400 text-xs text-center py-8">No spreads right now. Pull down to refresh.</Text>
      )}
      <View className="h-8" />
    </ScrollView>
  );
}
