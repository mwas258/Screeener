import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { vars } from 'nativewind';
import { DARK, LIGHT } from './theme-palettes';

export type ThemePref = 'light' | 'dark' | 'system';
const KEY = 'afp_theme';

interface ThemeValue { pref: ThemePref; resolved: 'light' | 'dark'; setPref: (p: ThemePref) => void; bg: string; themeVars: any; }
const Ctx = createContext<ThemeValue>({ pref: 'system', resolved: 'dark', setPref: () => {}, bg: '#1A1A1A', themeVars: vars(DARK) });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>('system');
  useEffect(() => {
    SecureStore.getItemAsync(KEY).then((v) => { if (v === 'light' || v === 'dark' || v === 'system') setPrefState(v); }).catch(() => {});
  }, []);
  const setPref = useCallback((p: ThemePref) => { setPrefState(p); SecureStore.setItemAsync(KEY, p).catch(() => {}); }, []);
  const resolved: 'light' | 'dark' = pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;
  const value = useMemo<ThemeValue>(() => ({
    pref, resolved, setPref, bg: resolved === 'light' ? '#F2F2F7' : '#1A1A1A', themeVars: vars(resolved === 'light' ? LIGHT : DARK),
  }), [pref, resolved, setPref]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
