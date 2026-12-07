import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { api } from '../src/services/api';

export default function AlertRules() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data, error, refetch } = useQuery({ queryKey: ['alerts'], queryFn: () => api.getAlerts(), retry: false });
  const [name, setName] = useState('');
  const [pair, setPair] = useState('all');
  const [spread, setSpread] = useState('1');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const add = async () => {
    setErr('');
    const v = Number(spread);
    if (!name.trim()) return setErr('Give the rule a name.');
    if (!(v > 0)) return setErr('Minimum spread must be above 0.');
    setBusy(true);
    try { await api.createAlert({ name: name.trim(), pair: pair.trim().toUpperCase() === 'ALL' || !pair.trim() ? 'all' : pair.trim().toUpperCase(), minSpreadPercent: v, isActive: true }); setName(''); await qc.invalidateQueries({ queryKey: ['alerts'] }); }
    catch (e: any) { setErr(e.message); if (/limit|upgrade|plan/i.test(e.message)) Alert.alert('Plan limit', e.message, [{ text: 'Not now' }, { text: 'Upgrade', onPress: () => router.push('/subscription' as any) }]); }
    finally { setBusy(false); }
  };
  const del = async (id: string) => { try { await api.deleteAlert(id); await qc.invalidateQueries({ queryKey: ['alerts'] }); } catch (e: any) { setErr(e.message); } };
  const input = 'bg-slate-950 border border-slate-800 rounded-xl px-3 text-white text-sm';

  return (
    <ScrollView className="flex-1 bg-slate-950 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4">
        <Text className="text-white font-bold mb-2">New alert rule</Text>
        <TextInput className={input} style={{ minHeight: 48 }} placeholder="Name (e.g. BTC over 1%)" placeholderTextColor="#64748b" value={name} onChangeText={setName} />
        <View className="flex-row gap-2 mt-2">
          <TextInput className={`${input} flex-1`} style={{ minHeight: 48 }} placeholder="Pair or all" placeholderTextColor="#64748b" autoCapitalize="characters" value={pair} onChangeText={setPair} />
          <TextInput className={`${input} w-28`} style={{ minHeight: 48 }} placeholder="Min %" placeholderTextColor="#64748b" keyboardType="decimal-pad" value={spread} onChangeText={setSpread} />
        </View>
        {!!err && <Text className="text-rose-400 text-xs mt-2">{err}</Text>}
        <TouchableOpacity onPress={add} disabled={busy} className={`bg-[#FFC107] rounded-xl items-center justify-center mt-3 ${busy ? 'opacity-50' : ''}`} style={{ minHeight: 48 }}><Text className="text-black font-bold">Add rule</Text></TouchableOpacity>
      </View>
      {!!error && (
        <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4">
          <Text className="text-rose-300 text-sm mb-3">{(error as Error).message}</Text>
          <TouchableOpacity onPress={() => refetch()} className="bg-[#FFC107] rounded-xl items-center justify-center" style={{ minHeight: 48 }}><Text className="text-black font-bold">Try again</Text></TouchableOpacity>
        </View>
      )}
      {(data?.rules || []).length === 0 && !error && <Text className="text-slate-500 text-sm text-center mt-4">No alert rules yet.</Text>}
      {(data?.rules || []).map((r) => (
        <View key={r.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-3 flex-row items-center">
          <View className="flex-1">
            <Text className="text-white font-bold text-sm">{r.name}</Text>
            <Text className="text-slate-400 text-xs mt-0.5">{r.pair && r.pair !== 'all' ? r.pair : 'All pairs'} · spread ≥ {r.minSpreadPercent}%</Text>
          </View>
          <TouchableOpacity onPress={() => del(r.id)} className="px-3 items-center justify-center" style={{ minHeight: 48 }}><Text className="text-rose-400 text-xs font-bold">Delete</Text></TouchableOpacity>
        </View>
      ))}
    </ScrollView>
  );
}
