"use client";

import { useId } from "react";
import { useAuth } from "@/hooks/useAuth";
import { StatsPanel } from "@/components/ui/StatsPanel";
import { Legend } from "@/components/ui/Legend";
import type { AltitudeBand, CellStatFeature } from "@/types";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  altitudeBand: AltitudeBand;
  cellFeatures: CellStatFeature[];
  gapCount: number;
  isStatsLoading: boolean;
  isGapLoading: boolean;
  showGapLayer: boolean;
  showRouteMode: boolean;
  showSimulator: boolean;
  onToggleGapLayer: () => void;
  onToggleRouteMode: () => void;
  onToggleSimulator: () => void;
  onFlyTo?: (lng: number, lat: number, zoom: number) => void;
}

const REGION_PRESETS: ReadonlyArray<{ label: string; lng: number; lat: number; zoom: number }> = [
  { label: "All India", lng: 78.9629, lat: 20.5937, zoom: 4.6 },
  { label: "Hyderabad", lng: 78.44, lat: 17.42, zoom: 10.6 },
  { label: "Bengaluru", lng: 77.62, lat: 12.97, zoom: 10.6 },
  { label: "Delhi NCR", lng: 77.21, lat: 28.56, zoom: 10.4 },
  { label: "Mumbai", lng: 72.87, lat: 19.08, zoom: 10.8 },
  { label: "Chennai", lng: 80.24, lat: 13.04, zoom: 10.8 },
  { label: "Kolkata", lng: 88.39, lat: 22.58, zoom: 10.8 },
];

export function Sidebar({
  isOpen,
  onClose,
  altitudeBand,
  cellFeatures,
  gapCount,
  isStatsLoading,
  isGapLoading,
  showGapLayer,
  showRouteMode,
  showSimulator,
  onToggleGapLayer,
  onToggleRouteMode,
  onToggleSimulator,
  onFlyTo,
}: SidebarProps) {
  const { user, logout } = useAuth();
  const drawerId = useId();

  if (!isOpen) return null;

  return (
    <aside
      id={drawerId}
      aria-label="Coverage controls and statistics"
      className="glass-panel scroller fixed inset-x-3 bottom-24 top-[4.5rem] z-30 flex flex-col gap-4 overflow-y-auto rounded-2xl p-4 text-slate-900 dark:text-slate-100 md:inset-x-auto md:bottom-auto md:left-3 md:top-[4.5rem] md:max-h-[calc(100vh-5.5rem)] md:w-80"
    >
      {/* Operator identity + sign out */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-300/40 pb-3 dark:border-darkBorder">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{user?.username ?? "Operator"}</p>
          <p className="truncate text-[11px] capitalize text-slate-500 dark:text-slate-400">
            {user?.role ?? "contributor"}
            {user ? ` · ${user.total_measurements.toLocaleString()} pts` : ""}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={logout}
            className="shrink-0 rounded-lg border border-slate-300/60 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-signalRed/60 hover:text-rose-600 dark:border-darkBorder dark:bg-darkBg/75 dark:text-slate-300 dark:hover:text-rose-200"
          >
            Sign out
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white md:hidden"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Layer & Planning controls */}
      <section aria-labelledby="map-tools-heading" className="space-y-2">
        <h2
          id="map-tools-heading"
          className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300"
        >
          Layers &amp; Flight Tools
        </h2>

        <button
          type="button"
          role="switch"
          aria-checked={showGapLayer}
          onClick={onToggleGapLayer}
          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
            showGapLayer
              ? "border-signalRed/60 bg-signalRed/10"
              : "border-slate-300/50 bg-white/50 hover:border-slate-400 dark:border-darkBorder dark:bg-darkBg/70"
          }`}
        >
          <div>
            <p className="text-xs font-semibold">Coverage Gap Layer</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {showGapLayer
                ? isGapLoading
                  ? "Scanning altitude drops..."
                  : `${gapCount} gap ${gapCount === 1 ? "cell" : "cells"} (>10 dB drop)`
                : "Highlight 0m vs altitude drops"}
            </p>
          </div>
          <span
            aria-hidden="true"
            className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
              showGapLayer ? "bg-signalRed" : "bg-slate-400/50 dark:bg-darkBorder"
            }`}
          >
            <span
              className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                showGapLayer ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </span>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={showRouteMode}
          onClick={onToggleRouteMode}
          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
            showRouteMode
              ? "border-signalCyan/60 bg-signalCyan/10"
              : "border-slate-300/50 bg-white/50 hover:border-slate-400 dark:border-darkBorder dark:bg-darkBg/70"
          }`}
        >
          <div>
            <p className="text-xs font-semibold">Mission Brief (RF + Airspace)</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {showRouteMode ? "Click map to place waypoints" : "Draw corridor for Go/No-Go brief"}
            </p>
          </div>
          <span
            aria-hidden="true"
            className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
              showRouteMode ? "bg-signalCyan" : "bg-slate-400/50 dark:bg-darkBorder"
            }`}
          >
            <span
              className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                showRouteMode ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </span>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={showSimulator}
          onClick={onToggleSimulator}
          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
            showSimulator
              ? "border-signalGreen/60 bg-signalGreen/10"
              : "border-slate-300/50 bg-white/50 hover:border-slate-400 dark:border-darkBorder dark:bg-darkBg/70"
          }`}
        >
          <div>
            <p className="text-xs font-semibold">Simulated Drone Flight</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Fly virtual UAV with live RF telemetry
            </p>
          </div>
          <span
            aria-hidden="true"
            className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
              showSimulator ? "bg-signalGreen" : "bg-slate-400/50 dark:bg-darkBorder"
            }`}
          >
            <span
              className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                showSimulator ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </span>
        </button>
      </section>

      <hr className="border-slate-300/40 dark:border-darkBorder" />

      {onFlyTo && (
        <>
          <section aria-labelledby="region-presets-heading" className="space-y-2">
            <h2
              id="region-presets-heading"
              className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300"
            >
              Pan-India Quick Jump
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {REGION_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onFlyTo(preset.lng, preset.lat, preset.zoom)}
                  className="rounded-lg border border-slate-300/60 bg-white/60 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-signalCyan hover:text-cyan-700 dark:border-darkBorder dark:bg-darkBg/70 dark:text-slate-200 dark:hover:text-signalCyan"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </section>

          <hr className="border-slate-300/40 dark:border-darkBorder" />
        </>
      )}

      <StatsPanel
        cellFeatures={cellFeatures}
        altitudeBand={altitudeBand}
        isLoading={isStatsLoading}
      />

      <hr className="border-slate-300/40 dark:border-darkBorder" />

      <Legend />
    </aside>
  );
}
