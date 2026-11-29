/** Encrypts exchange API credentials at rest (AES-256-GCM). The key comes from SCREENER_FAST_ENC_KEY (32 bytes, hex or base64). */
import crypto from 'crypto';

function key(): Buffer {
  const raw = (process.env.SCREENER_FAST_ENC_KEY || '').trim();
  if (!raw) throw new Error('SCREENER_FAST_ENC_KEY is not set, so exchange keys cannot be stored.');
  const buf = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (buf.length !== 32) throw new Error('SCREENER_FAST_ENC_KEY must be 32 bytes (64 hex characters or 44 base64 characters).');
  return buf;
}

export function vaultConfigured(): boolean {
  try { key(); return true; } catch { return false; }
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.');
}

export function decryptSecret(blob: string): string {
  const [v, iv, tag, enc] = blob.split('.');
  if (v !== 'v1' || !iv || !tag || !enc) throw new Error('Unrecognised secret format');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
}
