import React, { useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check, Eye, EyeOff, Lock, Mail, User } from 'lucide-react-native';
import { useAuth } from '../src/auth/AuthContext';
import { API_BASE_URL, api } from '../src/services/api';

const GOLD = '#FFC107';
const SITE = API_BASE_URL.replace(/\/api\/?$/, '');

const rules = [
  { label: 'At least 8 characters', test: (p: string) => p.length >= 8 },
  { label: 'One uppercase letter', test: (p: string) => /[A-Z]/.test(p) },
  { label: 'One number', test: (p: string) => /\d/.test(p) },
];

export default function SignInScreen() {
  const { signIn, signUp, signInWithGoogle } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSignUp = mode === 'signup';

  const submit = async () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address');
    if (isSignUp) {
      if (name.trim().length < 2) return setError('Enter your name');
      if (!rules.every(r => r.test(password))) return setError('Choose a stronger password (see the checklist)');
      if (password !== confirm) return setError('Passwords do not match');
      if (!agreed) return setError('Please accept the risk notice, Terms and Privacy Policy');
    } else if (!password) {
      return setError('Enter your password');
    }
    setBusy(true);
    try {
      if (isSignUp) await signUp(email, password, name);
      else await signIn(email, password);
      // On success the root layout sees the new session and moves to the app
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setError(err?.message || 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const inputClass = 'bg-slate-900 border border-slate-700 rounded-xl px-3 py-3 text-white text-sm flex-1';

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-slate-950">
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 64 }} keyboardShouldPersistTaps="handled">
        <View className="items-center mb-8">
          <View
            style={{ borderColor: GOLD }}
            className="w-16 h-16 rounded-full border-4 items-center justify-center mb-3"
          >
            <Text style={{ color: GOLD }} className="text-2xl font-black">⇄</Text>
          </View>
          <Text className="text-white text-2xl font-extrabold">Arbitrage Finder</Text>
          <Text className="text-slate-400 text-sm mt-1 text-center">
            {isSignUp ? 'Create your account' : 'Sign in to see live spreads'}
          </Text>
        </View>

        <View className="flex-row bg-slate-900 border border-slate-800 rounded-2xl p-1 mb-5">
          {(['signin', 'signup'] as const).map(m => (
            <Pressable
              key={m}
              onPress={() => {
                setMode(m);
                setError(null);
              }}
              style={mode === m ? { backgroundColor: GOLD } : undefined}
              className="flex-1 py-2.5 rounded-xl items-center"
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === m }}
            >
              <Text className={mode === m ? 'text-black font-bold' : 'text-slate-400 font-semibold'}>
                {m === 'signin' ? 'Sign in' : 'Sign up'}
              </Text>
            </Pressable>
          ))}
        </View>

        {isSignUp && (
          <View className="mb-3">
            <Text className="text-slate-300 text-xs mb-1.5">Display name</Text>
            <View className="flex-row items-center gap-2">
              <User color="#64748b" size={18} />
              <TextInput
                className={inputClass}
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                placeholderTextColor="#64748b"
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
              />
            </View>
          </View>
        )}

        <View className="mb-3">
          <Text className="text-slate-300 text-xs mb-1.5">Email</Text>
          <View className="flex-row items-center gap-2">
            <Mail color="#64748b" size={18} />
            <TextInput
              className={inputClass}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor="#64748b"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
            />
          </View>
        </View>

        <View className="mb-3">
          <Text className="text-slate-300 text-xs mb-1.5">Password</Text>
          <View className="flex-row items-center gap-2">
            <Lock color="#64748b" size={18} />
            <TextInput
              className={inputClass}
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor="#64748b"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              textContentType={isSignUp ? 'newPassword' : 'password'}
            />
            <Pressable onPress={() => setShowPassword(v => !v)} accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} hitSlop={10}>
              {showPassword ? <EyeOff color="#64748b" size={18} /> : <Eye color="#64748b" size={18} />}
            </Pressable>
          </View>
        </View>

        {!isSignUp && (
          <Pressable
            onPress={async () => {
              if (!/^\S+@\S+\.\S+$/.test(email.trim())) return Alert.alert('Forgot password', 'Type your email above first.');
              try {
                const r = await api.forgotPassword(email.trim().toLowerCase());
                Alert.alert('Forgot password', r.emailEnabled
                  ? 'If that email has an account, a reset link is on its way. Open it in your phone browser. It works for 30 minutes.'
                  : 'Email sending is not set up yet. Ask the administrator for a reset link and open it in your phone browser.');
              } catch (e: any) { Alert.alert('Forgot password', e.message); }
            }}
            accessibilityRole="button"
            className="mb-3 self-start justify-center"
            style={{ minHeight: 44 }}
          >
            <Text className="text-[#FFC107] text-xs font-bold">Forgot password?</Text>
          </Pressable>
        )}

        {isSignUp && (
          <>
            <View className="mb-3 pl-7">
              {rules.map(r => {
                const ok = r.test(password);
                return (
                  <View key={r.label} className="flex-row items-center gap-1.5 mb-0.5">
                    <Check color={ok ? '#10b981' : '#475569'} size={13} />
                    <Text className={ok ? 'text-emerald-400 text-xs' : 'text-slate-500 text-xs'}>{r.label}</Text>
                  </View>
                );
              })}
            </View>

            <View className="mb-4">
              <Text className="text-slate-300 text-xs mb-1.5">Confirm password</Text>
              <View className="flex-row items-center gap-2">
                <Lock color="#64748b" size={18} />
                <TextInput
                  className={inputClass}
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder="Repeat password"
                  placeholderTextColor="#64748b"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="new-password"
                />
              </View>
            </View>

            <Pressable onPress={() => setAgreed(v => !v)} className="flex-row items-start gap-2.5 mb-4" accessibilityRole="checkbox" accessibilityState={{ checked: agreed }}>
              <View
                style={agreed ? { backgroundColor: GOLD, borderColor: GOLD } : undefined}
                className="w-5 h-5 rounded border border-slate-600 items-center justify-center mt-0.5"
              >
                {agreed && <Check color="#2C2C2E" size={14} />}
              </View>
              <Text className="flex-1 text-slate-400 text-xs leading-4">
                I understand arbitrage carries risk and displayed profits are estimates, and I agree to the Terms of Service and{' '}
                <Text style={{ color: GOLD }} onPress={() => Linking.openURL(`${SITE}/privacy.html`)}>
                  Privacy Policy
                </Text>
                .
              </Text>
            </Pressable>
          </>
        )}

        {error && (
          <View accessibilityRole="alert" className="bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2.5 mb-4">
            <Text className="text-rose-400 text-xs">{error}</Text>
          </View>
        )}

        <Pressable
          onPress={submit}
          disabled={busy}
          style={{ backgroundColor: GOLD, opacity: busy ? 0.6 : 1 }}
          className="rounded-xl py-3.5 items-center flex-row justify-center gap-2"
        >
          {busy && <ActivityIndicator color="#2C2C2E" />}
          <Text className="text-black font-bold text-sm">{isSignUp ? 'Create account' : 'Sign in'}</Text>
        </Pressable>

        <View className="flex-row items-center my-4">
          <View className="flex-1 h-px bg-slate-800" />
          <Text className="text-slate-500 text-xs mx-3">or</Text>
          <View className="flex-1 h-px bg-slate-800" />
        </View>
        <Pressable
          onPress={google}
          disabled={busy}
          style={{ opacity: busy ? 0.6 : 1 }}
          className="rounded-xl py-3.5 items-center border border-slate-700 bg-slate-900 flex-row justify-center gap-2"
        >
          <Text className="text-white font-bold text-sm">G  Continue with Google</Text>
        </Pressable>

        <Text className="text-slate-500 text-[11px] text-center mt-6 leading-4">
          We never ask for exchange API keys with withdrawal permission or wallet keys.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
