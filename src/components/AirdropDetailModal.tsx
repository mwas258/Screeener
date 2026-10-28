import React, { useState } from 'react';
import {
  X,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Award,
  ChevronDown,
  ChevronUp,
  Bookmark,
  Gift,
} from 'lucide-react';
import { AirdropOpportunity, ParticipationStatus } from '../types';

interface AirdropDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  airdrop: AirdropOpportunity | null;
  onToggleTask: (airdropId: string, taskId: string) => Promise<void>;
  onUpdateStatus: (airdropId: string, status: ParticipationStatus, notes?: string) => Promise<void>;
  onOpenRecordReward: (airdrop: AirdropOpportunity) => void;
  onOpenSecurityGuide: () => void;
}

export const AirdropDetailModal: React.FC<AirdropDetailModalProps> = ({
  isOpen,
  onClose,
  airdrop,
  onToggleTask,
  onUpdateStatus,
  onOpenRecordReward,
  onOpenSecurityGuide,
}) => {
  const [showScoreDetails, setShowScoreDetails] = useState(false);
  const [personalNotes, setPersonalNotes] = useState(airdrop?.userTracking?.notes || '');
  const [savingNotes, setSavingNotes] = useState(false);

  if (!isOpen || !airdrop) return null;

  const userTracking = airdrop.userTracking;
  const completedTaskIds = userTracking?.completedTaskIds || [];
  const totalTasks = airdrop.tasks.length;
  const completedCount = airdrop.tasks.filter((t) => completedTaskIds.includes(t.id)).length;
  const progressPercent = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

  const getRewardBadge = (status: string) => {
    switch (status) {
      case 'confirmed':
        return (
          <span className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-[#31C48D]/15 text-[#31C48D] border border-[#31C48D]/30 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#31C48D]" />
            CONFIRMED AIRDROP
          </span>
        );
      case 'speculative':
        return (
          <span className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-[#F0A83E]/15 text-[#F0A83E] border border-[#F0A83E]/30 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-[#F0A83E]" />
            SPECULATIVE • NO TOKEN PROMISED
          </span>
        );
      case 'points_program':
        return (
          <span className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-[#63A7F5]/15 text-[#63A7F5] border border-[#63A7F5]/30 flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-[#63A7F5]" />
            POINTS &amp; WAVES PROGRAM
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-[#1D2635] text-[#A4ADBC] border border-[#2A3445]">
            {status.toUpperCase()}
          </span>
        );
    }
  };

  const handleNotesBlur = async () => {
    if (personalNotes !== (userTracking?.notes || '')) {
      setSavingNotes(true);
      try {
        await onUpdateStatus(airdrop.id, userTracking?.status || 'bookmarked', personalNotes);
      } finally {
        setSavingNotes(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0E14]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#171E2B] border border-[#2A3445] rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl shadow-black/80 overflow-hidden text-[#F5F7FA]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#2A3445] flex items-start justify-between gap-4 sticky top-0 bg-[#171E2B]/95 backdrop-blur-md z-10">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {getRewardBadge(airdrop.rewardStatus)}
              <span className="text-xs px-2 py-0.5 rounded-lg bg-[#1D2635] text-[#A4ADBC] border border-[#2A3445] font-mono">
                {airdrop.network}
              </span>
              {airdrop.isExpiringSoon && (
                <span className="text-xs px-2 py-0.5 rounded-lg bg-[#F16C75]/15 text-[#F16C75] border border-[#F16C75]/30 font-semibold animate-pulse">
                  Expiring Soon
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-bold text-[#F5F7FA] tracking-tight">
                {airdrop.name}
              </h2>
              {airdrop.symbol && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[#F5C542]/10 text-[#F5C542] border border-[#F5C542]/30 font-mono">
                  ${airdrop.symbol}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Score Pill */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#111722] border border-[#2A3445] text-right">
              <div>
                <div className="text-[10px] text-[#A4ADBC] font-medium uppercase tracking-wider">Score</div>
                <div className="text-lg font-black text-[#F5C542] leading-tight font-mono tabular-nums">
                  {airdrop.score}<span className="text-xs text-[#707B8D] font-normal">/100</span>
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-[#1D2635] hover:bg-[#2A3445] flex items-center justify-center text-[#A4ADBC] hover:text-[#F5F7FA] transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Scroll Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 text-sm">
          {/* Security & Anti-Phishing Warning Notice */}
          <div className="p-3.5 rounded-2xl bg-[#F0A83E]/10 border border-[#F0A83E]/20 flex items-start gap-3 text-xs text-[#F0A83E]">
            <ShieldAlert className="w-4 h-4 text-[#F0A83E] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-[#F0A83E]">
                Official Links Verified • Never Share Seed Phrases
              </p>
              <p className="text-[#A4ADBC] leading-relaxed">
                All external URLs below link exclusively to official foundations and verified campaign portals. Never enter seed phrases, never sign unfamiliar Permit2 contracts, and always use a burner wallet for testnet activities.
              </p>
            </div>
            <button
              onClick={onOpenSecurityGuide}
              className="ml-auto shrink-0 px-2.5 py-1 rounded-xl bg-[#F0A83E]/20 hover:bg-[#F0A83E]/30 text-[#F0A83E] font-medium text-[11px] transition"
            >
              Security Guide
            </button>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#111722] border border-[#2A3445]">
              <div className="text-[11px] text-[#A4ADBC] mb-0.5">Capital Cost</div>
              <div className="text-xs font-semibold text-[#F5F7FA]">{airdrop.costEstimateLabel}</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#111722] border border-[#2A3445]">
              <div className="text-[11px] text-[#A4ADBC] mb-0.5">Risk Level</div>
              <div className={`text-xs font-semibold capitalize ${
                airdrop.riskLevel === 'low' ? 'text-[#31C48D]' : airdrop.riskLevel === 'medium' ? 'text-[#F0A83E]' : 'text-[#F16C75]'
              }`}>
                {airdrop.riskLevel} Risk
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#111722] border border-[#2A3445]">
              <div className="text-[11px] text-[#A4ADBC] mb-0.5">Estimated Effort</div>
              <div className="text-xs font-semibold text-[#F5F7FA] capitalize">{airdrop.estimatedEffort} Effort</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#111722] border border-[#2A3445]">
              <div className="text-[11px] text-[#A4ADBC] mb-0.5">Deadline / Phase</div>
              <div className="text-xs font-semibold text-[#F5F7FA] truncate">{airdrop.deadline}</div>
            </div>
          </div>

          {/* Official Research & Verified Links */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[#A4ADBC]">
              <span className="font-semibold text-[#F5F7FA] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#31C48D]" />
                Verified Research Links (Last checked: {airdrop.lastVerifiedAt})
              </span>
              <span className="text-[11px] text-[#707B8D] truncate max-w-[200px]">
                Src: {airdrop.verificationSource}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {airdrop.campaignUrl && (
                <a
                  href={airdrop.campaignUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[#F5C542]/15 hover:bg-[#F5C542]/25 border border-[#F5C542]/40 text-[#F5C542] text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Official Campaign / Faucet
                  <ExternalLink className="w-3 h-3 ml-0.5 text-[#F5C542]" />
                </a>
              )}
              {airdrop.websiteUrl && (
                <a
                  href={airdrop.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[#1D2635] hover:bg-[#2A3445] border border-[#2A3445] text-[#F5F7FA] text-xs font-medium flex items-center gap-1.5 transition"
                >
                  Website
                  <ExternalLink className="w-3 h-3 text-[#A4ADBC]" />
                </a>
              )}
              {airdrop.docsUrl && (
                <a
                  href={airdrop.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[#1D2635] hover:bg-[#2A3445] border border-[#2A3445] text-[#F5F7FA] text-xs font-medium flex items-center gap-1.5 transition"
                >
                  Documentation
                  <ExternalLink className="w-3 h-3 text-[#A4ADBC]" />
                </a>
              )}
              {airdrop.twitterHandle && (
                <a
                  href={`https://x.com/${airdrop.twitterHandle.replace('@', '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[#1D2635] hover:bg-[#2A3445] border border-[#2A3445] text-[#F5F7FA] text-xs font-medium flex items-center gap-1.5 transition"
                >
                  X ({airdrop.twitterHandle})
                  <ExternalLink className="w-3 h-3 text-[#A4ADBC]" />
                </a>
              )}
              {airdrop.discordUrl && (
                <a
                  href={airdrop.discordUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[#1D2635] hover:bg-[#2A3445] border border-[#2A3445] text-[#F5F7FA] text-xs font-medium flex items-center gap-1.5 transition"
                >
                  Discord
                  <ExternalLink className="w-3 h-3 text-[#A4ADBC]" />
                </a>
              )}
            </div>
          </div>

          {/* Transparent Score Breakdown Dropdown */}
          <div className="rounded-2xl bg-[#111722] border border-[#2A3445] overflow-hidden">
            <button
              onClick={() => setShowScoreDetails(!showScoreDetails)}
              className="w-full p-3.5 flex items-center justify-between text-left text-xs font-semibold text-[#F5F7FA] hover:bg-[#1D2635] transition"
            >
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#F5C542]" />
                <span>Opportunity Score Breakdown ({airdrop.score}/100)</span>
              </div>
              <div className="flex items-center gap-1 text-[#A4ADBC]">
                <span>{showScoreDetails ? 'Hide Rationale' : 'View Breakdown'}</span>
                {showScoreDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </div>
            </button>

            {showScoreDetails && (
              <div className="p-4 border-t border-[#2A3445] space-y-3 bg-[#0B0E14] text-xs">
                <p className="text-[#A4ADBC] leading-relaxed italic">
                  &quot;{airdrop.scoreBreakdown.rationale}&quot;
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                  <div className="p-2.5 rounded-xl bg-[#171E2B] border border-[#2A3445]">
                    <div className="text-[10px] text-[#A4ADBC]">VC / Pedigree</div>
                    <div className="text-sm font-bold text-[#F5C542] font-mono tabular-nums">
                      {airdrop.scoreBreakdown.credibility}<span className="text-[10px] text-[#707B8D]">/35</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#171E2B] border border-[#2A3445]">
                    <div className="text-[10px] text-[#A4ADBC]">Ecosystem TVL</div>
                    <div className="text-sm font-bold text-[#F5C542] font-mono tabular-nums">
                      {airdrop.scoreBreakdown.ecosystem}<span className="text-[10px] text-[#707B8D]">/25</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#171E2B] border border-[#2A3445]">
                    <div className="text-[10px] text-[#A4ADBC]">Accessibility</div>
                    <div className="text-sm font-bold text-[#F5C542] font-mono tabular-nums">
                      {airdrop.scoreBreakdown.accessibility}<span className="text-[10px] text-[#707B8D]">/20</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#171E2B] border border-[#2A3445]">
                    <div className="text-[10px] text-[#A4ADBC]">Task Clarity</div>
                    <div className="text-sm font-bold text-[#F5C542] font-mono tabular-nums">
                      {airdrop.scoreBreakdown.clarity}<span className="text-[10px] text-[#707B8D]">/20</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#171E2B] border border-[#2A3445]">
                    <div className="text-[10px] text-[#A4ADBC]">Risk Penalty</div>
                    <div className="text-sm font-bold text-[#F16C75] font-mono tabular-nums">
                      {airdrop.scoreBreakdown.riskPenalty}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Analysis & Backers */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#F5F7FA] uppercase tracking-wider">Project Analysis</h4>
            <p className="text-xs text-[#A4ADBC] leading-relaxed">
              {airdrop.detailedAnalysis}
            </p>
            {airdrop.backers && airdrop.backers.length > 0 && (
              <div className="pt-2 flex flex-wrap items-center gap-1.5 text-xs text-[#A4ADBC]">
                <span className="font-medium text-[#F5F7FA]">Venture Backing:</span>
                {airdrop.fundingAmountUsd && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#31C48D]/15 text-[#31C48D] font-semibold border border-[#31C48D]/30">
                    {airdrop.fundingAmountUsd}
                  </span>
                )}
                {airdrop.backers.map((backer, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded-lg bg-[#111722] text-[#A4ADBC] border border-[#2A3445]">
                    {backer}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Step-by-Step Task Checklist */}
          <div className="p-4 rounded-2xl bg-[#111722] border border-[#2A3445] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-[#F5F7FA] uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#31C48D]" />
                  Required Tasks &amp; Participation Checklist
                </h4>
                <p className="text-[11px] text-[#A4ADBC]">
                  {completedCount} of {totalTasks} tasks completed ({progressPercent}%)
                </p>
              </div>

              {/* Progress Bar */}
              <div className="w-24 sm:w-32 bg-[#1D2635] h-2 rounded-full overflow-hidden">
                <div
                  className="bg-[#31C48D] h-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {airdrop.tasks.map((task) => {
                const isDone = completedTaskIds.includes(task.id);
                return (
                  <div
                    key={task.id}
                    className={`p-3 rounded-2xl border transition flex items-start gap-3 ${
                      isDone
                        ? 'bg-[#31C48D]/10 border-[#31C48D]/30 text-[#F5F7FA]'
                        : 'bg-[#171E2B] border-[#2A3445] text-[#A4ADBC] hover:border-[#2A3445]/80'
                    }`}
                  >
                    <button
                      onClick={() => onToggleTask(airdrop.id, task.id)}
                      className={`mt-0.5 shrink-0 rounded-lg p-1 transition ${
                        isDone
                          ? 'bg-[#31C48D] text-[#0B0E14]'
                          : 'bg-[#1D2635] border border-[#2A3445] text-transparent hover:text-[#707B8D]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>

                    <div className="flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-semibold ${isDone ? 'line-through text-[#707B8D]' : 'text-[#F5F7FA]'}`}>
                          {task.title}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {task.isMandatory && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#F16C75]/15 text-[#F16C75] border border-[#F16C75]/30">
                              Required
                            </span>
                          )}
                          <span className="text-[10px] text-[#A4ADBC] font-mono">
                            ~{task.estimatedMinutes}m
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-[#A4ADBC] leading-normal">
                        {task.description}
                      </p>

                      {task.directUrl && (
                        <div className="pt-1">
                          <a
                            href={task.directUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#F5C542] hover:text-[#DDAE2E] hover:underline font-bold"
                          >
                            Open Task Link
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Participation Tracking Status & Notes */}
          <div className="p-4 rounded-2xl bg-[#111722] border border-[#2A3445] space-y-3">
            <h4 className="text-xs font-bold text-[#F5F7FA] uppercase tracking-wider flex items-center gap-1.5">
              <Bookmark className="w-4 h-4 text-[#F5C542]" />
              Participation Tracking Status
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['bookmarked', 'active', 'completed', 'claimed'] as ParticipationStatus[]).map((st) => {
                const isActive = (userTracking?.status || 'bookmarked') === st;
                return (
                  <button
                    key={st}
                    onClick={() => onUpdateStatus(airdrop.id, st, personalNotes)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize border transition ${
                      isActive
                        ? 'bg-[#F5C542] text-[#0B0E14] border-[#F5C542] font-bold shadow-md shadow-[#F5C542]/20'
                        : 'bg-[#171E2B] text-[#A4ADBC] border-[#2A3445] hover:border-[#2A3445]/80 hover:text-[#F5F7FA]'
                    }`}
                  >
                    {st === 'active' ? 'Active Farming' : st}
                  </button>
                );
              })}
            </div>

            {/* Personal Notes */}
            <div className="pt-2">
              <label className="block text-[11px] font-medium text-[#A4ADBC] mb-1">
                Personal Notes &amp; Reminders
              </label>
              <textarea
                rows={2}
                value={personalNotes}
                onChange={(e) => setPersonalNotes(e.target.value)}
                onBlur={handleNotesBlur}
                placeholder="e.g. Completed week 1 tasks. Need to swap on testnet DEX next Tuesday."
                className="w-full px-3 py-2 bg-[#1D2635] border border-[#2A3445] rounded-xl text-xs text-[#F5F7FA] placeholder-[#707B8D] focus:outline-none focus:border-[#F5C542] resize-none"
              />
              {savingNotes && (
                <div className="text-[10px] text-[#F5C542] mt-1">Saving notes...</div>
              )}
            </div>

            {/* Claimed Reward Section */}
            {userTracking?.claimedReward ? (
              <div className="p-3 rounded-2xl bg-[#31C48D]/15 border border-[#31C48D]/30 flex items-center justify-between text-xs">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-medium text-[#31C48D]">Claimed Reward Logged</span>
                  <div className="text-sm font-bold text-[#F5F7FA]">
                    {userTracking.claimedReward.tokenAmount} ${userTracking.claimedReward.tokenSymbol}
                    <span className="text-[#31C48D] ml-1.5 font-normal">
                      (~${userTracking.claimedReward.estimatedValueUsd} USD)
                    </span>
                  </div>
                  <div className="text-[10px] text-[#A4ADBC]">
                    Claimed on {new Date(userTracking.claimedReward.claimedAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  onClick={() => onOpenRecordReward(airdrop)}
                  className="px-3 py-1.5 rounded-xl bg-[#31C48D]/20 hover:bg-[#31C48D]/30 text-[#31C48D] font-bold text-xs border border-[#31C48D]/40 transition"
                >
                  Edit Claim
                </button>
              </div>
            ) : (
              <div className="pt-1 flex items-center justify-between">
                <span className="text-xs text-[#A4ADBC]">Received tokens from this opportunity?</span>
                <button
                  onClick={() => onOpenRecordReward(airdrop)}
                  className="px-3 py-1.5 rounded-xl bg-[#F5C542]/15 hover:bg-[#F5C542]/25 text-[#F5C542] font-bold text-xs border border-[#F5C542]/40 flex items-center gap-1.5 transition"
                >
                  <Gift className="w-3.5 h-3.5" />
                  Record Claimed Reward
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-[#111722] border-t border-[#2A3445] flex items-center justify-between">
          <span className="text-[11px] text-[#707B8D]">
            Airdrop qualification is speculative and never guaranteed.
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#1D2635] hover:bg-[#2A3445] text-[#F5F7FA] font-medium text-xs transition"
          >
            Close Details
          </button>
        </div>
      </div>
    </div>
  );
};
