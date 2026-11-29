import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Search,
  Filter,
  ShieldCheck,
  ShieldAlert,
  Gift,
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  ChevronRight,
  AlertTriangle,
  Award,
  RefreshCw,
} from 'lucide-react';
import { AirdropOpportunity, ParticipationStatus } from '../types';
import { AirdropDetailModal } from './AirdropDetailModal';
import { AirdropRewardModal } from './AirdropRewardModal';
import { SecurityGuideModal } from './SecurityGuideModal';

const CATEGORIES = [
  { id: 'all', label: 'All Waves' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'new', label: 'New' },
  { id: 'live', label: 'Live candidates' },
  { id: 'speculative', label: 'Speculative' },
  { id: 'testnets', label: 'Testnets ($0)' },
  { id: 'points', label: 'Points Programs' },
  { id: 'quests', label: 'Quests & Galxe' },
  { id: 'tge_soon', label: 'TGE Soon' },
  { id: 'expiring_soon', label: 'Expiring Soon' },
];

const NETWORKS = [
  'All Networks',
  'Monad',
  'Berachain',
  'Story Protocol',
  'Movement',
  'Base',
  'Linea',
  'Hyperliquid L1',
  'Aleo',
  'Fuel',
  'Scroll',
];

interface AirdropsViewProps {
  token?: string;
  onSelectAirdrop?: (airdrop: AirdropOpportunity) => void;
}

const AirdropLogo: React.FC<{ name: string; url?: string; site?: string }> = ({ name, url, site }) => {
  let host = '';
  try { host = site ? new URL(site).hostname : ''; } catch { /* ignore */ }
  const sources = [url, host ? `https://www.google.com/s2/favicons?domain=${host}&sz=64` : ''].filter(Boolean) as string[];
  const [i, setI] = useState(0);
  if (i >= sources.length) {
    return (
      <div className="w-11 h-11 shrink-0 rounded-xl bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] flex items-center justify-center font-bold text-[color:var(--color-gold-text)]">
        {name.charAt(0).toUpperCase()}
      </div>
    );
  }
  return (
    <img src={sources[i]} alt="" loading="lazy" onError={() => setI(i + 1)} className="w-11 h-11 shrink-0 rounded-xl bg-white object-contain border border-[color:var(--color-border)]" />
  );
};

export const AirdropsView: React.FC<AirdropsViewProps> = ({ token }) => {
  const [airdrops, setAirdrops] = useState<AirdropOpportunity[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedNetwork, setSelectedNetwork] = useState('All Networks');
  const [selectedRisk, setSelectedRisk] = useState('all');
  const [activeStatusTab, setActiveStatusTab] = useState<'all' | 'tracked' | 'active' | 'claimed'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [selectedAirdrop, setSelectedAirdrop] = useState<AirdropOpportunity | null>(null);
  const [rewardModalAirdrop, setRewardModalAirdrop] = useState<AirdropOpportunity | null>(null);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);

  // Portfolio Summary
  const [portfolio, setPortfolio] = useState<{
    totalTracked: number;
    activeCount: number;
    completedCount: number;
    claimedCount: number;
    totalTasksCompleted: number;
    totalEstimatedRewardsUsd: number;
  }>({
    totalTracked: 0,
    activeCount: 0,
    completedCount: 0,
    claimedCount: 0,
    totalTasksCompleted: 0,
    totalEstimatedRewardsUsd: 0,
  });

  const fetchAirdropsData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCategory !== 'all') params.set('category', selectedCategory);
      if (selectedNetwork !== 'All Networks') params.set('network', selectedNetwork);
      if (selectedRisk !== 'all') params.set('riskLevel', selectedRisk);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await fetch(`/api/airdrops?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setAirdrops(data.airdrops || []);
        setActionError(null);
      } else {
        setActionError(`Could not load airdrops (error ${res.status}).`);
      }

      // Fetch Portfolio
      const portRes = await fetch('/api/airdrops/user/portfolio', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (portRes.ok) {
        const portData = await portRes.json();
        if (portData.portfolio) {
          setPortfolio(portData.portfolio);
        }
      }
    } catch (err) {
      console.error('Failed to load airdrops:', err);
      setActionError('Could not reach the server. Check your connection and refresh.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAirdropsData();
  }, [selectedCategory, selectedNetwork, selectedRisk, token]);

  // Handle task toggling
  const handleToggleTask = async (airdropId: string, taskId: string) => {
    try {
      const res = await fetch(`/api/airdrops/${airdropId}/tasks/toggle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ taskId }),
      });

      if (!res.ok) setActionError(res.status === 401 ? 'Please sign in again.' : `That did not save (error ${res.status}). Try again.`);
      if (res.ok) {
        const data = await res.json();
        // Update local airdrop state
        setAirdrops((prev) =>
          prev.map((a) => (a.id === airdropId ? { ...a, userTracking: data.userTracking } : a))
        );
        if (selectedAirdrop && selectedAirdrop.id === airdropId) {
          setSelectedAirdrop((prev) => (prev ? { ...prev, userTracking: data.userTracking } : null));
        }
        // Refresh portfolio
        const portRes = await fetch('/api/airdrops/user/portfolio', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (portRes.ok) {
          const portData = await portRes.json();
          setPortfolio(portData.portfolio);
        }
      }
    } catch (err) {
      console.error('Failed to toggle airdrop task:', err);
      setActionError('Could not reach the server. Try again.');
    }
  };

  // Handle participation status updates
  const handleUpdateStatus = async (airdropId: string, status: ParticipationStatus) => {
    try {
      const res = await fetch(`/api/airdrops/${airdropId}/track`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status }),
      });

      if (!res.ok) setActionError(res.status === 401 ? 'Please sign in again.' : `That did not save (error ${res.status}). Try again.`);
      if (res.ok) {
        const data = await res.json();
        setAirdrops((prev) =>
          prev.map((a) => (a.id === airdropId ? { ...a, userTracking: data.tracking } : a))
        );
        if (selectedAirdrop && selectedAirdrop.id === airdropId) {
          setSelectedAirdrop((prev) => (prev ? { ...prev, userTracking: data.tracking } : null));
        }
        // Refresh portfolio
        const portRes = await fetch('/api/airdrops/user/portfolio', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (portRes.ok) {
          const portData = await portRes.json();
          setPortfolio(portData.portfolio);
        }
      }
    } catch (err) {
      console.error('Failed to update tracking status:', err);
      setActionError('Could not reach the server. Try again.');
    }
  };

  // Handle Recording Claimed Rewards
  const handleSaveReward = async (rewardData: {
    tokenAmount: number;
    tokenSymbol: string;
    estimatedValueUsd: number;
    claimedAt: string;
    txHash?: string;
    notes?: string;
  }) => {
    if (!rewardModalAirdrop) return;
    try {
      const res = await fetch(`/api/airdrops/${rewardModalAirdrop.id}/reward`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(rewardData),
      });

      if (!res.ok) setActionError(res.status === 401 ? 'Please sign in again.' : `That did not save (error ${res.status}). Try again.`);
      if (res.ok) {
        const data = await res.json();
        setAirdrops((prev) =>
          prev.map((a) => (a.id === rewardModalAirdrop.id ? { ...a, userTracking: data.tracking } : a))
        );
        if (selectedAirdrop && selectedAirdrop.id === rewardModalAirdrop.id) {
          setSelectedAirdrop((prev) => (prev ? { ...prev, userTracking: data.tracking } : null));
        }
        // Refresh portfolio
        const portRes = await fetch('/api/airdrops/user/portfolio', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (portRes.ok) {
          const portData = await portRes.json();
          setPortfolio(portData.portfolio);
        }
      }
    } catch (err) {
      console.error('Failed to record reward:', err);
      setActionError('Could not reach the server. Try again.');
    }
  };

  // Filtered list based on active status tab and search
  const networkOptions = useMemo(() => {
    const set = new Set<string>(NETWORKS.slice(1));
    airdrops.forEach((a) => a.network && set.add(a.network));
    return ['All Networks', ...Array.from(set)];
  }, [airdrops]);

  const filteredAirdrops = useMemo(() => {
    return airdrops.filter((a) => {
      // Status filter
      if (activeStatusTab === 'tracked') {
        if (!a.userTracking) return false;
      } else if (activeStatusTab === 'active') {
        if (!a.userTracking || a.userTracking.status !== 'active') return false;
      } else if (activeStatusTab === 'claimed') {
        if (!a.userTracking || a.userTracking.status !== 'claimed') return false;
      }

      // Client search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          a.name.toLowerCase().includes(q) ||
          (a.symbol && a.symbol.toLowerCase().includes(q)) ||
          a.network.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          a.backers.some((b) => b.toLowerCase().includes(q));
        if (!match) return false;
      }

      return true;
    });
  }, [airdrops, activeStatusTab, searchQuery]);

  return (
    <div className="space-y-4">
      {actionError && (
        <div role="alert" className="flex items-center justify-between gap-2 text-xs text-[color:var(--color-warning-text)] bg-[color:var(--color-warning)]/10 border border-[color:var(--color-warning)]/30 rounded-xl px-3 py-2">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="font-bold underline shrink-0">Dismiss</button>
        </div>
      )}
      {/* Overview & Security Banner with Dark Gold Glassmorphism */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] shadow-xl shadow-[color:var(--color-shadow-soft)] relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[color:var(--color-gold-text)] uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[color:var(--color-gold-text)]" />
                Crypto Alpha & Waves Radar
              </span>
              <span className="text-[11px] text-[color:var(--color-secondary-text)]">
                · Verified Research
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[color:var(--color-primary-text)] tracking-tight">
              Airdrops & Upcoming Waves
            </h1>
            <p className="text-xs text-[color:var(--color-secondary-text)] max-w-xl leading-relaxed">
              Track verified ecosystem waves, free testnets, points programs, and Layer 1/2 token opportunities with step-by-step checklists and anti-drainer security protection.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsSecurityModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] text-[color:var(--color-gold-text)] border border-[color:var(--color-border)] hover:border-[color:var(--color-gold)]/40 text-xs font-semibold flex items-center gap-1.5 transition shadow-sm"
            >
              <ShieldAlert className="w-4 h-4 text-[color:var(--color-gold-text)]" />
              Security Shield
            </button>
            <button aria-label="Refresh Airdrops"
              onClick={fetchAirdropsData}
              disabled={loading}
              className="p-2 rounded-xl bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] border border-[color:var(--color-border)] transition"
              title="Refresh Airdrops"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[color:var(--color-gold-text)]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Portfolio Stats Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-4 mt-3 border-t border-[color:var(--color-border)]">
          <div className="p-2.5 rounded-xl bg-[color:var(--color-secondary-bg)]/80 border border-[color:var(--color-border)]">
            <div className="text-[10px] font-medium text-[color:var(--color-secondary-text)] uppercase tracking-wider">
              Active Waves
            </div>
            <div className="text-base sm:text-lg font-bold text-[color:var(--color-primary-text)] mt-0.5 tabular-nums">
              {portfolio.activeCount} <span className="text-xs font-normal text-[color:var(--color-disabled-text)]">farming</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[color:var(--color-secondary-bg)]/80 border border-[color:var(--color-border)]">
            <div className="text-[10px] font-medium text-[color:var(--color-secondary-text)] uppercase tracking-wider">
              Tasks Completed
            </div>
            <div className="text-base sm:text-lg font-bold text-[color:var(--color-positive-text)] mt-0.5 tabular-nums">
              {portfolio.totalTasksCompleted} <span className="text-xs font-normal text-[color:var(--color-disabled-text)]">done</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[color:var(--color-secondary-bg)]/80 border border-[color:var(--color-border)]">
            <div className="text-[10px] font-medium text-[color:var(--color-secondary-text)] uppercase tracking-wider">
              Claimed Airdrops
            </div>
            <div className="text-base sm:text-lg font-bold text-[color:var(--color-gold-text)] mt-0.5 tabular-nums">
              {portfolio.claimedCount} <span className="text-xs font-normal text-[color:var(--color-disabled-text)]">received</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[color:var(--color-secondary-bg)]/80 border border-[color:var(--color-border)]">
            <div className="text-[10px] font-medium text-[color:var(--color-secondary-text)] uppercase tracking-wider">
              Recorded Rewards
            </div>
            <div className="text-base sm:text-lg font-bold text-[color:var(--color-positive-text)] mt-0.5 font-mono tabular-nums">
              ${portfolio.totalEstimatedRewardsUsd.toLocaleString()} <span className="text-xs font-normal text-[color:var(--color-disabled-text)]">USD</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="space-y-3 bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] p-3 sm:p-4 rounded-2xl shadow-lg">
        {/* Top Filter Row: Search & Dropdowns */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[color:var(--color-disabled-text)] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by project, network, or VC backer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl text-xs text-[color:var(--color-primary-text)] placeholder-[color:var(--color-disabled-text)] focus:outline-none focus:border-[color:var(--color-gold)] transition"
            />
          </div>

          <div className="flex gap-2">
            <select
              value={selectedNetwork}
              onChange={(e) => setSelectedNetwork(e.target.value)}
              className="px-3 py-2 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl text-xs text-[color:var(--color-primary-text)] focus:outline-none focus:border-[color:var(--color-gold)]"
            >
              {networkOptions.map((net) => (
                <option key={net} value={net} className="bg-[color:var(--color-elevated-surface)] text-[color:var(--color-primary-text)]">
                  {net}
                </option>
              ))}
            </select>

            <select
              value={selectedRisk}
              onChange={(e) => setSelectedRisk(e.target.value)}
              className="px-3 py-2 bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl text-xs text-[color:var(--color-primary-text)] focus:outline-none focus:border-[color:var(--color-gold)]"
            >
              <option value="all" className="bg-[color:var(--color-elevated-surface)] text-[color:var(--color-primary-text)]">All Risk Levels</option>
              <option value="low" className="bg-[color:var(--color-elevated-surface)] text-[color:var(--color-primary-text)]">Low Risk Only</option>
              <option value="medium" className="bg-[color:var(--color-elevated-surface)] text-[color:var(--color-primary-text)]">Medium Risk</option>
            </select>
          </div>
        </div>

        {/* Category Buttons with Gold Glassmorphism */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap font-medium transition ${
                  isSelected
                    ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] font-bold shadow-md shadow-[color:var(--color-gold)]/20'
                    : 'bg-[color:var(--color-elevated-surface)] text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] border border-[color:var(--color-border)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Status Sub-tabs */}
        <div className="pt-2 border-t border-[color:var(--color-border)] flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setActiveStatusTab('all')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                activeStatusTab === 'all'
                  ? 'bg-[color:var(--color-elevated-surface)] text-[color:var(--color-gold-text)] border border-[color:var(--color-gold)]/30 font-semibold'
                  : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
              }`}
            >
              All Waves ({airdrops.length})
            </button>
            <button
              onClick={() => setActiveStatusTab('active')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                activeStatusTab === 'active'
                  ? 'bg-[color:var(--color-elevated-surface)] text-[color:var(--color-positive-text)] border border-[color:var(--color-positive)]/30 font-semibold'
                  : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
              }`}
            >
              Active Farming ({portfolio.activeCount})
            </button>
            <button
              onClick={() => setActiveStatusTab('tracked')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                activeStatusTab === 'tracked'
                  ? 'bg-[color:var(--color-elevated-surface)] text-[color:var(--color-gold-text)] border border-[color:var(--color-gold)]/30 font-semibold'
                  : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
              }`}
            >
              My Saved ({portfolio.totalTracked})
            </button>
            <button
              onClick={() => setActiveStatusTab('claimed')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                activeStatusTab === 'claimed'
                  ? 'bg-[color:var(--color-elevated-surface)] text-[color:var(--color-info-text)] border border-[color:var(--color-info)]/30 font-semibold'
                  : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
              }`}
            >
              Claimed ({portfolio.claimedCount})
            </button>
          </div>

          <span className="text-[11px] text-[color:var(--color-disabled-text)] hidden sm:inline">
            Showing {filteredAirdrops.length} opportunities
          </span>
        </div>
      </div>

      {/* Airdrops List */}
      {loading ? (
        <div className="p-12 text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-[color:var(--color-gold-text)] animate-spin mx-auto" />
          <p className="text-xs text-[color:var(--color-secondary-text)]">Verifying live airdrop sources & testnet waves...</p>
        </div>
      ) : filteredAirdrops.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] text-center space-y-3 shadow-md">
          <AlertTriangle className="w-8 h-8 text-[color:var(--color-warning-text)] mx-auto" />
          <h3 className="font-bold text-[color:var(--color-primary-text)] text-sm">No Matching Airdrop Opportunities</h3>
          <p className="text-xs text-[color:var(--color-secondary-text)] max-w-sm mx-auto">
            We adhere to strict verification standards and do not display simulated or fake airdrops. Try adjusting your category or network filters.
          </p>
          <button
            onClick={() => {
              setSelectedCategory('all');
              setSelectedNetwork('All Networks');
              setSelectedRisk('all');
              setActiveStatusTab('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-xl bg-[color:var(--color-elevated-surface)] text-[color:var(--color-primary-text)] border border-[color:var(--color-border)] text-xs font-semibold hover:border-[color:var(--color-gold)]/40 transition"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredAirdrops.map((airdrop) => {
            const userTracking = airdrop.userTracking;
            const completedCount = airdrop.tasks.filter((t) =>
              userTracking?.completedTaskIds?.includes(t.id)
            ).length;
            const totalTasks = airdrop.tasks.length;
            const progress = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;
            const isFarming = userTracking?.status === 'active';
            const isBookmarked = userTracking?.status === 'bookmarked';
            const isClaimed = userTracking?.status === 'claimed';

            return (
              <div
                key={airdrop.id}
                className="p-4 rounded-2xl bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] hover:border-[color:var(--color-gold)]/40 transition-all flex flex-col justify-between space-y-3 group shadow-md"
              >
                {/* Card Top: Network, Badge, Score */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[color:var(--color-elevated-surface)] text-[color:var(--color-primary-text)] border border-[color:var(--color-border)]">
                        {airdrop.network}
                      </span>

                      {airdrop.rewardStatus === 'confirmed' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[color:var(--color-positive)]/15 text-[color:var(--color-positive-text)] border border-[color:var(--color-positive)]/30 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-[color:var(--color-positive-text)]" />
                          CONFIRMED
                        </span>
                      ) : airdrop.rewardStatus === 'speculative' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[color:var(--color-warning)]/15 text-[color:var(--color-warning-text)] border border-[color:var(--color-warning)]/30 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 text-[color:var(--color-warning-text)]" />
                          SPECULATIVE
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[color:var(--color-info)]/15 text-[color:var(--color-info-text)] border border-[color:var(--color-info)]/30 flex items-center gap-1">
                          <Award className="w-3 h-3 text-[color:var(--color-info-text)]" />
                          POINTS WAVE
                        </span>
                      )}

                      {airdrop.isNew && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)]">NEW</span>
                      )}
                      {airdrop.isLive && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[color:var(--color-info)]/15 text-[color:var(--color-info-text)] border border-[color:var(--color-info)]/30">LIVE DATA</span>
                      )}

                      {airdrop.isExpiringSoon && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[color:var(--color-negative)]/20 text-[color:var(--color-negative-text)] border border-[color:var(--color-negative)]/30">
                          Expiring Soon
                        </span>
                      )}
                    </div>

                    {/* Opp Score Pill */}
                    <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)]">
                      <span className="text-[10px] text-[color:var(--color-secondary-text)]">Score</span>
                      <span className="text-xs font-bold text-[color:var(--color-gold-text)] font-mono tabular-nums">{airdrop.score}</span>
                    </div>
                  </div>

                  {/* Title & Symbol */}
                  <div className="flex items-start gap-3">
                    <AirdropLogo name={airdrop.name} url={airdrop.logoUrl} site={airdrop.websiteUrl} />
                    <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-[color:var(--color-primary-text)] group-hover:text-[color:var(--color-gold-text)] transition">
                        {airdrop.name}
                      </h3>
                      {airdrop.symbol && (
                        <span className="text-xs font-mono px-1.5 py-0.2 rounded bg-[color:var(--color-gold)]/10 text-[color:var(--color-gold-text)] border border-[color:var(--color-gold)]/20 font-bold">
                          ${airdrop.symbol}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[color:var(--color-secondary-text)] mt-1 line-clamp-2 leading-relaxed">
                      {airdrop.summary}
                    </p>
                    </div>
                  </div>
                </div>

                {/* Key Metrics Grid */}
                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-[color:var(--color-secondary-bg)]/80 border border-[color:var(--color-border)] text-[11px]">
                  <div>
                    <div className="text-[color:var(--color-disabled-text)]">Capital</div>
                    <div className="font-semibold text-[color:var(--color-primary-text)] truncate">{airdrop.costEstimateLabel}</div>
                  </div>
                  <div>
                    <div className="text-[color:var(--color-disabled-text)]">Risk</div>
                    <div className={`font-semibold capitalize ${
                      airdrop.riskLevel === 'low' ? 'text-[color:var(--color-positive-text)]' : 'text-[color:var(--color-warning-text)]'
                    }`}>
                      {airdrop.riskLevel}
                    </div>
                  </div>
                  <div>
                    <div className="text-[color:var(--color-disabled-text)]">Deadline</div>
                    <div className="font-semibold text-[color:var(--color-primary-text)] truncate">{airdrop.deadline}</div>
                  </div>
                </div>

                {/* Task Progress & Participation Status */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[color:var(--color-secondary-text)]">
                      {completedCount > 0 ? (
                        <span className="text-[color:var(--color-positive-text)] font-medium tabular-nums">
                          {completedCount}/{totalTasks} Tasks Done ({progress}%)
                        </span>
                      ) : (
                        <span>{totalTasks} actionable tasks</span>
                      )}
                    </span>

                    {isClaimed ? (
                      <span className="text-[10px] font-bold text-[color:var(--color-gold-text)] uppercase tracking-wider tabular-nums">
                        Claimed (${userTracking?.claimedReward?.estimatedValueUsd || 0})
                      </span>
                    ) : isFarming ? (
                      <span className="text-[10px] font-bold text-[color:var(--color-positive-text)] uppercase tracking-wider flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--color-positive)] animate-pulse" />
                        Active Farming
                      </span>
                    ) : isBookmarked ? (
                      <span className="text-[10px] font-medium text-[color:var(--color-gold-text)]">Bookmarked</span>
                    ) : null}
                  </div>

                  <div className="w-full bg-[color:var(--color-secondary-bg)] h-1.5 rounded-full overflow-hidden border border-[color:var(--color-border)]">
                    <div
                      className="bg-[color:var(--color-positive)] h-full transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-2 border-t border-[color:var(--color-border)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        handleUpdateStatus(
                          airdrop.id,
                          isFarming ? 'bookmarked' : 'active'
                        )
                      }
                      className={`p-2 rounded-xl text-xs font-semibold transition ${
                        isFarming
                          ? 'bg-[color:var(--color-positive)]/15 text-[color:var(--color-positive-text)] border border-[color:var(--color-positive)]/40'
                          : isBookmarked
                          ? 'bg-[color:var(--color-gold)]/15 text-[color:var(--color-gold-text)] border border-[color:var(--color-gold)]/40'
                          : 'bg-[color:var(--color-elevated-surface)] text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] border border-[color:var(--color-border)]'
                      }`}
                      title={isFarming ? 'Active farming' : 'Bookmark opportunity'}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>

                    {airdrop.campaignUrl && (
                      <a
                        href={airdrop.campaignUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-xl bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] text-xs font-medium border border-[color:var(--color-border)] flex items-center gap-1 transition"
                      >
                        Official Portal
                        <ExternalLink className="w-3 h-3 text-[color:var(--color-disabled-text)]" />
                      </a>
                    )}
                  </div>

                  <button
                    onClick={() => setSelectedAirdrop(airdrop)}
                    className="px-3.5 py-1.5 rounded-xl bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] active:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold text-xs flex items-center gap-1 transition shadow-md shadow-[color:var(--color-gold)]/20"
                  >
                    Details & Checklist
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <AirdropDetailModal
        isOpen={!!selectedAirdrop}
        onClose={() => setSelectedAirdrop(null)}
        airdrop={selectedAirdrop}
        onToggleTask={handleToggleTask}
        onUpdateStatus={handleUpdateStatus}
        onOpenRecordReward={(a) => setRewardModalAirdrop(a)}
        onOpenSecurityGuide={() => setIsSecurityModalOpen(true)}
      />

      <AirdropRewardModal
        isOpen={!!rewardModalAirdrop}
        onClose={() => setRewardModalAirdrop(null)}
        airdrop={rewardModalAirdrop}
        onSaveReward={handleSaveReward}
      />

      <SecurityGuideModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
      />
    </div>
  );
};
