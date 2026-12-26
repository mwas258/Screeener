/**
 * Engine-based alerts. A rule fires only for an opportunity the evaluation engine has
 * QUALIFIED (all mandatory checks passed on executable depth, after fees and slippage).
 * Raw top-of-book spreads never notify. Pure: no I/O, so it is unit-tested.
 *
 * Rule meaning: minSpreadPercent = minimum NET ROI % (after fees, slippage, transfer).
 * pair 'all' or a pair/asset ("BTC/USDT" or "BTC"); exchangeId matches the buy or sell side.
 */
import type { Opportunity } from './types.js';

export interface AlertRuleLike { id: string; name: string; pair?: string; minSpreadPercent: number; exchangeId?: string; isActive: boolean }
export interface AlertHit { notificationId: string; title: string; message: string; opportunityId: string; ruleId: string }

const norm = (s: string) => s.trim().toUpperCase();

export function ruleMatches(rule: AlertRuleLike, o: Opportunity): boolean {
  if (!rule.isActive) return false;
  if (o.state !== 'QUALIFIED' || o.verdict !== 'FAVOURABLE') return false;
  if (o.netProfitUsd === null || o.netProfitUsd <= 0) return false;
  if (o.netRoiPct === null || o.netRoiPct < rule.minSpreadPercent) return false;
  const p = rule.pair && rule.pair !== 'all' ? norm(rule.pair) : null;
  if (p && p !== norm(o.pair) && p !== norm(o.asset)) return false;
  const x = rule.exchangeId ? rule.exchangeId.toLowerCase() : null;
  if (x && x !== o.buyExchange.toLowerCase() && x !== o.sellExchange.toLowerCase()) return false;
  return true;
}

/**
 * One notification per rule per opportunity lifecycle: the id embeds detectedAt, so an unchanged
 * opportunity never repeats, while a new appearance (after it expired) notifies again.
 */
export function matchAlerts(rules: AlertRuleLike[], opps: Opportunity[], seen: ReadonlySet<string>): AlertHit[] {
  const out: AlertHit[] = [];
  const used = new Set(seen);
  for (const o of opps) {
    for (const r of rules) {
      if (!ruleMatches(r, o)) continue;
      const id = `opp-${r.id}-${o.id}-${o.detectedAt}`;
      if (used.has(id)) continue;
      used.add(id);
      out.push({
        notificationId: id, ruleId: r.id, opportunityId: o.id,
        title: `${o.pair}: verified opportunity`,
        message: `Buy ${o.buyExchange}, sell ${o.sellExchange}. Net ${o.netProfitUsd!.toFixed(2)} USD (${o.netRoiPct!.toFixed(2)}% after fees and slippage) at a recommended size of ${o.recommendedUsd != null ? Math.round(o.recommendedUsd) + ' USD' : 'n/a'}. Rule: ${r.name}. Re-check before trading; prices move.`,
      });
    }
  }
  return out;
}
