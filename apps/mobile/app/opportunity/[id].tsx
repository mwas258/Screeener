import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Alert, RefreshControl } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bookmark, RefreshCw, Calculator, ShieldCheck, ExternalLink } from 'lucide-react-native';
import { api } from '../../src/services/api';
import { calculateArbitrage } from '../../../../packages/shared/src/arbitrage';

export default function OpportunityDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [totalStake, setTotalStake] = useState('100');

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['opportunity', id],
    queryFn: () => api.getOpportunity(id!),
    enabled: !!id,
  });

  const saveMutation = useMutation({
    mutationFn: (oppId: string) => api.saveOpportunity(oppId),
    onSuccess: () => {
      Alert.alert('Saved', 'Added to your bookmarked watchlist.');
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
    onError: (err: any) => Alert.alert('Limit Reached', err.message),
  });

  const opp = data?.opportunity;

  const calculation = React.useMemo(() => {
    if (!opp) return null;
    return calculateArbitrage({
      totalStake: parseFloat(totalStake) || 100,
      outcomes: opp.outcomes.map(o => ({
        name: o.outcome,
        odds: o.odds,
        bookmaker: o.bookmakerName,
      })),
      roundStakeTo: 1,
    });
  }, [opp, totalStake]);

  if (isLoading || !opp) {
    return (
      <View className="flex-1 bg-slate-950 items-center justify-center p-4">
        <Text className="text-slate-400 text-sm">Loading arbitrage event details...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-slate-950 px-4 pt-4"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor="#10b981" />}
    >
      {/* Event Header */}
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4">
        <View className="flex-row justify-between items-center mb-1">
          <Text className="text-slate-400 text-xs">{opp.sportTitle} · {opp.league}</Text>
          <View className="bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5 rounded">
            <Text className="text-emerald-400 font-bold text-xs">+{opp.marginPercent}% Margin</Text>
          </View>
        </View>

        <Text className="text-white font-bold text-lg mt-1">{opp.eventName}</Text>
        <Text className="text-slate-400 text-xs mt-0.5">{opp.marketTitle}</Text>

        <View className="flex-row items-center justify-between mt-4 pt-3 border-t border-slate-800">
          <Text className="text-slate-500 text-xs">
            Commences: {new Date(opp.commenceTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
          </Text>
          <TouchableOpacity
            onPress={() => saveMutation.mutate(opp.id)}
            className="flex-row items-center gap-1.5 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800"
          >
            <Bookmark color="#FFC107" size={14} />
            <Text className="text-slate-300 text-xs font-semibold">Save</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Stake Calculator for this Event */}
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4">
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-white font-bold text-xs uppercase tracking-wider">Stake Distribution</Text>
          <View className="flex-row items-center gap-2">
            <Text className="text-slate-400 text-xs">Total Stake:</Text>
            <TextInput
              keyboardType="numeric"
              value={totalStake}
              onChangeText={setTotalStake}
              className="bg-slate-950 text-emerald-400 font-mono font-bold text-xs px-2.5 py-1 rounded border border-slate-800 w-20 text-right"
            />
          </View>
        </View>

        {calculation?.outcomes.map((out, idx) => (
          <View key={idx} className="bg-slate-950 p-3 rounded-xl border border-slate-800/80 mb-2">
            <View className="flex-row justify-between items-center mb-1">
              <Text className="text-white font-semibold text-xs">{out.name}</Text>
              <Text className="text-emerald-400 font-mono font-bold text-xs">${out.stake.toFixed(2)}</Text>
            </View>
            <View className="flex-row justify-between items-center">
              <Text className="text-slate-400 text-[11px]">{out.bookmaker} @ {out.odds.toFixed(2)}</Text>
              <Text className="text-slate-400 text-[10px]">Return: ${out.grossReturn.toFixed(2)}</Text>
            </View>
          </View>
        ))}

        {calculation && (
          <View className="bg-slate-950 p-3 rounded-xl border border-emerald-500/30 flex-row justify-between items-center mt-2">
            <View>
              <Text className="text-slate-400 text-[10px] uppercase">Worst-Case Net Profit</Text>
              <Text className="text-emerald-400 font-mono font-bold text-sm">
                +${calculation.worstCaseNetProfit.toFixed(2)} ({calculation.worstCaseRoiPercent}%)
              </Text>
            </View>
            <View className="items-end">
              <Text className="text-slate-400 text-[10px] uppercase">Sum (S)</Text>
              <Text className="text-white font-mono text-xs">{opp.arbitrageSum.toFixed(4)}</Text>
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
