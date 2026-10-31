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
      <View style={{ flex: 1, backgroundColor: '#080d1a', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#F5C542" size="large" />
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
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: '#080d1a' },
          headerTintColor: '#ffffff',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: '#080d1a' },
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
