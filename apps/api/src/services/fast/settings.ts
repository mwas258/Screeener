import { DEFAULT_SETTINGS, FastSettings, FAST_EXCHANGES, PAPER_CAP_USD } from './types.js';

export class SettingsError extends Error {}

const num = (v: unknown, name: string, min: number, max: number): number => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) {
    throw new SettingsError(`${name} must be a number between ${min} and ${max}`);
  }
  return n;
};
const list = (v: unknown, name: string, max: number, pattern: RegExp): string[] => {
  if (!Array.isArray(v) || v.length > max) throw new SettingsError(`${name} must be a list of at most ${max} items`);
  const out = v.map((x) => String(x).trim()).filter(Boolean);
  for (const x of out) if (!pattern.test(x)) throw new SettingsError(`${name} contains an invalid value: ${x.slice(0, 20)}`);
  return Array.from(new Set(out));
};

/** Validates a partial settings object and merges it onto the current settings. Throws SettingsError. */
export function validateSettings(input: unknown, current: FastSettings = DEFAULT_SETTINGS): FastSettings {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new SettingsError('Settings must be an object');
  const i = input as Record<string, unknown>;
  const s: FastSettings = { ...current };
  if ('minNetRoiPct' in i) s.minNetRoiPct = num(i.minNetRoiPct, 'minNetRoiPct', 0, 100);
  if ('minNetProfitUsd' in i) s.minNetProfitUsd = num(i.minNetProfitUsd, 'minNetProfitUsd', 0, 1_000_000);
  if ('maxInvestmentPerTradeUsd' in i) s.maxInvestmentPerTradeUsd = num(i.maxInvestmentPerTradeUsd, 'maxInvestmentPerTradeUsd', 1, 1_000_000);
  if ('maxDailyCapitalUsd' in i) s.maxDailyCapitalUsd = num(i.maxDailyCapitalUsd, 'maxDailyCapitalUsd', 1, 10_000_000);
  if ('maxDailyExecutions' in i) s.maxDailyExecutions = Math.floor(num(i.maxDailyExecutions, 'maxDailyExecutions', 1, 1000));
  if ('maxDailyLossUsd' in i) s.maxDailyLossUsd = num(i.maxDailyLossUsd, 'maxDailyLossUsd', 0, 10_000_000);
  if ('maxSlippagePct' in i) s.maxSlippagePct = num(i.maxSlippagePct, 'maxSlippagePct', 0, 10);
  if ('maxDataAgeSec' in i) s.maxDataAgeSec = num(i.maxDataAgeSec, 'maxDataAgeSec', 1, 120);
  if ('allowedExchanges' in i) {
    s.allowedExchanges = list(i.allowedExchanges, 'allowedExchanges', 20, /^[a-z0-9_]{2,30}$/);
    const bad = s.allowedExchanges.find((x) => !FAST_EXCHANGES.includes(x));
    if (bad) throw new SettingsError(`Exchange "${bad}" is not supported`);
    if (s.allowedExchanges.length < 2) throw new SettingsError('Tick at least two exchanges (arbitrage needs a buy and a sell side)');
  }
  if ('allowedPairs' in i) s.allowedPairs = list(i.allowedPairs, 'allowedPairs', 200, /^[A-Z0-9]{2,15}\/[A-Z0-9]{2,15}$/);
  if ('riskPolicy' in i) {
    if (i.riskPolicy !== 'strict' && i.riskPolicy !== 'standard') throw new SettingsError('riskPolicy must be strict or standard');
    s.riskPolicy = i.riskPolicy;
  }
  if ('recoveryPolicy' in i) {
    if (i.recoveryPolicy !== 'hold_and_alert' && i.recoveryPolicy !== 'unwind_at_market') throw new SettingsError('recoveryPolicy must be hold_and_alert or unwind_at_market');
    s.recoveryPolicy = i.recoveryPolicy;
  }
  if ('unwindMaxLossPct' in i) s.unwindMaxLossPct = num(i.unwindMaxLossPct, 'unwindMaxLossPct', 0, 20);
  if ('maxOpenExposureUsd' in i) s.maxOpenExposureUsd = num(i.maxOpenExposureUsd, 'maxOpenExposureUsd', 0, 10_000_000);
  if ('rebalanceCostPct' in i) s.rebalanceCostPct = num(i.rebalanceCostPct, 'rebalanceCostPct', 0, 5);
  if ('unknownFeePct' in i) s.unknownFeePct = num(i.unknownFeePct, 'unknownFeePct', 0.01, 5); // never zero
  if ('paperQuoteBalanceUsd' in i) s.paperQuoteBalanceUsd = num(i.paperQuoteBalanceUsd, 'paperQuoteBalanceUsd', 0, PAPER_CAP_USD);
  if ('liveEnabled' in i) {
    if (typeof i.liveEnabled !== 'boolean') throw new SettingsError('liveEnabled must be true or false');
    s.liveEnabled = i.liveEnabled;
  }
  if (s.maxInvestmentPerTradeUsd > s.maxDailyCapitalUsd) throw new SettingsError('maxInvestmentPerTradeUsd cannot exceed maxDailyCapitalUsd');
  return s;
}
