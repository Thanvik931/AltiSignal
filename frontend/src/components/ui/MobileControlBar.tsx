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
  isLiveConnected: boolean;
}

/**
 * Thumb-friendly bottom control dock for mobile & tablet viewports (< md).
 * Gives one-tap access to altitude bands, Gap View, and Route Risk drawing.
 */
export function MobileControlBar({
  altitudeBand,
  onAltitudeChange,
  showGapLayer,
  onToggleGapLayer,
  showRouteMode,
  onToggleRouteMode,
  isLiveConnected,
}: MobileControlBarProps) {
  return (
    <nav
      aria-label="Mobile flight controls"
      data-testid="mobile-control-bar"
      className="fixed inset-x-3 bottom-3 z-20 rounded-2xl border border-darkBorder bg-darkSurface/95 p-3 shadow-2xl backdrop-blur-md md:hidden"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
          <span
            className={`h-2 w-2 rounded-full ${
              isLiveConnected ? "bg-signalGreen animate-pulse" : "bg-slate-500"
            }`}
          />
          {isLiveConnected ? "Live Stream" : "Altitude Band"}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleGapLayer}
            aria-pressed={showGapLayer}
            className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
              showGapLayer
                ? "border-signalRed bg-signalRed/20 text-rose-200"
                : "border-darkBorder bg-darkBg text-slate-300"
            }`}
          >
            Gap View
          </button>
          <button
            type="button"
            onClick={onToggleRouteMode}
            aria-pressed={showRouteMode}
            className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
              showRouteMode
                ? "border-signalCyan bg-signalCyan/20 text-signalCyan"
                : "border-darkBorder bg-darkBg text-slate-300"
            }`}
          >
            Route Risk
          </button>
        </div>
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
              className={`min-h-[40px] rounded-lg border font-mono text-xs font-bold transition-all ${
                active
                  ? "border-signalCyan bg-signalCyan text-darkBg shadow-[0_0_12px_rgba(0,229,255,0.35)]"
                  : "border-darkBorder bg-darkBg text-slate-300 hover:border-slate-500"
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
