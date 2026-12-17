"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MapboxOverlay } from "@deck.gl/mapbox";
import type { PickingInfo } from "@deck.gl/core";
import { createHexagonLayer } from "@/components/map/HexagonLayer";
import { createGapLayer } from "@/components/map/GapLayer";
import { RouteDrawer } from "@/components/map/RouteDrawer";
import { DroneSimulator } from "@/components/map/DroneSimulator";
import { useTheme } from "@/providers/ThemeProvider";
import type {
  AirspaceZoneFeature,
  AltitudeBand,
  CellStatFeature,
  GapCell,
  MapBounds,
  MissionBriefResponse,
  RouteRiskResponse,
  Waypoint,
} from "@/types";

const DARK_BASEMAP_STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
const LIGHT_BASEMAP_STYLE = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";
const SATELLITE_BASEMAP_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    "esri-world-imagery": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics",
    },
  },
  layers: [
    {
      id: "esri-world-imagery-layer",
      type: "raster",
      source: "esri-world-imagery",
    },
  ],
};
const INITIAL_CENTER: [number, number] = [78.9629, 20.5937];
const INITIAL_ZOOM = 4.6;
const ZONES_SOURCE_ID = "airspace-zones-src";
const ZONES_FILL_LAYER_ID = "airspace-zones-fill";
const ZONES_LINE_LAYER_ID = "airspace-zones-line";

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
    }
  | {
      kind: "zone";
      x: number;
      y: number;
      data: AirspaceZoneFeature["properties"];
    };

interface CoverageMapProps {
  cellFeatures: CellStatFeature[];
  gapCells: GapCell[];
  airspaceZones?: AirspaceZoneFeature[];
  basemapMode?: "auto" | "satellite";
  showGapLayer: boolean;
  showRouteMode: boolean;
  showSimulator: boolean;
  altitudeBand: AltitudeBand;
  routeRiskResult: RouteRiskResponse | null;
  flyTarget?: { lng: number; lat: number; zoom?: number } | null;
  onBoundsChange: (bounds: MapBounds) => void;
  onRouteRiskResult: (result: RouteRiskResponse | null, brief?: MissionBriefResponse | null) => void;
  onExitRouteMode: () => void;
  onCloseSimulator: () => void;
}

export function CoverageMap({
  cellFeatures,
  gapCells,
  airspaceZones = [],
  basemapMode = "auto",
  showGapLayer,
  showRouteMode,
  showSimulator,
  altitudeBand,
  routeRiskResult,
  flyTarget,
  onBoundsChange,
  onRouteRiskResult,
  onExitRouteMode,
  onCloseSimulator,
}: CoverageMapProps) {
  const { theme } = useTheme();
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

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "bottom-left");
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

  // Switch basemap dynamically between Dark, Light, and Esri Satellite modes
  useEffect(() => {
    if (!mapInstance) return;
    if (basemapMode === "satellite") {
      mapInstance.setStyle(SATELLITE_BASEMAP_STYLE);
      return;
    }
    mapInstance.setStyle(theme === "light" ? LIGHT_BASEMAP_STYLE : DARK_BASEMAP_STYLE);
  }, [mapInstance, theme, basemapMode]);

  // Render DigitalSky Red / Yellow / Notice AirspaceZone polygons and re-sync after style swaps
  useEffect(() => {
    if (!mapInstance) return;

    const geojsonData: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: airspaceZones.map((zone) => ({
        type: "Feature",
        id: zone.id,
        geometry: zone.geometry as unknown as GeoJSON.Geometry,
        properties: zone.properties,
      })),
    };

    const syncZones = () => {
      if (!mapInstance.isStyleLoaded()) return;
      const existingSource = mapInstance.getSource(ZONES_SOURCE_ID) as
        | maplibregl.GeoJSONSource
        | undefined;

      if (existingSource) {
        existingSource.setData(geojsonData);
      } else {
        mapInstance.addSource(ZONES_SOURCE_ID, {
          type: "geojson",
          data: geojsonData,
        });
      }

      if (!mapInstance.getLayer(ZONES_FILL_LAYER_ID)) {
        mapInstance.addLayer({
          id: ZONES_FILL_LAYER_ID,
          type: "fill",
          source: ZONES_SOURCE_ID,
          paint: {
            "fill-color": [
              "match",
              ["get", "zone_type"],
              "RED_NFZ",
              "#ef4444",
              "YELLOW_AUTH",
              "#f59e0b",
              "#a855f7",
            ],
            "fill-opacity": 0.14,
          },
        });
      }

      if (!mapInstance.getLayer(ZONES_LINE_LAYER_ID)) {
        mapInstance.addLayer({
          id: ZONES_LINE_LAYER_ID,
          type: "line",
          source: ZONES_SOURCE_ID,
          paint: {
            "line-color": [
              "match",
              ["get", "zone_type"],
              "RED_NFZ",
              "#ef4444",
              "YELLOW_AUTH",
              "#f59e0b",
              "#a855f7",
            ],
            "line-width": 1.5,
            "line-opacity": 0.75,
          },
        });
      }
    };

    const handleZoneMove = (e: maplibregl.MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature?.properties) return;
      const props = feature.properties as AirspaceZoneFeature["properties"];
      setTooltip((prev) => {
        if (prev && prev.kind !== "zone") return prev;
        return {
          kind: "zone",
          x: e.point.x,
          y: e.point.y,
          data: {
            name: String(props.name ?? "Airspace Zone"),
            zone_type: (props.zone_type ?? "TEMP_NOTICE") as AirspaceZoneFeature["properties"]["zone_type"],
            max_altitude_m: Number(props.max_altitude_m ?? 0),
            rule_citation: String(props.rule_citation ?? ""),
          },
        };
      });
    };

    const handleZoneLeave = () => {
      setTooltip((prev) => (prev?.kind === "zone" ? null : prev));
    };

    syncZones();
    mapInstance.on("styledata", syncZones);
    mapInstance.on("mousemove", ZONES_FILL_LAYER_ID, handleZoneMove);
    mapInstance.on("mouseleave", ZONES_FILL_LAYER_ID, handleZoneLeave);
    return () => {
      mapInstance.off("styledata", syncZones);
      mapInstance.off("mousemove", ZONES_FILL_LAYER_ID, handleZoneMove);
      mapInstance.off("mouseleave", ZONES_FILL_LAYER_ID, handleZoneLeave);
    };
  }, [mapInstance, airspaceZones]);

  // Fly to user's GPS or global search destination
  useEffect(() => {
    if (!mapInstance || !flyTarget) return;
    mapInstance.flyTo({
      center: [flyTarget.lng, flyTarget.lat],
      zoom: flyTarget.zoom ?? 12.2,
      duration: 900,
    });
  }, [mapInstance, flyTarget]);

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
          className="glass-panel pointer-events-none fixed z-30 max-w-[270px] min-w-[205px] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
        >
          {tooltip.kind === "cell" ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-3 border-b border-slate-300/50 pb-1 dark:border-darkBorder">
                <span className="font-mono text-[11px] text-cyan-700 dark:text-signalCyan">
                  {tooltip.data.properties.h3_index}
                </span>
                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700 dark:bg-darkBg dark:text-slate-300">
                  {tooltip.data.properties.altitude_band}m
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">Mean RSRP</span>
                <span className="text-right font-mono font-semibold">
                  {tooltip.data.properties.mean_rsrp !== null
                    ? `${tooltip.data.properties.mean_rsrp.toFixed(1)} dBm`
                    : "N/A"}
                </span>
                <span className="text-slate-500 dark:text-slate-400">Median (P50)</span>
                <span className="text-right font-mono">
                  {tooltip.data.properties.p50_rsrp !== null
                    ? `${tooltip.data.properties.p50_rsrp.toFixed(1)} dBm`
                    : "N/A"}
                </span>
                <span className="text-slate-500 dark:text-slate-400">Samples</span>
                <span className="text-right font-mono">{tooltip.data.properties.count}</span>
                <span className="text-slate-500 dark:text-slate-400">Confidence</span>
                <span className="text-right font-mono">
                  {tooltip.data.properties.confidence !== null
                    ? `${Math.round(tooltip.data.properties.confidence * 100)}%`
                    : "N/A"}
                </span>
              </div>
            </div>
          ) : tooltip.kind === "gap" ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 border-b border-signalRed/40 pb-1">
                <span className="font-semibold text-signalRed">Coverage Gap</span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-300">
                  {tooltip.data.h3_index}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">Ground (0m)</span>
                <span className="text-right font-mono text-emerald-700 dark:text-signalGreen">
                  {tooltip.data.ground_rsrp.toFixed(1)} dBm
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  At {tooltip.data.altitude_band}m
                </span>
                <span className="text-right font-mono text-signalRed">
                  {tooltip.data.altitude_rsrp.toFixed(1)} dBm
                </span>
                <span className="text-slate-500 dark:text-slate-400">Signal Drop</span>
                <span className="text-right font-mono font-semibold text-rose-600 dark:text-rose-300">
                  -{tooltip.data.delta_rsrp.toFixed(1)} dB
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 border-b border-slate-300/50 pb-1 dark:border-darkBorder">
                <span
                  className={`font-semibold ${
                    tooltip.data.zone_type === "RED_NFZ"
                      ? "text-red-600 dark:text-red-400"
                      : tooltip.data.zone_type === "YELLOW_AUTH"
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-purple-600 dark:text-purple-400"
                  }`}
                >
                  {tooltip.data.zone_type === "RED_NFZ"
                    ? "DigitalSky Red Zone"
                    : tooltip.data.zone_type === "YELLOW_AUTH"
                      ? "DigitalSky Yellow Zone"
                      : "Temporary Notice"}
                </span>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-300">
                  Max {tooltip.data.max_altitude_m}m
                </span>
              </div>
              <p className="text-[11px] font-medium">{tooltip.data.name}</p>
              {tooltip.data.rule_citation && (
                <p className="text-[10px] leading-snug text-slate-600 dark:text-slate-400">
                  {tooltip.data.rule_citation}
                </p>
              )}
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

      <DroneSimulator
        map={mapInstance}
        isActive={showSimulator}
        altitudeBand={altitudeBand}
        cellFeatures={cellFeatures}
        onClose={onCloseSimulator}
      />
    </div>
  );
}
