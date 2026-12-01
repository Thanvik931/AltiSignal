"use client";

import { useEffect, useId, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { StatsPanel } from "@/components/ui/StatsPanel";
import { Legend } from "@/components/ui/Legend";
import type { AltitudeBand, CellStatFeature } from "@/types";

interface SidebarProps {
  altitudeBand: AltitudeBand;
  cellFeatures: CellStatFeature[];
  gapCount: number;
  isStatsLoading: boolean;
  isGapLoading: boolean;
  showGapLayer: boolean;
  showRouteMode: boolean;
  onToggleGapLayer: () => void;
  onToggleRouteMode: () => void;
}

export function Sidebar({
  altitudeBand,
  cellFeatures,
  gapCount,
  isStatsLoading,
  isGapLoading,
  showGapLayer,
  showRouteMode,
  onToggleGapLayer,
  onToggleRouteMode,
}: SidebarProps) {
  const { user, logout } = useAuth();
  const drawerId = useId();
  const [isOpen, setIsOpen] = useState<boolean>(true);

  // Collapse drawer automatically on narrow mobile screens to keep map visible
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setIsOpen(false);
    }
  }, []);

  return (
    <>
      {/* Top-left header bar with hamburger toggle */}
      <div className="fixed left-4 top-4 z-30 flex items-center gap-2">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={drawerId}
          aria-label={isOpen ? "Collapse control sidebar" : "Expand control sidebar"}
          onClick={() => setIsOpen((prev) => !prev)}
          className="glass-panel inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-100 transition-colors hover:border-signalCyan/60 hover:text-signalCyan"
        >
          {isOpen ? (
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>

        <div className="glass-panel flex h-10 items-center gap-2 rounded-xl px-3.5">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-signalCyan shadow-[0_0_8px_#00E5FF]"
          />
          <span className="text-sm font-bold tracking-tight text-signalCyan">AltiSignal</span>
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            · {altitudeBand}m AGL
          </span>
        </div>
      </div>

      {/* Collapsible sidebar / mobile full-width drawer */}
      {isOpen && (
        <aside
          id={drawerId}
          aria-label="Coverage controls and statistics"
          className="glass-panel scroller fixed inset-x-3 bottom-3 top-16 z-30 flex flex-col gap-5 overflow-y-auto rounded-2xl p-4 md:inset-x-auto md:bottom-auto md:left-4 md:top-16 md:max-h-[calc(100vh-5rem)] md:w-80"
        >
          {/* Operator identity + sign out */}
          <div className="flex items-center justify-between gap-2 border-b border-darkBorder pb-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-100">
                {user?.username ?? "Operator"}
              </p>
              <p className="truncate text-[11px] capitalize text-slate-400">
                {user?.role ?? "contributor"}
                {user ? ` · ${user.total_measurements.toLocaleString()} pts` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="shrink-0 rounded-lg border border-darkBorder bg-darkBg/75 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-signalRed/60 hover:text-rose-200"
            >
              Sign out
            </button>
          </div>

          {/* Layer & Route planning toggles */}
          <section aria-labelledby="map-tools-heading" className="space-y-2.5">
            <h2
              id="map-tools-heading"
              className="text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Layers &amp; Planning
            </h2>

            <div className="space-y-2">
              <button
                type="button"
                role="switch"
                aria-checked={showGapLayer}
                onClick={onToggleGapLayer}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  showGapLayer
                    ? "border-signalRed/60 bg-signalRed/10 text-slate-100"
                    : "border-darkBorder bg-darkBg/70 text-slate-300 hover:border-slate-500"
                }`}
              >
                <div>
                  <p className="text-xs font-semibold">Coverage Gap Layer</p>
                  <p className="text-[11px] text-slate-400">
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
                    showGapLayer ? "bg-signalRed" : "bg-darkBorder"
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
                    ? "border-signalCyan/60 bg-signalCyan/10 text-slate-100"
                    : "border-darkBorder bg-darkBg/70 text-slate-300 hover:border-slate-500"
                }`}
              >
                <div>
                  <p className="text-xs font-semibold">Route Risk Mode</p>
                  <p className="text-[11px] text-slate-400">
                    {showRouteMode
                      ? "Click map to place waypoints"
                      : "Draw corridor to predict risk"}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    showRouteMode ? "bg-signalCyan" : "bg-darkBorder"
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-darkBg shadow transition-transform ${
                      showRouteMode ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </span>
              </button>
            </div>
          </section>

          <hr className="border-darkBorder" />

          <StatsPanel
            cellFeatures={cellFeatures}
            altitudeBand={altitudeBand}
            isLoading={isStatsLoading}
          />

          <hr className="border-darkBorder" />

          <Legend />
        </aside>
      )}
    </>
  );
}
