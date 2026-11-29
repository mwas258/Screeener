import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  Modal,
  Image,
} from 'react-native';
import {
  Search,
  Gift,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Sparkles,
  ChevronRight,
  AlertTriangle,
  Award,
  Layers,
  X,
  ExternalLink,
} from 'lucide-react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../src/services/api';

const CATEGORIES = [
  { id: 'all', label: 'All Waves' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'new', label: 'New' },
  { id: 'live', label: 'Live candidates' },
  { id: 'speculative', label: 'Speculative' },
  { id: 'testnets', label: 'Testnets ($0)' },
  { id: 'points', label: 'Points Programs' },
  { id: 'quests', label: 'Quests' },
];

function AirdropLogo({ item }: { item: any }) {
  let host = '';
  try { host = item.websiteUrl ? new URL(item.websiteUrl).hostname : ''; } catch { /* ignore */ }
  const sources = [item.logoUrl, host ? `https://www.google.com/s2/favicons?domain=${host}&sz=64` : ''].filter(Boolean) as string[];
  const [i, setI] = useState(0);
  if (i >= sources.length) {
    return (
      <View style={{ width: 40, height: 40, borderRadius: 12 }} className="bg-slate-800 items-center justify-center">
        <Text className="text-emerald-400 font-bold">{String(item.name || '?').charAt(0).toUpperCase()}</Text>
      </View>
    );
  }
  return <Image source={{ uri: sources[i] }} onError={() => setI(i + 1)} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff' }} />;
}

export default function AirdropsScreen() {
  const queryClient = useQueryClient();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAirdrop, setSelectedAirdrop] = useState<any | null>(null);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);

  // Fetch verified airdrops list
  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['airdrops_list', selectedCategory],
    queryFn: () => api.getAirdrops({ category: selectedCategory }),
  });

  // Fetch portfolio stats
  const { data: portData } = useQuery({
    queryKey: ['airdrop_portfolio'],
    queryFn: () => api.getAirdropPortfolio(),
  });

  // Toggle task mutation
  const toggleTaskMutation = useMutation({
    mutationFn: ({ airdropId, taskId }: { airdropId: string; taskId: string }) =>
      api.toggleAirdropTask(airdropId, taskId),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['airdrops_list'] });
      queryClient.invalidateQueries({ queryKey: ['airdrop_portfolio'] });
      if (selectedAirdrop && selectedAirdrop.id === vars.airdropId) {
        setSelectedAirdrop((prev: any) =>
          prev ? { ...prev, userTracking: res.userTracking } : null
        );
      }
    },
  });

  const airdrops = (data?.airdrops || []).filter((item: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.network.toLowerCase().includes(q) ||
      (item.symbol && item.symbol.toLowerCase().includes(q))
    );
  });

  const portfolio = portData?.portfolio || {
    activeCount: 0,
    totalTasksCompleted: 0,
    totalEstimatedRewardsUsd: 0,
  };

  return (
    <View className="flex-1 bg-slate-950">
      {/* Search & Top Action Bar */}
      <View className="px-4 py-3 bg-slate-900 border-b border-slate-800">
        <View className="flex-row items-center justify-between mb-2.5">
          <View className="flex-row items-center gap-1.5">
            <Gift color="#10b981" size={18} />
            <Text className="text-white font-bold text-base">Airdrops & Waves</Text>
          </View>
          <TouchableOpacity
            onPress={() => setIsSecurityModalOpen(true)}
            className="flex-row items-center gap-1 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg"
          >
            <ShieldAlert color="#fbbf24" size={13} />
            <Text className="text-amber-400 font-semibold text-xs">Security</Text>
          </TouchableOpacity>
        </View>

        {/* Search Input */}
        <View className="flex-row items-center bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 mb-2.5">
          <Search color="#94a3b8" size={16} />
          <TextInput
            placeholder="Search verified crypto waves..."
            placeholderTextColor="#64748b"
            value={searchQuery}
            onChangeText={setSearchQuery}
            className="flex-1 text-white text-sm ml-2 p-0"
          />
        </View>

        {/* Categories Horizontal Scroll */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2">
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                onPress={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg border ${
                  isSelected
                    ? 'bg-emerald-500/20 border-emerald-500/50'
                    : 'bg-slate-950 border-slate-800'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isSelected ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Main List */}
      <ScrollView
        className="flex-1 px-4 py-3"
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor="#10b981"
            colors={['#10b981']}
          />
        }
      >
        {/* Quick Stats Strip */}
        <View className="flex-row justify-between bg-slate-900 border border-slate-800 rounded-2xl p-3 mb-3">
          <View>
            <Text className="text-[10px] text-slate-400 uppercase font-medium">Active Farming</Text>
            <Text className="text-sm font-bold text-white mt-0.5">{portfolio.activeCount} Projects</Text>
          </View>
          <View>
            <Text className="text-[10px] text-slate-400 uppercase font-medium">Tasks Done</Text>
            <Text className="text-sm font-bold text-emerald-400 mt-0.5">{portfolio.totalTasksCompleted}</Text>
          </View>
          <View>
            <Text className="text-[10px] text-slate-400 uppercase font-medium">Recorded Value</Text>
            <Text className="text-sm font-bold text-emerald-400 mt-0.5">
              ${portfolio.totalEstimatedRewardsUsd}
            </Text>
          </View>
        </View>

        {isLoading ? (
          <View className="py-12 items-center justify-center">
            <Text className="text-slate-400 text-xs">Loading verified opportunities...</Text>
          </View>
        ) : airdrops.length === 0 ? (
          <View className="py-12 items-center justify-center bg-slate-900 rounded-2xl border border-slate-800 p-6">
            <AlertTriangle color="#fbbf24" size={28} />
            <Text className="text-white font-bold text-sm mt-2">No Waves Found</Text>
            <Text className="text-slate-400 text-xs text-center mt-1">
              No airdrops match the current category. Adjust filters to view all verified campaigns.
            </Text>
          </View>
        ) : (
          airdrops.map((item: any) => {
            const userTracking = item.userTracking;
            const completedCount = item.tasks.filter((t: any) =>
              userTracking?.completedTaskIds?.includes(t.id)
            ).length;
            const totalTasks = item.tasks.length;
            const progress = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => setSelectedAirdrop(item)}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-3 space-y-3"
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5 flex-wrap">
                    <View className="bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                      <Text className="text-[10px] font-bold text-slate-300">{item.network}</Text>
                    </View>

                    {item.rewardStatus === 'confirmed' ? (
                      <View className="bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded flex-row items-center gap-1">
                        <CheckCircle2 color="#34d399" size={10} />
                        <Text className="text-[10px] font-bold text-emerald-400">CONFIRMED</Text>
                      </View>
                    ) : item.rewardStatus === 'speculative' ? (
                      <View className="bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded flex-row items-center gap-1">
                        <AlertTriangle color="#fbbf24" size={10} />
                        <Text className="text-[10px] font-bold text-amber-400">SPECULATIVE</Text>
                      </View>
                    ) : (
                      <View className="bg-blue-500/10 border border-blue-500/30 px-2 py-0.5 rounded flex-row items-center gap-1">
                        <Award color="#60a5fa" size={10} />
                        <Text className="text-[10px] font-bold text-blue-400">POINTS WAVE</Text>
                      </View>
                    )}
                    {item.isNew && (
                      <View className="bg-amber-400 px-2 py-0.5 rounded">
                        <Text className="text-[10px] font-bold text-slate-900">NEW</Text>
                      </View>
                    )}
                    {item.isLive && (
                      <View className="bg-blue-500/10 border border-blue-500/30 px-2 py-0.5 rounded">
                        <Text className="text-[10px] font-bold text-blue-400">LIVE DATA</Text>
                      </View>
                    )}
                  </View>

                  <View className="bg-slate-950 px-2 py-0.5 rounded-lg border border-slate-800">
                    <Text className="text-xs font-bold text-emerald-400">
                      {item.score}<Text className="text-[10px] text-slate-500">/100</Text>
                    </Text>
                  </View>
                </View>

                {/* Name & Summary */}
                <View className="flex-row items-start gap-3">
                  <AirdropLogo item={item} />
                  <View className="flex-1">
                  <View className="flex-row items-center gap-1.5">
                    <Text className="text-white font-bold text-sm">{item.name}</Text>
                    {item.symbol && (
                      <Text className="text-emerald-400 font-mono text-xs">${item.symbol}</Text>
                    )}
                  </View>
                  <Text className="text-slate-300 text-xs mt-1" numberOfLines={2}>
                    {item.summary}
                  </Text>
                  </View>
                </View>

                {/* Quick Info Grid */}
                <View className="flex-row justify-between bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <View>
                    <Text className="text-[10px] text-slate-500">Cost</Text>
                    <Text className="text-xs font-semibold text-slate-200">{item.costEstimateLabel}</Text>
                  </View>
                  <View>
                    <Text className="text-[10px] text-slate-500">Risk</Text>
                    <Text
                      className={`text-xs font-semibold capitalize ${
                        item.riskLevel === 'low' ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {item.riskLevel}
                    </Text>
                  </View>
                  <View>
                    <Text className="text-[10px] text-slate-500">Deadline</Text>
                    <Text className="text-xs font-semibold text-slate-200">{item.deadline}</Text>
                  </View>
                </View>

                {/* Task Progress Bar */}
                <View>
                  <View className="flex-row justify-between items-center mb-1">
                    <Text className="text-[11px] text-slate-400">
                      {completedCount}/{totalTasks} Tasks Done ({progress}%)
                    </Text>
                    <ChevronRight color="#94a3b8" size={14} />
                  </View>
                  <View className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden">
                    <View
                      className="bg-[#FFC107] h-full"
                      style={{ width: `${progress}%` }}
                    />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* Detail Modal */}
      {selectedAirdrop && (
        <Modal
          visible={!!selectedAirdrop}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setSelectedAirdrop(null)}
        >
          <View className="flex-1 bg-black/80 justify-end">
            <View className="bg-slate-900 border-t border-slate-800 rounded-t-3xl max-h-[85%] p-5 space-y-4">
              <View className="flex-row justify-between items-center border-b border-slate-800 pb-3">
                <View>
                  <Text className="text-white font-bold text-lg">{selectedAirdrop.name}</Text>
                  <Text className="text-slate-400 text-xs">
                    {selectedAirdrop.network} • Score: {selectedAirdrop.score}/100
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setSelectedAirdrop(null)}
                  className="p-1 rounded-lg bg-slate-800"
                >
                  <X color="#94a3b8" size={18} />
                </TouchableOpacity>
              </View>

              <ScrollView className="space-y-4">
                <Text className="text-slate-300 text-xs leading-relaxed">
                  {selectedAirdrop.detailedAnalysis}
                </Text>

                {/* Tasks List */}
                <Text className="text-white font-bold text-xs uppercase tracking-wider mt-2">
                  Actionable Tasks Checklist
                </Text>
                {selectedAirdrop.tasks.map((task: any) => {
                  const isDone = selectedAirdrop.userTracking?.completedTaskIds?.includes(task.id);
                  return (
                    <TouchableOpacity
                      key={task.id}
                      onPress={() =>
                        toggleTaskMutation.mutate({
                          airdropId: selectedAirdrop.id,
                          taskId: task.id,
                        })
                      }
                      className={`p-3 rounded-xl border flex-row items-center gap-3 ${
                        isDone
                          ? 'bg-emerald-950/20 border-emerald-800/40'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <View
                        className={`w-5 h-5 rounded-md items-center justify-center border ${
                          isDone
                            ? 'bg-[#FFC107] border-[#FFC107]'
                            : 'border-slate-700 bg-slate-900'
                        }`}
                      >
                        {isDone && <CheckCircle2 color="#020617" size={14} />}
                      </View>
                      <View className="flex-1">
                        <Text
                          className={`text-xs font-semibold ${
                            isDone ? 'line-through text-slate-500' : 'text-white'
                          }`}
                        >
                          {task.title}
                        </Text>
                        <Text className="text-[11px] text-slate-400 mt-0.5">
                          {task.description}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* Security Guide Modal */}
      {isSecurityModalOpen && (
        <Modal
          visible={isSecurityModalOpen}
          animationType="fade"
          transparent={true}
          onRequestClose={() => setIsSecurityModalOpen(false)}
        >
          <View className="flex-1 bg-black/80 items-center justify-center p-4">
            <View className="bg-slate-900 border border-slate-800 rounded-2xl w-full p-5 space-y-3">
              <View className="flex-row justify-between items-center border-b border-slate-800 pb-3">
                <Text className="text-white font-bold text-base">Anti-Drainer Security</Text>
                <TouchableOpacity onPress={() => setIsSecurityModalOpen(false)}>
                  <X color="#94a3b8" size={18} />
                </TouchableOpacity>
              </View>
              <Text className="text-red-400 text-xs font-semibold">
                NEVER enter your 12/24-word seed phrase on any testnet or airdrop site.
              </Text>
              <Text className="text-slate-300 text-xs leading-relaxed">
                Always use isolated burner wallets for testnet faucets. Never sign unknown Permit2 signatures. Check URLs against official foundations.
              </Text>
              <TouchableOpacity
                onPress={() => setIsSecurityModalOpen(false)}
                className="bg-[#FFC107] p-2.5 rounded-xl items-center mt-2"
              >
                <Text className="text-white font-bold text-xs">Got it, stay safe</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}
