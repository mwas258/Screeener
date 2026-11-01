/**
 * Crypto payments via NOWPayments hosted invoices (https://nowpayments.io).
 *
 * Flow: we create an invoice for the authoritative USD price -> the customer pays on NOWPayments' page in the coin they
 * choose (USDT, BTC, ETH, ...) -> NOWPayments calls our IPN webhook -> we verify the HMAC-SHA512 signature, check the
 * order id and amount, and only then activate the plan. We never see or hold the customer's keys, and the money lands in
 * the merchant's own NOWPayments wallet. Nothing is activated from the browser.
 *
 * Needs (set in Vercel): NOWPAYMENTS_API_KEY, NOWPAYMENTS_IPN_SECRET. Optional: PUBLIC_BASE_URL, NOWPAYMENTS_API_BASE.
 */
import crypto from 'crypto';
import { SubscriptionTier, BillingPeriod, PaymentAttempt } from '../../../../packages/shared/src/types.js';
import { getAuthoritativePlanPrice } from '../../../../packages/shared/src/pricing.js';
import { activateSubscription } from './auth-service.js';
import { savePayment, findPayment } from './mpesa-service.js';

export const cryptoConfig = {
  get apiKey() { return process.env.NOWPAYMENTS_API_KEY || ''; },
  get ipnSecret() { return process.env.NOWPAYMENTS_IPN_SECRET || ''; },
  get apiBase() { return process.env.NOWPAYMENTS_API_BASE || 'https://api.nowpayments.io/v1'; },
  get isConfigured() { return Boolean(process.env.NOWPAYMENTS_API_KEY && process.env.NOWPAYMENTS_IPN_SECRET); },
};

/** Recursively sort object keys: NOWPayments signs the JSON with keys in alphabetical order. */
function sortKeys(value: any): any {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    return Object.keys(value).sort().reduce((acc: any, k) => { acc[k] = sortKeys(value[k]); return acc; }, {});
  }
  return value;
}

export function verifyIpnSignature(body: unknown, signature: string | undefined): boolean {
  const secret = cryptoConfig.ipnSecret;
  if (!secret || !signature || !body || typeof body !== 'object') return false; // never accept unsigned callbacks
  const expected = crypto.createHmac('sha512', secret).update(JSON.stringify(sortKeys(body))).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(signature).toLowerCase(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function initiateCryptoPayment(params: {
  userId: string;
  tier: SubscriptionTier;
  billingPeriod: BillingPeriod;
  baseUrl: string;
}) {
  if (!cryptoConfig.isConfigured) throw new Error('Crypto payments are not set up yet. Please use M-Pesa or Wise.');
  const { userId, tier, billingPeriod, baseUrl } = params;
  const plan = getAuthoritativePlanPrice(tier, billingPeriod);
  const orderId = `AFP-CRYPTO-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const res = await fetch(`${cryptoConfig.apiBase}/invoice`, {
    method: 'POST',
    headers: { 'x-api-key': cryptoConfig.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      price_amount: plan.priceUsd,
      price_currency: 'usd',
      order_id: orderId,
      order_description: `Arbitrage Finder Pro ${tier} (${billingPeriod})`,
      ipn_callback_url: `${baseUrl}/api/payments/crypto/webhook`,
      success_url: baseUrl,
      cancel_url: baseUrl,
    }),
    signal: AbortSignal.timeout(10000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.invoice_url) {
    console.error('[crypto-pay] invoice failed', res.status, data?.message || data?.code || '');
    throw new Error('Could not create the crypto payment. Please try again or use another method.');
  }

  const attempt: PaymentAttempt = {
    id: `pay_crypto_${Date.now()}`,
    userId,
    planId: plan.planId,
    tier,
    billingPeriod,
    amountUsd: plan.priceUsd,
    currency: 'USD',
    chargedAmount: plan.priceUsd,
    paymentMethod: 'crypto',
    merchantTransactionId: orderId,
    providerReference: String(data.id ?? orderId),
    status: 'pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  };
  await savePayment(attempt);
  return { paymentAttempt: attempt, invoiceUrl: String(data.invoice_url) };
}

export async function handleCryptoIpn(body: any): Promise<{ success: boolean; message: string }> {
  const orderId = typeof body?.order_id === 'string' ? body.order_id : '';
  if (!orderId) return { success: false, message: 'Missing order id' };
  const attempt = await findPayment(orderId, { fresh: true });
  if (!attempt || attempt.paymentMethod !== 'crypto') return { success: false, message: 'Unknown order' };
  if (attempt.status === 'confirmed') return { success: true, message: 'Already processed' };

  const status = String(body.payment_status || '');
  if (status === 'finished') {
    const paidUsd = Number(body.price_amount);
    if (String(body.price_currency).toLowerCase() !== 'usd' || !(paidUsd >= attempt.chargedAmount - 0.005)) {
      attempt.status = 'under_review';
      attempt.statusReason = `Amount mismatch: expected ${attempt.chargedAmount} USD, callback said ${body.price_amount} ${body.price_currency}`;
      await savePayment(attempt);
      return { success: false, message: attempt.statusReason };
    }
    // Activate first, then record the confirmation (a retried callback repairs a half-finished run).
    await activateSubscription(attempt.userId, { tier: attempt.tier, billingPeriod: attempt.billingPeriod, paymentId: attempt.id });
    attempt.status = 'confirmed';
    attempt.confirmedAt = new Date().toISOString();
    attempt.providerReceiptNumber = body.payment_id != null ? `crypto-${body.payment_id}` : undefined;
    attempt.statusReason = `Paid in ${String(body.pay_currency || 'crypto').toUpperCase()}`;
    await savePayment(attempt);
    return { success: true, message: `Activated ${attempt.tier}` };
  }
  if (status === 'partially_paid') {
    attempt.status = 'under_review';
    attempt.statusReason = 'Partial payment received. Contact support with your order reference; do not pay again.';
    await savePayment(attempt);
    return { success: true, message: 'Partial payment recorded' };
  }
  if (status === 'failed' || status === 'expired' || status === 'refunded') {
    attempt.status = status === 'expired' ? 'expired' : 'failed';
    attempt.statusReason = `Crypto payment ${status}`;
    await savePayment(attempt);
  }
  return { success: true, message: `Acknowledged ${status}` };
}
