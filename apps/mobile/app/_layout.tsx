import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from '../src/auth/AuthContext';
import '../global.css';

const queryClient = new QueryClient();

// Signed-out people only ever see the sign-in screen; signed-in people never see it.
function AuthGate({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const onSignIn = segments[0] === 'sign-in';

  useEffect(() => {
    if (status === 'signedOut' && !onSignIn) router.replace('/sign-in' as any);
    if (status === 'signedIn' && onSignIn) router.replace('/' as any);
  }, [status, onSignIn, router]);

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: '#1A1A1A', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#FFC107" size="large" />
      </View>
    );
  }
  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
      <AuthGate>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: '#FFC107' },
          headerTintColor: '#1A1A1A',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: '#1A1A1A' },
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
        <Stack.Screen name="alerts" options={{ title: 'Alert Rules', presentation: 'card' }} />
        <Stack.Screen name="security" options={{ title: 'Security Guide', presentation: 'card' }} />
        <Stack.Screen name="support" options={{ title: 'Contact Support', presentation: 'card' }} />
        <Stack.Screen name="rewards" options={{ title: 'Daily Rewards', presentation: 'card' }} />
        <Stack.Screen
          name="alerts"
          options={{ title: 'Alert Rules', presentation: 'card' }}
        />
      </Stack>
      </AuthGate>
      </AuthProvider>
    </QueryClientProvider>
  );
}
