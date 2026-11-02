import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Gem } from 'lucide-react-native';
import { api } from '../src/services/api';

export default function RewardsScreen() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['rewards'],
    queryFn: () => api.getRewards(),
  });
  const s = data?.summary;

  const claim = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.claimDailyCheckIn();
      setMsg({ ok: true, text: `+${r.diamondsAwarded} diamonds. Streak: ${r.newStreak} day${r.newStreak === 1 ? '' : 's'}.` });
      qc.setQueryData(['rewards'], { success: true, summary: r.summary });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || 'Could not claim. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) {
    return <View className="flex-1 bg-slate-950 items-center justify-center"><ActivityIndicator color="#FFC107" /></View>;
  }
  if (error || !s) {
    return (
      <View className="flex-1 bg-slate-950 items-center justify-center px-6">
        <Text className="text-rose-400 text-sm text-center mb-3">{(error as any)?.message || 'Could not load rewards.'}</Text>
        <TouchableOpacity onPress={() => refetch()} className="bg-[#FFC107] rounded-xl px-5 py-3">
          <Text className="text-black font-bold">Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-slate-950 px-4 pt-4">
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-4 items-center">
        <Gem color="#FFC107" size={28} />
        <Text className="text-white text-4xl font-bold mt-2">{s.diamondBalance}</Text>
        <Text className="text-slate-400 text-xs mt-1">Diamonds · {s.currentStreak}-day streak</Text>
      </View>

      <TouchableOpacity
        disabled={s.todayClaimed || busy}
        onPress={claim}
        className={`rounded-xl py-4 items-center mb-3 ${s.todayClaimed ? 'bg-slate-800' : 'bg-[#FFC107]'}`}
      >
        <Text className={`font-bold ${s.todayClaimed ? 'text-slate-400' : 'text-black'}`}>
          {busy ? 'Claiming…' : s.todayClaimed ? 'Claimed today — come back tomorrow' : `Claim today (+${s.todayRewardAmount} diamonds)`}
        </Text>
      </TouchableOpacity>
      {msg && <Text className={`text-xs mb-3 ${msg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{msg.text}</Text>}

      <View className="flex-row justify-between mb-4">
        {s.streakCalendar.map((d: any) => (
          <View key={d.dayNumber} className={`w-[13%] rounded-lg py-2 items-center border ${d.status === 'completed' ? 'bg-[#FFC107]/20 border-[#FFC107]' : d.status === 'current' ? 'border-[#FFC107]' : 'border-slate-800'}`}>
            <Text className="text-slate-400 text-[10px]">D{d.dayNumber}</Text>
            <Text className="text-white text-xs font-bold">{d.rewardDiamonds}</Text>
          </View>
        ))}
      </View>

      <Text className="text-white font-bold text-sm mb-2">Recent activity</Text>
      {s.recentTransactions.length === 0 && <Text className="text-slate-500 text-xs">Nothing yet.</Text>}
      {s.recentTransactions.map((t: any) => (
        <View key={t.id} className="flex-row justify-between py-2 border-b border-slate-800">
          <Text className="text-slate-300 text-xs flex-1 pr-2">{t.description}</Text>
          <Text className="text-[#FFC107] text-xs font-bold">{t.amount > 0 ? '+' : ''}{t.amount}</Text>
        </View>
      ))}
      <Text className="text-slate-500 text-[10px] mt-4 mb-8">{s.disclaimer}</Text>
    </ScrollView>
  );
}
