import { useCallback, useMemo } from 'react';
import { useSyncExternalStore } from 'react';
import { coinPriceHistory } from '../services/priceHistoryService.ts';
import type { CoinHistorySnapshot } from '../services/priceHistoryService.ts';
import { computePeriodSummary } from '../utils/priceSummary.ts';
import { BOARD_SPARKLINE_RANGE } from '../utils/sparkline.ts';
import type { SparklineRange } from '../utils/sparkline.ts';
import type { PersistentCoinSignal } from '../services/persistentService.ts';

export interface CoinSparklineState extends CoinHistorySnapshot {
  range: SparklineRange;
}

// React binding for the shared price-history store (issue #12). One
// subscription per card to the central dedupe/cache — the card never fetches
// or polls by itself, and any coin/range change resubscribes cleanly (the
// store aborts and drops the old entry).
//
// Issue #34: every board sparkline uses the SAME window
// (BOARD_SPARKLINE_RANGE), so rows are comparable with each other and with
// the board's change column.
export function useCoinSparkline(
  coin: Pick<PersistentCoinSignal, 'coinId'>
): CoinSparklineState {
  const range = BOARD_SPARKLINE_RANGE;
  const subscribe = useCallback(
    (onStoreChange: () => void) => coinPriceHistory.subscribe(coin.coinId, range, onStoreChange),
    [coin.coinId, range]
  );
  const getSnapshot = useCallback(
    () => coinPriceHistory.getSnapshot(coin.coinId, range),
    [coin.coinId, range]
  );
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  return useMemo(() => ({ range, ...snapshot }), [range, snapshot]);
}

// Issue #34: the board's change figure describes the SAME window as the row's
// sparkline — it is computed from the very history the sparkline draws (the
// shared store dedupes the subscription, so this costs no extra request).
// null while that history is still loading or unavailable.
export function useCoinWindowChange(
  coin: Pick<PersistentCoinSignal, 'coinId'>
): { range: SparklineRange; changePct: number | null } {
  const { range, points, latestValue } = useCoinSparkline(coin);
  return useMemo(() => {
    const summary = points.length > 0 && latestValue !== null ? computePeriodSummary(points, latestValue) : null;
    return { range, changePct: summary ? summary.changePct : null };
  }, [range, points, latestValue]);
}
