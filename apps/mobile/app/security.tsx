import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../src/services/api';

export default function SecurityGuide() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['security_guide'], queryFn: () => api.getSecurityGuide() });
  return (
    <ScrollView className="flex-1 bg-slate-950 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40 }}>
      <View className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 mb-4">
        <Text className="text-rose-300 font-bold mb-1">Golden rule: zero seed phrases</Text>
        <Text className="text-slate-200 text-xs leading-5">No real project, testnet or airdrop team will ever ask for your 12 or 24-word recovery phrase or private key.</Text>
      </View>
      {isLoading && <ActivityIndicator color="#FFC107" className="mt-6" />}
      {!!error && (
        <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4">
          <Text className="text-rose-300 text-sm mb-3">{(error as Error).message}</Text>
          <TouchableOpacity onPress={() => refetch()} className="bg-[#FFC107] rounded-xl items-center justify-center" style={{ minHeight: 48 }}><Text className="text-black font-bold">Try again</Text></TouchableOpacity>
        </View>
      )}
      {(data?.guide || []).map((g: any, i: number) => (
        <View key={i} className={`rounded-2xl p-4 mb-3 border ${g.level === 'critical' ? 'bg-rose-500/10 border-rose-500/30' : 'bg-slate-900 border-slate-800'}`}>
          <Text className="text-white font-bold text-sm mb-1">{g.title}</Text>
          <Text className="text-slate-300 text-xs leading-5">{g.description}</Text>
        </View>
      ))}
      {(data?.verifiedSafetyRules || []).length > 0 && (
        <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <Text className="text-emerald-400 font-bold text-sm mb-2">Safety rules</Text>
          {data!.verifiedSafetyRules.map((r: string, i: number) => <Text key={i} className="text-slate-300 text-xs leading-5 mb-1">• {r}</Text>)}
        </View>
      )}
    </ScrollView>
  );
}
