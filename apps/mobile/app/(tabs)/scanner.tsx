import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Search, AlertCircle, RefreshCw, Bookmark, ArrowUpRight, Coins } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/services/api';
import { openInCalculator } from '../../src/navigation';
import { adLevelFor, AD_EVERY_N } from '../../../../packages/shared/src/pricing';
import ScreenerLive from '../../src/components/ScreenerLive';

const CRYPTO_PAIRS = [
  { id: 'all', label: 'All Pairs' },
  { id: 'BTC/USDT', label: 'BTC/USDT' },
  { id: 'ETH/USDT', label: 'ETH/USDT' },
  { id: 'SOL/USDT', label: 'SOL/USDT' },
  { id: 'XRP/USDT', label: 'XRP/USDT' },
];

function ClassicScanner() {
  const router = useRouter();
  const { data: meData } = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const adLevel = adLevelFor(meData?.user?.subscription);
  const [selectedPair, setSelectedPair] = useState('all');
  const [minSpread, setMinSpread] = useState(0.1);
  const [searchQuery, setSearchQuery] = useState('');

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['crypto_opportunities_scanner', selectedPair, minSpread],
    queryFn: () => api.getOpportunities({ sport: selectedPair, minMargin: minSpread }),
  });

  const opportunities = (data?.opportunities || []).filter((opp: any) =>
    searchQuery === '' ||
    opp.pair.toLowerCase().includes(searchQuery.toLowerCase()) ||
    opp.buyExchange.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    opp.sellExchange.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <View className="flex-1 bg-slate-950">
      {/* Top Filter and Search Bar */}
      <View className="px-4 py-3 bg-slate-900 border-b border-slate-800">
        <View className="flex-row items-center bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 mb-3">
          <Search color="#94a3b8" size={16} />
          <TextInput
            placeholder="Search pair or exchange (e.g. BTC/USDT)..."
            placeholderTextColor="#64748b"
            value={searchQuery}
            onChangeText={setSearchQuery}
            className="flex-1 text-white text-sm ml-2 p-0"
          />
        </View>

        {/* Crypto Pairs horizontal selector */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2">
          {CRYPTO_PAIRS.map(p => (
            <TouchableOpacity
              key={p.id}
              onPress={() => setSelectedPair(p.id)}
              className={`px-3 py-1.5 rounded-lg border ${
                selectedPair === p.id
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              <Text className={`text-xs font-semibold ${selectedPair === p.id ? 'text-emerald-400' : 'text-slate-400'}`}>
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <View className="flex-row gap-2 mt-2">
          <TouchableOpacity onPress={() => router.push('/dex' as any)} className="flex-1 bg-slate-950 border border-slate-800 rounded-lg items-center justify-center" style={{ minHeight: 44 }}>
            <Text className="text-[#FFC107] text-xs font-bold">DEX Spreads</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/triangular' as any)} className="flex-1 bg-slate-950 border border-slate-800 rounded-lg items-center justify-center" style={{ minHeight: 44 }}>
            <Text className="text-[#FFC107] text-xs font-bold">Triangular</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main List */}
      <ScrollView
        className="flex-1 px-4 pt-3"
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor="#10b981" />}
      >
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-slate-400 text-xs font-medium">
            Found {opportunities.length} live cross-exchange spreads
          </Text>
          <TouchableOpacity onPress={() => refetch()} className="flex-row items-center gap-1">
            <RefreshCw color="#10b981" size={12} />
            <Text className="text-emerald-400 text-xs font-medium">Refresh</Text>
          </TouchableOpacity>
        </View>

        {opportunities.map((opp: any, idx: number) => (
          <React.Fragment key={opp.id}>
          {adLevel !== 'none' && idx > 0 && idx % AD_EVERY_N[adLevel] === 0 && (
            <TouchableOpacity
              onPress={() => router.push('/subscription' as any)}
              className="border border-dashed border-slate-700 rounded-xl p-3 mb-3 items-center"
            >
              <Text className="text-slate-500 text-[9px] uppercase mb-1">Sponsored</Text>
              <Text className="text-white text-xs"><Text className="text-[#FFC107] font-bold">Tired of ads? </Text>Go Pro Monthly to remove them all.</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            key={opp.id}
            activeOpacity={0.85}
            onPress={() => openInCalculator(router, opp)}
            className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-3"
          >
            <View className="flex-row justify-between items-center mb-1">
              <View className="flex-row items-center gap-1.5">
                <Text className="text-white font-bold text-base">{opp.pair}</Text>
                <View className="bg-slate-800 px-1.5 py-0.2 rounded">
                  <Text className="text-slate-300 text-[10px] font-mono">SPOT</Text>
                </View>
              </View>
              <View className="bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded">
                <Text className="text-emerald-400 font-bold text-xs">+{opp.grossSpreadPercent}% Spread</Text>
              </View>
            </View>

            {/* Buy and Sell Exchanges Matrix */}
            <View className="flex-row gap-2 my-2 bg-slate-950 p-2.5 rounded-lg border border-slate-850">
              <View className="flex-1">
                <Text className="text-slate-400 text-[10px]">Buy on {opp.buyExchange.name}</Text>
                <Text className="text-emerald-400 font-mono font-bold text-xs mt-0.5">
                  ${opp.buyExchange.askPrice.toLocaleString()}
                </Text>
              </View>
              <View className="flex-1">
                <Text className="text-slate-400 text-[10px]">Sell on {opp.sellExchange.name}</Text>
                <Text className="text-emerald-400 font-mono font-bold text-xs mt-0.5">
                  ${opp.sellExchange.bidPrice.toLocaleString()}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center justify-between pt-1">
              <Text className="text-slate-400 text-[11px]">
                Est. Net ROI: <Text className="text-white font-bold font-mono">+{opp.netSpreadPercent}%</Text>
              </Text>
              <Text className="text-emerald-400 text-xs font-semibold">
                Open Calculator →
              </Text>
            </View>
          </TouchableOpacity>
          </React.Fragment>
        ))}

        {opportunities.length === 0 && !isLoading && (
          <View className="bg-slate-900 border border-slate-800 rounded-xl p-8 items-center mt-6">
            <AlertCircle color="#64748b" size={32} />
            <Text className="text-white font-bold text-sm mt-3">No Arbitrage Found</Text>
            <Text className="text-slate-400 text-xs text-center mt-1">
              No cross-exchange spread currently exceeds the threshold. Try lowering the minimum spread or checking back shortly.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

export default function ScannerScreen() {
  const [live, setLive] = useState(true);
  const { data: meData } = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const user: any = meData?.user;
  const paid = user?.subscription?.status === 'active' && user?.subscription?.tier !== 'free';
  return (
    <View className="flex-1 bg-slate-950">
      <View className="flex-row gap-2 px-4 pt-3 pb-1 bg-slate-950">
        {[[true, 'Live engine'], [false, 'Classic']].map(([v, l]) => (
          <TouchableOpacity key={String(l)} onPress={() => setLive(v as boolean)} className={`flex-1 py-2 rounded-xl items-center border ${live === v ? 'bg-amber-400 border-transparent' : 'border-slate-700'}`}><Text className={`text-xs font-bold ${live === v ? 'text-black' : 'text-white'}`}>{l as string}</Text></TouchableOpacity>
        ))}
      </View>
      {live ? <ScreenerLive isAdmin={user?.role === 'admin'} isPaid={Boolean(paid)} /> : <ClassicScanner />}
    </View>
  );
}
