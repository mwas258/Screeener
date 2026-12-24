/** Wires the Screener Fast engine to the real app: storage, market data, exchange adapters and connection management. */
import { FastEngine, EngineError } from './engine.js';
import { getStore, type ConnectionRecord } from './store.js';
import { PaperAdapter, CcxtAdapter, tickerStats, type ExchangeAdapter } from './adapter.js';
import { encryptSecret, decryptSecret, vaultConfigured } from './vault.js';
import { getClient } from '../crypto-arbitrage-service.js';

const EX_ID = /^[a-z0-9_]{2,30}$/;
const paperAdapters = new Map<string, PaperAdapter>();

async function bookProvider(exchange: string, pair: string) {
  const client = await getClient(exchange);
  if (!client) throw new Error(`Exchange "${exchange}" is not available.`);
  const b: any = await Promise.race([
    client.fetchOrderBook(pair, 100),
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000)),
  ]);
  return { asks: (b.asks || []) as [number, number][], bids: (b.bids || []) as [number, number][] };
}

/** Gives the user's paper wallets their starting balance back. Paper money never refills by itself. */
export function resetPaperWallet(userId: string) {
  for (const k of [...paperAdapters.keys()]) if (k.startsWith(`${userId}:`)) paperAdapters.delete(k);
}

async function statsProvider(exchange: string, pair: string) {
  try {
    const client = await getClient(exchange);
    const t: any = await Promise.race([client.fetchTicker(pair), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
    return tickerStats(t);
  } catch { return { volumeUsd: null, volatilityPct: null }; }
}

let engine: FastEngine | null = null;
export function getEngine(): FastEngine {
  if (!engine) {
    engine = new FastEngine({
      store: getStore(),
      adapterFor: async (userId, exchange, mode, settings): Promise<ExchangeAdapter> => {
        if (!EX_ID.test(exchange)) throw new EngineError('Invalid exchange');
        if (mode === 'paper') {
          const k = `${userId}:${exchange}`;
          if (!paperAdapters.has(k)) paperAdapters.set(k, new PaperAdapter(exchange, bookProvider, settings.paperQuoteBalanceUsd, Date.now, statsProvider));
          return paperAdapters.get(k)!;
        }
        const rec = await getStore().getConnection(userId, exchange);
        if (!rec) throw new EngineError(`No API connection saved for ${exchange}`);
        return new CcxtAdapter(exchange, {
          apiKey: decryptSecret(rec.apiKeyEnc), secret: decryptSecret(rec.secretEnc),
          password: rec.passwordEnc ? decryptSecret(rec.passwordEnc) : undefined,
        });
      },
    });
  }
  return engine;
}

export function fastStatusFlags() {
  return { vaultConfigured: vaultConfigured(), liveServerSwitch: process.env.SCREENER_FAST_LIVE === 'true' };
}

/** What the browser may see about a connection: never the key or secret. */
export function publicConnection(c: ConnectionRecord) {
  const { apiKeyEnc, secretEnc, passwordEnc, ...rest } = c;
  void apiKeyEnc; void secretEnc; void passwordEnc;
  return rest;
}

export async function saveConnection(userId: string, input: { exchange: string; apiKey: string; secret: string; password?: string; withdrawAttested?: boolean }) {
  if (!vaultConfigured()) throw new EngineError('Secure storage is not configured (SCREENER_FAST_ENC_KEY is missing), so keys cannot be saved.', 503);
  if (!EX_ID.test(input.exchange) || !(await getClient(input.exchange))) throw new EngineError('Unknown exchange');
  const apiKey = String(input.apiKey || '').trim(), secret = String(input.secret || '').trim();
  if (apiKey.length < 8 || apiKey.length > 256 || secret.length < 8 || secret.length > 512) throw new EngineError('API key or secret has an invalid length');
  const rec: ConnectionRecord = {
    userId, exchange: input.exchange, apiKeyEnc: encryptSecret(apiKey), secretEnc: encryptSecret(secret),
    ...(input.password ? { passwordEnc: encryptSecret(String(input.password).slice(0, 256)) } : {}),
    keyHint: apiKey.slice(-4), status: 'untested', canTrade: false, withdrawDisabled: null,
    withdrawAttested: input.withdrawAttested === true, createdAt: new Date().toISOString(),
  };
  await getStore().saveConnection(rec);
  return testConnection(userId, input.exchange);
}

export async function testConnection(userId: string, exchange: string) {
  const store = getStore();
  const rec = await store.getConnection(userId, exchange);
  if (!rec) throw new EngineError('No connection saved for that exchange', 404);
  const adapter = new CcxtAdapter(exchange, {
    apiKey: decryptSecret(rec.apiKeyEnc), secret: decryptSecret(rec.secretEnc),
    password: rec.passwordEnc ? decryptSecret(rec.passwordEnc) : undefined,
  });
  const acc = await adapter.checkAccess();
  const next: ConnectionRecord = {
    ...rec, status: acc.connected ? 'connected' : 'error', canTrade: acc.canTrade, withdrawDisabled: acc.withdrawDisabled,
    lastCheckedAt: new Date().toISOString(), lastError: acc.error ? String(acc.error).slice(0, 200) : undefined,
  };
  await store.saveConnection(next);
  return publicConnection(next);
}

export async function removeConnection(userId: string, exchange: string) {
  if (!EX_ID.test(exchange)) throw new EngineError('Invalid exchange');
  await getStore().deleteConnection(userId, exchange);
}

export async function dashboard(userId: string, mode: 'paper' | 'live') {
  const store = getStore();
  const settings = await store.getSettings(userId);
  const day = new Date().toISOString().slice(0, 10);
  const [connections, daily, stopped, history] = await Promise.all([
    store.listConnections(userId), store.getDaily(userId, day), store.isStopped(userId), store.listExecutions(userId, 20),
  ]);
  const balances: Record<string, Record<string, number> | null> = {};
  await Promise.all(settings.allowedExchanges.map(async (ex) => {
    try {
      if (mode === 'live' && !connections.some((c) => c.exchange === ex)) { balances[ex] = null; return; }
      const a = await getEngine()['d'].adapterFor(userId, ex, mode, settings);
      balances[ex] = await Promise.race([a.getBalances([]), new Promise<never>((_, r) => setTimeout(() => r(new Error('timeout')), 8000))]);
    } catch { balances[ex] = null; }
  }));
  return {
    settings, stopped, daily, balances, history,
    attention: history.filter((h) => ['UNHEDGED', 'RECOVERY', 'PARTIALLY_FILLED'].includes(h.state)).length,
    connections: connections.map(publicConnection),
    flags: fastStatusFlags(), mode,
  };
}
