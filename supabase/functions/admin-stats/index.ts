// Supabase Edge Function: admin overview (users, plans, payments, chat, tickets, Screener Fast states).
// Needs migration 009 (function af_admin_stats). Protected by a secret you choose.
// Deploy: Edge Functions > new function "admin-stats" > paste > turn OFF "Verify JWT" (it checks its own secret).
// Then Edge Functions > Secrets > add ADMIN_FUNCTION_SECRET (a long random string, keep it private).
// Call it with the header:  x-admin-secret: <your secret>
const enc = new TextEncoder();
function same(a: string, b: string): boolean {
  const x = enc.encode(a), y = enc.encode(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req) => {
  const secret = Deno.env.get('ADMIN_FUNCTION_SECRET') || '';
  if (!secret) return json({ error: 'ADMIN_FUNCTION_SECRET is not set' }, 503);
  if (!same(req.headers.get('x-admin-secret') || '', secret)) return json({ error: 'Unauthorized' }, 401);
  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/af_admin_stats`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8000) });
    if (!r.ok) return json({ error: r.status === 404 ? 'Run migration 009 first' : `Database error ${r.status}` }, 502);
    return json(await r.json());
  } catch { return json({ error: 'Database unreachable' }, 502); }
});
