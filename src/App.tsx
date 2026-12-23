/**
 * Arbitrage Finder - Cryptocurrency Arbitrage Platform
 * Exclusively for Crypto Spot & Cross-Exchange Arbitrage (50+ Exchanges)
 * Design System: Dark Gold Glassmorphism
 */

import MarketsView from './components/MarketsView';
import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import AuthPage, { AuthenticatedPayload } from './components/AuthPage';
import { ResetPage, AdminResetLink } from './components/PasswordReset';
import AssistantBubble from './components/AssistantBubble';
import TriangularView from './components/TriangularView';
import DexView from './components/DexView';
import ExchangeLinksModal from './components/ExchangeLinksModal';
import {
  TrendingUp,
  LayoutDashboard,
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
const SubscriptionModal = lazy(() => import('./components/SubscriptionModal').then((m) => ({ default: m.SubscriptionModal })));
import { AdSlot } from './components/AdSlot';
import { ThemeSelector } from './theme-context';
import { ExchangeLogo } from './components/ExchangeLogo';
import { adLevelFor, AD_EVERY_N } from '../packages/shared/src/pricing';
const TestRunnerModal = lazy(() => import('./components/TestRunnerModal').then((m) => ({ default: m.TestRunnerModal })));
const AirdropsView = lazy(() => import('./components/AirdropsView').then((m) => ({ default: m.AirdropsView })));
const DailyRewardsModal = lazy(() => import('./components/DailyRewardsModal').then((m) => ({ default: m.DailyRewardsModal })));
const ScreenerFastView = lazy(() => import('./components/ScreenerFastView').then((m) => ({ default: m.ScreenerFastView })));
const DailyRewardsScreen = lazy(() => import('./components/DailyRewardsScreen').then((m) => ({ default: m.DailyRewardsScreen })));
// Warm the lazy chunks once the browser is idle so opening them later doesn't flash a loader.
if (typeof window !== 'undefined') {
  const warm = () => {
    import('./components/SubscriptionModal');
    import('./components/AirdropsView');
    import('./components/DailyRewardsScreen');
    import('./components/DailyRewardsModal');
  };
  (window as any).requestIdleCallback ? (window as any).requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 3000);
}

type TabType = 'fast' | 'home' | 'scanner' | 'airdrops' | 'calculator' | 'saved' | 'markets' | 'chat' | 'profile';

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
  const [fastPreset, setFastPreset] = useState<{ pair: string; buy: string; sell: string; amount: number } | null>(null);
  const openInFast = (pair: string, buy: string, sell: string, amount: number) => { setFastPreset({ pair, buy: String(buy).toLowerCase(), sell: String(sell).toLowerCase(), amount }); setActiveTab('fast'); };
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>('mobile');

  // Scanner State
  // Paint the last good scan immediately (then refresh in the background) so Home never starts empty.
  const OPPS_CACHE_KEY = 'afp_opps_cache';
  const cachedScan = (() => {
    try {
      const c = JSON.parse(localStorage.getItem(OPPS_CACHE_KEY) || 'null');
      if (c && Array.isArray(c.opportunities) && Date.now() - c.at < 10 * 60 * 1000 && localStorage.getItem('afp_token')) return c;
    } catch { /* ignore */ }
    return null;
  })();
  const [opportunities, setOpportunities] = useState<CryptoArbitrageOpportunity[]>(cachedScan?.opportunities || []);
  const [loadingOpps, setLoadingOpps] = useState(false);
  const [oppsError, setOppsError] = useState<string | null>(null);
  const [freeLimit, setFreeLimit] = useState<number>(1);
  const [homeVisible, setHomeVisible] = useState<number>(40);
  const [trialEndsAt, setTrialEndsAt] = useState<string | null>(null);
  const [totalFound, setTotalFound] = useState<number>(cachedScan?.totalFound || 0);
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
  const [exchangesList, setExchangesList] = useState<any[]>(cachedScan?.exchanges || []);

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

  // Remember the user: if the stored token is gone but the secure session cookie is still valid, sign back in.
  useEffect(() => {
    if (token) return;
    fetch('/api/auth/session')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.token && d?.user) handleAuthenticated({ token: d.token, user: d.user }); })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem('afp_opps_cache');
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
      if (pairParam === 'all') {
        try {
          localStorage.setItem(OPPS_CACHE_KEY, JSON.stringify({ at: Date.now(), opportunities: (data.opportunities || []).slice(0, 80), totalFound: data.totalFound, exchanges: data.exchanges || [] }));
        } catch { /* storage full or blocked */ }
      }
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

  // Password reset link from email or from an administrator: /?reset=TOKEN
  const resetToken = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('reset') : null;
  if (resetToken) {
    return <ResetPage token={resetToken} onDone={handleAuthenticated} />;
  }

  // Authentication gate: everything below requires a signed-in session
  if (!token) {
    return <AuthPage onAuthenticated={handleAuthenticated} />;
  }

  return (
    <Suspense fallback={<div role="status" aria-live="polite" className="p-6 text-center text-sm text-[color:var(--color-secondary-text)]">Loading…</div>}>
    <div className="min-h-screen bg-[color:var(--color-main-bg)] text-[color:var(--color-primary-text)] flex flex-col font-sans selection:bg-[color:var(--color-gold)]/20 selection:text-[color:var(--color-gold-text)]">
      {/* Top bar: centered brand */}
      <header className="sticky top-0 z-40 bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] rounded-b-[28px] px-4 md:px-8 py-3.5 flex items-center justify-center gap-2.5">
        <Rocket className="w-6 h-6 shrink-0" strokeWidth={2.4} />
        <span className="font-extrabold text-xl tracking-tight">Arbitrage Finder</span>
      </header>

      {/* Alert Banner */}
      {alertBanner && (
        <div className="bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] px-4 py-1.5 text-xs font-bold text-center animate-in slide-in-from-top-2">
          {alertBanner}
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 flex justify-center p-0 md:p-6 overflow-x-hidden bg-[color:var(--color-main-bg)]">
        {/* Mobile Device Frame or Desktop Container */}
        <div
          className={`w-full transition-all duration-300 relative ${
            viewMode === 'mobile'
              ? 'max-w-[420px] bg-[color:var(--color-main-bg)] md:rounded-[40px] md:border-[8px] md:border-[color:var(--color-elevated-surface)] md:shadow-2xl shadow-[color:var(--color-shadow-strong)] flex flex-col min-h-[844px] my-auto'
              : 'max-w-6xl w-full flex flex-col'
          }`}
        >
          {/* Mobile Status Bar (Visible only in mobile simulator frame) */}
          {viewMode === 'mobile' && (
            <div className="hidden md:flex items-center justify-between px-6 pt-3 pb-2 text-[11px] text-[color:var(--color-secondary-text)] select-none">
              <span className="font-semibold text-[color:var(--color-primary-text)]">9:41</span>
              <div className="w-20 h-3.5 bg-[color:var(--color-elevated-surface)] rounded-full mx-auto" />
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] text-[color:var(--color-secondary-text)]">CCXT</span>
                <span className="text-[color:var(--color-positive-text)] font-bold text-[10px]">LIVE</span>
              </div>
            </div>
          )}

          {/* Body Content Area */}
          <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4 pb-32 md:pb-28">
            {/* ----------------- TAB: HOME ----------------- */}
            {activeTab === 'home' && (
              <div className="space-y-4">
                {/* Quick Shortcuts */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => setActiveTab('scanner')}
                    className="p-3 bg-[color:var(--color-card-surface)] hover:bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-2xl text-left transition-all group"
                  >
                    <div className="w-7 h-7 rounded-xl bg-[color:var(--color-info)]/10 border border-[color:var(--color-info)]/20 flex items-center justify-center text-[color:var(--color-info-text)] mb-1.5 group-hover:scale-105 transition-transform">
                      <TrendingUp className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs font-bold text-[color:var(--color-primary-text)]">Scanner</div>
                    <div className="text-[10px] text-[color:var(--color-secondary-text)] mt-0.5">Top Spreads</div>
                  </button>

                  <button
                    onClick={() => {
                      setActiveTab('profile');
                      setProfileSubScreen('airdrops');
                    }}
                    className="p-3 bg-[color:var(--color-card-surface)] hover:bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-gold)]/30 rounded-2xl text-left transition-all group"
                  >
                    <div className="w-7 h-7 rounded-xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/20 flex items-center justify-center text-[color:var(--color-gold-text)] mb-1.5 group-hover:scale-105 transition-transform">
                      <Gift className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs font-bold text-[color:var(--color-primary-text)] flex items-center gap-1">
                      <span>Airdrops</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--color-gold)] animate-pulse" />
                    </div>
                    <div className="text-[10px] text-[color:var(--color-gold-text)]/80 mt-0.5">Waves Radar</div>
                  </button>

                  <button
                    onClick={() => setActiveTab('calculator')}
                    className="p-3 bg-[color:var(--color-card-surface)] hover:bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-2xl text-left transition-all group"
                  >
                    <div className="w-7 h-7 rounded-xl bg-[color:var(--color-positive)]/10 border border-[color:var(--color-positive)]/20 flex items-center justify-center text-[color:var(--color-positive-text)] mb-1.5 group-hover:scale-105 transition-transform">
                      <Calculator className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs font-bold text-[color:var(--color-primary-text)]">Calculator</div>
                    <div className="text-[10px] text-[color:var(--color-secondary-text)] mt-0.5">Net Profit</div>
                  </button>
                </div>

                {/* Exchanges: swipe sideways */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-bold text-[color:var(--color-primary-text)] uppercase tracking-wider">Exchanges</span>
                    <button
                      onClick={() => setIsExchangesModalOpen(true)}
                      className="text-[color:var(--color-gold-text)] text-[11px] font-semibold hover:underline"
                    >
                      All exchanges →
                    </button>
                  </div>
                  <div
                    className="flex gap-2 overflow-x-auto snap-x snap-mandatory pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    style={{ WebkitOverflowScrolling: 'touch' }}
                  >
                    {exchangesList.length === 0 && (
                      <div className="text-[11px] text-[color:var(--color-secondary-text)] px-1 py-3">Connecting to exchanges…</div>
                    )}
                    {exchangesList.filter((ex: any) => ex.enabled).map((ex: any) => (
                      <div key={ex.id} className="snap-start shrink-0 w-[104px] bg-[color:var(--color-card-surface)] p-2.5 rounded-2xl border border-[color:var(--color-border)] text-center">
                        <div className="flex justify-center mb-1.5">
                          <ExchangeLogo name={ex.name} websiteUrl={ex.websiteUrl} size={28} />
                        </div>
                        <div className="flex items-center justify-center gap-1">
                          <span className={`w-1.5 h-1.5 rounded-full ${ex.status === 'error' ? 'bg-[color:var(--color-negative)]' : 'bg-[color:var(--color-positive)]'}`} />
                          <span className="text-xs font-bold text-[color:var(--color-primary-text)] truncate">{ex.name}</span>
                        </div>
                        <div className="text-[10px] text-[color:var(--color-secondary-text)] font-mono mt-0.5">
                          {ex.status === 'error' ? 'offline' : ex.lastPingMs ? `${ex.lastPingMs}ms` : 'live'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live feed: every spread, scrolling */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-bold text-[color:var(--color-primary-text)] uppercase tracking-wider">Live Opportunities</span>
                    <span className="text-[11px] text-[color:var(--color-secondary-text)] font-mono tabular-nums">
                      {Math.min(opportunities.length, homeVisible)} shown{totalFound > opportunities.length ? ` of ${totalFound}` : ''}
                    </span>
                  </div>

                  {opportunities.slice(0, homeVisible).map((opp, idx) => (<React.Fragment key={opp.id}>{adLevel !== 'none' && idx > 0 && idx % AD_EVERY_N[adLevel] === 0 && <AdSlot level={adLevel} onUpgrade={() => setIsSubscriptionModalOpen(true)} />}
                    <button
                      type="button"
                      key={opp.id}
                      onClick={() => setActiveDetailOpp(opp)}
                      className="w-full flex items-center gap-3 bg-[color:var(--color-card-surface)] hover:bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-2xl px-3 py-2.5 text-left transition-colors"
                    >
                      <span className="w-9 h-9 rounded-full bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] flex items-center justify-center text-[10px] font-bold text-[color:var(--color-gold-text)] shrink-0">
                        {opp.baseAsset.slice(0, 4)}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-bold text-[color:var(--color-primary-text)] truncate">{opp.pair}</span>
                        <span className="flex items-center gap-1 text-[11px] text-[color:var(--color-secondary-text)] truncate">
                          <ExchangeLogo name={opp.buyExchange.name} websiteUrl={exchangesList.find((e: any) => e.id === opp.buyExchange.id)?.websiteUrl} size={14} />
                          <span className="truncate">{opp.buyExchange.name}</span>
                          <span>→</span>
                          <ExchangeLogo name={opp.sellExchange.name} websiteUrl={exchangesList.find((e: any) => e.id === opp.sellExchange.id)?.websiteUrl} size={14} />
                          <span className="truncate">{opp.sellExchange.name}</span>
                        </span>
                      </span>
                      <span className="text-right shrink-0">
                        <span className="block text-sm font-bold text-[color:var(--color-positive-text)] font-mono tabular-nums">+{opp.grossSpreadPercent}%</span>
                        <span className="block text-[11px] text-[color:var(--color-secondary-text)] font-mono tabular-nums">
                          net {opp.netSpreadPercent >= 0 ? '+' : ''}{Number(opp.netSpreadPercent).toFixed(2)}%
                        </span>
                      </span>
                    </button>
                  </React.Fragment>))}

                  {opportunities.length > homeVisible && (
                    <button
                      type="button"
                      onClick={() => setHomeVisible(v => v + 40)}
                      className="w-full py-2.5 rounded-2xl bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] text-xs font-semibold text-[color:var(--color-gold-text)]"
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
                        className="w-full flex items-center gap-3 bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl px-3 py-2.5 text-left"
                      >
                        <span className="w-9 h-9 rounded-full bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/30 flex items-center justify-center text-[color:var(--color-gold-text)] shrink-0">
                          <Lock className="w-4 h-4" />
                        </span>
                        <span className="flex-1 text-sm font-bold text-[color:var(--color-primary-text)]">Pair hidden</span>
                        <span className="text-xs font-bold text-[color:var(--color-gold-text)]">Unlock →</span>
                      </button>
                    ))}

                  {opportunities.length === 0 && (
                    <div className="py-6 text-center text-[color:var(--color-disabled-text)] text-xs">Fetching live orderbooks…</div>
                  )}
                </div>

                {/* M-Pesa & Subscriptions Strip */}
                <div
                  onClick={() => setIsSubscriptionModalOpen(true)}
                  className="cursor-pointer bg-[color:var(--color-card-surface)] border border-[color:var(--color-gold)]/30 rounded-3xl p-4 flex items-center justify-between gap-3 shadow-md hover:border-[color:var(--color-gold)]/60 transition-all"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/30 flex items-center justify-center text-[color:var(--color-gold-text)] shrink-0">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[color:var(--color-primary-text)] flex items-center gap-1.5">
                        <span>Safaricom M-Pesa Buy Goods</span>
                        <span className="text-[9px] bg-[color:var(--color-positive)] text-[color:var(--color-on-gold)] font-bold px-1.5 py-0.5 rounded-full">
                          SAVE 10%
                        </span>
                      </div>
                      <div className="text-[11px] text-[color:var(--color-secondary-text)] mt-0.5">
                        Upgrade to Pro: $378/yr (Save $42) or $35/mo with STK Push.
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[color:var(--color-gold-text)] shrink-0" />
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
                  <div role="tablist" aria-label="Scan type" className="grid grid-cols-2 gap-1 bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-2xl p-1 text-xs">
                  {([['cross', 'Cross-exchange'], ['triangular', 'Triangular']] as const).map(([key, label]) => (
                    <button
                      key={key}
                      role="tab"
                      aria-selected={scanMode === key}
                      onClick={() => setScanMode(key)}
                      className={`py-2 rounded-xl font-bold transition-all ${
                        scanMode === key ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] shadow-md shadow-[color:var(--color-gold)]/20' : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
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
                <div role="tablist" aria-label="Scan type" className="grid grid-cols-2 gap-1 bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-2xl p-1 text-xs">
                  {([['cross', 'Cross-exchange'], ['triangular', 'Triangular']] as const).map(([key, label]) => (
                    <button
                      key={key}
                      role="tab"
                      aria-selected={scanMode === key}
                      onClick={() => setScanMode(key)}
                      className={`py-2 rounded-xl font-bold transition-all ${
                        scanMode === key ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] shadow-md shadow-[color:var(--color-gold)]/20' : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowExchangeLinks(true)}
                  className="w-full flex items-center justify-center gap-2 h-10 rounded-2xl bg-[color:var(--color-card-surface)] hover:bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] text-xs font-bold text-[color:var(--color-gold-text)] transition-colors"
                >
                  <Link2 className="w-4 h-4" /> Exchange signup links
                </button>
                {/* Venue tabs */}
                <div role="tablist" aria-label="Market type" className="grid grid-cols-3 gap-1 bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-2xl p-1 text-xs">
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
                          ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] shadow-md shadow-[color:var(--color-gold)]/20'
                          : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
                      }`}
                    >
                      {label} <span className={venueTab === key ? 'opacity-70' : 'text-[color:var(--color-disabled-text)]'}>{count}</span>
                    </button>
                  ))}
                </div>

                {/* Search & Filter Bar */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[color:var(--color-disabled-text)] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search pair (e.g. BTC/USDT) or exchange..."
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-2xl pl-9 pr-3 py-2 text-xs text-[color:var(--color-primary-text)] placeholder-[color:var(--color-disabled-text)] focus:outline-none focus:border-[color:var(--color-gold)]"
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
                            ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold shadow-md shadow-[color:var(--color-gold)]/20'
                            : 'bg-[color:var(--color-card-surface)] text-[color:var(--color-secondary-text)] border border-[color:var(--color-border)] hover:text-[color:var(--color-primary-text)]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>

                  {/* Min Spread Filter Slider */}
                  <div className="flex items-center justify-between bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] px-3 py-2 rounded-2xl text-xs">
                    <span className="text-[color:var(--color-secondary-text)]">Min Spread Threshold:</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="0"
                        max="2.0"
                        step="0.05"
                        value={minSpreadFilter}
                        onChange={e => setMinSpreadFilter(parseFloat(e.target.value))}
                        className="w-24 accent-[color:var(--color-gold)]"
                      />
                      <span className="font-mono font-bold text-[color:var(--color-gold-text)] w-14 text-right tabular-nums">
                        +{minSpreadFilter.toFixed(2)}%
                      </span>
                    </div>
                  </div>

                  {/* More filters */}
                  <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl text-xs">
                    <button
                      type="button"
                      onClick={() => setShowFilters(v => !v)}
                      aria-expanded={showFilters}
                      className="w-full flex items-center justify-between px-3 py-2"
                    >
                      <span className="flex items-center gap-2 text-[color:var(--color-primary-text)] font-semibold">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[color:var(--color-gold-text)]" /> Filters
                        {activeFilterCount > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] text-[10px] font-bold flex items-center justify-center">
                            {activeFilterCount}
                          </span>
                        )}
                      </span>
                      <ChevronRight className={`w-4 h-4 text-[color:var(--color-disabled-text)] transition-transform ${showFilters ? 'rotate-90' : ''}`} />
                    </button>

                    {showFilters && (
                      <div className="px-3 pb-3 space-y-3 border-t border-[color:var(--color-border)] pt-3">
                        <div>
                          <div className="text-[color:var(--color-secondary-text)] mb-1.5">Minimum liquidity</div>
                          <div className="flex gap-1.5 flex-wrap">
                            {[0, 1000, 10000, 100000].map(v => (
                              <button
                                key={v}
                                onClick={() => setFilters(f => ({ ...f, minLiquidityUsd: v }))}
                                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                                  filters.minLiquidityUsd === v
                                    ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)]'
                                    : 'bg-[color:var(--color-secondary-bg)] text-[color:var(--color-secondary-text)] border border-[color:var(--color-border)] hover:text-[color:var(--color-primary-text)]'
                                }`}
                              >
                                {v === 0 ? 'Any' : `$${v >= 1000 ? v / 1000 + 'k' : v}+`}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[color:var(--color-secondary-text)] mb-1.5">
                            <span>Minimum net profit</span>
                            <span className="font-mono font-bold text-[color:var(--color-gold-text)] tabular-nums">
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
                            className="w-full accent-[color:var(--color-gold)]"
                          />
                          <label className="flex items-center gap-1.5 mt-1.5 text-[color:var(--color-secondary-text)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={filters.profitableOnly}
                              onChange={e => setFilters(f => ({ ...f, profitableOnly: e.target.checked }))}
                              className="accent-[color:var(--color-gold)]"
                            />
                            Only show spreads that are profitable after fees
                          </label>
                        </div>

                        {exchangesList.length > 0 && (
                          <div>
                            <div className="text-[color:var(--color-secondary-text)] mb-1.5">Exchanges (tap to hide)</div>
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
                                          ? 'bg-[color:var(--color-secondary-bg)] text-[color:var(--color-disabled-text)] border border-[color:var(--color-border)] line-through'
                                          : 'bg-[color:var(--color-positive)]/15 text-[color:var(--color-positive-text)] border border-[color:var(--color-positive)]/30'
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
                          <button onClick={() => setFilters(DEFAULT_FILTERS)} className="text-[color:var(--color-gold-text)] font-bold">
                            Reset filters
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Header Stats */}
                <div className="space-y-2 px-1">
                  <div className="flex items-center justify-between text-xs text-[color:var(--color-secondary-text)]">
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
                            ? 'bg-[color:var(--color-positive)]/10 border-[color:var(--color-positive)]/30 text-[color:var(--color-positive-text)]'
                            : 'bg-[color:var(--color-elevated-surface)] border-[color:var(--color-border)] text-[color:var(--color-secondary-text)]'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${autoRefresh ? 'bg-[color:var(--color-positive)] animate-pulse' : 'bg-[color:var(--color-disabled-text)]'}`} />
                        {autoRefresh ? `Live · ${loadingOpps ? '…' : `${nextRefreshIn}s`}` : 'Paused'}
                      </button>
                      <button
                        onClick={fetchOpportunities}
                        disabled={loadingOpps}
                        className="flex items-center gap-1 text-[color:var(--color-gold-text)] hover:text-[color:var(--color-gold-text)] font-bold disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3 h-3 ${loadingOpps ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[color:var(--color-disabled-text)]" aria-live="polite">
                    <span>
                      {lastSyncAt ? `Updated ${Math.max(0, Math.round((nowTick - lastSyncAt) / 1000))}s ago` : 'Loading live prices…'}
                    </span>
                    <span>Prices are top-of-book estimates; verify before you trade.</span>
                  </div>

                  {oppsError && (
                    <div role="alert" className="flex items-center justify-between gap-2 bg-[color:var(--color-warning)]/10 border border-[color:var(--color-warning)]/30 text-[color:var(--color-warning-text)] text-xs rounded-xl px-3 py-2">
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
                      <div className="text-[11px] text-[color:var(--color-secondary-text)] px-1" title={down.map((e: any) => `${e.name}: ${e.errorMessage || 'unreachable'}`).join('\n')}>
                        {live.length - down.length} of {live.length} exchanges live
                        {down.length > 0 && ` · unreachable: ${down.map((e: any) => e.name).join(', ')}`}
                        {` · ${totalFound} opportunities`}
                      </div>
                    );
                  })()}

                  {userProfile?.subscription?.tier === 'free' && trialEndsAt && (
                    <div className="text-[11px] text-[color:var(--color-gold-text)] px-1">
                      Free trial: {Math.max(1, Math.ceil((new Date(trialEndsAt).getTime() - Date.now()) / 86400000))} day(s) left · {freeLimit} opportunities at a time
                    </div>
                  )}

                  {userProfile?.subscription?.tier === 'free' && totalFound > filteredOpportunities.length && (
                    <button
                      type="button"
                      onClick={() => setIsSubscriptionModalOpen(true)}
                      className="w-full flex items-center justify-between gap-2 bg-[color:var(--color-gold)]/10 hover:bg-[color:var(--color-gold)]/15 border border-[color:var(--color-gold)]/30 text-[color:var(--color-gold-text)] text-xs font-semibold rounded-xl px-3 py-2 transition-colors"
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
                      className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] hover:border-[color:var(--color-border)]/80 rounded-3xl p-4 transition-all space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[color:var(--color-primary-text)]">{opp.pair}</span>
                          <span className="text-[10px] bg-[color:var(--color-secondary-bg)] text-[color:var(--color-secondary-text)] border border-[color:var(--color-border)] px-1.5 py-0.5 rounded-lg font-mono">
                            SPOT
                          </span>
                          {opp.isStale && (
                            <span
                              title={opp.staleReason || 'Price data is older than 15 seconds'}
                              className="text-[10px] font-bold text-[color:var(--color-warning-text)] bg-[color:var(--color-warning)]/10 border border-[color:var(--color-warning)]/30 px-1.5 py-0.5 rounded-lg"
                            >
                              STALE
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => toggleSaveWatchlist(opp.id)}
                            className="text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-info-text)]"
                            title="Bookmark arbitrage pair"
                          >
                            <Bookmark
                              className={`w-4 h-4 ${
                                watchlist.includes(opp.id) ? 'fill-[color:var(--color-info)] text-[color:var(--color-info-text)]' : ''
                              }`}
                            />
                          </button>
                          <span className="text-xs font-bold text-[color:var(--color-positive-text)] font-mono tabular-nums bg-[color:var(--color-positive)]/15 border border-[color:var(--color-positive)]/30 px-2 py-0.5 rounded-lg">
                            +{opp.grossSpreadPercent}% Spread
                          </span>
                        </div>
                      </div>

                      {/* At-a-glance summary */}
                      <div className="flex items-center justify-between text-[11px] text-[color:var(--color-secondary-text)]">
                        <span>
                          Liquidity: <span className="font-mono font-semibold text-[color:var(--color-primary-text)]">${Math.round(opp.liquidityAvailableUsd).toLocaleString()}</span>
                          {' | '}Profit (per $1,000):{' '}
                          <span className={`font-mono font-bold ${opp.estimatedNetProfitUsd >= 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}`}>
                            {opp.estimatedNetProfitUsd >= 0 ? '+' : '-'}${Math.abs(opp.estimatedNetProfitUsd).toFixed(2)}
                          </span>
                        </span>
                      </div>

                      {/* Buy vs Sell Exchange Matrix */}
                      <div className="grid grid-cols-2 gap-2 bg-[color:var(--color-secondary-bg)] p-2.5 rounded-2xl border border-[color:var(--color-border)] text-xs">
                        {/* Buy Side */}
                        <div className="p-2.5 bg-[color:var(--color-card-surface)] rounded-xl border border-[color:var(--color-border)]">
                          <div className="text-[10px] text-[color:var(--color-secondary-text)]">Buy (Lowest Ask)</div>
                          <div className="font-bold text-[color:var(--color-primary-text)] mt-0.5">{opp.buyExchange.name}</div>
                          <div className="font-mono font-bold text-[color:var(--color-positive-text)] text-sm mt-1 tabular-nums">
                            ${fmtPrice(opp.buyExchange.askPrice)}
                          </div>
                          <div className="text-[10px] text-[color:var(--color-disabled-text)] mt-0.5">
                            Fee: {opp.buyExchange.takerFeePercent}%
                          </div>
                        </div>

                        {/* Sell Side */}
                        <div className="p-2.5 bg-[color:var(--color-card-surface)] rounded-xl border border-[color:var(--color-border)]">
                          <div className="text-[10px] text-[color:var(--color-secondary-text)]">Sell (Highest Bid)</div>
                          <div className="font-bold text-[color:var(--color-primary-text)] mt-0.5">{opp.sellExchange.name}</div>
                          <div className="font-mono font-bold text-[color:var(--color-positive-text)] text-sm mt-1 tabular-nums">
                            ${fmtPrice(opp.sellExchange.bidPrice)}
                          </div>
                          <div className="text-[10px] text-[color:var(--color-disabled-text)] mt-0.5">
                            Fee: {opp.sellExchange.takerFeePercent}%
                          </div>
                        </div>
                      </div>

                      {/* Trade Parameters: Fees, Slippage, Liquidity */}
                      <div className="grid grid-cols-3 gap-1.5 text-[11px] text-[color:var(--color-secondary-text)] bg-[color:var(--color-secondary-bg)] p-2.5 rounded-2xl border border-[color:var(--color-border)]">
                        <div>
                          <span className="text-[color:var(--color-disabled-text)] block text-[9px]">Transfer Fee:</span>
                          <span className="font-mono font-semibold text-[color:var(--color-primary-text)] tabular-nums">${opp.networkFeeUsd.toFixed(2)}</span>
                        </div>
                        <div>
                          <span className="text-[color:var(--color-disabled-text)] block text-[9px]">Slippage Est:</span>
                          <span className="font-mono font-semibold text-[color:var(--color-primary-text)] tabular-nums">{opp.slippagePercent}%</span>
                        </div>
                        <div>
                          <span className="text-[color:var(--color-disabled-text)] block text-[9px]">Est. Net ROI:</span>
                          <span className="font-mono font-bold text-[color:var(--color-positive-text)] tabular-nums">+{opp.netSpreadPercent}%</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-[color:var(--color-disabled-text)] flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3" />
                          Verified {Math.max(0, Math.round((Date.now() - new Date(opp.lastVerifiedAt).getTime()) / 1000))}s ago
                        </span>

                        <div className="flex items-center gap-2">
                        {userProfile?.role === 'admin' && (
                          <button
                            onClick={() => openInFast(opp.pair, opp.buyExchange.id, opp.sellExchange.id, calcCapital)}
                            className="px-3 py-1.5 bg-[#B6F23A] text-[#0B0D10] text-xs font-bold rounded-xl flex items-center gap-1 min-h-[36px]"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>Screener Fast</span>
                          </button>
                        )}
                        <button
                          onClick={() => loadOpportunityToCalculator(opp)}
                          className="px-3 py-1.5 bg-[color:var(--color-gold)]/15 hover:bg-[color:var(--color-gold)]/25 border border-[color:var(--color-gold)]/40 text-[color:var(--color-gold-text)] text-xs font-bold rounded-xl flex items-center gap-1 transition-all"
                        >
                          <Calculator className="w-3.5 h-3.5" />
                          <span>Calculate Trade</span>
                        </button>
                        </div>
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
                        className="w-full flex items-center gap-3 bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] hover:border-[color:var(--color-gold)]/40 rounded-3xl p-4 text-left transition-all"
                      >
                        <span className="w-11 h-11 rounded-2xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/30 flex items-center justify-center text-[color:var(--color-gold-text)] shrink-0">
                          <Lock className="w-5 h-5" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-bold text-[color:var(--color-primary-text)]">Pair hidden</span>
                          <span className="block text-[11px] text-[color:var(--color-secondary-text)]">Upgrade to see this opportunity</span>
                        </span>
                        <span className="text-xs font-bold text-[color:var(--color-gold-text)] shrink-0">Upgrade →</span>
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
                    <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-8 text-center space-y-2">
                      <AlertCircle className="w-8 h-8 text-[color:var(--color-disabled-text)] mx-auto" />
                      <div className="text-xs font-bold text-[color:var(--color-primary-text)]">No Arbitrage Opportunities Found</div>
                      <div className="text-[11px] text-[color:var(--color-secondary-text)] max-w-xs mx-auto">
                        Try lowering your minimum spread threshold or selecting &quot;All Pairs&quot;.
                      </div>
                      {activeFilterCount > 0 && (
                        <button onClick={() => setFilters(DEFAULT_FILTERS)} className="text-xs font-bold text-[color:var(--color-gold-text)]">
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
                <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-[color:var(--color-primary-text)]">Trading Capital ($ USD / USDT)</span>
                      <div className="text-[10px] text-[color:var(--color-secondary-text)]">Position size for calculation</div>
                    </div>
                    <input
                      type="number"
                      value={calcCapital}
                      onChange={e => setCalcCapital(Math.max(10, parseFloat(e.target.value) || 0))}
                      className="w-32 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-3 py-1.5 text-sm font-mono font-bold text-[color:var(--color-gold-text)] text-right tabular-nums focus:outline-none focus:border-[color:var(--color-gold)]"
                    />
                  </div>

                  {/* Preset Capital Chips */}
                  <div className="flex gap-2 pt-1 border-t border-[color:var(--color-border)]">
                    {[500, 1000, 5000, 10000].map(amt => (
                      <button
                        key={amt}
                        onClick={() => setCalcCapital(amt)}
                        className={`flex-1 py-1.5 rounded-xl text-[11px] font-mono tabular-nums transition-all ${
                          calcCapital === amt
                            ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold shadow-md shadow-[color:var(--color-gold)]/20'
                            : 'bg-[color:var(--color-elevated-surface)] text-[color:var(--color-secondary-text)] border border-[color:var(--color-border)] hover:text-[color:var(--color-primary-text)]'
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
                  <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-3.5 space-y-2.5">
                    <div className="text-xs font-bold text-[color:var(--color-primary-text)] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[color:var(--color-info)]" />
                      Buy Exchange (Ask)
                    </div>

                    <div>
                      <label className="text-[10px] text-[color:var(--color-secondary-text)] block mb-0.5">Exchange Name</label>
                      <input
                        type="text"
                        value={calcBuyExchange}
                        onChange={e => { setCalcBuyExchange(e.target.value); setCalcBuyExchangeId(''); }}
                        className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-2.5 py-1.5 text-xs text-[color:var(--color-primary-text)] focus:outline-none focus:border-[color:var(--color-gold)]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-[color:var(--color-secondary-text)] block mb-0.5">Ask Price ($)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={calcBuyAskPrice}
                        onChange={e => setCalcBuyAskPrice(parseFloat(e.target.value) || 1)}
                        className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-2.5 py-1.5 text-sm font-mono font-bold text-[color:var(--color-positive-text)] tabular-nums focus:outline-none focus:border-[color:var(--color-gold)]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-[color:var(--color-secondary-text)] block mb-0.5">Taker Fee %</label>
                      <input
                        type="number"
                        step="0.01"
                        value={calcBuyFee}
                        onChange={e => setCalcBuyFee(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[color:var(--color-primary-text)] tabular-nums focus:outline-none focus:border-[color:var(--color-gold)]"
                      />
                    </div>
                  </div>

                  {/* Sell Exchange Card */}
                  <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-3.5 space-y-2.5">
                    <div className="text-xs font-bold text-[color:var(--color-primary-text)] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[color:var(--color-positive)]" />
                      Sell Exchange (Bid)
                    </div>

                    <div>
                      <label className="text-[10px] text-[color:var(--color-secondary-text)] block mb-0.5">Exchange Name</label>
                      <input
                        type="text"
                        value={calcSellExchange}
                        onChange={e => { setCalcSellExchange(e.target.value); setCalcSellExchangeId(''); }}
                        className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-2.5 py-1.5 text-xs text-[color:var(--color-primary-text)] focus:outline-none focus:border-[color:var(--color-gold)]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-[color:var(--color-secondary-text)] block mb-0.5">Bid Price ($)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={calcSellBidPrice}
                        onChange={e => setCalcSellBidPrice(parseFloat(e.target.value) || 1)}
                        className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-2.5 py-1.5 text-sm font-mono font-bold text-[color:var(--color-positive-text)] tabular-nums focus:outline-none focus:border-[color:var(--color-gold)]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-[color:var(--color-secondary-text)] block mb-0.5">Taker Fee %</label>
                      <input
                        type="number"
                        step="0.01"
                        value={calcSellFee}
                        onChange={e => setCalcSellFee(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[color:var(--color-primary-text)] tabular-nums focus:outline-none focus:border-[color:var(--color-gold)]"
                      />
                    </div>
                  </div>
                </div>

                {/* Transfer & Execution Costs */}
                <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-3.5 space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--color-secondary-text)]">
                    Network &amp; Execution Costs
                  </span>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="text-[10px] text-[color:var(--color-secondary-text)] block mb-0.5">
                        Withdrawal / Network Fee ($)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={calcNetworkFee}
                        onChange={e => setCalcNetworkFee(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[color:var(--color-primary-text)] tabular-nums focus:outline-none focus:border-[color:var(--color-gold)]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-[color:var(--color-secondary-text)] block mb-0.5">
                        Orderbook Slippage %
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={calcSlippage}
                        onChange={e => setCalcSlippage(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[color:var(--color-primary-text)] tabular-nums focus:outline-none focus:border-[color:var(--color-gold)]"
                      />
                    </div>
                  </div>
                </div>

                {/* Liquidity check against the real order books */}
                <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--color-secondary-text)]">Liquidity check</span>
                    {fillLoading && <span className="text-[10px] text-[color:var(--color-secondary-text)]">Checking order books…</span>}
                  </div>
                  {!calcBuyExchangeId || !calcSellExchangeId ? (
                    <div className="text-[11px] text-[color:var(--color-secondary-text)]">Open an opportunity from the Scanner and tap Calculate to check whether the order books can fill your size.</div>
                  ) : fillError ? (
                    <div className="text-[11px] text-[color:var(--color-negative-text)]">{fillError}</div>
                  ) : fillCheck ? (
                    <>
                      <div className="space-y-1.5" role="list" aria-label="Trade checks">
                        {([
                          ['Liquidity', fillCheck.checks?.liquidity],
                          ['Volume', fillCheck.checks?.volume],
                          ['Good to trade', fillCheck.checks?.trade],
                        ] as const).map(([label, c]) => c && (
                          <div key={label} role="listitem" className="flex items-start gap-2 text-[11px]">
                            <span
                              className={`mt-px w-4 h-4 shrink-0 rounded-full flex items-center justify-center text-[10px] font-black ${c.ok ? 'bg-[color:var(--color-positive)] text-[color:var(--color-on-gold)]' : 'bg-[color:var(--color-negative)] text-white'}`}
                              aria-label={c.ok ? 'Pass' : 'Fail'}
                            >
                              {c.ok ? '✓' : '✕'}
                            </span>
                            <span>
                              <span className="font-bold text-[color:var(--color-primary-text)]">{label}</span>
                              <span className="block text-[color:var(--color-secondary-text)]">{c.detail}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className={`text-xs font-bold ${fillCheck.verdict === 'enough' ? 'text-[color:var(--color-positive-text)]' : fillCheck.verdict === 'partial' ? 'text-[color:var(--color-gold-text)]' : 'text-[color:var(--color-negative-text)]'}`}>
                        {fillCheck.verdict === 'enough' ? '✅' : fillCheck.verdict === 'partial' ? '⚠️' : '⛔'} {fillCheck.message}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                          <div className="text-[color:var(--color-secondary-text)]">Buy fills</div>
                          <div className="font-mono font-bold text-[color:var(--color-primary-text)]">{fillCheck.buyFillPercent}% · slip {fillCheck.buySlippagePercent}%</div>
                        </div>
                        <div className="p-2 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                          <div className="text-[color:var(--color-secondary-text)]">Sell fills</div>
                          <div className="font-mono font-bold text-[color:var(--color-primary-text)]">{fillCheck.sellFillPercent}% · slip {fillCheck.sellSlippagePercent}%</div>
                        </div>
                        <div className="p-2 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                          <div className="text-[color:var(--color-secondary-text)]">Profit on filled part</div>
                          <div className={`font-mono font-bold ${fillCheck.netProfitUsd > 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}`}>{fillCheck.netProfitUsd > 0 ? '+' : '-'}${Math.abs(fillCheck.netProfitUsd).toFixed(2)}</div>
                        </div>
                        <div className="p-2 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                          <div className="text-[color:var(--color-secondary-text)]">Max profitable size</div>
                          <div className="font-mono font-bold text-[color:var(--color-primary-text)]">${fillCheck.maxProfitableUsd.toLocaleString()}</div>
                        </div>
                      </div>
                      <div className="text-[10px] text-[color:var(--color-secondary-text)]">Based on the top 100 order-book levels right now, before the network fee. Books move fast; re-check before trading.</div>
                    </>
                  ) : null}
                </div>

                {userProfile?.role === 'admin' && calcBuyExchangeId && calcSellExchangeId && (
                  <button onClick={() => openInFast(calcPair, calcBuyExchangeId, calcSellExchangeId, calcCapital)} className="w-full py-3 bg-[#B6F23A] text-[#0B0D10] font-bold rounded-2xl flex items-center justify-center gap-2 min-h-[48px]">
                    <Zap className="w-4 h-4" /> Execute with Screener Fast
                  </button>
                )}
                {/* Detailed Calculation Results */}
                <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-4 space-y-3.5 shadow-xl">
                  <div className="flex items-center justify-between pb-3 border-b border-[color:var(--color-border)]">
                    <div>
                      <div className="text-xs text-[color:var(--color-secondary-text)]">Trade Viability</div>
                      <div
                        className={`text-sm font-bold mt-0.5 ${
                          calculationResult.isArbitrage ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'
                        }`}
                      >
                        {calculationResult.isArbitrage
                          ? 'Profitable Arbitrage Opportunity'
                          : 'Unprofitable After Costs & Fees'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-[color:var(--color-secondary-text)]">Gross Spread</div>
                      <div className="text-base font-bold font-mono text-[color:var(--color-primary-text)] tabular-nums">
                        +{calculationResult.grossSpreadPercent}%
                      </div>
                    </div>
                  </div>

                  {/* Accounting Breakdown */}
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between p-2.5 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                      <span className="text-[color:var(--color-secondary-text)]">Coins Purchased ({calcPair.split('/')[0]}):</span>
                      <span className="font-mono text-[color:var(--color-primary-text)] font-bold tabular-nums">{calculationResult.coinAmountBought}</span>
                    </div>

                    <div className="flex justify-between p-2.5 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                      <span className="text-[color:var(--color-secondary-text)]">Buy Taker Fee:</span>
                      <span className="font-mono text-[color:var(--color-negative-text)] tabular-nums">-${calculationResult.buyFeeUsd.toFixed(2)}</span>
                    </div>

                    <div className="flex justify-between p-2.5 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                      <span className="text-[color:var(--color-secondary-text)]">Blockchain Network Fee:</span>
                      <span className="font-mono text-[color:var(--color-negative-text)] tabular-nums">-${calculationResult.networkFeeUsd.toFixed(2)}</span>
                    </div>

                    <div className="flex justify-between p-2.5 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                      <span className="text-[color:var(--color-secondary-text)]">Sell Taker Fee:</span>
                      <span className="font-mono text-[color:var(--color-negative-text)] tabular-nums">-${calculationResult.sellFeeUsd.toFixed(2)}</span>
                    </div>

                    <div className="flex justify-between p-2.5 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                      <span className="text-[color:var(--color-secondary-text)]">Required Breakeven Spread:</span>
                      <span className="font-mono text-[color:var(--color-primary-text)] font-semibold tabular-nums">+{calculationResult.breakevenSpreadPercent}%</span>
                    </div>
                  </div>

                  {/* Final Net Profit Card */}
                  <div className="bg-[color:var(--color-secondary-bg)] rounded-2xl p-3.5 border border-[color:var(--color-border)] flex items-center justify-between">
                    <div>
                      <div className="text-[10px] text-[color:var(--color-secondary-text)] uppercase tracking-wider">
                        Estimated Net Profit
                      </div>
                      <div
                        className={`text-lg font-mono font-bold tabular-nums ${
                          calculationResult.netProfitUsd > 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'
                        }`}
                      >
                        {calculationResult.netProfitUsd > 0 ? `+$${calculationResult.netProfitUsd.toFixed(2)}` : `-$${Math.abs(calculationResult.netProfitUsd).toFixed(2)}`}
                        <span className="text-xs font-normal ml-1">({calculationResult.netRoiPercent}%)</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-[color:var(--color-secondary-text)] uppercase tracking-wider">Net Proceeds</div>
                      <div className="text-sm font-mono font-semibold text-[color:var(--color-primary-text)] tabular-nums">
                        ${calculationResult.netRevenueUsd.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  {calculationResult.warnings.length > 0 && (
                    <div className="p-2.5 bg-[color:var(--color-negative)]/10 border border-[color:var(--color-negative)]/30 rounded-2xl space-y-1">
                      {calculationResult.warnings.map((w: string, idx: number) => (
                        <div key={idx} className="text-[11px] text-[color:var(--color-negative-text)] flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[color:var(--color-negative-text)] mt-0.5" />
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
                  <span className="text-xs font-bold text-[color:var(--color-primary-text)] uppercase tracking-wider">
                    Bookmarked Crypto Opportunities
                  </span>
                  <span className="text-xs text-[color:var(--color-secondary-text)] font-mono">
                    {savedOpportunitiesList.length} of {userProfile?.subscription?.tier === 'pro' ? '100' : '15'} limit
                  </span>
                </div>

                {savedOpportunitiesList.map(opp => (
                  <div
                    key={opp.id}
                    className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[color:var(--color-primary-text)]">{opp.pair}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[color:var(--color-positive-text)] tabular-nums">
                          +{opp.grossSpreadPercent}%
                        </span>
                        <button
                          onClick={() => toggleSaveWatchlist(opp.id)}
                          className="text-[color:var(--color-negative-text)] hover:text-[color:var(--color-negative-text)]/80 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-xl p-2">
                        <div className="text-[9px] font-bold text-[color:var(--color-positive-text)] tracking-wider">BUY</div>
                        <div className="font-bold text-[color:var(--color-primary-text)] truncate">{opp.buyExchange.name}</div>
                        <div className="font-mono text-[color:var(--color-secondary-text)] tabular-nums">${fmtPrice(opp.buyExchange.askPrice)}</div>
                      </div>
                      <div className="bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-xl p-2">
                        <div className="text-[9px] font-bold text-[color:var(--color-negative-text)] tracking-wider">SELL</div>
                        <div className="font-bold text-[color:var(--color-primary-text)] truncate">{opp.sellExchange.name}</div>
                        <div className="font-mono text-[color:var(--color-secondary-text)] tabular-nums">${fmtPrice(opp.sellExchange.bidPrice)}</div>
                      </div>
                    </div>

                    <div className="text-[11px] text-[color:var(--color-secondary-text)]">
                      Liquidity: <span className="font-mono font-semibold text-[color:var(--color-primary-text)]">${Math.round(opp.liquidityAvailableUsd).toLocaleString()}</span>
                      {' | '}Profit (per $1,000):{' '}
                      <span className={`font-mono font-bold ${opp.estimatedNetProfitUsd >= 0 ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-negative-text)]'}`}>
                        {opp.estimatedNetProfitUsd >= 0 ? '+' : '-'}${Math.abs(opp.estimatedNetProfitUsd).toFixed(2)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[color:var(--color-border)] text-xs">
                      <span className="text-[color:var(--color-secondary-text)]">Est. ROI: <strong className="text-[color:var(--color-positive-text)] font-mono tabular-nums">+{opp.netSpreadPercent}%</strong></span>
                      <button
                        onClick={() => loadOpportunityToCalculator(opp)}
                        className="text-[color:var(--color-gold-text)] font-bold flex items-center gap-1"
                      >
                        Calculate Stakes →
                      </button>
                    </div>
                  </div>
                ))}

                {savedOpportunitiesList.length === 0 && (
                  <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-8 text-center space-y-2">
                    <Bookmark className="w-8 h-8 text-[color:var(--color-disabled-text)] mx-auto" />
                    <div className="text-xs font-bold text-[color:var(--color-primary-text)]">No Saved Opportunities</div>
                    <div className="text-[11px] text-[color:var(--color-secondary-text)] max-w-xs mx-auto">
                      Click the bookmark icon on any opportunity in the Scanner to track price movements.
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ----------------- TAB: PROFILE ----------------- */}
            {activeTab === 'profile' && (
              <div className="space-y-4">
                {token && <AssistantBubble token={token} />}
                {/* SUB-SCREEN 1: AIRDROPS & WAVES */}
                {profileSubScreen === 'airdrops' && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    <div className="sticky top-0 z-20 bg-[color:var(--color-main-bg)]/95 backdrop-blur-md pb-3 pt-1 border-b border-[color:var(--color-border)] flex items-center justify-between">
                      <button
                        onClick={() => setProfileSubScreen('menu')}
                        className="flex items-center gap-1.5 text-xs font-bold text-[color:var(--color-gold-text)] hover:text-[color:var(--color-gold-text)] transition-colors py-1 px-1 rounded-lg"
                      >
                        <ChevronLeft className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                        <span>Profile</span>
                      </button>
                      <div className="text-xs font-bold text-[color:var(--color-primary-text)] flex items-center gap-1.5">
                        <Gift className="w-3.5 h-3.5 text-[color:var(--color-gold-text)]" />
                        <span>Airdrops &amp; Waves Radar</span>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-[color:var(--color-positive-text)] bg-[color:var(--color-positive)]/15 border border-[color:var(--color-positive)]/30 px-2 py-0.5 rounded-full">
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
                    <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-4 flex items-center gap-3 shadow-xl">
                      <div className="w-12 h-12 rounded-2xl bg-[color:var(--color-secondary-bg)] border-2 border-[color:var(--color-gold)]/40 flex items-center justify-center text-[color:var(--color-gold-text)] shadow-md shadow-[color:var(--color-gold)]/10">
                        <User className="w-6 h-6" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-[color:var(--color-primary-text)] truncate flex items-center gap-1.5">
                          <span>{userProfile?.displayName || 'Crypto Arbitrage Trader'}</span>
                          <Crown className="w-3.5 h-3.5 text-[color:var(--color-gold-text)]" />
                        </div>
                        <div className="text-xs text-[color:var(--color-secondary-text)] truncate">
                          {userProfile?.email || 'trader@arbitragefinder.pro'}
                        </div>
                      </div>
                      <span className="text-[10px] font-extrabold font-mono text-[color:var(--color-gold-text)] bg-[color:var(--color-gold)]/15 border border-[color:var(--color-gold)]/30 px-2.5 py-1 rounded-full uppercase tracking-wider">
                        PRO YEARLY
                      </span>
                    </div>

                    {/* Daily Rewards & Diamonds Wallet Quick Card */}
                    <div
                      onClick={() => setProfileSubScreen('rewards')}
                      className="cursor-pointer bg-[color:var(--color-card-surface)] border border-[color:var(--color-gold)]/40 rounded-3xl p-4 space-y-3 shadow-xl hover:border-[color:var(--color-gold)]/70 transition-all relative overflow-hidden group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[color:var(--color-gold-text)] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[color:var(--color-gold-text)]" />
                          Virtual Diamonds Wallet
                        </span>
                        <span className="text-[10px] font-bold font-mono uppercase bg-[color:var(--color-gold)]/10 text-[color:var(--color-gold-text)] border border-[color:var(--color-gold)]/30 px-2 py-0.5 rounded-full">
                          Rewards Hub
                        </span>
                      </div>

                      <div className="flex items-center justify-between bg-[color:var(--color-secondary-bg)] p-3 rounded-2xl border border-[color:var(--color-border)]">
                        <div>
                          <div className="text-[10px] text-[color:var(--color-secondary-text)] font-semibold uppercase">Wallet Balance</div>
                          <div className="text-xl font-extrabold font-mono text-[color:var(--color-gold-text)] flex items-center gap-1 mt-0.5 tabular-nums">
                            <span>{rewardsQuickStatus?.diamondBalance ?? 0}</span>
                            <span className="text-xs text-[color:var(--color-gold-text)]">💎</span>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[10px] text-[color:var(--color-secondary-text)] font-semibold uppercase">Daily Streak</div>
                          <div className="inline-flex items-center gap-1 text-xs font-bold font-mono text-[color:var(--color-gold-text)] bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/20 px-2 py-0.5 rounded-lg mt-0.5 tabular-nums">
                            <Flame className="w-3 h-3 text-[color:var(--color-gold-text)] fill-[color:var(--color-gold)]/20" />
                            <span>{rewardsQuickStatus?.currentStreak ?? 0} Days</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-[color:var(--color-secondary-text)] flex items-center justify-between">
                        <span>
                          {rewardsQuickStatus?.todayClaimed ? (
                            <span className="text-[color:var(--color-positive-text)] flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Checked in today (streak active)
                            </span>
                          ) : (
                            <span className="text-[color:var(--color-gold-text)]">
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
                        className="w-full py-2.5 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[color:var(--color-gold)]/20"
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
                    <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl p-4 space-y-3 shadow-xl">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[color:var(--color-primary-text)] flex items-center gap-1.5">
                          <Crown className="w-3.5 h-3.5 text-[color:var(--color-gold-text)]" />
                          Subscription Membership
                        </span>
                        <span className="text-xs font-bold text-[color:var(--color-positive-text)]">Active</span>
                      </div>

                      <p className="text-xs text-[color:var(--color-secondary-text)] leading-relaxed">
                        Your Pro subscription is fully verified. Enjoy real-time orderbook feeds from Binance, Bybit &amp; OKX, M-Pesa automated receipts, and unlimited alert rules.
                      </p>

                      <div className="bg-[color:var(--color-secondary-bg)] p-3 rounded-2xl border border-[color:var(--color-border)] space-y-1.5 text-xs text-[color:var(--color-secondary-text)]">
                        <div className="flex justify-between">
                          <span>Tier:</span>
                          <span className="text-[color:var(--color-primary-text)] font-semibold">Pro Yearly ($378/yr - 10% Discount)</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Next Renewal:</span>
                          <span className="text-[color:var(--color-primary-text)] font-mono">October 2027</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Payment Method:</span>
                          <span className="text-[color:var(--color-positive-text)] font-semibold">Safaricom M-Pesa Buy Goods</span>
                        </div>
                      </div>

                      <button
                        onClick={() => setIsSubscriptionModalOpen(true)}
                        className="w-full py-2.5 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[color:var(--color-gold)]/20"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>Manage / Renew with M-Pesa or Wise</span>
                      </button>
                    </div>

                    {/* Appearance (Light / Dark / System) */}
                    <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl overflow-hidden text-xs shadow-xl">
                      <ThemeSelector />
                    </div>

                    {/* Standard Profile Settings Menu */}
                    <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl overflow-hidden divide-y divide-[color:var(--color-border)] text-xs shadow-xl">
                      {/* Refer & Earn */}
                      <button
                        onClick={() => setActiveProfileDialog('referral')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <Share2 className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                          <span>Refer &amp; Earn</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[color:var(--color-gold-text)] bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/30 px-2 py-0.5 rounded-full">
                            +20% COMMISSION
                          </span>
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                        </div>
                      </button>

                      {/* Telegram Alerts */}
                      <button
                        onClick={() => setActiveProfileDialog('telegram')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <Send className="w-4 h-4 text-[color:var(--color-info-text)]" />
                          <span>Telegram Alerts</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[color:var(--color-secondary-text)] font-mono">@ArbitrageFinderProBot</span>
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                        </div>
                      </button>

                      {/* Notifications */}
                      <button
                        onClick={() => setActiveProfileDialog('notifications')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <Bell className="w-4 h-4 text-[color:var(--color-positive-text)]" />
                          <span>Notifications</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                      </button>

                      {/* Restore Purchases */}
                      <button
                        onClick={() => setActiveProfileDialog('restore')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <RotateCcw className="w-4 h-4 text-[color:var(--color-info-text)]" />
                          <span>Restore Purchases</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                      </button>

                      {/* Screener Fast (owner only) */}
                      {userProfile?.role === 'admin' && (
                        <button
                          onClick={() => setActiveTab('fast')}
                          className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left border-b border-[color:var(--color-border)]"
                        >
                          <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                            <Zap className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                            <span>Screener Fast</span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                        </button>
                      )}

                      {userProfile?.role === 'admin' && token && <AdminResetLink token={token} />}

                      {/* Contact Support */}
                      <button
                        onClick={() => setActiveProfileDialog('support')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <Headphones className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                          <span>Contact Support</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[color:var(--color-positive-text)] font-semibold">24/7 SLA &lt; 15m</span>
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                        </div>
                      </button>

                      {/* Language */}
                      <button
                        onClick={() => setActiveProfileDialog('language')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <Globe className="w-4 h-4 text-[color:var(--color-info-text)]" />
                          <span>Language</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-[color:var(--color-secondary-text)]">English (US)</span>
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                        </div>
                      </button>

                      {/* Hidden Pairs */}
                      <button
                        onClick={() => setActiveProfileDialog('hidden')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <EyeOff className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                          <span>Hidden Pairs</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-[color:var(--color-disabled-text)]">None</span>
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                        </div>
                      </button>

                      {/* Token Transfer Lookup */}
                      <button
                        onClick={() => setActiveProfileDialog('transfer')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <ArrowRightLeft className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                          <span>Token Transfer Lookup</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[color:var(--color-positive-text)] font-mono tabular-nums">Arbitrum $0.12</span>
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                        </div>
                      </button>

                      {/* Configure 50+ Cryptocurrency Exchanges */}
                      <button
                        onClick={() => setIsExchangesModalOpen(true)}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <Building2 className="w-4 h-4 text-[color:var(--color-positive-text)]" />
                          <span>Configure 50+ Cryptocurrency Exchanges</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[color:var(--color-positive-text)] bg-[color:var(--color-positive)]/15 border border-[color:var(--color-positive)]/30 px-1.5 py-0.5 rounded-lg">
                            3 ACTIVE
                          </span>
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                        </div>
                      </button>

                      {/* Invariant & QA Tests */}
                      <button
                        onClick={() => setIsTestRunnerOpen(true)}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <ShieldCheck className="w-4 h-4 text-[color:var(--color-info-text)]" />
                          <span>Section 16 Invariant &amp; Quality Assurance Tests</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[color:var(--color-info-text)] bg-[color:var(--color-info)]/10 border border-[color:var(--color-info)]/20 px-1.5 py-0.5 rounded-lg font-mono">
                            9/9 PASS
                          </span>
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                        </div>
                      </button>

                      {/* Open Web Dashboard */}
                      <button
                        onClick={() => setActiveProfileDialog('dashboard')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <Laptop className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                          <span>Open Web Dashboard</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                      </button>
                    </div>

                    {/* NEW SECTION: REWARDS & OPPORTUNITIES */}
                    <div className="pt-2 pb-0.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--color-gold-text)] flex items-center gap-1.5 px-1">
                        <Sparkles className="w-3.5 h-3.5 text-[color:var(--color-gold-text)]" />
                        <span>Rewards &amp; Opportunities</span>
                      </div>
                    </div>

                    <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl overflow-hidden divide-y divide-[color:var(--color-border)] text-xs shadow-xl">
                      {/* Menu Item 1: Airdrops & Waves */}
                      <button
                        onClick={() => setProfileSubScreen('airdrops')}
                        className="w-full p-4 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left group"
                      >
                        <div className="flex items-center gap-3 text-[color:var(--color-primary-text)]">
                          <div className="w-9 h-9 rounded-2xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/25 flex items-center justify-center text-[color:var(--color-gold-text)] group-hover:scale-105 transition-transform shadow-sm shadow-[color:var(--color-gold)]/10">
                            <Gift className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="font-bold text-[color:var(--color-primary-text)] text-xs flex items-center gap-1.5">
                              <span>Airdrops &amp; Waves</span>
                              <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--color-gold)] animate-pulse" />
                            </div>
                            <div className="text-[11px] text-[color:var(--color-secondary-text)] mt-0.5">
                              Confirmed &amp; Speculative Alpha, Testnets ($0) &amp; Points
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[color:var(--color-gold-text)] bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/30 px-2 py-0.5 rounded-full">
                            RADAR
                          </span>
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)] group-hover:text-[color:var(--color-gold-text)] transition-colors" />
                        </div>
                      </button>

                      {/* Menu Item 2: Daily Check-in & Diamonds */}
                      <button
                        onClick={() => setProfileSubScreen('rewards')}
                        className="w-full p-4 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left group"
                      >
                        <div className="flex items-center gap-3 text-[color:var(--color-primary-text)]">
                          <div className="w-9 h-9 rounded-2xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/25 flex items-center justify-center text-[color:var(--color-gold-text)] group-hover:scale-105 transition-transform shadow-sm shadow-[color:var(--color-gold)]/10">
                            <CalendarCheck className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="font-bold text-[color:var(--color-primary-text)] text-xs flex items-center gap-1.5">
                              <span>Daily Check-in &amp; Diamonds</span>
                              <span className="text-[10px] font-mono text-[color:var(--color-gold-text)] font-bold tabular-nums">
                                ({rewardsQuickStatus?.diamondBalance ?? 0} 💎)
                              </span>
                            </div>
                            <div className="text-[11px] text-[color:var(--color-secondary-text)] mt-0.5">
                              {rewardsQuickStatus?.currentStreak ?? 0}-Day Streak · {rewardsQuickStatus?.todayClaimed
                                ? 'Claimed for today · Streak active'
                                : 'Check in now · Daily diamonds available'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {!rewardsQuickStatus?.todayClaimed ? (
                            <span className="text-[10px] font-extrabold text-[color:var(--color-on-gold)] bg-[color:var(--color-gold)] px-2.5 py-0.5 rounded-full animate-pulse shadow-sm shadow-[color:var(--color-gold)]/30">
                              CLAIM +10 💎
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-[color:var(--color-positive-text)] bg-[color:var(--color-positive)]/15 border border-[color:var(--color-positive)]/30 px-2 py-0.5 rounded-full flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> SECURED
                            </span>
                          )}
                          <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)] group-hover:text-[color:var(--color-gold-text)] transition-colors" />
                        </div>
                      </button>
                    </div>

                    {/* Legal & Account Section */}
                    <div className="pt-2 pb-0.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--color-secondary-text)] px-1">
                        <span>Legal &amp; Account</span>
                      </div>
                    </div>

                    <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl overflow-hidden divide-y divide-[color:var(--color-border)] text-xs shadow-xl">
                      <a
                        href="/contact.html"
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <MessageSquare className="w-4 h-4 text-[color:var(--color-secondary-text)]" />
                          <span>Contact Support</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                      </a>

                      <a
                        href="/help.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <FileText className="w-4 h-4 text-[color:var(--color-secondary-text)]" />
                          <span>Help Centre &amp; Guides</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                      </a>

                      <a
                        href="/community-guidelines.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <Shield className="w-4 h-4 text-[color:var(--color-secondary-text)]" />
                          <span>Community Guidelines</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                      </a>

                      <button
                        onClick={() => setActiveProfileDialog('terms')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <FileText className="w-4 h-4 text-[color:var(--color-secondary-text)]" />
                          <span>Terms of Use &amp; Risk Disclaimers</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                      </button>

                      <button
                        onClick={() => setActiveProfileDialog('privacy')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 text-[color:var(--color-primary-text)]">
                          <Shield className="w-4 h-4 text-[color:var(--color-secondary-text)]" />
                          <span>Privacy Policy &amp; API Non-Custodial Security</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[color:var(--color-disabled-text)]" />
                      </button>

                      <button
                        onClick={() => setActiveProfileDialog('signout')}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left text-[color:var(--color-negative-text)]"
                      >
                        <div className="flex items-center gap-2.5">
                          <LogOut className="w-4 h-4 text-[color:var(--color-negative-text)]" />
                          <span className="font-semibold">Sign Out</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[color:var(--color-negative-text)]/60" />
                      </button>

                      <button
                        onClick={() => {
                          setDeleteSecret('');
                          setDeleteError(null);
                          setActiveProfileDialog('delete');
                        }}
                        className="w-full p-3.5 flex items-center justify-between hover:bg-[color:var(--color-elevated-surface)] transition-colors text-left text-[color:var(--color-negative-text)]"
                      >
                        <div className="flex items-center gap-2.5">
                          <Trash2 className="w-4 h-4 text-[color:var(--color-negative-text)]" />
                          <span className="font-semibold">Delete Account</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[color:var(--color-negative-text)]/60" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ----------------- TAB: MARKETS ----------------- */}
            {activeTab === 'markets' && <MarketsView />}
            {activeTab === 'fast' && userProfile?.role === 'admin' && (
              <ScreenerFastView token={token} opportunities={opportunities as any} preset={fastPreset} onBack={() => setActiveTab('profile')} />
            )}

            {/* ----------------- TAB: CHAT ROOM ----------------- */}
            {activeTab === 'chat' && (
              <div className="space-y-3 animate-in fade-in duration-200">
                <div className="grid grid-cols-3 gap-1 bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] rounded-2xl p-1 text-xs">
                  {(['all', 'spreads', 'alpha'] as const).map(filter => (
                    <button
                      key={filter}
                      onClick={() => setChatFilter(filter)}
                      className={`py-2 rounded-xl font-bold transition-all ${
                        chatFilter === filter ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)]' : 'text-[color:var(--color-secondary-text)]'
                      }`}
                    >
                      {filter === 'all' ? 'All' : filter === 'spreads' ? 'Spreads' : 'Airdrops'}
                    </button>
                  ))}
                </div>

                <p className="text-[11px] text-[color:var(--color-gold-text)] px-1">
                  Need the admin? Type <b>@admin</b> in your message and the assistant will answer here.
                </p>
                <p className="text-[11px] text-[color:var(--color-disabled-text)] px-1">
                  No links, no advice-giving, never share keys or codes.{' '}
                  <a href="/community-guidelines.html" target="_blank" rel="noopener noreferrer" className="text-[color:var(--color-gold-text)] underline">
                    Community guidelines
                  </a>
                </p>

                {chatError && (
                  <div role="alert" className="text-xs text-[color:var(--color-warning-text)] bg-[color:var(--color-warning)]/10 border border-[color:var(--color-warning)]/30 rounded-xl px-3 py-2">
                    {chatError}
                  </div>
                )}

                <div className="space-y-2">
                  {chatMessages.filter(m => chatFilter === 'all' || m.category === chatFilter).length === 0 && !chatError && (
                    <div className="py-10 text-center text-xs text-[color:var(--color-disabled-text)]">No messages yet. Be the first to share a signal.</div>
                  )}
                  {chatMessages
                    .filter(m => chatFilter === 'all' || m.category === chatFilter)
                    .map(msg => (
                      <div key={msg.id} className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-bold text-[color:var(--color-primary-text)] truncate">{msg.sender}</span>
                            <span className="text-[9px] font-extrabold font-mono text-[color:var(--color-gold-text)] bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/20 px-1.5 py-0.5 rounded-full shrink-0">
                              {msg.badge}
                            </span>
                          </div>
                          <span className="text-[10px] text-[color:var(--color-disabled-text)] font-mono shrink-0">{timeAgo(msg.createdAt)}</span>
                        </div>
                        <p className="text-xs text-[color:var(--color-secondary-text)] leading-relaxed break-words">{msg.text}</p>
                        <div className="flex items-center justify-end gap-3 pt-0.5">
                          {msg.mine && (
                            <button onClick={() => deleteChat(msg.id)} className="text-[11px] text-[color:var(--color-disabled-text)] hover:text-[color:var(--color-negative-text)]">
                              Delete
                            </button>
                          )}
                          <button
                            onClick={() => likeChat(msg.id)}
                            className={`text-[11px] flex items-center gap-1 ${msg.likedByMe ? 'text-[color:var(--color-gold-text)] font-bold' : 'text-[color:var(--color-secondary-text)]'}`}
                          >
                            <span>👍</span>
                            <span>{msg.likes}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                </div>

                <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl p-2 flex items-center gap-2 sticky bottom-24 shadow-2xl">
                  <input
                    type="text"
                    maxLength={400}
                    placeholder={chatFilter === 'alpha' ? 'Share airdrop alpha…' : 'Share an arbitrage signal…'}
                    value={newChatMessage}
                    onChange={e => setNewChatMessage(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') sendChat();
                    }}
                    className="flex-1 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-3 py-2 text-xs text-[color:var(--color-primary-text)] placeholder-[color:var(--color-disabled-text)] focus:outline-none focus:border-[color:var(--color-gold)]"
                  />
                  <button
                    onClick={sendChat}
                    disabled={chatSending || !newChatMessage.trim()}
                    aria-label="Send message"
                    className="p-2 bg-[color:var(--color-gold)] disabled:opacity-50 text-[color:var(--color-on-gold)] rounded-xl"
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
            <nav className="pointer-events-auto mx-auto max-w-[390px] bg-[color:var(--color-gold)] rounded-full grid grid-cols-6 py-1.5 px-2 shadow-[0_10px_30px_rgba(0,0,0,0.6)] ring-1 ring-black/10">
              {[
                { id: 'home', label: 'Home', icon: LayoutDashboard },
                { id: 'markets', label: 'Markets', icon: TrendingUp },
                { id: 'scanner', label: 'Scanner', icon: ArrowRightLeft },
                { id: 'chat', label: 'Chat Room', icon: MessageSquare },
                { id: 'saved', label: 'Saved', icon: Bookmark },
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
                        ? 'bg-black/15 text-[color:var(--color-on-gold)]'
                        : 'text-[color:var(--color-on-gold)]/70'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 transition-colors ${
                        isActive ? 'text-[color:var(--color-on-gold)] stroke-[2.5]' : 'text-[color:var(--color-on-gold)]/70'
                      }`}
                    />
                    {badge > 0 && (
                      <span className="absolute top-0.5 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[color:var(--color-main-bg)] text-[color:var(--color-gold-text)] text-[9px] font-bold flex items-center justify-center">
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                    <span
                      className={`text-[9px] mt-0.5 font-medium whitespace-nowrap transition-colors ${
                        isActive ? 'text-[color:var(--color-on-gold)] font-bold' : 'text-[color:var(--color-on-gold)]/70'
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[color:var(--color-main-bg)]/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl shadow-[color:var(--color-shadow-strong)] text-[color:var(--color-primary-text)]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[color:var(--color-primary-text)] flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-[color:var(--color-gold-text)]" />
                {activeDetailOpp.pair}
              </span>
              <span className="text-xs font-bold text-[color:var(--color-positive-text)] font-mono tabular-nums bg-[color:var(--color-positive)]/15 border border-[color:var(--color-positive)]/30 px-2 py-0.5 rounded-lg">
                +{activeDetailOpp.grossSpreadPercent}% Spread
              </span>
            </div>

            <div className="space-y-2 bg-[color:var(--color-secondary-bg)] p-3 rounded-2xl border border-[color:var(--color-border)]">
              <div className="text-[11px] font-bold text-[color:var(--color-secondary-text)] uppercase tracking-wider">
                Cross-Exchange Arbitrage Match
              </div>

              <div className="flex justify-between items-center text-xs py-1 border-b border-[color:var(--color-border)]">
                <span className="text-[color:var(--color-secondary-text)]">Buy Exchange (Ask):</span>
                <span className="font-bold text-[color:var(--color-primary-text)]">
                  {activeDetailOpp.buyExchange.name} @ <span className="text-[color:var(--color-positive-text)] font-mono tabular-nums">${fmtPrice(activeDetailOpp.buyExchange.askPrice)}</span>
                </span>
              </div>

              <div className="flex justify-between items-center text-xs py-1 border-b border-[color:var(--color-border)]">
                <span className="text-[color:var(--color-secondary-text)]">Sell Exchange (Bid):</span>
                <span className="font-bold text-[color:var(--color-primary-text)]">
                  {activeDetailOpp.sellExchange.name} @ <span className="text-[color:var(--color-positive-text)] font-mono tabular-nums">${fmtPrice(activeDetailOpp.sellExchange.bidPrice)}</span>
                </span>
              </div>

              <div className="flex justify-between items-center text-xs py-1 border-b border-[color:var(--color-border)]">
                <span className="text-[color:var(--color-secondary-text)]">Available Liquidity:</span>
                <span className="font-mono text-[color:var(--color-primary-text)] tabular-nums">${activeDetailOpp.liquidityAvailableUsd.toLocaleString()}</span>
              </div>

              <div className="flex justify-between items-center text-xs py-1">
                <span className="text-[color:var(--color-secondary-text)]">Est. Network Transfer Fee:</span>
                <span className="font-mono text-[color:var(--color-primary-text)] tabular-nums">${activeDetailOpp.networkFeeUsd.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => loadOpportunityToCalculator(activeDetailOpp)}
                className="flex-1 py-2.5 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[color:var(--color-gold)]/20"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Open in Calculator</span>
              </button>
              <button
                onClick={() => setActiveDetailOpp(null)}
                className="py-2.5 px-4 bg-[color:var(--color-secondary-bg)] hover:bg-[color:var(--color-elevated-surface)] text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] text-xs font-semibold rounded-xl border border-[color:var(--color-border)]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 50+ Exchanges Manager Modal */}
      {isExchangesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[color:var(--color-main-bg)]/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl max-w-xl w-full max-h-[85vh] overflow-y-auto shadow-2xl shadow-[color:var(--color-shadow-strong)] flex flex-col text-[color:var(--color-primary-text)]">
            <div className="flex items-center justify-between p-5 border-b border-[color:var(--color-border)] sticky top-0 bg-[color:var(--color-card-surface)]/95 backdrop-blur-md z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/20 flex items-center justify-center text-[color:var(--color-gold-text)]">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[color:var(--color-primary-text)]">50+ Supported Exchanges</h2>
                  <p className="text-xs text-[color:var(--color-secondary-text)]">Initial Testing: Binance, Bybit &amp; OKX (Live)</p>
                </div>
              </div>
              <button
                onClick={() => setIsExchangesModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] flex items-center justify-center text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs text-[color:var(--color-secondary-text)] leading-relaxed">
                Official read-only APIs and CCXT integrations. Initial testing is enabled on Binance, Bybit, and OKX.
                {userProfile?.role === 'admin'
                  ? ' As an administrator you can toggle any of the 50+ other exchanges to activate their tickers.'
                  : ' The exchange list is managed by the administrator; the scanner covers every exchange marked Enabled.'}
              </p>

              <div className="space-y-2">
                {exchangesList.map((ex: any) => (
                  <div
                    key={ex.id}
                    className="p-3 bg-[color:var(--color-secondary-bg)] rounded-2xl border border-[color:var(--color-border)] flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                     <ExchangeLogo name={ex.name} websiteUrl={ex.websiteUrl} size={26} />
                     <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[color:var(--color-primary-text)]">{ex.name}</span>
                        {ex.isInitialTesting && (
                          <span className="text-[9px] font-bold text-[color:var(--color-gold-text)] bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/20 px-1.5 py-0.5 rounded-lg">
                            INITIAL TESTING
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[color:var(--color-secondary-text)] mt-0.5">
                        Taker Fee: {ex.takerFeePercent}% · Avg Withdrawal: ${ex.withdrawalFeeUsd}
                      </div>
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
                          ? 'bg-[color:var(--color-positive)] text-[color:var(--color-on-gold)] hover:bg-[color:var(--color-positive)]/90'
                          : 'bg-[color:var(--color-elevated-surface)] text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] border border-[color:var(--color-border)]'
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[color:var(--color-main-bg)]/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl shadow-[color:var(--color-shadow-strong)] text-[color:var(--color-primary-text)]">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[color:var(--color-border)]">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[color:var(--color-primary-text)]">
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
                className="w-7 h-7 rounded-full bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] flex items-center justify-center text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content Based on Dialog */}
            {activeProfileDialog === 'referral' && (
              <div className="space-y-3 text-xs">
                <p className="text-[color:var(--color-secondary-text)]">
                  Invite other crypto arbitrage traders and earn <strong>20% lifetime recurring commission</strong> on every Pro Monthly or Yearly subscription paid via M-Pesa or Wise.
                </p>
                <div className="bg-[color:var(--color-secondary-bg)] p-3 rounded-2xl border border-[color:var(--color-border)] space-y-1">
                  <div className="text-[10px] text-[color:var(--color-secondary-text)] uppercase font-semibold">Your Referral Code</div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-base font-bold text-[color:var(--color-gold-text)]">PRO-ARB-7712</span>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText('https://arbitragefinder.pro/?ref=PRO-ARB-7712');
                        setAlertBanner('Referral link copied to clipboard!');
                        setTimeout(() => setAlertBanner(null), 3000);
                      }}
                      className="px-3 py-1 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold rounded-xl text-xs"
                    >
                      Copy Link
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-[color:var(--color-secondary-text)]">
                  <div className="p-2.5 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                    <div className="text-base font-bold text-[color:var(--color-primary-text)] font-mono tabular-nums">14</div>
                    <div className="text-[10px]">Traders Referred</div>
                  </div>
                  <div className="p-2.5 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)]">
                    <div className="text-base font-bold text-[color:var(--color-positive-text)] font-mono tabular-nums">$420.00</div>
                    <div className="text-[10px]">Total Commissions Paid</div>
                  </div>
                </div>
              </div>
            )}

            {activeProfileDialog === 'telegram' && (
              <div className="space-y-3 text-xs text-[color:var(--color-secondary-text)]">
                <p>
                  Receive instant Telegram notifications when cross-exchange spreads exceed your custom threshold (&gt;0.5% or &gt;1.0%).
                </p>
                <div className="bg-[color:var(--color-secondary-bg)] p-3 rounded-2xl border border-[color:var(--color-border)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[color:var(--color-primary-text)]">Bot Handle:</span>
                    <span className="font-mono text-[color:var(--color-info-text)]">@ArbitrageFinderProBot</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[color:var(--color-primary-text)]">Sync Code:</span>
                    <span className="font-mono text-[color:var(--color-gold-text)] font-bold">TG-98214-ARB</span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setAlertBanner('Test alert sent to linked Telegram session!');
                    setTimeout(() => setAlertBanner(null), 3000);
                    setActiveProfileDialog(null);
                  }}
                  className="w-full py-2.5 bg-[color:var(--color-info)] hover:bg-[color:var(--color-info)]/90 text-[color:var(--color-on-gold)] font-bold rounded-xl"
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
                    <label key={i} className="flex items-center justify-between p-2.5 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)] cursor-pointer">
                      <span className="text-[color:var(--color-secondary-text)]">{pref.label}</span>
                      <input type="checkbox" defaultChecked={pref.defaultChecked} className="accent-[color:var(--color-gold)] w-4 h-4" />
                    </label>
                  ))}
                </div>
                <button
                  onClick={() => {
                    setAlertBanner('Notification preferences saved.');
                    setTimeout(() => setAlertBanner(null), 3000);
                    setActiveProfileDialog(null);
                  }}
                  className="w-full py-2.5 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold rounded-xl"
                >
                  Save Preferences
                </button>
              </div>
            )}

            {activeProfileDialog === 'restore' && (
              <div className="space-y-3 text-xs text-[color:var(--color-secondary-text)] text-center py-2">
                <div className="w-10 h-10 mx-auto rounded-full bg-[color:var(--color-positive)]/15 border border-[color:var(--color-positive)]/30 flex items-center justify-center text-[color:var(--color-positive-text)]">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="font-bold text-[color:var(--color-primary-text)] text-sm">Entitlements Synced</div>
                <p>
                  Found active <strong>Pro Yearly ($378/yr)</strong> subscription verified with Safaricom M-Pesa Buy Goods. All 50+ exchange feeds and features unlocked.
                </p>
                <button
                  onClick={() => setActiveProfileDialog(null)}
                  className="px-5 py-2 bg-[color:var(--color-secondary-bg)] hover:bg-[color:var(--color-elevated-surface)] text-[color:var(--color-primary-text)] border border-[color:var(--color-border)] font-bold rounded-xl"
                >
                  Close
                </button>
              </div>
            )}

            {activeProfileDialog === 'support' && (
              <div className="space-y-3 text-xs text-[color:var(--color-secondary-text)]">
                <p>
                  Pro members receive prioritized live support with an average response time of under 15 minutes.
                </p>
                <div className="space-y-2 bg-[color:var(--color-secondary-bg)] p-3 rounded-2xl border border-[color:var(--color-border)]">
                  <div className="flex justify-between">
                    <span>Email Support:</span>
                    <span className="text-[color:var(--color-primary-text)] font-mono">support@arbitragefinder.pro</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Telegram Desk:</span>
                    <span className="text-[color:var(--color-info-text)] font-mono">@ArbiFinderSupport</span>
                  </div>
                  <div className="flex justify-between">
                    <span>M-Pesa Reconciliation:</span>
                    <span className="text-[color:var(--color-positive-text)] font-mono">finance@arbitragefinder.pro</span>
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
                        ? 'bg-[color:var(--color-gold)]/15 border-[color:var(--color-gold)] text-[color:var(--color-gold-text)] font-bold'
                        : 'bg-[color:var(--color-secondary-bg)] border-[color:var(--color-border)] text-[color:var(--color-secondary-text)] hover:border-[color:var(--color-border)]/80 hover:text-[color:var(--color-primary-text)]'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            )}

            {activeProfileDialog === 'hidden' && (
              <div className="space-y-3 text-xs text-[color:var(--color-secondary-text)] text-center py-2">
                <p>You currently have 0 hidden cryptocurrency trading pairs. All pairs appear in your Scanner and Radar feeds.</p>
                <button
                  onClick={() => setActiveProfileDialog(null)}
                  className="px-4 py-2 bg-[color:var(--color-secondary-bg)] hover:bg-[color:var(--color-elevated-surface)] text-[color:var(--color-primary-text)] border border-[color:var(--color-border)] rounded-xl font-bold"
                >
                  Done
                </button>
              </div>
            )}

            {activeProfileDialog === 'transfer' && (
              <div className="space-y-3 text-xs text-[color:var(--color-secondary-text)]">
                <p>Estimated withdrawal and network fees across verified blockchain networks:</p>
                <div className="bg-[color:var(--color-secondary-bg)] p-3 rounded-2xl border border-[color:var(--color-border)] space-y-1.5 font-mono text-[11px]">
                  <div className="flex justify-between py-1 border-b border-[color:var(--color-border)]">
                    <span className="text-[color:var(--color-secondary-text)]">Solana (SOL):</span>
                    <span className="text-[color:var(--color-positive-text)] font-bold tabular-nums">$0.001</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[color:var(--color-border)]">
                    <span className="text-[color:var(--color-secondary-text)]">Arbitrum One (ARB):</span>
                    <span className="text-[color:var(--color-positive-text)] font-bold tabular-nums">$0.12</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[color:var(--color-border)]">
                    <span className="text-[color:var(--color-secondary-text)]">Polygon (POL):</span>
                    <span className="text-[color:var(--color-positive-text)] font-bold tabular-nums">$0.02</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[color:var(--color-border)]">
                    <span className="text-[color:var(--color-secondary-text)]">Tron (TRC-20 USDT):</span>
                    <span className="text-[color:var(--color-gold-text)] font-bold tabular-nums">$1.00</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[color:var(--color-secondary-text)]">Ethereum Mainnet (ERC-20):</span>
                    <span className="text-[color:var(--color-negative-text)] font-bold tabular-nums">$2.40</span>
                  </div>
                </div>
              </div>
            )}

            {activeProfileDialog === 'dashboard' && (
              <div className="space-y-3 text-xs text-[color:var(--color-secondary-text)]">
                <p>
                  Arbitrage Finder runs seamlessly across mobile and desktop. Access the multi-column desktop terminal by visiting:
                </p>
                <div className="p-3 bg-[color:var(--color-secondary-bg)] rounded-xl border border-[color:var(--color-border)] font-mono text-[color:var(--color-gold-text)] text-center select-all">
                  https://app.arbitragefinder.pro
                </div>
                <button
                  onClick={() => {
                    setViewMode('desktop');
                    setActiveProfileDialog(null);
                  }}
                  className="w-full py-2.5 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold rounded-xl"
                >
                  Switch to Desktop View Mode
                </button>
              </div>
            )}

            {activeProfileDialog === 'terms' && (
              <div className="space-y-2 text-xs text-[color:var(--color-secondary-text)] max-h-60 overflow-y-auto pr-1">
                <p className="font-bold text-[color:var(--color-primary-text)]">1. Real-Time Spot Arbitrage &amp; Risk Disclosure</p>
                <p>
                  Arbitrage Finder calculates mathematical price differentials (spreads) between cryptocurrency spot exchanges. Market prices fluctuate continuously. Slippage, blockchain congestion, deposit confirmation times, and trading fees directly impact net returns.
                </p>
                <p className="font-bold text-[color:var(--color-primary-text)]">2. Read-Only API Integration</p>
                <p>
                  All exchange integrations are strictly read-only public market data tickers. The application never requires withdrawal permissions or private trading keys.
                </p>
                <p className="font-bold text-[color:var(--color-primary-text)]">3. Virtual App Points Disclaimer</p>
                <p>
                  Diamonds are virtual reward points and hold no cash, monetary, or redeemable cryptocurrency value.
                </p>
              </div>
            )}

            {activeProfileDialog === 'privacy' && (
              <div className="space-y-2 text-xs text-[color:var(--color-secondary-text)] max-h-60 overflow-y-auto pr-1">
                <p className="font-bold text-[color:var(--color-primary-text)]">Non-Custodial Architecture</p>
                <p>
                  Arbitrage Finder never stores private wallet keys, recovery seed phrases, or exchange withdrawal credentials. All user credentials and subscriptions are verified securely through authorized payment channels.
                </p>
                <p className="font-bold text-[color:var(--color-primary-text)]">Encrypted Sessions</p>
                <p>
                  Authentication tokens and user preferences are hashed and stored using industry standard cryptographic standards.
                </p>
              </div>
            )}

            {activeProfileDialog === 'delete' && (
              <form
                className="space-y-3 text-xs text-[color:var(--color-secondary-text)]"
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
                <p className="text-[color:var(--color-primary-text)] font-semibold">This permanently deletes your account.</p>
                <p>
                  Your profile, saved opportunities, alerts, airdrop tracking and rewards are removed and cannot be recovered. Payment records are
                  kept without your personal details for accounting. An active subscription is not refunded.
                </p>
                <label className="block">
                  <span className="block mb-1 text-[color:var(--color-primary-text)]">
                    {(userProfile as any)?.hasPassword ? 'Enter your password to confirm' : 'Type DELETE to confirm'}
                  </span>
                  <input
                    type={(userProfile as any)?.hasPassword ? 'password' : 'text'}
                    autoComplete={(userProfile as any)?.hasPassword ? 'current-password' : 'off'}
                    value={deleteSecret}
                    onChange={e => setDeleteSecret(e.target.value)}
                    className="w-full bg-[color:var(--color-main-bg)] border border-[color:var(--color-border)] focus:border-[color:var(--color-negative)] outline-none rounded-xl px-3 py-2.5 text-sm text-[color:var(--color-primary-text)]"
                  />
                </label>
                {deleteError && (
                  <div role="alert" className="text-[color:var(--color-negative-text)] bg-[color:var(--color-negative)]/10 border border-[color:var(--color-negative)]/30 rounded-xl px-3 py-2">
                    {deleteError}
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={deleting || !deleteSecret}
                    className="flex-1 py-2.5 bg-[color:var(--color-negative)] hover:bg-[color:var(--color-negative)]/90 text-white font-bold rounded-xl disabled:opacity-50"
                  >
                    {deleting ? 'Deleting…' : 'Delete my account'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveProfileDialog(null)}
                    className="flex-1 py-2.5 bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] text-[color:var(--color-secondary-text)] font-bold rounded-xl"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {activeProfileDialog === 'signout' && (
              <div className="space-y-3 text-xs text-[color:var(--color-secondary-text)] text-center py-2">
                <p>Are you sure you want to sign out?</p>
                <div className="flex gap-2">
                  <button
                    onClick={handleSignOut}
                    className="flex-1 py-2.5 bg-[color:var(--color-negative)] hover:bg-[color:var(--color-negative)]/90 text-white font-bold rounded-xl"
                  >
                    Confirm Sign Out
                  </button>
                  <button
                    onClick={() => setActiveProfileDialog(null)}
                    className="flex-1 py-2.5 bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] text-[color:var(--color-secondary-text)] font-bold rounded-xl"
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
    </Suspense>
  );
}
