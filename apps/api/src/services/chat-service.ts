/** Chat room: real messages from signed-in users, stored in Supabase (in memory when no database is configured). */
import crypto from 'crypto';
import { dbSelectRecent, dbInsert, dbSelect, dbUpdateWhere, dbDelete, isDbEnabled, dbRpc, isMissingFunction } from './db.js';

export type ChatCategory = 'spreads' | 'alpha';
interface Row {
  id: string;
  user_id: string;
  sender: string;
  badge: string;
  category: ChatCategory;
  text: string;
  liked_by: string[];
  created_at: string;
}
export interface ChatMessage {
  id: string;
  sender: string;
  badge: string;
  category: ChatCategory;
  text: string;
  likes: number;
  likedByMe: boolean;
  mine: boolean;
  createdAt: string;
}

const memory: Row[] = [];
const lastPostAt = new Map<string, number>();
const MAX_LEN = 400;
const MIN_GAP_MS = 3000;

export class ChatError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const toMessage = (r: Row, viewerId?: string): ChatMessage => ({
  id: r.id,
  sender: r.sender,
  badge: r.badge,
  category: r.category,
  text: r.text,
  likes: r.liked_by.length,
  likedByMe: Boolean(viewerId && r.liked_by.includes(viewerId)),
  mine: Boolean(viewerId && r.user_id === viewerId && r.badge !== 'BOT'),
  createdAt: r.created_at,
});

export async function listMessages(viewerId?: string, category?: string): Promise<ChatMessage[]> {
  const filters = category === 'spreads' || category === 'alpha' ? { category } : {};
  if (!isDbEnabled()) {
    return memory.filter(r => !filters.category || r.category === filters.category).slice(0, 100).map(r => toMessage(r, viewerId));
  }
  const rows = await dbSelectRecent<Row>('chat_messages', 'created_at', 100, filters as Record<string, string>);
  return rows.map(r => toMessage(r, viewerId));
}

export function validateText(raw: unknown): string {
  if (typeof raw !== 'string') throw new ChatError(400, 'Write a message first');
  const text = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) throw new ChatError(400, 'Write a message first');
  if (text.length > MAX_LEN) throw new ChatError(400, `Messages can be at most ${MAX_LEN} characters`);
  // Links in a trading chat are the main scam vector (fake exchanges, pump groups), so they are not allowed.
  if (/(https?:\/\/|www\.|t\.me\/|\b[a-z0-9-]+\.(com|io|xyz|app|me|net|org|co|ly|gg)\b)/i.test(text)) {
    throw new ChatError(400, 'Links are not allowed in chat. Name the exchange or coin instead.');
  }
  return text;
}

export async function postMessage(user: { id: string; displayName: string; isAdmin: boolean; paid: boolean }, rawText: unknown, rawCategory: unknown): Promise<ChatMessage> {
  const text = validateText(rawText);
  const category: ChatCategory = rawCategory === 'alpha' ? 'alpha' : 'spreads';
  const now = Date.now();
  if (now - (lastPostAt.get(user.id) ?? 0) < MIN_GAP_MS) throw new ChatError(429, 'Slow down a little: one message every few seconds');
  lastPostAt.set(user.id, now);
  const row: Row = {
    id: 'c_' + crypto.randomBytes(9).toString('hex'),
    user_id: user.id,
    sender: user.displayName.slice(0, 30) || 'Trader',
    badge: user.isAdmin ? 'ADMIN' : user.paid ? 'PRO' : 'MEMBER',
    category,
    text,
    liked_by: [],
    created_at: new Date(now).toISOString(),
  };
  if (isDbEnabled()) await dbInsert('chat_messages', row as unknown as Record<string, unknown>);
  else memory.unshift(row);
  return toMessage(row, user.id);
}

export async function toggleLike(userId: string, id: string): Promise<{ likes: number; likedByMe: boolean }> {
  if (isDbEnabled()) {
    try { // atomic in the database (migration 009); falls back below if it is not installed
      const r = await dbRpc<{ found: boolean; liked: boolean; count: number }>('af_toggle_chat_like', { p_message_id: id, p_user_id: userId });
      if (!r?.found) throw new ChatError(404, 'Message not found');
      return { likes: r.count, likedByMe: r.liked };
    } catch (err) {
      if (err instanceof ChatError) throw err;
      if (!isMissingFunction(err)) throw err;
    }
  }
  let row: Row | undefined;
  if (isDbEnabled()) row = (await dbSelect<Row>('chat_messages', { id }))[0];
  else row = memory.find(r => r.id === id);
  if (!row) throw new ChatError(404, 'Message not found');
  const liked = row.liked_by.includes(userId);
  const next = liked ? row.liked_by.filter(u => u !== userId) : [...row.liked_by, userId];
  if (isDbEnabled()) await dbUpdateWhere('chat_messages', { id }, { liked_by: next });
  else row.liked_by = next;
  return { likes: next.length, likedByMe: !liked };
}

export async function deleteMessage(user: { id: string; isAdmin: boolean }, id: string): Promise<void> {
  let row: Row | undefined;
  if (isDbEnabled()) row = (await dbSelect<Row>('chat_messages', { id }))[0];
  else row = memory.find(r => r.id === id);
  if (!row) throw new ChatError(404, 'Message not found');
  if (row.badge === 'BOT' ? !user.isAdmin : row.user_id !== user.id && !user.isAdmin) throw new ChatError(403, row.badge === 'BOT' ? 'Only an admin can delete assistant replies' : 'You can only delete your own messages');
  if (isDbEnabled()) await dbDelete('chat_messages', { id });
  else memory.splice(memory.indexOf(row), 1);
}

/** Assistant reply posted into the room. Stored under the asker's id (the table requires a real user) but shown as BOT. */
export async function postBotMessage(forUserId: string, category: ChatCategory, text: string): Promise<void> {
  const row: Row = {
    id: 'c_' + crypto.randomBytes(9).toString('hex'),
    user_id: forUserId,
    sender: 'Assistant',
    badge: 'BOT',
    category,
    text: text.replace(/\s+/g, ' ').trim().slice(0, MAX_LEN),
    liked_by: [],
    created_at: new Date().toISOString(),
  };
  if (isDbEnabled()) await dbInsert('chat_messages', row as unknown as Record<string, unknown>);
  else memory.unshift(row);
}
