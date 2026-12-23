/** Transactional email through Resend (optional). Without RESEND_API_KEY nothing is sent and callers are told so. */
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export const emailEnabled = (): boolean => Boolean(process.env.RESEND_API_KEY);

export async function sendResetEmail(to: string, link: string, minutes: number): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || process.env.SUPPORT_FROM || 'Arbitrage Finder <onboarding@resend.dev>',
        to: [to],
        subject: 'Reset your Arbitrage Finder password',
        html: `<p>Someone asked to reset the password for this account. Open the link within ${minutes} minutes:</p><p><a href="${esc(link)}">${esc(link)}</a></p><p>If this was not you, ignore this email and your password stays the same.</p>`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch { return false; }
}
