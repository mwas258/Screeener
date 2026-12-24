import Constants from 'expo-constants';
import { API_BASE_URL } from './api';

/** Where new APKs are published. Defaults to the same website that serves the API; override with EXPO_PUBLIC_UPDATE_URL. */
export const UPDATE_BASE = (process.env.EXPO_PUBLIC_UPDATE_URL || API_BASE_URL.replace(/\/api\/?$/, '')).replace(/\/+$/, '');
export const APK_URL = `${UPDATE_BASE}/downloads/arbitrage-finder.apk`;

/** Build number of the installed app (the APK build workflow writes it into the app config). */
export function installedBuild(): number {
  const n = Number((Constants.expoConfig as any)?.android?.versionCode);
  return Number.isFinite(n) ? n : 0;
}

export interface UpdateInfo { available: boolean; installed: number; latest: number; builtAt?: string; sizeMb?: number }

export async function checkForUpdate(): Promise<UpdateInfo> {
  const installed = installedBuild();
  const res = await fetch(`${UPDATE_BASE}/downloads/version.json?t=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } });
  if (!res.ok) throw new Error(`Update check failed (${res.status})`);
  const v: any = await res.json();
  const latest = Number(v?.versionCode);
  if (!Number.isFinite(latest)) throw new Error('Update check returned an unexpected answer');
  return { available: latest > installed, installed, latest, builtAt: v.builtAt, sizeMb: v.sizeBytes ? Math.round(v.sizeBytes / 1048576) : undefined };
}
