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
  const [selectedTier, setSelectedTier] = useState<'normal' | 'pro'>('pro');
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
    normal: {
      monthly: { usd: 15, kes: 1950 },
      yearly: { usd: 162, originalUsd: 180, discountUsd: 18, kes: 21060 },
    },
    pro: {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1A1A]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl shadow-black/80 flex flex-col text-[#F5F7FA]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#3F3F42] sticky top-0 bg-[#2C2C2E]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FFC107]/10 border border-[#FFC107]/20 flex items-center justify-center text-[#FFC107]">
              <SparklesIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F5F7FA]">Upgrade Membership</h2>
              <p className="text-xs text-[#A4ADBC]">Unlock real-time arbitrage scanner & instant alerts</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#363639] hover:bg-[#3F3F42] flex items-center justify-center text-[#A4ADBC] hover:text-[#F5F7FA] transition-colors"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {paymentConfirmed ? (
            <div className="text-center py-8 space-y-3">
              <div className="w-16 h-16 rounded-full bg-[#31C48D]/15 border border-[#31C48D]/30 text-[#31C48D] mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-[#F5F7FA]">Payment Confirmed!</h3>
              <p className="text-xs text-[#A4ADBC] max-w-sm mx-auto">
                Your <span className="text-[#FFC107] font-bold uppercase">{selectedTier}</span> membership has been verified on the server and activated.
              </p>
            </div>
          ) : (
            <>
              {/* Billing Period Switch */}
              <div className="flex items-center bg-[#1A1A1A] p-1 rounded-2xl border border-[#3F3F42]">
                <button
                  type="button"
                  onClick={() => setBillingPeriod('monthly')}
                  className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all ${
                    billingPeriod === 'monthly'
                      ? 'bg-[#363639] text-[#F5F7FA] shadow'
                      : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
                  }`}
                >
                  Monthly Billing
                </button>
                <button
                  type="button"
                  onClick={() => setBillingPeriod('yearly')}
                  className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                    billingPeriod === 'yearly'
                      ? 'bg-[#FFC107]/15 text-[#FFC107] border border-[#FFC107]/40 shadow'
                      : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
                  }`}
                >
                  <span>Yearly Billing</span>
                  <span className="text-[10px] font-bold bg-[#31C48D] text-[#1A1A1A] px-1.5 py-0.5 rounded-full">
                    SAVE 10%
                  </span>
                </button>
              </div>

              {/* What each plan includes */}
              <div className="rounded-2xl border border-[#3F3F42] overflow-hidden text-[11px]">
                <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr] bg-[#232325] text-[10px] font-bold uppercase tracking-wider">
                  <div className="p-2.5 text-[#707B8D]">Feature</div>
                  <div className="p-2.5 text-center text-[#A4ADBC]">Free</div>
                  <div className="p-2.5 text-center text-[#63A7F5]">Normal</div>
                  <div className="p-2.5 text-center text-[#FFC107]">Pro</div>
                </div>
                {[
                  ['Live spreads', '1 (trial: 10/day)', 'Up to 0.8%', 'All'],
                  ['Triangular & DEX', '1 each', 'All', 'All'],
                  ['Saved pairs', '2', '15', '100'],
                  ['Alert rules', '3', '3', '50'],
                  ['Markets, calculator, chat', '✓', '✓', '✓'],
                ].map(row => (
                  <div key={row[0]} className="grid grid-cols-[1.4fr_1fr_1fr_1fr] border-t border-[#3F3F42] bg-[#2C2C2E]">
                    <div className="p-2.5 text-[#F5F7FA] font-medium">{row[0]}</div>
                    {row.slice(1).map((c, i) => (
                      <div key={i} className={`p-2.5 text-center ${i === 2 ? 'text-[#FFC107] font-bold' : 'text-[#A4ADBC]'}`}>{c}</div>
                    ))}
                  </div>
                ))}
              </div>

              {/* Tier Cards */}
              <div className="grid grid-cols-2 gap-3">
                {/* Normal */}
                <div
                  onClick={() => setSelectedTier('normal')}
                  className={`cursor-pointer rounded-2xl p-4 border transition-all ${
                    selectedTier === 'normal'
                      ? 'bg-[#363639] border-[#FFC107] shadow-md ring-1 ring-[#FFC107]/40'
                      : 'bg-[#232325] border-[#3F3F42] hover:border-[#3F3F42]/80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#F5F7FA]">Normal</span>
                    {selectedTier === 'normal' && <CheckCircle2 className="w-3.5 h-3.5 text-[#FFC107]" />}
                  </div>
                  <div className="mt-2">
                    <span className="text-xl font-bold font-mono text-[#F5F7FA] tabular-nums">
                      ${billingPeriod === 'yearly' ? '162' : '15'}
                    </span>
                    <span className="text-[11px] text-[#A4ADBC] font-normal">
                      /{billingPeriod === 'yearly' ? 'yr' : 'mo'}
                    </span>
                  </div>
                  {billingPeriod === 'yearly' && (
                    <div className="text-[10px] text-[#707B8D] line-through mt-0.5">
                      $180/yr (Save $18)
                    </div>
                  )}
                  <ul className="mt-3 pt-3 border-t border-[#3F3F42] space-y-1 text-[11px] text-[#A4ADBC]">
                    <li>• Spreads up to 0.8%</li>
                    <li>• 15 saved pairs</li>
                    <li>• 3 custom alerts</li>
                  </ul>
                </div>

                {/* Pro */}
                <div
                  onClick={() => setSelectedTier('pro')}
                  className={`cursor-pointer rounded-2xl p-4 border transition-all ${
                    selectedTier === 'pro'
                      ? 'bg-[#363639] border-[#FFC107] shadow-md ring-1 ring-[#FFC107]/40'
                      : 'bg-[#232325] border-[#3F3F42] hover:border-[#3F3F42]/80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#F5F7FA]">Pro VIP</span>
                      <Crown className="w-3.5 h-3.5 text-[#FFC107]" />
                    </div>
                    {selectedTier === 'pro' && <CheckCircle2 className="w-3.5 h-3.5 text-[#FFC107]" />}
                  </div>
                  <div className="mt-2">
                    <span className="text-xl font-bold font-mono text-[#FFC107] tabular-nums">
                      ${billingPeriod === 'yearly' ? '378' : '35'}
                    </span>
                    <span className="text-[11px] text-[#A4ADBC] font-normal">
                      /{billingPeriod === 'yearly' ? 'yr' : 'mo'}
                    </span>
                  </div>
                  {billingPeriod === 'yearly' && (
                    <div className="text-[10px] text-[#707B8D] line-through mt-0.5">
                      $420/yr (Save $42)
                    </div>
                  )}
                  <ul className="mt-3 pt-3 border-t border-[#3F3F42] space-y-1 text-[11px] text-[#A4ADBC]">
                    <li>• Every spread, no cap</li>
                    <li>• 100 saved pairs</li>
                    <li>• 50 alert rules</li>
                    <li>• Triangular & DEX in full</li>
                  </ul>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#A4ADBC] uppercase tracking-wider">
                  Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('mpesa')}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-all ${
                      paymentMethod === 'mpesa'
                        ? 'bg-[#FFC107]/10 border-[#FFC107] text-[#F5F7FA]'
                        : 'bg-[#232325] border-[#3F3F42] text-[#A4ADBC] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <PhoneIcon className="w-4 h-4 text-[#FFC107] shrink-0" />
                    <div>
                      <div className="text-xs font-bold">M-Pesa Kenya</div>
                      <div className="text-[10px] text-[#A4ADBC]">Till {till || "…"} (STK)</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('wise')}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-all ${
                      paymentMethod === 'wise'
                        ? 'bg-[#63A7F5]/10 border-[#63A7F5] text-[#F5F7FA]'
                        : 'bg-[#232325] border-[#3F3F42] text-[#A4ADBC] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <GlobeIcon className="w-4 h-4 text-[#63A7F5] shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Wise Transfer</div>
                      <div className="text-[10px] text-[#A4ADBC]">Bank / Card (USD)</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('crypto')}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-all ${
                      paymentMethod === 'crypto'
                        ? 'bg-[#FFC107]/10 border-[#FFC107] text-[#F5F7FA]'
                        : 'bg-[#232325] border-[#3F3F42] text-[#A4ADBC] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <span className="text-base font-bold text-[#FFC107] shrink-0">₿</span>
                    <div>
                      <div className="text-xs font-bold">Crypto</div>
                      <div className="text-[10px] text-[#A4ADBC]">USDT, BTC, ETH…</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* M-Pesa Details */}
              {paymentMethod === 'mpesa' && !activePaymentAttempt && (
                <div className="bg-[#232325] p-3.5 rounded-2xl border border-[#3F3F42] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#A4ADBC]">Safaricom Phone Number:</span>
                    <span className="text-[#31C48D] font-mono text-[11px]">Authorized Buy Goods Till</span>
                  </div>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={e => setPhoneNumber(e.target.value)}
                    placeholder="e.g. 0712345678 or 254712345678"
                    className="w-full bg-[#363639] border border-[#3F3F42] rounded-xl px-3 py-2 text-sm text-[#F5F7FA] font-mono focus:outline-none focus:border-[#FFC107]"
                  />
                  <div className="flex items-center justify-between text-xs text-[#A4ADBC] pt-1">
                    <span>Charge in KSh (@ 130 KES/USD):</span>
                    <span className="text-[#F5F7FA] font-mono font-bold tabular-nums">
                      KSh {(currentPlan as any).kes.toLocaleString()}
                    </span>
                  </div>
                </div>
              )}

              {/* Active STK Push Prompt for M-Pesa */}
              {activePaymentAttempt && paymentMethod === 'mpesa' && (
                <div className="bg-[#363639] border border-[#FFC107]/40 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-2 text-[#FFC107]">
                    <ClockIcon className="w-4 h-4 animate-spin" />
                    <span className="text-xs font-bold uppercase tracking-wider">
                      {isSimulated ? 'Sandbox payment' : 'Check your phone'}
                    </span>
                    {secondsLeft !== null && (
                      <span className="ml-auto font-mono text-xs text-[#A4ADBC]" aria-label="Time left to pay">
                        {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')} left
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#A4ADBC]">
                    {stkMessage || `An STK push was sent to ${phoneNumber}. Enter your M-Pesa PIN on your phone.`}
                  </p>
                  <div className="text-[11px] font-mono text-[#A4ADBC] bg-[#1A1A1A] p-2 rounded-xl border border-[#3F3F42]">
                    <div>Reference: {activePaymentAttempt.providerReference}</div>
                    <div>Buy Goods Till: {till}</div>
                    <div>Amount: KSh {activePaymentAttempt.chargedAmount.toLocaleString()}</div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#707B8D]" aria-live="polite">
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#31C48D] animate-pulse" />
                      {lastChecked ? `Confirming automatically · checked ${Math.max(0, Math.round((Date.now() - lastChecked) / 1000))}s ago` : 'Confirming automatically…'}
                    </span>
                    <button type="button" onClick={resetPayment} className="text-[#A4ADBC] hover:text-[#F5F7FA] underline underline-offset-2">
                      Cancel
                    </button>
                  </div>

                  {/* Sandbox-only: fake PIN entry. Hidden whenever the server has the simulator disabled. */}
                  {simulationAvailable && isSimulated && (
                  <div className="pt-2 border-t border-[#3F3F42]">
                    <div className="text-[10px] text-[#707B8D] mb-2">
                      Developer verification simulation (triggers Daraja Callback with ResultCode 0):
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSimulatePinApproval(true)}
                        disabled={simulatingPin}
                        className="flex-1 py-1.5 bg-[#31C48D] hover:bg-[#31C48D]/90 text-[#1A1A1A] font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5"
                      >
                        {simulatingPin ? <SpinnerIcon className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        Simulate PIN Entry (Approve)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSimulatePinApproval(false)}
                        disabled={simulatingPin}
                        className="py-1.5 px-3 bg-[#232325] hover:bg-[#3F3F42] text-[#A4ADBC] font-semibold text-xs rounded-xl transition-colors"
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
                <div className="bg-[#232325] p-3.5 rounded-2xl border border-[#3F3F42] text-xs text-[#A4ADBC] space-y-1.5">
                  {cryptoConfigured ? (
                    <>
                      <p>You will pick your coin (USDT, USDC, BTC, ETH and more) on a secure payment page. Your plan activates automatically as soon as the network confirms the payment, usually within minutes.</p>
                      <p>Send the exact amount shown, on the network shown. We never ask for your wallet keys.</p>
                    </>
                  ) : (
                    <p className="text-[#F0A83E]">Crypto payments are not switched on yet. Please use M-Pesa or Wise for now.</p>
                  )}
                </div>
              )}

              {activePaymentAttempt && paymentMethod === 'crypto' && (
                <div className="bg-[#232325] p-4 rounded-2xl border border-[#FFC107]/40 space-y-3 text-xs">
                  <div className="font-bold text-[#FFC107] uppercase">Waiting for your crypto payment</div>
                  <p className="text-[#A4ADBC]">Finish the payment on the page that opened. This screen updates by itself once it is confirmed. Reference: <span className="font-mono text-[#F5F7FA]">{activePaymentAttempt.merchantTransactionId}</span></p>
                  {cryptoUrl && (
                    <a href={cryptoUrl} target="_blank" rel="noopener noreferrer" className="block w-full text-center py-2.5 bg-[#FFC107] text-[#1A1A1A] font-bold rounded-xl">
                      Open payment page
                    </a>
                  )}
                  {secondsLeft !== null && <div className="text-[#707B8D]">Window closes in {Math.floor(secondsLeft / 60)}m {secondsLeft % 60}s</div>}
                  <button type="button" onClick={resetPayment} className="text-[#A4ADBC] underline">Start over</button>
                </div>
              )}

              {/* Active Wise Instructions */}
              {activePaymentAttempt && paymentMethod === 'wise' && (
                <div className="bg-[#232325] p-4 rounded-2xl border border-[#3F3F42] space-y-3">
                  <div className="flex items-center gap-2 text-[#63A7F5]">
                    <GlobeIcon className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase">Wise Bank Transfer Instructions</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center p-2.5 bg-[#363639] rounded-xl border border-[#3F3F42]">
                      <span className="text-[#A4ADBC]">Payment Reference:</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[#F5F7FA] font-bold">{activePaymentAttempt.providerReference}</span>
                        <button
                          onClick={() => handleCopy(activePaymentAttempt.providerReference || '', 'ref')}
                          className="text-[#A4ADBC] hover:text-[#F5F7FA]"
                        >
                          {copiedField === 'ref' ? <Check className="w-3.5 h-3.5 text-[#31C48D]" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-between items-center p-2.5 bg-[#363639] rounded-xl border border-[#3F3F42]">
                      <span className="text-[#A4ADBC]">Recipient:</span>
                      <span className="text-[#F5F7FA] font-medium">{wiseInstructions?.recipientName || 'Arbitrage Finder Pro Ltd'}</span>
                    </div>
                    <div className="flex justify-between items-center p-2.5 bg-[#363639] rounded-xl border border-[#3F3F42]">
                      <span className="text-[#A4ADBC]">IBAN:</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[#F5F7FA] text-[11px]">{wiseInstructions?.iban || '—'}</span>
                        <button
                          type="button"
                          aria-label="Copy IBAN"
                          onClick={() => handleCopy(wiseInstructions?.iban || '', 'iban')}
                          className="text-[#A4ADBC] hover:text-[#F5F7FA]"
                        >
                          {copiedField === 'iban' ? <Check className="w-3.5 h-3.5 text-[#31C48D]" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#A4ADBC]">
                    Include the reference exactly. This page updates by itself when the transfer settles, so you can keep it open or come back later.
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-[#707B8D]" aria-live="polite">
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#63A7F5] animate-pulse" />
                      Waiting for your transfer{secondsLeft !== null ? ` · ${Math.floor(secondsLeft / 3600)}h ${Math.floor((secondsLeft % 3600) / 60)}m left` : ''}
                    </span>
                    <button type="button" onClick={resetPayment} className="text-[#A4ADBC] hover:text-[#F5F7FA] underline underline-offset-2">
                      Start over
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3 bg-[#F16C75]/10 border border-[#F16C75]/30 rounded-2xl text-[#F16C75] text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#F16C75]" />
                  <span>{error}</span>
                </div>
              )}

              {!activePaymentAttempt && (
                <button
                  type="button"
                  onClick={handleInitiate}
                  disabled={isLoading || (paymentMethod === 'crypto' && !cryptoConfigured)}
                  className="w-full py-3 bg-[#FFC107] disabled:opacity-50 hover:bg-[#E5AC00] active:scale-[0.99] transition-all text-[#1A1A1A] font-bold text-sm rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-[#FFC107]/20"
                >
                  {isLoading ? (
                    <SpinnerIcon className="w-4 h-4 animate-spin text-[#1A1A1A]" />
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
