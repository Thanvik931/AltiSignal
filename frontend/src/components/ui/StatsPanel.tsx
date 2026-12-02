import type { AltitudeBand, CellStatFeature } from "@/types";

interface StatsPanelProps {
  cellFeatures: CellStatFeature[];
  altitudeBand: AltitudeBand;
  isLoading: boolean;
}

const LINK_LOSS_FALLBACK_RSRP = -110;

function formatRsrp(value: number | null): string {
  if (value === null || Number.isNaN(value)) {
    return "—";
  }
  return `${value.toFixed(1)} dBm`;
}

function getRsrpTextColor(value: number | null): string {
  if (value === null) {
    return "text-slate-400";
  }
  if (value > -85) {
    return "text-signalGreen";
  }
  if (value >= -105) {
    return "text-signalYellow";
  }
  return "text-signalRed";
}

export function StatsPanel({ cellFeatures, altitudeBand, isLoading }: StatsPanelProps) {
  const cellsWithData = cellFeatures.filter(
    (feature) => feature.properties.count > 0 || feature.properties.mean_rsrp !== null
  );
  const totalCells = cellsWithData.length;

  const rsrpValues = cellsWithData
    .map((feature) => feature.properties.mean_rsrp)
    .filter((value): value is number => value !== null && !Number.isNaN(value));

  const averageRsrp =
    rsrpValues.length > 0
      ? rsrpValues.reduce((sum, val) => sum + val, 0) / rsrpValues.length
      : null;

  const belowThresholdCount = cellsWithData.filter((feature) => {
    const { fraction_below_threshold, mean_rsrp } = feature.properties;
    if (fraction_below_threshold !== null && !Number.isNaN(fraction_below_threshold)) {
      return fraction_below_threshold >= 0.5;
    }
    return mean_rsrp !== null && mean_rsrp < LINK_LOSS_FALLBACK_RSRP;
  }).length;

  const belowThresholdPercent =
    totalCells > 0 ? (belowThresholdCount / totalCells) * 100 : null;

  return (
    <section aria-labelledby="viewport-stats-heading" className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2
          id="viewport-stats-heading"
          className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
        >
          Current View Stats
        </h2>
        {isLoading && (
          <span
            role="status"
            aria-live="polite"
            className="text-[11px] font-medium text-sky-700 dark:text-signalCyan"
          >
            Updating...
          </span>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-[#d9d5cc] bg-[#f6f5f1] px-3 py-2.5 dark:border-darkBorder dark:bg-darkBg/70">
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Cells With Data</dt>
          <dd className="mt-1 font-mono text-base font-semibold text-[#111418] dark:text-slate-100">
            {totalCells.toLocaleString()}
          </dd>
        </div>

        <div className="rounded-xl border border-[#d9d5cc] bg-[#f6f5f1] px-3 py-2.5 dark:border-darkBorder dark:bg-darkBg/70">
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Altitude Band</dt>
          <dd className="mt-1 font-mono text-base font-semibold text-sky-700 dark:text-signalCyan">
            {altitudeBand}m AGL
          </dd>
        </div>

        <div className="rounded-xl border border-[#d9d5cc] bg-[#f6f5f1] px-3 py-2.5 dark:border-darkBorder dark:bg-darkBg/70">
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Average RSRP</dt>
          <dd className={`mt-1 font-mono text-base font-semibold ${getRsrpTextColor(averageRsrp)}`}>
            {formatRsrp(averageRsrp)}
          </dd>
        </div>

        <div className="rounded-xl border border-[#d9d5cc] bg-[#f6f5f1] px-3 py-2.5 dark:border-darkBorder dark:bg-darkBg/70">
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Below Threshold</dt>
          <dd
            className={`mt-1 font-mono text-base font-semibold ${
              belowThresholdPercent === null
                ? "text-slate-400"
                : belowThresholdPercent >= 25
                  ? "text-signalRed"
                  : belowThresholdPercent >= 10
                    ? "text-signalYellow"
                    : "text-signalGreen"
            }`}
          >
            {belowThresholdPercent !== null ? `${belowThresholdPercent.toFixed(1)}%` : "—"}
          </dd>
        </div>
      </dl>
    </section>
  );
}
