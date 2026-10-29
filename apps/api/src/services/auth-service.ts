/**
 * Authentication and Security Service
 * Implements real registration, login, secure salted hashing, JWT verification, and entitlement checks.
 */

import crypto from 'crypto';
import { UserProfile, UserSubscription, SubscriptionTier } from '../../../../packages/shared/src/types';
import type { SocialProfile } from './social-auth';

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
const JWT_SECRET: string = (() => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return crypto.randomBytes(32).toString('hex');
})();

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
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(str).digest('base64url');
  return `${str}.${signature}`;
}

export function verifyToken(token: string): { userId: string; email: string; role: 'customer' | 'admin'; tier: SubscriptionTier } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadStr, signature] = parts;
    const expectedSig = crypto.createHmac('sha256', JWT_SECRET).update(payloadStr).digest('base64url');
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
  if (process.env.NODE_ENV !== 'production' && usersStore.size === 0) {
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

export function getUserByEmail(email: string): StoredUser | undefined {
  for (const user of usersStore.values()) {
    if (user.email.toLowerCase() === email.toLowerCase()) return user;
  }
  return undefined;
}

export function getUserById(id: string): StoredUser | undefined {
  const user = usersStore.get(id);
  if (!user) return undefined;
  
  // Check subscription expiry server-side
  if (user.subscription.status === 'active' && user.subscription.expiresAt) {
    const expDate = new Date(user.subscription.expiresAt).getTime();
    if (Date.now() > expDate) {
      user.subscription.status = 'expired';
      user.subscription.tier = 'free';
    }
  }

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
export function findOrCreateSocialUser(profile: SocialProfile, displayNameHint?: string): { user: StoredUser; isNew: boolean } {
  const existing = getUserByEmail(profile.email);

  if (existing) {
    if (!existing.emailVerified && existing.passwordHash) {
      existing.passwordHash = '';
      existing.passwordSalt = '';
    }
    existing.emailVerified = true;
    existing.role = roleForEmail(existing.email, true);
    existing.authProviders = Array.from(new Set([...(existing.authProviders || []), profile.provider]));
    if (!existing.avatarUrl && profile.picture) existing.avatarUrl = profile.picture;
    usersStore.set(existing.id, existing);
    return { user: getUserById(existing.id)!, isNew: false };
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
  usersStore.set(id, user);
  return { user, isNew: true };
}
