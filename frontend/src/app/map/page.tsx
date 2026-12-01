"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useMapBounds } from "@/hooks/useMapBounds";
import { useCellStats } from "@/hooks/useCellStats";
import { useGapCells } from "@/hooks/useGapCells";
import { CoverageMap } from "@/components/map/CoverageMap";
import { Sidebar } from "@/components/ui/Sidebar";
import { AltitudeSlider } from "@/components/ui/AltitudeSlider";
import { RouteRiskPanel } from "@/components/ui/RouteRiskPanel";
import type { AltitudeBand, RouteRiskResponse } from "@/types";

export default function MapPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  const [altitudeBand, setAltitudeBand] = useState<AltitudeBand>("60");
  const { mapBounds, setMapBounds } = useMapBounds();
  const [showGapLayer, setShowGapLayer] = useState<boolean>(false);
  const [showRouteMode, setShowRouteMode] = useState<boolean>(false);
  const [routeRiskResult, setRouteRiskResult] = useState<RouteRiskResponse | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  const cellStatsQuery = useCellStats(mapBounds, altitudeBand, isAuthenticated);
  const gapCellsQuery = useGapCells(mapBounds, altitudeBand, isAuthenticated && showGapLayer);

  if (isLoading || !isAuthenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-darkBg">
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-darkBorder border-t-signalCyan" />
          <p className="text-sm text-slate-300">Loading flight coverage workspace...</p>
        </div>
      </main>
    );
  }

  const cellFeatures = cellStatsQuery.data?.features ?? [];
  const gapCells = showGapLayer ? (gapCellsQuery.data ?? []) : [];

  function handleAltitudeChange(nextAltitude: AltitudeBand) {
    setAltitudeBand(nextAltitude);
    setRouteRiskResult(null);
  }

  function handleToggleRouteMode() {
    setShowRouteMode((prev) => !prev);
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-darkBg">
      <h1 className="visually-hidden">AltiSignal Altitude-Aware Coverage Map</h1>

      <CoverageMap
        cellFeatures={cellFeatures}
        gapCells={gapCells}
        showGapLayer={showGapLayer}
        showRouteMode={showRouteMode}
        altitudeBand={altitudeBand}
        routeRiskResult={routeRiskResult}
        onBoundsChange={setMapBounds}
        onRouteRiskResult={setRouteRiskResult}
        onExitRouteMode={() => setShowRouteMode(false)}
      />

      {/* Left collapsible control sidebar */}
      <Sidebar
        altitudeBand={altitudeBand}
        cellFeatures={cellFeatures}
        gapCount={gapCells.length}
        isStatsLoading={cellStatsQuery.isFetching}
        isGapLoading={gapCellsQuery.isFetching}
        showGapLayer={showGapLayer}
        showRouteMode={showRouteMode}
        onToggleGapLayer={() => setShowGapLayer((prev) => !prev)}
        onToggleRouteMode={handleToggleRouteMode}
      />

      {/* Right overlaid vertical altitude slider */}
      <div className="pointer-events-none fixed right-4 top-1/2 z-20 -translate-y-1/2">
        <div className="pointer-events-auto">
          <AltitudeSlider value={altitudeBand} onChange={handleAltitudeChange} />
        </div>
      </div>

      {/* Route risk breakdown panel */}
      {routeRiskResult && (
        <div className="pointer-events-none fixed bottom-32 left-1/2 z-20 w-[min(92vw,38rem)] -translate-x-1/2 sm:bottom-24">
          <div className="pointer-events-auto">
            <RouteRiskPanel
              result={routeRiskResult}
              onClose={() => setRouteRiskResult(null)}
            />
          </div>
        </div>
      )}
    </main>
  );
}
