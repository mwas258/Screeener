import test from 'node:test';
import assert from 'node:assert/strict';
import { matchAlerts, ruleMatches } from '../apps/api/src/services/screener/alerts.js';
import type { Opportunity } from '../apps/api/src/services/screener/types.js';

const opp = (o: Partial<Opportunity> = {}): Opportunity => ({
  id: 'a>b:BTC/USDT:cross', asset: 'BTC', pair: 'BTC/USDT', buyExchange: 'binance', sellExchange: 'kraken', strategy: 'cross' as any,
  state: 'QUALIFIED' as any, detectedAt: 1000, updatedAt: 1000, lastSeenAt: 1000, expirationReason: null, verdict: 'FAVOURABLE' as any,
  netProfitUsd: 12, netRoiPct: 0.8, grossSpreadPct: 1, executableSpreadPct: 0.9, breakEvenSpreadPct: 0.3, buyPrice: 1, sellPrice: 1.01,
  maxProfitableUsd: 5000, optimalUsd: 2000, recommendedUsd: 1500, availableUsd: 5000, fillPct: 100, slippagePct: 0.05, impactPct: 0.05,
  volumeUsd: 1e6, depthUsd: 1e5, quoteAgeSec: 1, quality: null, passed: [], failed: [], warnings: [], reasons: [], suggestions: [], history: [], ...o,
} as Opportunity);
const rule = (r: any = {}) => ({ id: 'r1', name: 'BTC', pair: 'all', minSpreadPercent: 0.5, isActive: true, ...r });

test('qualified opportunity above the net ROI threshold notifies', () => {
  assert.equal(matchAlerts([rule()], [opp()], new Set()).length, 1);
});
test('conditional, rejected, monitoring or unfavourable never notify', () => {
  for (const state of ['CONDITIONAL', 'REJECTED', 'MONITORING', 'EXPIRED']) assert.equal(ruleMatches(rule(), opp({ state: state as any })), false);
  assert.equal(ruleMatches(rule(), opp({ verdict: 'CONDITIONAL' as any })), false);
});
test('net ROI below threshold or non-positive profit does not notify', () => {
  assert.equal(ruleMatches(rule({ minSpreadPercent: 2 }), opp()), false);
  assert.equal(ruleMatches(rule(), opp({ netProfitUsd: 0 })), false);
  assert.equal(ruleMatches(rule(), opp({ netRoiPct: null })), false);
});
test('unchanged opportunity is not repeated; a new lifecycle notifies again', () => {
  const first = matchAlerts([rule()], [opp()], new Set());
  const seen = new Set(first.map(h => h.notificationId));
  assert.equal(matchAlerts([rule()], [opp({ netProfitUsd: 13 })], seen).length, 0);
  assert.equal(matchAlerts([rule()], [opp({ detectedAt: 9999 })], seen).length, 1);
});
test('pair, asset and exchange filters, and inactive rules', () => {
  assert.equal(ruleMatches(rule({ pair: 'BTC' }), opp()), true);
  assert.equal(ruleMatches(rule({ pair: 'ETH/USDT' }), opp()), false);
  assert.equal(ruleMatches(rule({ exchangeId: 'kraken' }), opp()), true);
  assert.equal(ruleMatches(rule({ exchangeId: 'okx' }), opp()), false);
  assert.equal(ruleMatches(rule({ isActive: false }), opp()), false);
});
