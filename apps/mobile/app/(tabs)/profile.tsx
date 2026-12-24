import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, Linking } from 'react-native';
import { checkForUpdate, installedBuild, APK_URL } from '../../src/services/updates';
import { useRouter } from 'expo-router';
import { useTheme, type ThemePref } from '../../src/theme';
import { User, Shield, CreditCard, Bell, Sparkles, LogOut, CheckCircle, Smartphone, Trash2, Gem, LifeBuoy, Zap } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/auth/AuthContext';
import AssistantBubble from '../../src/components/AssistantBubble';

export default function ProfileScreen() {
  const router = useRouter();
  const { pref, setPref } = useTheme();
  const { signOut } = useAuth();

  const { data } = useQuery({
    queryKey: ['me'],
    queryFn: () => api.getMe(),
  });

  const user = data?.user;
  const isPro = user?.subscription?.tier === 'pro';

  const handleLogout = () => {
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  return (
    <View className="flex-1 bg-slate-950">
    <ScrollView className="flex-1 px-4 pt-4">
      {/* User Info Card */}
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-4">
        <View className="flex-row items-center gap-3">
          <View className="w-12 h-12 rounded-full bg-slate-800 border border-slate-700 items-center justify-center">
            <User color="#FFC107" size={24} />
          </View>
          <View className="flex-1">
            <Text className="text-white font-bold text-base">{user?.displayName || 'Arbitrage Pro Trader'}</Text>
            <Text className="text-slate-400 text-xs">{user?.email || 'trader@arbitragefinder.pro'}</Text>
          </View>
          <View className={`px-2.5 py-1 rounded-full border ${isPro ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-slate-800 border-slate-700'}`}>
            <Text className={`text-xs font-bold ${isPro ? 'text-emerald-400' : 'text-slate-300'}`}>
              {(user?.subscription?.tier || 'Free').toUpperCase()}
            </Text>
          </View>
        </View>
      </View>

      {/* Subscription Status Card */}
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-4">
        <View className="flex-row items-center justify-between mb-3">
          <View className="flex-row items-center gap-2">
            <Sparkles color="#10b981" size={18} />
            <Text className="text-white font-bold text-sm">Membership & Billing</Text>
          </View>
          <Text className="text-emerald-400 text-xs font-medium">
            {user?.subscription?.status === 'active' ? 'Active' : 'Expired'}
          </Text>
        </View>

        <Text className="text-slate-300 text-xs mb-3">
          {isPro
            ? 'Your Pro Yearly plan gives you 5s real-time odds, M-Pesa automated receipts, and unlimited alert rules.'
            : 'Upgrade to Normal or Pro to access all bookmakers, high-margin arbs, and automated M-Pesa / Wise payments.'}
        </Text>

        <TouchableOpacity
          onPress={() => router.push('/subscription' as any)}
          className="bg-[#FFC107] rounded-xl py-3 items-center flex-row justify-center gap-2"
        >
          <CreditCard color="#ffffff" size={16} />
          <Text className="text-white font-bold text-sm">
            {isPro ? 'Manage Subscription' : 'Upgrade Plan (Save 10% Yearly)'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Settings / Actions */}
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-2 mb-6">
        {(user as any)?.role === 'admin' && (
          <TouchableOpacity
            onPress={() => router.push('/fast' as any)}
            className="flex-row items-center justify-between p-3 border-b border-slate-800/80"
          >
            <View className="flex-row items-center gap-3">
              <Zap color="#FFC107" size={18} />
              <Text className="text-white text-sm font-medium">Screener Fast</Text>
            </View>
            <Text className="text-slate-500 text-xs">→</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => router.push('/support' as any)}
          className="flex-row items-center justify-between p-3 border-b border-slate-800/80"
        >
          <View className="flex-row items-center gap-3">
            <LifeBuoy color="#FFC107" size={18} />
            <Text className="text-white text-sm font-medium">Contact Support</Text>
          </View>
          <Text className="text-slate-500 text-xs">→</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push('/rewards' as any)}
          className="flex-row items-center justify-between p-3 border-b border-slate-800/80"
        >
          <View className="flex-row items-center gap-3">
            <Gem color="#FFC107" size={18} />
            <Text className="text-white text-sm font-medium">Daily Rewards</Text>
          </View>
          <Text className="text-slate-500 text-xs">→</Text>
        </TouchableOpacity>

        <View className="p-3 border-b border-slate-800/80">
          <Text className="text-white text-sm font-medium mb-2">Appearance</Text>
          <View className="flex-row gap-2">
            {(['system', 'light', 'dark'] as ThemePref[]).map((t) => (
              <TouchableOpacity key={t} onPress={() => setPref(t)} accessibilityLabel={`${t} theme`} className={`flex-1 rounded-xl items-center justify-center border ${pref === t ? 'bg-[#FFC107] border-[#FFC107]' : 'border-slate-700'}`} style={{ minHeight: 44 }}>
                <Text className={`text-xs font-bold capitalize ${pref === t ? 'text-black' : 'text-slate-300'}`}>{t}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TouchableOpacity
          onPress={async () => {
            try {
              const u = await checkForUpdate();
              if (!u.available) return Alert.alert('You are up to date', `Installed build ${u.installed}. Latest build ${u.latest}.`);
              Alert.alert('Update available', `Build ${u.latest} is ready (you have ${u.installed}). Install it over this app; your data stays.`, [
                { text: 'Later', style: 'cancel' },
                { text: 'Download', onPress: () => Linking.openURL(APK_URL).catch(() => {}) },
              ]);
            } catch (e: any) { Alert.alert('Could not check for updates', e.message); }
          }}
          className="flex-row items-center justify-between p-3 border-b border-slate-800/80"
        >
          <View className="flex-row items-center gap-3">
            <Text className="text-slate-400">⬇️</Text>
            <Text className="text-white text-sm font-medium">Check for updates</Text>
          </View>
          <Text className="text-slate-500 text-xs">Build {installedBuild() || '?'}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push('/exchanges' as any)}
          className="flex-row items-center justify-between p-3 border-b border-slate-800/80"
        >
          <View className="flex-row items-center gap-3">
            <Text className="text-slate-400">🔗</Text>
            <Text className="text-white text-sm font-medium">Exchange Links</Text>
          </View>
          <Text className="text-slate-500 text-xs">→</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push('/security' as any)}
          className="flex-row items-center justify-between p-3 border-b border-slate-800/80"
        >
          <View className="flex-row items-center gap-3">
            <Text className="text-slate-400">🛡</Text>
            <Text className="text-white text-sm font-medium">Airdrop Security Guide</Text>
          </View>
          <Text className="text-slate-500 text-xs">→</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push('/alerts' as any)}
          className="flex-row items-center justify-between p-3 border-b border-slate-800/80"
        >
          <View className="flex-row items-center gap-3">
            <Bell color="#94a3b8" size={18} />
            <Text className="text-white text-sm font-medium">Alert Rules</Text>
          </View>
          <Text className="text-slate-500 text-xs">→</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push('/subscription' as any)}
          className="flex-row items-center justify-between p-3 border-b border-slate-800/80"
        >
          <View className="flex-row items-center gap-3">
            <Smartphone color="#10b981" size={18} />
            <Text className="text-white text-sm font-medium">Safaricom M-Pesa Buy Goods</Text>
          </View>
          <Text className="text-slate-500 text-xs">→</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleLogout}
          className="flex-row items-center justify-between p-3 border-b border-slate-800/80"
        >
          <View className="flex-row items-center gap-3">
            <LogOut color="#ef4444" size={18} />
            <Text className="text-rose-400 text-sm font-medium">Sign Out</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push('/delete-account' as any)}
          className="flex-row items-center justify-between p-3"
        >
          <View className="flex-row items-center gap-3">
            <Trash2 color="#ef4444" size={18} />
            <Text className="text-rose-400 text-sm font-medium">Delete Account</Text>
          </View>
        </TouchableOpacity>
      </View>
    </ScrollView>
    <AssistantBubble />
    </View>
  );
}
