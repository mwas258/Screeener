import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  Modal,
  ActivityIndicator,
  Linking,
  SafeAreaView,
} from 'react-native';
import { Search, AlertCircle, RefreshCw, ArrowLeft, ExternalLink } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/services/api';

interface Coin {
  symbol: string;
  priceUsd: number;
  volumeUsd: number;
  exchangeCount: number;
  isMeme: boolean;
  name?: string;
  rank?: number;
  marketCapUsd?: number;
  change24hPercent?: number;
}
interface CexRow {
  exchange: string;
  pair: string;
  bid: number;
  ask: number;
  priceUsd: number;
  spreadPercent: number;
  volumeUsd: number;
  bidDepthUsd: number | null;
  askDepthUsd: number | null;
}
interface DexRow {
  dex: string;
  chain: string;
  pair: string;
  priceUsd: number;
  liquidityUsd: number;
  volumeUsd24h: number;
  change24hPercent: number | null;
  fdvUsd: number | null;
  url?: string;
}
interface Detail {
  symbol: string;
  isMeme: boolean;
  stats: {
    name: string;
    rank: number | null;
    marketCapUsd: number | null;
    fdvUsd: number | null;
    change24hPercent: number | null;
    circulatingSupply: number | null;
    totalSupply: number | null;
    maxSupply: number | null;
    athUsd: number | null;
    athChangePercent: number | null;
    volume24hUsd: number | null;
  } | null;
  cex: CexRow[];
  dex: DexRow[];
  lowestPriceUsd: number | null;
  highestPriceUsd: number | null;
  priceGapPercent: number;
}

const ACCENT = '#FFC107';
const PAGE = 60;

function fmtPrice(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '-';
  if (v >= 1) return '$' + v.toLocaleString(undefined, { maximumFractionDigits: 4 });
  const s = String(Number(v.toPrecision(4)));
  return '$' + (s.includes('e') ? v.toFixed(10).replace(/0+$/, '') : s);
}
function fmtBig(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '-';
  if (v >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T';
  if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (v >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  if (v >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
  return '$' + v.toFixed(0);
}
function fmtNum(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '-';
  return Math.round(v).toLocaleString();
}
function Change({ v }: { v: number | null | undefined }) {
  if (v == null || !Number.isFinite(v)) return <Text className="text-slate-500">-</Text>;
  return (
    <Text className={v >= 0 ? 'text-emerald-400' : 'text-red-400'}>
      {v >= 0 ? '+' : ''}
      {v.toFixed(2)}%
    </Text>
  );
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'memes', label: 'Memes' },
  { id: 'top', label: 'Top cap' },
] as const;
type FilterId = (typeof FILTERS)[number]['id'];

function errMsg(e: unknown, fallback: string): string {
  return (e as any)?.message || fallback;
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View className="bg-slate-900 border border-slate-800 rounded-xl p-8 items-center mt-6">
      <AlertCircle color="#f59e0b" size={32} />
      <Text className="text-white font-bold text-sm mt-3">Something went wrong</Text>
      <Text className="text-slate-400 text-xs text-center mt-1">{message}</Text>
      <TouchableOpacity
        onPress={onRetry}
        accessibilityRole="button"
        className="mt-4 min-h-[48px] px-6 rounded-xl items-center justify-center"
        style={{ backgroundColor: ACCENT }}
      >
        <Text className="text-slate-950 font-bold text-sm">Try again</Text>
      </TouchableOpacity>
    </View>
  );
}

function Stat({ label, value, accent }: { label: string; value: React.ReactNode; accent?: boolean }) {
  return (
    <View className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 mb-2" style={{ width: '48.5%' }}>
      <Text className="text-slate-400 text-[10px]">{label}</Text>
      <Text className="font-mono font-bold text-sm" style={{ color: accent ? ACCENT : '#fff' }}>
        {value}
      </Text>
    </View>
  );
}
function Cell({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <View className="flex-1">
      <Text className="text-slate-500 text-[10px]">{k}</Text>
      <Text className="text-white text-[11px] font-mono" numberOfLines={1}>
        {v}
      </Text>
    </View>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mt-3">
      <Text className="text-white text-xs font-bold uppercase tracking-wider px-1 mb-2">{title}</Text>
      {children}
    </View>
  );
}

function DetailView({ symbol, onClose }: { symbol: string; onClose: () => void }) {
  const { data: detail, isLoading, isFetching, isError, error, refetch } = useQuery<Detail>({
    queryKey: ['market_detail', symbol],
    queryFn: () => api.call(`/markets/${encodeURIComponent(symbol)}`),
  });

  const lowest = detail?.lowestPriceUsd;
  const highest = detail?.highestPriceUsd;
  const st = detail?.stats;
  const cex = detail?.cex || [];
  const dex = detail?.dex || [];

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View className="flex-row items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-800">
        <TouchableOpacity
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Back to all coins"
          className="flex-row items-center gap-1.5 min-h-[48px]"
        >
          <ArrowLeft color={ACCENT} size={18} />
          <Text className="font-bold text-sm" style={{ color: ACCENT }}>
            All coins
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => refetch()}
          accessibilityRole="button"
          accessibilityLabel="Refresh"
          className="min-h-[48px] min-w-[48px] items-center justify-center"
        >
          {isFetching ? <ActivityIndicator color={ACCENT} /> : <RefreshCw color={ACCENT} size={18} />}
        </TouchableOpacity>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-3"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={refetch} tintColor={ACCENT} />}
      >
        <View className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <Text className="text-white text-xl font-extrabold">{symbol}</Text>
          <Text className="text-slate-400 text-xs" numberOfLines={1}>
            {st?.name || (detail?.isMeme ? 'Meme coin' : 'Crypto asset')}
          </Text>
          {detail && (
            <View className="mt-3 flex-row flex-wrap justify-between">
              <Stat label="Lowest price" value={fmtPrice(lowest)} />
              <Stat label="Highest price" value={fmtPrice(highest)} />
              <Stat label="Gap across venues" value={`${detail.priceGapPercent}%`} accent />
              <Stat label="Listed on" value={`${cex.length} CEX · ${dex.length} DEX`} />
            </View>
          )}
        </View>

        {st && (
          <View className="bg-slate-900 border border-slate-800 rounded-xl p-4 mt-3 flex-row flex-wrap justify-between">
            <Stat label="Rank" value={st.rank ? `#${st.rank}` : '-'} />
            <Stat label="Market cap" value={fmtBig(st.marketCapUsd)} />
            <Stat label="24h change" value={<Change v={st.change24hPercent} />} />
            <Stat label="24h volume (global)" value={fmtBig(st.volume24hUsd)} />
            <Stat label="Circulating supply" value={fmtNum(st.circulatingSupply)} />
            <Stat label="Max supply" value={st.maxSupply ? fmtNum(st.maxSupply) : '∞ / n.a.'} />
            <Stat label="All-time high" value={fmtPrice(st.athUsd)} />
            <Stat label="From ATH" value={<Change v={st.athChangePercent} />} />
          </View>
        )}

        {isLoading && (
          <View className="py-10 items-center">
            <ActivityIndicator color={ACCENT} />
            <Text className="text-slate-500 text-xs mt-3">Loading every exchange and pool…</Text>
          </View>
        )}
        {isError && <ErrorBox message={errMsg(error, 'Could not load this coin')} onRetry={() => refetch()} />}

        {detail && cex.length > 0 && (
          <Section title={`Centralised exchanges (${cex.length})`}>
            {cex.map(r => (
              <View key={r.exchange + r.pair} className="bg-slate-900 border border-slate-800 rounded-xl p-3 mb-2">
                <View className="flex-row items-center justify-between">
                  <Text className="text-white text-sm font-bold flex-1" numberOfLines={1}>
                    {r.exchange} <Text className="text-[11px] font-normal text-slate-400">{r.pair}</Text>
                  </Text>
                  <Text
                    className="font-mono text-sm font-bold"
                    style={{
                      color: r.priceUsd === lowest ? '#34d399' : r.priceUsd === highest ? ACCENT : '#fff',
                    }}
                  >
                    {fmtPrice(r.priceUsd)}
                  </Text>
                </View>
                <View className="mt-2 flex-row gap-1">
                  <Cell k="Bid" v={fmtPrice(r.bid)} />
                  <Cell k="Ask" v={fmtPrice(r.ask)} />
                  <Cell k="24h vol" v={fmtBig(r.volumeUsd)} />
                  <Cell k="Depth ±1%" v={r.bidDepthUsd == null ? 'n/a' : fmtBig(r.bidDepthUsd + (r.askDepthUsd || 0))} />
                </View>
              </View>
            ))}
            <Text className="text-slate-500 text-[10px] px-1">
              Green = cheapest, yellow = most expensive. Depth is the USD resting in the order book within 1% of the price.
            </Text>
          </Section>
        )}

        {detail && dex.length > 0 && (
          <Section title={`DEX pools (${dex.length})`}>
            {dex.map((r, i) => (
              <View key={r.dex + r.chain + i} className="bg-slate-900 border border-slate-800 rounded-xl p-3 mb-2">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="text-white text-sm font-bold flex-1 capitalize" numberOfLines={1}>
                    {r.dex} <Text className="text-[11px] font-normal text-slate-400">on {r.chain} · {r.pair}</Text>
                  </Text>
                  <Text className="text-white font-mono text-sm font-bold">{fmtPrice(r.priceUsd)}</Text>
                </View>
                <View className="mt-2 flex-row gap-1">
                  <Cell k="Liquidity" v={fmtBig(r.liquidityUsd)} />
                  <Cell k="24h vol" v={fmtBig(r.volumeUsd24h)} />
                  <Cell k="24h" v={<Change v={r.change24hPercent} />} />
                  <Cell k="FDV" v={fmtBig(r.fdvUsd)} />
                </View>
                {r.url ? (
                  <TouchableOpacity
                    onPress={() => Linking.openURL(r.url as string).catch(() => {})}
                    accessibilityRole="link"
                    className="mt-1 min-h-[48px] flex-row items-center gap-1"
                  >
                    <Text className="text-[12px] font-semibold" style={{ color: ACCENT }}>
                      Open pool
                    </Text>
                    <ExternalLink color={ACCENT} size={12} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}
            <Text className="text-slate-500 text-[10px] px-1">
              Small pools can be fake or unsellable (honeypots). Check liquidity and the contract before buying.
            </Text>
          </Section>
        )}

        {detail && cex.length === 0 && dex.length === 0 && (
          <View className="py-8 items-center">
            <Text className="text-slate-500 text-xs text-center">
              No exchange or pool with real liquidity lists {symbol} right now.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function MarketsScreen() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterId>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [visible, setVisible] = useState(PAGE);

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery<{ coins: Coin[] }>({
    queryKey: ['markets'],
    queryFn: () => api.call('/markets'),
  });
  const coins = data?.coins || [];

  const q = query.trim().toUpperCase();
  const shown = useMemo(() => {
    let list = coins;
    if (filter === 'memes') list = list.filter(c => c.isMeme);
    if (filter === 'top') list = list.filter(c => c.rank);
    if (q) list = list.filter(c => c.symbol.includes(q) || (c.name || '').toUpperCase().includes(q));
    return list;
  }, [coins, filter, q]);

  const canLookup = q.length > 0 && /^[A-Z0-9]{1,15}$/.test(q);

  const renderItem = ({ item: c }: { item: Coin }) => (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => setSelected(c.symbol)}
      accessibilityRole="button"
      className="flex-row items-center gap-3 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 mb-2 min-h-[56px]"
    >
      <View className="w-9 h-9 rounded-full bg-slate-950 border border-slate-800 items-center justify-center">
        <Text className="text-[10px] font-bold" style={{ color: ACCENT }}>
          {c.symbol.slice(0, 4)}
        </Text>
      </View>
      <View className="flex-1">
        <Text className="text-white text-sm font-bold" numberOfLines={1}>
          {c.symbol}
          {c.rank ? <Text className="text-[10px] font-normal text-slate-400"> #{c.rank}</Text> : null}
        </Text>
        <Text className="text-slate-400 text-[11px]" numberOfLines={1}>
          {c.name ? c.name + ' · ' : ''}
          {c.exchangeCount} exchanges · vol {fmtBig(c.volumeUsd)}
        </Text>
      </View>
      <View className="items-end">
        <Text className="text-white text-sm font-bold font-mono">{fmtPrice(c.priceUsd)}</Text>
        <Text className="text-[11px] font-mono">
          <Change v={c.change24hPercent} />
        </Text>
      </View>
    </TouchableOpacity>
  );

  const footer = (
    <View>
      {shown.length > visible && (
        <TouchableOpacity
          onPress={() => setVisible(v => v + PAGE)}
          accessibilityRole="button"
          className="min-h-[48px] items-center justify-center rounded-xl bg-slate-900 border border-slate-800 mb-2"
        >
          <Text className="text-xs font-semibold" style={{ color: ACCENT }}>
            Show more
          </Text>
        </TouchableOpacity>
      )}
      {/* Tokens that only exist on DEXes (new memes) are not in any exchange list: look them up directly. */}
      {canLookup && (
        <TouchableOpacity
          onPress={() => setSelected(q)}
          accessibilityRole="button"
          className="min-h-[48px] items-center justify-center rounded-xl mb-2"
          style={{ backgroundColor: ACCENT }}
        >
          <Text className="text-slate-950 text-sm font-bold">Look up “{q}” on exchanges & DEXes</Text>
        </TouchableOpacity>
      )}
      <View className="h-6" />
    </View>
  );

  return (
    <View className="flex-1 bg-slate-950">
      <View className="px-4 py-3 bg-slate-900 border-b border-slate-800">
        <View className="flex-row items-center bg-slate-950 border border-slate-800 rounded-xl px-3 mb-3 min-h-[48px]">
          <Search color="#94a3b8" size={16} />
          <TextInput
            placeholder="Search any coin (BTC, PEPE, BOOP…)"
            placeholderTextColor="#64748b"
            value={query}
            onChangeText={t => {
              setQuery(t);
              setVisible(PAGE);
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel="Search coins"
            className="flex-1 text-white text-sm ml-2 p-0"
          />
        </View>
        <View className="flex-row gap-2">
          {FILTERS.map(f => (
            <TouchableOpacity
              key={f.id}
              onPress={() => {
                setFilter(f.id);
                setVisible(PAGE);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: filter === f.id }}
              className={`flex-1 min-h-[48px] items-center justify-center rounded-lg border ${
                filter === f.id ? 'border-transparent' : 'bg-slate-950 border-slate-800'
              }`}
              style={filter === f.id ? { backgroundColor: ACCENT } : undefined}
            >
              <Text className={`text-xs font-bold ${filter === f.id ? 'text-slate-950' : 'text-slate-400'}`}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={ACCENT} />
          <Text className="text-slate-500 text-xs mt-3">Loading coins from every exchange…</Text>
        </View>
      ) : isError && coins.length === 0 ? (
        <View className="px-4">
          <ErrorBox message={errMsg(error, 'Could not load markets')} onRetry={() => refetch()} />
        </View>
      ) : (
        <FlatList
          className="flex-1 px-4 pt-3"
          data={shown.slice(0, visible)}
          keyExtractor={c => c.symbol}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={ACCENT} />}
          ListHeaderComponent={
            <View>
              {isError && (
                <View className="flex-row items-center justify-between gap-2 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 mb-3">
                  <Text className="text-amber-400 text-xs flex-1 py-2">{errMsg(error, 'Could not refresh markets')}</Text>
                  <TouchableOpacity onPress={() => refetch()} className="min-h-[48px] justify-center" accessibilityRole="button">
                    <Text className="text-xs font-bold underline" style={{ color: ACCENT }}>
                      Try again
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-slate-400 text-xs font-medium">{shown.length} coins</Text>
                <TouchableOpacity
                  onPress={() => refetch()}
                  accessibilityRole="button"
                  className="flex-row items-center gap-1 min-h-[48px] justify-center"
                >
                  <RefreshCw color={ACCENT} size={12} />
                  <Text className="text-xs font-medium" style={{ color: ACCENT }}>
                    Refresh
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View className="bg-slate-900 border border-slate-800 rounded-xl p-8 items-center mt-2 mb-3">
              <AlertCircle color="#64748b" size={32} />
              <Text className="text-white font-bold text-sm mt-3">No coins found</Text>
              <Text className="text-slate-400 text-xs text-center mt-1">
                {q ? `Nothing matches “${q}”. Try another search or filter.` : 'No coins in this filter right now.'}
              </Text>
            </View>
          }
          ListFooterComponent={footer}
        />
      )}

      <Modal visible={selected !== null} animationType="slide" onRequestClose={() => setSelected(null)}>
        {selected !== null && <DetailView symbol={selected} onClose={() => setSelected(null)} />}
      </Modal>
    </View>
  );
}
