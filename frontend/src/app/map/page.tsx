"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useMapBounds } from "@/hooks/useMapBounds";
import { useCellStats } from "@/hooks/useCellStats";
import { useGapCells } from "@/hooks/useGapCells";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { CoverageMap } from "@/components/map/CoverageMap";
import { Sidebar } from "@/components/ui/Sidebar";
import { AltitudeSlider } from "@/components/ui/AltitudeSlider";
import { MobileControlBar } from "@/components/ui/MobileControlBar";
import { RouteRiskPanel } from "@/components/ui/RouteRiskPanel";
import { FlightCopilot } from "@/components/ui/FlightCopilot";
import type { AltitudeBand, MissionBriefResponse, RouteRiskResponse } from "@/types";

export default function MapPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, userLocation, locationPermission, requestLocation } =
    useAuth();

  const [altitudeBand, setAltitudeBand] = useState<AltitudeBand>("60");
  const { mapBounds, setMapBounds } = useMapBounds();
  const [showGapLayer, setShowGapLayer] = useState<boolean>(false);
  const [showRouteMode, setShowRouteMode] = useState<boolean>(false);
  const [routeRiskResult, setRouteRiskResult] = useState<RouteRiskResponse | null>(null);
  const [missionBrief, setMissionBrief] = useState<MissionBriefResponse | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    } else if (!isLoading && isAuthenticated && locationPermission === "idle") {
      requestLocation();
    }
  }, [isAuthenticated, isLoading, locationPermission, requestLocation, router]);

  const cellStatsQuery = useCellStats(mapBounds, altitudeBand, isAuthenticated);
  const gapCellsQuery = useGapCells(mapBounds, altitudeBand, isAuthenticated && showGapLayer);
  const liveUpdates = useLiveUpdates(isAuthenticated);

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
    setMissionBrief(null);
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
        userLocation={userLocation}
        onRequestLocation={requestLocation}
        onBoundsChange={setMapBounds}
        onRouteRiskResult={(result, brief) => {
          setRouteRiskResult(result);
          setMissionBrief(brief ?? null);
        }}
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

      {/* Live stream badge (desktop) */}
      <div className="pointer-events-none fixed right-4 top-4 z-20 hidden items-center gap-2 rounded-full border border-darkBorder bg-darkSurface/90 px-3 py-1.5 text-xs text-slate-200 backdrop-blur-md md:flex">
        <span
          className={`h-2 w-2 rounded-full ${
            liveUpdates.isConnected ? "bg-signalGreen animate-pulse" : "bg-slate-500"
          }`}
        />
        <span>{liveUpdates.isConnected ? "Live RF Stream" : "Connecting stream..."}</span>
      </div>

      {/* Right overlaid vertical altitude slider (desktop/tablet) */}
      <div className="pointer-events-none fixed right-4 top-1/2 z-20 hidden -translate-y-1/2 md:block">
        <div className="pointer-events-auto">
          <AltitudeSlider value={altitudeBand} onChange={handleAltitudeChange} />
        </div>
      </div>

      {/* Thumb-friendly mobile control dock */}
      {!showRouteMode && (
        <MobileControlBar
          altitudeBand={altitudeBand}
          onAltitudeChange={handleAltitudeChange}
          showGapLayer={showGapLayer}
          onToggleGapLayer={() => setShowGapLayer((prev) => !prev)}
          showRouteMode={showRouteMode}
          onToggleRouteMode={handleToggleRouteMode}
          isLiveConnected={liveUpdates.isConnected}
        />
      )}

      {/* Route risk breakdown panel */}
      {routeRiskResult && (
        <div className="pointer-events-none fixed bottom-32 left-1/2 z-20 w-[min(92vw,38rem)] -translate-x-1/2 sm:bottom-24">
          <div className="pointer-events-auto">
            <RouteRiskPanel
              result={routeRiskResult}
              missionBrief={missionBrief}
              onSelectAltitude={handleAltitudeChange}
              onClose={() => {
                setRouteRiskResult(null);
                setMissionBrief(null);
              }}
            />
          </div>
        </div>
      )}

      {/* Grounded RAG Flight Copilot */}
      <FlightCopilot altitudeBand={altitudeBand} missionBrief={missionBrief} />
    </main>
  );
}
