import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError, getAuthToken, removeAuthToken, setAuthToken, setUnauthorizedHandler } from '../services/api';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthValue {
  status: Status;
  user: any | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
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
