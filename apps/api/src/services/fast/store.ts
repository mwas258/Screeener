/**
 * Persistence for Screener Fast. Supabase when configured (tables from migration 007), in-memory otherwise.
 * Every read/write is scoped by userId, so one owner can never touch another owner's rows.
 */
import { dbInsert, dbSelect, dbSelectRecent, dbUpsert, isDbEnabled, DbConflictError, dbRpc, isMissingFunction } from '../db.js';
import { DEFAULT_SETTINGS, ExecutionRecord, FastSettings } from './types.js';

export interface ConnectionRecord {
  userId: string;
  exchange: string;
  apiKeyEnc: string;
  secretEnc: string;
  passwordEnc?: string;
  keyHint: string; // last 4 chars of the API key, for display only
  status: 'untested' | 'connected' | 'error';
  canTrade: boolean;
  withdrawDisabled: boolean | null;
  withdrawAttested: boolean;
  lastCheckedAt?: string;
  lastError?: string;
  createdAt: string;
}
export interface DailyUsage { day: string; capitalUsd: number; executions: number; realisedUsd?: number }

export interface FastStore {
  getSettings(userId: string): Promise<FastSettings>;
  saveSettings(userId: string, s: FastSettings): Promise<void>;
  listConnections(userId: string): Promise<ConnectionRecord[]>;
  getConnection(userId: string, exchange: string): Promise<ConnectionRecord | undefined>;
  saveConnection(c: ConnectionRecord): Promise<void>;
  deleteConnection(userId: string, exchange: string): Promise<void>;
  getExecution(userId: string, id: string): Promise<ExecutionRecord | undefined>;
  findByIdempotency(userId: string, key: string): Promise<ExecutionRecord | undefined>;
  saveExecution(e: ExecutionRecord): Promise<void>;
  listExecutions(userId: string, limit?: number): Promise<ExecutionRecord[]>;
  getDaily(userId: string, day: string): Promise<DailyUsage>;
  setDaily(userId: string, d: DailyUsage): Promise<void>;
  /** Atomically add to today's usage (database function when installed). */
  addDaily(userId: string, day: string, capitalUsd: number, realisedUsd: number, executions: number): Promise<void>;
  isStopped(userId: string): Promise<boolean>;
  setStopped(userId: string, stopped: boolean): Promise<void>;
}

export class MemoryStore implements FastStore {
  settings = new Map<string, FastSettings>();
  conns = new Map<string, ConnectionRecord>();
  execs = new Map<string, ExecutionRecord>();
  daily = new Map<string, DailyUsage>();
  stopped = new Map<string, boolean>();
  async getSettings(u: string) { return { ...DEFAULT_SETTINGS, ...(this.settings.get(u) || {}) }; }
  async saveSettings(u: string, s: FastSettings) { this.settings.set(u, s); }
  async listConnections(u: string) { return [...this.conns.values()].filter((c) => c.userId === u); }
  async getConnection(u: string, ex: string) { return this.conns.get(`${u}:${ex}`); }
  async saveConnection(c: ConnectionRecord) { this.conns.set(`${c.userId}:${c.exchange}`, c); }
  async deleteConnection(u: string, ex: string) { this.conns.delete(`${u}:${ex}`); }
  async getExecution(u: string, id: string) { const e = this.execs.get(id); return e && e.userId === u ? structuredClone(e) : undefined; }
  async findByIdempotency(u: string, key: string) {
    const e = [...this.execs.values()].find((x) => x.userId === u && x.idempotencyKey === key);
    return e ? structuredClone(e) : undefined;
  }
  async saveExecution(e: ExecutionRecord) { this.execs.set(e.id, structuredClone(e)); }
  async listExecutions(u: string, limit = 50) {
    return [...this.execs.values()].filter((e) => e.userId === u).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit).map((e) => structuredClone(e));
  }
  async getDaily(u: string, day: string) { return this.daily.get(`${u}:${day}`) || { day, capitalUsd: 0, executions: 0 }; }
  async setDaily(u: string, d: DailyUsage) { this.daily.set(`${u}:${d.day}`, d); }
  async addDaily(u: string, day: string, capitalUsd: number, realisedUsd: number, executions: number) {
    const d = await this.getDaily(u, day);
    this.daily.set(`${u}:${day}`, { day, capitalUsd: d.capitalUsd + capitalUsd, executions: d.executions + executions, realisedUsd: (d.realisedUsd || 0) + realisedUsd });
  }
  async isStopped(u: string) { return this.stopped.get(u) === true; }
  async setStopped(u: string, v: boolean) { this.stopped.set(u, v); }
}

export class SupabaseStore implements FastStore {
  async getSettings(u: string) {
    const r = await dbSelect('sf_settings', { user_id: u });
    return { ...DEFAULT_SETTINGS, ...((r[0]?.payload as object) || {}) } as FastSettings;
  }
  async saveSettings(u: string, s: FastSettings) {
    await dbUpsert('sf_settings', { user_id: u, payload: s, updated_at: new Date().toISOString() }, 'user_id');
  }
  async listConnections(u: string) {
    return (await dbSelectRecent('sf_connections', 'created_at', 50, { user_id: u })).map((r: any) => r.payload as ConnectionRecord);
  }
  async getConnection(u: string, ex: string) {
    const r = await dbSelect('sf_connections', { user_id: u, exchange: ex });
    return r[0]?.payload as ConnectionRecord | undefined;
  }
  async saveConnection(c: ConnectionRecord) {
    await dbUpsert('sf_connections', { id: `${c.userId}:${c.exchange}`, user_id: c.userId, exchange: c.exchange, payload: c, created_at: c.createdAt }, 'id');
  }
  async deleteConnection(u: string, ex: string) {
    const { dbDelete } = await import('../db.js');
    await dbDelete('sf_connections', { user_id: u, exchange: ex });
  }
  async getExecution(u: string, id: string) {
    const r = await dbSelect('sf_executions', { id, user_id: u });
    return r[0]?.payload as ExecutionRecord | undefined;
  }
  async findByIdempotency(u: string, key: string) {
    const r = await dbSelect('sf_executions', { user_id: u, idempotency_key: key });
    return r[0]?.payload as ExecutionRecord | undefined;
  }
  async saveExecution(e: ExecutionRecord) {
    const row = {
      id: e.id, user_id: e.userId, idempotency_key: e.idempotencyKey, state: e.state, mode: e.mode, pair: e.pair,
      buy_exchange: e.buyExchange, sell_exchange: e.sellExchange, investment_quote: e.investmentQuote,
      payload: e, created_at: e.createdAt, updated_at: new Date().toISOString(),
    };
    const exists = await dbSelect('sf_executions', { id: e.id, user_id: e.userId });
    if (!exists[0]) {
      try { await dbInsert('sf_executions', row); } catch (err) { if (err instanceof DbConflictError) throw new DbConflictError('Duplicate execution request'); throw err; }
    } else {
      await dbUpsert('sf_executions', row, 'id');
    }
    // Mirror child records for auditing/querying (the execution payload stays authoritative).
    for (const o of e.orders) {
      await dbUpsert('sf_orders', { id: o.id, execution_id: e.id, user_id: e.userId, exchange: o.exchange, side: o.side, status: o.status, requested_qty: o.requestedQty, filled_qty: o.filledQty, avg_price: o.avgPrice, payload: o, updated_at: o.updatedAt }, 'id');
      if (o.filledQty > 0) await dbUpsert('sf_fills', { id: `${o.id}:fill`, order_id: o.id, execution_id: e.id, user_id: e.userId, qty: o.filledQty, price: o.avgPrice, fee_quote: o.feeQuote, fee_known: o.feeKnown, created_at: o.updatedAt }, 'id');
    }
    for (let i = 0; i < e.events.length; i++) {
      const ev = e.events[i];
      await dbUpsert('sf_events', { id: `${e.id}:${i}`, execution_id: e.id, user_id: e.userId, type: ev.type, message: ev.message, payload: ev.data || null, created_at: ev.at }, 'id');
    }
    if (e.qualification) {
      const all = [...e.qualification.passed, ...e.qualification.failed];
      for (const c of all) await dbUpsert('sf_qualification_checks', { id: `${e.id}:${c.id}`, execution_id: e.id, user_id: e.userId, check_id: c.id, ok: c.ok, detail: c.detail, evaluated_at: e.qualification.evaluatedAt }, 'id');
    }
  }
  async listExecutions(u: string, limit = 50) {
    return (await dbSelectRecent('sf_executions', 'created_at', limit, { user_id: u })).map((r: any) => r.payload as ExecutionRecord);
  }
  async getDaily(u: string, day: string) {
    const r = await dbSelect('sf_daily_limits', { user_id: u, day });
    return r[0] ? { day, capitalUsd: Number(r[0].capital_usd), executions: Number(r[0].executions), realisedUsd: Number(r[0].realised_usd || 0) } : { day, capitalUsd: 0, executions: 0, realisedUsd: 0 };
  }
  async addDaily(u: string, day: string, capitalUsd: number, realisedUsd: number, executions: number) {
    try { await dbRpc('sf_add_daily_usage', { p_user_id: u, p_day: day, p_capital_usd: capitalUsd, p_realised_usd: realisedUsd, p_executions: executions }); return; }
    catch (err) { if (!isMissingFunction(err)) throw err; }
    const d = await this.getDaily(u, day); // migration 009 not run: older read-then-write path
    await this.setDaily(u, { day, capitalUsd: d.capitalUsd + capitalUsd, executions: d.executions + executions, realisedUsd: (d.realisedUsd || 0) + realisedUsd });
  }
  async setDaily(u: string, d: DailyUsage) {
    const row: any = { id: `${u}:${d.day}`, user_id: u, day: d.day, capital_usd: d.capitalUsd, executions: d.executions, realised_usd: d.realisedUsd || 0 };
    try { await dbUpsert('sf_daily_limits', row, 'id'); }
    catch (err) { // migration 008 not run yet: keep working without the realised column
      if (!/realised_usd/i.test(String((err as any)?.message))) throw err;
      delete row.realised_usd; await dbUpsert('sf_daily_limits', row, 'id');
    }
  }
  async isStopped(u: string) {
    const r = await dbSelect('sf_engine', { user_id: u });
    return r[0]?.stopped === true;
  }
  async setStopped(u: string, v: boolean) {
    await dbUpsert('sf_engine', { user_id: u, stopped: v, updated_at: new Date().toISOString() }, 'user_id');
  }
}

let shared: FastStore | null = null;
export function getStore(): FastStore {
  if (!shared) shared = isDbEnabled() ? new SupabaseStore() : new MemoryStore();
  return shared;
}
