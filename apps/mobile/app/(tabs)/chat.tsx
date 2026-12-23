import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl, TextInput, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, RefreshCw, Send, ThumbsUp, Trash2, MessageSquare } from 'lucide-react-native';
import { api } from '../../src/services/api';

type Filter = 'all' | 'spreads' | 'alpha';
interface ChatMsg {
  id: string;
  sender: string;
  badge: string;
  category: 'spreads' | 'alpha';
  text: string;
  likes: number;
  likedByMe: boolean;
  mine: boolean;
  createdAt: string;
}

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'spreads', label: 'Spreads' },
  { id: 'alpha', label: 'Airdrops' },
];
const POLL_MS = 5000;

function timeAgo(iso: string): string {
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function ChatScreen() {
  const router = useRouter();
  const { data: meData } = useQuery({ queryKey: ['me'], queryFn: () => api.getMe(), retry: false });
  const me = meData?.user;
  const isAdmin = me?.role === 'admin';

  const [filter, setFilter] = useState<Filter>('all');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [focused, setFocused] = useState(false);
  const filterRef = useRef<Filter>(filter);
  filterRef.current = filter;
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    const cat = filterRef.current;
    try {
      const res = await api.call(`/chat${cat === 'all' ? '' : `?category=${cat}`}`);
      if (id !== reqId.current) return; // stale response
      setMessages(res?.messages || []);
      setError(null);
    } catch (e: any) {
      if (id !== reqId.current) return;
      setError(e?.message || 'Could not load chat');
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  useEffect(() => {
    if (!focused) return;
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [focused, filter, load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await api.call('/chat', 'POST', { text, category: filter === 'alpha' ? 'alpha' : 'spreads' });
      setMessages(prev => [res.message, ...prev]);
      setDraft('');
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Could not send');
    } finally {
      setSending(false);
    }
  };

  const like = async (id: string) => {
    if (!me) {
      setError('Sign in to like messages');
      return;
    }
    try {
      const res = await api.call(`/chat/${id}/like`, 'POST');
      setMessages(prev => prev.map(m => (m.id === id ? { ...m, likes: res.likes, likedByMe: res.likedByMe } : m)));
    } catch (e: any) {
      setError(e?.message || 'Could not like message');
    }
  };

  const doDelete = async (id: string) => {
    try {
      await api.call(`/chat/${id}`, 'DELETE');
      setMessages(prev => prev.filter(m => m.id !== id));
    } catch (e: any) {
      setError(e?.message || 'Could not delete message');
    }
  };

  const confirmDelete = (id: string) =>
    Alert.alert('Delete message', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => doDelete(id) },
    ]);

  const renderItem = ({ item }: { item: ChatMsg }) => (
    <View className="bg-slate-900 border border-slate-800 rounded-2xl p-3 mb-2">
      <View className="flex-row items-center justify-between mb-1">
        <View className="flex-row items-center flex-1 gap-2">
          <Text className="text-white font-bold text-xs flex-shrink" numberOfLines={1}>{item.sender}</Text>
          <View className="bg-[#FFC107]/10 border border-[#FFC107]/20 px-1.5 py-0.5 rounded-full">
            <Text className="text-[#FFC107] text-[9px] font-extrabold font-mono">{item.badge}</Text>
          </View>
        </View>
        <Text className="text-slate-500 text-[10px] font-mono ml-2">{timeAgo(item.createdAt)}</Text>
      </View>
      <Text className="text-slate-300 text-sm leading-5">{item.text}</Text>
      <View className="flex-row items-center justify-end gap-2 mt-1">
        {(item.mine || isAdmin) && (
          <TouchableOpacity
            onPress={() => confirmDelete(item.id)}
            accessibilityLabel="Delete message"
            className="flex-row items-center gap-1 px-3"
            style={{ minHeight: 48, justifyContent: 'center' }}
          >
            <Trash2 color="#64748b" size={14} />
            <Text className="text-slate-500 text-xs">Delete</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => like(item.id)}
          accessibilityLabel="Like message"
          className="flex-row items-center gap-1 px-3"
          style={{ minHeight: 48, justifyContent: 'center' }}
        >
          <ThumbsUp color={item.likedByMe ? '#FFC107' : '#94a3b8'} size={14} fill={item.likedByMe ? '#FFC107' : 'none'} />
          <Text className={`text-xs ${item.likedByMe ? 'text-[#FFC107] font-bold' : 'text-slate-400'}`}>{item.likes}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-slate-950"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <View className="px-4 py-3 bg-slate-900 border-b border-slate-800">
        <View className="flex-row bg-slate-950 border border-slate-800 rounded-2xl p-1">
          {FILTERS.map(f => (
            <TouchableOpacity
              key={f.id}
              onPress={() => {
                setFilter(f.id);
                setLoading(true);
              }}
              className={`flex-1 items-center justify-center rounded-xl ${filter === f.id ? 'bg-[#FFC107]' : ''}`}
              style={{ minHeight: 48 }}
            >
              <Text className={`text-xs font-bold ${filter === f.id ? 'text-black' : 'text-slate-400'}`}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text className="text-[#FFC107] text-[11px] mt-2">Need the admin? Type @admin in your message and the assistant answers here.</Text>
        <Text className="text-slate-500 text-[11px] mt-2">No links, no advice-giving, never share keys or codes.</Text>
      </View>

      {error && (
        <View className="flex-row items-center bg-amber-500/10 border border-amber-500/30 rounded-xl mx-4 mt-3 px-3 py-2">
          <AlertCircle color="#f59e0b" size={16} />
          <Text className="flex-1 text-amber-400 text-xs ml-2">{error}</Text>
          <TouchableOpacity onPress={load} className="flex-row items-center gap-1 px-2" style={{ minHeight: 48, justifyContent: 'center' }}>
            <RefreshCw color="#FFC107" size={12} />
            <Text className="text-[#FFC107] text-xs font-semibold">Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        className="flex-1 px-4 pt-3"
        data={messages}
        keyExtractor={m => m.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FFC107" />}
        ListEmptyComponent={
          !loading && !error ? (
            <View className="items-center py-10">
              <MessageSquare color="#64748b" size={32} />
              <Text className="text-slate-500 text-xs mt-3">No messages yet. Be the first to share a signal.</Text>
            </View>
          ) : null
        }
      />

      <View className="px-4 py-3 bg-slate-900 border-t border-slate-800">
        {me ? (
          <View className="flex-row items-center gap-2">
            <TextInput
              value={draft}
              onChangeText={setDraft}
              maxLength={400}
              placeholder={filter === 'alpha' ? 'Share airdrop alpha...' : 'Share an arbitrage signal...'}
              placeholderTextColor="#64748b"
              onSubmitEditing={send}
              returnKeyType="send"
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 text-white text-sm"
              style={{ minHeight: 48 }}
            />
            <TouchableOpacity
              onPress={send}
              disabled={sending || !draft.trim()}
              accessibilityLabel="Send message"
              className="bg-[#FFC107] rounded-xl items-center justify-center"
              style={{ width: 48, height: 48, opacity: sending || !draft.trim() ? 0.5 : 1 }}
            >
              <Send color="#020617" size={18} />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            onPress={() => router.push('/sign-in' as any)}
            className="bg-[#FFC107] rounded-xl items-center justify-center"
            style={{ minHeight: 48 }}
          >
            <Text className="text-black font-bold text-sm">Sign in to join the chat</Text>
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
