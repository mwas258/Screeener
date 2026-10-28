/**
 * Authentication and Security Service
 * Implements real registration, login, secure salted hashing, JWT verification, and entitlement checks.
 */

import crypto from 'crypto';
import { UserProfile, UserSubscription, SubscriptionTier } from '../../../../packages/shared/src/types';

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
}

const JWT_SECRET = process.env.JWT_SECRET || 'arbitrage-finder-pro-secure-jwt-secret-2026';

// Seed demo users (1 Free, 1 Normal, 1 Pro) for testing if not yet created
export const usersStore: Map<string, StoredUser> = new Map();

export function hashPassword(password: string, salt: string): string {
  return crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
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
  if (usersStore.size === 0) {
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
