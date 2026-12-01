"use client";

import type { AltitudeBand } from "@/types";
import { ALTITUDE_BANDS } from "@/types";

interface MobileControlBarProps {
  altitudeBand: AltitudeBand;
  onAltitudeChange: (band: AltitudeBand) => void;
  showGapLayer: boolean;
  onToggleGapLayer: () => void;
  showRouteMode: boolean;
  onToggleRouteMode: () => void;
  showSimulator: boolean;
  onToggleSimulator: () => void;
}

/**
 * Thumb-friendly bottom control dock for mobile & tablet viewports (< md).
 */
export function MobileControlBar({
  altitudeBand,
  onAltitudeChange,
  showGapLayer,
  onToggleGapLayer,
  showRouteMode,
  onToggleRouteMode,
  showSimulator,
  onToggleSimulator,
}: MobileControlBarProps) {
  return (
    <nav
      aria-label="Mobile flight controls"
      data-testid="mobile-control-bar"
      className="glass-panel fixed inset-x-3 bottom-3 z-20 rounded-2xl p-2.5 md:hidden"
    >
      <div className="mb-2 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onToggleGapLayer}
          aria-pressed={showGapLayer}
          className={`min-h-[34px] rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
            showGapLayer
              ? "border-signalRed bg-signalRed/20 text-rose-700 dark:text-rose-200"
              : "border-slate-300/60 bg-white/70 text-slate-700 dark:border-darkBorder dark:bg-darkBg dark:text-slate-300"
          }`}
        >
          Gap View
        </button>
        <button
          type="button"
          onClick={onToggleRouteMode}
          aria-pressed={showRouteMode}
          className={`min-h-[34px] rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
            showRouteMode
              ? "border-signalCyan bg-signalCyan/20 text-cyan-800 dark:text-signalCyan"
              : "border-slate-300/60 bg-white/70 text-slate-700 dark:border-darkBorder dark:bg-darkBg dark:text-slate-300"
          }`}
        >
          Route Brief
        </button>
        <button
          type="button"
          onClick={onToggleSimulator}
          aria-pressed={showSimulator}
          className={`min-h-[34px] rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
            showSimulator
              ? "border-signalGreen bg-signalGreen/20 text-emerald-800 dark:text-signalGreen"
              : "border-slate-300/60 bg-white/70 text-slate-700 dark:border-darkBorder dark:bg-darkBg dark:text-slate-300"
          }`}
        >
          Sim Drone
        </button>
      </div>

      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Select altitude band">
        {ALTITUDE_BANDS.map((band) => {
          const active = band === altitudeBand;
          return (
            <button
              key={band}
              type="button"
              onClick={() => onAltitudeChange(band)}
              aria-pressed={active}
              className={`min-h-[38px] rounded-lg border font-mono text-xs font-bold transition-all ${
                active
                  ? "border-signalCyan bg-signalCyan text-darkBg shadow-[0_0_10px_rgba(0,229,255,0.35)]"
                  : "border-slate-300/60 bg-white/70 text-slate-700 dark:border-darkBorder dark:bg-darkBg dark:text-slate-300"
              }`}
            >
              {band}m
            </button>
          );
        })}
      </div>
    </nav>
  );
}
