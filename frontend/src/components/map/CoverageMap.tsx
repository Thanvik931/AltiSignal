"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MapboxOverlay } from "@deck.gl/mapbox";
import type { PickingInfo } from "@deck.gl/core";
import { createHexagonLayer } from "@/components/map/HexagonLayer";
import { createGapLayer } from "@/components/map/GapLayer";
import { RouteDrawer } from "@/components/map/RouteDrawer";
import type {
  AltitudeBand,
  CellStatFeature,
  GapCell,
  MapBounds,
  MissionBriefResponse,
  RouteRiskResponse,
  Waypoint,
} from "@/types";

const DARK_BASEMAP_STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
const INITIAL_CENTER: [number, number] = [78.4867, 17.385]; // Hyderabad, India
const INITIAL_ZOOM = 11.2;

type HoverTooltip =
  | {
      kind: "cell";
      x: number;
      y: number;
      data: CellStatFeature;
    }
  | {
      kind: "gap";
      x: number;
      y: number;
      data: GapCell;
    };

interface CoverageMapProps {
  cellFeatures: CellStatFeature[];
  gapCells: GapCell[];
  showGapLayer: boolean;
  showRouteMode: boolean;
  altitudeBand: AltitudeBand;
  routeRiskResult: RouteRiskResponse | null;
  userLocation?: { lat: number; lng: number } | null;
  onRequestLocation?: () => void;
  onBoundsChange: (bounds: MapBounds) => void;
  onRouteRiskResult: (result: RouteRiskResponse | null, brief?: MissionBriefResponse | null) => void;
  onExitRouteMode: () => void;
}

export function CoverageMap({
  cellFeatures,
  gapCells,
  showGapLayer,
  showRouteMode,
  altitudeBand,
  routeRiskResult,
  userLocation,
  onRequestLocation,
  onBoundsChange,
  onRouteRiskResult,
  onExitRouteMode,
}: CoverageMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const [mapInstance, setMapInstance] = useState<maplibregl.Map | null>(null);
  const [waypoints, setWaypoints] = useState<Waypoint[]>([]);
  const [tooltip, setTooltip] = useState<HoverTooltip | null>(null);
  const [pulseFactor, setPulseFactor] = useState<number>(0.7);

  const onBoundsChangeRef = useRef(onBoundsChange);
  onBoundsChangeRef.current = onBoundsChange;

  const emitBounds = useCallback((map: maplibregl.Map) => {
    const bounds = map.getBounds();
    onBoundsChangeRef.current({
      swLng: bounds.getWest(),
      swLat: bounds.getSouth(),
      neLng: bounds.getEast(),
      neLat: bounds.getNorth(),
    });
  }, []);

  // Initialize MapLibre GL map and deck.gl MapboxOverlay
  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: DARK_BASEMAP_STYLE,
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    const overlay = new MapboxOverlay({
      interleaved: false,
      layers: [],
    });

    map.addControl(overlay as unknown as maplibregl.IControl);
    overlayRef.current = overlay;

    const handleLoad = () => {
      emitBounds(map);
    };

    const handleMoveEnd = () => {
      emitBounds(map);
    };

    map.on("load", handleLoad);
    map.on("moveend", handleMoveEnd);
    setMapInstance(map);

    return () => {
      map.off("load", handleLoad);
      map.off("moveend", handleMoveEnd);
      overlay.finalize();
      overlayRef.current = null;
      setMapInstance(null);
      map.remove();
    };
  }, [emitBounds]);

  // Pulse animation for gap hexagons (disabled if user prefers reduced motion)
  useEffect(() => {
    if (!showGapLayer || gapCells.length === 0) {
      setPulseFactor(0.7);
      return;
    }

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) {
      setPulseFactor(0.8);
      return;
    }

    let frameId = 0;
    let lastUpdate = 0;

    const tick = (now: number) => {
      if (now - lastUpdate >= 60) {
        lastUpdate = now;
        const nextPulse = 0.5 + 0.5 * Math.sin((now / 1000) * 3.0);
        setPulseFactor(nextPulse);
      }
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [showGapLayer, gapCells.length]);

  const handleCellHover = useCallback((info: PickingInfo<CellStatFeature>) => {
    if (info.picked && info.object) {
      setTooltip({
        kind: "cell",
        x: info.x,
        y: info.y,
        data: info.object,
      });
      return;
    }
    setTooltip((prev) => (prev?.kind === "cell" ? null : prev));
  }, []);

  const handleGapHover = useCallback((info: PickingInfo<GapCell>) => {
    if (info.picked && info.object) {
      setTooltip({
        kind: "gap",
        x: info.x,
        y: info.y,
        data: info.object,
      });
      return;
    }
    setTooltip((prev) => (prev?.kind === "gap" ? null : prev));
  }, []);

  const layers = useMemo(() => {
    const coverageLayer = createHexagonLayer({
      features: cellFeatures,
      onHover: handleCellHover,
    });
    const gapLayer = createGapLayer({
      gapCells,
      visible: showGapLayer,
      pulseFactor,
      onHover: handleGapHover,
    });
    return [coverageLayer, gapLayer];
  }, [cellFeatures, gapCells, showGapLayer, pulseFactor, handleCellHover, handleGapHover]);

  useEffect(() => {
    if (overlayRef.current) {
      overlayRef.current.setProps({ layers });
    }
  }, [layers]);

  return (
    <div data-testid="coverage-map" className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive drone cellular coverage map"
      />

      {tooltip && (
        <div
          style={{ left: tooltip.x + 14, top: tooltip.y + 14 }}
          className="glass-panel pointer-events-none fixed z-30 min-w-[205px] rounded-lg px-3 py-2 text-xs text-slate-100"
        >
          {tooltip.kind === "cell" ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-3 border-b border-darkBorder pb-1">
                <span className="font-mono text-[11px] text-signalCyan">
                  {tooltip.data.properties.h3_index}
                </span>
                <span className="rounded bg-darkBg px-1.5 py-0.5 text-[10px] text-slate-300">
                  {tooltip.data.properties.altitude_band}m
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                <span className="text-slate-400">Mean RSRP</span>
                <span className="text-right font-mono font-semibold">
                  {tooltip.data.properties.mean_rsrp !== null
                    ? `${tooltip.data.properties.mean_rsrp.toFixed(1)} dBm`
                    : "N/A"}
                </span>
                <span className="text-slate-400">Median (P50)</span>
                <span className="text-right font-mono">
                  {tooltip.data.properties.p50_rsrp !== null
                    ? `${tooltip.data.properties.p50_rsrp.toFixed(1)} dBm`
                    : "N/A"}
                </span>
                <span className="text-slate-400">Samples</span>
                <span className="text-right font-mono">{tooltip.data.properties.count}</span>
                <span className="text-slate-400">Confidence</span>
                <span className="text-right font-mono">
                  {tooltip.data.properties.confidence !== null
                    ? `${Math.round(tooltip.data.properties.confidence * 100)}%`
                    : "N/A"}
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 border-b border-signalRed/40 pb-1">
                <span className="font-semibold text-signalRed">Coverage Gap</span>
                <span className="font-mono text-[11px] text-slate-300">
                  {tooltip.data.h3_index}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                <span className="text-slate-400">Ground (0m)</span>
                <span className="text-right font-mono text-signalGreen">
                  {tooltip.data.ground_rsrp.toFixed(1)} dBm
                </span>
                <span className="text-slate-400">At {tooltip.data.altitude_band}m</span>
                <span className="text-right font-mono text-signalRed">
                  {tooltip.data.altitude_rsrp.toFixed(1)} dBm
                </span>
                <span className="text-slate-400">Signal Drop</span>
                <span className="text-right font-mono font-semibold text-rose-300">
                  -{tooltip.data.delta_rsrp.toFixed(1)} dB
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      <RouteDrawer
        map={mapInstance}
        isActive={showRouteMode}
        altitudeBand={altitudeBand}
        waypoints={waypoints}
        onWaypointsChange={setWaypoints}
        routeRiskResult={routeRiskResult}
        onRouteRiskResult={onRouteRiskResult}
        onExitRouteMode={onExitRouteMode}
      />

      {onRequestLocation && (
        <button
          type="button"
          onClick={() => {
            onRequestLocation();
            if (mapInstance && userLocation) {
              mapInstance.flyTo({
                center: [userLocation.lng, userLocation.lat],
                zoom: 12.5,
                duration: 900,
              });
            }
          }}
          title="Center on my location"
          aria-label="Center on my location"
          className="fixed right-4 top-16 z-20 flex h-10 w-10 items-center justify-center rounded-xl border border-darkBorder bg-darkSurface/90 text-signalCyan shadow-lg backdrop-blur-md transition hover:border-signalCyan md:top-14"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-5 w-5"
          >
            <circle cx="12" cy="12" r="3" />
            <path strokeLinecap="round" d="M12 2v3m0 14v3m10-10h-3M5 12H2" />
          </svg>
        </button>
      )}
    </div>
  );
}
