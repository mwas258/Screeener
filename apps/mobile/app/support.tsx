import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../src/services/api';

const CATEGORIES = ['Payment or subscription', 'Account or sign-in', 'Scanner or prices', 'Airdrops', 'Rewards', 'Bug or crash', 'Other'];

export default function SupportScreen() {
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Prefill from the signed-in account (editable).
  React.useEffect(() => {
    if (me?.user) {
      setName(n => n || (me.user as any).displayName || '');
      setEmail(e => e || (me.user as any).email || '');
    }
  }, [me]);

  const input = 'bg-slate-900 border border-slate-800 rounded-xl px-3 py-3 text-white text-sm';

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await api.sendSupport({ name, email, category, message, platform: `android-${Platform.Version}`, appInfo: 'Arbitrage Finder app' });
      setResult({ ok: true, text: `Thank you. Your message was sent (reference ${r.id}). We will reply to your email.` });
      setMessage('');
    } catch (e: any) {
      setResult({ ok: false, text: e?.message || 'Could not send your message.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-slate-950 px-4 pt-4" keyboardShouldPersistTaps="handled">
      <Text className="text-slate-400 text-xs mb-4">
        Tell us what went wrong and we will reply by email. Never include passwords, seed phrases or exchange API keys.
      </Text>

      <Text className="text-white text-xs font-bold mb-1.5">Your name</Text>
      <TextInput value={name} onChangeText={setName} maxLength={80} className={input} placeholderTextColor="#707B8D" />

      <Text className="text-white text-xs font-bold mt-4 mb-1.5">Email for our reply</Text>
      <TextInput value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" maxLength={160} className={input} placeholderTextColor="#707B8D" />

      <Text className="text-white text-xs font-bold mt-4 mb-1.5">What is this about?</Text>
      <View className="flex-row flex-wrap gap-2">
        {CATEGORIES.map(c => (
          <TouchableOpacity
            key={c}
            onPress={() => setCategory(c)}
            className={`px-3 py-2 rounded-xl border ${category === c ? 'bg-[#FFC107] border-[#FFC107]' : 'bg-slate-900 border-slate-800'}`}
          >
            <Text className={`text-xs font-semibold ${category === c ? 'text-[#1A1A1A]' : 'text-slate-300'}`}>{c}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text className="text-white text-xs font-bold mt-4 mb-1.5">Describe the issue</Text>
      <TextInput
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={4000}
        textAlignVertical="top"
        placeholder="What happened, what you expected, and any payment reference or error message."
        placeholderTextColor="#707B8D"
        className={input}
        style={{ minHeight: 150 }}
      />
      <Text className="text-slate-500 text-[10px] text-right mt-1">{message.length}/4000</Text>

      <TouchableOpacity
        onPress={send}
        disabled={busy}
        style={{ opacity: busy ? 0.6 : 1 }}
        className="bg-[#FFC107] rounded-xl py-3.5 items-center mt-4"
      >
        <Text className="text-[#1A1A1A] font-extrabold">{busy ? 'Sending…' : 'Send message'}</Text>
      </TouchableOpacity>

      {result && (
        <View className="mt-4 p-3 rounded-xl border border-slate-800 bg-slate-900">
          <Text className={result.ok ? 'text-emerald-400 text-xs' : 'text-rose-400 text-xs'}>{result.text}</Text>
        </View>
      )}
      <View className="h-10" />
    </ScrollView>
  );
}
