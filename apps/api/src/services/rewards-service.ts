/**
 * Arbitrage Finder Pro - Daily Rewards & Diamonds Service
 * Authoritative Server-Side Streak Calculation, Wallet Ledger & Task Verification.
 * Diamonds are virtual in-app points with NO cash or cryptocurrency value.
 */

import {
  DiamondTransaction,
  DailyTask,
  DailyTaskId,
  StreakDayInfo,
  UserRewardsSummary,
} from '../../../../packages/shared/src/types.js';
import { registerStateCodec } from './user-state.js';

interface UserRewardRecord {
  userId: string;
  diamondBalance: number;
  currentStreak: number;
  longestStreak: number;
  lastCheckInDate: string | null; // YYYY-MM-DD in UTC
  lastCheckInTimestamp: string | null;
  completedTasksByDate: Map<string, Set<DailyTaskId>>; // dateString -> Set of completed taskIds
  claimedTasksByDate: Map<string, Set<DailyTaskId>>; // dateString -> Set of claimed taskIds
  transactions: DiamondTransaction[];
}

// In-memory store for user reward balances and histories
const userRewardsStore: Map<string, UserRewardRecord> = new Map();

// Streak Milestone rewards table (Base: 10 diamonds daily; Day 3: +15 bonus; Day 7: +50 bonus)
const STREAK_REWARD_TABLE: Record<number, { base: number; bonus: number; total: number }> = {
  1: { base: 10, bonus: 0, total: 10 },
  2: { base: 10, bonus: 5, total: 15 },
  3: { base: 10, bonus: 15, total: 25 }, // 15 bonus diamonds for 3-day streak!
  4: { base: 10, bonus: 20, total: 30 },
  5: { base: 10, bonus: 25, total: 35 },
  6: { base: 10, bonus: 30, total: 40 },
  7: { base: 10, bonus: 50, total: 60 }, // 50 bonus diamonds for 7-day streak!
};

export function getStreakRewardAmount(streakDay: number): { base: number; bonus: number; total: number } {
  const normalizedDay = Math.max(1, streakDay);
  if (normalizedDay <= 7) {
    return STREAK_REWARD_TABLE[normalizedDay];
  }
  // For streaks > 7 days, cycle with a 50 diamond daily reward
  const cycleDay = ((normalizedDay - 1) % 7) + 1;
  return STREAK_REWARD_TABLE[cycleDay] || { base: 10, bonus: 40, total: 50 };
}

// Server-side UTC calendar day helper (YYYY-MM-DD)
export function getServerUtcDate(date: Date = new Date()): string {
  return date.toISOString().split('T')[0];
}

export function getYesterdayUtcDate(date: Date = new Date()): string {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().split('T')[0];
}

// Default standard daily tasks
const STANDARD_DAILY_TASKS: Array<{
  id: DailyTaskId;
  title: string;
  description: string;
  rewardDiamonds: number;
  actionLabel: string;
  targetTab?: string;
  requiresInteraction: boolean;
}> = [
  {
    id: 'task_market_summary',
    title: 'Review Daily Market & Exchange Summary',
    description: 'Inspect live spreads across Binance, Bybit & OKX orderbooks.',
    rewardDiamonds: 15,
    actionLabel: 'View Market',
    targetTab: 'scanner',
    requiresInteraction: false,
  },
  {
    id: 'task_visit_airdrops',
    title: 'Explore Airdrops & Upcoming Waves',
    description: 'Discover curated zero-cost testnets and early opportunities.',
    rewardDiamonds: 15,
    actionLabel: 'Go to Airdrops',
    targetTab: 'airdrops',
    requiresInteraction: false,
  },
  {
    id: 'task_calc_arbitrage',
    title: 'Simulate Arbitrage Spread Calculation',
    description: 'Run the stake and fee calculator with realistic slippage.',
    rewardDiamonds: 25,
    actionLabel: 'Open Calculator',
    targetTab: 'calculator',
    requiresInteraction: false,
  },
  {
    id: 'task_arbitrage_quiz',
    title: 'Daily Arbitrage Knowledge Check',
    description: 'Answer today’s quick micro-quiz on fee breakevens & transfer risks.',
    rewardDiamonds: 20,
    actionLabel: 'Answer Quiz',
    requiresInteraction: true,
  },
];

// Seed or retrieve user record
export function getOrCreateUserRewardRecord(userId: string): UserRewardRecord {
  let record = userRewardsStore.get(userId);
  if (!record) {
    record = {
      userId,
      diamondBalance: 150, // Welcome signup bonus
      currentStreak: 0,
      longestStreak: 0,
      lastCheckInDate: null,
      lastCheckInTimestamp: null,
      completedTasksByDate: new Map(),
      claimedTasksByDate: new Map(),
      transactions: [
        {
          id: `tx_welcome_${userId}_${Date.now()}`,
          userId,
          amount: 150,
          type: 'promotional_bonus',
          description: 'Welcome to Arbitrage Finder Pro Rewards Wallet',
          timestamp: new Date().toISOString(),
          metadata: { welcomeBonus: true },
        },
      ],
    };
    userRewardsStore.set(userId, record);
  }
  return record;
}

/**
 * Returns complete Daily Rewards & Diamonds status for the user
 */
export function getUserRewardsSummary(userId: string, customDate?: Date): UserRewardsSummary {
  const record = getOrCreateUserRewardRecord(userId);
  const now = customDate || new Date();
  const todayUtc = getServerUtcDate(now);
  const yesterdayUtc = getYesterdayUtcDate(now);

  // Check if claimed today
  const todayClaimed = record.lastCheckInDate === todayUtc;

  // Streak status calculation
  let effectiveStreak = record.currentStreak;
  if (!todayClaimed && record.lastCheckInDate !== yesterdayUtc && record.lastCheckInDate !== null) {
    // Missed at least one day: active streak has broken
    effectiveStreak = 0;
  }

  // Next streak day if they claim
  const nextStreakDay = todayClaimed ? effectiveStreak + 1 : (effectiveStreak === 0 ? 1 : effectiveStreak + 1);
  const todayRewardConfig = todayClaimed
    ? getStreakRewardAmount(effectiveStreak)
    : getStreakRewardAmount(effectiveStreak + 1);
  const nextRewardConfig = getStreakRewardAmount(nextStreakDay);

  // Generate 7-day visual calendar streak track
  const streakCalendar: StreakDayInfo[] = [];
  const activeStreakDay = todayClaimed ? effectiveStreak : effectiveStreak + 1;
  const cycleDay = activeStreakDay <= 7 ? activeStreakDay : ((activeStreakDay - 1) % 7) + 1;

  for (let day = 1; day <= 7; day++) {
    const dayConfig = STREAK_REWARD_TABLE[day];
    let status: 'completed' | 'current' | 'upcoming' | 'missed';

    if (day < cycleDay) {
      status = 'completed';
    } else if (day === cycleDay) {
      status = todayClaimed ? 'completed' : 'current';
    } else {
      status = 'upcoming';
    }

    streakCalendar.push({
      dayNumber: day,
      label: `Day ${day}`,
      rewardDiamonds: dayConfig.total,
      isBonusMilestone: day === 3 || day === 7,
      status,
    });
  }

  // Completed & claimed tasks for today
  const completedToday = record.completedTasksByDate.get(todayUtc) || new Set<DailyTaskId>();
  const claimedToday = record.claimedTasksByDate.get(todayUtc) || new Set<DailyTaskId>();

  const tasks: DailyTask[] = STANDARD_DAILY_TASKS.map(t => ({
    id: t.id,
    title: t.title,
    description: t.description,
    rewardDiamonds: t.rewardDiamonds,
    actionLabel: t.actionLabel,
    targetTab: t.targetTab,
    isCompleted: completedToday.has(t.id),
    isClaimed: claimedToday.has(t.id),
    requiresInteraction: t.requiresInteraction,
  }));

  // Diamonds earned today
  const todayTransactions = record.transactions.filter(
    tx => tx.timestamp.startsWith(todayUtc)
  );
  const todayEarnedDiamonds = todayTransactions.reduce((acc, tx) => acc + (tx.amount > 0 ? tx.amount : 0), 0);

  return {
    userId,
    diamondBalance: record.diamondBalance,
    currentStreak: effectiveStreak,
    longestStreak: record.longestStreak,
    lastCheckInDate: record.lastCheckInDate,
    todayServerDate: todayUtc,
    todayClaimed,
    todayEarnedDiamonds,
    todayRewardAmount: todayRewardConfig.total,
    nextRewardAmount: nextRewardConfig.total,
    streakCalendar,
    tasks,
    recentTransactions: [...record.transactions].reverse().slice(0, 20),
    disclaimer:
      'Virtual App Points: Diamonds are non-transferable reward tokens inside Arbitrage Finder Pro. They do not constitute cryptocurrency, money, or digital cash, and have no monetary value.',
  };
}

/**
 * Atomic Claim Daily Check-In
 * Validates UTC calendar boundaries, streak increments, and records transactions.
 */
export function claimDailyCheckIn(
  userId: string,
  customDate?: Date
): {
  success: boolean;
  message: string;
  diamondsAwarded: number;
  streakBonus: number;
  newStreak: number;
  newBalance: number;
  summary: UserRewardsSummary;
} {
  const record = getOrCreateUserRewardRecord(userId);
  const now = customDate || new Date();
  const todayUtc = getServerUtcDate(now);
  const yesterdayUtc = getYesterdayUtcDate(now);

  // 1. Strict Duplicate Check: Only 1 check-in per calendar day
  if (record.lastCheckInDate === todayUtc) {
    throw new Error('Already claimed today. Come back tomorrow after 00:00 UTC!');
  }

  // 2. Consecutive Day Streak Calculation
  let newStreak = 1;
  if (record.lastCheckInDate === yesterdayUtc) {
    // Consecutive check-in!
    newStreak = record.currentStreak + 1;
  } else if (record.lastCheckInDate === null) {
    // First time check-in
    newStreak = 1;
  } else {
    // Missed at least one calendar day (reset rule)
    newStreak = 1;
  }

  // 3. Reward and Streak Bonus Computation
  const rewardInfo = getStreakRewardAmount(newStreak);
  const totalAward = rewardInfo.total;
  const streakBonus = rewardInfo.bonus;

  // 4. Update In-Memory Record atomically
  record.currentStreak = newStreak;
  record.longestStreak = Math.max(record.longestStreak, newStreak);
  record.lastCheckInDate = todayUtc;
  record.lastCheckInTimestamp = now.toISOString();
  record.diamondBalance += totalAward;

  // 5. Ledger Entry
  const txId = `tx_checkin_${userId}_${todayUtc}_${Date.now()}`;
  const transaction: DiamondTransaction = {
    id: txId,
    userId,
    amount: totalAward,
    type: streakBonus > 0 ? 'streak_bonus' : 'check_in',
    description:
      streakBonus > 0
        ? `Day ${newStreak} Check-In (+${rewardInfo.base} Base & +${streakBonus} Streak Bonus)`
        : `Day ${newStreak} Daily Check-In Reward`,
    timestamp: now.toISOString(),
    metadata: {
      streak: newStreak,
      calendarDay: todayUtc,
      base: rewardInfo.base,
      bonus: streakBonus,
    },
  };
  record.transactions.push(transaction);

  return {
    success: true,
    message: `Successfully claimed ${totalAward} Diamonds! Streak is now ${newStreak} ${newStreak === 1 ? 'day' : 'days'}.`,
    diamondsAwarded: totalAward,
    streakBonus,
    newStreak,
    newBalance: record.diamondBalance,
    summary: getUserRewardsSummary(userId, now),
  };
}

/**
 * Complete a Daily Task (Action verification)
 */
export function recordTaskCompletion(
  userId: string,
  taskId: DailyTaskId,
  customDate?: Date
): { success: boolean; isReadyToClaim: boolean; task: DailyTask } {
  const record = getOrCreateUserRewardRecord(userId);
  const now = customDate || new Date();
  const todayUtc = getServerUtcDate(now);

  const taskDef = STANDARD_DAILY_TASKS.find(t => t.id === taskId);
  if (!taskDef) {
    throw new Error(`Unknown task id: ${taskId}`);
  }

  let completedToday = record.completedTasksByDate.get(todayUtc);
  if (!completedToday) {
    completedToday = new Set<DailyTaskId>();
    record.completedTasksByDate.set(todayUtc, completedToday);
  }

  completedToday.add(taskId);

  const claimedToday = record.claimedTasksByDate.get(todayUtc) || new Set<DailyTaskId>();

  return {
    success: true,
    isReadyToClaim: !claimedToday.has(taskId),
    task: {
      id: taskDef.id,
      title: taskDef.title,
      description: taskDef.description,
      rewardDiamonds: taskDef.rewardDiamonds,
      actionLabel: taskDef.actionLabel,
      targetTab: taskDef.targetTab,
      isCompleted: true,
      isClaimed: claimedToday.has(taskId),
      requiresInteraction: taskDef.requiresInteraction,
    },
  };
}

/**
 * Claim diamonds for a completed task
 */
export function claimDailyTaskReward(
  userId: string,
  taskId: DailyTaskId,
  customDate?: Date
): {
  success: boolean;
  message: string;
  diamondsAwarded: number;
  newBalance: number;
  summary: UserRewardsSummary;
} {
  const record = getOrCreateUserRewardRecord(userId);
  const now = customDate || new Date();
  const todayUtc = getServerUtcDate(now);

  const taskDef = STANDARD_DAILY_TASKS.find(t => t.id === taskId);
  if (!taskDef) {
    throw new Error(`Unknown task id: ${taskId}`);
  }

  // Ensure task was actually completed
  let completedToday = record.completedTasksByDate.get(todayUtc);
  if (!completedToday || !completedToday.has(taskId)) {
    throw new Error('Task must be completed before claiming its diamond reward.');
  }

  // Ensure not already claimed today
  let claimedToday = record.claimedTasksByDate.get(todayUtc);
  if (!claimedToday) {
    claimedToday = new Set<DailyTaskId>();
    record.claimedTasksByDate.set(todayUtc, claimedToday);
  }

  if (claimedToday.has(taskId)) {
    throw new Error('Task reward has already been claimed today.');
  }

  // Atomic state update
  claimedToday.add(taskId);
  record.diamondBalance += taskDef.rewardDiamonds;

  const transaction: DiamondTransaction = {
    id: `tx_task_${taskId}_${userId}_${Date.now()}`,
    userId,
    amount: taskDef.rewardDiamonds,
    type: 'task_completion',
    description: `Completed: ${taskDef.title}`,
    timestamp: now.toISOString(),
    metadata: {
      taskId,
      calendarDay: todayUtc,
    },
  };
  record.transactions.push(transaction);

  return {
    success: true,
    message: `Earned +${taskDef.rewardDiamonds} Diamonds for completing "${taskDef.title}"!`,
    diamondsAwarded: taskDef.rewardDiamonds,
    newBalance: record.diamondBalance,
    summary: getUserRewardsSummary(userId, now),
  };
}

/**
 * Micro Quiz Verification Helper
 */
export const DAILY_QUIZ_QUESTION = {
  id: 'crypto_arb_quiz_1',
  question: 'Which of the following determines whether a cross-exchange crypto arbitrage trade is profitable?',
  options: [
    { id: 'opt_a', label: 'Only comparing the buy price with the sell price regardless of fees' },
    { id: 'opt_b', label: 'Gross spread minus (buy fee + network transfer fee + sell fee + slippage impact)' },
    { id: 'opt_c', label: 'Trading exclusively on decentralized exchanges with zero gas fees' },
    { id: 'opt_d', label: 'Assuming transfer confirmations between exchanges are always instantaneous' },
  ],
  correctOptionId: 'opt_b',
  explanation:
    'True arbitrage requires net profitability: Gross price difference must exceed all exchange taker fees, blockchain withdrawal fees, and estimated orderbook slippage.',
};

export function verifyAndCompleteQuiz(
  userId: string,
  selectedOptionId: string
): { success: boolean; message: string; explanation: string } {
  if (selectedOptionId !== DAILY_QUIZ_QUESTION.correctOptionId) {
    return {
      success: false,
      message: 'Incorrect answer. Read the explanation and try again!',
      explanation: DAILY_QUIZ_QUESTION.explanation,
    };
  }

  recordTaskCompletion(userId, 'task_arbitrage_quiz');
  return {
    success: true,
    message: 'Correct! You mastered the net fee formula. Claim your +20 Diamonds reward now!',
    explanation: DAILY_QUIZ_QUESTION.explanation,
  };
}

export function resetTestUserRewards(userId: string) {
  userRewardsStore.delete(userId);
}

/**
 * Testing Helper: Simulate past dates for testing streak logic
 */
export function setTestUserRewardsState(
  userId: string,
  state: {
    diamondBalance?: number;
    currentStreak?: number;
    longestStreak?: number;
    lastCheckInDate?: string | null;
  }
) {
  const record = getOrCreateUserRewardRecord(userId);
  if (state.diamondBalance !== undefined) record.diamondBalance = state.diamondBalance;
  if (state.currentStreak !== undefined) record.currentStreak = state.currentStreak;
  if (state.longestStreak !== undefined) record.longestStreak = state.longestStreak;
  if (state.lastCheckInDate !== undefined) record.lastCheckInDate = state.lastCheckInDate;
  return record;
}

// ---- durable state (see user-state.ts) ----

type SerializedRewards = Omit<UserRewardRecord, 'completedTasksByDate' | 'claimedTasksByDate'> & {
  completedTasksByDate: Record<string, DailyTaskId[]>;
  claimedTasksByDate: Record<string, DailyTaskId[]>;
};

const mapOfSetsToJson = (m: Map<string, Set<DailyTaskId>>): Record<string, DailyTaskId[]> =>
  Object.fromEntries(Array.from(m.entries()).map(([k, v]) => [k, Array.from(v)]));
const jsonToMapOfSets = (o: Record<string, DailyTaskId[]> | undefined): Map<string, Set<DailyTaskId>> =>
  new Map(Object.entries(o || {}).map(([k, v]) => [k, new Set(v)]));

registerStateCodec({
  kind: 'rewards',
  exportState(userId) {
    const r = userRewardsStore.get(userId);
    if (!r) return undefined;
    const out: SerializedRewards = {
      ...r,
      completedTasksByDate: mapOfSetsToJson(r.completedTasksByDate),
      claimedTasksByDate: mapOfSetsToJson(r.claimedTasksByDate),
    };
    return out;
  },
  importState(userId, data) {
    const d = data as SerializedRewards;
    userRewardsStore.set(userId, {
      ...d,
      userId,
      completedTasksByDate: jsonToMapOfSets(d.completedTasksByDate),
      claimedTasksByDate: jsonToMapOfSets(d.claimedTasksByDate),
    });
  },
  clearState(userId) {
    userRewardsStore.delete(userId);
  },
});
