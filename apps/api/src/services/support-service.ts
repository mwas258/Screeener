import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { dbInsert, isDbEnabled } from './db.js';

export const SUPPORT_CATEGORIES = ['Payment or subscription', 'Account or sign-in', 'Scanner or prices', 'Airdrops', 'Rewards', 'Bug or crash', 'Other'] as const;

export const supportSchema = z.object({
  name: z.string().trim().min(1, 'Please enter your name.').max(80),
  email: z.string().trim().email('Please enter a valid email so we can reply.').max(160),
  category: z.enum(SUPPORT_CATEGORIES),
  message: z.string().trim().min(10, 'Please describe the issue (at least 10 characters).').max(4000),
  platform: z.string().trim().max(40).optional(),
  appInfo: z.string().trim().max(200).optional(),
  website: z.string().optional(), // honeypot: real people never fill this
});

export function supportConfigured(): boolean {
  return isDbEnabled() || Boolean(process.env.RESEND_API_KEY && process.env.SUPPORT_EMAIL);
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

async function sendEmail(t: { id: string; name: string; email: string; category: string; message: string; platform?: string; appInfo?: string; userId?: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.SUPPORT_EMAIL;
  if (!key || !to) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.SUPPORT_FROM || 'Arbitrage Finder Support <onboarding@resend.dev>',
        to: [to],
        reply_to: t.email,
        subject: `[Support] ${t.category} - ${t.name}`,
        html:
          `<p><b>${esc(t.name)}</b> &lt;${esc(t.email)}&gt;</p><p><b>Category:</b> ${esc(t.category)}</p>` +
          `<p style="white-space:pre-wrap">${esc(t.message)}</p>` +
          `<hr><p style="color:#666;font-size:12px">Ticket ${esc(t.id)} · ${esc(t.platform || 'unknown platform')} · ${esc(t.appInfo || '')} · user ${esc(t.userId || 'not signed in')}</p>`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function createSupportTicket(input: z.infer<typeof supportSchema>, userId?: string): Promise<{ id: string; emailed: boolean }> {
  const id = `T-${randomUUID().slice(0, 8).toUpperCase()}`;
  const row = { id, name: input.name, email: input.email, category: input.category, message: input.message, platform: input.platform, appInfo: input.appInfo, userId };
  const emailed = await sendEmail(row);
  let saved = false;
  if (isDbEnabled()) {
    try {
      await dbInsert('support_tickets', {
        id, user_id: userId ?? null, name: input.name, email: input.email, category: input.category, message: input.message,
        platform: input.platform ?? null, app_info: input.appInfo ?? null, email_sent: emailed,
      });
      saved = true;
    } catch (err: any) {
      console.error('support ticket not saved (is migration 006 run?):', err?.message);
    }
  }
  if (!saved && !emailed) throw new Error('Support is not set up on this server yet.');
  return { id, emailed };
}
