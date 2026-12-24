import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useEffect } from 'react';
import { ActivityIndicator, Alert, Linking, View } from 'react-native';
import { checkForUpdate, APK_URL } from '../src/services/updates';
import { AuthProvider, useAuth } from '../src/auth/AuthContext';
import '../global.css';
import { ThemeProvider, useTheme } from '../src/theme';

const queryClient = new QueryClient();

// Signed-out people only ever see the sign-in screen; signed-in people never see it.
function AuthGate({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const { bg } = useTheme();
  const segments = useSegments();
  const router = useRouter();
  const onSignIn = segments[0] === 'sign-in';

  useEffect(() => {
    if (status === 'signedOut' && !onSignIn) router.replace('/sign-in' as any);
    if (status === 'signedIn' && onSignIn) router.replace('/' as any);
  }, [status, onSignIn, router]);

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#FFC107" size="large" />
      </View>
    );
  }
  return <>{children}</>;
}

function UpdatePrompt() {
  useEffect(() => {
    let alive = true;
    checkForUpdate().then((u) => {
      if (!alive || !u.available) return;
      Alert.alert('Update available', `A newer version (build ${u.latest}${u.sizeMb ? `, ${u.sizeMb} MB` : ''}) is ready. You have build ${u.installed}. Download it and install it over this app. Your account and data stay.`, [
        { text: 'Later', style: 'cancel' },
        { text: 'Download', onPress: () => Linking.openURL(APK_URL).catch(() => {}) },
      ]);
    }).catch(() => { /* offline or the site is down: stay quiet */ });
    return () => { alive = false; };
  }, []);
  return null;
}

function ThemedRoot({ children }: { children: React.ReactNode }) {
  const { themeVars } = useTheme();
  return (
    <View style={[{ flex: 1 }, themeVars]}>
      <StatusBar style="dark" />
      <UpdatePrompt />
      {children}
    </View>
  );
}

function RootStack() {
  const { bg } = useTheme();
  return (
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: '#FFC107' },
          headerTintColor: '#1A1A1A',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="delete-account" options={{ title: 'Delete Account', presentation: 'modal' }} />
        <Stack.Screen
          name="opportunity/[id]"
          options={{ title: 'Arbitrage Details', presentation: 'card' }}
        />
        <Stack.Screen
          name="subscription"
          options={{ title: 'Subscription Plans', presentation: 'modal' }}
        />
        <Stack.Screen name="fast" options={{ headerShown: false, presentation: 'card' }} />
        <Stack.Screen name="dex" options={{ headerShown: false, presentation: 'card' }} />
        <Stack.Screen name="triangular" options={{ headerShown: false, presentation: 'card' }} />
        <Stack.Screen name="exchanges" options={{ title: 'Exchange Links', presentation: 'card' }} />
        <Stack.Screen name="security" options={{ title: 'Security Guide', presentation: 'card' }} />
        <Stack.Screen name="support" options={{ title: 'Contact Support', presentation: 'card' }} />
        <Stack.Screen name="rewards" options={{ title: 'Daily Rewards', presentation: 'card' }} />
        <Stack.Screen
          name="alerts"
          options={{ title: 'Alert Rules', presentation: 'card' }}
        />
      </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <ThemedRoot>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <AuthGate>
              <RootStack />
            </AuthGate>
          </AuthProvider>
        </QueryClientProvider>
      </ThemedRoot>
    </ThemeProvider>
  );
}
