import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError, getAuthToken, removeAuthToken, setAuthToken, setUnauthorizedHandler } from '../services/api';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthValue {
  status: Status;
  user: any | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Permanently deletes the account on the server, then signs out. */
  deleteAccount: (secret: { password?: string; confirm?: string }) => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<any | null>(null);
  const queryClient = useQueryClient();

  const clearSession = useCallback(async () => {
    await removeAuthToken().catch(() => {});
    queryClient.clear(); // never show the previous person's cached data to the next one
    setUser(null);
    setStatus('signedOut');
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  // Restore the saved session when the app starts
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await getAuthToken();
      if (!token) {
        if (!cancelled) setStatus('signedOut');
        return;
      }
      try {
        const { user: me } = await api.getMe();
        if (!cancelled) {
          setUser(me);
          setStatus('signedIn');
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 0) {
          // Offline at launch: keep the session, let the screens show their own "can't reach server" states
          setStatus('signedIn');
        } else {
          await clearSession();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  const finish = useCallback(
    async (res: { token: string; user: any }) => {
      await setAuthToken(res.token);
      queryClient.clear();
      setUser(res.user);
      setStatus('signedIn');
    },
    [queryClient]
  );

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      signIn: async (email, password) => finish(await api.login(email.trim(), password)),
      signUp: async (email, password, displayName) => finish(await api.register(email.trim(), password, displayName.trim())),
      signInWithGoogle: async () => {
        // Native Google account picker; the ID token is verified by our server (same as the website).
        const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
        const cfg = await api.getAuthProviders();
        if (!cfg.google?.enabled) throw new Error('Google sign-in is not set up yet.');
        GoogleSignin.configure({ webClientId: cfg.google.clientId });
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        let res: any;
        try {
          res = await GoogleSignin.signIn();
        } catch (e: any) {
          if (e?.code === '12501' || e?.code === 'SIGN_IN_CANCELLED') throw new Error('Sign-in cancelled.');
          if (e?.code === '10' || /DEVELOPER_ERROR/.test(e?.message || '')) throw new Error('Google sign-in is not finished being set up for this app (Android client ID / SHA-1).');
          throw new Error(e?.message || 'Google sign-in failed.');
        }
        const data = res?.data ?? res;
        const idToken = data?.idToken;
        if (!idToken) throw new Error('Google did not return an identity token. Try again.');
        finish(await api.googleLogin(idToken, data?.user?.name || undefined));
      },
      signOut: clearSession,
      deleteAccount: async secret => {
        await api.deleteAccount(secret);
        await clearSession();
      },
    }),
    [status, user, finish, clearSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
