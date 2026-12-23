import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-1234';
const a = await import('../apps/api/src/services/auth-service.js');

function mk(id: string, pw: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const u: any = { id, email: `${id}@x.test`, passwordSalt: salt, passwordHash: a.hashPassword(pw, salt), displayName: 'T', role: 'customer', createdAt: new Date().toISOString(), emailVerified: false, subscription: { tier: 'free', status: 'active' }, preferences: {}, savedOpportunities: [] };
  a.usersStore.set(id, u);
  return u;
}

test('a fresh reset token finds the user', async () => {
  const u = mk('u1', 'Oldpass1');
  const { token } = a.createResetToken(u);
  assert.equal((await a.userForResetToken(token))?.id, 'u1');
});

test('a reset token works once: after the password changes it is dead', async () => {
  const u = mk('u2', 'Oldpass1');
  const { token } = a.createResetToken(u);
  await a.setPassword(u, 'Newpass22');
  assert.equal(await a.userForResetToken(token), undefined);
  assert.ok(a.verifyPassword(u, 'Newpass22'));
  assert.ok(!a.verifyPassword(u, 'Oldpass1'));
});

test('tampered, malformed and foreign tokens are refused', async () => {
  const u = mk('u3', 'Oldpass1');
  const { token } = a.createResetToken(u);
  const [body, sig] = token.split('.');
  assert.equal(await a.userForResetToken(`${body}.${sig.slice(0, -2)}xx`), undefined);
  assert.equal(await a.userForResetToken('garbage'), undefined);
  assert.equal(await a.userForResetToken(''), undefined);
  // a normal session token must never work as a reset token
  assert.equal(await a.userForResetToken(a.generateToken(u)), undefined);
});

test('an expired reset token is refused', async () => {
  const u = mk('u4', 'Oldpass1');
  const real = Date.now;
  const { token } = a.createResetToken(u);
  Date.now = () => real() + 31 * 60 * 1000;
  try { assert.equal(await a.userForResetToken(token), undefined); } finally { Date.now = real; }
});
