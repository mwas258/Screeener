/**
 * Authentication and Security Service
 * Implements real registration, login, secure salted hashing, JWT verification, and entitlement checks.
 */

import crypto from 'crypto';
import { UserProfile, UserSubscription, SubscriptionTier } from '../../../../packages/shared/src/types.js';
import type { SocialProfile } from './social-auth.js';
import { isDbEnabled, dbSelect, dbInsert, dbUpsert, DbConflictError, dbDelete } from './db.js';

// In-memory persistent state for sessions & fallback storage
export interface StoredUser {
  id: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  displayName: string;
  role: 'customer' | 'admin';
  createdAt: string;
  emailVerified: boolean;
  subscription: UserSubscription;
  preferences: UserProfile['preferences'];
  savedOpportunities: string[];
  /** Linked social identity providers, e.g. ['google', 'apple'] */
  authProviders?: string[];
  avatarUrl?: string;
}

// A guessable fallback secret would let anyone forge tokens (including admin). Require a real one in production;
// in development use a random per-process secret (sessions reset on restart, which is fine for in-memory users).
let devSecret: string | undefined;
function getJwtSecret(): string {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    // Thrown lazily (not at import) so one missing variable cannot take the whole API down with an opaque 500.
    throw new Error('JWT_SECRET must be set in production');
  }
  return (devSecret ??= crypto.randomBytes(32).toString('hex'));
}

/**
 * Setup problems that make sign-in unsafe or unreliable. Empty array = ready.
 * Surfaced on /api/health and as a clear 503 on the auth routes.
 */
export function configProblems(): string[] {
  const problems: string[] = [];
  if (process.env.NODE_ENV === 'production') {
    if (!process.env.JWT_SECRET) problems.push('JWT_SECRET is not set');
    if (!isDbEnabled() && process.env.ALLOW_IN_MEMORY_STORAGE !== 'true') {
      problems.push('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set (serverless hosts cannot keep accounts in memory)');
    }
  }
  return problems;
}

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

/** Role for an email: admin only if explicitly listed in ADMIN_EMAILS (and only usable once the email is verified). */
export function roleForEmail(email: string, emailVerified: boolean): 'customer' | 'admin' {
  return emailVerified && ADMIN_EMAILS.includes(email.toLowerCase()) ? 'admin' : 'customer';
}

// Seed demo users (1 Free, 1 Normal, 1 Pro) for testing if not yet created
export const usersStore: Map<string, StoredUser> = new Map();

export function hashPassword(password: string, salt: string): string {
  return crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
}

/**
 * Constant-time password check. Social-only accounts have no password
 * (empty hash) and can never match.
 */
export function verifyPassword(user: StoredUser, password: string): boolean {
  if (!user.passwordHash || !user.passwordSalt) return false;
  const expected = Buffer.from(user.passwordHash, 'hex');
  const actual = Buffer.from(hashPassword(password, user.passwordSalt), 'hex');
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function generateToken(user: StoredUser): string {
  const payload = {
    userId: user.id,
    email: user.email,
    role: user.role,
    tier: user.subscription.tier,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7, // 7 days
  };
  const str = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', getJwtSecret()).update(str).digest('base64url');
  return `${str}.${signature}`;
}

export function verifyToken(token: string): { userId: string; email: string; role: 'customer' | 'admin'; tier: SubscriptionTier } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadStr, signature] = parts;
    const expectedSig = crypto.createHmac('sha256', getJwtSecret()).update(payloadStr).digest('base64url');
    if (signature !== expectedSig) return null;

    const payload = JSON.parse(Buffer.from(payloadStr, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null; // Expired
    }
    return payload;
  } catch {
    return null;
  }
}

// Initialize default test account
export function seedDefaultUsers() {
  // The demo account has a published password, so it must never exist in production.
  if (process.env.NODE_ENV !== 'production' && !isDbEnabled() && usersStore.size === 0) {
    const salt = crypto.randomBytes(16).toString('hex');
    const demoUser: StoredUser = {
      id: 'usr_demo_pro_101',
      email: 'trader@arbitragefinder.pro',
      passwordSalt: salt,
      passwordHash: hashPassword('ProTrader2026!', salt),
      displayName: 'Alex Kimani',
      role: 'customer',
      createdAt: new Date().toISOString(),
      emailVerified: true,
      subscription: {
        id: 'sub_demo_1',
        userId: 'usr_demo_pro_101',
        tier: 'pro',
        billingPeriod: 'yearly',
        status: 'active',
        startsAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
        expiresAt: new Date(Date.now() + 335 * 24 * 3600 * 1000).toISOString(),
        autoRenew: true,
      },
      preferences: {
        defaultCurrency: 'USD',
        defaultTradeCapital: 1000,
        minSpreadFilter: 0.1,
        soundAlerts: true,
        theme: 'dark',
      },
      savedOpportunities: [],
    };
    usersStore.set(demoUser.id, demoUser);
  }
}

seedDefaultUsers();

// ---------------------------------------------------------------------------
// User repository: Supabase Postgres when configured, in-memory otherwise.
// `usersStore` is a read-through cache. Entries are refreshed from the database after
// CACHE_TTL_MS so that changes made by another server instance (e.g. a payment callback
// that upgraded a plan) show up quickly, and objects are updated in place so references stay valid.
// ---------------------------------------------------------------------------

const CACHE_TTL_MS = 10_000;
const cachedAt = new Map<string, number>();

function userToRow(u: StoredUser) {
  return {
    id: u.id,
    email: u.email.toLowerCase(),
    password_hash: u.passwordHash || '',
    password_salt: u.passwordSalt || '',
    display_name: u.displayName,
    role: u.role,
    email_verified: u.emailVerified,
    auth_providers: u.authProviders || [],
    avatar_url: u.avatarUrl ?? null,
    subscription: u.subscription,
    preferences: u.preferences,
    saved_opportunities: u.savedOpportunities || [],
    created_at: u.createdAt,
    updated_at: new Date().toISOString(),
  };
}

function rowToUser(r: any): StoredUser {
  return {
    id: r.id,
    email: r.email,
    passwordHash: r.password_hash || '',
    passwordSalt: r.password_salt || '',
    displayName: r.display_name,
    role: r.role === 'admin' ? 'admin' : 'customer',
    createdAt: r.created_at,
    emailVerified: Boolean(r.email_verified),
    subscription: r.subscription,
    preferences: r.preferences,
    savedOpportunities: Array.isArray(r.saved_opportunities) ? r.saved_opportunities : [],
    authProviders: Array.isArray(r.auth_providers) ? r.auth_providers : [],
    avatarUrl: r.avatar_url ?? undefined,
  };
}

/** Put a database user into the cache, updating an existing object in place. */
function cacheUser(fresh: StoredUser): StoredUser {
  const existing = usersStore.get(fresh.id);
  const target = existing ? Object.assign(existing, fresh) : fresh;
  usersStore.set(target.id, target);
  cachedAt.set(target.id, Date.now());
  return target;
}

export async function getUserByEmail(email: string): Promise<StoredUser | undefined> {
  const wanted = email.trim().toLowerCase();
  for (const user of usersStore.values()) {
    if (user.email.toLowerCase() === wanted) {
      if (isDbEnabled() && Date.now() - (cachedAt.get(user.id) || 0) > CACHE_TTL_MS) break; // refresh below
      return user;
    }
  }
  if (!isDbEnabled()) return undefined;
  const rows = await dbSelect('app_users', { email: wanted });
  return rows[0] && !rows[0].deleted_at ? cacheUser(rowToUser(rows[0])) : undefined;
}

export async function getUserById(id: string): Promise<StoredUser | undefined> {
  let user = usersStore.get(id);

  if (isDbEnabled() && (!user || Date.now() - (cachedAt.get(id) || 0) > CACHE_TTL_MS)) {
    const rows = await dbSelect('app_users', { id });
    if (rows[0] && !rows[0].deleted_at) {
      user = cacheUser(rowToUser(rows[0]));
    } else {
      usersStore.delete(id); // deleted elsewhere
      cachedAt.delete(id);
      return undefined;
    }
  }
  if (!user) return undefined;

  // Check subscription expiry server-side
  if (user.subscription.status === 'active' && user.subscription.expiresAt) {
    const expDate = new Date(user.subscription.expiresAt).getTime();
    if (Date.now() > expDate) {
      user.subscription.status = 'expired';
      user.subscription.tier = 'free';
    }
  }

  // Role follows ADMIN_EMAILS live (verified emails only), so adding yourself to the list works without a new sign-up.
  const shouldBe = roleForEmail(user.email, user.emailVerified);
  if (shouldBe === 'admin' && user.role !== 'admin') user.role = 'admin';
  applyAdminEntitlement(user);
  return user;
}

// Administrators get everything Pro offers (unlimited spreads, no ads, top limits) without a purchase. The grant is
// in-memory only: saveUser() writes the account's real subscription back, never the grant.
const adminGrants = new WeakMap<StoredUser, { real: UserSubscription; grant: UserSubscription }>();
function applyAdminEntitlement(user: StoredUser) {
  if (user.role !== 'admin') return;
  const existing = adminGrants.get(user);
  if (existing && user.subscription === existing.grant) return;
  const real = user.subscription;
  const grant: UserSubscription = {
    id: `admin_${user.id}`,
    userId: user.id,
    tier: 'pro',
    billingPeriod: 'yearly',
    status: 'active',
    startsAt: real.startsAt || new Date().toISOString(),
    expiresAt: new Date(Date.now() + 10 * 365 * 24 * 3600 * 1000).toISOString(),
    autoRenew: false,
  };
  adminGrants.set(user, { real, grant });
  user.subscription = grant;
}

/** Create a brand-new account. Throws DbConflictError if the email is already registered. */
export async function createUser(user: StoredUser): Promise<StoredUser> {
  user.email = user.email.toLowerCase();
  if (isDbEnabled()) {
    await dbInsert('app_users', userToRow(user)); // unique index enforces one account per email, even across instances
  } else if (await getUserByEmail(user.email)) {
    throw new DbConflictError('An account with this email already exists');
  }
  usersStore.set(user.id, user);
  cachedAt.set(user.id, Date.now());
  return user;
}

/** Persist changes to an existing account (profile, subscription, saved items, linked providers). */
export async function saveUser(user: StoredUser): Promise<void> {
  const g = adminGrants.get(user);
  // If the subscription is still the admin grant, persist the real one. A genuine change (e.g. a purchase) is kept.
  if (g && user.subscription === g.grant) {
    if (isDbEnabled()) await dbUpsert('app_users', userToRow({ ...user, subscription: g.real }), 'id');
    usersStore.set(user.id, user);
    cachedAt.set(user.id, Date.now());
    return;
  }
  if (isDbEnabled()) await dbUpsert('app_users', userToRow(user), 'id');
  usersStore.set(user.id, user);
  cachedAt.set(user.id, Date.now());
}

/**
 * Delete an account (Google Play requires this). With payment history the row is anonymised and kept so payment records
 * stay intact for accounting; otherwise it is removed entirely. Either way the person can no longer sign in and every
 * piece of personal data we hold (name, email, password hash, saved items, rewards, alerts, tracking) is gone.
 */
export async function deleteAccount(user: StoredUser): Promise<{ anonymised: boolean }> {
  let anonymised = false;
  if (isDbEnabled()) {
    const payments = await dbSelect('payment_attempts', { user_id: user.id }, 1);
    if (payments.length > 0) {
      const anon: StoredUser = {
        ...user,
        email: `deleted-${user.id}@deleted.invalid`,
        displayName: 'Deleted user',
        passwordHash: '',
        passwordSalt: '',
        role: 'customer',
        emailVerified: false,
        authProviders: [],
        avatarUrl: undefined,
        savedOpportunities: [],
      };
      await dbUpsert('app_users', { ...userToRow(anon), deleted_at: new Date().toISOString() }, 'id');
      await dbDelete('user_state', { user_id: user.id });
      anonymised = true;
    } else {
      await dbDelete('app_users', { id: user.id }); // user_state rows go with it (ON DELETE CASCADE)
    }
  }
  usersStore.delete(user.id);
  cachedAt.delete(user.id);
  return { anonymised };
}

/** Activate a paid plan on an account. Shared by M-Pesa and Wise so both behave identically. */
export async function activateSubscription(
  userId: string,
  plan: { tier: SubscriptionTier; billingPeriod: 'weekly' | 'monthly' | 'yearly'; paymentId: string }
): Promise<StoredUser | undefined> {
  const user = await getUserById(userId);
  if (!user) return undefined;
  const durationDays = plan.billingPeriod === 'yearly' ? 365 : plan.billingPeriod === 'weekly' ? 7 : 30;
  user.subscription = {
    id: `sub_${Date.now()}`,
    userId: user.id,
    tier: plan.tier,
    billingPeriod: plan.billingPeriod,
    status: 'active',
    startsAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + durationDays * 24 * 3600 * 1000).toISOString(),
    autoRenew: false,
    lastPaymentId: plan.paymentId,
  };
  await saveUser(user);
  return user;
}

/** Public, client-safe view of a user (never includes hashes/salts). */
export function toPublicUser(user: StoredUser) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    subscription: user.subscription,
    preferences: user.preferences,
    avatarUrl: user.avatarUrl,
    authProviders: user.authProviders || [],
    hasPassword: Boolean(user.passwordHash),
  };
}

/**
 * Finds or creates the account for a verified social identity.
 *
 * - Existing account with the same email: the provider is linked. If that
 *   account was created with a password but its email was never verified, the
 *   password is revoked, so someone who pre-registered a victim's email
 *   cannot keep access after the real owner signs in with Google/Apple.
 * - No account: a new free-tier, password-less account is created.
 */
export async function findOrCreateSocialUser(profile: SocialProfile, displayNameHint?: string): Promise<{ user: StoredUser; isNew: boolean }> {
  const existing = await getUserByEmail(profile.email);

  if (existing) {
    if (!existing.emailVerified && existing.passwordHash) {
      existing.passwordHash = '';
      existing.passwordSalt = '';
    }
    existing.emailVerified = true;
    existing.role = roleForEmail(existing.email, true);
    existing.authProviders = Array.from(new Set([...(existing.authProviders || []), profile.provider]));
    if (!existing.avatarUrl && profile.picture) existing.avatarUrl = profile.picture;
    await saveUser(existing);
    return { user: (await getUserById(existing.id)) || existing, isNew: false };
  }

  const id = `usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const fallbackName = profile.email.split('@')[0];
  const displayName = (profile.name || displayNameHint || fallbackName).trim().slice(0, 50) || fallbackName;

  const user: StoredUser = {
    id,
    email: profile.email,
    passwordSalt: '',
    passwordHash: '',
    displayName: displayName.length >= 2 ? displayName : fallbackName,
    role: roleForEmail(profile.email, true),
    createdAt: new Date().toISOString(),
    emailVerified: true,
    subscription: {
      id: `sub_${Date.now()}`,
      userId: id,
      tier: 'free',
      billingPeriod: 'monthly',
      status: 'active',
      startsAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
      autoRenew: false,
    },
    preferences: {
      defaultCurrency: 'USD',
      defaultTradeCapital: 1000,
      minSpreadFilter: 0.1,
      soundAlerts: true,
      theme: 'dark',
    },
    savedOpportunities: [],
    authProviders: [profile.provider],
    avatarUrl: profile.picture,
  };
  try {
    await createUser(user);
  } catch (err) {
    // Two sign-ins for the same new email raced: the other one won, so link to that account instead.
    if (err instanceof DbConflictError) {
      const winner = await getUserByEmail(profile.email);
      if (winner) return findOrCreateSocialUser(profile, displayNameHint);
    }
    throw err;
  }
  return { user, isNew: true };
}

// ---- Password reset (stateless, single-use, 30 minutes) ----
// The token carries a fingerprint of the current password. Once the password changes the fingerprint no longer
// matches, so a reset link can be used exactly once and a stolen old link is dead.
const RESET_MINUTES = 30;
const resetFingerprint = (u: StoredUser) => crypto.createHash('sha256').update(`${u.passwordSalt}:${u.passwordHash}`).digest('hex').slice(0, 20);
const resetSig = (body: string) => crypto.createHmac('sha256', getJwtSecret()).update(`password-reset:${body}`).digest('base64url');

export function createResetToken(user: StoredUser): { token: string; expiresInMinutes: number } {
  const body = Buffer.from(JSON.stringify({ u: user.id, f: resetFingerprint(user), exp: Math.floor(Date.now() / 1000) + RESET_MINUTES * 60 })).toString('base64url');
  return { token: `${body}.${resetSig(body)}`, expiresInMinutes: RESET_MINUTES };
}

/** Returns the user when the token is genuine, unexpired and unused; otherwise undefined. */
export async function userForResetToken(token: string): Promise<StoredUser | undefined> {
  try {
    const [body, sig] = String(token).split('.');
    if (!body || !sig) return undefined;
    const want = Buffer.from(resetSig(body)); const got = Buffer.from(sig);
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return undefined;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!p?.u || !p?.f || typeof p.exp !== 'number' || p.exp < Math.floor(Date.now() / 1000)) return undefined;
    const user = await getUserById(p.u);
    return user && resetFingerprint(user) === p.f ? user : undefined;
  } catch { return undefined; }
}

/** Sets a new password (fresh salt). The caller has already validated the token and the password rules. */
export async function setPassword(user: StoredUser, newPassword: string): Promise<void> {
  user.passwordSalt = crypto.randomBytes(16).toString('hex');
  user.passwordHash = hashPassword(newPassword, user.passwordSalt);
  await saveUser(user);
}
