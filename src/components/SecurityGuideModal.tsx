import React from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle, ExternalLink, X, Lock, CheckCircle2 } from 'lucide-react';

interface SecurityGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SecurityGuideModal: React.FC<SecurityGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[color:var(--color-main-bg)]/85 backdrop-blur-md animate-in fade-in duration-150">
      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl shadow-[color:var(--color-shadow-strong)] max-h-[90vh] flex flex-col text-[color:var(--color-primary-text)]">
        {/* Modal Header */}
        <div className="p-4 bg-[color:var(--color-card-surface)]/95 backdrop-blur-md border-b border-[color:var(--color-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[color:var(--color-warning)]/15 border border-[color:var(--color-warning)]/30 text-[color:var(--color-warning-text)]">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[color:var(--color-primary-text)] text-base">Airdrop Security & Anti-Drainer Guide</h3>
              <p className="text-xs text-[color:var(--color-secondary-text)]">Essential rules before interacting with crypto campaigns</p>
            </div>
          </div>
          <button aria-label="Close"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] flex items-center justify-center text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-sm text-[color:var(--color-secondary-text)]">
          <div className="p-3.5 rounded-2xl bg-[color:var(--color-negative)]/10 border border-[color:var(--color-negative)]/30 text-[color:var(--color-negative-text)] flex gap-3 items-start">
            <AlertTriangle className="w-5 h-5 text-[color:var(--color-negative-text)] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-[color:var(--color-primary-text)]">
              <strong className="block text-[color:var(--color-negative-text)] font-semibold mb-0.5">Golden Rule: Zero Seed Phrases</strong>
              No legitimate crypto project, testnet, or airdrop verification team will EVER ask you for your 12 or 24-word recovery phrase or private keys. If a website asks for your seed phrase, it is 100% a phishing scam.
            </div>
          </div>

          {/* Key Guidelines */}
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] flex gap-3">
              <div className="p-2 rounded-xl bg-[color:var(--color-positive)]/15 text-[color:var(--color-positive-text)] shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-[color:var(--color-primary-text)] text-xs">Use Isolated Burner Wallets</h4>
                <p className="text-xs text-[color:var(--color-secondary-text)] mt-0.5">
                  Always use a fresh burner wallet with minimal gas fees for testing new testnets, faucets, and unverified smart contracts. Keep your main cold storage assets completely separated.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] flex gap-3">
              <div className="p-2 rounded-xl bg-[color:var(--color-warning)]/15 text-[color:var(--color-warning-text)] shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-[color:var(--color-primary-text)] text-xs">Beware of Permit & Permit2 Signatures</h4>
                <p className="text-xs text-[color:var(--color-secondary-text)] mt-0.5">
                  Wallet drainers trick users into signing off-chain gasless approval messages (Permit/Permit2) that grant malicious contracts permission to transfer your tokens. Inspect every popup carefully.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] flex gap-3">
              <div className="p-2 rounded-xl bg-[color:var(--color-info)]/15 text-[color:var(--color-info-text)] shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-[color:var(--color-primary-text)] text-xs">Verify Official Links & Accounts</h4>
                <p className="text-xs text-[color:var(--color-secondary-text)] mt-0.5">
                  Never click sponsored search ads (which often lead to phishing replicas). Verify domain names against the team&apos;s verified X/Twitter profile and official Discord announcements.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] flex gap-3">
              <div className="p-2 rounded-xl bg-[color:var(--color-gold)]/15 text-[color:var(--color-gold-text)] shrink-0">
                <ExternalLink className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-[color:var(--color-primary-text)] text-xs">Revoke Token Approvals Regularly</h4>
                <p className="text-xs text-[color:var(--color-secondary-text)] mt-0.5">
                  After completing campaign tasks, periodically check revoke tools (such as Revoke.cash) to cancel unlimited token allowances on smart contracts.
                </p>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] text-xs text-[color:var(--color-secondary-text)]">
            <span className="font-semibold text-[color:var(--color-primary-text)]">Disclaimer:</span> Arbitrage Finder provides curated research and verified project links. Airdrops are speculative and never guaranteed. Never risk funds you cannot afford to lose.
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-[color:var(--color-secondary-bg)] border-t border-[color:var(--color-border)] flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold text-xs transition shadow-lg shadow-[color:var(--color-gold)]/20"
          >
            I Understand &amp; Stay Safe
          </button>
        </div>
      </div>
    </div>
  );
};
