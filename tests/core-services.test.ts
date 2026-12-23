import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-1234';
process.env.ADMIN_EMAILS = 'boss@example.com, Other@Example.com';
delete process.env.PAYHERO_AUTH_TOKEN; // payments in these tests are not "live"
const auth = await import('../apps/api/src/services/auth-service.js');
const mpesa = await import('../apps/api/src/services/mpesa-service.js');
const chat = await import('../apps/api/src/services/chat-service.js');
const { createFailureRateLimiter } = await import('../apps/api/src/services/rate-limit.js');

function mkUser(id: string, pw = 'Passw0rdX'): any {
  const salt = crypto.randomBytes(16).toString('hex');
  const u: any = { id, email: `${id}@x.test`, passwordSalt: salt, passwordHash: auth.hashPassword(pw, salt), displayName: id, role: 'customer', createdAt: new Date().toISOString(), emailVerified: true, subscription: { id: 's', userId: id, tier: 'free', billingPeriod: 'monthly', status: 'active' }, preferences: {}, savedOpportunities: [] };
  auth.usersStore.set(id, u);
  return u;
}

// ---------------- sign-in ----------------
test('password check accepts the right password only; social-only accounts never match', () => {
  const u = mkUser('a1');
  assert.ok(auth.verifyPassword(u, 'Passw0rdX'));
  assert.ok(!auth.verifyPassword(u, 'passw0rdx'));
  assert.ok(!auth.verifyPassword({ ...u, passwordHash: '', passwordSalt: '' }, ''));
});

test('session tokens: valid works, tampered/expired/garbage are refused', () => {
  const u = mkUser('a2');
  const t = auth.generateToken(u);
  assert.equal(auth.verifyToken(t)?.userId, 'a2');
  const [body, sig] = t.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), role: 'admin' })).toString('base64url');
  assert.equal(auth.verifyToken(`${forged}.${sig}`), null);
  assert.equal(auth.verifyToken('nope'), null);
  const real = Date.now; Date.now = () => real() + 8 * 24 * 3600 * 1000;
  try { assert.equal(auth.verifyToken(t), null); } finally { Date.now = real; }
});

test('admin role needs a listed email AND a verified email', () => {
  assert.equal(auth.roleForEmail('boss@example.com', true), 'admin');
  assert.equal(auth.roleForEmail('OTHER@example.com', true), 'admin');
  assert.equal(auth.roleForEmail('boss@example.com', false), 'customer');
  assert.equal(auth.roleForEmail('someone@example.com', true), 'customer');
});

test('failed-login limiter blocks after the limit and frees after the window', () => {
  let now = 1000;
  const lim = createFailureRateLimiter({ maxFailures: 3, windowMs: 60_000, now: () => now });
  const hit = (status: number) => {
    let blocked = false; let onFinish: any;
    const res: any = { statusCode: status, setHeader() {}, status(c: number) { blocked = c === 429; return this; }, json() {}, on(_: string, f: any) { onFinish = f; } };
    lim({ ip: '1.2.3.4' } as any, res, () => {});
    if (!blocked && onFinish) onFinish();
    return blocked;
  };
  assert.equal(hit(401), false); assert.equal(hit(401), false); assert.equal(hit(401), false);
  assert.equal(hit(401), true);                    // 4th attempt is blocked
  now += 61_000;
  assert.equal(hit(200), false);                   // window passed
});

// ---------------- payments ----------------
function attempt(id: string, userId: string, charged = 1000): any {
  const a: any = { id, userId, planId: 'p', tier: 'pro', billingPeriod: 'monthly', amountUsd: 10, currency: 'KES', chargedAmount: charged, paymentMethod: 'mpesa', merchantTransactionId: `m_${id}`, providerReference: `ref_${id}`, status: 'pending', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  mpesa.paymentAttemptsStore.set(a.merchantTransactionId, a); mpesa.paymentAttemptsStore.set(a.id, a); mpesa.paymentAttemptsStore.set(a.providerReference, a);
  return a;
}
const cb = (ref: string, o: Record<string, unknown> = {}) => ({ response: { CheckoutRequestID: ref, ResultCode: 0, ResultDesc: 'ok', MpesaReceiptNumber: `R${Math.random().toString(36).slice(2, 9).toUpperCase()}`, Amount: 1000, ...o } });

test('a good callback activates the plan once; a replay does not re-activate', async () => {
  const u = mkUser('p1'); const a = attempt('pay1', u.id);
  const r1 = await mpesa.handleMpesaCallback(cb(a.providerReference));
  assert.equal(r1.status, 'confirmed');
  assert.equal(auth.usersStore.get('p1')!.subscription.tier, 'pro');
  const r2 = await mpesa.handleMpesaCallback(cb(a.providerReference));
  assert.equal(r2.status, 'confirmed'); assert.match(r2.message, /already processed/);
});

test('underpaid, receipt-less and duplicate-receipt callbacks go to review and never unlock a plan', async () => {
  const u = mkUser('p2');
  const under = attempt('pay2', u.id); const noReceipt = attempt('pay3', u.id); const dup1 = attempt('pay4', u.id); const dup2 = attempt('pay5', u.id);
  assert.equal((await mpesa.handleMpesaCallback(cb(under.providerReference, { Amount: 10 }))).status, 'under_review');
  assert.equal((await mpesa.handleMpesaCallback(cb(noReceipt.providerReference, { MpesaReceiptNumber: undefined }))).status, 'under_review');
  assert.equal(auth.usersStore.get('p2')!.subscription.tier, 'free');
  assert.equal((await mpesa.handleMpesaCallback(cb(dup1.providerReference, { MpesaReceiptNumber: 'SAMEREC1' }))).status, 'confirmed');
  assert.equal((await mpesa.handleMpesaCallback(cb(dup2.providerReference, { MpesaReceiptNumber: 'SAMEREC1' }))).status, 'under_review');
});

test('cancelled, failed, malformed and unknown callbacks never activate', async () => {
  const u = mkUser('p3'); const c = attempt('pay6', u.id); const f = attempt('pay7', u.id);
  assert.equal((await mpesa.handleMpesaCallback(cb(c.providerReference, { ResultCode: 1032 }))).status, 'cancelled');
  assert.equal((await mpesa.handleMpesaCallback(cb(f.providerReference, { ResultCode: 1 }))).status, 'failed');
  assert.equal((await mpesa.handleMpesaCallback({})).success, false);
  assert.equal((await mpesa.handleMpesaCallback(cb('does_not_exist'))).success, false);
  assert.equal(auth.usersStore.get('p3')!.subscription.tier, 'free');
});

// ---------------- chat ----------------
test('chat text rules: links, empty, long and control characters', () => {
  assert.equal(chat.validateText('  BTC   spread\n looks good '), 'BTC spread looks good');
  for (const bad of ['', '   ', 'see https://x.com', 'join t.me/abc', 'go to www.scam.io', 'binance.com is down', 'a'.repeat(401)]) {
    assert.throws(() => chat.validateText(bad), (e: any) => e instanceof chat.ChatError && e.status === 400, bad.slice(0, 20));
  }
});

test('chat: post, like toggle, own-only delete, and a posting gap', async () => {
  const me = { id: 'c1', displayName: 'Me', isAdmin: false, paid: false };
  const other = { id: 'c2', displayName: 'Other', isAdmin: false, paid: false };
  const m = await chat.postMessage(me, 'hello traders', 'spreads');
  await assert.rejects(() => chat.postMessage(me, 'again right away', 'spreads'), (e: any) => e.status === 429);
  assert.deepEqual(await chat.toggleLike('c2', m.id), { likes: 1, likedByMe: true });
  assert.deepEqual(await chat.toggleLike('c2', m.id), { likes: 0, likedByMe: false });
  await assert.rejects(() => chat.deleteMessage({ id: other.id, isAdmin: false }, m.id));
  await chat.deleteMessage({ id: me.id, isAdmin: false }, m.id);
  await assert.rejects(() => chat.toggleLike('c2', m.id), (e: any) => e.status === 404);
});
