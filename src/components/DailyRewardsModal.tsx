import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Flame,
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  ShieldCheck,
  AlertCircle,
  Award,
  RefreshCw,
} from 'lucide-react';
import {
  UserRewardsSummary,
  DailyTask,
  DailyTaskId,
} from '../types';

interface DailyRewardsModalProps {
  isOpen: boolean;
  onClose: () => void;
  token?: string;
  onNavigateTab?: (tab: string) => void;
  onOpenCalculator?: () => void;
}

export const DailyRewardsModal: React.FC<DailyRewardsModalProps> = ({
  isOpen,
  onClose,
  token,
  onNavigateTab,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'checkin' | 'tasks' | 'ledger' | 'quiz'>('checkin');
  const [summary, setSummary] = useState<UserRewardsSummary | null>(null);
  const [, setLoading] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimCelebration, setClaimCelebration] = useState<{
    show: boolean;
    amount: number;
    streak: number;
    message: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Quiz state
  const [quizQuestion, setQuizQuestion] = useState<{
    id: string;
    question: string;
    options: Array<{ id: string; label: string }>;
  } | null>(null);
  const [selectedQuizOption, setSelectedQuizOption] = useState<string | null>(null);
  const [quizSubmitting, setQuizSubmitting] = useState(false);
  const [quizFeedback, setQuizFeedback] = useState<{
    success: boolean;
    message: string;
    explanation: string;
  } | null>(null);

  // Fetch rewards summary
  const fetchSummary = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/rewards/status', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setSummary(data.summary);
      } else {
        const err = await res.json();
        setErrorMessage(err.error || 'Failed to load rewards data.');
      }
    } catch {
      setErrorMessage('Network connection error while fetching rewards.');
    } finally {
      setLoading(false);
    }
  };

  // Fetch quiz question
  const fetchQuiz = async () => {
    try {
      const res = await fetch('/api/rewards/quiz');
      if (res.ok) {
        const data = await res.json();
        setQuizQuestion(data);
      }
    } catch (err) {
      console.error('Failed to fetch daily quiz:', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchSummary();
      fetchQuiz();
      setClaimCelebration(null);
      setErrorMessage(null);
      setSuccessMessage(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Handle Daily Check-in Claim
  const handleCheckInClaim = async () => {
    setClaiming(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/rewards/check-in', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSummary(data.summary);
        setClaimCelebration({
          show: true,
          amount: data.diamondsAwarded,
          streak: data.newStreak,
          message: data.message,
        });
      } else {
        setErrorMessage(data.error || 'Check-in claim failed.');
      }
    } catch {
      setErrorMessage('Network failure during check-in.');
    } finally {
      setClaiming(false);
    }
  };

  // Handle Complete Task Action
  const handleTriggerTaskAction = async (task: DailyTask) => {
    if (task.targetTab && onNavigateTab) {
      try {
        await fetch(`/api/rewards/tasks/${task.id}/complete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
      } catch (e) {
        console.error(e);
      }
      onClose();
      onNavigateTab(task.targetTab);
      return;
    }

    if (task.id === 'task_arbitrage_quiz') {
      setActiveSubTab('quiz');
      return;
    }

    try {
      const res = await fetch(`/api/rewards/tasks/${task.id}/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        fetchSummary();
        setSuccessMessage(`Task "${task.title}" verified! Ready to claim.`);
        setTimeout(() => setSuccessMessage(null), 3000);
      }
    } catch {
      setErrorMessage('Failed to record task progress.');
    }
  };

  // Handle Claim Task Reward
  const handleClaimTask = async (taskId: DailyTaskId) => {
    setClaiming(true);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/rewards/tasks/${taskId}/claim`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSummary(data.summary);
        setSuccessMessage(`+${data.diamondsAwarded} Diamonds claimed!`);
        setTimeout(() => setSuccessMessage(null), 3000);
      } else {
        setErrorMessage(data.error || 'Task claim failed.');
      }
    } catch {
      setErrorMessage('Network error during task claim.');
    } finally {
      setClaiming(false);
    }
  };

  // Handle Quiz Submission
  const handleQuizSubmit = async () => {
    if (!selectedQuizOption || !quizQuestion) return;
    setQuizSubmitting(true);
    setQuizFeedback(null);

    try {
      const res = await fetch('/api/rewards/quiz/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          questionId: quizQuestion.id,
          selectedOptionId: selectedQuizOption,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setQuizFeedback({
          success: data.isCorrect,
          message: data.message,
          explanation: data.explanation,
        });
        if (data.summary) {
          setSummary(data.summary);
        }
      } else {
        setErrorMessage(data.error || 'Quiz submission failed.');
      }
    } catch {
      setErrorMessage('Connection error submitting quiz.');
    } finally {
      setQuizSubmitting(false);
    }
  };

  const tasksReadyToClaimCount =
    summary?.tasks.filter(t => t.isCompleted && !t.isClaimed).length || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0B0E14]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#171E2B] border border-[#2A3445] rounded-3xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl shadow-black/80 overflow-hidden text-[#F5F7FA]">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-[#2A3445] flex items-center justify-between sticky top-0 bg-[#171E2B]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#F5C542]/15 border border-[#F5C542]/30 flex items-center justify-center text-[#F5C542]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F5F7FA]">Daily Check-in &amp; Diamonds</h2>
              <p className="text-xs text-[#A4ADBC]">Claim daily rewards, streaks &amp; promotional tasks</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#1D2635] hover:bg-[#2A3445] flex items-center justify-center text-[#A4ADBC] hover:text-[#F5F7FA] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Modal Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Diamonds Balance & Streak Banner */}
          <div className="bg-[#111722] p-4 sm:p-5 rounded-3xl border border-[#2A3445] shadow-lg relative overflow-hidden">
            <div className="flex items-center justify-between relative z-10">
              <div>
                <div className="text-[11px] font-bold text-[#A4ADBC] uppercase tracking-wider flex items-center gap-1.5">
                  <span>Virtual Diamonds Wallet</span>
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl sm:text-4xl font-extrabold font-mono text-[#F5C542] tracking-tight tabular-nums">
                    {summary ? summary.diamondBalance.toLocaleString() : '---'}
                  </span>
                  <span className="text-xs font-bold text-[#F5C542] flex items-center gap-1">
                    💎 Diamonds
                  </span>
                </div>
                <div className="text-xs text-[#A4ADBC] mt-1 flex items-center gap-2">
                  <span>Earned today: <strong className="text-[#31C48D]">+{summary?.todayEarnedDiamonds || 0}</strong></span>
                  <span>·</span>
                  <span>UTC Server Day</span>
                </div>
              </div>

              {/* Streak Pill */}
              <div className="text-right">
                <div className="inline-flex items-center gap-1.5 bg-[#F5C542]/15 border border-[#F5C542]/30 px-3 py-1.5 rounded-2xl">
                  <Flame className="w-4 h-4 text-[#F5C542] fill-[#F5C542]/20" />
                  <div>
                    <div className="text-xs font-bold font-mono text-[#F5C542] leading-none tabular-nums">
                      {summary?.currentStreak || 0} Days
                    </div>
                    <div className="text-[9px] text-[#A4ADBC] font-medium">Streak</div>
                  </div>
                </div>
                <div className="text-[10px] text-[#707B8D] mt-1.5 font-mono">
                  Best: {summary?.longestStreak || 0} days
                </div>
              </div>
            </div>

            {/* Legal Virtual Token Disclaimer */}
            <div className="mt-3.5 pt-3 border-t border-[#2A3445] text-[10px] text-[#707B8D] flex items-start gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#F5C542] shrink-0 mt-0.5" />
              <span>
                Diamonds are virtual in-app points, not cryptocurrency or fiat, and hold no monetary cash value.
              </span>
            </div>
          </div>

          {/* Feedback & Alert Messages */}
          {errorMessage && (
            <div className="p-3 bg-[#F16C75]/10 border border-[#F16C75]/30 rounded-2xl text-xs text-[#F16C75] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#F16C75] shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-[#31C48D]/15 border border-[#31C48D]/30 rounded-2xl text-xs text-[#31C48D] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#31C48D] shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Claim Celebration Modal / Banner */}
          {claimCelebration?.show && (
            <div className="p-4 bg-[#F5C542]/15 border border-[#F5C542]/40 rounded-2xl text-center space-y-2 animate-in zoom-in-95 duration-200">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#F5C542]/20 border border-[#F5C542]/40 flex items-center justify-center text-[#F5C542]">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="text-sm font-bold text-[#F5F7FA]">Daily Reward Claimed!</div>
              <div className="text-xs text-[#F5C542] font-semibold">
                +{claimCelebration.amount} Diamonds Added to your Wallet
              </div>
              <p className="text-[11px] text-[#A4ADBC]">
                {claimCelebration.message} Come back tomorrow after 00:00 UTC for Day {claimCelebration.streak + 1}!
              </p>
              <button
                onClick={() => setClaimCelebration(null)}
                className="mt-1 px-4 py-1 text-xs font-bold bg-[#F5C542] text-[#0B0E14] rounded-xl hover:bg-[#DDAE2E] transition-colors"
              >
                Awesome
              </button>
            </div>
          )}

          {/* Sub Navigation Tabs */}
          <div className="flex bg-[#0B0E14] p-1 rounded-2xl border border-[#2A3445]">
            <button
              onClick={() => setActiveSubTab('checkin')}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                activeSubTab === 'checkin'
                  ? 'bg-[#F5C542] text-[#0B0E14] shadow-md'
                  : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
              }`}
            >
              Daily Check-in
            </button>
            <button
              onClick={() => setActiveSubTab('tasks')}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all relative ${
                activeSubTab === 'tasks'
                  ? 'bg-[#F5C542] text-[#0B0E14] shadow-md'
                  : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
              }`}
            >
              <span>Daily Tasks</span>
              {tasksReadyToClaimCount > 0 && (
                <span className="ml-1.5 px-1.5 py-0.2 bg-[#F16C75] text-[#F5F7FA] text-[10px] font-black rounded-full">
                  {tasksReadyToClaimCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveSubTab('quiz')}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                activeSubTab === 'quiz'
                  ? 'bg-[#F5C542] text-[#0B0E14] shadow-md'
                  : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
              }`}
            >
              Micro-Quiz
            </button>
            <button
              onClick={() => setActiveSubTab('ledger')}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                activeSubTab === 'ledger'
                  ? 'bg-[#F5C542] text-[#0B0E14] shadow-md'
                  : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
              }`}
            >
              Wallet Ledger
            </button>
          </div>

          {/* ----------------- SUBTAB 1: DAILY CHECK-IN ----------------- */}
          {activeSubTab === 'checkin' && (
            <div className="space-y-4">
              {/* 7-Day Visual Calendar Track */}
              <div className="bg-[#111722] p-4 rounded-3xl border border-[#2A3445] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#F5F7FA] uppercase tracking-wider flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-[#F5C542]" />
                    7-Day Streak Calendar
                  </span>
                  <span className="text-xs text-[#A4ADBC]">
                    Next Reward: <strong className="text-[#F5C542]">+{summary?.nextRewardAmount} 💎</strong>
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1.5 sm:gap-2 pt-1">
                  {summary?.streakCalendar.map(day => {
                    const isCompleted = day.status === 'completed';
                    const isCurrent = day.status === 'current';
                    return (
                      <div
                        key={day.dayNumber}
                        className={`flex flex-col items-center justify-between p-2 rounded-2xl border text-center transition-all ${
                          isCompleted
                            ? 'bg-[#31C48D]/15 border-[#31C48D]/40 text-[#31C48D]'
                            : isCurrent
                            ? 'bg-[#F5C542]/15 border-[#F5C542] shadow-md shadow-[#F5C542]/20 ring-1 ring-[#F5C542] text-[#F5C542]'
                            : 'bg-[#171E2B] border-[#2A3445] text-[#707B8D] opacity-60'
                        }`}
                      >
                        <span className="text-[10px] font-bold">{day.label}</span>
                        <div className="my-1.5 flex items-center justify-center">
                          {isCompleted ? (
                            <CheckCircle2 className="w-5 h-5 text-[#31C48D] fill-[#31C48D]/20" />
                          ) : day.isBonusMilestone ? (
                            <Award className="w-5 h-5 text-[#F5C542]" />
                          ) : (
                            <span className="text-base">💎</span>
                          )}
                        </div>
                        <span className={`text-[10px] font-mono font-bold tabular-nums ${day.isBonusMilestone ? 'text-[#F5C542] font-extrabold' : ''}`}>
                          +{day.rewardDiamonds}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="text-[11px] text-[#A4ADBC] flex items-center justify-between pt-1 border-t border-[#2A3445]">
                  <span className="text-[#F5C542] font-medium">Day 3: +15 Bonus · Day 7: +50 Bonus Diamonds!</span>
                  <span className="text-[#707B8D] font-mono">Server: {summary?.todayServerDate} UTC</span>
                </div>
              </div>

              {/* Action Button */}
              <div>
                {summary?.todayClaimed ? (
                  <div className="w-full py-3 bg-[#111722] border border-[#2A3445] rounded-2xl text-center space-y-1">
                    <div className="text-xs font-bold text-[#31C48D] flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Today&apos;s Check-in Claimed!</span>
                    </div>
                    <p className="text-[11px] text-[#A4ADBC]">
                      Streak is active. Next check-in unlocks tomorrow at 00:00 UTC.
                    </p>
                  </div>
                ) : (
                  <button
                    onClick={handleCheckInClaim}
                    disabled={claiming}
                    className="w-full py-3.5 bg-[#F5C542] hover:bg-[#DDAE2E] text-[#0B0E14] font-bold text-sm rounded-2xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-[#F5C542]/20 disabled:opacity-50"
                  >
                    {claiming ? (
                      <RefreshCw className="w-4 h-4 animate-spin text-[#0B0E14]" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {claiming ? 'Processing Check-in...' : `Claim Today's Reward (+${summary?.todayRewardAmount || 10} Diamonds)`}
                    </span>
                  </button>
                )}
              </div>

              {/* Missed Day Streak Rule Box */}
              <div className="p-3.5 bg-[#111722] rounded-2xl border border-[#2A3445] text-xs text-[#A4ADBC] space-y-1.5">
                <div className="font-bold text-[#F5F7FA] flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#F5C542]" />
                  <span>Streak Rules &amp; Bonus Tiers</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-[#A4ADBC] pl-1">
                  <li>Check in once every calendar day (10 Base Diamonds, 1 claim per UTC day).</li>
                  <li>3-Day Streak: Unlocks +15 Bonus Diamonds (25 💎 total reward).</li>
                  <li>7-Day Streak: Unlocks +50 Bonus Diamonds (60 💎 milestone reward).</li>
                  <li>Missing a full calendar day resets your consecutive streak back to Day 1.</li>
                </ul>
              </div>
            </div>
          )}

          {/* ----------------- SUBTAB 2: DAILY TASKS ----------------- */}
          {activeSubTab === 'tasks' && (
            <div className="space-y-3">
              <div className="text-xs text-[#A4ADBC]">
                Complete daily platform activities to earn extra diamonds. Verified server-side.
              </div>

              <div className="space-y-2.5">
                {summary?.tasks.map(task => {
                  const isClaimed = task.isClaimed;
                  const isReady = task.isCompleted && !task.isClaimed;

                  return (
                    <div
                      key={task.id}
                      className={`p-3.5 rounded-2xl border transition-all ${
                        isClaimed
                          ? 'bg-[#111722]/60 border-[#2A3445]/60 opacity-70'
                          : isReady
                          ? 'bg-[#111722] border-[#F5C542]/50 shadow-md shadow-[#F5C542]/10'
                          : 'bg-[#111722] border-[#2A3445]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#F5F7FA]">{task.title}</span>
                            <span className="text-[10px] font-bold font-mono text-[#F5C542] bg-[#F5C542]/10 border border-[#F5C542]/30 px-2 py-0.5 rounded-full tabular-nums">
                              +{task.rewardDiamonds} 💎
                            </span>
                          </div>
                          <p className="text-[11px] text-[#A4ADBC]">{task.description}</p>
                        </div>

                        {/* Status / Claim Button */}
                        <div className="shrink-0">
                          {isClaimed ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#31C48D] bg-[#31C48D]/15 px-2.5 py-1 rounded-xl">
                              <CheckCircle2 className="w-3 h-3" />
                              Claimed
                            </span>
                          ) : isReady ? (
                            <button
                              onClick={() => handleClaimTask(task.id)}
                              disabled={claiming}
                              className="px-3 py-1.5 bg-[#31C48D] hover:bg-[#31C48D]/90 text-[#0B0E14] text-xs font-bold rounded-xl transition-all shadow-md shadow-[#31C48D]/20"
                            >
                              Claim +{task.rewardDiamonds}
                            </button>
                          ) : (
                            <button
                              onClick={() => handleTriggerTaskAction(task)}
                              className="px-3 py-1.5 bg-[#1D2635] hover:bg-[#2A3445] text-[#F5F7FA] text-xs font-semibold rounded-xl transition-colors flex items-center gap-1"
                            >
                              <span>{task.actionLabel}</span>
                              <ChevronRight className="w-3 h-3 text-[#A4ADBC]" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ----------------- SUBTAB 3: MICRO-QUIZ ----------------- */}
          {activeSubTab === 'quiz' && (
            <div className="space-y-4">
              <div className="bg-[#111722] p-4 rounded-3xl border border-[#2A3445] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#F5F7FA] uppercase tracking-wider flex items-center gap-1.5">
                    <HelpCircle className="w-4 h-4 text-[#F5C542]" />
                    Today’s Arbitrage Knowledge Check
                  </span>
                  <span className="text-[10px] font-bold font-mono text-[#F5C542] bg-[#F5C542]/10 border border-[#F5C542]/30 px-2 py-0.5 rounded-full">
                    +20 💎 Reward
                  </span>
                </div>

                {quizQuestion && (
                  <div className="space-y-3 pt-1">
                    <p className="text-xs font-semibold text-[#F5F7FA] leading-relaxed">
                      {quizQuestion.question}
                    </p>

                    <div className="space-y-2">
                      {quizQuestion.options.map(opt => {
                        const isSelected = selectedQuizOption === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() => setSelectedQuizOption(opt.id)}
                            className={`w-full p-3 rounded-2xl border text-left text-xs transition-all flex items-start gap-2.5 ${
                              isSelected
                                ? 'bg-[#F5C542]/15 border-[#F5C542] text-[#F5F7FA]'
                                : 'bg-[#171E2B] border-[#2A3445] text-[#A4ADBC] hover:border-[#2A3445]/80'
                            }`}
                          >
                            <span className={`w-4 h-4 mt-0.5 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected ? 'border-[#F5C542] bg-[#F5C542]' : 'border-[#707B8D]'
                            }`}>
                              {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#0B0E14]" />}
                            </span>
                            <span className="leading-snug">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      onClick={handleQuizSubmit}
                      disabled={!selectedQuizOption || quizSubmitting}
                      className="w-full py-2.5 bg-[#F5C542] hover:bg-[#DDAE2E] text-[#0B0E14] font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 shadow-md shadow-[#F5C542]/20"
                    >
                      {quizSubmitting ? 'Verifying Answer...' : 'Submit Answer'}
                    </button>
                  </div>
                )}

                {quizFeedback && (
                  <div className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
                    quizFeedback.success
                      ? 'bg-[#31C48D]/15 border-[#31C48D]/30 text-[#31C48D]'
                      : 'bg-[#F16C75]/15 border-[#F16C75]/30 text-[#F16C75]'
                  }`}>
                    <div className="font-bold flex items-center gap-1.5">
                      {quizFeedback.success ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                      <span>{quizFeedback.message}</span>
                    </div>
                    <p className="text-[11px] text-[#A4ADBC] leading-relaxed mt-1">
                      {quizFeedback.explanation}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ----------------- SUBTAB 4: WALLET LEDGER ----------------- */}
          {activeSubTab === 'ledger' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#A4ADBC]">
                <span>Immutable Transaction History</span>
                <span className="font-mono text-[#F5C542] font-bold">Total Balance: {summary?.diamondBalance} 💎</span>
              </div>

              <div className="bg-[#111722] rounded-2xl border border-[#2A3445] divide-y divide-[#2A3445] max-h-72 overflow-y-auto">
                {summary?.recentTransactions && summary.recentTransactions.length > 0 ? (
                  summary.recentTransactions.map(tx => (
                    <div key={tx.id} className="p-3 flex items-center justify-between text-xs">
                      <div className="space-y-0.5">
                        <div className="text-[#F5F7FA] font-semibold flex items-center gap-1.5">
                          <span>{tx.description}</span>
                        </div>
                        <div className="text-[10px] text-[#707B8D] font-mono">
                          {new Date(tx.timestamp).toLocaleString()} · ID: {tx.id.substring(0, 16)}...
                        </div>
                      </div>
                      <span className="text-xs font-mono font-bold text-[#31C48D] bg-[#31C48D]/15 border border-[#31C48D]/30 px-2 py-0.5 rounded-lg shrink-0 tabular-nums">
                        +{tx.amount} 💎
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="p-6 text-center text-xs text-[#707B8D]">
                    No transactions yet. Complete daily check-ins to build your balance!
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
