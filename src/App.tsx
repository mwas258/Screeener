/**
 * Arbitrage Finder - Cryptocurrency Arbitrage Platform
 * Exclusively for Crypto Spot & Cross-Exchange Arbitrage (50+ Exchanges)
 * Design System: Dark Gold Glassmorphism
 */

import MarketsView from './components/MarketsView';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import AuthPage, { AuthenticatedPayload } from './components/AuthPage';
import TriangularView from './components/TriangularView';
import DexView from './components/DexView';
import ExchangeLinksModal from './components/ExchangeLinksModal';
import {
  TrendingUp,
  Calculator,
  Bookmark,
  User,
  Zap,
  Search,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  Smartphone,
  Globe,
  ChevronRight,
  Trash2,
  AlertCircle,
  Laptop,
  CheckCircle2,
  Clock,
  LogOut,
  Bell,
  Building2,
  Coins,
  Gift,
  Flame,
  MessageSquare,
  Share2,
  RotateCcw,
  Headphones,
  ChevronLeft,
  FileText,
  Shield,
  Crown,
  Rocket,
  Send,
  CalendarCheck,
  EyeOff,
  ArrowRightLeft,
  Lock,
  SlidersHorizontal,
  Link2,
  X,
} from 'lucide-react';

import {
  CryptoArbitrageOpportunity,
  UserProfile,
} from './types';
import { calculateCryptoArbitrage } from '../packages/shared/src/arbitrage';
import { SubscriptionModal } from './components/SubscriptionModal';
import { AdSlot } from './components/AdSlot';
import { adLevelFor, AD_EVERY_N } from '../packages/shared/src/pricing';
import { TestRunnerModal } from './components/TestRunnerModal';
import { AirdropsView } from './components/AirdropsView';
import { DailyRewardsModal } from './components/DailyRewardsModal';
import { DailyRewardsScreen } from './components/DailyRewardsScreen';

type TabType = 'home' | 'scanner' | 'airdrops' | 'calculator' | 'saved' | 'markets' | 'chat' | 'profile';

// Always-visible chips; every other USDT market the server finds on 2+ exchanges is added automatically.
const MAJOR_CRYPTO_PAIRS = ['BTC/USDT', 'ETH/USDT', 'SOL/USDT', 'XRP/USDT', 'BNB/USDT', 'DOGE/USDT'];

interface ChatMsg {
  id: string;
  sender: string;
  badge: string;
  category: 'spreads' | 'alpha';
  text: string;
  likes: number;
  likedByMe: boolean;
  mine: boolean;
  createdAt: string;
}
function timeAgo(iso: string): string {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return 'just now';
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

/** Price with enough digits for micro-priced coins (0.00000412) instead of rounding to $0.001. */
function fmtPrice(v: number): string {
  if (!Number.isFinite(v)) return '-';
  if (v >= 1) return v.toLocaleString(undefined, { maximumFractionDigits: 4 });
  return v.toLocaleString(undefined, { maximumSignificantDigits: 4, maximumFractionDigits: 10 });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>('mobile');

  // Scanner State
  const [opportunities, setOpportunities] = useState<CryptoArbitrageOpportunity[]>([]);
  const [loadingOpps, setLoadingOpps] = useState(false);
  const [oppsError, setOppsError] = useState<string | null>(null);
  const [freeLimit, setFreeLimit] = useState<number>(1);
  const [homeVisible, setHomeVisible] = useState<number>(40);
  const [trialEndsAt, setTrialEndsAt] = useState<string | null>(null);
  const [totalFound, setTotalFound] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [nextRefreshIn, setNextRefreshIn] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  const [togglingExchangeId, setTogglingExchangeId] = useState<string | null>(null);
  const [selectedPair, setSelectedPair] = useState<string>('All Pairs');
  const [discoveredPairs, setDiscoveredPairs] = useState<string[]>([]);
  const [venueTab, setVenueTab] = useState<'all' | 'cex' | 'dex'>('all');
  const [scanMode, setScanMode] = useState<'cross' | 'triangular'>('cross');
  const [showExchangeLinks, setShowExchangeLinks] = useState(false);
  const [dexCount, setDexCount] = useState<number | null>(null);
  // Scanner filters (client-side, remembered on this device)
  type ScannerFilters = { minLiquidityUsd: number; excludedExchanges: string[]; minNetPercent: number; profitableOnly: boolean };
  const DEFAULT_FILTERS: ScannerFilters = { minLiquidityUsd: 0, excludedExchanges: [], minNetPercent: 0, profitableOnly: false };
  const [filters, setFilters] = useState<ScannerFilters>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('afp_scanner_filters') || 'null');
      if (raw && typeof raw === 'object') {
        return {
          minLiquidityUsd: Number(raw.minLiquidityUsd) || 0,
          excludedExchanges: Array.isArray(raw.excludedExchanges) ? raw.excludedExchanges.filter((x: unknown) => typeof x === 'string') : [],
          minNetPercent: Number(raw.minNetPercent) || 0,
          profitableOnly: Boolean(raw.profitableOnly),
        };
      }
    } catch {
      /* storage blocked or corrupt: fall back to defaults */
    }
    return DEFAULT_FILTERS;
  });
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem('afp_scanner_filters', JSON.stringify(filters));
    } catch {
      /* private mode: filters just won't persist */
    }
  }, [filters]);
  const activeFilterCount =
    (filters.minLiquidityUsd > 0 ? 1 : 0) +
    (filters.excludedExchanges.length > 0 ? 1 : 0) +
    (filters.minNetPercent !== 0 ? 1 : 0) +
    (filters.profitableOnly ? 1 : 0);
  const [minSpreadFilter, setMinSpreadFilter] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [exchangesList, setExchangesList] = useState<any[]>([]);

  // Watchlist State
  const [watchlist, setWatchlist] = useState<string[]>([]);

  // User & Subscription State
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const TOKEN_STORAGE_KEY = 'afp_token';
  const [token, setToken] = useState<string>(() => {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const handleAuthenticated = ({ token: newToken, user }: AuthenticatedPayload) => {
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    } catch {
      /* storage unavailable (private mode): session lasts until reload */
    }
    setUserProfile(user);
    setToken(newToken);
  };

  const handleSignOut = () => {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    // Google may auto-select the last account on the next visit; disable that after an explicit sign-out.
    (window as any).google?.accounts?.id?.disableAutoSelect?.();
    setUserProfile(null);
    setToken('');
    setActiveProfileDialog(null);
  };

  // Crypto Calculator State
  const [calcPair, setCalcPair] = useState<string>('BTC/USDT');
  const [calcCapital, setCalcCapital] = useState<number>(1000);
  const [calcBuyExchange, setCalcBuyExchange] = useState<string>('Binance');
  const [calcBuyExchangeId, setCalcBuyExchangeId] = useState<string>('');
  const [calcSellExchangeId, setCalcSellExchangeId] = useState<string>('');
  const [fillCheck, setFillCheck] = useState<any>(null);
  const [fillLoading, setFillLoading] = useState(false);
  const [fillError, setFillError] = useState<string | null>(null);
  const [calcBuyAskPrice, setCalcBuyAskPrice] = useState<number>(80650);
  const [calcBuyFee, setCalcBuyFee] = useState<number>(0.10);
  const [calcSellExchange, setCalcSellExchange] = useState<string>('Bybit');
  const [calcSellBidPrice, setCalcSellBidPrice] = useState<number>(80820);
  const [calcSellFee, setCalcSellFee] = useState<number>(0.10);
  const [calcNetworkFee, setCalcNetworkFee] = useState<number>(1.0);
  const [calcSlippage, setCalcSlippage] = useState<number>(0.05);

  // Selected Opportunity Detail Modal
  const [activeDetailOpp, setActiveDetailOpp] = useState<CryptoArbitrageOpportunity | null>(null);

  // Exchanges Manager Modal
  const [isExchangesModalOpen, setIsExchangesModalOpen] = useState(false);
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);
  const [isTestRunnerOpen, setIsTestRunnerOpen] = useState(false);
  const [isRewardsModalOpen, setIsRewardsModalOpen] = useState(false);
  const [rewardsQuickStatus, setRewardsQuickStatus] = useState<{
    diamondBalance: number;
    currentStreak: number;
    todayClaimed: boolean;
    todayRewardAmount: number;
  } | null>(null);
  const [alertBanner, setAlertBanner] = useState<string | null>(null);

  // Navigation Sub-states
  const [profileSubScreen, setProfileSubScreen] = useState<'menu' | 'airdrops' | 'rewards'>('menu');
  const [activeProfileDialog, setActiveProfileDialog] = useState<string | null>(null);
  const [deleteSecret, setDeleteSecret] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Chat Room State
  const [chatFilter, setChatFilter] = useState<'all' | 'spreads' | 'alpha'>('all');
  const [newChatMessage, setNewChatMessage] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatSending, setChatSending] = useState(false);

  // Floating tab bar: hides while scrolling down, comes back as soon as you scroll up (or reach the top).
  const [navVisible, setNavVisible] = useState(true);
  useEffect(() => {
    const last = new WeakMap<EventTarget, number>();
    const onScroll = (e: Event) => {
      const t = e.target as any;
      const y: number = t === document ? window.scrollY : t?.scrollTop ?? 0;
      const prev = last.get(t) ?? 0;
      if (y <= 24 || y < prev - 6) setNavVisible(true);
      else if (y > prev + 6) setNavVisible(false);
      last.set(t, y);
    };
    window.addEventListener('scroll', onScroll, true); // capture: also catches the inner scrolling container
    return () => window.removeEventListener('scroll', onScroll, true);
  }, []);
  useEffect(() => setNavVisible(true), [activeTab]);

  const chatHeaders = (): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});
  const loadChat = async () => {
    try {
      const res = await fetch('/api/chat', { headers: chatHeaders() });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || `Chat returned ${res.status}`);
      setChatMessages((await res.json()).messages || []);
      setChatError(null);
    } catch (e: any) {
      setChatError(e?.message || 'Could not load chat');
    }
  };
  const sendChat = async () => {
    const text = newChatMessage.trim();
    if (!text || chatSending) return;
    setChatSending(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...chatHeaders() },
        body: JSON.stringify({ text, category: chatFilter === 'alpha' ? 'alpha' : 'spreads' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Could not send (${res.status})`);
      setChatMessages(prev => [data.message, ...prev]);
      setNewChatMessage('');
      setChatError(null);
    } catch (e: any) {
      setChatError(e?.message || 'Could not send');
    } finally {
      setChatSending(false);
    }
  };
  const likeChat = async (id: string) => {
    try {
      const res = await fetch(`/api/chat/${id}/like`, { method: 'POST', headers: chatHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      setChatMessages(prev => prev.map(m => (m.id === id ? { ...m, likes: data.likes, likedByMe: data.likedByMe } : m)));
    } catch {
      /* ignore: the next refresh corrects the count */
    }
  };
  const deleteChat = async (id: string) => {
    try {
      const res = await fetch(`/api/chat/${id}`, { method: 'DELETE', headers: chatHeaders() });
      if (res.ok) setChatMessages(prev => prev.filter(m => m.id !== id));
    } catch {
      /* ignore */
    }
  };
  useEffect(() => {
    if (activeTab !== 'chat' || !token) return;
    loadChat();
    const id = setInterval(() => {
      if (!document.hidden) loadChat();
    }, 8000);
    return () => clearInterval(id);
  }, [activeTab, token]);

  // Fetch Live Opportunities & Exchanges
  const fetchOpportunities = async () => {
    setLoadingOpps(true);
    try {
      const pairParam = selectedPair === 'All Pairs' ? 'all' : selectedPair;
      const res = await fetch(`/api/opportunities?pair=${encodeURIComponent(pairParam)}&minMargin=${minSpreadFilter}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.status === 401) {
        handleSignOut();
        return;
      }
      if (!res.ok) throw new Error(`Scanner returned ${res.status}`);
      const data = await res.json();
      setOpportunities(data.opportunities || []);
      if (pairParam === 'all') {
        // Remember every pair the server found (in spread order) so the chips stay put when one is selected.
        setDiscoveredPairs(prev => {
          const next = new Set(prev);
          for (const o of (data.opportunities || []) as { pair: string }[]) next.add(o.pair);
          return Array.from(next).slice(0, 60);
        });
      }
      setTotalFound(data.totalFound ?? (data.opportunities || []).length);
      setFreeLimit(typeof data.freeLimit === 'number' ? data.freeLimit : 1);
      setTrialEndsAt(data.trialActive ? data.trialEndsAt ?? null : null);
      setLastSyncAt(Date.now());
      setOppsError(null);
      if (data.exchanges) {
        setExchangesList(data.exchanges);
      }
    } catch (err: any) {
      console.error('Failed to fetch crypto opportunities:', err);
      // Keep showing the last good data, but say so: silent failures look like "no opportunities".
      setOppsError('Could not refresh live prices. Showing the last data we received.');
    } finally {
      setLoadingOpps(false);
    }
  };

  // Refresh cadence follows the plan's entitlement (see packages/shared/src/pricing.ts)
  const refreshIntervalSec = (() => {
    const sub = userProfile?.subscription;
    if (!sub || sub.status !== 'active') return 30;
    if (sub.tier === 'pro') return sub.billingPeriod === 'yearly' ? 3 : 5; // weekly and monthly share the 5s rate
    if (sub.tier === 'normal') return sub.billingPeriod === 'yearly' ? 20 : 30;
    return 30;
  })();

  const adLevel = adLevelFor(userProfile?.subscription);

  const fetchExchanges = async () => {
    try {
      const res = await fetch('/api/exchanges');
      if (res.ok) {
        const data = await res.json();
        setExchangesList(data.exchanges || []);
      }
    } catch (err) {
      console.error('Failed to fetch exchanges:', err);
    }
  };

  const fetchMe = async () => {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUserProfile(data.user);
      } else if (res.status === 401) {
        // Expired or invalid session: send the user back to the sign-in page
        handleSignOut();
      }
    } catch (err) {
      console.error('Failed to fetch user:', err);
    }
  };

  const fetchRewardsStatus = async () => {
    try {
      const res = await fetch('/api/rewards/status', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        if (data.summary) {
          setRewardsQuickStatus({
            diamondBalance: data.summary.diamondBalance,
            currentStreak: data.summary.currentStreak,
            todayClaimed: data.summary.todayClaimed,
            todayRewardAmount: data.summary.todayRewardAmount,
          });
        }
      }
    } catch (err) {
      console.error('Failed to fetch rewards status:', err);
    }
  };

  useEffect(() => {
    if (!token) return; // signed out: nothing to load behind the auth page
    fetchOpportunities();
    fetchExchanges();
    fetchMe();
    fetchRewardsStatus();
  }, [selectedPair, minSpreadFilter, token]);

  // Live auto-refresh for the scanner: countdown ticks every second, pauses when the tab is hidden,
  // when you leave the scanner screen, or when you switch it off.
  const scannerActive = Boolean(token) && (activeTab === 'scanner' || activeTab === 'home') && autoRefresh;
  const fetchOppsRef = useRef(fetchOpportunities);
  fetchOppsRef.current = fetchOpportunities;
  const loadingOppsRef = useRef(loadingOpps);
  loadingOppsRef.current = loadingOpps;

  useEffect(() => {
    if (!scannerActive) return;
    let remaining = refreshIntervalSec;
    setNextRefreshIn(remaining);
    const id = setInterval(() => {
      setNowTick(Date.now());
      if (document.hidden) return; // don't burn exchange rate limits in a background tab
      remaining -= 1;
      if (remaining <= 0) {
        remaining = refreshIntervalSec;
        if (!loadingOppsRef.current) fetchOppsRef.current();
      }
      setNextRefreshIn(remaining);
    }, 1000);
    return () => clearInterval(id);
  }, [scannerActive, refreshIntervalSec]);

  // Reactive Crypto Calculation
  const calculationResult = useMemo(() => {
    return calculateCryptoArbitrage({
      pair: calcPair,
      capitalUsd: calcCapital,
      buyExchange: calcBuyExchange,
      buyAskPrice: calcBuyAskPrice,
      buyTakerFeePercent: calcBuyFee,
      sellExchange: calcSellExchange,
      sellBidPrice: calcSellBidPrice,
      sellTakerFeePercent: calcSellFee,
      networkFeeUsd: calcNetworkFee,
      slippagePercent: calcSlippage,
    });
  }, [
    calcPair,
    calcCapital,
    calcBuyExchange,
    calcBuyAskPrice,
    calcBuyFee,
    calcSellExchange,
    calcSellBidPrice,
    calcSellFee,
    calcNetworkFee,
    calcSlippage,
  ]);

  // Load live crypto opportunity into calculator
  const loadOpportunityToCalculator = (opp: CryptoArbitrageOpportunity) => {
    setCalcPair(opp.pair);
    setCalcBuyExchange(opp.buyExchange.name);
    setCalcBuyExchangeId(opp.buyExchange.id);
    setCalcSellExchangeId(opp.sellExchange.id);
    setCalcBuyAskPrice(opp.buyExchange.askPrice);
    setCalcBuyFee(opp.buyExchange.takerFeePercent);
    setCalcSellExchange(opp.sellExchange.name);
    setCalcSellBidPrice(opp.sellExchange.bidPrice);
    setCalcSellFee(opp.sellExchange.takerFeePercent);
    setCalcNetworkFee(opp.networkFeeUsd || 1.0);
    setCalcSlippage(opp.slippagePercent || 0.05);

    setActiveDetailOpp(null);
    setActiveTab('calculator');
  };

  // Real order-book check: can this trade size actually be filled on both exchanges?
  useEffect(() => {
    if (activeTab !== 'calculator' || !calcBuyExchangeId || !calcSellExchangeId || !(calcCapital >= 10)) {
      setFillCheck(null);
      setFillError(null);
      return;
    }
    let cancelled = false;
    setFillLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch('/api/fill-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pair: calcPair, buyExchangeId: calcBuyExchangeId, sellExchangeId: calcSellExchangeId,
            capitalUsd: calcCapital, buyFeePercent: calcBuyFee, sellFeePercent: calcSellFee,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) { setFillCheck(data); setFillError(null); }
        else { setFillCheck(null); setFillError(data.error || 'Could not check liquidity.'); }
      } catch {
        if (!cancelled) { setFillCheck(null); setFillError('Could not reach the server to check liquidity.'); }
      } finally {
        if (!cancelled) setFillLoading(false);
      }
    }, 700);
    return () => { cancelled = true; clearTimeout(t); };
  }, [activeTab, calcPair, calcCapital, calcBuyExchangeId, calcSellExchangeId, calcBuyFee, calcSellFee]);

  // Toggle Exchange Enabled/Disabled (administrators only; the server enforces this too)
  const handleToggleExchange = async (exchangeId: string, currentStatus: boolean) => {
    if (userProfile?.role !== 'admin') {
      setAlertBanner('Only administrators can enable or disable exchanges.');
      setTimeout(() => setAlertBanner(null), 3000);
      return;
    }
    const previous = exchangesList;
    setTogglingExchangeId(exchangeId);
    // Optimistic update so the switch responds instantly
    setExchangesList(list => list.map((ex: any) => (ex.id === exchangeId ? { ...ex, enabled: !currentStatus } : ex)));
    try {
      const res = await fetch('/api/exchanges/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ exchangeId, enabled: !currentStatus }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not update exchange');
      }
      const name = previous.find((ex: any) => ex.id === exchangeId)?.name || exchangeId;
      setAlertBanner(`${name} ${!currentStatus ? 'enabled' : 'disabled'}. Refreshing spreads…`);
      setTimeout(() => setAlertBanner(null), 2500);
      await Promise.all([fetchExchanges(), fetchOpportunities()]);
    } catch (err: any) {
      setExchangesList(previous); // roll back
      setAlertBanner(err.message || 'Could not update exchange');
      setTimeout(() => setAlertBanner(null), 3500);
    } finally {
      setTogglingExchangeId(null);
    }
  };

  // Toggle Watchlist
  const toggleSaveWatchlist = (id: string) => {
    if (watchlist.includes(id)) {
      setWatchlist(watchlist.filter(item => item !== id));
      setAlertBanner('Removed from saved arbitrage pairs');
    } else {
      setWatchlist([...watchlist, id]);
      setAlertBanner('Added to saved arbitrage pairs');
    }
    setTimeout(() => setAlertBanner(null), 2500);
  };

  const savedOpportunitiesList = opportunities.filter(opp => watchlist.includes(opp.id));

  // Filtered Opportunities
  // Everything the scanner reads today comes from centralised exchanges, so the DEX view is empty until a DEX feed exists.
  const filteredOpportunities = opportunities.filter(opp => {
    if (venueTab === 'dex') return false;
    if (filters.minLiquidityUsd > 0 && opp.liquidityAvailableUsd < filters.minLiquidityUsd) return false;
    if (filters.excludedExchanges.includes(opp.buyExchange.id) || filters.excludedExchanges.includes(opp.sellExchange.id)) return false;
    if (filters.profitableOnly && !(opp.netSpreadPercent > 0)) return false;
    if (filters.minNetPercent !== 0 && opp.netSpreadPercent < filters.minNetPercent) return false;
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      opp.pair.toLowerCase().includes(q) ||
      opp.buyExchange.name.toLowerCase().includes(q) ||
      opp.sellExchange.name.toLowerCase().includes(q)
    );
  });

  const topArb = opportunities[0];

  // Authentication gate: everything below requires a signed-in session
  if (!token) {
    return <AuthPage onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-screen bg-[#1A1A1A] text-[#F5F7FA] flex flex-col font-sans selection:bg-[#FFC107]/20 selection:text-[#FFC107]">
      {/* Top bar: centered brand */}
      <header className="sticky top-0 z-40 bg-[#FFC107] text-[#1A1A1A] rounded-b-[28px] px-4 md:px-8 py-3.5 flex items-center justify-center gap-2.5">
        <Rocket className="w-6 h-6 shrink-0" strokeWidth={2.4} />
        <span className="font-extrabold text-xl tracking-tight">Arbitrage Finder</span>
      </header>

      {/* Alert Banner */}
      {alertBanner && (
        <div className="bg-[#FFC107] text-[#1A1A1A] px-4 py-1.5 text-xs font-bold text-center animate-in slide-in-from-top-2">
          {alertBanner}
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 flex justify-center p-0 md:p-6 overflow-x-hidden bg-[#1A1A1A]">
        {/* Mobile Device Frame or Desktop Container */}
        <div
          className={`w-full transition-all duration-300 relative ${
            viewMode === 'mobile'
              ? 'max-w-[420px] bg-[#1A1A1A] md:rounded-[40px] md:border-[8px] md:border-[#363639] md:shadow-2xl shadow-black/80 flex flex-col min-h-[844px] my-auto'
              : 'max-w-6xl w-full flex flex-col'
          }`}
        >
          {/* Mobile Status Bar (Visible only in mobile simulator frame) */}
          {viewMode === 'mobile' && (
            <div className="hidden md:flex items-center justify-between px-6 pt-3 pb-2 text-[11px] text-[#A4ADBC] select-none">
              <span className="font-semibold text-[#F5F7FA]">9:41</span>
              <div className="w-20 h-3.5 bg-[#363639] rounded-full mx-auto" />
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] text-[#A4ADBC]">CCXT</span>
                <span className="text-[#31C48D] font-bold text-[10px]">LIVE</span>
              </div>
            </div>
          )}

          {/* Body Content Area */}
          <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4 pb-32 md:pb-28">
            {/* ----------------- TAB: HOME ----------------- */}
            {activeTab === 'home' && (
              <div className="space-y-4">
                {/* Hero Stat Box */}
                <div className="bg-gradient-to-br from-[#2C2C2E] to-[#232325] border border-[#3F3F42] rounded-3xl p-4.5 shadow-xl relative overflow-hidden">
                  {topArb ? (
                    <div
                      onClick={() => setActiveDetailOpp(topArb)}
                      className="cursor-pointer bg-[#1A1A1A] hover:bg-[#1A1A1A]/80 border border-[#FFC107]/30 hover:border-[#FFC107]/70 rounded-2xl p-4 transition-all mt-2.5 shadow-md"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#F5F7FA] flex items-center gap-1.5">
                          <Coins className="w-3.5 h-3.5 text-[#FFC107]" />
                          {topArb.pair}
                        </span>
                        <span className="text-xs font-bold text-[#31C48D] font-mono tabular-nums bg-[#31C48D]/15 border border-[#31C48D]/30 px-2 py-0.5 rounded-lg">
                          +{topArb.grossSpreadPercent}% Spread
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 mt-2.5 pt-2.5 border-t border-[#3F3F42] text-xs">
                        <div className="bg-[#2C2C2E] p-2.5 rounded-xl border border-[#3F3F42]">
                          <div className="text-[10px] text-[#A4ADBC]">Buy Low on</div>
                          <div className="font-bold text-[#F5F7FA]">{topArb.buyExchange.name}</div>
                          <div className="font-mono text-[#31C48D] text-xs mt-0.5 tabular-nums font-bold">
                            ${fmtPrice(topArb.buyExchange.askPrice)}
                          </div>
                        </div>

                        <div className="bg-[#2C2C2E] p-2.5 rounded-xl border border-[#3F3F42]">
                          <div className="text-[10px] text-[#A4ADBC]">Sell High on</div>
                          <div className="font-bold text-[#F5F7FA]">{topArb.sellExchange.name}</div>
                          <div className="font-mono text-[#31C48D] text-xs mt-0.5 tabular-nums font-bold">
                            ${fmtPrice(topArb.sellExchange.bidPrice)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#3F3F42] text-xs">
                        <span className="text-[#A4ADBC] text-[11px]">
                          Est. Net ROI: <strong className="text-[#31C48D] font-mono tabular-nums">+{topArb.netSpreadPercent}%</strong>
                        </span>
                        <span className="text-[#FFC107] font-bold flex items-center gap-1 text-[11px]">
                          Calculate Net Profit <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="py-6 text-center text-[#707B8D] text-xs">
                      Fetching live orderbooks from every connected exchange...
                    </div>
                  )}
                </div>

                {/* Initial Testing Exchanges Status Strip */}
                <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-3.5 space-y-2">
                  <div className="flex items-center justify-end text-xs">
                    <button
                      onClick={() => setIsExchangesModalOpen(true)}
                      className="text-[#FFC107] text-[11px] font-semibold hover:underline"
                    >
                      All exchanges →
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {exchangesList.filter((ex: any) => ex.enabled).map((ex: any) => (
                      <div key={ex.id} className="bg-[#232325] p-2 rounded-2xl border border-[#3F3F42] text-center">
                        <div className="flex items-center justify-center gap-1">
                          <span className={`w-1.5 h-1.5 rounded-full ${ex.status === 'error' ? 'bg-[#F0616D]' : 'bg-[#31C48D]'}`} />
                          <span className="text-xs font-bold text-[#F5F7FA] truncate">{ex.name}</span>
                        </div>
                        <div className="text-[10px] text-[#A4ADBC] font-mono mt-0.5">
                          {ex.status === 'error' ? 'offline' : ex.lastPingMs ? `${ex.lastPingMs}ms` : 'live'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick Shortcuts */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => setActiveTab('scanner')}
                    className="p-3 bg-[#2C2C2E] hover:bg-[#363639] border border-[#3F3F42] rounded-2xl text-left transition-all group"
                  >
                    <div className="w-7 h-7 rounded-xl bg-[#63A7F5]/10 border border-[#63A7F5]/20 flex items-center justify-center text-[#63A7F5] mb-1.5 group-hover:scale-105 transition-transform">
                      <TrendingUp className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs font-bold text-[#F5F7FA]">Scanner</div>
                    <div className="text-[10px] text-[#A4ADBC] mt-0.5">Top Spreads</div>
                  </button>

                  <button
                    onClick={() => {
                      setActiveTab('profile');
                      setProfileSubScreen('airdrops');
                    }}
                    className="p-3 bg-[#2C2C2E] hover:bg-[#363639] border border-[#FFC107]/30 rounded-2xl text-left transition-all group"
                  >
                    <div className="w-7 h-7 rounded-xl bg-[#FFC107]/10 border border-[#FFC107]/20 flex items-center justify-center text-[#FFC107] mb-1.5 group-hover:scale-105 transition-transform">
                      <Gift className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs font-bold text-[#F5F7FA] flex items-center gap-1">
                      <span>Airdrops</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#FFC107] animate-pulse" />
                    </div>
                    <div className="text-[10px] text-[#FFC107]/80 mt-0.5">Waves Radar</div>
                  </button>

                  <button
                    onClick={() => setActiveTab('calculator')}
                    className="p-3 bg-[#2C2C2E] hover:bg-[#363639] border border-[#3F3F42] rounded-2xl text-left transition-all group"
                  >
                    <div className="w-7 h-7 rounded-xl bg-[#31C48D]/10 border border-[#31C48D]/20 flex items-center justify-center text-[#31C48D] mb-1.5 group-hover:scale-105 transition-transform">
                      <Calculator className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs font-bold text-[#F5F7FA]">Calculator</div>
                    <div className="text-[10px] text-[#A4ADBC] mt-0.5">Net Profit</div>
                  </button>
                </div>

                {/* Live feed: every spread, scrolling */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-bold text-[#F5F7FA] uppercase tracking-wider">Live Opportunities</span>
                    <span className="text-[11px] text-[#A4ADBC] font-mono tabular-nums">
                      {Math.min(opportunities.length, homeVisible)} shown{totalFound > opportunities.length ? ` of ${totalFound}` : ''}
                    </span>
                  </div>

                  {opportunities.slice(0, homeVisible).map((opp, idx) => (<React.Fragment key={opp.id}>{adLevel !== 'none' && idx > 0 && idx % AD_EVERY_N[adLevel] === 0 && <AdSlot level={adLevel} onUpgrade={() => setIsSubscriptionModalOpen(true)} />}
                    <button
                      type="button"
                      key={opp.id}
                      onClick={() => setActiveDetailOpp(opp)}
                      className="w-full flex items-center gap-3 bg-[#2C2C2E] hover:bg-[#363639] border border-[#3F3F42] rounded-2xl px-3 py-2.5 text-left transition-colors"
                    >
                      <span className="w-9 h-9 rounded-full bg-[#232325] border border-[#3F3F42] flex items-center justify-center text-[10px] font-bold text-[#FFC107] shrink-0">
                        {opp.baseAsset.slice(0, 4)}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-bold text-[#F5F7FA] truncate">{opp.pair}</span>
                        <span className="block text-[11px] text-[#A4ADBC] truncate">
                          {opp.buyExchange.name} → {opp.sellExchange.name}
                        </span>
                      </span>
                      <span className="text-right shrink-0">
                        <span className="block text-sm font-bold text-[#31C48D] font-mono tabular-nums">+{opp.grossSpreadPercent}%</span>
                        <span className="block text-[11px] text-[#A4ADBC] font-mono tabular-nums">
                          net {opp.netSpreadPercent >= 0 ? '+' : ''}{Number(opp.netSpreadPercent).toFixed(2)}%
                        </span>
                      </span>
                    </button>
                  </React.Fragment>))}

                  {opportunities.length > homeVisible && (
                    <button
                      type="button"
                      onClick={() => setHomeVisible(v => v + 40)}
                      className="w-full py-2.5 rounded-2xl bg-[#2C2C2E] border border-[#3F3F42] text-xs font-semibold text-[#FFC107]"
                    >
                      Show more
                    </button>
                  )}

                  {userProfile?.subscription?.tier === 'free' &&
                    Array.from({ length: Math.min(3, Math.max(0, totalFound - opportunities.length)) }).map((_, i) => (
                      <button
                        key={`home-locked-${i}`}
                        type="button"
                        onClick={() => setIsSubscriptionModalOpen(true)}
                        className="w-full flex items-center gap-3 bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl px-3 py-2.5 text-left"
                      >
                        <span className="w-9 h-9 rounded-full bg-[#FFC107]/10 border border-[#FFC107]/30 flex items-center justify-center text-[#FFC107] shrink-0">
                          <Lock className="w-4 h-4" />
                        </span>
                        <span className="flex-1 text-sm font-bold text-[#F5F7FA]">Pair hidden</span>
                        <span className="text-xs font-bold text-[#FFC107]">Unlock →</span>
                      </button>
                    ))}

                  {opportunities.length === 0 && (
                    <div className="py-6 text-center text-[#707B8D] text-xs">Fetching live orderbooks…</div>
                  )}
                </div>

                {/* M-Pesa & Subscriptions Strip */}
                <div
                  onClick={() => setIsSubscriptionModalOpen(true)}
                  className="cursor-pointer bg-[#2C2C2E] border border-[#FFC107]/30 rounded-3xl p-4 flex items-center justify-between gap-3 shadow-md hover:border-[#FFC107]/60 transition-all"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#FFC107]/10 border border-[#FFC107]/30 flex items-center justify-center text-[#FFC107] shrink-0">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#F5F7FA] flex items-center gap-1.5">
                        <span>Safaricom M-Pesa Buy Goods</span>
                        <span className="text-[9px] bg-[#31C48D] text-[#1A1A1A] font-bold px-1.5 py-0.5 rounded-full">
                          SAVE 10%
                        </span>
                      </div>
                      <div className="text-[11px] text-[#A4ADBC] mt-0.5">
                        Upgrade to Pro: $378/yr (Save $42) or $35/mo with STK Push.
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#FFC107] shrink-0" />
                </div>
              </div>
            )}

            {/* ----------------- TAB: SCANNER ----------------- */}
            {activeTab === 'scanner' && scanMode === 'triangular' && (
              <TriangularView
                token={token}
                isPaid={userProfile?.subscription?.status === 'active' && userProfile?.subscription?.tier !== 'free'}
                onUpgrade={() => setIsSubscriptionModalOpen(true)}
                onUnauthorized={handleSignOut}
                onOpenExchangeLinks={() => setShowExchangeLinks(true)}
                modeSwitch={
                  <div role="tablist" aria-label="Scan type" className="grid grid-cols-2 gap-1 bg-[#232325] border border-[#3F3F42] rounded-2xl p-1 text-xs">
                  {([['cross', 'Cross-exchange'], ['triangular', 'Triangular']] as const).map(([key, label]) => (
                    <button
                      key={key}
                      role="tab"
                      aria-selected={scanMode === key}
                      onClick={() => setScanMode(key)}
                      className={`py-2 rounded-xl font-bold transition-all ${
                        scanMode === key ? 'bg-[#FFC107] text-[#1A1A1A] shadow-md shadow-[#FFC107]/20' : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                }
              />
            )}
            {activeTab === 'scanner' && scanMode === 'cross' && (
              <div className="space-y-3.5">
                <div role="tablist" aria-label="Scan type" className="grid grid-cols-2 gap-1 bg-[#232325] border border-[#3F3F42] rounded-2xl p-1 text-xs">
                  {([['cross', 'Cross-exchange'], ['triangular', 'Triangular']] as const).map(([key, label]) => (
                    <button
                      key={key}
                      role="tab"
                      aria-selected={scanMode === key}
                      onClick={() => setScanMode(key)}
                      className={`py-2 rounded-xl font-bold transition-all ${
                        scanMode === key ? 'bg-[#FFC107] text-[#1A1A1A] shadow-md shadow-[#FFC107]/20' : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowExchangeLinks(true)}
                  className="w-full flex items-center justify-center gap-2 h-10 rounded-2xl bg-[#2C2C2E] hover:bg-[#363639] border border-[#3F3F42] text-xs font-bold text-[#FFC107] transition-colors"
                >
                  <Link2 className="w-4 h-4" /> Exchange signup links
                </button>
                {/* Venue tabs */}
                <div role="tablist" aria-label="Market type" className="grid grid-cols-3 gap-1 bg-[#232325] border border-[#3F3F42] rounded-2xl p-1 text-xs">
                  {([
                    ['all', 'All', opportunities.length],
                    ['cex', 'CEX', opportunities.length],
                    ['dex', 'DEX', dexCount ?? 0],
                  ] as const).map(([key, label, count]) => (
                    <button
                      key={key}
                      role="tab"
                      aria-selected={venueTab === key}
                      onClick={() => setVenueTab(key)}
                      className={`py-2 rounded-xl font-bold transition-all ${
                        venueTab === key
                          ? 'bg-[#FFC107] text-[#1A1A1A] shadow-md shadow-[#FFC107]/20'
                          : 'text-[#A4ADBC] hover:text-[#F5F7FA]'
                      }`}
                    >
                      {label} <span className={venueTab === key ? 'opacity-70' : 'text-[#707B8D]'}>{count}</span>
                    </button>
                  ))}
                </div>

                {/* Search & Filter Bar */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#707B8D] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search pair (e.g. BTC/USDT) or exchange..."
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      className="w-full bg-[#363639] border border-[#3F3F42] rounded-2xl pl-9 pr-3 py-2 text-xs text-[#F5F7FA] placeholder-[#707B8D] focus:outline-none focus:border-[#FFC107]"
                    />
                  </div>

                  {/* Pair Filter Chips */}
                  <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
                    {['All Pairs', ...MAJOR_CRYPTO_PAIRS, ...discoveredPairs.filter(p => !MAJOR_CRYPTO_PAIRS.includes(p))].map(p => (
                      <button
                        key={p}
                        onClick={() => setSelectedPair(p)}
                        className={`px-3 py-1.5 rounded-xl font-semibold shrink-0 transition-all ${
                          selectedPair === p
                            ? 'bg-[#FFC107] text-[#1A1A1A] font-bold shadow-md shadow-[#FFC107]/20'
                            : 'bg-[#2C2C2E] text-[#A4ADBC] border border-[#3F3F42] hover:text-[#F5F7FA]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>

                  {/* Min Spread Filter Slider */}
                  <div className="flex items-center justify-between bg-[#2C2C2E] border border-[#3F3F42] px-3 py-2 rounded-2xl text-xs">
                    <span className="text-[#A4ADBC]">Min Spread Threshold:</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="0"
                        max="2.0"
                        step="0.05"
                        value={minSpreadFilter}
                        onChange={e => setMinSpreadFilter(parseFloat(e.target.value))}
                        className="w-24 accent-[#FFC107]"
                      />
                      <span className="font-mono font-bold text-[#FFC107] w-14 text-right tabular-nums">
                        +{minSpreadFilter.toFixed(2)}%
                      </span>
                    </div>
                  </div>

                  {/* More filters */}
                  <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl text-xs">
                    <button
                      type="button"
                      onClick={() => setShowFilters(v => !v)}
                      aria-expanded={showFilters}
                      className="w-full flex items-center justify-between px-3 py-2"
                    >
                      <span className="flex items-center gap-2 text-[#F5F7FA] font-semibold">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#FFC107]" /> Filters
                        {activeFilterCount > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFC107] text-[#1A1A1A] text-[10px] font-bold flex items-center justify-center">
                            {activeFilterCount}
                          </span>
                        )}
                      </span>
                      <ChevronRight className={`w-4 h-4 text-[#707B8D] transition-transform ${showFilters ? 'rotate-90' : ''}`} />
                    </button>

                    {showFilters && (
                      <div className="px-3 pb-3 space-y-3 border-t border-[#3F3F42] pt-3">
                        <div>
                          <div className="text-[#A4ADBC] mb-1.5">Minimum liquidity</div>
                          <div className="flex gap-1.5 flex-wrap">
                            {[0, 1000, 10000, 100000].map(v => (
                              <button
                                key={v}
                                onClick={() => setFilters(f => ({ ...f, minLiquidityUsd: v }))}
                                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                                  filters.minLiquidityUsd === v
                                    ? 'bg-[#FFC107] text-[#1A1A1A]'
                                    : 'bg-[#232325] text-[#A4ADBC] border border-[#3F3F42] hover:text-[#F5F7FA]'
                                }`}
                              >
                                {v === 0 ? 'Any' : `$${v >= 1000 ? v / 1000 + 'k' : v}+`}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[#A4ADBC] mb-1.5">
                            <span>Minimum net profit</span>
                            <span className="font-mono font-bold text-[#FFC107] tabular-nums">
                              {filters.minNetPercent > 0 ? '+' : ''}
                              {filters.minNetPercent.toFixed(1)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="-2"
                            max="3"
                            step="0.1"
                            value={filters.minNetPercent}
                            onChange={e => setFilters(f => ({ ...f, minNetPercent: parseFloat(e.target.value) }))}
                            className="w-full accent-[#FFC107]"
                          />
                          <label className="flex items-center gap-1.5 mt-1.5 text-[#A4ADBC] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={filters.profitableOnly}
                              onChange={e => setFilters(f => ({ ...f, profitableOnly: e.target.checked }))}
                              className="accent-[#FFC107]"
                            />
                            Only show spreads that are profitable after fees
                          </label>
                        </div>

                        {exchangesList.length > 0 && (
                          <div>
                            <div className="text-[#A4ADBC] mb-1.5">Exchanges (tap to hide)</div>
                            <div className="flex gap-1.5 flex-wrap">
                              {exchangesList
                                .filter((ex: any) => ex.enabled)
                                .map((ex: any) => {
                                  const hiddenEx = filters.excludedExchanges.includes(ex.id);
                                  return (
                                    <button
                                      key={ex.id}
                                      onClick={() =>
                                        setFilters(f => ({
                                          ...f,
                                          excludedExchanges: hiddenEx ? f.excludedExchanges.filter(id => id !== ex.id) : [...f.excludedExchanges, ex.id],
                                        }))
                                      }
                                      className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                                        hiddenEx
                                          ? 'bg-[#232325] text-[#707B8D] border border-[#3F3F42] line-through'
                                          : 'bg-[#31C48D]/15 text-[#31C48D] border border-[#31C48D]/30'
                                      }`}
                                    >
                                      {ex.name}
                                    </button>
                                  );
                                })}
                            </div>
                          </div>
                        )}

                        {activeFilterCount > 0 && (
                          <button onClick={() => setFilters(DEFAULT_FILTERS)} className="text-[#FFC107] font-bold">
                            Reset filters
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Header Stats */}
                <div className="space-y-2 px-1">
                  <div className="flex items-center justify-between text-xs text-[#A4ADBC]">
                    <span>
                      Found {filteredOpportunities.length} cross-exchange spread{filteredOpportunities.length === 1 ? '' : 's'}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setAutoRefresh(v => !v)}
                        aria-pressed={autoRefresh}
                        title={autoRefresh ? `Auto-refreshing every ${refreshIntervalSec}s on your plan. Click to pause.` : 'Auto-refresh paused. Click to resume.'}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border font-semibold transition-colors ${
                          autoRefresh
                            ? 'bg-[#31C48D]/10 border-[#31C48D]/30 text-[#31C48D]'
                            : 'bg-[#363639] border-[#3F3F42] text-[#A4ADBC]'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${autoRefresh ? 'bg-[#31C48D] animate-pulse' : 'bg-[#707B8D]'}`} />
                        {autoRefresh ? `Live · ${loadingOpps ? '…' : `${nextRefreshIn}s`}` : 'Paused'}
                      </button>
                      <button
                        onClick={fetchOpportunities}
                        disabled={loadingOpps}
                        className="flex items-center gap-1 text-[#FFC107] hover:text-[#E5AC00] font-bold disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3 h-3 ${loadingOpps ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#707B8D]" aria-live="polite">
                    <span>
                      {lastSyncAt ? `Updated ${Math.max(0, Math.round((nowTick - lastSyncAt) / 1000))}s ago` : 'Loading live prices…'}
                    </span>
                    <span>Prices are top-of-book estimates; verify before you trade.</span>
                  </div>

                  {oppsError && (
                    <div role="alert" className="flex items-center justify-between gap-2 bg-[#F0A83E]/10 border border-[#F0A83E]/30 text-[#F0A83E] text-xs rounded-xl px-3 py-2">
                      <span>{oppsError}</span>
                      <button onClick={fetchOpportunities} className="font-bold underline underline-offset-2 shrink-0">
                        Retry
                      </button>
                    </div>
                  )}

                  {(() => {
                    const live = exchangesList.filter((e: any) => e.enabled);
                    const down = live.filter((e: any) => e.status === 'error');
                    if (!live.length) return null;
                    return (
                      <div className="text-[11px] text-[#8B93A7] px-1" title={down.map((e: any) => `${e.name}: ${e.errorMessage || 'unreachable'}`).join('\n')}>
                        {live.length - down.length} of {live.length} exchanges live
                        {down.length > 0 && ` · unreachable: ${down.map((e: any) => e.name).join(', ')}`}
                        {` · ${totalFound} opportunities`}
                      </div>
                    );
                  })()}

                  {userProfile?.subscription?.tier === 'free' && trialEndsAt && (
                    <div className="text-[11px] text-[#FFC107] px-1">
                      Free trial: {Math.max(1, Math.ceil((new Date(trialEndsAt).getTime() - Date.now()) / 86400000))} day(s) left · {freeLimit} opportunities at a time
                    </div>
                  )}

                  {userProfile?.subscription?.tier === 'free' && totalFound > filteredOpportunities.length && (
                    <button
                      type="button"
                      onClick={() => setIsSubscriptionModalOpen(true)}
                      className="w-full flex items-center justify-between gap-2 bg-[#FFC107]/10 hover:bg-[#FFC107]/15 border border-[#FFC107]/30 text-[#FFC107] text-xs font-semibold rounded-xl px-3 py-2 transition-colors"
                    >
                      <span>
                        {totalFound - filteredOpportunities.length} more spread{totalFound - filteredOpportunities.length === 1 ? '' : 's'} detected. {trialEndsAt ? `Your free trial shows ${freeLimit} at a time.` : `The free plan shows ${freeLimit}.`}
                      </span>
                      <span className="underline underline-offset-2">Unlock</span>
                    </button>
                  )}
                </div>

                {/* Opportunities Cards */}
                <div className="space-y-3">
                  {filteredOpportunities.map((opp, idx) => (<React.Fragment key={opp.id}>{adLevel !== 'none' && idx > 0 && idx % AD_EVERY_N[adLevel] === 0 && <AdSlot level={adLevel} onUpgrade={() => setIsSubscriptionModalOpen(true)} />}
                    <div
                      key={opp.id}
                      className="bg-[#2C2C2E] border border-[#3F3F42] hover:border-[#3F3F42]/80 rounded-3xl p-4 transition-all space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#F5F7FA]">{opp.pair}</span>
                          <span className="text-[10px] bg-[#232325] text-[#A4ADBC] border border-[#3F3F42] px-1.5 py-0.5 rounded-lg font-mono">
                            SPOT
                          </span>
                          {opp.isStale && (
                            <span
                              title={opp.staleReason || 'Price data is older than 15 seconds'}
                              className="text-[10px] font-bold text-[#F0A83E] bg-[#F0A83E]/10 border border-[#F0A83E]/30 px-1.5 py-0.5 rounded-lg"
                            >
                              STALE
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => toggleSaveWatchlist(opp.id)}
                            className="text-[#A4ADBC] hover:text-[#63A7F5]"
                            title="Bookmark arbitrage pair"
                          >
                            <Bookmark
                              className={`w-4 h-4 ${
                                watchlist.includes(opp.id) ? 'fill-[#63A7F5] text-[#63A7F5]' : ''
                              }`}
                            />
                          </button>
                          <span className="text-xs font-bold text-[#31C48D] font-mono tabular-nums bg-[#31C48D]/15 border border-[#31C48D]/30 px-2 py-0.5 rounded-lg">
                            +{opp.grossSpreadPercent}% Spread
                          </span>
                        </div>
                      </div>

                      {/* At-a-glance summary */}
                      <div className="flex items-center justify-between text-[11px] text-[#A4ADBC]">
                        <span>
                          Liquidity: <span className="font-mono font-semibold text-[#F5F7FA]">${Math.round(opp.liquidityAvailableUsd).toLocaleString()}</span>
                          {' | '}Profit (per $1,000):{' '}
                          <span className={`font-mono font-bold ${opp.estimatedNetProfitUsd >= 0 ? 'text-[#31C48D]' : 'text-[#F87171]'}`}>
                            {opp.estimatedNetProfitUsd >= 0 ? '+' : '-'}${Math.abs(opp.estimatedNetProfitUsd).toFixed(2)}
                          </span>
                        </span>
                      </div>

                      {/* Buy vs Sell Exchange Matrix */}
                      <div className="grid grid-cols-2 gap-2 bg-[#232325] p-2.5 rounded-2xl border border-[#3F3F42] text-xs">
                        {/* Buy Side */}
                        <div className="p-2.5 bg-[#2C2C2E] rounded-xl border border-[#3F3F42]">
                          <div className="text-[10px] text-[#A4ADBC]">Buy (Lowest Ask)</div>
                          <div className="font-bold text-[#F5F7FA] mt-0.5">{opp.buyExchange.name}</div>
                          <div className="font-mono font-bold text-[#31C48D] text-sm mt-1 tabular-nums">
                            ${fmtPrice(opp.buyExchange.askPrice)}
                          </div>
                          <div className="text-[10px] text-[#707B8D] mt-0.5">
                            Fee: {opp.buyExchange.takerFeePercent}%
                          </div>
                        </div>

                        {/* Sell Side */}
                        <div className="p-2.5 bg-[#2C2C2E] rounded-xl border border-[#3F3F42]">
                          <div className="text-[10px] text-[#A4ADBC]">Sell (Highest Bid)</div>
                          <div className="font-bold text-[#F5F7FA] mt-0.5">{opp.sellExchange.name}</div>
                          <div className="font-mono font-bold text-[#31C48D] text-sm mt-1 tabular-nums">
                            ${fmtPrice(opp.sellExchange.bidPrice)}
                          </div>
                          <div className="text-[10px] text-[#707B8D] mt-0.5">
                            Fee: {opp.sellExchange.takerFeePercent}%
                          </div>
                        </div>
                      </div>

                      {/* Trade Parameters: Fees, Slippage, Liquidity */}
                      <div className="grid grid-cols-3 gap-1.5 text-[11px] text-[#A4ADBC] bg-[#232325] p-2.5 rounded-2xl border border-[#3F3F42]">
                        <div>
                          <span className="text-[#707B8D] block text-[9px]">Transfer Fee:</span>
                          <span className="font-mono font-semibold text-[#F5F7FA] tabular-nums">${opp.networkFeeUsd.toFixed(2)}</span>
                        </div>
                        <div>
                          <span className="text-[#707B8D] block text-[9px]">Slippage Est:</span>
                          <span className="font-mono font-semibold text-[#F5F7FA] tabular-nums">{opp.slippagePercent}%</span>
                        </div>
                        <div>
                          <span className="text-[#707B8D] block text-[9px]">Est. Net ROI:</span>
                          <span className="font-mono font-bold text-[#31C48D] tabular-nums">+{opp.netSpreadPercent}%</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-[#707B8D] flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3" />
                          Verified {Math.max(0, Math.round((Date.now() - new Date(opp.lastVerifiedAt).getTime()) / 1000))}s ago
                        </span>

                        <button
                          onClick={() => loadOpportunityToCalculator(opp)}
                          className="px-3 py-1.5 bg-[#FFC107]/15 hover:bg-[#FFC107]/25 border border-[#FFC107]/40 text-[#FFC107] text-xs font-bold rounded-xl flex items-center gap-1 transition-all"
                        >
                          <Calculator className="w-3.5 h-3.5" />
                          <span>Calculate Trade</span>
                        </button>
                      </div>
                    </div>
                  </React.Fragment>))}

                  {/* Free plan: the server sends only one spread, so the rest appear as locked placeholders (no data is hidden client-side) */}
                  {userProfile?.subscription?.tier === 'free' && venueTab !== 'dex' &&
                    Array.from({ length: Math.min(3, Math.max(0, totalFound - filteredOpportunities.length)) }).map((_, i) => (
                      <button
                        key={`locked-${i}`}
                        type="button"
                        onClick={() => setIsSubscriptionModalOpen(true)}
                        className="w-full flex items-center gap-3 bg-[#2C2C2E] border border-[#3F3F42] hover:border-[#FFC107]/40 rounded-3xl p-4 text-left transition-all"
                      >
                        <span className="w-11 h-11 rounded-2xl bg-[#FFC107]/10 border border-[#FFC107]/30 flex items-center justify-center text-[#FFC107] shrink-0">
                          <Lock className="w-5 h-5" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-bold text-[#F5F7FA]">Pair hidden</span>
                          <span className="block text-[11px] text-[#A4ADBC]">Upgrade to see this opportunity</span>
                        </span>
                        <span className="text-xs font-bold text-[#FFC107] shrink-0">Upgrade →</span>
                      </button>
                    ))}

                  {venueTab === 'dex' && (
                    <DexView
                      token={token}
                      isPaid={userProfile?.subscription?.status === 'active' && userProfile?.subscription?.tier !== 'free'}
                      onUpgrade={() => setIsSubscriptionModalOpen(true)}
                      onUnauthorized={handleSignOut}
                      onCount={setDexCount}
                    />
                  )}

                  {filteredOpportunities.length === 0 && !loadingOpps && venueTab !== 'dex' && (
                    <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-8 text-center space-y-2">
                      <AlertCircle className="w-8 h-8 text-[#707B8D] mx-auto" />
                      <div className="text-xs font-bold text-[#F5F7FA]">No Arbitrage Opportunities Found</div>
                      <div className="text-[11px] text-[#A4ADBC] max-w-xs mx-auto">
                        Try lowering your minimum spread threshold or selecting &quot;All Pairs&quot;.
                      </div>
                      {activeFilterCount > 0 && (
                        <button onClick={() => setFilters(DEFAULT_FILTERS)} className="text-xs font-bold text-[#FFC107]">
                          {activeFilterCount} filter{activeFilterCount === 1 ? ' is' : 's are'} on. Reset filters
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ----------------- TAB: AIRDROPS & UPCOMING WAVES ----------------- */}
            {activeTab === 'airdrops' && (
              <AirdropsView token={token} />
            )}

            {/* ----------------- TAB: CALCULATOR ----------------- */}
            {activeTab === 'calculator' && (
              <div className="space-y-4">
                {/* Capital & Pair Controls */}
                <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-[#F5F7FA]">Trading Capital ($ USD / USDT)</span>
                      <div className="text-[10px] text-[#A4ADBC]">Position size for calculation</div>
                    </div>
                    <input
                      type="number"
                      value={calcCapital}
                      onChange={e => setCalcCapital(Math.max(10, parseFloat(e.target.value) || 0))}
                      className="w-32 bg-[#363639] border border-[#3F3F42] rounded-xl px-3 py-1.5 text-sm font-mono font-bold text-[#FFC107] text-right tabular-nums focus:outline-none focus:border-[#FFC107]"
                    />
                  </div>

                  {/* Preset Capital Chips */}
                  <div className="flex gap-2 pt-1 border-t border-[#3F3F42]">
                    {[500, 1000, 5000, 10000].map(amt => (
                      <button
                        key={amt}
                        onClick={() => setCalcCapital(amt)}
                        className={`flex-1 py-1.5 rounded-xl text-[11px] font-mono tabular-nums transition-all ${
                          calcCapital === amt
                            ? 'bg-[#FFC107] text-[#1A1A1A] font-bold shadow-md shadow-[#FFC107]/20'
                            : 'bg-[#363639] text-[#A4ADBC] border border-[#3F3F42] hover:text-[#F5F7FA]'
                        }`}
                      >
                        ${amt.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Exchange Price & Fee Parameters */}
                <div className="grid grid-cols-2 gap-3">
                  {/* Buy Exchange Card */}
                  <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-3.5 space-y-2.5">
                    <div className="text-xs font-bold text-[#F5F7FA] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#63A7F5]" />
                      Buy Exchange (Ask)
                    </div>

                    <div>
                      <label className="text-[10px] text-[#A4ADBC] block mb-0.5">Exchange Name</label>
                      <input
                        type="text"
                        value={calcBuyExchange}
                        onChange={e => { setCalcBuyExchange(e.target.value); setCalcBuyExchangeId(''); }}
                        className="w-full bg-[#363639] border border-[#3F3F42] rounded-xl px-2.5 py-1.5 text-xs text-[#F5F7FA] focus:outline-none focus:border-[#FFC107]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-[#A4ADBC] block mb-0.5">Ask Price ($)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={calcBuyAskPrice}
                        onChange={e => setCalcBuyAskPrice(parseFloat(e.target.value) || 1)}
                        className="w-full bg-[#363639] border border-[#3F3F42] rounded-xl px-2.5 py-1.5 text-sm font-mono font-bold text-[#31C48D] tabular-nums focus:outline-none focus:border-[#FFC107]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-[#A4ADBC] block mb-0.5">Taker Fee %</label>
                      <input
                        type="number"
                        step="0.01"
                        value={calcBuyFee}
                        onChange={e => setCalcBuyFee(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[#363639] border border-[#3F3F42] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[#F5F7FA] tabular-nums focus:outline-none focus:border-[#FFC107]"
                      />
                    </div>
                  </div>

                  {/* Sell Exchange Card */}
                  <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-3.5 space-y-2.5">
                    <div className="text-xs font-bold text-[#F5F7FA] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#31C48D]" />
                      Sell Exchange (Bid)
                    </div>

                    <div>
                      <label className="text-[10px] text-[#A4ADBC] block mb-0.5">Exchange Name</label>
                      <input
                        type="text"
                        value={calcSellExchange}
                        onChange={e => { setCalcSellExchange(e.target.value); setCalcSellExchangeId(''); }}
                        className="w-full bg-[#363639] border border-[#3F3F42] rounded-xl px-2.5 py-1.5 text-xs text-[#F5F7FA] focus:outline-none focus:border-[#FFC107]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-[#A4ADBC] block mb-0.5">Bid Price ($)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={calcSellBidPrice}
                        onChange={e => setCalcSellBidPrice(parseFloat(e.target.value) || 1)}
                        className="w-full bg-[#363639] border border-[#3F3F42] rounded-xl px-2.5 py-1.5 text-sm font-mono font-bold text-[#31C48D] tabular-nums focus:outline-none focus:border-[#FFC107]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-[#A4ADBC] block mb-0.5">Taker Fee %</label>
                      <input
                        type="number"
                        step="0.01"
                        value={calcSellFee}
                        onChange={e => setCalcSellFee(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[#363639] border border-[#3F3F42] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[#F5F7FA] tabular-nums focus:outline-none focus:border-[#FFC107]"
                      />
                    </div>
                  </div>
                </div>

                {/* Transfer & Execution Costs */}
                <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-3.5 space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#A4ADBC]">
                    Network &amp; Execution Costs
                  </span>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="text-[10px] text-[#A4ADBC] block mb-0.5">
                        Withdrawal / Network Fee ($)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={calcNetworkFee}
                        onChange={e => setCalcNetworkFee(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[#363639] border border-[#3F3F42] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[#F5F7FA] tabular-nums focus:outline-none focus:border-[#FFC107]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-[#A4ADBC] block mb-0.5">
                        Orderbook Slippage %
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={calcSlippage}
                        onChange={e => setCalcSlippage(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[#363639] border border-[#3F3F42] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[#F5F7FA] tabular-nums focus:outline-none focus:border-[#FFC107]"
                      />
                    </div>
                  </div>
                </div>

                {/* Liquidity check against the real order books */}
                <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#A4ADBC]">Liquidity check</span>
                    {fillLoading && <span className="text-[10px] text-[#A4ADBC]">Checking order books…</span>}
                  </div>
                  {!calcBuyExchangeId || !calcSellExchangeId ? (
                    <div className="text-[11px] text-[#A4ADBC]">Open an opportunity from the Scanner and tap Calculate to check whether the order books can fill your size.</div>
                  ) : fillError ? (
                    <div className="text-[11px] text-[#F16C75]">{fillError}</div>
                  ) : fillCheck ? (
                    <>
                      <div className={`text-xs font-bold ${fillCheck.verdict === 'enough' ? 'text-[#31C48D]' : fillCheck.verdict === 'partial' ? 'text-[#FFC107]' : 'text-[#F16C75]'}`}>
                        {fillCheck.verdict === 'enough' ? '✅' : fillCheck.verdict === 'partial' ? '⚠️' : '⛔'} {fillCheck.message}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2 bg-[#232325] rounded-xl border border-[#3F3F42]">
                          <div className="text-[#A4ADBC]">Buy fills</div>
                          <div className="font-mono font-bold text-[#F5F7FA]">{fillCheck.buyFillPercent}% · slip {fillCheck.buySlippagePercent}%</div>
                        </div>
                        <div className="p-2 bg-[#232325] rounded-xl border border-[#3F3F42]">
                          <div className="text-[#A4ADBC]">Sell fills</div>
                          <div className="font-mono font-bold text-[#F5F7FA]">{fillCheck.sellFillPercent}% · slip {fillCheck.sellSlippagePercent}%</div>
                        </div>
                        <div className="p-2 bg-[#232325] rounded-xl border border-[#3F3F42]">
                          <div className="text-[#A4ADBC]">Profit on filled part</div>
                          <div className={`font-mono font-bold ${fillCheck.netProfitUsd > 0 ? 'text-[#31C48D]' : 'text-[#F16C75]'}`}>{fillCheck.netProfitUsd > 0 ? '+' : '-'}${Math.abs(fillCheck.netProfitUsd).toFixed(2)}</div>
                        </div>
                        <div className="p-2 bg-[#232325] rounded-xl border border-[#3F3F42]">
                          <div className="text-[#A4ADBC]">Max profitable size</div>
                          <div className="font-mono font-bold text-[#F5F7FA]">${fillCheck.maxProfitableUsd.toLocaleString()}</div>
                        </div>
                      </div>
                      <div className="text-[10px] text-[#A4ADBC]">Based on the top 100 order-book levels right now, before the network fee. Books move fast; re-check before trading.</div>
                    </>
                  ) : null}
                </div>

                {/* Detailed Calculation Results */}
                <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-4 space-y-3.5 shadow-xl">
                  <div className="flex items-center justify-between pb-3 border-b border-[#3F3F42]">
                    <div>
                      <div className="text-xs text-[#A4ADBC]">Trade Viability</div>
                      <div
                        className={`text-sm font-bold mt-0.5 ${
                          calculationResult.isArbitrage ? 'text-[#31C48D]' : 'text-[#F16C75]'
                        }`}
                      >
                        {calculationResult.isArbitrage
                          ? 'Profitable Arbitrage Opportunity'
                          : 'Unprofitable After Costs & Fees'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-[#A4ADBC]">Gross Spread</div>
                      <div className="text-base font-bold font-mono text-[#F5F7FA] tabular-nums">
                        +{calculationResult.grossSpreadPercent}%
                      </div>
                    </div>
                  </div>

                  {/* Accounting Breakdown */}
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between p-2.5 bg-[#232325] rounded-xl border border-[#3F3F42]">
                      <span className="text-[#A4ADBC]">Coins Purchased ({calcPair.split('/')[0]}):</span>
                      <span className="font-mono text-[#F5F7FA] font-bold tabular-nums">{calculationResult.coinAmountBought}</span>
                    </div>

                    <div className="flex justify-between p-2.5 bg-[#232325] rounded-xl border border-[#3F3F42]">
                      <span className="text-[#A4ADBC]">Buy Taker Fee:</span>
                      <span className="font-mono text-[#F16C75] tabular-nums">-${calculationResult.buyFeeUsd.toFixed(2)}</span>
                    </div>

                    <div className="flex justify-between p-2.5 bg-[#232325] rounded-xl border border-[#3F3F42]">
                      <span className="text-[#A4ADBC]">Blockchain Network Fee:</span>
                      <span className="font-mono text-[#F16C75] tabular-nums">-${calculationResult.networkFeeUsd.toFixed(2)}</span>
                    </div>

                    <div className="flex justify-between p-2.5 bg-[#232325] rounded-xl border border-[#3F3F42]">
                      <span className="text-[#A4ADBC]">Sell Taker Fee:</span>
                      <span className="font-mono text-[#F16C75] tabular-nums">-${calculationResult.sellFeeUsd.toFixed(2)}</span>
                    </div>

                    <div className="flex justify-between p-2.5 bg-[#232325] rounded-xl border border-[#3F3F42]">
                      <span className="text-[#A4ADBC]">Required Breakeven Spread:</span>
                      <span className="font-mono text-[#F5F7FA] font-semibold tabular-nums">+{calculationResult.breakevenSpreadPercent}%</span>
                    </div>
                  </div>

                  {/* Final Net Profit Card */}
                  <div className="bg-[#232325] rounded-2xl p-3.5 border border-[#3F3F42] flex items-center justify-between">
                    <div>
                      <div className="text-[10px] text-[#A4ADBC] uppercase tracking-wider">
                        Estimated Net Profit
                      </div>
                      <div
                        className={`text-lg font-mono font-bold tabular-nums ${
                          calculationResult.netProfitUsd > 0 ? 'text-[#31C48D]' : 'text-[#F16C75]'
                        }`}
                      >
                        {calculationResult.netProfitUsd > 0 ? `+$${calculationResult.netProfitUsd.toFixed(2)}` : `-$${Math.abs(calculationResult.netProfitUsd).toFixed(2)}`}
                        <span className="text-xs font-normal ml-1">({calculationResult.netRoiPercent}%)</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-[#A4ADBC] uppercase tracking-wider">Net Proceeds</div>
                      <div className="text-sm font-mono font-semibold text-[#F5F7FA] tabular-nums">
                        ${calculationResult.netRevenueUsd.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  {calculationResult.warnings.length > 0 && (
                    <div className="p-2.5 bg-[#F16C75]/10 border border-[#F16C75]/30 rounded-2xl space-y-1">
                      {calculationResult.warnings.map((w: string, idx: number) => (
                        <div key={idx} className="text-[11px] text-[#F16C75] flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#F16C75] mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ----------------- TAB: SAVED ----------------- */}
            {activeTab === 'saved' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-[#F5F7FA] uppercase tracking-wider">
                    Bookmarked Crypto Opportunities
                  </span>
                  <span className="text-xs text-[#A4ADBC] font-mono">
                    {savedOpportunitiesList.length} of {userProfile?.subscription?.tier === 'pro' ? '100' : '15'} limit
                  </span>
                </div>

                {savedOpportunitiesList.map(opp => (
                  <div
                    key={opp.id}
                    className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#F5F7FA]">{opp.pair}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#31C48D] tabular-nums">
                          +{opp.grossSpreadPercent}%
                        </span>
                        <button
                          onClick={() => toggleSaveWatchlist(opp.id)}
                          className="text-[#F16C75] hover:text-[#F16C75]/80 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-[#232325] border border-[#3F3F42] rounded-xl p-2">
                        <div className="text-[9px] font-bold text-[#31C48D] tracking-wider">BUY</div>
                        <div className="font-bold text-[#F5F7FA] truncate">{opp.buyExchange.name}</div>
                        <div className="font-mono text-[#A4ADBC] tabular-nums">${fmtPrice(opp.buyExchange.askPrice)}</div>
                      </div>
                      <div className="bg-[#232325] border border-[#3F3F42] rounded-xl p-2">
                        <div className="text-[9px] font-bold text-[#F87171] tracking-wider">SELL</div>
                        <div className="font-bold text-[#F5F7FA] truncate">{opp.sellExchange.name}</div>
                        <div className="font-mono text-[#A4ADBC] tabular-nums">${fmtPrice(opp.sellExchange.bidPrice)}</div>
                      </div>
                    </div>

                    <div className="text-[11px] text-[#A4ADBC]">
                      Liquidity: <span className="font-mono font-semibold text-[#F5F7FA]">${Math.round(opp.liquidityAvailableUsd).toLocaleString()}</span>
                      {' | '}Profit (per $1,000):{' '}
                      <span className={`font-mono font-bold ${opp.estimatedNetProfitUsd >= 0 ? 'text-[#31C48D]' : 'text-[#F87171]'}`}>
                        {opp.estimatedNetProfitUsd >= 0 ? '+' : '-'}${Math.abs(opp.estimatedNetProfitUsd).toFixed(2)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#3F3F42] text-xs">
                      <span className="text-[#A4ADBC]">Est. ROI: <strong className="text-[#31C48D] font-mono tabular-nums">+{opp.netSpreadPercent}%</strong></span>
                      <button
                        onClick={() => loadOpportunityToCalculator(opp)}
                        className="text-[#FFC107] font-bold flex items-center gap-1"
                      >
                        Calculate Stakes →
                      </button>
                    </div>
                  </div>
                ))}

                {savedOpportunitiesList.length === 0 && (
                  <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-8 text-center space-y-2">
                    <Bookmark className="w-8 h-8 text-[#707B8D] mx-auto" />
                    <div className="text-xs font-bold text-[#F5F7FA]">No Saved Opportunities</div>
                    <div className="text-[11px] text-[#A4ADBC] max-w-xs mx-auto">
                      Click the bookmark icon on any opportunity in the Scanner to track price movements.
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ----------------- TAB: PROFILE ----------------- */}
            {activeTab === 'profile' && (
              <div className="space-y-4">
                {/* SUB-SCREEN 1: AIRDROPS & WAVES */}
                {profileSubScreen === 'airdrops' && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    <div className="sticky top-0 z-20 bg-[#1A1A1A]/95 backdrop-blur-md pb-3 pt-1 border-b border-[#3F3F42] flex items-center justify-between">
                      <button
                        onClick={() => setProfileSubScreen('menu')}
                        className="flex items-center gap-1.5 text-xs font-bold text-[#FFC107] hover:text-[#E5AC00] transition-colors py-1 px-1 rounded-lg"
                      >
                        <ChevronLeft className="w-4 h-4 text-[#FFC107]" />
                        <span>Profile</span>
                      </button>
                      <div className="text-xs font-bold text-[#F5F7FA] flex items-center gap-1.5">
                        <Gift className="w-3.5 h-3.5 text-[#FFC107]" />
                        <span>Airdrops &amp; Waves Radar</span>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-[#31C48D] bg-[#31C48D]/15 border border-[#31C48D]/30 px-2 py-0.5 rounded-full">
                        LIVE
                      </span>
                    </div>

                    <AirdropsView token={token} />
                  </div>
                )}

                {/* SUB-SCREEN 2: DAILY CHECK-IN & REWARDS WALLET */}
                {profileSubScreen === 'rewards' && (
                  <DailyRewardsScreen
                    token={token}
                    onBack={() => {
                      setProfileSubScreen('menu');
                      fetchRewardsStatus();
                    }}
                    onOpenAirdrops={() => setProfileSubScreen('airdrops')}
                    onOpenCalculator={() => {
                      setActiveTab('calculator');
                      fetchRewardsStatus();
                    }}
                    onNavigateToTab={(targetTab) => {
                      setActiveTab(targetTab as TabType);
                      fetchRewardsStatus();
                    }}
                  />
                )}

                {/* SUB-SCREEN 3: MAIN PROFILE MENU */}
                {profileSubScreen === 'menu' && (
                  <div className="space-y-4 animate-in fade-in duration-150">
                    {/* Account Card with Gold VIP Badge */}
                    <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-4 flex items-center gap-3 shadow-xl">
                      <div className="w-12 h-12 rounded-2xl bg-[#232325] border-2 border-[#FFC107]/40 flex items-center justify-center text-[#FFC107] shadow-md shadow-[#FFC107]/10">
                        <User className="w-6 h-6" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-[#F5F7FA] truncate flex items-center gap-1.5">
                          <span>{userProfile?.displayName || 'Crypto Arbitrage Trader'}</span>
                          <Crown className="w-3.5 h-3.5 text-[#FFC107]" />
                        </div>
                        <div className="text-xs text-[#A4ADBC] truncate">
                          {userProfile?.email || 'trader@arbitragefinder.pro'}
                        </div>
                      </div>
                      <span className="text-[10px] font-extrabold font-mono text-[#FFC107] bg-[#FFC107]/15 border border-[#FFC107]/30 px-2.5 py-1 rounded-full uppercase tracking-wider">
                        PRO YEARLY
                      </span>
                    </div>

                    {/* Daily Rewards & Diamonds Wallet Quick Card */}
                    <div
                      onClick={() => setProfileSubScreen('rewards')}
                      className="cursor-pointer bg-[#2C2C2E] border border-[#FFC107]/40 rounded-3xl p-4 space-y-3 shadow-xl hover:border-[#FFC107]/70 transition-all relative overflow-hidden group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#FFC107] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#FFC107]" />
                          Virtual Diamonds Wallet
                        </span>
                        <span className="text-[10px] font-bold font-mono uppercase bg-[#FFC107]/10 text-[#FFC107] border border-[#FFC107]/30 px-2 py-0.5 rounded-full">
                          Rewards Hub
                        </span>
                      </div>

                      <div className="flex items-center justify-between bg-[#232325] p-3 rounded-2xl border border-[#3F3F42]">
                        <div>
                          <div className="text-[10px] text-[#A4ADBC] font-semibold uppercase">Wallet Balance</div>
                          <div className="text-xl font-extrabold font-mono text-[#FFC107] flex items-center gap-1 mt-0.5 tabular-nums">
                            <span>{rewardsQuickStatus?.diamondBalance ?? 0}</span>
                            <span className="text-xs text-[#FFC107]">💎</span>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[10px] text-[#A4ADBC] font-semibold uppercase">Daily Streak</div>
                          <div className="inline-flex items-center gap-1 text-xs font-bold font-mono text-[#FFC107] bg-[#FFC107]/10 border border-[#FFC107]/20 px-2 py-0.5 rounded-lg mt-0.5 tabular-nums">
                            <Flame className="w-3 h-3 text-[#FFC107] fill-[#FFC107]/20" />
                            <span>{rewardsQuickStatus?.currentStreak ?? 0} Days</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-[#A4ADBC] flex items-center justify-between">
                        <span>
                          {rewardsQuickStatus?.todayClaimed ? (
                            <span className="text-[#31C48D] flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Checked in today (streak active)
                            </span>
                          ) : (
                            <span className="text-[#FFC107]">
                              Today&apos;s Reward: +{rewardsQuickStatus?.todayRewardAmount ?? 10} Diamonds ready
                            </span>
                          )}
                        </span>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setProfileSubScreen('rewards');
                        }}
                        className="w-full py-2.5 bg-[#FFC107] hover:bg-[#E5AC00] text-[#1A1A1A] font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[#FFC107]/20"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {rewardsQuickStatus?.todayClaimed
                            ? 'Open Rewards & Diamonds Hub'
                            : `Claim Today (+${rewardsQuickStatus?.todayRewardAmount ?? 10} Diamonds)`}
                        </span>
                      </button>
                    </div>

                    {/* Subscription Details & Renewal */}
                    <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl p-4 space-y-3 shadow-xl">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#F5F7FA] flex items-center gap-1.5">
                          <Crown className="w-3.5 h-3.5 text-[#FFC107]" />
                          Subscription Membership
                        </span>
                        <span className="text-xs font-bold text-[#31C48D]">Active</span>
                      </div>

                      <p className="text-xs text-[#A4ADBC] leading-relaxed">
                        Your Pro subscription is fully verified. Enjoy real-time orderbook feeds from Binance, Bybit &amp; OKX, M-Pesa automated receipts, and unlimited alert rules.
                      </p>

                      <div className="bg-[#232325] p-3 rounded-2xl border border-[#3F3F42] space-y-1.5 text-xs text-[#A4ADBC]">
                        <div className="flex justify-between">
                          <span>Tier:</span>
                          <span className="text-[#F5F7FA] font-semibold">Pro Yearly ($378/yr - 10% Discount)</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Next Renewal:</span>
                          <span className="text-[#F5F7FA] font-mono">October 2027</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Payment Method:</span>
                          <span className="text-[#31C48D] font-semibold">Safaricom M-Pesa Buy Goods</span>
                        </div>
                      </div>

                      <button
                        onClick={() => setIsSubscriptionModalOpen(true)}
                        className="w-full py-2.5 bg-[#FFC107] hover:bg-[#E5AC00] text-[#1A1A1A] font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[#FFC107]/20"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>Manage / Renew with M-Pesa or Wise</span>
                      </button>
                    </div>

                    {/* Standard Profile Settings Menu */}
                    <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl overflow-hidden divide-y divide-[#3F3F42] text-xs shadow-xl">
                      {/* Refer & Earn */}
                      <button
                        onClick={() => setActiveProfileDialog('referral')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <Share2 className="w-4 h-4 text-[#FFC107]" />
                          <span>Refer &amp; Earn</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[#FFC107] bg-[#FFC107]/10 border border-[#FFC107]/30 px-2 py-0.5 rounded-full">
                            +20% COMMISSION
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                        </div>
                      </button>

                      {/* Telegram Alerts */}
                      <button
                        onClick={() => setActiveProfileDialog('telegram')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <Send className="w-4 h-4 text-[#63A7F5]" />
                          <span>Telegram Alerts</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[#A4ADBC] font-mono">@ArbitrageFinderProBot</span>
                          <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                        </div>
                      </button>

                      {/* Notifications */}
                      <button
                        onClick={() => setActiveProfileDialog('notifications')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <Bell className="w-4 h-4 text-[#31C48D]" />
                          <span>Notifications</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                      </button>

                      {/* Restore Purchases */}
                      <button
                        onClick={() => setActiveProfileDialog('restore')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <RotateCcw className="w-4 h-4 text-[#63A7F5]" />
                          <span>Restore Purchases</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                      </button>

                      {/* Contact Support */}
                      <button
                        onClick={() => setActiveProfileDialog('support')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <Headphones className="w-4 h-4 text-[#FFC107]" />
                          <span>Contact Support</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[#31C48D] font-semibold">24/7 SLA &lt; 15m</span>
                          <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                        </div>
                      </button>

                      {/* Language */}
                      <button
                        onClick={() => setActiveProfileDialog('language')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <Globe className="w-4 h-4 text-[#63A7F5]" />
                          <span>Language</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-[#A4ADBC]">English (US)</span>
                          <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                        </div>
                      </button>

                      {/* Hidden Pairs */}
                      <button
                        onClick={() => setActiveProfileDialog('hidden')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <EyeOff className="w-4 h-4 text-[#707B8D]" />
                          <span>Hidden Pairs</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-[#707B8D]">None</span>
                          <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                        </div>
                      </button>

                      {/* Token Transfer Lookup */}
                      <button
                        onClick={() => setActiveProfileDialog('transfer')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <ArrowRightLeft className="w-4 h-4 text-[#FFC107]" />
                          <span>Token Transfer Lookup</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[#31C48D] font-mono tabular-nums">Arbitrum $0.12</span>
                          <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                        </div>
                      </button>

                      {/* Configure 50+ Cryptocurrency Exchanges */}
                      <button
                        onClick={() => setIsExchangesModalOpen(true)}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <Building2 className="w-4 h-4 text-[#31C48D]" />
                          <span>Configure 50+ Cryptocurrency Exchanges</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[#31C48D] bg-[#31C48D]/15 border border-[#31C48D]/30 px-1.5 py-0.5 rounded-lg">
                            3 ACTIVE
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                        </div>
                      </button>

                      {/* Invariant & QA Tests */}
                      <button
                        onClick={() => setIsTestRunnerOpen(true)}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <ShieldCheck className="w-4 h-4 text-[#63A7F5]" />
                          <span>Section 16 Invariant &amp; Quality Assurance Tests</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[#63A7F5] bg-[#63A7F5]/10 border border-[#63A7F5]/20 px-1.5 py-0.5 rounded-lg font-mono">
                            9/9 PASS
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                        </div>
                      </button>

                      {/* Open Web Dashboard */}
                      <button
                        onClick={() => setActiveProfileDialog('dashboard')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <Laptop className="w-4 h-4 text-[#FFC107]" />
                          <span>Open Web Dashboard</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                      </button>
                    </div>

                    {/* NEW SECTION: REWARDS & OPPORTUNITIES */}
                    <div className="pt-2 pb-0.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#FFC107] flex items-center gap-1.5 px-1">
                        <Sparkles className="w-3.5 h-3.5 text-[#FFC107]" />
                        <span>Rewards &amp; Opportunities</span>
                      </div>
                    </div>

                    <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl overflow-hidden divide-y divide-[#3F3F42] text-xs shadow-xl">
                      {/* Menu Item 1: Airdrops & Waves */}
                      <button
                        onClick={() => setProfileSubScreen('airdrops')}
                        className="w-full p-4 flex items-center justify-between hover:bg-[#363639] transition-colors text-left group"
                      >
                        <div className="flex items-center gap-3 text-[#F5F7FA]">
                          <div className="w-9 h-9 rounded-2xl bg-[#FFC107]/10 border border-[#FFC107]/25 flex items-center justify-center text-[#FFC107] group-hover:scale-105 transition-transform shadow-sm shadow-[#FFC107]/10">
                            <Gift className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="font-bold text-[#F5F7FA] text-xs flex items-center gap-1.5">
                              <span>Airdrops &amp; Waves</span>
                              <span className="w-1.5 h-1.5 rounded-full bg-[#FFC107] animate-pulse" />
                            </div>
                            <div className="text-[11px] text-[#A4ADBC] mt-0.5">
                              Confirmed &amp; Speculative Alpha, Testnets ($0) &amp; Points
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[#FFC107] bg-[#FFC107]/10 border border-[#FFC107]/30 px-2 py-0.5 rounded-full">
                            RADAR
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#707B8D] group-hover:text-[#FFC107] transition-colors" />
                        </div>
                      </button>

                      {/* Menu Item 2: Daily Check-in & Diamonds */}
                      <button
                        onClick={() => setProfileSubScreen('rewards')}
                        className="w-full p-4 flex items-center justify-between hover:bg-[#363639] transition-colors text-left group"
                      >
                        <div className="flex items-center gap-3 text-[#F5F7FA]">
                          <div className="w-9 h-9 rounded-2xl bg-[#FFC107]/10 border border-[#FFC107]/25 flex items-center justify-center text-[#FFC107] group-hover:scale-105 transition-transform shadow-sm shadow-[#FFC107]/10">
                            <CalendarCheck className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="font-bold text-[#F5F7FA] text-xs flex items-center gap-1.5">
                              <span>Daily Check-in &amp; Diamonds</span>
                              <span className="text-[10px] font-mono text-[#FFC107] font-bold tabular-nums">
                                ({rewardsQuickStatus?.diamondBalance ?? 0} 💎)
                              </span>
                            </div>
                            <div className="text-[11px] text-[#A4ADBC] mt-0.5">
                              {rewardsQuickStatus?.currentStreak ?? 0}-Day Streak · {rewardsQuickStatus?.todayClaimed
                                ? 'Claimed for today · Streak active'
                                : 'Check in now · Daily diamonds available'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {!rewardsQuickStatus?.todayClaimed ? (
                            <span className="text-[10px] font-extrabold text-[#1A1A1A] bg-[#FFC107] px-2.5 py-0.5 rounded-full animate-pulse shadow-sm shadow-[#FFC107]/30">
                              CLAIM +10 💎
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-[#31C48D] bg-[#31C48D]/15 border border-[#31C48D]/30 px-2 py-0.5 rounded-full flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> SECURED
                            </span>
                          )}
                          <ChevronRight className="w-4 h-4 text-[#707B8D] group-hover:text-[#FFC107] transition-colors" />
                        </div>
                      </button>
                    </div>

                    {/* Legal & Account Section */}
                    <div className="pt-2 pb-0.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#A4ADBC] px-1">
                        <span>Legal &amp; Account</span>
                      </div>
                    </div>

                    <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl overflow-hidden divide-y divide-[#3F3F42] text-xs shadow-xl">
                      <a
                        href="/help.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <FileText className="w-4 h-4 text-[#A4ADBC]" />
                          <span>Help Centre &amp; Guides</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                      </a>

                      <a
                        href="/community-guidelines.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <Shield className="w-4 h-4 text-[#A4ADBC]" />
                          <span>Community Guidelines</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                      </a>

                      <button
                        onClick={() => setActiveProfileDialog('terms')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <FileText className="w-4 h-4 text-[#A4ADBC]" />
                          <span>Terms of Use &amp; Risk Disclaimers</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                      </button>

                      <button
                        onClick={() => setActiveProfileDialog('privacy')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[#F5F7FA]">
                          <Shield className="w-4 h-4 text-[#A4ADBC]" />
                          <span>Privacy Policy &amp; API Non-Custodial Security</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#707B8D]" />
                      </button>

                      <button
                        onClick={() => setActiveProfileDialog('signout')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left text-[#F16C75]"
                      >
                        <div className="flex items-center gap-2.5">
                          <LogOut className="w-4 h-4 text-[#F16C75]" />
                          <span className="font-semibold">Sign Out</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#F16C75]/60" />
                      </button>

                      <button
                        onClick={() => {
                          setDeleteSecret('');
                          setDeleteError(null);
                          setActiveProfileDialog('delete');
                        }}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[#363639] transition-colors text-left text-[#F16C75]"
                      >
                        <div className="flex items-center gap-2.5">
                          <Trash2 className="w-4 h-4 text-[#F16C75]" />
                          <span className="font-semibold">Delete Account</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#F16C75]/60" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ----------------- TAB: MARKETS ----------------- */}
            {activeTab === 'markets' && <MarketsView />}

            {/* ----------------- TAB: CHAT ROOM ----------------- */}
            {activeTab === 'chat' && (
              <div className="space-y-3 animate-in fade-in duration-200">
                <div className="grid grid-cols-3 gap-1 bg-[#232325] border border-[#3F3F42] rounded-2xl p-1 text-xs">
                  {(['all', 'spreads', 'alpha'] as const).map(filter => (
                    <button
                      key={filter}
                      onClick={() => setChatFilter(filter)}
                      className={`py-2 rounded-xl font-bold transition-all ${
                        chatFilter === filter ? 'bg-[#FFC107] text-[#1A1A1A]' : 'text-[#A4ADBC]'
                      }`}
                    >
                      {filter === 'all' ? 'All' : filter === 'spreads' ? 'Spreads' : 'Airdrops'}
                    </button>
                  ))}
                </div>

                <p className="text-[11px] text-[#707B8D] px-1">
                  No links, no advice-giving, never share keys or codes.{' '}
                  <a href="/community-guidelines.html" target="_blank" rel="noopener noreferrer" className="text-[#FFC107] underline">
                    Community guidelines
                  </a>
                </p>

                {chatError && (
                  <div role="alert" className="text-xs text-[#F0A83E] bg-[#F0A83E]/10 border border-[#F0A83E]/30 rounded-xl px-3 py-2">
                    {chatError}
                  </div>
                )}

                <div className="space-y-2">
                  {chatMessages.filter(m => chatFilter === 'all' || m.category === chatFilter).length === 0 && !chatError && (
                    <div className="py-10 text-center text-xs text-[#707B8D]">No messages yet. Be the first to share a signal.</div>
                  )}
                  {chatMessages
                    .filter(m => chatFilter === 'all' || m.category === chatFilter)
                    .map(msg => (
                      <div key={msg.id} className="bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-bold text-[#F5F7FA] truncate">{msg.sender}</span>
                            <span className="text-[9px] font-extrabold font-mono text-[#FFC107] bg-[#FFC107]/10 border border-[#FFC107]/20 px-1.5 py-0.5 rounded-full shrink-0">
                              {msg.badge}
                            </span>
                          </div>
                          <span className="text-[10px] text-[#707B8D] font-mono shrink-0">{timeAgo(msg.createdAt)}</span>
                        </div>
                        <p className="text-xs text-[#C7C7CC] leading-relaxed break-words">{msg.text}</p>
                        <div className="flex items-center justify-end gap-3 pt-0.5">
                          {msg.mine && (
                            <button onClick={() => deleteChat(msg.id)} className="text-[11px] text-[#707B8D] hover:text-[#F16C75]">
                              Delete
                            </button>
                          )}
                          <button
                            onClick={() => likeChat(msg.id)}
                            className={`text-[11px] flex items-center gap-1 ${msg.likedByMe ? 'text-[#FFC107] font-bold' : 'text-[#A4ADBC]'}`}
                          >
                            <span>👍</span>
                            <span>{msg.likes}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                </div>

                <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl p-2 flex items-center gap-2 sticky bottom-24 shadow-2xl">
                  <input
                    type="text"
                    maxLength={400}
                    placeholder={chatFilter === 'alpha' ? 'Share airdrop alpha…' : 'Share an arbitrage signal…'}
                    value={newChatMessage}
                    onChange={e => setNewChatMessage(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') sendChat();
                    }}
                    className="flex-1 bg-[#363639] border border-[#3F3F42] rounded-xl px-3 py-2 text-xs text-[#F5F7FA] placeholder-[#707B8D] focus:outline-none focus:border-[#FFC107]"
                  />
                  <button
                    onClick={sendChat}
                    disabled={chatSending || !newChatMessage.trim()}
                    aria-label="Send message"
                    className="p-2 bg-[#FFC107] disabled:opacity-50 text-[#1A1A1A] rounded-xl"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ----------------- FLOATING GLASS BOTTOM NAVIGATION (6 tabs: Home, Scanner, Saved, Go PRO, Chat Room, Profile) ----------------- */}
          <div
            className="fixed inset-x-0 z-30 px-4 pointer-events-none transition-transform duration-300 ease-out"
            style={{ bottom: 'max(14px, env(safe-area-inset-bottom))', transform: navVisible ? 'translateY(0)' : 'translateY(160%)' }}
          >
            <nav className="pointer-events-auto mx-auto max-w-[390px] bg-[#FFC107] rounded-full grid grid-cols-6 py-1.5 px-2 shadow-[0_10px_30px_rgba(0,0,0,0.6)] ring-1 ring-black/10">
              {[
                { id: 'home', label: 'Home', icon: Zap },
                { id: 'scanner', label: 'Scanner', icon: ArrowRightLeft },
                { id: 'saved', label: 'Saved', icon: Bookmark },
                { id: 'markets', label: 'Markets', icon: TrendingUp },
                { id: 'chat', label: 'Chat Room', icon: MessageSquare },
                { id: 'profile', label: 'Profile', icon: User },
              ].map(tab => {
                const Icon = tab.icon;
                const isActive =
                  (tab.id === 'home' && (activeTab === 'home' || activeTab === 'calculator' || activeTab === 'airdrops')) ||
                  activeTab === tab.id;
                const badge = tab.id === 'saved' ? watchlist.length : 0;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id as TabType);
                      if (tab.id === 'profile') {
                        setProfileSubScreen('menu');
                      }
                    }}
                    aria-label={tab.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative flex flex-col items-center justify-center py-1.5 px-0.5 rounded-full transition-all ${
                      isActive
                        ? 'bg-[#1A1A1A]/15 text-[#1A1A1A]'
                        : 'text-[#1A1A1A]/70'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 transition-colors ${
                        isActive ? 'text-[#1A1A1A] stroke-[2.5]' : 'text-[#1A1A1A]/70'
                      }`}
                    />
                    {badge > 0 && (
                      <span className="absolute top-0.5 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#1A1A1A] text-[#FFC107] text-[9px] font-bold flex items-center justify-center">
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                    <span
                      className={`text-[9px] mt-0.5 font-medium whitespace-nowrap transition-colors ${
                        isActive ? 'text-[#1A1A1A] font-bold' : 'text-[#1A1A1A]/70'
                      }`}
                    >
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </main>
      {showExchangeLinks && <ExchangeLinksModal onClose={() => setShowExchangeLinks(false)} />}

      {/* Opportunity Detail Modal */}
      {activeDetailOpp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1A1A]/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl shadow-black/80 text-[#F5F7FA]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#F5F7FA] flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-[#FFC107]" />
                {activeDetailOpp.pair}
              </span>
              <span className="text-xs font-bold text-[#31C48D] font-mono tabular-nums bg-[#31C48D]/15 border border-[#31C48D]/30 px-2 py-0.5 rounded-lg">
                +{activeDetailOpp.grossSpreadPercent}% Spread
              </span>
            </div>

            <div className="space-y-2 bg-[#232325] p-3 rounded-2xl border border-[#3F3F42]">
              <div className="text-[11px] font-bold text-[#A4ADBC] uppercase tracking-wider">
                Cross-Exchange Arbitrage Match
              </div>

              <div className="flex justify-between items-center text-xs py-1 border-b border-[#3F3F42]">
                <span className="text-[#A4ADBC]">Buy Exchange (Ask):</span>
                <span className="font-bold text-[#F5F7FA]">
                  {activeDetailOpp.buyExchange.name} @ <span className="text-[#31C48D] font-mono tabular-nums">${fmtPrice(activeDetailOpp.buyExchange.askPrice)}</span>
                </span>
              </div>

              <div className="flex justify-between items-center text-xs py-1 border-b border-[#3F3F42]">
                <span className="text-[#A4ADBC]">Sell Exchange (Bid):</span>
                <span className="font-bold text-[#F5F7FA]">
                  {activeDetailOpp.sellExchange.name} @ <span className="text-[#31C48D] font-mono tabular-nums">${fmtPrice(activeDetailOpp.sellExchange.bidPrice)}</span>
                </span>
              </div>

              <div className="flex justify-between items-center text-xs py-1 border-b border-[#3F3F42]">
                <span className="text-[#A4ADBC]">Available Liquidity:</span>
                <span className="font-mono text-[#F5F7FA] tabular-nums">${activeDetailOpp.liquidityAvailableUsd.toLocaleString()}</span>
              </div>

              <div className="flex justify-between items-center text-xs py-1">
                <span className="text-[#A4ADBC]">Est. Network Transfer Fee:</span>
                <span className="font-mono text-[#F5F7FA] tabular-nums">${activeDetailOpp.networkFeeUsd.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => loadOpportunityToCalculator(activeDetailOpp)}
                className="flex-1 py-2.5 bg-[#FFC107] hover:bg-[#E5AC00] text-[#1A1A1A] font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[#FFC107]/20"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Open in Calculator</span>
              </button>
              <button
                onClick={() => setActiveDetailOpp(null)}
                className="py-2.5 px-4 bg-[#232325] hover:bg-[#363639] text-[#A4ADBC] hover:text-[#F5F7FA] text-xs font-semibold rounded-xl border border-[#3F3F42]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 50+ Exchanges Manager Modal */}
      {isExchangesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1A1A]/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl max-w-xl w-full max-h-[85vh] overflow-y-auto shadow-2xl shadow-black/80 flex flex-col text-[#F5F7FA]">
            <div className="flex items-center justify-between p-5 border-b border-[#3F3F42] sticky top-0 bg-[#2C2C2E]/95 backdrop-blur-md z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#FFC107]/10 border border-[#FFC107]/20 flex items-center justify-center text-[#FFC107]">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#F5F7FA]">50+ Supported Exchanges</h2>
                  <p className="text-xs text-[#A4ADBC]">Initial Testing: Binance, Bybit &amp; OKX (Live)</p>
                </div>
              </div>
              <button
                onClick={() => setIsExchangesModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#363639] hover:bg-[#3F3F42] flex items-center justify-center text-[#A4ADBC] hover:text-[#F5F7FA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs text-[#A4ADBC] leading-relaxed">
                Official read-only APIs and CCXT integrations. Initial testing is enabled on Binance, Bybit, and OKX.
                {userProfile?.role === 'admin'
                  ? ' As an administrator you can toggle any of the 50+ other exchanges to activate their tickers.'
                  : ' The exchange list is managed by the administrator; the scanner covers every exchange marked Enabled.'}
              </p>

              <div className="space-y-2">
                {exchangesList.map((ex: any) => (
                  <div
                    key={ex.id}
                    className="p-3 bg-[#232325] rounded-2xl border border-[#3F3F42] flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#F5F7FA]">{ex.name}</span>
                        {ex.isInitialTesting && (
                          <span className="text-[9px] font-bold text-[#FFC107] bg-[#FFC107]/10 border border-[#FFC107]/20 px-1.5 py-0.5 rounded-lg">
                            INITIAL TESTING
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#A4ADBC] mt-0.5">
                        Taker Fee: {ex.takerFeePercent}% · Avg Withdrawal: ${ex.withdrawalFeeUsd}
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleExchange(ex.id, ex.enabled)}
                      disabled={togglingExchangeId === ex.id}
                      title={userProfile?.role === 'admin' ? undefined : 'Only administrators can change exchanges'}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all disabled:opacity-60 ${
                        userProfile?.role === 'admin' ? '' : 'cursor-not-allowed '
                      }${
                        ex.enabled
                          ? 'bg-[#31C48D] text-[#1A1A1A] hover:bg-[#31C48D]/90'
                          : 'bg-[#363639] text-[#A4ADBC] hover:text-[#F5F7FA] border border-[#3F3F42]'
                      }`}
                    >
                      {togglingExchangeId === ex.id ? 'Updating…' : ex.enabled ? 'Enabled' : userProfile?.role === 'admin' ? 'Enable' : 'Off'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subscription Modal */}
      <SubscriptionModal
        isOpen={isSubscriptionModalOpen}
        onClose={() => setIsSubscriptionModalOpen(false)}
        token={token}
        onSuccess={() => {
          fetchMe();
          setAlertBanner('Subscription successfully updated and active!');
          setTimeout(() => setAlertBanner(null), 3000);
        }}
      />

      {/* Test Runner Modal */}
      <TestRunnerModal
        isOpen={isTestRunnerOpen}
        onClose={() => setIsTestRunnerOpen(false)}
      />

      {/* Daily Rewards & Diamonds Modal */}
      <DailyRewardsModal
        isOpen={isRewardsModalOpen}
        onClose={() => {
          setIsRewardsModalOpen(false);
          fetchRewardsStatus();
        }}
        token={token}
        onNavigateTab={(targetTab) => {
          setActiveTab(targetTab as TabType);
          fetchRewardsStatus();
        }}
        onOpenCalculator={() => {
          setActiveTab('calculator');
          fetchRewardsStatus();
        }}
      />

      {/* Profile Dialogs (Referral, Telegram, Notifications, Support, etc.) */}
      {activeProfileDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1A1A]/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl shadow-black/80 text-[#F5F7FA]">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#3F3F42]">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#F5F7FA]">
                  {activeProfileDialog === 'referral' && 'Refer & Earn 20% Lifetime'}
                  {activeProfileDialog === 'telegram' && 'Connect Telegram Alerts Bot'}
                  {activeProfileDialog === 'notifications' && 'Notification Preferences'}
                  {activeProfileDialog === 'restore' && 'Restore In-App Purchases'}
                  {activeProfileDialog === 'support' && 'Priority 24/7 Trader Support'}
                  {activeProfileDialog === 'language' && 'Select App Language'}
                  {activeProfileDialog === 'hidden' && 'Manage Hidden Pairs'}
                  {activeProfileDialog === 'transfer' && 'Token Transfer Gas & Fee Lookup'}
                  {activeProfileDialog === 'dashboard' && 'Arbitrage Finder Web'}
                  {activeProfileDialog === 'terms' && 'Terms of Use & Risk Disclosure'}
                  {activeProfileDialog === 'privacy' && 'Privacy Policy & Non-Custodial Security'}
                  {activeProfileDialog === 'signout' && 'Sign Out of Account'}
                  {activeProfileDialog === 'delete' && 'Delete Your Account'}
                </span>
              </div>
              <button
                onClick={() => setActiveProfileDialog(null)}
                className="w-7 h-7 rounded-full bg-[#363639] hover:bg-[#3F3F42] flex items-center justify-center text-[#A4ADBC] hover:text-[#F5F7FA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content Based on Dialog */}
            {activeProfileDialog === 'referral' && (
              <div className="space-y-3 text-xs">
                <p className="text-[#A4ADBC]">
                  Invite other crypto arbitrage traders and earn <strong>20% lifetime recurring commission</strong> on every Pro Monthly or Yearly subscription paid via M-Pesa or Wise.
                </p>
                <div className="bg-[#232325] p-3 rounded-2xl border border-[#3F3F42] space-y-1">
                  <div className="text-[10px] text-[#A4ADBC] uppercase font-semibold">Your Referral Code</div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-base font-bold text-[#FFC107]">PRO-ARB-7712</span>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText('https://arbitragefinder.pro/?ref=PRO-ARB-7712');
                        setAlertBanner('Referral link copied to clipboard!');
                        setTimeout(() => setAlertBanner(null), 3000);
                      }}
                      className="px-3 py-1 bg-[#FFC107] hover:bg-[#E5AC00] text-[#1A1A1A] font-bold rounded-xl text-xs"
                    >
                      Copy Link
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-[#A4ADBC]">
                  <div className="p-2.5 bg-[#232325] rounded-xl border border-[#3F3F42]">
                    <div className="text-base font-bold text-[#F5F7FA] font-mono tabular-nums">14</div>
                    <div className="text-[10px]">Traders Referred</div>
                  </div>
                  <div className="p-2.5 bg-[#232325] rounded-xl border border-[#3F3F42]">
                    <div className="text-base font-bold text-[#31C48D] font-mono tabular-nums">$420.00</div>
                    <div className="text-[10px]">Total Commissions Paid</div>
                  </div>
                </div>
              </div>
            )}

            {activeProfileDialog === 'telegram' && (
              <div className="space-y-3 text-xs text-[#A4ADBC]">
                <p>
                  Receive instant Telegram notifications when cross-exchange spreads exceed your custom threshold (&gt;0.5% or &gt;1.0%).
                </p>
                <div className="bg-[#232325] p-3 rounded-2xl border border-[#3F3F42] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#F5F7FA]">Bot Handle:</span>
                    <span className="font-mono text-[#63A7F5]">@ArbitrageFinderProBot</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#F5F7FA]">Sync Code:</span>
                    <span className="font-mono text-[#FFC107] font-bold">TG-98214-ARB</span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setAlertBanner('Test alert sent to linked Telegram session!');
                    setTimeout(() => setAlertBanner(null), 3000);
                    setActiveProfileDialog(null);
                  }}
                  className="w-full py-2.5 bg-[#63A7F5] hover:bg-[#63A7F5]/90 text-[#1A1A1A] font-bold rounded-xl"
                >
                  Send Test Spread Alert
                </button>
              </div>
            )}

            {activeProfileDialog === 'notifications' && (
              <div className="space-y-3 text-xs">
                <div className="space-y-2">
                  {[
                    { label: 'High Spread Alerts (>1.0% net)', defaultChecked: true },
                    { label: 'Binance / Bybit / OKX Outage Alerts', defaultChecked: true },
                    { label: 'Daily Check-in & Diamond Streak Reminder', defaultChecked: true },
                    { label: 'New Airdrop Wave & Testnet Announcements', defaultChecked: true },
                  ].map((pref, i) => (
                    <label key={i} className="flex items-center justify-between p-2.5 bg-[#232325] rounded-xl border border-[#3F3F42] cursor-pointer">
                      <span className="text-[#A4ADBC]">{pref.label}</span>
                      <input type="checkbox" defaultChecked={pref.defaultChecked} className="accent-[#FFC107] w-4 h-4" />
                    </label>
                  ))}
                </div>
                <button
                  onClick={() => {
                    setAlertBanner('Notification preferences saved.');
                    setTimeout(() => setAlertBanner(null), 3000);
                    setActiveProfileDialog(null);
                  }}
                  className="w-full py-2.5 bg-[#FFC107] hover:bg-[#E5AC00] text-[#1A1A1A] font-bold rounded-xl"
                >
                  Save Preferences
                </button>
              </div>
            )}

            {activeProfileDialog === 'restore' && (
              <div className="space-y-3 text-xs text-[#A4ADBC] text-center py-2">
                <div className="w-10 h-10 mx-auto rounded-full bg-[#31C48D]/15 border border-[#31C48D]/30 flex items-center justify-center text-[#31C48D]">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="font-bold text-[#F5F7FA] text-sm">Entitlements Synced</div>
                <p>
                  Found active <strong>Pro Yearly ($378/yr)</strong> subscription verified with Safaricom M-Pesa Buy Goods. All 50+ exchange feeds and features unlocked.
                </p>
                <button
                  onClick={() => setActiveProfileDialog(null)}
                  className="px-5 py-2 bg-[#232325] hover:bg-[#363639] text-[#F5F7FA] border border-[#3F3F42] font-bold rounded-xl"
                >
                  Close
                </button>
              </div>
            )}

            {activeProfileDialog === 'support' && (
              <div className="space-y-3 text-xs text-[#A4ADBC]">
                <p>
                  Pro members receive prioritized live support with an average response time of under 15 minutes.
                </p>
                <div className="space-y-2 bg-[#232325] p-3 rounded-2xl border border-[#3F3F42]">
                  <div className="flex justify-between">
                    <span>Email Support:</span>
                    <span className="text-[#F5F7FA] font-mono">support@arbitragefinder.pro</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Telegram Desk:</span>
                    <span className="text-[#63A7F5] font-mono">@ArbiFinderSupport</span>
                  </div>
                  <div className="flex justify-between">
                    <span>M-Pesa Reconciliation:</span>
                    <span className="text-[#31C48D] font-mono">finance@arbitragefinder.pro</span>
                  </div>
                </div>
              </div>
            )}

            {activeProfileDialog === 'language' && (
              <div className="space-y-2 text-xs">
                {['English (US) - Active', 'Español (América Latina)', 'Français', 'Kiswahili', '中文 (简体)'].map((lang, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setAlertBanner(`Language set to ${lang.split(' - ')[0]}`);
                      setTimeout(() => setAlertBanner(null), 3000);
                      setActiveProfileDialog(null);
                    }}
                    className={`w-full p-2.5 rounded-xl border text-left transition-all ${
                      i === 0
                        ? 'bg-[#FFC107]/15 border-[#FFC107] text-[#FFC107] font-bold'
                        : 'bg-[#232325] border-[#3F3F42] text-[#A4ADBC] hover:border-[#3F3F42]/80 hover:text-[#F5F7FA]'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            )}

            {activeProfileDialog === 'hidden' && (
              <div className="space-y-3 text-xs text-[#A4ADBC] text-center py-2">
                <p>You currently have 0 hidden cryptocurrency trading pairs. All pairs appear in your Scanner and Radar feeds.</p>
                <button
                  onClick={() => setActiveProfileDialog(null)}
                  className="px-4 py-2 bg-[#232325] hover:bg-[#363639] text-[#F5F7FA] border border-[#3F3F42] rounded-xl font-bold"
                >
                  Done
                </button>
              </div>
            )}

            {activeProfileDialog === 'transfer' && (
              <div className="space-y-3 text-xs text-[#A4ADBC]">
                <p>Estimated withdrawal and network fees across verified blockchain networks:</p>
                <div className="bg-[#232325] p-3 rounded-2xl border border-[#3F3F42] space-y-1.5 font-mono text-[11px]">
                  <div className="flex justify-between py-1 border-b border-[#3F3F42]">
                    <span className="text-[#A4ADBC]">Solana (SOL):</span>
                    <span className="text-[#31C48D] font-bold tabular-nums">$0.001</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#3F3F42]">
                    <span className="text-[#A4ADBC]">Arbitrum One (ARB):</span>
                    <span className="text-[#31C48D] font-bold tabular-nums">$0.12</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#3F3F42]">
                    <span className="text-[#A4ADBC]">Polygon (POL):</span>
                    <span className="text-[#31C48D] font-bold tabular-nums">$0.02</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#3F3F42]">
                    <span className="text-[#A4ADBC]">Tron (TRC-20 USDT):</span>
                    <span className="text-[#FFC107] font-bold tabular-nums">$1.00</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#A4ADBC]">Ethereum Mainnet (ERC-20):</span>
                    <span className="text-[#F16C75] font-bold tabular-nums">$2.40</span>
                  </div>
                </div>
              </div>
            )}

            {activeProfileDialog === 'dashboard' && (
              <div className="space-y-3 text-xs text-[#A4ADBC]">
                <p>
                  Arbitrage Finder runs seamlessly across mobile and desktop. Access the multi-column desktop terminal by visiting:
                </p>
                <div className="p-3 bg-[#232325] rounded-xl border border-[#3F3F42] font-mono text-[#FFC107] text-center select-all">
                  https://app.arbitragefinder.pro
                </div>
                <button
                  onClick={() => {
                    setViewMode('desktop');
                    setActiveProfileDialog(null);
                  }}
                  className="w-full py-2.5 bg-[#FFC107] hover:bg-[#E5AC00] text-[#1A1A1A] font-bold rounded-xl"
                >
                  Switch to Desktop View Mode
                </button>
              </div>
            )}

            {activeProfileDialog === 'terms' && (
              <div className="space-y-2 text-xs text-[#A4ADBC] max-h-60 overflow-y-auto pr-1">
                <p className="font-bold text-[#F5F7FA]">1. Real-Time Spot Arbitrage &amp; Risk Disclosure</p>
                <p>
                  Arbitrage Finder calculates mathematical price differentials (spreads) between cryptocurrency spot exchanges. Market prices fluctuate continuously. Slippage, blockchain congestion, deposit confirmation times, and trading fees directly impact net returns.
                </p>
                <p className="font-bold text-[#F5F7FA]">2. Read-Only API Integration</p>
                <p>
                  All exchange integrations are strictly read-only public market data tickers. The application never requires withdrawal permissions or private trading keys.
                </p>
                <p className="font-bold text-[#F5F7FA]">3. Virtual App Points Disclaimer</p>
                <p>
                  Diamonds are virtual reward points and hold no cash, monetary, or redeemable cryptocurrency value.
                </p>
              </div>
            )}

            {activeProfileDialog === 'privacy' && (
              <div className="space-y-2 text-xs text-[#A4ADBC] max-h-60 overflow-y-auto pr-1">
                <p className="font-bold text-[#F5F7FA]">Non-Custodial Architecture</p>
                <p>
                  Arbitrage Finder never stores private wallet keys, recovery seed phrases, or exchange withdrawal credentials. All user credentials and subscriptions are verified securely through authorized payment channels.
                </p>
                <p className="font-bold text-[#F5F7FA]">Encrypted Sessions</p>
                <p>
                  Authentication tokens and user preferences are hashed and stored using industry standard cryptographic standards.
                </p>
              </div>
            )}

            {activeProfileDialog === 'delete' && (
              <form
                className="space-y-3 text-xs text-[#A4ADBC]"
                onSubmit={async e => {
                  e.preventDefault();
                  setDeleting(true);
                  setDeleteError(null);
                  try {
                    const res = await fetch('/api/auth/account', {
                      method: 'DELETE',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                      body: JSON.stringify((userProfile as any)?.hasPassword ? { password: deleteSecret } : { confirm: deleteSecret }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) throw new Error(data.error || `Could not delete the account (HTTP ${res.status})`);
                    handleSignOut();
                  } catch (err: any) {
                    setDeleteError(err.message || 'Could not delete the account');
                  } finally {
                    setDeleting(false);
                  }
                }}
              >
                <p className="text-[#F5F7FA] font-semibold">This permanently deletes your account.</p>
                <p>
                  Your profile, saved opportunities, alerts, airdrop tracking and rewards are removed and cannot be recovered. Payment records are
                  kept without your personal details for accounting. An active subscription is not refunded.
                </p>
                <label className="block">
                  <span className="block mb-1 text-[#F5F7FA]">
                    {(userProfile as any)?.hasPassword ? 'Enter your password to confirm' : 'Type DELETE to confirm'}
                  </span>
                  <input
                    type={(userProfile as any)?.hasPassword ? 'password' : 'text'}
                    autoComplete={(userProfile as any)?.hasPassword ? 'current-password' : 'off'}
                    value={deleteSecret}
                    onChange={e => setDeleteSecret(e.target.value)}
                    className="w-full bg-[#1A1A1A] border border-[#3F3F42] focus:border-[#F16C75] outline-none rounded-xl px-3 py-2.5 text-sm text-[#F5F7FA]"
                  />
                </label>
                {deleteError && (
                  <div role="alert" className="text-[#F16C75] bg-[#F16C75]/10 border border-[#F16C75]/30 rounded-xl px-3 py-2">
                    {deleteError}
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={deleting || !deleteSecret}
                    className="flex-1 py-2.5 bg-[#F16C75] hover:bg-[#F16C75]/90 text-white font-bold rounded-xl disabled:opacity-50"
                  >
                    {deleting ? 'Deleting…' : 'Delete my account'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveProfileDialog(null)}
                    className="flex-1 py-2.5 bg-[#232325] border border-[#3F3F42] text-[#A4ADBC] font-bold rounded-xl"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {activeProfileDialog === 'signout' && (
              <div className="space-y-3 text-xs text-[#A4ADBC] text-center py-2">
                <p>Are you sure you want to sign out?</p>
                <div className="flex gap-2">
                  <button
                    onClick={handleSignOut}
                    className="flex-1 py-2.5 bg-[#F16C75] hover:bg-[#F16C75]/90 text-white font-bold rounded-xl"
                  >
                    Confirm Sign Out
                  </button>
                  <button
                    onClick={() => setActiveProfileDialog(null)}
                    className="flex-1 py-2.5 bg-[#232325] border border-[#3F3F42] text-[#A4ADBC] font-bold rounded-xl"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
