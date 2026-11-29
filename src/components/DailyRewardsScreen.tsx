import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  Sparkles,
  Flame,
  CheckCircle2,
  Clock,
  HelpCircle,
  History,
  ShieldCheck,
  AlertCircle,
  Award,
  RefreshCw,
} from 'lucide-react';
import {
  UserRewardsSummary,
  DiamondTransaction,
  DailyTask,
  DailyTaskId,
} from '../types';

interface DailyRewardsScreenProps {
  token?: string;
  onBack: () => void;
  onNavigateToTab?: (tab: string) => void;
  onOpenAirdrops?: () => void;
  onOpenCalculator?: () => void;
}

export const DailyRewardsScreen: React.FC<DailyRewardsScreenProps> = ({
  token,
  onBack,
  onNavigateToTab,
  onOpenAirdrops,
  onOpenCalculator,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'checkin' | 'tasks' | 'ledger' | 'quiz'>('checkin');
  const [summary, setSummary] = useState<UserRewardsSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimCelebration, setClaimCelebration] = useState<{
    show: boolean;
    amount: number;
    streak: number;
    bonus: number;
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

  const fetchQuiz = async () => {
    try {
      const res = await fetch('/api/rewards/quiz');
      if (res.ok) {
        const data = await res.json();
        setQuizQuestion(data);
      }
    } catch (err) {
      console.error('Quiz fetch failed:', err);
    }
  };

  useEffect(() => {
    fetchSummary();
    fetchQuiz();
  }, [token]);

  // Handle Daily Check-in Claim
  const handleCheckInClaim = async () => {
    if (claiming) return;
    setClaiming(true);
    setErrorMessage(null);
    setSuccessMessage(null);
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
          bonus: data.streakBonus || 0,
          message: data.message,
        });
        setSuccessMessage(`Claim successful! +${data.diamondsAwarded} Diamonds credited.`);
      } else {
        setErrorMessage(data.error || 'Failed to claim daily check-in.');
      }
    } catch {
      setErrorMessage('Network failure during claim request.');
    } finally {
      setClaiming(false);
    }
  };

  // Handle Trigger Task Action
  const handleTriggerTaskAction = async (task: DailyTask) => {
    if (task.id === 'task_arbitrage_quiz') {
      setActiveSubTab('quiz');
      return;
    }

    if (task.id === 'task_visit_airdrops' && onOpenAirdrops) {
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
      onOpenAirdrops();
      return;
    }

    if (task.id === 'task_calc_arbitrage' && onOpenCalculator) {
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
      onOpenCalculator();
      return;
    }

    if (task.targetTab && onNavigateToTab) {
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
      onNavigateToTab(task.targetTab);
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
        setSuccessMessage(data.message);
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        setErrorMessage(data.error || 'Failed to claim task reward.');
      }
    } catch {
      setErrorMessage('Network failure during task claim.');
    } finally {
      setClaiming(false);
    }
  };

  // Handle Quiz Submission
  const handleQuizSubmit = async () => {
    if (!selectedQuizOption) return;
    setQuizSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/rewards/quiz/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ selectedOptionId: selectedQuizOption }),
      });

      const data = await res.json();
      setQuizFeedback(data);
      if (data.success) {
        fetchSummary();
      }
    } catch {
      setErrorMessage('Error submitting quiz response.');
    } finally {
      setQuizSubmitting(false);
    }
  };

  const tasksReadyToClaimCount = summary?.tasks.filter(t => t.isCompleted && !t.isClaimed).length || 0;

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Sticky Glass Back Header */}
      <div className="sticky top-0 z-20 bg-[color:var(--color-secondary-bg)]/85 backdrop-blur-xl pb-3 pt-1 border-b border-[color:var(--color-border)] flex items-center justify-between">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-semibold text-[color:var(--color-gold-text)] hover:text-[color:var(--color-gold-text)] transition-colors py-1 px-1 rounded-lg"
        >
          <ChevronLeft className="w-4 h-4 text-[color:var(--color-gold-text)]" />
          <span>Profile</span>
        </button>

        <div className="text-center">
          <div className="text-sm font-bold text-[color:var(--color-primary-text)] flex items-center gap-1.5 justify-center">
            <Sparkles className="w-3.5 h-3.5 text-[color:var(--color-gold-text)]" />
            <span>Daily Check-in & Diamonds</span>
          </div>
          <div className="text-[11px] text-[color:var(--color-secondary-text)]">
            Server UTC: {summary?.todayServerDate || new Date().toISOString().split('T')[0]}
          </div>
        </div>

        <button aria-label="Refresh Rewards"
          onClick={fetchSummary}
          disabled={loading}
          className="p-1.5 text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] transition-colors"
          title="Refresh Rewards"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[color:var(--color-gold-text)]' : ''}`} />
        </button>
      </div>

      {/* Diamonds Balance & Streak Banner with Dark Gold Glassmorphism */}
      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] p-5 rounded-2xl shadow-xl shadow-[color:var(--color-shadow-soft)] relative overflow-hidden">
        <div className="absolute top-0 right-0 w-36 h-36 bg-[color:var(--color-gold)]/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex items-center justify-between relative z-10">
          <div>
            <div className="text-[11px] font-semibold text-[color:var(--color-gold-text)] uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[color:var(--color-gold-text)]" />
              <span>Virtual Diamonds Wallet</span>
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl sm:text-4xl font-extrabold font-mono text-[color:var(--color-gold-text)] tracking-tight tabular-nums">
                {summary ? summary.diamondBalance.toLocaleString() : '---'}
              </span>
              <span className="text-xs font-bold text-[color:var(--color-gold-text)] flex items-center gap-1">
                💎 Diamonds
              </span>
            </div>
            <div className="text-xs text-[color:var(--color-secondary-text)] mt-1 flex items-center gap-2">
              <span>Earned today: <strong className="text-[color:var(--color-positive-text)]">+{summary?.todayEarnedDiamonds || 0}</strong></span>
              <span>·</span>
              <span>1 Claim / UTC Day</span>
            </div>
          </div>

          {/* Streak Pill */}
          <div className="text-right">
            <div className="inline-flex items-center gap-1.5 bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/30 px-3 py-1.5 rounded-xl shadow-sm">
              <Flame className="w-4 h-4 text-[color:var(--color-gold-text)] fill-[color:var(--color-gold)]/20" />
              <div>
                <div className="text-xs font-bold font-mono text-[color:var(--color-gold-text)] leading-none tabular-nums">
                  {summary?.currentStreak || 0} Days
                </div>
                <div className="text-[9px] text-[color:var(--color-secondary-text)] font-medium mt-0.5">Streak</div>
              </div>
            </div>
            <div className="text-[11px] text-[color:var(--color-disabled-text)] mt-1.5 font-mono">
              Longest: {summary?.longestStreak || 0}d
            </div>
          </div>
        </div>

        {/* Legal Disclaimer */}
        <div className="mt-4 pt-3 border-t border-[color:var(--color-border)]/70 text-[11px] text-[color:var(--color-secondary-text)] flex items-start gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[color:var(--color-info-text)] shrink-0 mt-0.5" />
          <span>
            Diamonds are virtual in-app points, not cryptocurrency or fiat, and hold no monetary cash value.
          </span>
        </div>
      </div>

      {/* Gold Reward Celebration Animation Box */}
      {claimCelebration?.show && (
        <div className="p-5 bg-gradient-to-r from-[color:var(--color-gold)]/15 via-[color:var(--color-gold)]/25 to-[color:var(--color-gold)]/15 border-2 border-[color:var(--color-gold)] rounded-2xl text-center space-y-2 shadow-2xl shadow-[color:var(--color-gold)]/20 animate-in zoom-in-95 duration-200">
          <div className="w-14 h-14 mx-auto rounded-full bg-[color:var(--color-gold)]/20 border-2 border-[color:var(--color-gold)] flex items-center justify-center text-[color:var(--color-gold-text)]">
            <Sparkles className="w-7 h-7 text-[color:var(--color-gold-text)] animate-spin" />
          </div>
          <div className="text-base font-extrabold text-[color:var(--color-primary-text)]">Daily Reward Claimed!</div>
          <div className="text-sm text-[color:var(--color-gold-text)] font-bold font-mono tabular-nums">
            +{claimCelebration.amount} Virtual Diamonds Credited
          </div>
          {claimCelebration.bonus > 0 && (
            <div className="text-xs text-[color:var(--color-on-gold)] font-bold bg-[color:var(--color-gold)] py-1 px-3 rounded-lg inline-block shadow-sm">
              🔥 Streak Bonus: +{claimCelebration.bonus} Extra Diamonds!
            </div>
          )}
          <p className="text-xs text-[color:var(--color-secondary-text)] max-w-xs mx-auto leading-relaxed">
            {claimCelebration.message} Come back tomorrow after 00:00 UTC for Day {claimCelebration.streak + 1}!
          </p>
          <button
            onClick={() => setClaimCelebration(null)}
            className="mt-2 px-5 py-2 text-xs font-bold bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] active:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] rounded-xl transition-all shadow-md shadow-[color:var(--color-gold)]/30"
          >
            Collect Diamonds
          </button>
        </div>
      )}

      {/* Alert Messages */}
      {errorMessage && (
        <div className="p-3.5 bg-[color:var(--color-negative)]/10 border border-[color:var(--color-negative)]/30 rounded-xl text-xs text-[color:var(--color-negative-text)] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[color:var(--color-negative-text)] shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && !claimCelebration?.show && (
        <div className="p-3.5 bg-[color:var(--color-positive)]/10 border border-[color:var(--color-positive)]/30 rounded-xl text-xs text-[color:var(--color-positive-text)] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[color:var(--color-positive-text)] shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Glass Sub-Navigation Tabs */}
      <div className="flex bg-[color:var(--color-secondary-bg)]/85 backdrop-blur-md p-1 rounded-2xl border border-[color:var(--color-border)]">
        <button
          onClick={() => setActiveSubTab('checkin')}
          className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeSubTab === 'checkin'
              ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold shadow-md shadow-[color:var(--color-gold)]/20'
              : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
          }`}
        >
          Daily Check-in
        </button>
        <button
          onClick={() => setActiveSubTab('tasks')}
          className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all relative ${
            activeSubTab === 'tasks'
              ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold shadow-md shadow-[color:var(--color-gold)]/20'
              : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
          }`}
        >
          <span>Daily Tasks</span>
          {tasksReadyToClaimCount > 0 && (
            <span className="ml-1.5 px-1.5 py-0.2 bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] text-[10px] font-black rounded-full">
              {tasksReadyToClaimCount}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveSubTab('quiz')}
          className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeSubTab === 'quiz'
              ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold shadow-md shadow-[color:var(--color-gold)]/20'
              : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
          }`}
        >
          Micro-Quiz
        </button>
        <button
          onClick={() => setActiveSubTab('ledger')}
          className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeSubTab === 'ledger'
              ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold shadow-md shadow-[color:var(--color-gold)]/20'
              : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
          }`}
        >
          Wallet Ledger
        </button>
      </div>

      {/* ----------------- SUBTAB 1: DAILY CHECK-IN ----------------- */}
      {activeSubTab === 'checkin' && (
        <div className="space-y-4">
          {/* Prominent Gold Claim Button */}
          <div>
            {summary?.todayClaimed ? (
              <div className="w-full py-4 bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl text-center space-y-1 shadow-md">
                <div className="text-xs font-bold text-[color:var(--color-positive-text)] flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Today's Check-in Claimed!</span>
                </div>
                <p className="text-[12px] text-[color:var(--color-secondary-text)]">
                  Your {summary?.currentStreak || 1}-day streak is secured. Next claim unlocks tomorrow at 00:00 UTC.
                </p>
              </div>
            ) : (
              <button
                onClick={handleCheckInClaim}
                disabled={claiming}
                className="w-full py-3.5 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] active:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 transition-all shadow-xl shadow-[color:var(--color-gold)]/25 active:scale-[0.98] disabled:opacity-50"
              >
                {claiming ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : (
                  <Sparkles className="w-5 h-5" />
                )}
                <span>
                  {claiming
                    ? 'Processing Check-in...'
                    : `Claim Daily Diamonds (+${summary?.todayRewardAmount || 10} 💎)`}
                </span>
              </button>
            )}
          </div>

          {/* 7-Day Visual Streak Track */}
          <div className="bg-[color:var(--color-card-surface)] p-4 sm:p-5 rounded-2xl border border-[color:var(--color-border)] space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[color:var(--color-primary-text)] uppercase tracking-wider flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                7-Day Streak Calendar
              </span>
              <span className="text-xs text-[color:var(--color-secondary-text)]">
                Next: <strong className="text-[color:var(--color-gold-text)]">+{summary?.nextRewardAmount} 💎</strong>
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2 pt-1">
              {summary?.streakCalendar.map(day => {
                const isCompleted = day.status === 'completed';
                const isCurrent = day.status === 'current';
                return (
                  <div
                    key={day.dayNumber}
                    className={`flex flex-col items-center justify-between p-2 rounded-xl border text-center transition-all ${
                      isCompleted
                        ? 'bg-[color:var(--color-positive)]/10 border-[color:var(--color-positive)]/40 text-[color:var(--color-positive-text)]'
                        : isCurrent
                        ? 'bg-[color:var(--color-gold)]/15 border-[color:var(--color-gold)] shadow-lg shadow-[color:var(--color-gold)]/20 text-[color:var(--color-gold-text)]'
                        : 'bg-[color:var(--color-elevated-surface)] border-[color:var(--color-border)] text-[color:var(--color-disabled-text)]'
                    }`}
                  >
                    <span className="text-[10px] font-semibold">{day.label}</span>
                    <div className="my-1.5 flex items-center justify-center">
                      {isCompleted ? (
                        <CheckCircle2 className="w-4 h-4 text-[color:var(--color-positive-text)]" />
                      ) : day.isBonusMilestone ? (
                        <Award className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                      ) : (
                        <span className="text-sm">💎</span>
                      )}
                    </div>
                    <span className={`text-[10px] font-mono font-bold tabular-nums ${day.isBonusMilestone ? 'text-[color:var(--color-gold-text)]' : ''}`}>
                      +{day.rewardDiamonds}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="text-[11px] text-[color:var(--color-secondary-text)] flex items-center justify-between pt-2 border-t border-[color:var(--color-border)]">
              <span className="text-[color:var(--color-gold-text)] font-medium">Day 3: +15 Bonus · Day 7: +50 Bonus Diamonds</span>
              <span className="text-[color:var(--color-disabled-text)] font-mono">Server: {summary?.todayServerDate} UTC</span>
            </div>
          </div>

          {/* Streak Bonus Rules Box */}
          <div className="p-4 bg-[color:var(--color-card-surface)] rounded-2xl border border-[color:var(--color-border)] text-xs text-[color:var(--color-secondary-text)] space-y-2">
            <div className="font-semibold text-[color:var(--color-primary-text)] flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[color:var(--color-gold-text)]" />
              <span>Streak Bonus Rules & Missed Days Policy</span>
            </div>
            <ul className="list-disc list-inside space-y-1.5 text-[12px] text-[color:var(--color-secondary-text)] pl-1">
              <li>
                <strong className="text-[color:var(--color-primary-text)]">Daily Base:</strong> Awarded 10 virtual diamonds once per UTC calendar day.
              </li>
              <li>
                <strong className="text-[color:var(--color-gold-text)]">3-Day Streak Bonus:</strong> Unlocks +15 Bonus Diamonds (25 💎 total on Day 3).
              </li>
              <li>
                <strong className="text-[color:var(--color-gold-text)]">7-Day Streak Bonus:</strong> Unlocks +50 Bonus Diamonds (60 💎 total on Day 7 milestone).
              </li>
              <li>
                <strong className="text-[color:var(--color-primary-text)]">Missed Day Rule:</strong> If you miss a full UTC calendar day (00:00 to 23:59 UTC), your streak resets back to Day 1.
              </li>
              <li>
                <strong className="text-[color:var(--color-primary-text)]">Anti-Spam Verification:</strong> Server-side timestamps prevent duplicate claims or balance tampering.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* ----------------- SUBTAB 2: DAILY TASKS ----------------- */}
      {activeSubTab === 'tasks' && (
        <div className="space-y-3">
          <div className="text-xs text-[color:var(--color-secondary-text)] px-1">
            Complete daily crypto tasks to earn virtual diamonds. Tasks reset daily at 00:00 UTC.
          </div>

          {summary?.tasks.map(task => (
            <div
              key={task.id}
              className={`p-4 rounded-2xl border transition-all ${
                task.isClaimed
                  ? 'bg-[color:var(--color-card-surface)]/50 border-[color:var(--color-border)]/60 opacity-60'
                  : task.isCompleted
                  ? 'bg-[color:var(--color-card-surface)] border-[color:var(--color-gold)]/40 shadow-sm'
                  : 'bg-[color:var(--color-card-surface)] border-[color:var(--color-border)]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[color:var(--color-primary-text)]">{task.title}</span>
                    <span className="text-[10px] font-mono font-bold text-[color:var(--color-gold-text)] bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/30 px-1.5 py-0.2 rounded-lg tabular-nums">
                      +{task.rewardDiamonds} 💎
                    </span>
                  </div>
                  <p className="text-[12px] text-[color:var(--color-secondary-text)] leading-relaxed">{task.description}</p>
                </div>

                <div>
                  {task.isClaimed ? (
                    <span className="text-[10px] font-bold text-[color:var(--color-positive-text)] bg-[color:var(--color-positive)]/10 border border-[color:var(--color-positive)]/30 px-2.5 py-1 rounded-lg flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Claimed
                    </span>
                  ) : task.isCompleted ? (
                    <button
                      onClick={() => handleClaimTask(task.id)}
                      disabled={claiming}
                      className="px-3.5 py-1.5 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold text-xs rounded-xl shadow-md shadow-[color:var(--color-gold)]/20 transition-all"
                    >
                      Claim 💎
                    </button>
                  ) : (
                    <button
                      onClick={() => handleTriggerTaskAction(task)}
                      className="px-3.5 py-1.5 bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] text-[color:var(--color-primary-text)] font-medium text-xs rounded-xl border border-[color:var(--color-border)] transition-all"
                    >
                      {task.actionLabel}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ----------------- SUBTAB 3: MICRO-QUIZ ----------------- */}
      {activeSubTab === 'quiz' && (
        <div className="space-y-4">
          <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl p-5 space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[color:var(--color-primary-text)] flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                Crypto Arbitrage Knowledge Check
              </span>
              <span className="text-[10px] font-mono font-bold text-[color:var(--color-gold-text)] bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/30 px-2 py-0.5 rounded-lg tabular-nums">
                Reward: +20 💎
              </span>
            </div>

            <p className="text-xs text-[color:var(--color-primary-text)] leading-relaxed">
              {quizQuestion?.question || 'Why must a trader account for exchange taker fees and blockchain withdrawal fees before executing an arbitrage transfer?'}
            </p>

            <div className="space-y-2 pt-2">
              {quizQuestion?.options.map(option => (
                <button
                  key={option.id}
                  onClick={() => setSelectedQuizOption(option.id)}
                  disabled={quizFeedback?.success}
                  className={`w-full p-3 rounded-xl border text-left text-xs transition-all flex items-start gap-2.5 ${
                    selectedQuizOption === option.id
                      ? 'bg-[color:var(--color-gold)]/10 border-[color:var(--color-gold)] text-[color:var(--color-gold-text)] font-medium'
                      : 'bg-[color:var(--color-elevated-surface)] border-[color:var(--color-border)] hover:border-[color:var(--color-border)] text-[color:var(--color-secondary-text)]'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 text-[9px] ${
                    selectedQuizOption === option.id ? 'border-[color:var(--color-gold)] bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold' : 'border-[color:var(--color-disabled-text)]'
                  }`}>
                    {selectedQuizOption === option.id ? '✓' : ''}
                  </span>
                  <span>{option.label}</span>
                </button>
              ))}
            </div>

            {quizFeedback && (
              <div className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                quizFeedback.success
                  ? 'bg-[color:var(--color-positive)]/10 border-[color:var(--color-positive)]/30 text-[color:var(--color-positive-text)]'
                  : 'bg-[color:var(--color-negative)]/10 border-[color:var(--color-negative)]/30 text-[color:var(--color-negative-text)]'
              }`}>
                <div className="font-bold flex items-center gap-1.5">
                  {quizFeedback.success ? <CheckCircle2 className="w-4 h-4 text-[color:var(--color-positive-text)]" /> : <AlertCircle className="w-4 h-4 text-[color:var(--color-negative-text)]" />}
                  <span>{quizFeedback.message}</span>
                </div>
                <p className="text-[11px] text-[color:var(--color-secondary-text)] leading-relaxed">
                  {quizFeedback.explanation}
                </p>
              </div>
            )}

            {!quizFeedback?.success && (
              <button
                onClick={handleQuizSubmit}
                disabled={!selectedQuizOption || quizSubmitting}
                className="w-full py-2.5 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] active:bg-[color:var(--color-pressed-gold)] disabled:opacity-50 text-[color:var(--color-on-gold)] font-bold text-xs rounded-xl transition-all shadow-md shadow-[color:var(--color-gold)]/20"
              >
                {quizSubmitting ? 'Checking answer...' : 'Submit Answer'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ----------------- SUBTAB 4: WALLET LEDGER ----------------- */}
      {activeSubTab === 'ledger' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-[color:var(--color-secondary-text)] px-1">
            <span>Authoritative Balance History</span>
            <span className="font-mono text-[color:var(--color-gold-text)] tabular-nums">{summary?.recentTransactions.length || 0} Transactions</span>
          </div>

          <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl divide-y divide-[color:var(--color-border)] overflow-hidden text-xs shadow-md">
            {summary?.recentTransactions.map(tx => (
              <div key={tx.id} className="p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)]/60 transition-colors">
                <div className="space-y-0.5">
                  <div className="text-[color:var(--color-primary-text)] font-medium">{tx.description}</div>
                  <div className="text-[11px] text-[color:var(--color-disabled-text)] font-mono">
                    {new Date(tx.timestamp).toLocaleString()}
                  </div>
                </div>

                <div className="font-mono font-bold text-[color:var(--color-gold-text)] flex items-center gap-1 tabular-nums">
                  <span>+{tx.amount}</span>
                  <span className="text-[10px]">💎</span>
                </div>
              </div>
            ))}

            {(!summary?.recentTransactions || summary.recentTransactions.length === 0) && (
              <div className="p-8 text-center text-[color:var(--color-disabled-text)] text-xs">
                No transactions recorded yet. Check in above to earn your first diamonds!
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
