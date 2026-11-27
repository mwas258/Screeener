import React, { useState, useEffect, useRef } from 'react';
import {
  X as CloseIcon,
  Smartphone as PhoneIcon,
  Globe as GlobeIcon,
  CheckCircle2,
  AlertTriangle,
  Sparkles as SparklesIcon,
  ArrowRight as ArrowIcon,
  Clock as ClockIcon,
  Loader2 as SpinnerIcon,
  Copy,
  Check,
  Crown,
} from 'lucide-react';
import { BillingPeriod, PaymentAttempt } from '../types';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  token?: string;
  onSuccess: () => void;
}

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  onClose,
  token,
  onSuccess,
}) => {
  const [selectedTier] = useState<'pro'>('pro'); // Free and Pro only; Normal is no longer sold
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>('yearly');
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'wise' | 'crypto'>('mpesa');
  const [cryptoConfigured, setCryptoConfigured] = useState(false);
  const [cryptoUrl, setCryptoUrl] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('0712345678');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // M-Pesa STK State
  const [activePaymentAttempt, setActivePaymentAttempt] = useState<PaymentAttempt | null>(null);
  const [stkMessage, setStkMessage] = useState<string | null>(null);
  const [simulatingPin, setSimulatingPin] = useState(false);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Live payment tracking
  const [simulationAvailable, setSimulationAvailable] = useState(false);
  const [till, setTill] = useState('');
  const [isSimulated, setIsSimulated] = useState(false);
  const [wiseInstructions, setWiseInstructions] = useState<{ recipientName: string; iban: string } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const finishedRef = useRef(false);

  const authHeaders = (): Record<string, string> => ({
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });

  const resetPayment = () => {
    finishedRef.current = false;
    setActivePaymentAttempt(null);
    setStkMessage(null);
    setIsSimulated(false);
    setWiseInstructions(null);
    setCryptoUrl(null);
    setSecondsLeft(null);
    setLastChecked(null);
  };

  const finishConfirmed = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setError(null);
    setPaymentConfirmed(true);
    setTimeout(() => {
      onSuccess();
      onClose();
    }, 2200);
  };

  // Is the sandbox simulator available on this server? (Never in production.)
  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/payments/config')
      .then(r => (r.ok ? r.json() : null))
      .then(cfg => {
        setSimulationAvailable(Boolean(cfg?.simulationAvailable));
        setTill(cfg?.till || '');
        setCryptoConfigured(Boolean(cfg?.cryptoConfigured));
      })
      .catch(() => setSimulationAvailable(false));
  }, [isOpen]);

  // Poll the server for the payment outcome while a payment is pending
  useEffect(() => {
    if (!isOpen || !activePaymentAttempt || paymentConfirmed) return;
    const ref = activePaymentAttempt.merchantTransactionId;
    let stopped = false;

    const check = async () => {
      try {
        const res = await fetch(`/api/payments/${encodeURIComponent(ref)}/status`, { headers: authHeaders() });
        if (stopped || !res.ok) return;
        const { payment } = await res.json();
        setLastChecked(Date.now());
        if (payment.status === 'confirmed') {
          finishConfirmed();
        } else if (payment.status === 'under_review') {
          setError(`We received your payment but it needs a manual check (${payment.statusReason || 'amount or receipt mismatch'}). Keep reference ${ref} and contact support; do not pay again.`);
          resetPayment();
        } else if (['failed', 'cancelled', 'expired'].includes(payment.status)) {
          setError(
            payment.status === 'expired'
              ? 'The payment window expired before we received confirmation. If money left your account, contact support with reference ' + ref + '.'
              : payment.statusReason || `Payment ${payment.status}. You have not been charged.`
          );
          resetPayment();
        }
      } catch {
        /* transient network error: try again on the next tick */
      }
    };

    const id = setInterval(check, 3000);
    const first = setTimeout(check, 1200);
    return () => {
      stopped = true;
      clearInterval(id);
      clearTimeout(first);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activePaymentAttempt, paymentConfirmed, token]);

  // Countdown until the payment window closes
  useEffect(() => {
    if (!activePaymentAttempt?.expiresAt) return setSecondsLeft(null);
    const end = new Date(activePaymentAttempt.expiresAt).getTime();
    const tick = () => setSecondsLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activePaymentAttempt]);

  if (!isOpen) return null;

  // Authoritative prices
  const plans = {
    pro: {
      weekly: { usd: 9, kes: 1170 },
      monthly: { usd: 35, kes: 4550 },
      yearly: { usd: 378, originalUsd: 420, discountUsd: 42, kes: 49140 },
    },
  };

  const currentPlan = plans[selectedTier][billingPeriod];

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleInitiate = async () => {
    setIsLoading(true);
    setError(null);
    setStkMessage(null);

    try {
      if (paymentMethod === 'mpesa') {
        const res = await fetch('/api/payments/mpesa/initiate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify({
            tier: selectedTier,
            billingPeriod,
            phoneNumber,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to initiate M-Pesa payment');

        finishedRef.current = false;
        setActivePaymentAttempt(data.paymentAttempt);
        setIsSimulated(Boolean(data.simulated));
        setStkMessage(data.stkResponse.CustomerMessage);
      } else if (paymentMethod === 'crypto') {
        const res = await fetch('/api/payments/crypto/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({ tier: selectedTier, billingPeriod }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to start crypto payment');
        finishedRef.current = false;
        setActivePaymentAttempt(data.paymentAttempt);
        setCryptoUrl(data.invoiceUrl);
        window.open(data.invoiceUrl, '_blank', 'noopener,noreferrer'); // if the browser blocks it, the button below does the same
      } else {
        const res = await fetch('/api/payments/wise/initiate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify({
            tier: selectedTier,
            billingPeriod,
            currency: 'USD',
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to initiate Wise payment');
        finishedRef.current = false;
        setActivePaymentAttempt(data.paymentAttempt);
        setWiseInstructions(data.instructions ? { recipientName: data.instructions.recipientName, iban: data.instructions.iban } : null);
      }
    } catch (err: any) {
      setError(err.message || 'Payment initiation failed');
    } finally {
      setIsLoading(false);
    }
  };

  // Development / sandbox pin simulation callback
  const handleSimulatePinApproval = async (approve: boolean) => {
    if (!activePaymentAttempt?.providerReference) return;
    setSimulatingPin(true);

    try {
      const res = await fetch('/api/payments/mpesa/simulate-pin', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          checkoutRequestId: activePaymentAttempt.providerReference,
          approve,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'PIN processing failed');

      if (data.status === 'confirmed') {
        finishConfirmed();
      } else {
        setError(data.message || 'Transaction was rejected or cancelled.');
        resetPayment();
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSimulatingPin(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[color:var(--color-main-bg)]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl max-w-lg w-full max-h-[92dvh] overflow-y-auto shadow-2xl shadow-[color:var(--color-shadow-strong)] flex flex-col text-[color:var(--color-primary-text)]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[color:var(--color-border)] sticky top-0 bg-[color:var(--color-card-surface)]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/20 flex items-center justify-center text-[color:var(--color-gold-text)]">
              <SparklesIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[color:var(--color-primary-text)]">Upgrade Membership</h2>
              <p className="text-xs text-[color:var(--color-secondary-text)]">Unlock real-time arbitrage scanner & instant alerts</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] flex items-center justify-center text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] transition-colors"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {paymentConfirmed ? (
            <div className="text-center py-8 space-y-3">
              <div className="w-16 h-16 rounded-full bg-[color:var(--color-positive)]/15 border border-[color:var(--color-positive)]/30 text-[color:var(--color-positive-text)] mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-[color:var(--color-primary-text)]">Payment Confirmed!</h3>
              <p className="text-xs text-[color:var(--color-secondary-text)] max-w-sm mx-auto">
                Your <span className="text-[color:var(--color-gold-text)] font-bold uppercase">{selectedTier}</span> membership has been verified on the server and activated.
              </p>
            </div>
          ) : (
            <>
              {/* What each plan includes */}
              <div className="rounded-2xl border border-[color:var(--color-border)] overflow-hidden text-[11px]">
                <div className="grid grid-cols-[1.5fr_1fr_1fr] bg-[color:var(--color-secondary-bg)] text-[10px] font-bold uppercase tracking-wider">
                  <div className="p-2.5 text-[color:var(--color-disabled-text)]">What you get</div>
                  <div className="p-2.5 text-center text-[color:var(--color-secondary-text)]">Free</div>
                  <div className="p-2.5 text-center text-[color:var(--color-gold-text)]">Pro</div>
                </div>
                {[
                  ['Live spreads, all exchanges', '1 (trial: 10/day)', 'Every spread'],
                  ['Triangular loops', '1', 'All'],
                  ['DEX gaps', '1', 'All'],
                  ['Saved pairs', '2', '100'],
                  ['Alert rules', '3', '50'],
                  ['Markets, calculator, chat', '✓', '✓'],
                  ['Ads', 'Many', 'Few (weekly) · None (monthly, yearly)'],
                ].map(row => (
                  <div key={row[0]} className="grid grid-cols-[1.5fr_1fr_1fr] border-t border-[color:var(--color-border)] bg-[color:var(--color-card-surface)]">
                    <div className="p-2.5 text-[color:var(--color-primary-text)] font-medium">{row[0]}</div>
                    <div className="p-2.5 text-center text-[color:var(--color-secondary-text)]">{row[1]}</div>
                    <div className="p-2.5 text-center text-[color:var(--color-gold-text)] font-bold">{row[2]}</div>
                  </div>
                ))}
              </div>

              {/* Pro plan length */}
              <div className="grid grid-cols-3 gap-2">
                {(['weekly', 'monthly', 'yearly'] as const).map(period => {
                  const price = plans.pro[period];
                  const active = billingPeriod === period;
                  const perWeek = period === 'weekly' ? null : period === 'monthly' ? price.usd / 4.33 : price.usd / 52;
                  return (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setBillingPeriod(period)}
                      className={`relative rounded-2xl p-3 pt-4 text-center border transition-all ${
                        active ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] border-[color:var(--color-gold)] shadow-lg' : 'bg-[color:var(--color-secondary-bg)] text-[color:var(--color-primary-text)] border-[color:var(--color-border)]'
                      }`}
                    >
                      {period === 'yearly' && (
                        <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[9px] font-extrabold bg-[color:var(--color-main-bg)] text-[color:var(--color-gold-text)] border border-[color:var(--color-gold)] px-2 py-0.5 rounded-full whitespace-nowrap">
                          BEST VALUE
                        </span>
                      )}
                      <div className="text-[11px] font-semibold opacity-80">{period === 'weekly' ? '1 Week' : period === 'monthly' ? '1 Month' : '1 Year'}</div>
                      <div className="text-lg font-extrabold font-mono tabular-nums mt-0.5">${price.usd}</div>
                      <div className="text-[10px] opacity-70 min-h-[14px]">{perWeek ? `≈ $${perWeek.toFixed(2)} / week` : ' '}</div>
                    </button>
                  );
                })}
              </div>
              {billingPeriod === 'yearly' && <div className="text-[11px] text-center text-[color:var(--color-positive-text)]">You save $42 compared with paying monthly.</div>}

              {/* Payment Method Selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[color:var(--color-secondary-text)] uppercase tracking-wider">
                  Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('mpesa')}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-all ${
                      paymentMethod === 'mpesa'
                        ? 'bg-[color:var(--color-gold)]/10 border-[color:var(--color-gold)] text-[color:var(--color-primary-text)]'
                        : 'bg-[color:var(--color-secondary-bg)] border-[color:var(--color-border)] text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
                    }`}
                  >
                    <PhoneIcon className="w-4 h-4 text-[color:var(--color-gold-text)] shrink-0" />
                    <div>
                      <div className="text-xs font-bold">M-Pesa Kenya</div>
                      <div className="text-[10px] text-[color:var(--color-secondary-text)]">Till {till || "…"} (STK)</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('wise')}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-all ${
                      paymentMethod === 'wise'
                        ? 'bg-[color:var(--color-info)]/10 border-[color:var(--color-info)] text-[color:var(--color-primary-text)]'
                        : 'bg-[color:var(--color-secondary-bg)] border-[color:var(--color-border)] text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
                    }`}
                  >
                    <GlobeIcon className="w-4 h-4 text-[color:var(--color-info-text)] shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Wise Transfer</div>
                      <div className="text-[10px] text-[color:var(--color-secondary-text)]">Bank / Card (USD)</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('crypto')}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-all ${
                      paymentMethod === 'crypto'
                        ? 'bg-[color:var(--color-gold)]/10 border-[color:var(--color-gold)] text-[color:var(--color-primary-text)]'
                        : 'bg-[color:var(--color-secondary-bg)] border-[color:var(--color-border)] text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
                    }`}
                  >
                    <span className="text-base font-bold text-[color:var(--color-gold-text)] shrink-0">₿</span>
                    <div>
                      <div className="text-xs font-bold">Crypto</div>
                      <div className="text-[10px] text-[color:var(--color-secondary-text)]">USDT, BTC, ETH…</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* M-Pesa Details */}
              {paymentMethod === 'mpesa' && !activePaymentAttempt && (
                <div className="bg-[color:var(--color-secondary-bg)] p-3.5 rounded-2xl border border-[color:var(--color-border)] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[color:var(--color-secondary-text)]">Safaricom Phone Number:</span>
                    <span className="text-[color:var(--color-positive-text)] font-mono text-[11px]">Authorized Buy Goods Till</span>
                  </div>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={e => setPhoneNumber(e.target.value)}
                    placeholder="e.g. 0712345678 or 254712345678"
                    className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-3 py-2 text-sm text-[color:var(--color-primary-text)] font-mono focus:outline-none focus:border-[color:var(--color-gold)]"
                  />
                  <div className="flex items-center justify-between text-xs text-[color:var(--color-secondary-text)] pt-1">
                    <span>Charge in KSh (@ 130 KES/USD):</span>
                    <span className="text-[color:var(--color-primary-text)] font-mono font-bold tabular-nums">
                      KSh {(currentPlan as any).kes.toLocaleString()}
                    </span>
                  </div>
                </div>
              )}

              {/* Active STK Push Prompt for M-Pesa */}
              {activePaymentAttempt && paymentMethod === 'mpesa' && (
                <div className="bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-gold)]/40 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-2 text-[color:var(--color-gold-text)]">
                    <ClockIcon className="w-4 h-4 animate-spin" />
                    <span className="text-xs font-bold uppercase tracking-wider">
                      {isSimulated ? 'Sandbox payment' : 'Check your phone'}
                    </span>
                    {secondsLeft !== null && (
                      <span className="ml-auto font-mono text-xs text-[color:var(--color-secondary-text)]" aria-label="Time left to pay">
                        {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')} left
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[color:var(--color-secondary-text)]">
                    {stkMessage || `An STK push was sent to ${phoneNumber}. Enter your M-Pesa PIN on your phone.`}
                  </p>
                  <div className="text-[11px] font-mono text-[color:var(--color-secondary-text)] bg-[color:var(--color-main-bg)] p-2 rounded-xl border border-[color:var(--color-border)]">
                    <div>Reference: {activePaymentAttempt.providerReference}</div>
                    <div>Buy Goods Till: {till}</div>
                    <div>Amount: KSh {activePaymentAttempt.chargedAmount.toLocaleString()}</div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[color:var(--color-disabled-text)]" aria-live="polite">
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--color-positive)] animate-pulse" />
                      {lastChecked ? `Confirming automatically · checked ${Math.max(0, Math.round((Date.now() - lastChecked) / 1000))}s ago` : 'Confirming automatically…'}
                    </span>
                    <button type="button" onClick={resetPayment} className="text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] underline underline-offset-2">
                      Cancel
                    </button>
                  </div>

                  {/* Sandbox-only: fake PIN entry. Hidden whenever the server has the simulator disabled. */}
                  {simulationAvailable && isSimulated && (
                  <div className="pt-2 border-t border-[color:var(--color-border)]">
                    <div className="text-[10px] text-[color:var(--color-disabled-text)] mb-2">
                      Developer verification simulation (triggers Daraja Callback with ResultCode 0):
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSimulatePinApproval(true)}
                        disabled={simulatingPin}
                        className="flex-1 py-1.5 bg-[color:var(--color-positive)] hover:bg-[color:var(--color-positive)]/90 text-[color:var(--color-on-gold)] font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5"
                      >
                        {simulatingPin ? <SpinnerIcon className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        Simulate PIN Entry (Approve)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSimulatePinApproval(false)}
                        disabled={simulatingPin}
                        className="py-1.5 px-3 bg-[color:var(--color-secondary-bg)] hover:bg-[color:var(--color-border)] text-[color:var(--color-secondary-text)] font-semibold text-xs rounded-xl transition-colors"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                  )}
                </div>
              )}

              {/* Crypto details */}
              {paymentMethod === 'crypto' && !activePaymentAttempt && (
                <div className="bg-[color:var(--color-secondary-bg)] p-3.5 rounded-2xl border border-[color:var(--color-border)] text-xs text-[color:var(--color-secondary-text)] space-y-1.5">
                  {cryptoConfigured ? (
                    <>
                      <p>You will pick your coin (USDT, USDC, BTC, ETH and more) on a secure payment page. Your plan activates automatically as soon as the network confirms the payment, usually within minutes.</p>
                      <p>Send the exact amount shown, on the network shown. We never ask for your wallet keys.</p>
                    </>
                  ) : (
                    <p className="text-[color:var(--color-warning-text)]">Crypto payments are not switched on yet. Please use M-Pesa or Wise for now.</p>
                  )}
                </div>
              )}

              {activePaymentAttempt && paymentMethod === 'crypto' && (
                <div className="bg-[color:var(--color-secondary-bg)] p-4 rounded-2xl border border-[color:var(--color-gold)]/40 space-y-3 text-xs">
                  <div className="font-bold text-[color:var(--color-gold-text)] uppercase">Waiting for your crypto payment</div>
                  <p className="text-[color:var(--color-secondary-text)]">Finish the payment on the page that opened. This screen updates by itself once it is confirmed. Reference: <span className="font-mono text-[color:var(--color-primary-text)]">{activePaymentAttempt.merchantTransactionId}</span></p>
                  {cryptoUrl && (
                    <a href={cryptoUrl} target="_blank" rel="noopener noreferrer" className="block w-full text-center py-2.5 bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold rounded-xl">
                      Open payment page
                    </a>
                  )}
                  {secondsLeft !== null && <div className="text-[color:var(--color-disabled-text)]">Window closes in {Math.floor(secondsLeft / 60)}m {secondsLeft % 60}s</div>}
                  <button type="button" onClick={resetPayment} className="text-[color:var(--color-secondary-text)] underline">Start over</button>
                </div>
              )}

              {/* Active Wise Instructions */}
              {activePaymentAttempt && paymentMethod === 'wise' && (
                <div className="bg-[color:var(--color-secondary-bg)] p-4 rounded-2xl border border-[color:var(--color-border)] space-y-3">
                  <div className="flex items-center gap-2 text-[color:var(--color-info-text)]">
                    <GlobeIcon className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase">Wise Bank Transfer Instructions</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center p-2.5 bg-[color:var(--color-elevated-surface)] rounded-xl border border-[color:var(--color-border)]">
                      <span className="text-[color:var(--color-secondary-text)]">Payment Reference:</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[color:var(--color-primary-text)] font-bold">{activePaymentAttempt.providerReference}</span>
                        <button
                          onClick={() => handleCopy(activePaymentAttempt.providerReference || '', 'ref')}
                          className="text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]"
                        >
                          {copiedField === 'ref' ? <Check className="w-3.5 h-3.5 text-[color:var(--color-positive-text)]" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-between items-center p-2.5 bg-[color:var(--color-elevated-surface)] rounded-xl border border-[color:var(--color-border)]">
                      <span className="text-[color:var(--color-secondary-text)]">Recipient:</span>
                      <span className="text-[color:var(--color-primary-text)] font-medium">{wiseInstructions?.recipientName || 'Arbitrage Finder Pro Ltd'}</span>
                    </div>
                    <div className="flex justify-between items-center p-2.5 bg-[color:var(--color-elevated-surface)] rounded-xl border border-[color:var(--color-border)]">
                      <span className="text-[color:var(--color-secondary-text)]">IBAN:</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[color:var(--color-primary-text)] text-[11px]">{wiseInstructions?.iban || '—'}</span>
                        <button
                          type="button"
                          aria-label="Copy IBAN"
                          onClick={() => handleCopy(wiseInstructions?.iban || '', 'iban')}
                          className="text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]"
                        >
                          {copiedField === 'iban' ? <Check className="w-3.5 h-3.5 text-[color:var(--color-positive-text)]" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-[color:var(--color-secondary-text)]">
                    Include the reference exactly. This page updates by itself when the transfer settles, so you can keep it open or come back later.
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-[color:var(--color-disabled-text)]" aria-live="polite">
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--color-info)] animate-pulse" />
                      Waiting for your transfer{secondsLeft !== null ? ` · ${Math.floor(secondsLeft / 3600)}h ${Math.floor((secondsLeft % 3600) / 60)}m left` : ''}
                    </span>
                    <button type="button" onClick={resetPayment} className="text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] underline underline-offset-2">
                      Start over
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3 bg-[color:var(--color-negative)]/10 border border-[color:var(--color-negative)]/30 rounded-2xl text-[color:var(--color-negative-text)] text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[color:var(--color-negative-text)]" />
                  <span>{error}</span>
                </div>
              )}

              {!activePaymentAttempt && (
                <button
                  type="button"
                  onClick={handleInitiate}
                  disabled={isLoading || (paymentMethod === 'crypto' && !cryptoConfigured)}
                  className="w-full py-3 bg-[color:var(--color-gold)] disabled:opacity-50 hover:bg-[color:var(--color-pressed-gold)] active:scale-[0.99] transition-all text-[color:var(--color-on-gold)] font-bold text-sm rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-[color:var(--color-gold)]/20"
                >
                  {isLoading ? (
                    <SpinnerIcon className="w-4 h-4 animate-spin text-[color:var(--color-on-gold)]" />
                  ) : (
                    <>
                      <span>
                        Confirm & Pay {paymentMethod === 'mpesa' ? `KSh ${(currentPlan as any).kes.toLocaleString()}` : `$${currentPlan.usd}`}
                      </span>
                      <ArrowIcon className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
