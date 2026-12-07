import React, { useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, TextInput, Linking, ActivityIndicator, Alert } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../src/services/api';
import { ExchangeLogo } from '../src/components/ExchangeLogo';

export default function ExchangeLinks() {
  const [q, setQ] = useState('');
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['exchange_links'], queryFn: () => api.call('/exchanges/links'), retry: false });
  const links: any[] = data?.links || [];
  const s = q.trim().toLowerCase();
  const shown = s ? links.filter((l) => String(l.name).toLowerCase().includes(s) || String(l.id).includes(s)) : links;
  const open = (url: string) => Linking.openURL(url).catch(() => Alert.alert('Could not open the link'));
  return (
    <View className="flex-1 bg-slate-950 px-4 pt-4">
      <TextInput value={q} onChangeText={setQ} placeholder="Search exchanges" placeholderTextColor="#64748b" className="bg-slate-900 border border-slate-800 rounded-xl px-3 text-white text-sm mb-3" style={{ minHeight: 48 }} />
      {data?.hasReferrals && <Text className="text-slate-500 text-[11px] mb-2">Some links are referral links. They cost you nothing and may support Screeneri.</Text>}
      {isLoading && <ActivityIndicator color="#FFC107" className="mt-6" />}
      {!!error && (
        <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-3">
          <Text className="text-rose-300 text-sm mb-3">Could not load exchange links. {(error as Error).message}</Text>
          <TouchableOpacity onPress={() => refetch()} className="bg-[#FFC107] rounded-xl items-center justify-center" style={{ minHeight: 48 }}><Text className="text-black font-bold">Try again</Text></TouchableOpacity>
        </View>
      )}
      <FlatList
        data={shown}
        keyExtractor={(l) => String(l.id)}
        contentContainerStyle={{ paddingBottom: 40 }}
        ListEmptyComponent={!isLoading && !error ? <Text className="text-slate-500 text-sm text-center mt-6">No exchanges match.</Text> : null}
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => open(item.url)} className="bg-slate-900 border border-slate-800 rounded-2xl p-3 mb-2 flex-row items-center gap-3" style={{ minHeight: 56 }}>
            <ExchangeLogo name={item.name} websiteUrl={item.url} size={34} />
            <View className="flex-1"><Text className="text-white font-bold text-sm">{item.name}</Text>{item.isReferral && <Text className="text-[#FFC107] text-[10px]">Referral link</Text>}</View>
            <Text className="text-slate-500 text-xs">Open ↗</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}
