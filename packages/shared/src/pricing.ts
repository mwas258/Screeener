/**
 * Canonical Subscription Plans and Pricing Engine
 * 
 * Strict specifications from Section 7:
 * Normal subscription:
 * - Monthly: $15
 * - Yearly before discount: $180
 * - Yearly discount: 10%, equal to $18
 * - Final yearly price: $162
 * - Total yearly savings: $18
 * 
 * Pro subscription:
 * - Monthly: $35
 * - Yearly before discount: $420
 * - Yearly discount: 10%, equal to $42
 * - Final yearly price: $378
 * - Total yearly savings: $42
 */

import { SubscriptionPlan, SubscriptionTier, BillingPeriod } from './types.js';

export const DEFAULT_USD_TO_KES_RATE = 130.0; // Transparent exchange rate policy

export const SUBSCRIPTION_PLANS: Record<string, SubscriptionPlan> = {
  'normal-monthly': {
    id: 'normal-monthly',
    tier: 'normal',
    title: 'Normal Monthly',
    billingPeriod: 'monthly',
    priceUsd: 15,
    features: [
      'Standard arbitrage scanner (2-way & 3-way)',
      'Basic sport, market, and bookmaker filters',
      'Interactive stake & commission calculator',
      'Up to 15 saved opportunities',
      'Configurable custom margin alerts (up to 3 rules)',
      'Standard 24h opportunity history',
    ],
    entitlements: {
      maxSavedOpportunities: 15,
      maxAlertRules: 3,
      accessAdvancedFilters: false,
      accessExtendedHistory: false,
      refreshRateSeconds: 30,
      exportEnabled: false,
    },
  },
  'normal-yearly': {
    id: 'normal-yearly',
    tier: 'normal',
    title: 'Normal Yearly',
    billingPeriod: 'yearly',
    priceUsd: 162,
    originalPriceUsd: 180,
    discountUsd: 18,
    discountPercent: 10,
    features: [
      'All Normal Monthly features',
      'Save 10% ($18 discount applied)',
      '12 months uninterrupted scanner access',
      'Priority odds refresh (20s rate)',
    ],
    entitlements: {
      maxSavedOpportunities: 25,
      maxAlertRules: 5,
      accessAdvancedFilters: false,
      accessExtendedHistory: false,
      refreshRateSeconds: 20,
      exportEnabled: false,
    },
  },
  'pro-weekly': {
    id: 'pro-weekly',
    tier: 'pro',
    title: 'Pro Weekly',
    billingPeriod: 'weekly',
    priceUsd: 9,
    features: ['Every spread, triangular and DEX scan in full', '7 days of Pro access'],
    entitlements: {
      maxSavedOpportunities: 100,
      maxAlertRules: 50,
      accessAdvancedFilters: true,
      accessExtendedHistory: true,
      refreshRateSeconds: 5,
      exportEnabled: true,
    },
  },
  'pro-monthly': {
    id: 'pro-monthly',
    tier: 'pro',
    title: 'Pro Monthly',
    billingPeriod: 'monthly',
    priceUsd: 35,
    features: [
      'Ultra-fast arbitrage scanner (5s real-time feeds)',
      'Advanced filters: bookmaker blacklists & market deep-dive',
      'Expanded saved opportunities (up to 100)',
      'Unlimited custom alert rules & instant in-app alerts',
      'Extended 30-day opportunity history & analytics',
      'One-click CSV & JSON export',
      'Priority bookmaker odds change detection',
    ],
    entitlements: {
      maxSavedOpportunities: 100,
      maxAlertRules: 50,
      accessAdvancedFilters: true,
      accessExtendedHistory: true,
      refreshRateSeconds: 5,
      exportEnabled: true,
    },
  },
  'pro-yearly': {
    id: 'pro-yearly',
    tier: 'pro',
    title: 'Pro Yearly',
    billingPeriod: 'yearly',
    priceUsd: 378,
    originalPriceUsd: 420,
    discountUsd: 42,
    discountPercent: 10,
    features: [
      'All Pro Monthly features',
      'Save 10% ($42 discount applied)',
      '12 months uninterrupted Pro access',
      'VIP odds refresh rate (3s live stream)',
      'Direct API webhook feeds access',
    ],
    entitlements: {
      maxSavedOpportunities: 250,
      maxAlertRules: 100,
      accessAdvancedFilters: true,
      accessExtendedHistory: true,
      refreshRateSeconds: 3,
      exportEnabled: true,
    },
  },
};

/**
 * Validates and retrieves the canonical server-side price.
 * Ensures clients can never tamper with subscription pricing.
 */
export function getAuthoritativePlanPrice(tier: SubscriptionTier, period: BillingPeriod) {
  const planKey = `${tier}-${period}`;
  const plan = SUBSCRIPTION_PLANS[planKey];
  if (!plan) {
    throw new Error(`Invalid plan requested: ${tier} (${period})`);
  }

  let finalPrice = plan.priceUsd;
  let originalPrice = plan.originalPriceUsd || plan.priceUsd;
  let discountUsd = plan.discountUsd || 0;

  if (period === 'yearly') {
    // 10% discount check
    const expectedOriginal = tier === 'normal' ? 180 : 420;
    const expectedDiscount = tier === 'normal' ? 18 : 42;
    const expectedFinal = tier === 'normal' ? 162 : 378;

    if (finalPrice !== expectedFinal || discountUsd !== expectedDiscount || originalPrice !== expectedOriginal) {
      throw new Error(`Price invariant violation for yearly plan ${tier}`);
    }
  }

  return {
    planId: plan.id,
    tier,
    billingPeriod: period,
    priceUsd: finalPrice,
    originalPriceUsd: originalPrice,
    discountUsd,
    discountPercent: period === 'yearly' ? 10 : 0,
  };
}

/**
 * Calculates Kes amount based on verified exchange rate
 */
export function calculateMpesaAmount(amountUsd: number, exchangeRate: number = DEFAULT_USD_TO_KES_RATE): number {
  return Math.round(amountUsd * exchangeRate);
}

/**
 * How many ads a person sees: Free sees a lot, Pro Weekly slightly fewer, Pro Monthly/Yearly (and legacy paid plans) none.
 * `everyN` = one ad after every N list items.
 */
export type AdLevel = 'heavy' | 'light' | 'none';
export const AD_EVERY_N: Record<AdLevel, number> = { heavy: 3, light: 10, none: 0 };
export function adLevelFor(sub?: { tier?: string; billingPeriod?: string; status?: string; expiresAt?: string } | null): AdLevel {
  const active = !!sub && sub.status === 'active' && (!sub.expiresAt || new Date(sub.expiresAt).getTime() > Date.now());
  if (!active || sub!.tier === 'free') return 'heavy';
  if (sub!.tier === 'pro' && sub!.billingPeriod === 'weekly') return 'light';
  return 'none';
}
