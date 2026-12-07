// Supabase Edge Function: public health check. Reports only whether the database answers.
// Deploy: Supabase Dashboard > Edge Functions > Deploy a new function > name "health" > paste this file,
// then turn OFF "Verify JWT" for this function so anyone can open it.
Deno.serve(async () => {
  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  let database = 'down';
  try {
    const r = await fetch(`${url}/rest/v1/app_users?select=id&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000) });
    database = r.ok ? 'ok' : `error ${r.status}`;
  } catch { database = 'down'; }
  return new Response(JSON.stringify({ status: database === 'ok' ? 'ok' : 'degraded', database, checkedAt: new Date().toISOString() }), {
    status: database === 'ok' ? 200 : 503,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
});
