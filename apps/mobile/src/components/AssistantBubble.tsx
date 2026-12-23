import React, { useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { MessageCircle, X, Send } from 'lucide-react-native';
import { api } from '../services/api';

type Turn = { role: 'user' | 'assistant'; content: string };
const GREETING: Turn = { role: 'assistant', content: 'Hi! I am the support assistant. Ask me about the app, or tap "Send to admin" to reach a real person.' };

/** Floating help bubble. Answers questions; "Send to admin" turns the conversation into a support ticket. */
export default function AssistantBubble() {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([GREETING]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [escalate, setEscalate] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const real = (list: Turn[]) => list.filter((t) => t !== GREETING);

  const ask = async () => {
    const q = text.trim();
    if (!q || busy) return;
    const next: Turn[] = [...turns, { role: 'user', content: q }];
    setTurns(next); setText(''); setErr(null); setBusy(true);
    try {
      const data = await api.call('/assistant', 'POST', { messages: real(next) });
      setTurns([...next, { role: 'assistant', content: data.reply }]);
      if (data.suggestEscalate) setEscalate(true);
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };

  const sendToAdmin = async () => {
    setBusy(true); setErr(null);
    try {
      const data = await api.call('/assistant/escalate', 'POST', { messages: real(turns), note: text.trim(), platform: 'android' });
      setSent(data.id); setText('');
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        accessibilityLabel="Open support assistant"
        className="absolute right-4 bottom-4 bg-[#FFC107] rounded-full items-center justify-center"
        style={{ width: 56, height: 56, elevation: 6 }}
      >
        <MessageCircle color="#000" size={26} />
      </TouchableOpacity>
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 justify-end bg-black/50">
          <View className="bg-slate-900 border-t border-slate-800 rounded-t-3xl" style={{ maxHeight: '80%' }}>
            <View className="flex-row items-center justify-between px-4 pt-3">
              <Text className="text-white font-bold text-base">Support assistant</Text>
              <TouchableOpacity onPress={() => setOpen(false)} accessibilityLabel="Close" style={{ width: 48, height: 48 }} className="items-center justify-center"><X color="#94a3b8" size={22} /></TouchableOpacity>
            </View>
            <ScrollView ref={scroll} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} className="px-4" style={{ minHeight: 160 }} keyboardShouldPersistTaps="handled">
              {turns.map((t, i) => (
                <View key={i} className={`mb-2 max-w-[85%] rounded-2xl px-3 py-2 ${t.role === 'user' ? 'self-end bg-[#FFC107]' : 'self-start bg-slate-950 border border-slate-800'}`}>
                  <Text className={t.role === 'user' ? 'text-black text-sm' : 'text-white text-sm'}>{t.content}</Text>
                </View>
              ))}
              {busy && <Text className="text-slate-400 text-xs mb-2">Typing…</Text>}
              {!!sent && <Text className="text-emerald-400 text-sm mb-2">Sent to the admin (ticket {sent}). They will reply to your account email.</Text>}
              {!!err && <Text className="text-rose-400 text-sm mb-2">{err}</Text>}
            </ScrollView>
            <View className="px-4 pt-2">
              <TouchableOpacity onPress={sendToAdmin} disabled={busy || !!sent || turns.length < 2} className={`rounded-xl items-center justify-center border ${escalate && !sent ? 'bg-[#FFC107] border-[#FFC107]' : 'border-slate-700'} ${busy || !!sent || turns.length < 2 ? 'opacity-40' : ''}`} style={{ minHeight: 48 }}>
                <Text className={`font-bold text-sm ${escalate && !sent ? 'text-black' : 'text-white'}`}>Send to admin</Text>
              </TouchableOpacity>
            </View>
            <View className="flex-row gap-2 p-4">
              <TextInput value={text} onChangeText={setText} maxLength={800} placeholder="Type your question…" placeholderTextColor="#64748b" onSubmitEditing={ask} returnKeyType="send" className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 text-white text-sm" style={{ minHeight: 48 }} />
              <TouchableOpacity onPress={ask} disabled={busy || !text.trim()} accessibilityLabel="Send" className={`bg-[#FFC107] rounded-xl items-center justify-center ${busy || !text.trim() ? 'opacity-40' : ''}`} style={{ width: 52, minHeight: 48 }}><Send color="#000" size={18} /></TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
