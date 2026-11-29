import React, { useState } from 'react';
import { Gift, X, Check } from 'lucide-react';
import { AirdropOpportunity } from '../types';

interface AirdropRewardModalProps {
  isOpen: boolean;
  onClose: () => void;
  airdrop: AirdropOpportunity | null;
  onSaveReward: (rewardData: {
    tokenAmount: number;
    tokenSymbol: string;
    estimatedValueUsd: number;
    claimedAt: string;
    txHash?: string;
    notes?: string;
  }) => Promise<void>;
}

export const AirdropRewardModal: React.FC<AirdropRewardModalProps> = ({
  isOpen,
  onClose,
  airdrop,
  onSaveReward,
}) => {
  const [tokenSymbol, setTokenSymbol] = useState(airdrop?.symbol || '');
  const [tokenAmount, setTokenAmount] = useState<string>('');
  const [estimatedValueUsd, setEstimatedValueUsd] = useState<string>('');
  const [claimedAt, setClaimedAt] = useState<string>(new Date().toISOString().split('T')[0]);
  const [txHash, setTxHash] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !airdrop) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(tokenAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setError('Please enter a valid positive token amount.');
      return;
    }

    const valueNum = parseFloat(estimatedValueUsd) || 0;
    if (valueNum < 0) {
      setError('Estimated USD value cannot be negative.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSaveReward({
        tokenAmount: amountNum,
        tokenSymbol: tokenSymbol.trim() || airdrop.symbol || airdrop.name,
        estimatedValueUsd: valueNum,
        claimedAt: new Date(claimedAt).toISOString(),
        txHash: txHash.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to record reward claim');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[color:var(--color-main-bg)]/85 backdrop-blur-md animate-in fade-in duration-150">
      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl w-full max-w-md overflow-hidden shadow-2xl shadow-[color:var(--color-shadow-strong)] flex flex-col text-[color:var(--color-primary-text)]">
        {/* Header */}
        <div className="p-4 bg-[color:var(--color-card-surface)]/95 backdrop-blur-md border-b border-[color:var(--color-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[color:var(--color-gold)]/15 border border-[color:var(--color-gold)]/30 text-[color:var(--color-gold-text)]">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[color:var(--color-primary-text)] text-base">Record Claimed Reward</h3>
              <p className="text-xs text-[color:var(--color-secondary-text)]">{airdrop.name} ({airdrop.network})</p>
            </div>
          </div>
          <button aria-label="Close"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] flex items-center justify-center text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-2xl bg-[color:var(--color-negative)]/10 border border-[color:var(--color-negative)]/30 text-xs text-[color:var(--color-negative-text)]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[color:var(--color-secondary-text)] mb-1">
                Token Symbol
              </label>
              <input
                type="text"
                value={tokenSymbol}
                onChange={(e) => setTokenSymbol(e.target.value)}
                placeholder="e.g. MON, BERA"
                required
                className="w-full px-3 py-2 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl text-[color:var(--color-primary-text)] text-xs focus:outline-none focus:border-[color:var(--color-gold)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[color:var(--color-secondary-text)] mb-1">
                Amount Received
              </label>
              <input
                type="number"
                step="any"
                min="0.000001"
                value={tokenAmount}
                onChange={(e) => setTokenAmount(e.target.value)}
                placeholder="e.g. 500"
                required
                className="w-full px-3 py-2 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl text-[color:var(--color-primary-text)] text-xs font-mono tabular-nums focus:outline-none focus:border-[color:var(--color-gold)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[color:var(--color-secondary-text)] mb-1">
                Est. Total Value ($USD)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2 text-[color:var(--color-disabled-text)] text-xs">$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={estimatedValueUsd}
                  onChange={(e) => setEstimatedValueUsd(e.target.value)}
                  placeholder="250.00"
                  className="w-full pl-7 pr-3 py-2 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl text-[color:var(--color-primary-text)] text-xs font-mono tabular-nums focus:outline-none focus:border-[color:var(--color-gold)]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[color:var(--color-secondary-text)] mb-1">
                Claim Date
              </label>
              <input
                type="date"
                value={claimedAt}
                onChange={(e) => setClaimedAt(e.target.value)}
                required
                className="w-full px-3 py-2 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl text-[color:var(--color-primary-text)] text-xs focus:outline-none focus:border-[color:var(--color-gold)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[color:var(--color-secondary-text)] mb-1">
              Tx Hash / Wallet (Optional)
            </label>
            <input
              type="text"
              value={txHash}
              onChange={(e) => setTxHash(e.target.value)}
              placeholder="0x..."
              className="w-full px-3 py-2 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl text-[color:var(--color-primary-text)] text-xs font-mono focus:outline-none focus:border-[color:var(--color-gold)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[color:var(--color-secondary-text)] mb-1">
              Personal Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Sold 50% on DEX, holding remaining for staking rewards."
              className="w-full px-3 py-2 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl text-[color:var(--color-primary-text)] text-xs focus:outline-none focus:border-[color:var(--color-gold)] resize-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] text-xs font-medium transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-50 shadow-md shadow-[color:var(--color-gold)]/20"
            >
              <Check className="w-3.5 h-3.5" />
              {isSubmitting ? 'Saving...' : 'Save Reward'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
