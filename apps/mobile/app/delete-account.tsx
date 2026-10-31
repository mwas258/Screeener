import React, { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useAuth } from '../src/auth/AuthContext';
import { API_BASE_URL } from '../src/services/api';

export default function DeleteAccountScreen() {
  const { user, deleteAccount } = useAuth();
  const hasPassword = Boolean(user?.hasPassword);
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(hasPassword ? { password: secret } : { confirm: secret });
      // Session is cleared, the root layout returns to the sign-in screen
    } catch (err: any) {
      setError(err?.message || 'Could not delete the account');
      setBusy(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-slate-950 px-5 pt-6" keyboardShouldPersistTaps="handled">
      <Text className="text-white text-lg font-bold mb-2">Delete your account</Text>
      <Text className="text-slate-300 text-sm leading-5 mb-3">
        This permanently deletes your profile, saved opportunities, alerts, airdrop tracking and rewards. It cannot be undone.
      </Text>
      <Text className="text-slate-400 text-xs leading-4 mb-5">
        Payment records are kept without your personal details for accounting. An active subscription is not refunded.
      </Text>

      <Text className="text-slate-300 text-xs mb-1.5">{hasPassword ? 'Enter your password to confirm' : 'Type DELETE to confirm'}</Text>
      <TextInput
        className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-3 text-white text-sm mb-3"
        value={secret}
        onChangeText={setSecret}
        secureTextEntry={hasPassword}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={hasPassword ? 'Password' : 'DELETE'}
        placeholderTextColor="#64748b"
      />

      {error && (
        <View accessibilityRole="alert" className="bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2.5 mb-3">
          <Text className="text-rose-400 text-xs">{error}</Text>
        </View>
      )}

      <Pressable
        onPress={submit}
        disabled={busy || !secret}
        style={{ opacity: busy || !secret ? 0.5 : 1 }}
        className="bg-rose-500 rounded-xl py-3.5 items-center flex-row justify-center gap-2"
      >
        {busy && <ActivityIndicator color="#ffffff" />}
        <Text className="text-white font-bold text-sm">Delete my account</Text>
      </Pressable>

      <Text
        className="text-slate-500 text-xs text-center mt-5 underline"
        onPress={() => Linking.openURL(`${API_BASE_URL.replace(/\/api\/?$/, '')}/delete-account.html`)}
      >
        Other ways to request deletion
      </Text>
    </ScrollView>
  );
}
