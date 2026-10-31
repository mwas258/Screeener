/**
 * Durable per-user app state on top of the existing in-memory services.
 *
 * Rewards, airdrop tracking, alert rules and notifications were plain in-memory Maps. On a serverless host (Vercel) every
 * invocation may run on a fresh instance, so that data vanished between requests (check-ins "forgot" the streak, alerts
 * disappeared). Each service now registers a codec (export / import / clear for one user). For a request on a stateful
 * route we load that user's saved state into memory first, run the unchanged service code, and write back anything that
 * changed before the response is sent. Writes use a version number, so two devices acting at the same moment cannot
 * silently overwrite each other (the loser gets a clear "retry" error).
 */
import { dbSelect, dbInsert, dbUpdateWhere, DbConflictError, isDbEnabled } from './db.js';

export interface StateCodec {
  kind: 'rewards' | 'airdrops' | 'alerts' | 'notifications';
  /** Current in-memory state for the user as JSON-safe data, or undefined if the user has none. */
  exportState(userId: string): unknown | undefined;
  importState(userId: string, data: unknown): void;
  clearState(userId: string): void;
}

export class StateConflictError extends Error {
  constructor() {
    super('Your data was updated on another device at the same moment. Please try again.');
    this.name = 'StateConflictError';
  }
}

const codecs: StateCodec[] = [];
export function registerStateCodec(codec: StateCodec) {
  if (!codecs.some(c => c.kind === codec.kind)) codecs.push(codec);
}

interface Baseline {
  version: number | null; // null = no saved row yet
  json: string | undefined; // serialized state right after loading
}
export type StateSnapshot = Map<string, Baseline>;

/** Replace this user's in-memory state with what is saved in the database (the database is the source of truth). */
export async function hydrateUserState(userId: string): Promise<StateSnapshot> {
  const snapshot: StateSnapshot = new Map();
  if (!isDbEnabled()) return snapshot;
  const rows = await dbSelect<{ kind: string; data: unknown; version: number }>('user_state', { user_id: userId }, codecs.length + 4);
  for (const codec of codecs) {
    const row = rows.find(r => r.kind === codec.kind);
    if (row) codec.importState(userId, row.data);
    else codec.clearState(userId); // never reuse another request's leftovers
    const exported = codec.exportState(userId);
    snapshot.set(codec.kind, { version: row ? row.version : null, json: exported === undefined ? undefined : JSON.stringify(exported) });
  }
  return snapshot;
}

/** Write back only the kinds that changed since hydrateUserState. */
export async function persistUserState(userId: string, snapshot: StateSnapshot): Promise<void> {
  if (!isDbEnabled()) return;
  for (const codec of codecs) {
    const base = snapshot.get(codec.kind);
    if (!base) continue;
    const exported = codec.exportState(userId);
    if (exported === undefined) continue;
    const json = JSON.stringify(exported);
    if (json === base.json) continue;
    if (base.version === null) {
      try {
        await dbInsert('user_state', { user_id: userId, kind: codec.kind, data: exported, version: 1 });
      } catch (err) {
        if (err instanceof DbConflictError) throw new StateConflictError();
        throw err;
      }
    } else {
      const changed = await dbUpdateWhere(
        'user_state',
        { user_id: userId, kind: codec.kind, version: String(base.version) },
        { data: exported, version: base.version + 1, updated_at: new Date().toISOString() }
      );
      if (changed === 0) throw new StateConflictError();
    }
  }
}
