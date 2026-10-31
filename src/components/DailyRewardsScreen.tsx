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
      <div className="sticky top-0 z-20 bg-[#232325]/85 backdrop-blur-xl pb-3 pt-1 border-b border-[#3F3F42] flex items-center justify-between">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-semibold text-[#FFC107] hover:text-[#E5AC00] transition-colors py-1 px-1 rounded-lg"
        >
          <ChevronLeft className="w-4 h-4 text-[#FFC107]" />
          <span>Profile</span>
        </button>

        <div className="text-center">
          <div className="text-sm font-bold text-[#F5F7FA] flex items-center gap-1.5 justify-center">
            <Sparkles className="w-3.5 h-3.5 text-[#FFC107]" />
            <span>Daily Check-in & Diamonds</span>
          </div>
          <div className="text-[11px] text-[#A4ADBC]">
            Server UTC: {summary?.todayServerDate || new Date().toISOString().split('T')[0]}
          </div>
        </div>

        <button
          onClick={fetchSummary}
          disabled={loading}
          className="p-1.5 text-[#A4ADBC] hover:text-[#F5F7FA] transition-colors"
          title="Refresh Rewards"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#FFC107]' : ''}`} />
        </button>
      </div>

      {/* Diamonds Balance & Streak Banner with Dark Gold Glassmorphism */}
      <div className="bg-[#2C2C2E] border border-[#3F3F42] p-5 rounded-2xl shadow-xl shadow-black/30 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-36 h-36 bg-[#FFC107]/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex items-center justify-between relative z-10">
          <div>
            <div className="text-[11px] font-semibold text-[#FFC107] uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#FFC107]" />
              <span>Virtual Diamonds Wallet</span>
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl sm:text-4xl font-extrabold font-mono text-[#FFC107] tracking-tight tabular-nums">
                {summary ? summary.diamondBalance.toLocaleString() : '---'}
              </span>
              <span className="text-xs font-bold text-[#FFC107] flex items-center gap-1">
                💎 Diamonds
              </span>
            </div>
            <div className="text-xs text-[#A4ADBC] mt-1 flex items-center gap-2">
              <span>Earned today: <strong className="text-[#31C48D]">+{summary?.todayEarnedDiamonds || 0}</strong></span>
              <span>·</span>
              <span>1 Claim / UTC Day</span>
            </div>
          </div>

          {/* Streak Pill */}
          <div className="text-right">
            <div className="inline-flex items-center gap-1.5 bg-[#FFC107]/10 border border-[#FFC107]/30 px-3 py-1.5 rounded-xl shadow-sm">
              <Flame className="w-4 h-4 text-[#FFC107] fill-[#FFC107]/20" />
              <div>
                <div className="text-xs font-bold font-mono text-[#FFC107] leading-none tabular-nums">
                  {summary?.currentStreak || 0} Days
                </div>
                <div className="text-[9px] text-[#A4ADBC] font-medium mt-0.5">Streak</div>
              </div>
            </div>
            <div className="text-[11px] text-[#707B8D] mt-1.5 font-mono">
              Longest: {summary?.longestStreak || 0}d
            </div>
          </div>
        </div>

        {/* Legal Disclaimer */}
        <div className="mt-4 pt-3 border-t border-[#3F3F42]/70 text-[11px] text-[#A4ADBC] flex items-start gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#63A7F5] shrink-0 mt-0.5" />
          <span>
            Diamonds are virtual in-app points, not cryptocurrency or fiat, and hold no monetary cash value.
          </span>
        </div>
      </div>

      {/* Gold Reward Celebration Animation Box */}
      {claimCelebration?.show && (
        <div className="p-5 bg-gradient-to-r from-[#FFC107]/15 via-[#FFC107]/25 to-[#FFC107]/15 border-2 border-[#FFC107] rounded-2xl text-center space-y-2 shadow-2xl shadow-[#FFC107]/20 animate-in zoom-in-95 duration-200">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#FFC107]/20 border-2 border-[#FFC107] flex items-center justify-center text-[#FFC107]">
            <Sparkles className="w-7 h-7 text-[#FFC107] animate-spin" />
          </div>
          <div className="text-base font-extrabold text-[#F5F7FA]">Daily Reward Claimed!</div>
          <div className="text-sm text-[#FFC107] font-bold font-mono tabular-nums">
            +{claimCelebration.amount} Virtual Diamonds Credited
          </div>
          {claimCelebration.bonus > 0 && (
            <div className="text-xs text-[#1A1A1A] font-bold bg-[#FFC107] py-1 px-3 rounded-lg inline-block shadow-sm">
              🔥 Streak Bonus: +{claimCelebration.bonus} Extra Diamonds!
            </div>
          )}
          <p className="text-xs text-[#A4ADBC] max-w-xs mx-auto leading-relaxed">
            {claimCelebration.message} Come back tomorrow after 00:00 UTC for Day {claimCelebration.streak + 1}!
          </p>
          <button
            onClick={() => setClaimCelebration(null)}
            className="mt-2 px-5 py-2 text-xs font-bold bg-[#FFC107] hover:bg-[#E5AC00] active:bg-[#E5AC00] text-[#1A1A1A] rounded-xl transition-all shadow-md shadow-[#FFC107]/30"
          >
            Collect Diamonds
          </button>
        </div>
      )}

      {/* Alert Messages */}
      {errorMessage && (
        <div className="p-3.5 bg-[#F16C75]/10 border border-[#F16C75]/30 rounded-xl text-xs text-[#F16C75] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#F16C75] shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && !claimCelebration?.show && (
        <div className="p-3.5 bg-[#31C48D]/10 border border-[#31C48D]/30 rounded-xl text-xs text-[#31C48D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#31C48D] shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Glass Sub-Navigation Tabs */}
      <div className="flex bg-[#232325]/85 backdrop-blur-md p-1 rounded-2xl border border-[#3F3F42]">
        <button
          onClick={() => setActiveSubTab('checkin')}
          className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeSubTab === 'checkin'
              ? 'bg-[#FFC107] text-[#1A1A1A] font-bold shadow-md shadow-[#FFC107]/20'
              : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
          }`}
        >
          Daily Check-in
        </button>
        <button
          onClick={() => setActiveSubTab('tasks')}
          className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all relative ${
            activeSubTab === 'tasks'
              ? 'bg-[#FFC107] text-[#1A1A1A] font-bold shadow-md shadow-[#FFC107]/20'
              : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
          }`}
        >
          <span>Daily Tasks</span>
          {tasksReadyToClaimCount > 0 && (
            <span className="ml-1.5 px-1.5 py-0.2 bg-[#FFC107] text-[#1A1A1A] text-[10px] font-black rounded-full">
              {tasksReadyToClaimCount}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveSubTab('quiz')}
          className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeSubTab === 'quiz'
              ? 'bg-[#FFC107] text-[#1A1A1A] font-bold shadow-md shadow-[#FFC107]/20'
              : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
          }`}
        >
          Micro-Quiz
        </button>
        <button
          onClick={() => setActiveSubTab('ledger')}
          className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeSubTab === 'ledger'
              ? 'bg-[#FFC107] text-[#1A1A1A] font-bold shadow-md shadow-[#FFC107]/20'
              : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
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
              <div className="w-full py-4 bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl text-center space-y-1 shadow-md">
                <div className="text-xs font-bold text-[#31C48D] flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Today's Check-in Claimed!</span>
                </div>
                <p className="text-[12px] text-[#A4ADBC]">
                  Your {summary?.currentStreak || 1}-day streak is secured. Next claim unlocks tomorrow at 00:00 UTC.
                </p>
              </div>
            ) : (
              <button
                onClick={handleCheckInClaim}
                disabled={claiming}
                className="w-full py-3.5 bg-[#FFC107] hover:bg-[#E5AC00] active:bg-[#E5AC00] text-[#1A1A1A] font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 transition-all shadow-xl shadow-[#FFC107]/25 active:scale-[0.98] disabled:opacity-50"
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
          <div className="bg-[#2C2C2E] p-4 sm:p-5 rounded-2xl border border-[#3F3F42] space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F5F7FA] uppercase tracking-wider flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#FFC107]" />
                7-Day Streak Calendar
              </span>
              <span className="text-xs text-[#A4ADBC]">
                Next: <strong className="text-[#FFC107]">+{summary?.nextRewardAmount} 💎</strong>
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
                        ? 'bg-[#31C48D]/10 border-[#31C48D]/40 text-[#31C48D]'
                        : isCurrent
                        ? 'bg-[#FFC107]/15 border-[#FFC107] shadow-lg shadow-[#FFC107]/20 text-[#FFC107]'
                        : 'bg-[#363639] border-[#3F3F42] text-[#707B8D]'
                    }`}
                  >
                    <span className="text-[10px] font-semibold">{day.label}</span>
                    <div className="my-1.5 flex items-center justify-center">
                      {isCompleted ? (
                        <CheckCircle2 className="w-4 h-4 text-[#31C48D]" />
                      ) : day.isBonusMilestone ? (
                        <Award className="w-4 h-4 text-[#FFC107]" />
                      ) : (
                        <span className="text-sm">💎</span>
                      )}
                    </div>
                    <span className={`text-[10px] font-mono font-bold tabular-nums ${day.isBonusMilestone ? 'text-[#FFC107]' : ''}`}>
                      +{day.rewardDiamonds}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="text-[11px] text-[#A4ADBC] flex items-center justify-between pt-2 border-t border-[#3F3F42]">
              <span className="text-[#FFC107] font-medium">Day 3: +15 Bonus · Day 7: +50 Bonus Diamonds</span>
              <span className="text-[#707B8D] font-mono">Server: {summary?.todayServerDate} UTC</span>
            </div>
          </div>

          {/* Streak Bonus Rules Box */}
          <div className="p-4 bg-[#2C2C2E] rounded-2xl border border-[#3F3F42] text-xs text-[#A4ADBC] space-y-2">
            <div className="font-semibold text-[#F5F7FA] flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#FFC107]" />
              <span>Streak Bonus Rules & Missed Days Policy</span>
            </div>
            <ul className="list-disc list-inside space-y-1.5 text-[12px] text-[#A4ADBC] pl-1">
              <li>
                <strong className="text-[#F5F7FA]">Daily Base:</strong> Awarded 10 virtual diamonds once per UTC calendar day.
              </li>
              <li>
                <strong className="text-[#FFC107]">3-Day Streak Bonus:</strong> Unlocks +15 Bonus Diamonds (25 💎 total on Day 3).
              </li>
              <li>
                <strong className="text-[#FFC107]">7-Day Streak Bonus:</strong> Unlocks +50 Bonus Diamonds (60 💎 total on Day 7 milestone).
              </li>
              <li>
                <strong className="text-[#F5F7FA]">Missed Day Rule:</strong> If you miss a full UTC calendar day (00:00 to 23:59 UTC), your streak resets back to Day 1.
              </li>
              <li>
                <strong className="text-[#F5F7FA]">Anti-Spam Verification:</strong> Server-side timestamps prevent duplicate claims or balance tampering.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* ----------------- SUBTAB 2: DAILY TASKS ----------------- */}
      {activeSubTab === 'tasks' && (
        <div className="space-y-3">
          <div className="text-xs text-[#A4ADBC] px-1">
            Complete daily crypto tasks to earn virtual diamonds. Tasks reset daily at 00:00 UTC.
          </div>

          {summary?.tasks.map(task => (
            <div
              key={task.id}
              className={`p-4 rounded-2xl border transition-all ${
                task.isClaimed
                  ? 'bg-[#2C2C2E]/50 border-[#3F3F42]/60 opacity-60'
                  : task.isCompleted
                  ? 'bg-[#2C2C2E] border-[#FFC107]/40 shadow-sm'
                  : 'bg-[#2C2C2E] border-[#3F3F42]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#F5F7FA]">{task.title}</span>
                    <span className="text-[10px] font-mono font-bold text-[#FFC107] bg-[#FFC107]/10 border border-[#FFC107]/30 px-1.5 py-0.2 rounded-lg tabular-nums">
                      +{task.rewardDiamonds} 💎
                    </span>
                  </div>
                  <p className="text-[12px] text-[#A4ADBC] leading-relaxed">{task.description}</p>
                </div>

                <div>
                  {task.isClaimed ? (
                    <span className="text-[10px] font-bold text-[#31C48D] bg-[#31C48D]/10 border border-[#31C48D]/30 px-2.5 py-1 rounded-lg flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Claimed
                    </span>
                  ) : task.isCompleted ? (
                    <button
                      onClick={() => handleClaimTask(task.id)}
                      disabled={claiming}
                      className="px-3.5 py-1.5 bg-[#FFC107] hover:bg-[#E5AC00] text-[#1A1A1A] font-bold text-xs rounded-xl shadow-md shadow-[#FFC107]/20 transition-all"
                    >
                      Claim 💎
                    </button>
                  ) : (
                    <button
                      onClick={() => handleTriggerTaskAction(task)}
                      className="px-3.5 py-1.5 bg-[#363639] hover:bg-[#3F3F42] text-[#F5F7FA] font-medium text-xs rounded-xl border border-[#3F3F42] transition-all"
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
          <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl p-5 space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F5F7FA] flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[#FFC107]" />
                Crypto Arbitrage Knowledge Check
              </span>
              <span className="text-[10px] font-mono font-bold text-[#FFC107] bg-[#FFC107]/10 border border-[#FFC107]/30 px-2 py-0.5 rounded-lg tabular-nums">
                Reward: +20 💎
              </span>
            </div>

            <p className="text-xs text-[#F5F7FA] leading-relaxed">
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
                      ? 'bg-[#FFC107]/10 border-[#FFC107] text-[#FFC107] font-medium'
                      : 'bg-[#363639] border-[#3F3F42] hover:border-[#3F3F42] text-[#A4ADBC]'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 text-[9px] ${
                    selectedQuizOption === option.id ? 'border-[#FFC107] bg-[#FFC107] text-[#1A1A1A] font-bold' : 'border-[#707B8D]'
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
                  ? 'bg-[#31C48D]/10 border-[#31C48D]/30 text-[#31C48D]'
                  : 'bg-[#F16C75]/10 border-[#F16C75]/30 text-[#F16C75]'
              }`}>
                <div className="font-bold flex items-center gap-1.5">
                  {quizFeedback.success ? <CheckCircle2 className="w-4 h-4 text-[#31C48D]" /> : <AlertCircle className="w-4 h-4 text-[#F16C75]" />}
                  <span>{quizFeedback.message}</span>
                </div>
                <p className="text-[11px] text-[#A4ADBC] leading-relaxed">
                  {quizFeedback.explanation}
                </p>
              </div>
            )}

            {!quizFeedback?.success && (
              <button
                onClick={handleQuizSubmit}
                disabled={!selectedQuizOption || quizSubmitting}
                className="w-full py-2.5 bg-[#FFC107] hover:bg-[#E5AC00] active:bg-[#E5AC00] disabled:opacity-50 text-[#1A1A1A] font-bold text-xs rounded-xl transition-all shadow-md shadow-[#FFC107]/20"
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
          <div className="flex items-center justify-between text-xs text-[#A4ADBC] px-1">
            <span>Authoritative Balance History</span>
            <span className="font-mono text-[#FFC107] tabular-nums">{summary?.recentTransactions.length || 0} Transactions</span>
          </div>

          <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl divide-y divide-[#3F3F42] overflow-hidden text-xs shadow-md">
            {summary?.recentTransactions.map(tx => (
              <div key={tx.id} className="p-3.5 flex items-center justify-between hover:bg-[#363639]/60 transition-colors">
                <div className="space-y-0.5">
                  <div className="text-[#F5F7FA] font-medium">{tx.description}</div>
                  <div className="text-[11px] text-[#707B8D] font-mono">
                    {new Date(tx.timestamp).toLocaleString()}
                  </div>
                </div>

                <div className="font-mono font-bold text-[#FFC107] flex items-center gap-1 tabular-nums">
                  <span>+{tx.amount}</span>
                  <span className="text-[10px]">💎</span>
                </div>
              </div>
            ))}

            {(!summary?.recentTransactions || summary.recentTransactions.length === 0) && (
              <div className="p-8 text-center text-[#707B8D] text-xs">
                No transactions recorded yet. Check in above to earn your first diamonds!
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
