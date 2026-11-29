/**
 * Arbitrage Finder - Shared Types for Cryptocurrency Arbitrage
 * Exclusively for Crypto Spot & Cross-Exchange Arbitrage (50+ Exchanges)
 */

export type CryptoTradingPair =
  | 'BTC/USDT'
  | 'ETH/USDT'
  | 'SOL/USDT'
  | 'XRP/USDT'
  | 'ADA/USDT'
  | 'DOGE/USDT'
  | 'AVAX/USDT'
  | 'BNB/USDT'
  | 'DOT/USDT'
  | 'LINK/USDT'
  | 'SUI/USDT'
  | 'NEAR/USDT';

export interface ExchangeInfo {
  id: string;
  name: string;
  status: 'connected' | 'enabled' | 'available' | 'rate_limited' | 'error';
  isInitialTesting: boolean; // true for Binance, Bybit, OKX
  pingMs?: number;
  makerFeePercent: number; // e.g. 0.10%
  takerFeePercent: number; // e.g. 0.10%
  withdrawalFeeUsd: number; // Estimated average withdrawal fee
  websiteUrl: string;
  supportedPairsCount: number;
}

export interface CryptoExchangeQuote {
  exchangeId: string;
  exchangeName: string;
  bidPrice: number; // Highest price buyers will pay (where you sell)
  askPrice: number; // Lowest price sellers will accept (where you buy)
  bidVolume: number;
  askVolume: number;
  liquidityUsd: number;
  takerFeePercent: number;
  makerFeePercent: number;
  lastUpdated: string;
}

export interface CryptoArbitrageOpportunity {
  id: string;
  pair: string; // e.g., "BTC/USDT"
  baseAsset: string; // "BTC"
  quoteAsset: string; // "USDT"
  buyExchange: {
    id: string;
    name: string;
    askPrice: number;
    liquidityUsd: number;
    takerFeePercent: number;
    lastUpdated: string;
  };
  sellExchange: {
    id: string;
    name: string;
    bidPrice: number;
    liquidityUsd: number;
    takerFeePercent: number;
    lastUpdated: string;
  };
  priceDifference: number; // sellBid - buyAsk
  grossSpreadPercent: number; // ((sellBid - buyAsk) / buyAsk) * 100
  netSpreadPercent: number; // After trading fees + network fees + slippage
  estimatedNetProfitUsd: number; // Based on standard $1,000 position
  liquidityAvailableUsd: number; // Minimum of buy ask volume & sell bid volume
  networkFeeUsd: number; // Blockchain withdrawal fee
  slippagePercent: number; // Estimated market impact
  transferRisk: 'low' | 'medium' | 'high';
  isStale: boolean;
  staleReason?: string;
  detectedAt: string;
  lastVerifiedAt: string;
  tierRequirement: 'normal' | 'pro';
}

// Aliases for compatibility
export type ArbitrageOpportunity = CryptoArbitrageOpportunity;

export interface CryptoCalculationInput {
  pair: string;
  capitalUsd: number;
  buyExchange: string;
  buyAskPrice: number;
  buyTakerFeePercent: number;
  sellExchange: string;
  sellBidPrice: number;
  sellTakerFeePercent: number;
  networkFeeUsd: number;
  slippagePercent: number;
}

export interface CryptoCalculationResult {
  isArbitrage: boolean;
  capitalUsd: number;
  coinAmountBought: number;
  buyCostUsd: number;
  buyFeeUsd: number;
  networkFeeUsd: number;
  coinAmountAfterTransfer: number;
  grossRevenueUsd: number;
  sellFeeUsd: number;
  netRevenueUsd: number;
  netProfitUsd: number;
  netRoiPercent: number;
  grossSpreadPercent: number;
  breakevenSpreadPercent: number;
  warnings: string[];
}

export type ArbitrageCalculationResult = CryptoCalculationResult;

export type SubscriptionTier = 'free' | 'normal' | 'pro';
export type BillingPeriod = 'weekly' | 'monthly' | 'yearly';

export interface SubscriptionPlan {
  id: string;
  tier: SubscriptionTier;
  title: string;
  billingPeriod: BillingPeriod;
  priceUsd: number;
  originalPriceUsd?: number;
  discountUsd?: number;
  discountPercent?: number;
  features: string[];
  entitlements: {
    maxSavedOpportunities: number;
    maxAlertRules: number;
    accessAdvancedFilters: boolean;
    accessExtendedHistory: boolean;
    refreshRateSeconds: number;
    exportEnabled: boolean;
  };
}

export type PaymentMethod = 'mpesa' | 'wise' | 'crypto';

export type PaymentStatus =
  | 'initiated'
  | 'pending'
  | 'confirmed'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'under_review';

export interface PaymentAttempt {
  id: string;
  userId: string;
  planId: string;
  tier: SubscriptionTier;
  billingPeriod: BillingPeriod;
  amountUsd: number;
  currency: 'USD' | 'KES' | 'EUR' | 'GBP';
  chargedAmount: number;
  exchangeRateUsdToKes?: number;
  paymentMethod: PaymentMethod;
  providerReference?: string;
  providerReceiptNumber?: string;
  merchantTransactionId: string;
  status: PaymentStatus;
  statusReason?: string;
  phoneNumber?: string;
  wiseTransferId?: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string;
  expiresAt?: string;
}

export interface UserSubscription {
  id: string;
  userId: string;
  tier: SubscriptionTier;
  billingPeriod: BillingPeriod;
  status: 'active' | 'expired' | 'cancelled';
  startsAt: string;
  expiresAt: string;
  autoRenew: boolean;
  lastPaymentId?: string;
}

export interface AlertRule {
  id: string;
  userId: string;
  name: string;
  pair?: string | 'all';
  minSpreadPercent: number;
  exchangeId?: string;
  isActive: boolean;
  createdAt: string;
}

export interface InAppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  opportunityId?: string;
  isRead: boolean;
  createdAt: string;
  type: 'opportunity' | 'stale_warning' | 'subscription' | 'system' | 'airdrop';
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: 'customer' | 'admin';
  subscription: UserSubscription;
  createdAt: string;
  phone?: string;
  preferences: {
    defaultCurrency: 'USD' | 'KES' | 'EUR' | 'GBP';
    defaultTradeCapital: number;
    minSpreadFilter: number;
    soundAlerts: boolean;
    theme: 'dark' | 'light';
  };
}

// ==========================================
// Airdrops & Upcoming Waves Interfaces
// ==========================================

export type AirdropCategory =
  | 'confirmed'
  | 'speculative'
  | 'testnet'
  | 'points'
  | 'quest'
  | 'tge_soon';

export type AirdropRewardStatus =
  | 'confirmed'
  | 'speculative'
  | 'points_program'
  | 'testnet'
  | 'tge_soon';

export type AirdropCostRequirement =
  | 'zero_free_testnet'
  | 'gas_only'
  | 'capital_deposit';

export type AirdropRiskLevel = 'low' | 'medium' | 'high';
export type AirdropEffort = 'low' | 'medium' | 'high';
export type ParticipationStatus = 'bookmarked' | 'active' | 'completed' | 'claimed';

export interface AirdropTask {
  id: string;
  title: string;
  description: string;
  directUrl?: string;
  isMandatory: boolean;
  estimatedMinutes: number;
}

export interface AirdropScoreBreakdown {
  credibility: number; // Max 35: VC backing, team pedigree, audits
  ecosystem: number; // Max 25: TVL, active developers, community traction
  accessibility: number; // Max 20: Cost barrier (free testnet gets highest)
  clarity: number; // Max 20: Clear criteria, sybil resistance, structured campaign
  riskPenalty: number; // -0 to -20: Smart contract complexity, lockup risks
  totalScore: number; // 0 - 100
  rationale: string;
}

export interface ClaimedRewardRecord {
  tokenAmount: number;
  tokenSymbol: string;
  estimatedValueUsd: number;
  claimedAt: string;
  txHash?: string;
  notes?: string;
}

export interface UserAirdropTracking {
  id: string;
  userId: string;
  airdropId: string;
  status: ParticipationStatus;
  completedTaskIds: string[];
  notes?: string;
  reminderDate?: string;
  claimedReward?: ClaimedRewardRecord;
  createdAt: string;
  updatedAt: string;
}

export interface AirdropOpportunity {
  id: string;
  name: string;
  symbol?: string;
  network: string; // e.g. Monad, Berachain, Base, Arbitrum, Story Protocol, Movement, Fuel
  category: AirdropCategory;
  rewardStatus: AirdropRewardStatus;
  summary: string;
  detailedAnalysis: string;
  score: number; // 0-100
  scoreBreakdown: AirdropScoreBreakdown;
  websiteUrl: string;
  campaignUrl: string;
  twitterHandle?: string;
  discordUrl?: string;
  docsUrl?: string;
  eligibilityRequirements: string[];
  tasks: AirdropTask[];
  costRequirement: AirdropCostRequirement;
  costEstimateLabel: string; // e.g. "$0 (Free Testnet)", "Gas only (~$2-5)", "$50+ Staking"
  riskLevel: AirdropRiskLevel;
  riskReason: string;
  estimatedEffort: AirdropEffort;
  deadline: string; // e.g. "Q2 2026", "2026-11-30", "Ongoing - Wave 2"
  isExpiringSoon: boolean;
  backers: string[];
  fundingAmountUsd?: string;
  lastVerifiedAt: string;
  verificationSource: string;
  securityWarnings: string[];
  logoUrl?: string;
  isLive?: boolean; // fetched from a live public source rather than curated
  isNew?: boolean; // first seen within the last 7 days
  firstSeenAt?: string;
  userTracking?: UserAirdropTracking;
}

// ==========================================
// Daily Rewards & Diamonds Wallet Interfaces
// ==========================================

export type DiamondTransactionType =
  | 'check_in'
  | 'streak_bonus'
  | 'task_completion'
  | 'promotional_bonus';

export interface DiamondTransaction {
  id: string;
  userId: string;
  amount: number;
  type: DiamondTransactionType;
  description: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

export type DailyTaskId =
  | 'task_market_summary'
  | 'task_visit_airdrops'
  | 'task_calc_arbitrage'
  | 'task_arbitrage_quiz';

export interface DailyTask {
  id: DailyTaskId;
  title: string;
  description: string;
  rewardDiamonds: number;
  actionLabel: string;
  targetTab?: string;
  isCompleted: boolean;
  isClaimed: boolean;
  requiresInteraction?: boolean;
}

export interface StreakDayInfo {
  dayNumber: number;
  label: string;
  rewardDiamonds: number;
  isBonusMilestone: boolean;
  status: 'completed' | 'current' | 'upcoming' | 'missed';
}

export interface UserRewardsSummary {
  userId: string;
  diamondBalance: number;
  currentStreak: number;
  longestStreak: number;
  lastCheckInDate: string | null;
  todayServerDate: string;
  todayClaimed: boolean;
  todayEarnedDiamonds: number;
  todayRewardAmount: number;
  nextRewardAmount: number;
  streakCalendar: StreakDayInfo[];
  tasks: DailyTask[];
  recentTransactions: DiamondTransaction[];
  disclaimer: string;
}

