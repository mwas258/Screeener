import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowDown,
  Bookmark,
  Calculator,
  Clock,
  ExternalLink,
  LineChart,
  Lock,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import type { CryptoArbitrageOpportunity } from '../../packages/shared/src/types';

interface Props {
  opp: CryptoArbitrageOpportunity;
  /** Every current opportunity (used to compare this pair across all exchanges). */
  allOpps: CryptoArbitrageOpportunity[];
  exchanges: { id: string; name: string; websiteUrl?: string }[];
  isPro: boolean;
  firstSeenAt: number;
  saved: boolean;
  onBack: () => void;
  onToggleSave: () => void;
  onCalculate: () => void;
  onUpgrade: () => void;
}

const usd = (n: number, max = 2) =>
  '$' + n.toLocaleString(undefined, { maximumFractionDigits: max, minimumFractionDigits: n < 1 ? Math.min(max, 4) : 0 });

function price(n: number) {
  if (n >= 1000) return '$' + n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (n >= 1) return '$' + n.toFixed(4);
  return '$' + n.toFixed(6);
}

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function safeUrl(u?: string) {
  return u && /^https:\/\//i.test(u) ? u : undefined;
}

export default function OpportunityDetail({
  opp,
  allOpps,
  exchanges,
  isPro,
  firstSeenAt,
  saved,
  onBack,
  onToggleSave,
  onCalculate,
  onUpgrade,
}: Props) {
  // Re-render every second so "Verified Ns ago" and "Live for" tick.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const base = opp.baseAsset;
  // The scanner prices a standard $1,000 position; you can only trade what the thinner side's book supports.
  const capital = Math.max(1, Math.min(1000, opp.liquidityAvailableUsd));
  const profit = (opp.estimatedNetProfitUsd * capital) / 1000;

  const buyUrl = safeUrl(exchanges.find(e => e.id === opp.buyExchange.id)?.websiteUrl);
  const sellUrl = safeUrl(exchanges.find(e => e.id === opp.sellExchange.id)?.websiteUrl);

  // "Where the gap comes from": compare each exchange's price for this pair with the median of all exchanges.
  const gap = useMemo(() => {
    const prices = new Map<string, { name: string; values: number[] }>();
    const add = (id: string, name: string, v: number) => {
      const e = prices.get(id) ?? { name, values: [] };
      e.values.push(v);
      prices.set(id, e);
    };
    for (const o of allOpps) {
      if (o.pair !== opp.pair) continue;
      add(o.buyExchange.id, o.buyExchange.name, o.buyExchange.askPrice);
      add(o.sellExchange.id, o.sellExchange.name, o.sellExchange.bidPrice);
    }
    const rows = Array.from(prices.entries()).map(([id, e]) => ({
      id,
      name: e.name,
      price: e.values.reduce((a, b) => a + b, 0) / e.values.length,
    }));
    if (rows.length < 3) return { rows, median: undefined as number | undefined };
    const sorted = rows.map(r => r.price).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    return { rows, median };
  }, [allOpps, opp.pair]);

  const dev = (p: number) => (gap.median ? ((p - gap.median) / gap.median) * 100 : 0);
  const buyDev = gap.median ? dev(opp.buyExchange.askPrice) : 0;
  const sellDev = gap.median ? dev(opp.sellExchange.bidPrice) : 0;

  const sinceLabel = new Date(firstSeenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

  const card = 'bg-[#171E2B] border border-[#2A3445] rounded-3xl';

  const ExchangeButton = ({ url, name }: { url?: string; name: string }) =>
    url ? (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full h-11 flex items-center justify-center gap-2 rounded-2xl bg-[#F5C542]/15 hover:bg-[#F5C542]/25 border border-[#F5C542]/40 text-[#F5C542] text-sm font-bold transition-colors"
      >
        <ExternalLink className="w-4 h-4" /> Open {name}
      </a>
    ) : null;

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0E14] overflow-y-auto" role="dialog" aria-label={`${opp.pair} opportunity details`}>
      <div className="mx-auto max-w-md pb-10">
        <header className="sticky top-0 z-10 flex items-center justify-between bg-[#111722]/90 backdrop-blur-xl border-b border-[#2A3445] px-4 py-3">
          <button onClick={onBack} aria-label="Back" className="p-1.5 -ml-1.5 text-[#F5F7FA] hover:text-[#F5C542]">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-sm font-bold text-[#F5F7FA]">Opportunity details</span>
          <button
            onClick={onToggleSave}
            aria-label={saved ? 'Remove bookmark' : 'Bookmark'}
            className="p-1.5 -mr-1.5 text-[#A4ADBC] hover:text-[#63A7F5]"
          >
            <Bookmark className={`w-5 h-5 ${saved ? 'fill-[#63A7F5] text-[#63A7F5]' : ''}`} />
          </button>
        </header>

        <div className="px-4 pt-6 space-y-4">
          {/* Headline */}
          <div className="text-center space-y-1">
            <div className="text-4xl font-extrabold tracking-tight text-[#F5C542] font-mono tabular-nums">
              {opp.grossSpreadPercent >= 0 ? '+' : ''}
              {opp.grossSpreadPercent}% <span className="text-2xl">SPREAD</span>
            </div>
            <div className="text-xl font-bold text-[#F5F7FA]">
              {opp.baseAsset}-{opp.quoteAsset}
            </div>
            <div className="text-xs text-[#F5C542] font-medium">
              Verified {ago(now - new Date(opp.lastVerifiedAt).getTime())} ago
              {opp.isStale && <span className="ml-2 text-[#F0A83E]">· data may be stale</span>}
            </div>
            <div className="text-xs text-[#A4ADBC] flex items-center justify-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Live for {ago(now - firstSeenAt)} · since {sinceLabel}
            </div>
          </div>

          {/* Key numbers */}
          <div className={`${card} grid grid-cols-3 divide-x divide-[#2A3445] py-3 text-center`}>
            <div>
              <div className="text-[11px] text-[#A4ADBC]">Liquidity</div>
              <div className="text-base font-bold text-[#F5F7FA] font-mono tabular-nums">{usd(Math.round(opp.liquidityAvailableUsd), 0)}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#A4ADBC]">Profit</div>
              <div className={`text-base font-bold font-mono tabular-nums ${profit >= 0 ? 'text-[#31C48D]' : 'text-[#F87171]'}`}>
                {profit >= 0 ? '' : '-'}${Math.abs(profit).toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#A4ADBC]">Capital</div>
              <div className="text-base font-bold text-[#F5F7FA] font-mono tabular-nums">{usd(Math.round(capital), 0)}</div>
            </div>
          </div>

          {/* Step 1: buy */}
          <section className={`${card} p-4 space-y-3`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#A4ADBC]">
                  <span className="text-[#F5C542] font-bold">1.</span> Buy {base} at
                </div>
                <div className="text-xl font-bold text-[#F5F7FA]">{opp.buyExchange.name}</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-[#F5F7FA]">
                  Ask price: <span className="font-mono tabular-nums">{price(opp.buyExchange.askPrice)}</span>
                </div>
                <div className="text-[11px] text-[#A4ADBC] mt-0.5">
                  Liquidity: {usd(Math.round(opp.buyExchange.liquidityUsd), 0)} · Fee {opp.buyExchange.takerFeePercent}%
                </div>
              </div>
            </div>
            <ExchangeButton url={buyUrl} name={opp.buyExchange.name} />
          </section>

          <div className="flex items-center gap-3 text-[10px] font-bold tracking-widest text-[#707B8D] uppercase">
            <span className="flex-1 h-px bg-[#2A3445]" />
            <ArrowDown className="w-3.5 h-3.5" />
            <span className="text-center">Withdraw {base} to your {opp.sellExchange.name} deposit address</span>
            <span className="flex-1 h-px bg-[#2A3445]" />
          </div>

          {/* Step 2: sell */}
          <section className={`${card} p-4 space-y-3`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#A4ADBC]">
                  <span className="text-[#F5C542] font-bold">2.</span> Sell {base} on
                </div>
                <div className="text-xl font-bold text-[#F5F7FA]">{opp.sellExchange.name}</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-[#F5F7FA]">
                  Bid price: <span className="font-mono tabular-nums">{price(opp.sellExchange.bidPrice)}</span>
                </div>
                <div className="text-[11px] text-[#A4ADBC] mt-0.5">
                  Liquidity: {usd(Math.round(opp.sellExchange.liquidityUsd), 0)} · Fee {opp.sellExchange.takerFeePercent}%
                </div>
              </div>
            </div>
            <ExchangeButton url={sellUrl} name={opp.sellExchange.name} />
          </section>

          {/* Cost breakdown */}
          <section className={`${card} p-4 text-xs space-y-2`}>
            <div className="text-sm font-bold text-[#F5F7FA] mb-1">Cost breakdown</div>
            {[
              ['Gross spread', `${opp.grossSpreadPercent}%`],
              [`Trading fees (${opp.buyExchange.takerFeePercent}% + ${opp.sellExchange.takerFeePercent}%)`, `${(opp.buyExchange.takerFeePercent + opp.sellExchange.takerFeePercent).toFixed(2)}%`],
              ['Withdrawal / network fee', usd(opp.networkFeeUsd)],
              ['Slippage estimate', `${opp.slippagePercent}%`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between text-[#A4ADBC]">
                <span>{k}</span>
                <span className="font-mono text-[#F5F7FA] tabular-nums">{v}</span>
              </div>
            ))}
            <div className="flex justify-between pt-2 border-t border-[#2A3445] font-bold">
              <span className="text-[#F5F7FA]">Net return</span>
              <span className={`font-mono tabular-nums ${opp.netSpreadPercent >= 0 ? 'text-[#31C48D]' : 'text-[#F87171]'}`}>
                {opp.netSpreadPercent >= 0 ? '+' : ''}
                {opp.netSpreadPercent}%
              </span>
            </div>
          </section>

          {/* Where the gap comes from (PRO) */}
          <section className={`${card} p-4`}>
            <div className="flex items-center gap-2 text-sm font-bold text-[#F5F7FA]">
              <LineChart className="w-4 h-4 text-[#F5C542]" /> Where the gap comes from
            </div>
            {isPro ? (
              gap.median === undefined ? (
                <p className="text-xs text-[#A4ADBC] mt-3">
                  Fewer than three exchanges currently list {opp.pair}, so there is no third price to show which side is off.
                </p>
              ) : (
                <div className="mt-3 space-y-2 text-xs">
                  <p className="text-[#A4ADBC]">
                    {Math.abs(buyDev) >= Math.abs(sellDev)
                      ? `${opp.buyExchange.name} is trading ${Math.abs(buyDev).toFixed(2)}% ${buyDev < 0 ? 'below' : 'above'} the market median, which creates most of this gap.`
                      : `${opp.sellExchange.name} is trading ${Math.abs(sellDev).toFixed(2)}% ${sellDev < 0 ? 'below' : 'above'} the market median, which creates most of this gap.`}
                  </p>
                  {gap.rows
                    .slice()
                    .sort((a, b) => a.price - b.price)
                    .map(r => (
                      <div key={r.id} className="flex justify-between text-[#A4ADBC]">
                        <span className={r.id === opp.buyExchange.id || r.id === opp.sellExchange.id ? 'text-[#F5F7FA] font-semibold' : ''}>{r.name}</span>
                        <span className="font-mono tabular-nums">
                          {price(r.price)} <span className={dev(r.price) >= 0 ? 'text-[#31C48D]' : 'text-[#F87171]'}>({dev(r.price) >= 0 ? '+' : ''}{dev(r.price).toFixed(2)}%)</span>
                        </span>
                      </div>
                    ))}
                </div>
              )
            ) : (
              <button
                onClick={onUpgrade}
                className="mt-3 w-full flex items-center gap-2 text-left text-xs font-semibold text-[#F5C542] hover:bg-[#F5C542]/10 rounded-xl px-2 py-2 transition-colors"
              >
                <Lock className="w-4 h-4 shrink-0" />
                <span className="flex-1">Upgrade to PRO to see which side this gap comes from</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            )}
          </section>

          <div className="flex items-start gap-2 text-[11px] text-[#A4ADBC] bg-[#F0A83E]/5 border border-[#F0A83E]/25 rounded-2xl p-3">
            <AlertCircle className="w-4 h-4 text-[#F0A83E] shrink-0 mt-0.5" />
            <span>
              Before you trade, confirm both exchanges have {base} deposits and withdrawals open on the same network. Prices move in seconds and
              the profit shown is an estimate.
            </span>
          </div>

          <button
            onClick={onCalculate}
            className="w-full h-12 flex items-center justify-center gap-2 rounded-2xl bg-[#F5C542] hover:bg-[#DDAE2E] text-[#0B0E14] font-bold text-sm shadow-md shadow-[#F5C542]/20 transition-colors"
          >
            <Calculator className="w-4 h-4" /> Calculate this trade
          </button>
        </div>
      </div>
    </div>
  );
}
