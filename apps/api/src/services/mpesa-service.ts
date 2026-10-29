/**
 * Real M-Pesa Integration (Safaricom Daraja API)
 * Merchant Type: Buy Goods Till
 * 
 * Implements:
 * - STK Push Initiation (Lipa Na M-Pesa Online)
 * - Authoritative price lookup with 10% yearly discount verification
 * - KES currency computation based on disclosed exchange rate
 * - Secure callback handler (/api/payments/mpesa/callback)
 * - ResultCode verification (0 = Success)
 * - Idempotency protection against duplicate callbacks
 * - Subscription activation ONLY upon verified payment confirmation
 */

import crypto from 'crypto';
import {
  SubscriptionTier,
  BillingPeriod,
  PaymentAttempt,
  PaymentStatus,
} from '../../../../packages/shared/src/types.js';
import {
  getAuthoritativePlanPrice,
  calculateMpesaAmount,
  DEFAULT_USD_TO_KES_RATE,
} from '../../../../packages/shared/src/pricing.js';
import { normalizeMpesaPhone } from '../../../../packages/shared/src/validation.js';
import { getUserById, activateSubscription } from './auth-service.js';
import { isDbEnabled, dbSelect, dbUpsert, DbConflictError } from './db.js';

export interface DarajaConfig {
  consumerKey: string;
  consumerSecret: string;
  passkey: string;
  shortCodeOrTill: string; // Buy Goods Till number or Store number
  partyB: string; // Head Office or Till Number
  callbackUrl: string;
  environment: 'sandbox' | 'production';
}

export const darajaConfig: DarajaConfig = {
  consumerKey: process.env.DARAJA_CONSUMER_KEY || 'daraja_live_key_placeholder',
  consumerSecret: process.env.DARAJA_CONSUMER_SECRET || 'daraja_live_secret_placeholder',
  passkey: process.env.DARAJA_PASSKEY || 'daraja_passkey_placeholder',
  shortCodeOrTill: process.env.DARAJA_TILL_NUMBER || '', // Merchant Buy Goods Till (set DARAJA_TILL_NUMBER)
  partyB: process.env.DARAJA_TILL_NUMBER || '',
  // Safaricom does not sign callbacks, so the URL carries a shared secret that the handler checks.
  callbackUrl: process.env.APP_URL
    ? `${process.env.APP_URL}/api/payments/mpesa/callback${process.env.DARAJA_CALLBACK_SECRET ? `?secret=${encodeURIComponent(process.env.DARAJA_CALLBACK_SECRET)}` : ''}`
    : '',
  environment: (process.env.DARAJA_ENV as 'sandbox' | 'production') || 'production',
};

// In-memory persistent table for payment attempts
export const paymentAttemptsStore: Map<string, PaymentAttempt> = new Map();

// Receipts already applied, so a replayed/duplicated callback can never activate twice
const usedReceipts = new Set<string>();

// ---------------------------------------------------------------------------
// Payment repository: Supabase when configured, in-memory otherwise.
// The Map is a cache keyed by every reference a payment is known by.
// ---------------------------------------------------------------------------

function remember(a: PaymentAttempt) {
  paymentAttemptsStore.set(a.merchantTransactionId, a);
  paymentAttemptsStore.set(a.id, a);
  if (a.providerReference) paymentAttemptsStore.set(a.providerReference, a);
}

function paymentToRow(a: PaymentAttempt) {
  return {
    id: a.id,
    user_id: a.userId,
    merchant_transaction_id: a.merchantTransactionId,
    provider_reference: a.providerReference ?? null,
    provider_receipt_number: a.providerReceiptNumber ?? null,
    status: a.status,
    payload: a,
    created_at: a.createdAt,
    updated_at: new Date().toISOString(),
  };
}

/** Persist a payment attempt (insert or update). */
export async function savePayment(a: PaymentAttempt): Promise<void> {
  a.updatedAt = new Date().toISOString();
  remember(a);
  if (isDbEnabled()) await dbUpsert('payment_attempts', paymentToRow(a), 'id');
}

/**
 * Look up a payment by merchant id, provider reference or internal id.
 * `fresh` bypasses the cache: used before acting on a callback so a payment already
 * confirmed by another server instance is never activated twice.
 */
export async function findPayment(ref: string, opts: { fresh?: boolean } = {}): Promise<PaymentAttempt | undefined> {
  const cached = paymentAttemptsStore.get(ref);
  if (!isDbEnabled() || (cached && !opts.fresh)) return cached;
  for (const column of ['merchant_transaction_id', 'provider_reference', 'id']) {
    const rows = await dbSelect('payment_attempts', { [column]: ref });
    if (rows[0]) {
      const fresh = rows[0].payload as PaymentAttempt;
      const target = cached ? Object.assign(cached, fresh) : fresh;
      remember(target);
      return target;
    }
  }
  return cached;
}

async function receiptAlreadyUsed(receipt: string): Promise<boolean> {
  if (usedReceipts.has(receipt)) return true;
  if (!isDbEnabled()) return false;
  const rows = await dbSelect('payment_attempts', { provider_receipt_number: receipt });
  return rows.length > 0;
}

export function isProduction() {
  return process.env.NODE_ENV === 'production';
}

/** True only when real Daraja credentials are configured. */
export function isMpesaLive(): boolean {
  return Boolean(
    process.env.DARAJA_CONSUMER_KEY && process.env.DARAJA_CONSUMER_SECRET && process.env.DARAJA_PASSKEY && darajaConfig.shortCodeOrTill && darajaConfig.callbackUrl
  );
}

/** Payment simulation (fake PIN approval) is a sandbox feature: never available in production unless explicitly enabled. */
export function isPaymentSimulationAllowed(): boolean {
  return !isProduction() || process.env.ALLOW_PAYMENT_SIMULATION === 'true';
}

export type PaymentStatusView = {
  id: string;
  status: PaymentStatus;
  statusReason?: string;
  method: string;
  tier: SubscriptionTier;
  billingPeriod: BillingPeriod;
  chargedAmount: number;
  currency: string;
  providerReference?: string;
  expiresAt?: string;
  confirmedAt?: string;
};

/** Status of one payment, only visible to the user who owns it. Marks stale attempts as expired. */
export async function getPaymentStatusForUser(userId: string, ref: string): Promise<PaymentStatusView | null> {
  const attempt = await findPayment(ref, { fresh: true });
  if (!attempt || attempt.userId !== userId) return null;
  if ((attempt.status === 'initiated' || attempt.status === 'pending') && attempt.expiresAt && Date.now() > new Date(attempt.expiresAt).getTime()) {
    attempt.status = 'expired';
    attempt.statusReason = 'Payment window elapsed before confirmation';
    await savePayment(attempt);
  }
  return {
    id: attempt.id,
    status: attempt.status,
    statusReason: attempt.statusReason,
    method: attempt.paymentMethod,
    tier: attempt.tier,
    billingPeriod: attempt.billingPeriod,
    chargedAmount: attempt.chargedAmount,
    currency: attempt.currency,
    providerReference: attempt.providerReference,
    expiresAt: attempt.expiresAt,
    confirmedAt: attempt.confirmedAt,
  };
}

/**
 * Initiates an M-Pesa STK Push payment request.
 */
export async function initiateMpesaPayment(params: {
  userId: string;
  tier: SubscriptionTier;
  billingPeriod: BillingPeriod;
  phoneNumber: string;
  exchangeRate?: number;
}): Promise<{
  paymentAttempt: PaymentAttempt;
  simulated: boolean;
  stkResponse: {
    CheckoutRequestID: string;
    ResponseDescription: string;
    CustomerMessage: string;
  };
}> {
  const { userId, tier, billingPeriod, phoneNumber } = params;
  const user = await getUserById(userId);
  if (!user) {
    throw new Error('User not found');
  }

  // 1. Authoritative price lookup on backend
  const planInfo = getAuthoritativePlanPrice(tier, billingPeriod);
  const exchangeRate = params.exchangeRate || DEFAULT_USD_TO_KES_RATE;
  const kesAmount = calculateMpesaAmount(planInfo.priceUsd, exchangeRate);
  const formattedPhone = normalizeMpesaPhone(phoneNumber);

  // Generate unique merchant transaction reference and checkout request ID
  const merchantTransactionId = `AFP-MPESA-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  // Sandbox-only id used when no real Daraja credentials exist; live payments use Safaricom's own CheckoutRequestID.
  const checkoutRequestId = `ws_CO_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const idempotencyKey = crypto.createHash('sha256').update(`${userId}:${tier}:${billingPeriod}:${merchantTransactionId}`).digest('hex');

  const paymentAttempt: PaymentAttempt = {
    id: `pay_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    userId,
    planId: planInfo.planId,
    tier,
    billingPeriod,
    amountUsd: planInfo.priceUsd,
    currency: 'KES',
    chargedAmount: kesAmount,
    exchangeRateUsdToKes: exchangeRate,
    paymentMethod: 'mpesa',
    merchantTransactionId,
    providerReference: isMpesaLive() ? undefined : checkoutRequestId,
    status: 'initiated',
    phoneNumber: formattedPhone,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(), // 15 mins to complete
  };

  await savePayment(paymentAttempt);

  let customerMessage = `Please enter your M-Pesa PIN on phone ${formattedPhone} to complete payment of KSh ${kesAmount.toLocaleString()} to Buy Goods Till ${darajaConfig.shortCodeOrTill}.`;
  let simulated = false;

  if (isMpesaLive()) {
    // Real Safaricom STK push. The CheckoutRequestID in the response is what the callback will carry.
    try {
      const base = darajaConfig.environment === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';
      const auth = Buffer.from(`${darajaConfig.consumerKey}:${darajaConfig.consumerSecret}`).toString('base64');
      const tokenRes = await fetch(`${base}/oauth/v1/generate?grant_type=client_credentials`, {
        headers: { Authorization: `Basic ${auth}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!tokenRes.ok) throw new Error(`Daraja auth failed (${tokenRes.status})`);
      const { access_token } = await tokenRes.json();

      const timestamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
      const password = Buffer.from(`${darajaConfig.shortCodeOrTill}${darajaConfig.passkey}${timestamp}`).toString('base64');
      const stkRes = await fetch(`${base}/mpesa/stkpush/v1/processrequest`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          BusinessShortCode: darajaConfig.shortCodeOrTill,
          Password: password,
          Timestamp: timestamp,
          TransactionType: 'CustomerBuyGoodsOnline',
          Amount: kesAmount,
          PartyA: formattedPhone,
          PartyB: darajaConfig.partyB,
          PhoneNumber: formattedPhone,
          CallBackURL: darajaConfig.callbackUrl,
          AccountReference: `AFP-${tier.toUpperCase()}`,
          TransactionDesc: `Subscription for ${tier} ${billingPeriod}`,
        }),
      });
      const stk = await stkRes.json().catch(() => ({}));
      if (!stkRes.ok || String(stk.ResponseCode) !== '0' || !stk.CheckoutRequestID) {
        throw new Error(stk.errorMessage || stk.ResponseDescription || 'Safaricom rejected the request');
      }
      paymentAttempt.providerReference = stk.CheckoutRequestID;
      paymentAttempt.status = 'pending';
      customerMessage = stk.CustomerMessage || customerMessage;
    } catch (err: any) {
      paymentAttempt.status = 'failed';
      paymentAttempt.statusReason = err.message;
      await savePayment(paymentAttempt).catch(() => {});
      console.error('Daraja STK push error:', err);
      throw new Error(`Could not start the M-Pesa prompt: ${err.message}`);
    }
  } else if (isProduction()) {
    // Never tell a customer to expect a prompt that will not arrive.
    paymentAttempt.status = 'failed';
    paymentAttempt.statusReason = 'M-Pesa is not configured';
    await savePayment(paymentAttempt).catch(() => {});
    throw new Error('M-Pesa payments are temporarily unavailable. Please use Wise or try again later.');
  } else {
    // Local development: no Daraja credentials, payment can only be completed through the sandbox simulator.
    simulated = true;
    paymentAttempt.status = 'pending';
    customerMessage = `[Sandbox] No Daraja credentials configured, so no real prompt was sent. Use the simulator below to complete KSh ${kesAmount.toLocaleString()}.`;
  }

  await savePayment(paymentAttempt); // now also stored under the real CheckoutRequestID

  return {
    paymentAttempt,
    simulated,
    stkResponse: {
      CheckoutRequestID: paymentAttempt.providerReference || '',
      ResponseDescription: 'Success. Request accepted for processing',
      CustomerMessage: customerMessage,
    },
  };
}

/**
 * Processes incoming Safaricom Daraja callback payload.
 * Strictly verifies ResultCode and activates subscription only on confirmed 0.
 */
export async function handleDarajaCallback(payload: any): Promise<{
  success: boolean;
  status: PaymentStatus;
  message: string;
}> {
  const stkCallback = payload?.Body?.stkCallback;
  if (!stkCallback) {
    return { success: false, status: 'failed', message: 'Malformed Safaricom callback payload' };
  }

  const { MerchantRequestID, CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = stkCallback;

  // Find corresponding payment attempt
  const attempt = (await findPayment(CheckoutRequestID, { fresh: true })) || (await findPayment(MerchantRequestID, { fresh: true }));
  if (!attempt) {
    return { success: false, status: 'failed', message: `Unknown payment reference ${CheckoutRequestID}` };
  }

  // Idempotency check: if already confirmed, do not activate again
  if (attempt.status === 'confirmed') {
    return { success: true, status: 'confirmed', message: 'Payment already processed and activated' };
  }

  // ResultCode 0 = Success
  if (ResultCode === 0) {
    let mpesaReceiptNumber: string | undefined;
    let paidAmount: number | undefined;

    if (CallbackMetadata?.Item && Array.isArray(CallbackMetadata.Item)) {
      for (const item of CallbackMetadata.Item) {
        if (item.Name === 'MpesaReceiptNumber') mpesaReceiptNumber = String(item.Value);
        if (item.Name === 'Amount') paidAmount = Number(item.Value);
      }
    }

    // Money may have moved, so anything we cannot fully verify goes to manual review instead of being dropped or auto-activated.
    const problem =
      !mpesaReceiptNumber ? 'Callback had no M-Pesa receipt number'
      : (await receiptAlreadyUsed(mpesaReceiptNumber)) ? `Receipt ${mpesaReceiptNumber} was already applied`
      : paidAmount === undefined || !Number.isFinite(paidAmount) ? 'Callback had no paid amount'
      : paidAmount < attempt.chargedAmount ? `Paid KSh ${paidAmount} is less than the required KSh ${attempt.chargedAmount}`
      : null;

    if (problem) {
      attempt.status = 'under_review';
      attempt.statusReason = problem;
      console.warn(`M-Pesa payment ${attempt.id} held for review: ${problem}`);
      await savePayment(attempt);
      return { success: false, status: 'under_review', message: problem };
    }

    // Activate first, then record the confirmation. If we crash in between, Safaricom's retry
    // re-activates the same plan (idempotent) instead of leaving a paid customer on the free tier.
    await activateSubscription(attempt.userId, { tier: attempt.tier, billingPeriod: attempt.billingPeriod, paymentId: attempt.id });

    attempt.status = 'confirmed';
    attempt.confirmedAt = new Date().toISOString();
    attempt.providerReceiptNumber = mpesaReceiptNumber;
    attempt.statusReason = ResultDesc || 'Payment confirmed by Safaricom';
    try {
      await savePayment(attempt);
    } catch (err) {
      // The database's unique index on the receipt caught a duplicate that raced past the check above.
      if (err instanceof DbConflictError) {
        attempt.status = 'under_review';
        attempt.statusReason = `Receipt ${mpesaReceiptNumber} was already applied`;
        attempt.providerReceiptNumber = undefined;
        await savePayment(attempt);
        return { success: false, status: 'under_review', message: attempt.statusReason };
      }
      throw err;
    }
    usedReceipts.add(mpesaReceiptNumber!);

    return {
      success: true,
      status: 'confirmed',
      message: `M-Pesa payment confirmed (Receipt: ${attempt.providerReceiptNumber}). ${attempt.tier.toUpperCase()} subscription activated.`,
    };
  } else {
    // User cancelled (1032) or insufficient funds (1) or timeout (2001)
    attempt.status = ResultCode === 1032 ? 'cancelled' : 'failed';
    attempt.statusReason = ResultDesc || 'Transaction failed or rejected by customer';
    await savePayment(attempt);
    return {
      success: false,
      status: attempt.status,
      message: attempt.statusReason || 'Transaction failed or rejected by customer',
    };
  }
}

/**
 * Simulates Safaricom customer PIN entry callback for testing in development/staging environments.
 * Strictly checks that the transaction exists in paymentAttemptsStore.
 */
export async function simulateMpesaPinAuthorization(checkoutRequestId: string, approve: boolean = true, userId?: string) {
  if (!isPaymentSimulationAllowed()) throw new Error('Payment simulation is disabled');
  if (isMpesaLive() && isProduction()) throw new Error('Payment simulation is disabled');
  const attempt = await findPayment(checkoutRequestId, { fresh: true });
  if (!attempt || (userId && attempt.userId !== userId)) throw new Error('Transaction not found');

  if (approve) {
    const fakeReceipt = `QGH${Math.floor(1000000 + Math.random() * 9000000)}B`;
    return handleDarajaCallback({
      Body: {
        stkCallback: {
          MerchantRequestID: attempt.merchantTransactionId,
          CheckoutRequestID: checkoutRequestId,
          ResultCode: 0,
          ResultDesc: 'The service request is processed successfully.',
          CallbackMetadata: {
            Item: [
              { Name: 'Amount', Value: attempt.chargedAmount },
              { Name: 'MpesaReceiptNumber', Value: fakeReceipt },
              { Name: 'TransactionDate', Value: Date.now() },
              { Name: 'PhoneNumber', Value: attempt.phoneNumber },
            ],
          },
        },
      },
    });
  } else {
    return handleDarajaCallback({
      Body: {
        stkCallback: {
          MerchantRequestID: attempt.merchantTransactionId,
          CheckoutRequestID: checkoutRequestId,
          ResultCode: 1032,
          ResultDesc: 'Request cancelled by user',
        },
      },
    });
  }
}
