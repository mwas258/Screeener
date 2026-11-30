import React, { useState, useMemo, useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/services/api';
import { View, Text, ScrollView, TextInput, TouchableOpacity } from 'react-native';
import { calculateCryptoArbitrage } from '../../../../packages/shared/src/arbitrage';

export default function CalculatorScreen() {
  const params = useLocalSearchParams<Record<string, string>>();
  const router = useRouter();
  const { data: meData } = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const isAdmin = (meData?.user as any)?.role === 'admin';
  const [pair, setPair] = useState('BTC/USDT');
  const [capital, setCapital] = useState('1000');
  const [buyExchange, setBuyExchange] = useState('Binance');
  const [buyAskPrice, setBuyAskPrice] = useState('80650');
  const [buyFee, setBuyFee] = useState('0.10');
  const [sellExchange, setSellExchange] = useState('Bybit');
  const [sellBidPrice, setSellBidPrice] = useState('80820');
  const [sellFee, setSellFee] = useState('0.10');
  const [networkFee, setNetworkFee] = useState('1.0');

  // Opened from a spread: prefill everything and remember the exchange ids for the liquidity check.
  const [buyId, setBuyId] = useState('');
  const [sellId, setSellId] = useState('');
  useEffect(() => {
    if (!params.pair) return;
    setPair(params.pair);
    if (params.buyName) setBuyExchange(params.buyName);
    if (params.sellName) setSellExchange(params.sellName);
    if (params.buyAsk) setBuyAskPrice(params.buyAsk);
    if (params.sellBid) setSellBidPrice(params.sellBid);
    if (params.buyFee) setBuyFee(params.buyFee);
    if (params.sellFee) setSellFee(params.sellFee);
    setBuyId(params.buyId || '');
    setSellId(params.sellId || '');
  }, [params.pair, params.buyId, params.sellId]);

  const [fill, setFill] = useState<any>(null);
  const [fillBusy, setFillBusy] = useState(false);
  const [fillErr, setFillErr] = useState<string | null>(null);
  useEffect(() => {
    const cap = parseFloat(capital);
    if (!buyId || !sellId || !(cap >= 10)) { setFill(null); setFillErr(null); return; }
    let cancelled = false;
    setFillBusy(true);
    const t = setTimeout(async () => {
      try {
        const r = await api.fillCheck({ pair, buyExchangeId: buyId, sellExchangeId: sellId, capitalUsd: cap, buyFeePercent: parseFloat(buyFee) || 0, sellFeePercent: parseFloat(sellFee) || 0 });
        if (!cancelled) { setFill(r); setFillErr(null); }
      } catch (e: any) {
        if (!cancelled) { setFill(null); setFillErr(e?.message || 'Could not check liquidity.'); }
      } finally {
        if (!cancelled) setFillBusy(false);
      }
    }, 700);
    return () => { cancelled = true; clearTimeout(t); };
  }, [pair, capital, buyId, sellId, buyFee, sellFee]);

  const calculation = useMemo(() => {
    return calculateCryptoArbitrage({
      pair,
      capitalUsd: parseFloat(capital) || 1000,
      buyExchange,
      buyAskPrice: parseFloat(buyAskPrice) || 80000,
      buyTakerFeePercent: parseFloat(buyFee) || 0.10,
      sellExchange,
      sellBidPrice: parseFloat(sellBidPrice) || 80250,
      sellTakerFeePercent: parseFloat(sellFee) || 0.10,
      networkFeeUsd: parseFloat(networkFee) || 1.0,
      slippagePercent: 0.05,
    });
  }, [pair, capital, buyExchange, buyAskPrice, buyFee, sellExchange, sellBidPrice, sellFee, networkFee]);

  return (
    <ScrollView className="flex-1 bg-slate-950 px-4 pt-4">
      {/* Capital Input Card */}
      <View className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-4">
        <View className="flex-row items-center justify-between mb-3">
          <View>
            <Text className="text-white text-xs font-semibold">Trading Capital ($ USD / USDT)</Text>
            <Text className="text-slate-400 text-[10px]">Position size</Text>
          </View>
          <TextInput
            keyboardType="numeric"
            value={capital}
            onChangeText={setCapital}
            className="bg-slate-950 text-emerald-400 font-mono font-bold text-sm px-3 py-1.5 rounded border border-slate-800 w-28 text-right"
          />
        </View>

        <View className="flex-row gap-2 pt-2 border-t border-slate-800">
          {['500', '1000', '5000', '10000'].map(amt => (
            <TouchableOpacity
              key={amt}
              onPress={() => setCapital(amt)}
              className={`flex-1 py-1 rounded border items-center ${
                capital === amt
                  ? 'bg-emerald-500/15 border-emerald-500/40'
                  : 'bg-slate-950 border-slate-800'
              }`}
            >
              <Text className={`text-[11px] font-mono ${capital === amt ? 'text-emerald-400 font-bold' : 'text-slate-400'}`}>
                ${amt}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Buy & Sell Exchange Parameters */}
      <View className="flex-row gap-2 mb-4">
        {/* Buy Side */}
        <View className="flex-1 bg-slate-900 border border-slate-800 rounded-xl p-3">
          <Text className="text-white text-xs font-bold mb-2">Buy (Ask)</Text>
          <TextInput
            value={buyExchange}
            onChangeText={v => { setBuyExchange(v); setBuyId(''); }}
            className="text-white text-xs bg-slate-950 px-2 py-1 rounded border border-slate-800 mb-2"
          />
          <Text className="text-slate-500 text-[10px] mb-1">Ask Price ($)</Text>
          <TextInput
            keyboardType="numeric"
            value={buyAskPrice}
            onChangeText={setBuyAskPrice}
            className="bg-slate-950 text-emerald-400 font-mono font-bold text-xs px-2 py-1.5 rounded border border-slate-800 mb-2"
          />
          <Text className="text-slate-500 text-[10px] mb-1">Taker Fee %</Text>
          <TextInput
            keyboardType="numeric"
            value={buyFee}
            onChangeText={setBuyFee}
            className="bg-slate-950 text-slate-300 font-mono text-xs px-2 py-1 rounded border border-slate-800"
          />
        </View>

        {/* Sell Side */}
        <View className="flex-1 bg-slate-900 border border-slate-800 rounded-xl p-3">
          <Text className="text-white text-xs font-bold mb-2">Sell (Bid)</Text>
          <TextInput
            value={sellExchange}
            onChangeText={v => { setSellExchange(v); setSellId(''); }}
            className="text-white text-xs bg-slate-950 px-2 py-1 rounded border border-slate-800 mb-2"
          />
          <Text className="text-slate-500 text-[10px] mb-1">Bid Price ($)</Text>
          <TextInput
            keyboardType="numeric"
            value={sellBidPrice}
            onChangeText={setSellBidPrice}
            className="bg-slate-950 text-emerald-400 font-mono font-bold text-xs px-2 py-1.5 rounded border border-slate-800 mb-2"
          />
          <Text className="text-slate-500 text-[10px] mb-1">Taker Fee %</Text>
          <TextInput
            keyboardType="numeric"
            value={sellFee}
            onChangeText={setSellFee}
            className="bg-slate-950 text-slate-300 font-mono text-xs px-2 py-1 rounded border border-slate-800"
          />
        </View>
      </View>

      {/* Liquidity / volume / good-to-trade ticks (real order books) */}
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4">
        <View className="flex-row justify-between items-center mb-2">
          <Text className="text-slate-400 text-xs uppercase font-semibold">Trade checks</Text>
          {fillBusy && <Text className="text-slate-500 text-[10px]">Checking order books…</Text>}
        </View>
        {!buyId || !sellId ? (
          <Text className="text-slate-400 text-xs">Open a spread from Home or Scanner to check whether the order books can fill your size.</Text>
        ) : fillErr ? (
          <Text className="text-rose-400 text-xs">{fillErr}</Text>
        ) : fill ? (
          [['Liquidity', fill.checks.liquidity], ['Volume', fill.checks.volume], ['Good to trade', fill.checks.trade]].map(([label, c]: any) => (
            <View key={label} className="flex-row items-start gap-2 mb-1.5">
              <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c.ok ? '#31C48D' : '#F16C75', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                <Text style={{ color: c.ok ? '#1A1A1A' : '#fff', fontSize: 11, fontWeight: '900' }}>{c.ok ? '✓' : '✕'}</Text>
              </View>
              <View className="flex-1">
                <Text className="text-white text-xs font-bold">{label}</Text>
                <Text className="text-slate-400 text-[11px]">{c.detail}</Text>
              </View>
            </View>
          ))
        ) : null}
      </View>

      {isAdmin && buyId && sellId && (
        <TouchableOpacity onPress={() => router.push({ pathname: '/fast', params: { pair, buy: buyId, sell: sellId, amount: capital } } as any)} className="bg-[#B6F23A] rounded-2xl py-3.5 items-center mb-4" style={{ minHeight: 48 }}>
          <Text className="text-[#0B0D10] font-extrabold text-sm">⚡ Execute with Screener Fast</Text>
        </TouchableOpacity>
      )}
      {/* Calculated Results Summary */}
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-6">
        <View className="flex-row justify-between items-center pb-3 border-b border-slate-800">
          <View>
            <Text className="text-slate-400 text-xs">Trade Viability</Text>
            <Text className={`font-bold text-sm mt-0.5 ${calculation.isArbitrage ? 'text-emerald-400' : 'text-rose-400'}`}>
              {calculation.isArbitrage ? 'Profitable Arbitrage' : 'Unprofitable After Fees'}
            </Text>
          </View>
          <View className="items-end">
            <Text className="text-slate-400 text-xs">Gross Spread</Text>
            <Text className="text-white font-mono font-bold text-base">
              +{calculation.grossSpreadPercent}%
            </Text>
          </View>
        </View>

        <View className="my-3 space-y-1">
          <View className="flex-row justify-between py-1 border-b border-slate-800/60">
            <Text className="text-slate-400 text-xs">Buy Taker Fee:</Text>
            <Text className="text-rose-400 font-mono text-xs">-${calculation.buyFeeUsd.toFixed(2)}</Text>
          </View>
          <View className="flex-row justify-between py-1 border-b border-slate-800/60">
            <Text className="text-slate-400 text-xs">Network Transfer Fee:</Text>
            <Text className="text-rose-400 font-mono text-xs">-${calculation.networkFeeUsd.toFixed(2)}</Text>
          </View>
          <View className="flex-row justify-between py-1 border-b border-slate-800/60">
            <Text className="text-slate-400 text-xs">Sell Taker Fee:</Text>
            <Text className="text-rose-400 font-mono text-xs">-${calculation.sellFeeUsd.toFixed(2)}</Text>
          </View>
          <View className="flex-row justify-between py-1">
            <Text className="text-slate-400 text-xs">Breakeven Spread:</Text>
            <Text className="text-white font-mono text-xs">+{calculation.breakevenSpreadPercent}%</Text>
          </View>
        </View>

        {/* Net Profit Box */}
        <View className="bg-slate-950 rounded-xl p-3 border border-slate-800 flex-row justify-between items-center mt-1">
          <View>
            <Text className="text-slate-400 text-xs">Estimated Net Profit</Text>
            <Text className={`font-mono font-bold text-base ${calculation.netProfitUsd > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {calculation.netProfitUsd > 0 ? `+$${calculation.netProfitUsd.toFixed(2)}` : `-$${Math.abs(calculation.netProfitUsd).toFixed(2)}`} ({calculation.netRoiPercent}%)
            </Text>
          </View>
          <View className="items-end">
            <Text className="text-slate-400 text-xs">Net Return</Text>
            <Text className="text-white font-mono font-semibold text-sm">${calculation.netRevenueUsd.toFixed(2)}</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
