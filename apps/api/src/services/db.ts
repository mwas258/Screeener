/**
 * Minimal Supabase Postgres client (PostgREST over fetch). No dependencies.
 *
 * Environment:
 *   SUPABASE_URL                e.g. https://abcdxyz.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY   server-side only. NEVER expose it to the browser or commit it.
 *
 * When these are not set the app falls back to in-memory storage (development only: data is lost on restart).
 */

export class DbError extends Error {
  status?: number;
  code?: string;
  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = 'DbError';
    this.status = status;
    this.code = code;
  }
}

/** Unique-constraint violation (duplicate email / receipt). */
export class DbConflictError extends DbError {
  constructor(message: string) {
    super(message, 409, '23505');
    this.name = 'DbConflictError';
  }
}

function baseUrl(): string {
  return (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
}

export function isDbEnabled(): boolean {
  return Boolean(baseUrl() && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...extra };
}

async function request(path: string, init: RequestInit): Promise<Response> {
  if (!isDbEnabled()) throw new DbError('Database is not configured');
  try {
    return await fetch(`${baseUrl()}/rest/v1/${path}`, { ...init, signal: AbortSignal.timeout(8000) });
  } catch (err: any) {
    // Network/timeout. Never include request headers (they carry the key).
    throw new DbError(`Cannot reach the database (${err?.name === 'TimeoutError' ? 'timeout' : 'network error'})`);
  }
}

async function failure(res: Response): Promise<DbError> {
  const body: any = await res.json().catch(() => ({}));
  if (res.status === 409 || body?.code === '23505') {
    return new DbConflictError(body?.message || 'Duplicate record');
  }
  const hint =
    res.status === 401 || res.status === 403
      ? ' (check SUPABASE_SERVICE_ROLE_KEY: it must be the service_role key, not the anon key)'
      : body?.code === '42P01' || body?.code === 'PGRST205'
      ? ' (tables are missing: paste supabase/setup-all.sql from the GitHub repo into the Supabase SQL editor and Run it)'
      : '';
  return new DbError(`Database error ${res.status}: ${body?.message || res.statusText}${hint}`, res.status, body?.code);
}

/** SELECT * with equality filters, e.g. dbSelect('app_users', { email: 'a@b.com' }). */
export async function dbSelect<T = any>(table: string, filters: Record<string, string>, limit = 1): Promise<T[]> {
  const params = new URLSearchParams({ select: '*', limit: String(limit) });
  for (const [col, val] of Object.entries(filters)) params.set(col, `eq.${val}`);
  const res = await request(`${table}?${params.toString()}`, { method: 'GET', headers: headers() });
  if (!res.ok) throw await failure(res);
  return (await res.json()) as T[];
}

/** Newest-first SELECT, e.g. dbSelectRecent('chat_messages', 'created_at', 100, { category: 'alpha' }). */
export async function dbSelectRecent<T = any>(table: string, orderCol: string, limit: number, filters: Record<string, string> = {}): Promise<T[]> {
  const params = new URLSearchParams({ select: '*', order: `${orderCol}.desc`, limit: String(limit) });
  for (const [col, val] of Object.entries(filters)) params.set(col, `eq.${val}`);
  const res = await request(`${table}?${params.toString()}`, { method: 'GET', headers: headers() });
  if (!res.ok) throw await failure(res);
  return (await res.json()) as T[];
}

/** INSERT a new row; throws DbConflictError if a unique constraint is violated. */
export async function dbInsert(table: string, row: Record<string, unknown>): Promise<void> {
  const res = await request(table, { method: 'POST', headers: headers({ Prefer: 'return=minimal' }), body: JSON.stringify(row) });
  if (!res.ok) throw await failure(res);
}

/** INSERT or UPDATE by primary key / conflict column. */
export async function dbUpsert(table: string, row: Record<string, unknown>, onConflict = 'id'): Promise<void> {
  const res = await request(`${table}?on_conflict=${encodeURIComponent(onConflict)}`, {
    method: 'POST',
    headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify(row),
  });
  if (!res.ok) throw await failure(res);
}

/** DELETE rows matching equality filters (at least one filter is required). */
export async function dbDelete(table: string, filters: Record<string, string>): Promise<void> {
  if (Object.keys(filters).length === 0) throw new DbError('Refusing to delete without a filter');
  const params = new URLSearchParams();
  for (const [col, val] of Object.entries(filters)) params.set(col, `eq.${val}`);
  const res = await request(`${table}?${params.toString()}`, { method: 'DELETE', headers: headers({ Prefer: 'return=minimal' }) });
  if (!res.ok) throw await failure(res);
}

/**
 * UPDATE rows matching equality filters; returns how many rows changed. Used for optimistic locking:
 * dbUpdateWhere('user_state', { user_id, kind, version: '3' }, { data, version: 4 }) changes nothing if someone else got there first.
 */
export async function dbUpdateWhere(table: string, filters: Record<string, string>, patch: Record<string, unknown>): Promise<number> {
  const params = new URLSearchParams();
  for (const [col, val] of Object.entries(filters)) params.set(col, `eq.${val}`);
  const res = await request(`${table}?${params.toString()}`, {
    method: 'PATCH',
    headers: headers({ Prefer: 'return=representation' }),
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw await failure(res);
  const rows = (await res.json().catch(() => [])) as unknown[];
  return Array.isArray(rows) ? rows.length : 0;
}

export interface DbStatus {
  provider: 'supabase' | 'in-memory';
  persistent: boolean;
  connected: boolean;
  error?: string;
  checkedAt: string;
}

let lastStatus: { at: number; value: DbStatus } | null = null;

/** Connectivity + schema check, cached for 30s so /api/health stays cheap. */
export async function getDbStatus(force = false): Promise<DbStatus> {
  if (!isDbEnabled()) {
    return { provider: 'in-memory', persistent: false, connected: true, checkedAt: new Date().toISOString() };
  }
  if (!force && lastStatus && Date.now() - lastStatus.at < 30_000) return lastStatus.value;
  let value: DbStatus;
  try {
    await dbSelect('app_users', {}, 1);
    await dbSelect('payment_attempts', {}, 1);
    await dbSelect('user_state', {}, 1);
    value = { provider: 'supabase', persistent: true, connected: true, checkedAt: new Date().toISOString() };
  } catch (err: any) {
    value = { provider: 'supabase', persistent: true, connected: false, error: err?.message || 'Unknown error', checkedAt: new Date().toISOString() };
  }
  lastStatus = { at: Date.now(), value };
  return value;
}

/** Call a Postgres function (migration 009), e.g. dbRpc('af_admin_stats'). Throws DbError; see isMissingFunction. */
export async function dbRpc<T = any>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const res = await request(`rpc/${fn}`, { method: 'POST', headers: headers(), body: JSON.stringify(args) });
  if (!res.ok) throw await failure(res);
  return (await res.json().catch(() => null)) as T;
}

/** True when the function does not exist yet (migration 009 not run): callers fall back to the older code path. */
export function isMissingFunction(err: unknown): boolean {
  const e = err as DbError;
  return Boolean(e && (e.code === 'PGRST202' || e.code === '42883' || e.status === 404));
}
