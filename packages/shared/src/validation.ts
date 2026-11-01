/**
 * Zod Validation Schemas for Arbitrage Finder Pro
 */

import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Must contain at least one number'),
  displayName: z.string().min(2, 'Display name must be at least 2 characters').max(50),
});

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const socialLoginSchema = z.object({
  // Signed OIDC ID token issued by Google or Apple
  idToken: z.string().min(20, 'Missing identity token').max(8192),
  // Apple only returns the user's name on first authorization; the client forwards it
  displayName: z.string().min(1).max(50).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Must contain at least one number'),
});

export const calculationInputSchema = z.object({
  totalStake: z.number().positive('Total stake must be greater than zero'),
  roundStakeTo: z.number().min(0).max(100).default(0.01),
  minStake: z.number().min(0).default(0),
  outcomes: z
    .array(
      z.object({
        name: z.string().min(1),
        odds: z.number().gt(1.0, 'Decimal odds must be strictly greater than 1.00'),
        bookmaker: z.string().default('Bookmaker'),
        commissionPercent: z.number().min(0).max(90).default(0),
        customStake: z.number().optional(),
      })
    )
    .min(2, 'At least 2 outcomes required')
    .max(5, 'Maximum 5 outcomes supported'),
});

// Safaricom phone format: 2547XXXXXXXX or 2541XXXXXXXX, 07XXXXXXXX, 01XXXXXXXX, +254...
export const mpesaPhoneRegex = /^(?:254|\+254|0)?([17]\d{8})$/;

export function normalizeMpesaPhone(phone: string): string {
  const clean = phone.replace(/[\s\-\+]/g, '');
  const match = clean.match(/^(?:254|0)?([17]\d{8})$/);
  if (!match) {
    throw new Error('Invalid Kenyan mobile number. Must be Safaricom (e.g. 0712345678 or 254712345678)');
  }
  return `254${match[1]}`;
}

export const mpesaInitiateSchema = z.object({
  tier: z.enum(['pro']), // Normal is no longer sold; existing Normal subscriptions keep running until they expire
  billingPeriod: z.enum(['weekly', 'monthly', 'yearly']),
  phoneNumber: z.string().refine(val => mpesaPhoneRegex.test(val.replace(/[\s\-\+]/g, '')), {
    message: 'Invalid Safaricom phone number. Provide valid Kenyan mobile format.',
  }),
});

export const wiseInitiateSchema = z.object({
  tier: z.enum(['pro']), // Normal is no longer sold; existing Normal subscriptions keep running until they expire
  billingPeriod: z.enum(['weekly', 'monthly', 'yearly']),
  currency: z.enum(['USD', 'EUR', 'GBP']).default('USD'),
});

export const cryptoInitiateSchema = z.object({
  tier: z.enum(['pro']), // Normal is no longer sold; existing Normal subscriptions keep running until they expire
  billingPeriod: z.enum(['weekly', 'monthly', 'yearly']),
});

export const alertRuleSchema = z.object({
  name: z.string().min(1, 'Name is required').max(50),
  sport: z.enum(['all', 'football', 'basketball', 'tennis', 'baseball', 'icehockey', 'mma', 'cricket']).default('all'),
  minMarginPercent: z.number().min(0.1, 'Min margin must be at least 0.1%').max(50),
  bookmakerId: z.string().optional(),
  market: z.enum(['all', 'h2h', 'totals', 'spreads', 'outrights']).default('all'),
});
