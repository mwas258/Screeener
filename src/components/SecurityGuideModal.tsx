import React from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle, ExternalLink, X, Lock, CheckCircle2 } from 'lucide-react';

interface SecurityGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SecurityGuideModal: React.FC<SecurityGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0E14]/85 backdrop-blur-md animate-in fade-in duration-150">
      <div className="bg-[#171E2B] border border-[#2A3445] rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl shadow-black/80 max-h-[90vh] flex flex-col text-[#F5F7FA]">
        {/* Modal Header */}
        <div className="p-4 bg-[#171E2B]/95 backdrop-blur-md border-b border-[#2A3445] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#F0A83E]/15 border border-[#F0A83E]/30 text-[#F0A83E]">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[#F5F7FA] text-base">Airdrop Security & Anti-Drainer Guide</h3>
              <p className="text-xs text-[#A4ADBC]">Essential rules before interacting with crypto campaigns</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#1D2635] hover:bg-[#2A3445] flex items-center justify-center text-[#A4ADBC] hover:text-[#F5F7FA] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-sm text-[#A4ADBC]">
          <div className="p-3.5 rounded-2xl bg-[#F16C75]/10 border border-[#F16C75]/30 text-[#F16C75] flex gap-3 items-start">
            <AlertTriangle className="w-5 h-5 text-[#F16C75] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-[#F5F7FA]">
              <strong className="block text-[#F16C75] font-semibold mb-0.5">Golden Rule: Zero Seed Phrases</strong>
              No legitimate crypto project, testnet, or airdrop verification team will EVER ask you for your 12 or 24-word recovery phrase or private keys. If a website asks for your seed phrase, it is 100% a phishing scam.
            </div>
          </div>

          {/* Key Guidelines */}
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-[#111722] border border-[#2A3445] flex gap-3">
              <div className="p-2 rounded-xl bg-[#31C48D]/15 text-[#31C48D] shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-[#F5F7FA] text-xs">Use Isolated Burner Wallets</h4>
                <p className="text-xs text-[#A4ADBC] mt-0.5">
                  Always use a fresh burner wallet with minimal gas fees for testing new testnets, faucets, and unverified smart contracts. Keep your main cold storage assets completely separated.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#111722] border border-[#2A3445] flex gap-3">
              <div className="p-2 rounded-xl bg-[#F0A83E]/15 text-[#F0A83E] shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-[#F5F7FA] text-xs">Beware of Permit & Permit2 Signatures</h4>
                <p className="text-xs text-[#A4ADBC] mt-0.5">
                  Wallet drainers trick users into signing off-chain gasless approval messages (Permit/Permit2) that grant malicious contracts permission to transfer your tokens. Inspect every popup carefully.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#111722] border border-[#2A3445] flex gap-3">
              <div className="p-2 rounded-xl bg-[#63A7F5]/15 text-[#63A7F5] shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-[#F5F7FA] text-xs">Verify Official Links & Accounts</h4>
                <p className="text-xs text-[#A4ADBC] mt-0.5">
                  Never click sponsored search ads (which often lead to phishing replicas). Verify domain names against the team&apos;s verified X/Twitter profile and official Discord announcements.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#111722] border border-[#2A3445] flex gap-3">
              <div className="p-2 rounded-xl bg-[#F5C542]/15 text-[#F5C542] shrink-0">
                <ExternalLink className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-semibold text-[#F5F7FA] text-xs">Revoke Token Approvals Regularly</h4>
                <p className="text-xs text-[#A4ADBC] mt-0.5">
                  After completing campaign tasks, periodically check revoke tools (such as Revoke.cash) to cancel unlimited token allowances on smart contracts.
                </p>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-[#1D2635] border border-[#2A3445] text-xs text-[#A4ADBC]">
            <span className="font-semibold text-[#F5F7FA]">Disclaimer:</span> Arbitrage Finder Pro provides curated research and verified project links. Airdrops are speculative and never guaranteed. Never risk funds you cannot afford to lose.
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-[#111722] border-t border-[#2A3445] flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#F5C542] hover:bg-[#DDAE2E] text-[#0B0E14] font-bold text-xs transition shadow-lg shadow-[#F5C542]/20"
          >
            I Understand &amp; Stay Safe
          </button>
        </div>
      </div>
    </div>
  );
};
