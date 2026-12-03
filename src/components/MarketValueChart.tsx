import { useState, useEffect } from 'react';
import { API_BASE_URL } from '../services/apiConfig.ts';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  TimeScale,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import 'chartjs-adapter-date-fns';
import { formatCurrency } from '../services/transactionService.ts';
import { readChartTheme, withAlpha } from '../utils/chartTheme.ts';
import { useTextSize } from '../hooks/useTextSize.ts';
import { scaledPx } from '../utils/textSize.ts';
import {
  MARKET_CHART_RANGES,
  DEFAULT_MARKET_CHART_RANGE,
  clampMarketChartRange,
  sanitizeMarketHistoryPoints,
  chartTimeUnitForRange,
  apiRangeForMarketChart,
  type MarketChartRange,
  type SanitizedMarketHistoryPoint,
} from '../utils/marketHistoryChart.ts';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  TimeScale,
  Filler
);

interface MarketValueChartProps {
  className?: string;
  refreshTrigger: number;
}

const RANGE_LABELS: Record<MarketChartRange, string> = {
  '5M': '5m',
  '10M': '10m',
  '30M': '30m',
  '1H': '1h',
  '2H': '2h',
  '12H': '12h',
};

// Quiet refresh cadence for the visible chart: the backend's 30s price tick.
const MARKET_CHART_REFRESH_MS = 30_000;

const TIME_RANGES: { value: MarketChartRange; label: string }[] = MARKET_CHART_RANGES.map(
  (value) => ({ value, label: RANGE_LABELS[value] })
);

function readPersistedMarketRange(): MarketChartRange {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_MARKET_CHART_RANGE;
    return clampMarketChartRange(localStorage.getItem('marketValueChartRange'));
  } catch {
    return DEFAULT_MARKET_CHART_RANGE;
  }
}

export function MarketValueChart({ className = '', refreshTrigger }: MarketValueChartProps) {
  const [timeRange, setTimeRange] = useState<MarketChartRange>(() => readPersistedMarketRange());
  const [priceHistory, setPriceHistory] = useState<SanitizedMarketHistoryPoint[]>([]);
  // Start in the loading state so the first paint shows the loading copy,
  // not a flash of "No market history available".
  const [loading, setLoading] = useState(true);

  const selectRange = (next: MarketChartRange) => {
    const clamped = clampMarketChartRange(next);
    setTimeRange(clamped);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('marketValueChartRange', clamped);
      }
    } catch {
      // ignore quota / private mode
    }
  };

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let controller: AbortController | null = null;

    // initial=true (mount / range switch): clear and show the loading state so
    // a previous (wrong) range never stays visible. initial=false (quiet
    // refresh, issue #33): keep the current data on screen and only replace it
    // on success, so the chart never blanks or flashes "Loading…".
    const fetchMarketHistory = async (initial: boolean) => {
      if (inFlight) return; // never overlap requests
      inFlight = true;
      controller = new AbortController();
      try {
        if (initial) {
          setLoading(true);
          setPriceHistory([]);
        }
        // BE market timeRanges: 10M,30M,1H,2H,12H,24H,ALL — no 5M. Unknown
        // keys return unfiltered ALL history. Request 10M for 5M (nearest
        // supported), then always sanitize/window-filter client-side.
        const apiRange = apiRangeForMarketChart(timeRange);
        const url = `${API_BASE_URL}/market/price-history?timeRange=${apiRange}`;
        const response = await fetch(url, { signal: controller.signal });
        const data = await response.json();
        if (cancelled) return;
        if (!data.history || !Array.isArray(data.history)) {
          if (initial) setPriceHistory([]);
          return;
        }
        const transformed = data.history.map(
          (item: { total_value: string; created_at: string; market_trend: string }) => ({
            value: parseFloat(item.total_value),
            created_at: item.created_at,
            trend: item.market_trend,
          })
        );
        // Atomic replace after sanitize so wrong-range data never stays visible.
        setPriceHistory(sanitizeMarketHistoryPoints(transformed, timeRange, Date.now()));
      } catch (error) {
        if (cancelled || (error instanceof Error && error.name === 'AbortError')) return;
        console.error('Error fetching market history:', error);
        if (initial) setPriceHistory([]);
      } finally {
        inFlight = false;
        if (initial && !cancelled) setLoading(false);
      }
    };

    const isHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const refreshIfVisible = () => {
      if (!isHidden()) fetchMarketHistory(false);
    };

    fetchMarketHistory(true);
    // Issue #33: refetch the current range every price tick while the tab is
    // visible (and once on return), so the last point tracks "Index now".
    const intervalId = setInterval(refreshIfVisible, MARKET_CHART_REFRESH_MS);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refreshIfVisible);
      controller?.abort();
    };
  }, [timeRange, refreshTrigger]);

  const theme = readChartTheme();
  // Issue #40: canvas text follows the text-size setting (11px base axis).
  const { textSize } = useTextSize();
  const axisFontPx = scaledPx(11, textSize);
  const lineColor = theme.brand;
  const fillColor = withAlpha(theme.brand, 0.12);
  const axisColor = theme.textMuted;
  const gridColor = theme.grid;
  const timeUnit = chartTimeUnitForRange(timeRange);

  const chartData = {
    datasets: [
      {
        label: 'Market Value',
        data: priceHistory.map((item) => ({
          x: new Date(item.t),
          y: item.value,
        })),
        borderColor: lineColor,
        backgroundColor: fillColor,
        borderWidth: 1.75,
        pointRadius: priceHistory.length <= 2 ? 3 : 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: lineColor,
        pointHoverBorderColor: theme.tooltipBg,
        pointHoverBorderWidth: 2,
        fill: true,
        tension: priceHistory.length >= 3 ? 0.35 : 0,
        // Issue #33: monotone interpolation keeps the smoothed curve inside
        // the plotted data (no overshoot above the high / below the low).
        cubicInterpolationMode: 'monotone' as const,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { intersect: false, mode: 'index' as const },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: theme.tooltipBg,
        titleColor: theme.text,
        bodyColor: theme.brand,
        borderColor: theme.tooltipBorder,
        borderWidth: 1,
        padding: 14,
        cornerRadius: 10,
        displayColors: false,
        titleFont: { family: 'JetBrains Mono', size: axisFontPx, weight: 'normal' as const },
        bodyFont: { family: 'Inter', size: scaledPx(16, textSize), weight: 600 },
        callbacks: {
          label: (context: { parsed: { y: number } }) => formatCurrency(context.parsed.y),
          title: (tooltipItems: Array<{ raw: unknown }>) => {
            const date = new Date((tooltipItems[0].raw as { x: Date }).x);
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }).toUpperCase();
          },
        },
      },
    },
    scales: {
      x: {
        type: 'time' as const,
        time: {
          unit: timeUnit,
          displayFormats: { minute: 'HH:mm', hour: 'HH:mm' },
        },
        grid: { display: false },
        border: { color: gridColor },
        ticks: {
          maxRotation: 0,
          color: axisColor,
          font: { family: 'JetBrains Mono', size: axisFontPx },
        },
      },
      y: {
        grid: { color: gridColor },
        border: { display: false },
        ticks: {
          color: axisColor,
          font: { family: 'JetBrains Mono', size: axisFontPx },
          // Issue #33: grouped whole pounds, e.g. £128,000 (was £128000).
          callback: (value: number | string) =>
            Number(value).toLocaleString('en-GB', {
              style: 'currency',
              currency: 'GBP',
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            }),
        },
      },
    },
  };

  return (
    <div className={className}>
      <div
        role="group"
        aria-label="Select market chart time range"
        className="flex flex-wrap gap-1 mb-4"
      >
        {TIME_RANGES.map(({ value, label }) => (
          <button
            key={value}
            onClick={() => selectRange(value)}
            aria-pressed={timeRange === value}
            className={`font-mono text-xs tracking-caps uppercase px-3 min-h-[44px] rounded-lg border transition-colors ${
              timeRange === value
                ? 'border-brand text-brand bg-accent-soft'
                : 'border-transparent text-ink-mute hover:text-ink hover:border-rule'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Issue #33: fixed height in every state (loading, empty, data) so
          loading the page or switching ranges never shifts the layout. */}
      <div className="relative h-[260px] sm:h-[360px]">
        {loading && priceHistory.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-sm text-ink-mute">Loading market history…</div>
          </div>
        )}
        {!loading && priceHistory.length === 0 && (
          <div className="flex items-center justify-center h-full label">No market history available</div>
        )}
        {priceHistory.length > 0 && (
          <div className="h-full">
            <Line key={`market-${timeRange}`} data={chartData} options={options} />
          </div>
        )}
      </div>
    </div>
  );
}
