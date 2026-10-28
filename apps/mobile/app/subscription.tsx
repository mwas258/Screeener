import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Alert, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, Smartphone, Globe, Shield, Sparkles } from 'lucide-react-native';
import { api } from '../src/services/api';

export default function SubscriptionScreen() {
  const router = useRouter();
  const [selectedTier, setSelectedTier] = useState<'normal' | 'pro'>('pro');
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'yearly'>('yearly');
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'wise'>('mpesa');
  const [phoneNumber, setPhoneNumber] = useState('0712345678');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stkMessage, setStkMessage] = useState<string | null>(null);

  // Exact Canonical Prices
  const pricing = {
    normal: {
      monthly: { usd: 15, kes: 1950 },
      yearly: { usd: 162, originalUsd: 180, discountUsd: 18, kes: 21060 },
    },
    pro: {
      monthly: { usd: 35, kes: 4550 },
      yearly: { usd: 378, originalUsd: 420, discountUsd: 42, kes: 49140 },
    },
  };

  const currentPlan = pricing[selectedTier][billingPeriod];

  const handleInitiatePayment = async () => {
    setIsSubmitting(true);
    setStkMessage(null);

    try {
      if (paymentMethod === 'mpesa') {
        const res = await api.initiateMpesa(selectedTier, billingPeriod, phoneNumber);
        setStkMessage(res.stkResponse.CustomerMessage);
        Alert.alert('M-Pesa STK Push Sent', res.stkResponse.CustomerMessage);
      } else {
        const res = await api.initiateWise(selectedTier, billingPeriod, 'USD');
        Alert.alert(
          'Wise Transfer Details',
          `Pay ${res.instructions.currency} ${res.instructions.amount} to IBAN: ${res.instructions.iban}\nReference: ${res.instructions.reference}`
        );
      }
    } catch (err: any) {
      Alert.alert('Payment Error', err.message || 'Failed to initiate payment');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-slate-950 px-4 pt-4">
      {/* Billing Period Toggle */}
      <View className="flex-row bg-slate-900 p-1 rounded-xl mb-4 border border-slate-800">
        <TouchableOpacity
          onPress={() => setBillingPeriod('monthly')}
          className={`flex-1 py-2.5 items-center rounded-lg ${billingPeriod === 'monthly' ? 'bg-slate-800' : ''}`}
        >
          <Text className={`text-xs font-bold ${billingPeriod === 'monthly' ? 'text-white' : 'text-slate-400'}`}>
            Monthly
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setBillingPeriod('yearly')}
          className={`flex-1 py-2.5 items-center rounded-lg ${billingPeriod === 'yearly' ? 'bg-emerald-500/20 border border-emerald-500/40' : ''}`}
        >
          <View className="flex-row items-center gap-1">
            <Text className={`text-xs font-bold ${billingPeriod === 'yearly' ? 'text-emerald-400' : 'text-slate-400'}`}>
              Yearly
            </Text>
            <View className="bg-emerald-500 px-1.5 py-0.2 rounded-full">
              <Text className="text-[9px] font-bold text-slate-950">SAVE 10%</Text>
            </View>
          </View>
        </TouchableOpacity>
      </View>

      {/* Plan Cards Comparison */}
      <View className="flex-row gap-3 mb-5">
        {/* Normal Plan */}
        <TouchableOpacity
          onPress={() => setSelectedTier('normal')}
          className={`flex-1 rounded-2xl p-4 border ${
            selectedTier === 'normal'
              ? 'bg-slate-900 border-emerald-500/60 shadow-lg'
              : 'bg-slate-900/60 border-slate-800'
          }`}
        >
          <Text className="text-white font-bold text-sm">Normal</Text>
          <Text className="text-emerald-400 font-mono font-bold text-xl mt-2">
            ${billingPeriod === 'yearly' ? '162' : '15'}
            <Text className="text-slate-400 text-xs font-normal">/{billingPeriod === 'yearly' ? 'yr' : 'mo'}</Text>
          </Text>
          {billingPeriod === 'yearly' && (
            <Text className="text-slate-400 text-[10px] line-through mt-0.5">$180/yr (Save $18)</Text>
          )}

          <View className="mt-3 pt-3 border-t border-slate-800 gap-1.5">
            <Text className="text-slate-300 text-[11px]">✓ 2-way & 3-way scanner</Text>
            <Text className="text-slate-300 text-[11px]">✓ 15 saved opportunities</Text>
            <Text className="text-slate-300 text-[11px]">✓ 3 custom alert rules</Text>
          </View>
        </TouchableOpacity>

        {/* Pro Plan */}
        <TouchableOpacity
          onPress={() => setSelectedTier('pro')}
          className={`flex-1 rounded-2xl p-4 border ${
            selectedTier === 'pro'
              ? 'bg-slate-900 border-emerald-500/80 shadow-lg'
              : 'bg-slate-900/60 border-slate-800'
          }`}
        >
          <View className="flex-row justify-between items-center">
            <Text className="text-white font-bold text-sm">Pro</Text>
            <View className="bg-emerald-500/20 px-1.5 py-0.5 rounded">
              <Text className="text-emerald-400 font-bold text-[9px]">RECOMMENDED</Text>
            </View>
          </View>
          <Text className="text-emerald-400 font-mono font-bold text-xl mt-2">
            ${billingPeriod === 'yearly' ? '378' : '35'}
            <Text className="text-slate-400 text-xs font-normal">/{billingPeriod === 'yearly' ? 'yr' : 'mo'}</Text>
          </Text>
          {billingPeriod === 'yearly' && (
            <Text className="text-slate-400 text-[10px] line-through mt-0.5">$420/yr (Save $42)</Text>
          )}

          <View className="mt-3 pt-3 border-t border-slate-800 gap-1.5">
            <Text className="text-slate-300 text-[11px]">✓ 5s real-time feeds</Text>
            <Text className="text-slate-300 text-[11px]">✓ 100 saved opportunities</Text>
            <Text className="text-slate-300 text-[11px]">✓ Unlimited alert rules</Text>
            <Text className="text-slate-300 text-[11px]">✓ CSV/JSON exports</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Payment Method Selector */}
      <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-5">
        <Text className="text-white font-bold text-xs uppercase tracking-wider mb-3">
          Select Payment Method
        </Text>

        <View className="flex-row gap-2 mb-3">
          <TouchableOpacity
            onPress={() => setPaymentMethod('mpesa')}
            className={`flex-1 flex-row items-center gap-2 p-3 rounded-xl border ${
              paymentMethod === 'mpesa' ? 'bg-emerald-500/10 border-emerald-500/50' : 'bg-slate-950 border-slate-800'
            }`}
          >
            <Smartphone color="#10b981" size={18} />
            <View>
              <Text className="text-white font-bold text-xs">M-Pesa Kenya</Text>
              <Text className="text-slate-400 text-[10px]">Buy Goods Till (STK)</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setPaymentMethod('wise')}
            className={`flex-1 flex-row items-center gap-2 p-3 rounded-xl border ${
              paymentMethod === 'wise' ? 'bg-emerald-500/10 border-emerald-500/50' : 'bg-slate-950 border-slate-800'
            }`}
          >
            <Globe color="#38bdf8" size={18} />
            <View>
              <Text className="text-white font-bold text-xs">Wise Transfer</Text>
              <Text className="text-slate-400 text-[10px]">Direct Bank / Card</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* M-Pesa Phone Input */}
        {paymentMethod === 'mpesa' && (
          <View className="bg-slate-950 p-3 rounded-xl border border-slate-800">
            <Text className="text-slate-400 text-xs mb-1.5">Safaricom Mobile Number</Text>
            <TextInput
              keyboardType="phone-pad"
              value={phoneNumber}
              onChangeText={setPhoneNumber}
              placeholder="e.g. 0712345678 or 254712345678"
              placeholderTextColor="#64748b"
              className="bg-slate-900 text-white font-mono text-sm px-3 py-2 rounded-lg border border-slate-800"
            />
            <Text className="text-slate-400 text-[11px] mt-2">
              Charged amount: <Text className="text-emerald-400 font-bold">KSh {(currentPlan as any).kes.toLocaleString()}</Text> (@ 1 USD = 130 KES).
            </Text>
          </View>
        )}

        {/* Wise Info */}
        {paymentMethod === 'wise' && (
          <View className="bg-slate-950 p-3 rounded-xl border border-slate-800">
            <Text className="text-slate-300 text-xs font-semibold">Wise Business Payment</Text>
            <Text className="text-slate-400 text-xs mt-1">
              You will receive payment coordinates with a dedicated transaction reference for instant automated verification.
            </Text>
          </View>
        )}

        {stkMessage && (
          <View className="bg-emerald-950/40 border border-emerald-500/40 p-3 rounded-xl mt-3">
            <Text className="text-emerald-300 text-xs">{stkMessage}</Text>
          </View>
        )}

        <TouchableOpacity
          onPress={handleInitiatePayment}
          disabled={isSubmitting}
          className="bg-emerald-500 rounded-xl py-3.5 mt-4 items-center justify-center flex-row gap-2 shadow-lg shadow-emerald-500/20"
        >
          {isSubmitting ? (
            <ActivityIndicator color="#080d1a" />
          ) : (
            <Text className="text-slate-950 font-bold text-sm">
              Confirm & Pay {paymentMethod === 'mpesa' ? `KSh ${(currentPlan as any).kes.toLocaleString()}` : `$${currentPlan.usd}`}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
