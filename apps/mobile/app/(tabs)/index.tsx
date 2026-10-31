import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { TrendingUp, ShieldCheck, Zap, ArrowRight, Bell, Sparkles } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/services/api';

export default function HomeScreen() {
  const router = useRouter();

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['opportunities_home'],
    queryFn: () => api.getOpportunities({ minMargin: 1.0 }),
  });

  const opportunities = data?.opportunities || [];
  const topArb = opportunities[0];

  return (
    <ScrollView
      className="flex-1 bg-slate-950 px-4 pt-4"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor="#10b981" />}
    >
      {/* Top Banner / Hero Metric */}
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-5 shadow-lg">
        <View className="flex-row items-center justify-between mb-3">
          <View className="flex-row items-center gap-2">
            <Zap color="#10b981" size={18} />
            <Text className="text-emerald-400 font-semibold text-xs tracking-wider uppercase">
              Live Arbitrage Scanner
            </Text>
          </View>
          <Text className="text-slate-400 text-xs">
            {opportunities.length} Active Opportunities
          </Text>
        </View>

        {topArb ? (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => router.push(`/opportunity/${topArb.id}` as any)}
            className="bg-slate-950/80 border border-emerald-500/30 rounded-xl p-4 mt-2"
          >
            <View className="flex-row items-center justify-between">
              <Text className="text-slate-400 text-xs">{topArb.sportTitle} · {topArb.league}</Text>
              <View className="bg-emerald-500/10 px-2 py-0.5 rounded">
                <Text className="text-emerald-400 font-bold text-xs">+{topArb.marginPercent}% Margin</Text>
              </View>
            </View>
            <Text className="text-white font-bold text-base mt-1.5">{topArb.eventName}</Text>
            <View className="flex-row items-center justify-between mt-3 pt-3 border-t border-slate-800">
              <Text className="text-slate-400 text-xs">{topArb.marketTitle}</Text>
              <Text className="text-emerald-400 font-semibold text-xs flex-row items-center">
                Calculate Stakes →
              </Text>
            </View>
          </TouchableOpacity>
        ) : (
          <Text className="text-slate-400 text-sm py-4">Scanning sportsbooks for mathematical discrepancies...</Text>
        )}
      </View>

      {/* Quick Action Cards */}
      <View className="flex-row gap-3 mb-6">
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => router.push('/(tabs)/scanner' as any)}
          className="flex-1 bg-slate-900 border border-slate-800 rounded-xl p-4"
        >
          <TrendingUp color="#FFC107" size={24} />
          <Text className="text-white font-bold text-sm mt-2">Scanner</Text>
          <Text className="text-slate-400 text-xs mt-1">Filter by bookmaker & sport</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => router.push('/(tabs)/calculator' as any)}
          className="flex-1 bg-slate-900 border border-slate-800 rounded-xl p-4"
        >
          <Zap color="#10b981" size={24} />
          <Text className="text-white font-bold text-sm mt-2">Calculator</Text>
          <Text className="text-slate-400 text-xs mt-1">2-way & 3-way stake math</Text>
        </TouchableOpacity>
      </View>

      {/* Top Live Opportunities Feed */}
      <View className="flex-row items-center justify-between mb-3">
        <Text className="text-white font-bold text-base">Top Opportunities</Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/scanner' as any)}>
          <Text className="text-emerald-400 text-xs font-semibold">View All ({opportunities.length})</Text>
        </TouchableOpacity>
      </View>

      {opportunities.slice(0, 3).map((opp) => (
        <TouchableOpacity
          key={opp.id}
          activeOpacity={0.85}
          onPress={() => router.push(`/opportunity/${opp.id}` as any)}
          className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-3"
        >
          <View className="flex-row justify-between items-center mb-1.5">
            <Text className="text-slate-400 text-xs">{opp.league}</Text>
            <Text className="text-emerald-400 font-bold text-sm">+{opp.marginPercent}%</Text>
          </View>
          <Text className="text-white font-semibold text-sm mb-2">{opp.eventName}</Text>

          {/* Bookmakers and Odds */}
          <View className="flex-row flex-wrap gap-2 pt-2 border-t border-slate-800/80">
            {opp.outcomes.map((out, idx) => (
              <View key={idx} className="bg-slate-950 px-2.5 py-1 rounded border border-slate-800">
                <Text className="text-slate-400 text-[11px]">{out.bookmakerName}: <Text className="text-white font-bold">{out.odds.toFixed(2)}</Text></Text>
              </View>
            ))}
          </View>
        </TouchableOpacity>
      ))}

      {/* Subscription Callout */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => router.push('/subscription' as any)}
        className="bg-gradient-to-r from-emerald-950/40 to-slate-900 border border-emerald-500/20 rounded-2xl p-4 my-4"
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Sparkles color="#10b981" size={18} />
            <Text className="text-white font-bold text-sm">Upgrade to Pro</Text>
          </View>
          <Text className="text-emerald-400 font-bold text-xs bg-emerald-500/10 px-2 py-0.5 rounded">
            Save 10% Yearly
          </Text>
        </View>
        <Text className="text-slate-300 text-xs mt-1.5">
          Unlock instant 5-second scanner updates, M-Pesa Buy Goods checkout, and custom push alert rules.
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
