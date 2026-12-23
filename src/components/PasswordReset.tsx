import React, { useState } from 'react';

const box = 'w-full bg-[color:var(--color-main-bg)] border border-[color:var(--color-border)] focus:border-[color:var(--color-gold)] rounded-xl px-3 py-3 text-sm text-[color:var(--color-primary-text)] outline-none min-h-[48px]';
const btn = 'w-full bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold rounded-xl py-3 min-h-[48px] disabled:opacity-50';

async function post(path: string, body: unknown) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

/** "Forgot password?" panel shown on the sign-in form. */
export function ForgotPanel({ initialEmail, onClose }: { initialEmail: string; onClose: () => void }) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setMsg(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErr('Enter the email you signed up with.');
    setBusy(true);
    try {
      const r = await post('/api/auth/forgot', { email: email.trim() });
      setMsg(r.emailEnabled
        ? 'If that email has an account, a reset link is on its way. It works for 30 minutes.'
        : 'Email sending is not set up yet. Ask the site administrator for a reset link, then open it on this device.');
    } catch (e2: any) { setErr(e2.message); }
    setBusy(false);
  };
  return (
    <form onSubmit={send} className="space-y-3 mt-3 p-3 rounded-xl border border-[color:var(--color-border)]">
      <p className="text-sm font-bold">Reset your password</p>
      <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={box} aria-label="Email" />
      {err && <p role="alert" className="text-sm text-red-400">{err}</p>}
      {msg && <p role="status" className="text-sm text-[color:var(--color-secondary-text)]">{msg}</p>}
      <button type="submit" disabled={busy} className={btn}>{busy ? 'Sending…' : 'Send reset link'}</button>
      <button type="button" onClick={onClose} className="w-full text-sm text-[color:var(--color-secondary-text)] min-h-[44px]">Back to sign in</button>
    </form>
  );
}

/** Full page opened from the emailed link: /?reset=TOKEN */
export function ResetPage({ token, onDone }: { token: string; onDone: (payload: { token: string; user: any }) => void }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (pw !== pw2) return setErr('The two passwords do not match.');
    setBusy(true);
    try {
      const r = await post('/api/auth/reset', { token, password: pw });
      window.history.replaceState({}, '', '/');
      onDone({ token: r.token, user: r.user });
    } catch (e2: any) { setErr(e2.message); setBusy(false); }
  };
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[color:var(--color-main-bg)] text-[color:var(--color-primary-text)]">
      <form onSubmit={submit} className="w-full max-w-sm space-y-3">
        <h1 className="text-xl font-bold">Choose a new password</h1>
        <p className="text-sm text-[color:var(--color-secondary-text)]">At least 8 characters, with a capital letter and a number.</p>
        <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" className={box} aria-label="New password" />
        <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Repeat new password" className={box} aria-label="Repeat new password" />
        {err && <p role="alert" className="text-sm text-red-400">{err}</p>}
        <button type="submit" disabled={busy || !pw} className={btn}>{busy ? 'Saving…' : 'Save and sign in'}</button>
        <a href="/" className="block text-center text-sm text-[color:var(--color-secondary-text)] min-h-[44px] leading-[44px]">Cancel</a>
      </form>
    </main>
  );
}

/** Admin tool: make a one-time reset link for a user (send it to them yourself, e.g. on WhatsApp). */
export function AdminResetLink({ token }: { token: string }) {
  const [email, setEmail] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setLink(null); setBusy(true);
    try {
      const res = await fetch('/api/admin/reset-link', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ email }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      setLink(data.link);
    } catch (e2: any) { setErr(e2.message); }
    setBusy(false);
  };
  const copy = () => { try { void navigator.clipboard.writeText(link || ''); } catch { /* user can select the text */ } };
  return (
    <form onSubmit={make} className="p-3.5 space-y-2 border-b border-[color:var(--color-border)]">
      <p className="text-sm font-bold text-[color:var(--color-primary-text)]">Password reset link (admin)</p>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="User's email" className={box} aria-label="User email" />
      {err && <p role="alert" className="text-sm text-red-400">{err}</p>}
      {link && (
        <div className="text-xs break-all p-2 rounded-lg bg-[color:var(--color-main-bg)] border border-[color:var(--color-border)]">
          {link}
          <button type="button" onClick={copy} className="block mt-2 text-[color:var(--color-gold)] font-bold min-h-[44px]">Copy link (valid 30 minutes, one use)</button>
        </div>
      )}
      <button type="submit" disabled={busy || !email.trim()} className={btn}>{busy ? 'Making…' : 'Make reset link'}</button>
    </form>
  );
}
