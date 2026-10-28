import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity } from 'react-native';
import { calculateCryptoArbitrage } from '../../../../packages/shared/src/arbitrage';

export default function CalculatorScreen() {
  const [pair, setPair] = useState('BTC/USDT');
  const [capital, setCapital] = useState('1000');
  const [buyExchange, setBuyExchange] = useState('Binance');
  const [buyAskPrice, setBuyAskPrice] = useState('80650');
  const [buyFee, setBuyFee] = useState('0.10');
  const [sellExchange, setSellExchange] = useState('Bybit');
  const [sellBidPrice, setSellBidPrice] = useState('80820');
  const [sellFee, setSellFee] = useState('0.10');
  const [networkFee, setNetworkFee] = useState('1.0');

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
            onChangeText={setBuyExchange}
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
            onChangeText={setSellExchange}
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
