interface LegendBand {
  label: string;
  range: string;
  colorClass: string;
}

const RSRP_BANDS: readonly LegendBand[] = [
  { label: "Excellent", range: "> -75 dBm", colorClass: "bg-signalGreen" },
  { label: "Good", range: "-75 to -85 dBm", colorClass: "bg-emerald-400" },
  { label: "Fair", range: "-85 to -95 dBm", colorClass: "bg-signalYellow" },
  { label: "Poor", range: "-95 to -105 dBm", colorClass: "bg-amber-500" },
  { label: "No Signal", range: "< -105 dBm", colorClass: "bg-signalRed" },
] as const;

export function Legend() {
  return (
    <section
      data-testid="coverage-legend"
      aria-labelledby="rsrp-legend-heading"
      className="space-y-2.5"
    >
      <div className="flex items-center justify-between">
        <h2
          id="rsrp-legend-heading"
          className="text-xs font-semibold uppercase tracking-wider text-slate-300"
        >
          Signal Strength (RSRP)
        </h2>
        <span className="text-[11px] text-slate-400">dBm</span>
      </div>

      {/* Continuous RSRP gradient bar */}
      <div>
        <div
          aria-hidden="true"
          className="h-2.5 w-full rounded-full border border-darkBorder bg-gradient-to-r from-signalRed via-signalYellow to-signalGreen"
        />
        <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
          <span>-120</span>
          <span>-95</span>
          <span>-75</span>
        </div>
      </div>

      {/* Discrete range labels */}
      <ul className="space-y-1.5 text-xs">
        {RSRP_BANDS.map((band) => (
          <li key={band.label} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-slate-200">
              <span
                aria-hidden="true"
                className={`inline-block h-2.5 w-2.5 rounded-sm ${band.colorClass}`}
              />
              <span>{band.label}</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400">{band.range}</span>
          </li>
        ))}
      </ul>

      <p className="text-[11px] leading-relaxed text-slate-400">
        Hexagon opacity reflects measurement confidence.
      </p>
    </section>
  );
}
