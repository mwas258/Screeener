import { Tabs } from 'expo-router';
import { LayoutDashboard, Radar, Bookmark, User, TrendingUp, MessageSquare } from 'lucide-react-native';
import React from 'react';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarStyle: {
          backgroundColor: '#FFC107',
          borderTopColor: '#FFC107',
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: '#1A1A1A',
        tabBarInactiveTintColor: 'rgba(26,26,26,0.6)',
        headerStyle: {
          backgroundColor: '#FFC107',
          borderBottomColor: '#FFC107',
        },
        headerTintColor: '#1A1A1A',
        headerTitleStyle: {
          fontWeight: '700',
          fontSize: 18,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={22} />,
        }}
      />
      <Tabs.Screen
        name="markets"
        options={{
          title: 'Markets',
          tabBarIcon: ({ color }) => <TrendingUp color={color} size={22} />,
        }}
      />
      <Tabs.Screen
        name="scanner"
        options={{
          title: 'Scanner',
          tabBarIcon: ({ color }) => <Radar color={color} size={22} />,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Chat',
          tabBarIcon: ({ color }) => <MessageSquare color={color} size={22} />,
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: 'Saved',
          tabBarIcon: ({ color, size }) => <Bookmark color={color} size={22} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <User color={color} size={22} />,
        }}
      />
      {/* Airdrops and Calculator open from the Home shortcuts, so they are not in the tab bar */}
      <Tabs.Screen name="airdrops" options={{ title: 'Airdrops', href: null }} />
      <Tabs.Screen name="calculator" options={{ title: 'Calculator', href: null }} />
    </Tabs>
  );
}
