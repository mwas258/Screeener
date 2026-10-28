import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import '../global.css';

const queryClient = new QueryClient();

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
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
    </QueryClientProvider>
  );
}
