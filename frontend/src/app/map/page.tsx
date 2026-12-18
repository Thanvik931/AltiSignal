"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useMapBounds } from "@/hooks/useMapBounds";
import { useCellStats } from "@/hooks/useCellStats";
import { useGapCells } from "@/hooks/useGapCells";
import { useAirspaceZones } from "@/hooks/useAirspaceZones";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { ThemeToggleButton } from "@/providers/ThemeProvider";
import { readAltiSignalPrefs, writeAltiSignalPrefs } from "@/lib/cookies";
import { CoverageMap } from "@/components/map/CoverageMap";
import { Sidebar } from "@/components/ui/Sidebar";
import { AltitudeSlider } from "@/components/ui/AltitudeSlider";
import { MobileControlBar } from "@/components/ui/MobileControlBar";
import { RouteRiskPanel } from "@/components/ui/RouteRiskPanel";
import { FlightCopilot } from "@/components/ui/FlightCopilot";
import type { AltitudeBand, MissionBriefResponse, RouteRiskResponse } from "@/types";

export default function MapPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, userLocation, locationPermission, requestLocation, acceptConsent } =
    useAuth();
  const [isAcceptingConsent, setIsAcceptingConsent] = useState(false);

  const [altitudeBand, setAltitudeBand] = useState<AltitudeBand>("60");
  const { mapBounds, setMapBounds } = useMapBounds();
  const [showGapLayer, setShowGapLayer] = useState<boolean>(false);
  const [showRouteMode, setShowRouteMode] = useState<boolean>(false);
  const [showSimulator, setShowSimulator] = useState<boolean>(false);
  const [basemapMode, setBasemapMode] = useState<"auto" | "satellite">("auto");
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState<boolean>(false);
  const [routeRiskResult, setRouteRiskResult] = useState<RouteRiskResponse | null>(null);
  const [missionBrief, setMissionBrief] = useState<MissionBriefResponse | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [flyTarget, setFlyTarget] = useState<{ lng: number; lat: number; zoom?: number } | null>(
    null
  );

  // Open sidebar by default on desktop only and restore AltiSignal preference cookies
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setIsSidebarOpen(true);
    }
    const prefs = readAltiSignalPrefs();
    if (prefs.altitudeBand) {
      setAltitudeBand(prefs.altitudeBand);
    }
    if (prefs.basemapMode) {
      setBasemapMode(prefs.basemapMode);
    }
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    } else if (!isLoading && isAuthenticated && locationPermission === "idle") {
      requestLocation();
    }
  }, [isAuthenticated, isLoading, locationPermission, requestLocation, router]);

  const cellStatsQuery = useCellStats(mapBounds, altitudeBand, isAuthenticated);
  const gapCellsQuery = useGapCells(mapBounds, altitudeBand, isAuthenticated && showGapLayer);
  const airspaceZonesQuery = useAirspaceZones(mapBounds, isAuthenticated);
  const liveUpdates = useLiveUpdates(isAuthenticated);

  async function handleGlobalSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = searchQuery.trim();
    if (!q || isSearching) return;

    setIsSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`
      );
      const data = (await res.json()) as Array<{ lat: string; lon: string }>;
      if (data.length > 0) {
        setFlyTarget({
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon),
          zoom: 12.0,
        });
      }
    } catch {
      // Ignore transient geocoder errors
    } finally {
      setIsSearching(false);
    }
  }

  if (isLoading || !isAuthenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-darkBg">
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-slate-300 border-t-signalCyan dark:border-darkBorder" />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Loading flight coverage workspace...
          </p>
        </div>
      </main>
    );
  }

  const cellFeatures = cellStatsQuery.data?.features ?? [];
  const gapCells = showGapLayer ? (gapCellsQuery.data ?? []) : [];
  const airspaceZones = airspaceZonesQuery.data?.features ?? [];

  function handleAltitudeChange(nextAltitude: AltitudeBand) {
    setAltitudeBand(nextAltitude);
    setRouteRiskResult(null);
    setMissionBrief(null);
    writeAltiSignalPrefs({ altitudeBand: nextAltitude });
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-50 dark:bg-darkBg">
      <h1 className="visually-hidden">AltiSignal Global Coverage Map</h1>

      <CoverageMap
        cellFeatures={cellFeatures}
        gapCells={gapCells}
        airspaceZones={airspaceZones}
        basemapMode={basemapMode}
        showGapLayer={showGapLayer}
        showRouteMode={showRouteMode}
        showSimulator={showSimulator}
        altitudeBand={altitudeBand}
        routeRiskResult={routeRiskResult}
        flyTarget={flyTarget}
        onBoundsChange={setMapBounds}
        onRouteRiskResult={(result, brief) => {
          setRouteRiskResult(result);
          setMissionBrief(brief ?? null);
        }}
        onExitRouteMode={() => setShowRouteMode(false)}
        onCloseSimulator={() => setShowSimulator(false)}
      />

      {/* Unified zero-overlap Top HUD Bar */}
      <header className="pointer-events-none fixed inset-x-3 top-3 z-30 flex items-center justify-between gap-2">
        <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            aria-expanded={isSidebarOpen}
            aria-label={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            onClick={() => {
              setIsSidebarOpen((prev) => !prev);
              if (window.innerWidth < 768) setIsCopilotOpen(false);
            }}
            className="glass-panel inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-800 transition hover:border-signalCyan dark:text-slate-100"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
              {isSidebarOpen ? (
                <path strokeLinecap="round" d="M18 6L6 18M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>

          <Link
            href="/"
            title="Back to AltiSignal Home"
            className="glass-panel hidden h-9 shrink-0 items-center gap-2 rounded-xl px-3 transition hover:border-signalCyan sm:flex"
          >
            <span className="h-2 w-2 rounded-full bg-signalCyan" />
            <span className="font-headline text-xs font-bold tracking-tight text-sky-700 dark:text-signalCyan">
              AltiSignal
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {altitudeBand}m
            </span>
          </Link>

          <form onSubmit={handleGlobalSearch} className="min-w-0 flex-1 max-w-xs">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search any city or area..."
              aria-label="Search any city or area worldwide"
              className="glass-panel h-9 w-full rounded-xl px-3 text-xs text-slate-900 placeholder-slate-500 focus:border-signalCyan focus:outline-none dark:text-slate-100 dark:placeholder-slate-400"
            />
          </form>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          <div
            className="glass-panel hidden h-9 items-center gap-1.5 rounded-xl px-2.5 text-[11px] text-slate-700 dark:text-slate-200 lg:flex"
            title="Live server-sent measurement stream"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                liveUpdates.isConnected ? "animate-pulse bg-signalGreen" : "bg-slate-400"
              }`}
            />
            <span>{liveUpdates.isConnected ? "Live" : "Sync"}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              requestLocation();
              if (userLocation) {
                setFlyTarget({ lng: userLocation.lng, lat: userLocation.lat, zoom: 12.5 });
              }
            }}
            title="Center on my location"
            aria-label="Center on my location"
            className="glass-panel inline-flex h-9 w-9 items-center justify-center rounded-xl text-cyan-700 transition hover:border-signalCyan dark:text-signalCyan"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
              <circle cx="12" cy="12" r="3" />
              <path strokeLinecap="round" d="M12 2v3m0 14v3m10-10h-3M5 12H2" />
            </svg>
          </button>

          <ThemeToggleButton />

          <button
            type="button"
            data-testid="satellite-toggle"
            onClick={() =>
              setBasemapMode((prev) => {
                const next = prev === "satellite" ? "auto" : "satellite";
                writeAltiSignalPrefs({ basemapMode: next });
                return next;
              })
            }
            aria-pressed={basemapMode === "satellite"}
            title="Toggle Esri World Imagery satellite basemap"
            className={`glass-panel inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition ${
              basemapMode === "satellite"
                ? "border-signalCyan bg-signalCyan text-darkBg"
                : "text-slate-700 hover:border-signalCyan dark:text-slate-200"
            }`}
          >
            <span>Satellite</span>
          </button>

          <button
            type="button"
            data-testid="copilot-toggle"
            onClick={() => {
              setIsCopilotOpen((prev) => !prev);
              if (window.innerWidth < 768) setIsSidebarOpen(false);
            }}
            className={`glass-panel inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
              isCopilotOpen
                ? "border-signalCyan bg-signalCyan text-darkBg"
                : "text-cyan-700 hover:border-signalCyan dark:text-signalCyan"
            }`}
          >
            <span>Copilot</span>
          </button>
        </div>
      </header>

      {/* Left collapsible control sidebar */}
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        altitudeBand={altitudeBand}
        cellFeatures={cellFeatures}
        gapCount={gapCells.length}
        isStatsLoading={cellStatsQuery.isFetching}
        isGapLoading={gapCellsQuery.isFetching}
        showGapLayer={showGapLayer}
        showRouteMode={showRouteMode}
        showSimulator={showSimulator}
        onToggleGapLayer={() => setShowGapLayer((prev) => !prev)}
        onToggleRouteMode={() => {
          setShowSimulator(false);
          setShowRouteMode((prev) => !prev);
        }}
        onToggleSimulator={() => {
          setShowRouteMode(false);
          setShowSimulator((prev) => !prev);
        }}
        onFlyTo={(lng, lat, zoom) => setFlyTarget({ lng, lat, zoom })}
      />

      {/* Right vertical altitude slider (desktop/tablet, hidden when Copilot drawer is open on smaller screens) */}
      {!isCopilotOpen && (
        <div className="pointer-events-none fixed right-3 top-1/2 z-20 hidden -translate-y-1/2 md:block">
          <div className="pointer-events-auto">
            <AltitudeSlider value={altitudeBand} onChange={handleAltitudeChange} />
          </div>
        </div>
      )}

      {/* Mobile bottom control dock */}
      {!showRouteMode && !showSimulator && (
        <MobileControlBar
          altitudeBand={altitudeBand}
          onAltitudeChange={handleAltitudeChange}
          showGapLayer={showGapLayer}
          onToggleGapLayer={() => setShowGapLayer((prev) => !prev)}
          showRouteMode={showRouteMode}
          onToggleRouteMode={() => {
            setShowSimulator(false);
            setShowRouteMode(true);
          }}
          showSimulator={showSimulator}
          onToggleSimulator={() => {
            setShowRouteMode(false);
            setShowSimulator(true);
          }}
        />
      )}

      {/* Route risk / Mission Brief panel */}
      {routeRiskResult && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-20 w-[min(94vw,38rem)] -translate-x-1/2">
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

      {/* Grounded RAG Flight Copilot Drawer */}
      <FlightCopilot
        isOpen={isCopilotOpen}
        onClose={() => setIsCopilotOpen(false)}
        altitudeBand={altitudeBand}
        missionBrief={missionBrief}
      />

      {/* DPDP Privacy Consent Prompt for legacy accounts */}
      {user && user.privacy_accepted === false && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-darkBorder bg-darkSurface p-6 text-slate-100 shadow-2xl">
            <h2 className="text-base font-bold text-slate-100">Privacy &amp; Data Consent Required</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              AltiSignal processes GPS coordinates, altitude telemetry, and optional phone numbers for airspace alerts
              under India&apos;s DPDP Act. Please review our{" "}
              <Link href="/privacy" className="text-signalCyan underline">
                Privacy Policy
              </Link>{" "}
              and confirm consent to continue uploading telemetry.
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={isAcceptingConsent}
                onClick={async () => {
                  setIsAcceptingConsent(true);
                  try {
                    await acceptConsent();
                  } finally {
                    setIsAcceptingConsent(false);
                  }
                }}
                className="rounded-xl bg-signalCyan px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
              >
                {isAcceptingConsent ? "Saving..." : "Accept & Continue"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
