// Tapping a spread opens the Calculator pre-filled, with the liquidity / volume / good-to-trade ticks.
export function openInCalculator(router: any, opp: any) {
  router.push({
    pathname: '/(tabs)/calculator',
    params: {
      pair: opp.pair,
      buyId: opp.buyExchange?.id, buyName: opp.buyExchange?.name, buyAsk: String(opp.buyExchange?.askPrice ?? ''), buyFee: String(opp.buyExchange?.takerFeePercent ?? '0.1'),
      sellId: opp.sellExchange?.id, sellName: opp.sellExchange?.name, sellBid: String(opp.sellExchange?.bidPrice ?? ''), sellFee: String(opp.sellExchange?.takerFeePercent ?? '0.1'),
    },
  });
}
