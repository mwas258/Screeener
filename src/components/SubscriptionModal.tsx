import React, { useState } from 'react';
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
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'wise'>('mpesa');
  const [phoneNumber, setPhoneNumber] = useState('0712345678');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // M-Pesa STK State
  const [activePaymentAttempt, setActivePaymentAttempt] = useState<PaymentAttempt | null>(null);
  const [stkMessage, setStkMessage] = useState<string | null>(null);
  const [simulatingPin, setSimulatingPin] = useState(false);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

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
            Authorization: `Bearer ${token || 'usr_demo_pro_101'}`,
          },
          body: JSON.stringify({
            tier: selectedTier,
            billingPeriod,
            phoneNumber,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to initiate M-Pesa payment');

        setActivePaymentAttempt(data.paymentAttempt);
        setStkMessage(data.stkResponse.CustomerMessage);
      } else {
        const res = await fetch('/api/payments/wise/initiate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token || 'usr_demo_pro_101'}`,
          },
          body: JSON.stringify({
            tier: selectedTier,
            billingPeriod,
            currency: 'USD',
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to initiate Wise payment');
        setActivePaymentAttempt(data.paymentAttempt);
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
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token || 'usr_demo_pro_101'}`,
        },
        body: JSON.stringify({
          checkoutRequestId: activePaymentAttempt.providerReference,
          approve,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'PIN processing failed');

      if (data.status === 'confirmed') {
        setPaymentConfirmed(true);
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 2200);
      } else {
        setError(data.message || 'Transaction was rejected or cancelled.');
        setActivePaymentAttempt(null);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSimulatingPin(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0E14]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#171E2B] border border-[#2A3445] rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl shadow-black/80 flex flex-col text-[#F5F7FA]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#2A3445] sticky top-0 bg-[#171E2B]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#F5C542]/10 border border-[#F5C542]/20 flex items-center justify-center text-[#F5C542]">
              <SparklesIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F5F7FA]">Upgrade Membership</h2>
              <p className="text-xs text-[#A4ADBC]">Unlock real-time arbitrage scanner & instant alerts</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#1D2635] hover:bg-[#2A3445] flex items-center justify-center text-[#A4ADBC] hover:text-[#F5F7FA] transition-colors"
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
                Your <span className="text-[#F5C542] font-bold uppercase">{selectedTier}</span> membership has been verified on the server and activated.
              </p>
            </div>
          ) : (
            <>
              {/* Billing Period Switch */}
              <div className="flex items-center bg-[#0B0E14] p-1 rounded-2xl border border-[#2A3445]">
                <button
                  type="button"
                  onClick={() => setBillingPeriod('monthly')}
                  className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all ${
                    billingPeriod === 'monthly'
                      ? 'bg-[#1D2635] text-[#F5F7FA] shadow'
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
                      ? 'bg-[#F5C542]/15 text-[#F5C542] border border-[#F5C542]/40 shadow'
                      : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
                  }`}
                >
                  <span>Yearly Billing</span>
                  <span className="text-[10px] font-bold bg-[#31C48D] text-[#0B0E14] px-1.5 py-0.5 rounded-full">
                    SAVE 10%
                  </span>
                </button>
              </div>

              {/* Tier Cards */}
              <div className="grid grid-cols-2 gap-3">
                {/* Normal */}
                <div
                  onClick={() => setSelectedTier('normal')}
                  className={`cursor-pointer rounded-2xl p-4 border transition-all ${
                    selectedTier === 'normal'
                      ? 'bg-[#1D2635] border-[#F5C542] shadow-md ring-1 ring-[#F5C542]/40'
                      : 'bg-[#111722] border-[#2A3445] hover:border-[#2A3445]/80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#F5F7FA]">Normal</span>
                    {selectedTier === 'normal' && <CheckCircle2 className="w-3.5 h-3.5 text-[#F5C542]" />}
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
                  <ul className="mt-3 pt-3 border-t border-[#2A3445] space-y-1 text-[11px] text-[#A4ADBC]">
                    <li>• Standard scanner</li>
                    <li>• 15 saved arbs</li>
                    <li>• 3 custom alerts</li>
                  </ul>
                </div>

                {/* Pro */}
                <div
                  onClick={() => setSelectedTier('pro')}
                  className={`cursor-pointer rounded-2xl p-4 border transition-all ${
                    selectedTier === 'pro'
                      ? 'bg-[#1D2635] border-[#F5C542] shadow-md ring-1 ring-[#F5C542]/40'
                      : 'bg-[#111722] border-[#2A3445] hover:border-[#2A3445]/80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#F5F7FA]">Pro VIP</span>
                      <Crown className="w-3.5 h-3.5 text-[#F5C542]" />
                    </div>
                    {selectedTier === 'pro' && <CheckCircle2 className="w-3.5 h-3.5 text-[#F5C542]" />}
                  </div>
                  <div className="mt-2">
                    <span className="text-xl font-bold font-mono text-[#F5C542] tabular-nums">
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
                  <ul className="mt-3 pt-3 border-t border-[#2A3445] space-y-1 text-[11px] text-[#A4ADBC]">
                    <li>• 5s real-time feeds</li>
                    <li>• 100 saved arbs</li>
                    <li>• Unlimited alerts</li>
                    <li>• CSV/JSON export</li>
                  </ul>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#A4ADBC] uppercase tracking-wider">
                  Payment Method
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('mpesa')}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-all ${
                      paymentMethod === 'mpesa'
                        ? 'bg-[#F5C542]/10 border-[#F5C542] text-[#F5F7FA]'
                        : 'bg-[#111722] border-[#2A3445] text-[#A4ADBC] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <PhoneIcon className="w-4 h-4 text-[#F5C542] shrink-0" />
                    <div>
                      <div className="text-xs font-bold">M-Pesa Kenya</div>
                      <div className="text-[10px] text-[#A4ADBC]">Till 8839210 (STK)</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('wise')}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-all ${
                      paymentMethod === 'wise'
                        ? 'bg-[#63A7F5]/10 border-[#63A7F5] text-[#F5F7FA]'
                        : 'bg-[#111722] border-[#2A3445] text-[#A4ADBC] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <GlobeIcon className="w-4 h-4 text-[#63A7F5] shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Wise Transfer</div>
                      <div className="text-[10px] text-[#A4ADBC]">Bank / Card (USD)</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* M-Pesa Details */}
              {paymentMethod === 'mpesa' && !activePaymentAttempt && (
                <div className="bg-[#111722] p-3.5 rounded-2xl border border-[#2A3445] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#A4ADBC]">Safaricom Phone Number:</span>
                    <span className="text-[#31C48D] font-mono text-[11px]">Authorized Buy Goods Till</span>
                  </div>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={e => setPhoneNumber(e.target.value)}
                    placeholder="e.g. 0712345678 or 254712345678"
                    className="w-full bg-[#1D2635] border border-[#2A3445] rounded-xl px-3 py-2 text-sm text-[#F5F7FA] font-mono focus:outline-none focus:border-[#F5C542]"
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
                <div className="bg-[#1D2635] border border-[#F5C542]/40 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-2 text-[#F5C542]">
                    <ClockIcon className="w-4 h-4 animate-spin" />
                    <span className="text-xs font-bold uppercase tracking-wider">Awaiting Safaricom STK Push</span>
                  </div>
                  <p className="text-xs text-[#A4ADBC]">
                    {stkMessage || `An STK push was sent to ${phoneNumber}. Enter your M-Pesa PIN on your phone.`}
                  </p>
                  <div className="text-[11px] font-mono text-[#A4ADBC] bg-[#0B0E14] p-2 rounded-xl border border-[#2A3445]">
                    <div>Reference: {activePaymentAttempt.providerReference}</div>
                    <div>Till Number: 8839210 (Buy Goods)</div>
                    <div>Amount: KSh {activePaymentAttempt.chargedAmount.toLocaleString()}</div>
                  </div>

                  {/* Dev / Staging Verification PIN trigger */}
                  <div className="pt-2 border-t border-[#2A3445]">
                    <div className="text-[10px] text-[#707B8D] mb-2">
                      Developer verification simulation (triggers Daraja Callback with ResultCode 0):
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSimulatePinApproval(true)}
                        disabled={simulatingPin}
                        className="flex-1 py-1.5 bg-[#31C48D] hover:bg-[#31C48D]/90 text-[#0B0E14] font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5"
                      >
                        {simulatingPin ? <SpinnerIcon className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        Simulate PIN Entry (Approve)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSimulatePinApproval(false)}
                        disabled={simulatingPin}
                        className="py-1.5 px-3 bg-[#111722] hover:bg-[#2A3445] text-[#A4ADBC] font-semibold text-xs rounded-xl transition-colors"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Active Wise Instructions */}
              {activePaymentAttempt && paymentMethod === 'wise' && (
                <div className="bg-[#111722] p-4 rounded-2xl border border-[#2A3445] space-y-3">
                  <div className="flex items-center gap-2 text-[#63A7F5]">
                    <GlobeIcon className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase">Wise Bank Transfer Instructions</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center p-2.5 bg-[#1D2635] rounded-xl border border-[#2A3445]">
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
                    <div className="flex justify-between items-center p-2.5 bg-[#1D2635] rounded-xl border border-[#2A3445]">
                      <span className="text-[#A4ADBC]">Recipient:</span>
                      <span className="text-[#F5F7FA] font-medium">Arbitrage Finder Pro Ltd</span>
                    </div>
                    <div className="flex justify-between items-center p-2.5 bg-[#1D2635] rounded-xl border border-[#2A3445]">
                      <span className="text-[#A4ADBC]">IBAN:</span>
                      <span className="font-mono text-[#F5F7FA] text-[11px]">GB82WEST12345698765432</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#A4ADBC]">
                    Upon deposit settlement, Wise webhook automatically marks transaction confirmed and upgrades your account.
                  </p>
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
                  disabled={isLoading}
                  className="w-full py-3 bg-[#F5C542] hover:bg-[#DDAE2E] active:scale-[0.99] transition-all text-[#0B0E14] font-bold text-sm rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-[#F5C542]/20"
                >
                  {isLoading ? (
                    <SpinnerIcon className="w-4 h-4 animate-spin text-[#0B0E14]" />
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
