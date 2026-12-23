import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, X, Send } from 'lucide-react';

type Turn = { role: 'user' | 'assistant'; content: string };
const GREETING: Turn = { role: 'assistant', content: 'Hi! I am the support assistant. Ask me about the app, or tap "Send to admin" to reach a real person.' };

/** Floating help bubble. Answers questions; "Send to admin" turns the conversation into a support ticket. */
export default function AssistantBubble({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([GREETING]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [escalate, setEscalate] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [turns, open, sent]);

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy) return;
    const next: Turn[] = [...turns, { role: 'user', content: q }];
    setTurns(next); setText(''); setErr(null); setBusy(true);
    try {
      const res = await fetch('/api/assistant', { method: 'POST', headers, body: JSON.stringify({ messages: next.filter((t) => t !== GREETING) }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      setTurns([...next, { role: 'assistant', content: data.reply }]);
      if (data.suggestEscalate) setEscalate(true);
    } catch (e2: any) { setErr(e2.message); }
    setBusy(false);
  };

  const sendToAdmin = async () => {
    setBusy(true); setErr(null);
    try {
      const res = await fetch('/api/assistant/escalate', { method: 'POST', headers, body: JSON.stringify({ messages: turns.filter((t) => t !== GREETING), note: text.trim(), platform: 'web' }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      setSent(data.id); setText('');
    } catch (e2: any) { setErr(e2.message); }
    setBusy(false);
  };

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label="Open support assistant"
          className="fixed right-4 bottom-24 z-40 w-14 h-14 rounded-full bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] shadow-lg flex items-center justify-center"
        >
          <MessageCircle className="w-6 h-6" />
        </button>
      )}
      {open && (
        <section role="dialog" aria-label="Support assistant" className="fixed right-3 left-3 sm:left-auto sm:w-96 bottom-24 z-50 max-h-[70vh] flex flex-col rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-card-bg,var(--color-main-bg))] shadow-2xl overflow-hidden">
          <header className="flex items-center justify-between px-4 py-3 border-b border-[color:var(--color-border)]">
            <p className="font-bold text-sm text-[color:var(--color-primary-text)]">Support assistant</p>
            <button onClick={() => setOpen(false)} aria-label="Close" className="w-11 h-11 -mr-2 flex items-center justify-center text-[color:var(--color-secondary-text)]"><X className="w-5 h-5" /></button>
          </header>
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2 min-h-[160px]">
            {turns.map((t, i) => (
              <p key={i} className={`text-sm rounded-xl px-3 py-2 max-w-[85%] whitespace-pre-wrap ${t.role === 'user' ? 'ml-auto bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)]' : 'bg-[color:var(--color-main-bg)] text-[color:var(--color-primary-text)] border border-[color:var(--color-border)]'}`}>{t.content}</p>
            ))}
            {busy && <p className="text-xs text-[color:var(--color-secondary-text)]">Typing…</p>}
            {sent && <p role="status" className="text-sm text-emerald-400">Sent to the admin (ticket {sent}). They will reply to your account email.</p>}
            {err && <p role="alert" className="text-sm text-red-400">{err}</p>}
            <div ref={end} />
          </div>
          <div className="px-3 pt-2">
            <button onClick={sendToAdmin} disabled={busy || !!sent || turns.length < 2} className={`w-full min-h-[44px] rounded-xl text-sm font-bold border ${escalate && !sent ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] border-transparent' : 'border-[color:var(--color-border)] text-[color:var(--color-primary-text)]'} disabled:opacity-40`}>
              Send to admin
            </button>
          </div>
          <form onSubmit={ask} className="flex gap-2 p-3">
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={800} placeholder="Type your question…" aria-label="Message" className="flex-1 min-h-[48px] rounded-xl px-3 text-sm bg-[color:var(--color-main-bg)] border border-[color:var(--color-border)] text-[color:var(--color-primary-text)] outline-none" />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="w-12 min-h-[48px] rounded-xl bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] flex items-center justify-center disabled:opacity-40"><Send className="w-4 h-4" /></button>
          </form>
        </section>
      )}
    </>
  );
}
