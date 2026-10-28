import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { Bookmark, Trash2, ArrowRight, ShieldAlert } from 'lucide-react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../src/services/api';

export default function SavedScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['watchlist'],
    queryFn: () => api.getWatchlist(),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => api.removeOpportunity(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['watchlist'] }),
  });

  const watchlist = data?.watchlist || [];

  return (
    <ScrollView
      className="flex-1 bg-slate-950 px-4 pt-4"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor="#10b981" />}
    >
      <View className="flex-row items-center justify-between mb-4">
        <Text className="text-white font-bold text-base">Bookmarked Opportunities</Text>
        <Text className="text-slate-400 text-xs font-medium">{watchlist.length} Saved</Text>
      </View>

      {watchlist.map(opp => (
        <View key={opp.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-3">
          <View className="flex-row justify-between items-center mb-1">
            <Text className="text-slate-400 text-xs">{opp.sportTitle} · {opp.league}</Text>
            <View className="flex-row items-center gap-2">
              <View className="bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded">
                <Text className="text-emerald-400 font-bold text-xs">+{opp.marginPercent}%</Text>
              </View>
              <TouchableOpacity onPress={() => removeMutation.mutate(opp.id)}>
                <Trash2 color="#ef4444" size={16} />
              </TouchableOpacity>
            </View>
          </View>

          <Text className="text-white font-bold text-sm mb-2">{opp.eventName}</Text>

          <TouchableOpacity
            onPress={() => router.push(`/opportunity/${opp.id}` as any)}
            className="flex-row items-center justify-between pt-2 border-t border-slate-800"
          >
            <Text className="text-slate-400 text-xs">{opp.outcomes.length} bookmakers matched</Text>
            <Text className="text-emerald-400 text-xs font-semibold">View Stakes →</Text>
          </TouchableOpacity>
        </View>
      ))}

      {watchlist.length === 0 && !isLoading && (
        <View className="bg-slate-900 border border-slate-800 rounded-xl p-8 items-center mt-6">
          <Bookmark color="#64748b" size={32} />
          <Text className="text-white font-bold text-sm mt-3">No Saved Opportunities</Text>
          <Text className="text-slate-400 text-xs text-center mt-1">
            Save opportunities from the Scanner to monitor price changes and quickly execute your stakes.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}
