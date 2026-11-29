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
          <span className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-[color:var(--color-positive)]/15 text-[color:var(--color-positive-text)] border border-[color:var(--color-positive)]/30 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[color:var(--color-positive-text)]" />
            CONFIRMED AIRDROP
          </span>
        );
      case 'speculative':
        return (
          <span className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-[color:var(--color-warning)]/15 text-[color:var(--color-warning-text)] border border-[color:var(--color-warning)]/30 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-[color:var(--color-warning-text)]" />
            SPECULATIVE • NO TOKEN PROMISED
          </span>
        );
      case 'points_program':
        return (
          <span className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-[color:var(--color-info)]/15 text-[color:var(--color-info-text)] border border-[color:var(--color-info)]/30 flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-[color:var(--color-info-text)]" />
            POINTS &amp; WAVES PROGRAM
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-[color:var(--color-elevated-surface)] text-[color:var(--color-secondary-text)] border border-[color:var(--color-border)]">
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[color:var(--color-main-bg)]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl shadow-[color:var(--color-shadow-strong)] overflow-hidden text-[color:var(--color-primary-text)]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[color:var(--color-border)] flex items-start justify-between gap-4 sticky top-0 bg-[color:var(--color-card-surface)]/95 backdrop-blur-md z-10">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {getRewardBadge(airdrop.rewardStatus)}
              <span className="text-xs px-2 py-0.5 rounded-lg bg-[color:var(--color-elevated-surface)] text-[color:var(--color-secondary-text)] border border-[color:var(--color-border)] font-mono">
                {airdrop.network}
              </span>
              {airdrop.isExpiringSoon && (
                <span className="text-xs px-2 py-0.5 rounded-lg bg-[color:var(--color-negative)]/15 text-[color:var(--color-negative-text)] border border-[color:var(--color-negative)]/30 font-semibold animate-pulse">
                  Expiring Soon
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-bold text-[color:var(--color-primary-text)] tracking-tight">
                {airdrop.name}
              </h2>
              {airdrop.symbol && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[color:var(--color-gold)]/10 text-[color:var(--color-gold-text)] border border-[color:var(--color-gold)]/30 font-mono">
                  ${airdrop.symbol}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Score Pill */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] text-right">
              <div>
                <div className="text-[10px] text-[color:var(--color-secondary-text)] font-medium uppercase tracking-wider">Score</div>
                <div className="text-lg font-black text-[color:var(--color-gold-text)] leading-tight font-mono tabular-nums">
                  {airdrop.score}<span className="text-xs text-[color:var(--color-disabled-text)] font-normal">/100</span>
                </div>
              </div>
            </div>
            <button aria-label="Close"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] flex items-center justify-center text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Scroll Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 text-sm">
          {/* Security & Anti-Phishing Warning Notice */}
          <div className="p-3.5 rounded-2xl bg-[color:var(--color-warning)]/10 border border-[color:var(--color-warning)]/20 flex items-start gap-3 text-xs text-[color:var(--color-warning-text)]">
            <ShieldAlert className="w-4 h-4 text-[color:var(--color-warning-text)] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-[color:var(--color-warning-text)]">
                Official Links Verified • Never Share Seed Phrases
              </p>
              <p className="text-[color:var(--color-secondary-text)] leading-relaxed">
                All external URLs below link exclusively to official foundations and verified campaign portals. Never enter seed phrases, never sign unfamiliar Permit2 contracts, and always use a burner wallet for testnet activities.
              </p>
            </div>
            <button
              onClick={onOpenSecurityGuide}
              className="ml-auto shrink-0 px-2.5 py-1 rounded-xl bg-[color:var(--color-warning)]/20 hover:bg-[color:var(--color-warning)]/30 text-[color:var(--color-warning-text)] font-medium text-[11px] transition"
            >
              Security Guide
            </button>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)]">
              <div className="text-[11px] text-[color:var(--color-secondary-text)] mb-0.5">Capital Cost</div>
              <div className="text-xs font-semibold text-[color:var(--color-primary-text)]">{airdrop.costEstimateLabel}</div>
            </div>
            <div className="p-3 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)]">
              <div className="text-[11px] text-[color:var(--color-secondary-text)] mb-0.5">Risk Level</div>
              <div className={`text-xs font-semibold capitalize ${
                airdrop.riskLevel === 'low' ? 'text-[color:var(--color-positive-text)]' : airdrop.riskLevel === 'medium' ? 'text-[color:var(--color-warning-text)]' : 'text-[color:var(--color-negative-text)]'
              }`}>
                {airdrop.riskLevel} Risk
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)]">
              <div className="text-[11px] text-[color:var(--color-secondary-text)] mb-0.5">Estimated Effort</div>
              <div className="text-xs font-semibold text-[color:var(--color-primary-text)] capitalize">{airdrop.estimatedEffort} Effort</div>
            </div>
            <div className="p-3 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)]">
              <div className="text-[11px] text-[color:var(--color-secondary-text)] mb-0.5">Deadline / Phase</div>
              <div className="text-xs font-semibold text-[color:var(--color-primary-text)] truncate">{airdrop.deadline}</div>
            </div>
          </div>

          {/* Official Research & Verified Links */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[color:var(--color-secondary-text)]">
              <span className="font-semibold text-[color:var(--color-primary-text)] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[color:var(--color-positive-text)]" />
                Verified Research Links (Last checked: {airdrop.lastVerifiedAt})
              </span>
              <span className="text-[11px] text-[color:var(--color-disabled-text)] truncate max-w-[200px]">
                Src: {airdrop.verificationSource}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {airdrop.campaignUrl && (
                <a
                  href={airdrop.campaignUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[color:var(--color-gold)]/15 hover:bg-[color:var(--color-gold)]/25 border border-[color:var(--color-gold)]/40 text-[color:var(--color-gold-text)] text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Official Campaign / Faucet
                  <ExternalLink className="w-3 h-3 ml-0.5 text-[color:var(--color-gold-text)]" />
                </a>
              )}
              {airdrop.websiteUrl && (
                <a
                  href={airdrop.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] border border-[color:var(--color-border)] text-[color:var(--color-primary-text)] text-xs font-medium flex items-center gap-1.5 transition"
                >
                  Website
                  <ExternalLink className="w-3 h-3 text-[color:var(--color-secondary-text)]" />
                </a>
              )}
              {airdrop.docsUrl && (
                <a
                  href={airdrop.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] border border-[color:var(--color-border)] text-[color:var(--color-primary-text)] text-xs font-medium flex items-center gap-1.5 transition"
                >
                  Documentation
                  <ExternalLink className="w-3 h-3 text-[color:var(--color-secondary-text)]" />
                </a>
              )}
              {airdrop.twitterHandle && (
                <a
                  href={`https://x.com/${airdrop.twitterHandle.replace('@', '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] border border-[color:var(--color-border)] text-[color:var(--color-primary-text)] text-xs font-medium flex items-center gap-1.5 transition"
                >
                  X ({airdrop.twitterHandle})
                  <ExternalLink className="w-3 h-3 text-[color:var(--color-secondary-text)]" />
                </a>
              )}
              {airdrop.discordUrl && (
                <a
                  href={airdrop.discordUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] border border-[color:var(--color-border)] text-[color:var(--color-primary-text)] text-xs font-medium flex items-center gap-1.5 transition"
                >
                  Discord
                  <ExternalLink className="w-3 h-3 text-[color:var(--color-secondary-text)]" />
                </a>
              )}
            </div>
          </div>

          {/* Transparent Score Breakdown Dropdown */}
          <div className="rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] overflow-hidden">
            <button
              onClick={() => setShowScoreDetails(!showScoreDetails)}
              className="w-full p-3.5 flex items-center justify-between text-left text-xs font-semibold text-[color:var(--color-primary-text)] hover:bg-[color:var(--color-elevated-surface)] transition"
            >
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                <span>Opportunity Score Breakdown ({airdrop.score}/100)</span>
              </div>
              <div className="flex items-center gap-1 text-[color:var(--color-secondary-text)]">
                <span>{showScoreDetails ? 'Hide Rationale' : 'View Breakdown'}</span>
                {showScoreDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </div>
            </button>

            {showScoreDetails && (
              <div className="p-4 border-t border-[color:var(--color-border)] space-y-3 bg-[color:var(--color-main-bg)] text-xs">
                <p className="text-[color:var(--color-secondary-text)] leading-relaxed italic">
                  &quot;{airdrop.scoreBreakdown.rationale}&quot;
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                  <div className="p-2.5 rounded-xl bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)]">
                    <div className="text-[10px] text-[color:var(--color-secondary-text)]">VC / Pedigree</div>
                    <div className="text-sm font-bold text-[color:var(--color-gold-text)] font-mono tabular-nums">
                      {airdrop.scoreBreakdown.credibility}<span className="text-[10px] text-[color:var(--color-disabled-text)]">/35</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)]">
                    <div className="text-[10px] text-[color:var(--color-secondary-text)]">Ecosystem TVL</div>
                    <div className="text-sm font-bold text-[color:var(--color-gold-text)] font-mono tabular-nums">
                      {airdrop.scoreBreakdown.ecosystem}<span className="text-[10px] text-[color:var(--color-disabled-text)]">/25</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)]">
                    <div className="text-[10px] text-[color:var(--color-secondary-text)]">Accessibility</div>
                    <div className="text-sm font-bold text-[color:var(--color-gold-text)] font-mono tabular-nums">
                      {airdrop.scoreBreakdown.accessibility}<span className="text-[10px] text-[color:var(--color-disabled-text)]">/20</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)]">
                    <div className="text-[10px] text-[color:var(--color-secondary-text)]">Task Clarity</div>
                    <div className="text-sm font-bold text-[color:var(--color-gold-text)] font-mono tabular-nums">
                      {airdrop.scoreBreakdown.clarity}<span className="text-[10px] text-[color:var(--color-disabled-text)]">/20</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)]">
                    <div className="text-[10px] text-[color:var(--color-secondary-text)]">Risk Penalty</div>
                    <div className="text-sm font-bold text-[color:var(--color-negative-text)] font-mono tabular-nums">
                      {airdrop.scoreBreakdown.riskPenalty}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Analysis & Backers */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[color:var(--color-primary-text)] uppercase tracking-wider">Project Analysis</h4>
            <p className="text-xs text-[color:var(--color-secondary-text)] leading-relaxed">
              {airdrop.detailedAnalysis}
            </p>
            {airdrop.backers && airdrop.backers.length > 0 && (
              <div className="pt-2 flex flex-wrap items-center gap-1.5 text-xs text-[color:var(--color-secondary-text)]">
                <span className="font-medium text-[color:var(--color-primary-text)]">Venture Backing:</span>
                {airdrop.fundingAmountUsd && (
                  <span className="px-2 py-0.5 rounded-lg bg-[color:var(--color-positive)]/15 text-[color:var(--color-positive-text)] font-semibold border border-[color:var(--color-positive)]/30">
                    {airdrop.fundingAmountUsd}
                  </span>
                )}
                {airdrop.backers.map((backer, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded-lg bg-[color:var(--color-secondary-bg)] text-[color:var(--color-secondary-text)] border border-[color:var(--color-border)]">
                    {backer}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Step-by-Step Task Checklist */}
          <div className="p-4 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-[color:var(--color-primary-text)] uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[color:var(--color-positive-text)]" />
                  Required Tasks &amp; Participation Checklist
                </h4>
                <p className="text-[11px] text-[color:var(--color-secondary-text)]">
                  {completedCount} of {totalTasks} tasks completed ({progressPercent}%)
                </p>
              </div>

              {/* Progress Bar */}
              <div className="w-24 sm:w-32 bg-[color:var(--color-elevated-surface)] h-2 rounded-full overflow-hidden">
                <div
                  className="bg-[color:var(--color-positive)] h-full transition-all duration-300"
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
                        ? 'bg-[color:var(--color-positive)]/10 border-[color:var(--color-positive)]/30 text-[color:var(--color-primary-text)]'
                        : 'bg-[color:var(--color-card-surface)] border-[color:var(--color-border)] text-[color:var(--color-secondary-text)] hover:border-[color:var(--color-border)]/80'
                    }`}
                  >
                    <button
                      onClick={() => onToggleTask(airdrop.id, task.id)}
                      className={`mt-0.5 shrink-0 rounded-lg p-1 transition ${
                        isDone
                          ? 'bg-[color:var(--color-positive)] text-[color:var(--color-on-gold)]'
                          : 'bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] text-transparent hover:text-[color:var(--color-disabled-text)]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>

                    <div className="flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-semibold ${isDone ? 'line-through text-[color:var(--color-disabled-text)]' : 'text-[color:var(--color-primary-text)]'}`}>
                          {task.title}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {task.isMandatory && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[color:var(--color-negative)]/15 text-[color:var(--color-negative-text)] border border-[color:var(--color-negative)]/30">
                              Required
                            </span>
                          )}
                          <span className="text-[10px] text-[color:var(--color-secondary-text)] font-mono">
                            ~{task.estimatedMinutes}m
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-[color:var(--color-secondary-text)] leading-normal">
                        {task.description}
                      </p>

                      {task.directUrl && (
                        <div className="pt-1">
                          <a
                            href={task.directUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[color:var(--color-gold-text)] hover:text-[color:var(--color-gold-text)] hover:underline font-bold"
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
          <div className="p-4 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] space-y-3">
            <h4 className="text-xs font-bold text-[color:var(--color-primary-text)] uppercase tracking-wider flex items-center gap-1.5">
              <Bookmark className="w-4 h-4 text-[color:var(--color-gold-text)]" />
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
                        ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] border-[color:var(--color-gold)] font-bold shadow-md shadow-[color:var(--color-gold)]/20'
                        : 'bg-[color:var(--color-card-surface)] text-[color:var(--color-secondary-text)] border-[color:var(--color-border)] hover:border-[color:var(--color-border)]/80 hover:text-[color:var(--color-primary-text)]'
                    }`}
                  >
                    {st === 'active' ? 'Active Farming' : st}
                  </button>
                );
              })}
            </div>

            {/* Personal Notes */}
            <div className="pt-2">
              <label className="block text-[11px] font-medium text-[color:var(--color-secondary-text)] mb-1">
                Personal Notes &amp; Reminders
              </label>
              <textarea
                rows={2}
                value={personalNotes}
                onChange={(e) => setPersonalNotes(e.target.value)}
                onBlur={handleNotesBlur}
                placeholder="e.g. Completed week 1 tasks. Need to swap on testnet DEX next Tuesday."
                className="w-full px-3 py-2 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl text-xs text-[color:var(--color-primary-text)] placeholder-[color:var(--color-disabled-text)] focus:outline-none focus:border-[color:var(--color-gold)] resize-none"
              />
              {savingNotes && (
                <div className="text-[10px] text-[color:var(--color-gold-text)] mt-1">Saving notes...</div>
              )}
            </div>

            {/* Claimed Reward Section */}
            {userTracking?.claimedReward ? (
              <div className="p-3 rounded-2xl bg-[color:var(--color-positive)]/15 border border-[color:var(--color-positive)]/30 flex items-center justify-between text-xs">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-medium text-[color:var(--color-positive-text)]">Claimed Reward Logged</span>
                  <div className="text-sm font-bold text-[color:var(--color-primary-text)]">
                    {userTracking.claimedReward.tokenAmount} ${userTracking.claimedReward.tokenSymbol}
                    <span className="text-[color:var(--color-positive-text)] ml-1.5 font-normal">
                      (~${userTracking.claimedReward.estimatedValueUsd} USD)
                    </span>
                  </div>
                  <div className="text-[10px] text-[color:var(--color-secondary-text)]">
                    Claimed on {new Date(userTracking.claimedReward.claimedAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  onClick={() => onOpenRecordReward(airdrop)}
                  className="px-3 py-1.5 rounded-xl bg-[color:var(--color-positive)]/20 hover:bg-[color:var(--color-positive)]/30 text-[color:var(--color-positive-text)] font-bold text-xs border border-[color:var(--color-positive)]/40 transition"
                >
                  Edit Claim
                </button>
              </div>
            ) : (
              <div className="pt-1 flex items-center justify-between">
                <span className="text-xs text-[color:var(--color-secondary-text)]">Received tokens from this opportunity?</span>
                <button
                  onClick={() => onOpenRecordReward(airdrop)}
                  className="px-3 py-1.5 rounded-xl bg-[color:var(--color-gold)]/15 hover:bg-[color:var(--color-gold)]/25 text-[color:var(--color-gold-text)] font-bold text-xs border border-[color:var(--color-gold)]/40 flex items-center gap-1.5 transition"
                >
                  <Gift className="w-3.5 h-3.5" />
                  Record Claimed Reward
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-[color:var(--color-secondary-bg)] border-t border-[color:var(--color-border)] flex items-center justify-between">
          <span className="text-[11px] text-[color:var(--color-disabled-text)]">
            Airdrop qualification is speculative and never guaranteed.
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] text-[color:var(--color-primary-text)] font-medium text-xs transition"
          >
            Close Details
          </button>
        </div>
      </div>
    </div>
  );
};
