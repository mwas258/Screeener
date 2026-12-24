/**
 * Mobile API Client for Arbitrage Finder
 */

import * as SecureStore from 'expo-secure-store';
import {
  ArbitrageOpportunity,
  ArbitrageCalculationResult,
  UserProfile,
  SubscriptionPlan,
  PaymentAttempt,
  AlertRule,
} from '../../../packages/shared/src/types';

// Configurable backend URL (can point to local network IP or Cloud Run production URL)
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://screeneri.vercel.app/api';

const TOKEN_KEY = 'afp_auth_token';

export async function getAuthToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setAuthToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function removeAuthToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

/** HTTP failure from the API. `status` is 0 when the server could not be reached at all. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// AuthContext registers this so any expired or revoked session signs the user out everywhere.
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = await getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your internet connection and try again.', 0);
  }

  if (!res.ok) {
    const errorData = await res.json().catch(() => null);
    // A rejected token (not a wrong-password response from the sign-in call) means the session is over.
    if (res.status === 401 && token && onUnauthorized) onUnauthorized();
    throw new ApiError(
      errorData?.error ||
        (res.status >= 500 ? 'The server is not responding properly. Please try again shortly.' : `Request failed (HTTP ${res.status})`),
      res.status
    );
  }

  return res.json();
}

export const api = {
  // Opportunities
  getOpportunities: (params?: { sport?: string; market?: string; minMargin?: number }) => {
    const query = new URLSearchParams();
    if (params?.sport && params.sport !== 'all') query.append('sport', params.sport);
    if (params?.market && params.market !== 'all') query.append('market', params.market);
    if (params?.minMargin) query.append('minMargin', params.minMargin.toString());
    return request<{ opportunities: ArbitrageOpportunity[]; totalFound: number }>(`/opportunities?${query.toString()}`);
  },

  getOpportunity: (id: string) => request<{ opportunity: ArbitrageOpportunity }>(`/opportunities/${id}`),

  verifyOpportunity: (id: string) => request<{ opportunity: ArbitrageOpportunity; verifiedAt: string }>(`/opportunities/${id}/verify`, { method: 'POST' }),

  // Calculations
  calculate: (data: any) => request<ArbitrageCalculationResult>('/calculations', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  // Watchlist
  getWatchlist: () => request<{ watchlist: ArbitrageOpportunity[]; count: number }>('/watchlist'),
  saveOpportunity: (id: string) => request<{ saved: boolean }>(`/watchlist/${id}`, { method: 'POST' }),
  removeOpportunity: (id: string) => request<{ saved: boolean }>(`/watchlist/${id}`, { method: 'DELETE' }),

  // Subscriptions & Payments
  getSubscriptions: () => request<{ plans: SubscriptionPlan[]; exchangeRateUsdToKes: number }>('/subscriptions'),
  initiateMpesa: (tier: string, billingPeriod: string, phoneNumber: string) =>
    request<{ paymentAttempt: PaymentAttempt; stkResponse: any }>('/payments/mpesa/initiate', {
      method: 'POST',
      body: JSON.stringify({ tier, billingPeriod, phoneNumber }),
    }),
  initiateWise: (tier: string, billingPeriod: string, currency: string = 'USD') =>
    request<{ paymentAttempt: PaymentAttempt; instructions: any }>('/payments/wise/initiate', {
      method: 'POST',
      body: JSON.stringify({ tier, billingPeriod, currency }),
    }),

  // Profile & Auth
  getMe: () => request<{ user: UserProfile & { savedCount: number } }>('/auth/me'),
  login: (email: string, password: string) =>
    request<{ token: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, password: string, displayName: string) =>
    request<{ token: string; user: any }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    }),

  evaluate: (body: Record<string, unknown>) => request<any>('/evaluate', { method: 'POST', body: JSON.stringify(body) }),
  fillCheck: (body: { pair: string; buyExchangeId: string; sellExchangeId: string; capitalUsd: number; buyFeePercent: number; sellFeePercent: number }) =>
    request<any>('/fill-check', { method: 'POST', body: JSON.stringify(body) }),
  // Generic call for the Markets, Chat, DEX and Triangular screens: path is relative to /api, e.g. call('/markets').
  forgotPassword: (email: string) => request<{ ok: boolean; emailEnabled: boolean }>('/auth/forgot', { method: 'POST', body: JSON.stringify({ email }) }),
  call: (path: string, method = 'GET', body?: unknown) =>
    request<any>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
  fast: (path: string, method = 'GET', body?: unknown) =>
    request<any>(`/fast${path}`, { method, ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) }),
  sendSupport: (body: { name: string; email: string; category: string; message: string; platform: string; appInfo: string }) =>
    request<{ ok: boolean; id: string }>('/support', { method: 'POST', body: JSON.stringify(body) }),
  getAuthProviders: () => request<{ google: { enabled: boolean; clientId: string } }>('/auth/providers'),
  googleLogin: (idToken: string, displayName?: string) =>
    request<{ token: string; user: any }>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken, displayName }),
    }),

  deleteAccount: (secret: { password?: string; confirm?: string }) =>
    request<{ success: boolean }>('/auth/account', { method: 'DELETE', body: JSON.stringify(secret) }),

  // Alerts
  getAlerts: () => request<{ rules: AlertRule[] }>('/alerts'),
  createAlert: (rule: Partial<AlertRule>) =>
    request<{ rule: AlertRule }>('/alerts', {
      method: 'POST',
      body: JSON.stringify(rule),
    }),
  deleteAlert: (id: string) => request<{ success: boolean }>(`/alerts/${id}`, { method: 'DELETE' }),

  // Airdrops & Upcoming Waves
  getAirdrops: (params?: { category?: string; network?: string; riskLevel?: string; search?: string }) => {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'all') query.append('category', params.category);
    if (params?.network && params.network !== 'all') query.append('network', params.network);
    if (params?.riskLevel && params.riskLevel !== 'all') query.append('riskLevel', params.riskLevel);
    if (params?.search) query.append('search', params.search);
    return request<{ airdrops: any[]; total: number }>(`/airdrops?${query.toString()}`);
  },
  getAirdrop: (id: string) => request<{ airdrop: any }>(`/airdrops/${id}`),
  toggleTrackAirdrop: (id: string, status: string, notes?: string) =>
    request<{ tracking: any }>(`/airdrops/${id}/track`, {
      method: 'POST',
      body: JSON.stringify({ status, notes }),
    }),
  toggleAirdropTask: (id: string, taskId: string) =>
    request<{ isCompleted: boolean; progressPercent: number; userTracking: any }>(
      `/airdrops/${id}/tasks/toggle`,
      {
        method: 'POST',
        body: JSON.stringify({ taskId }),
      }
    ),
  recordAirdropReward: (id: string, rewardData: any) =>
    request<{ success: boolean; tracking: any }>(`/airdrops/${id}/reward`, {
      method: 'POST',
      body: JSON.stringify(rewardData),
    }),
  getAirdropPortfolio: () => request<{ portfolio: any }>('/airdrops/user/portfolio'),
  getRewards: () => request<{ success: boolean; summary: any }>('/rewards/status'),
  claimDailyCheckIn: () =>
    request<{ success: boolean; message: string; diamondsAwarded: number; newStreak: number; summary: any }>('/rewards/check-in', { method: 'POST' }),
  getSecurityGuide: () => request<{ guide: any[]; verifiedSafetyRules: string[] }>('/airdrops/security/guide'),
};

