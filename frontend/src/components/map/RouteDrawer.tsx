"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSON } from "geojson";
import { useMissionBrief } from "@/hooks/useRouteRisk";
import type {
  AltitudeBand,
  MissionBriefResponse,
  RouteRiskResponse,
  Waypoint,
} from "@/types";

const ROUTE_SOURCE_ID = "altisignal-route-source";
const ROUTE_CASING_LAYER_ID = "altisignal-route-casing";
const ROUTE_LINE_LAYER_ID = "altisignal-route-line";

interface RouteDrawerProps {
  map: maplibregl.Map | null;
  isActive: boolean;
  altitudeBand: AltitudeBand;
  waypoints: Waypoint[];
  onWaypointsChange: (next: Waypoint[]) => void;
  routeRiskResult: RouteRiskResponse | null;
  onRouteRiskResult: (result: RouteRiskResponse | null, brief?: MissionBriefResponse | null) => void;
  onExitRouteMode?: () => void;
}

function buildRouteGeoJson(
  waypoints: Waypoint[],
  routeRiskResult: RouteRiskResponse | null
): GeoJSON {
  if (routeRiskResult && routeRiskResult.segments.length > 0) {
    return {
      type: "FeatureCollection",
      features: routeRiskResult.segments.map((segment) => ({
        type: "Feature",
        properties: {
          segment_index: segment.segment_index,
          risk_level: segment.risk_level,
          is_worst: segment.segment_index === routeRiskResult.worst_segment_index,
        },
        geometry: {
          type: "LineString",
          coordinates: [
            [segment.start_lon, segment.start_lat],
            [segment.end_lon, segment.end_lat],
          ],
        },
      })),
    };
  }

  if (waypoints.length >= 2) {
    return {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {
            risk_level: "DRAFT",
            is_worst: false,
          },
          geometry: {
            type: "LineString",
            coordinates: waypoints.map((wp) => [wp.lng, wp.lat]),
          },
        },
      ],
    };
  }

  return {
    type: "FeatureCollection",
    features: [],
  };
}

function createWaypointElement(index: number): HTMLDivElement {
  const el = document.createElement("div");
  el.className =
    "flex h-6 w-6 items-center justify-center rounded-full border-2 border-signalCyan bg-darkBg text-[11px] font-bold text-signalCyan shadow-lg";
  el.textContent = String(index + 1);
  el.setAttribute("aria-label", `Waypoint ${index + 1}`);
  return el;
}

export function RouteDrawer({
  map,
  isActive,
  altitudeBand,
  waypoints,
  onWaypointsChange,
  routeRiskResult,
  onRouteRiskResult,
  onExitRouteMode,
}: RouteDrawerProps) {
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const waypointsRef = useRef<Waypoint[]>(waypoints);
  waypointsRef.current = waypoints;

  const { mutate, isPending, error, reset } = useMissionBrief();

  // Handle map clicks when route drawing mode is active
  useEffect(() => {
    if (!map) {
      return;
    }

    const canvas = map.getCanvas();
    canvas.style.cursor = isActive ? "crosshair" : "";

    if (!isActive) {
      return;
    }

    const handleMapClick = (event: maplibregl.MapMouseEvent) => {
      const nextWaypoint: Waypoint = {
        lng: Number(event.lngLat.lng.toFixed(6)),
        lat: Number(event.lngLat.lat.toFixed(6)),
      };
      onRouteRiskResult(null);
      reset();
      onWaypointsChange([...waypointsRef.current, nextWaypoint]);
    };

    map.on("click", handleMapClick);

    return () => {
      canvas.style.cursor = "";
      map.off("click", handleMapClick);
    };
  }, [map, isActive, onWaypointsChange, onRouteRiskResult, reset]);

  // Render numbered waypoint markers
  useEffect(() => {
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    if (!map) {
      return;
    }

    markersRef.current = waypoints.map((wp, idx) =>
      new maplibregl.Marker({
        element: createWaypointElement(idx),
        anchor: "center",
      })
        .setLngLat([wp.lng, wp.lat])
        .addTo(map)
    );

    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
    };
  }, [map, waypoints]);

  // Sync GeoJSON route source and risk-colored line layers
  useEffect(() => {
    if (!map) {
      return;
    }

    const geoJsonData = buildRouteGeoJson(waypoints, routeRiskResult);

    const syncRouteLayers = () => {
      if (!map.isStyleLoaded()) {
        return;
      }

      const existingSource = map.getSource(ROUTE_SOURCE_ID) as
        | maplibregl.GeoJSONSource
        | undefined;

      if (existingSource) {
        existingSource.setData(geoJsonData);
        return;
      }

      map.addSource(ROUTE_SOURCE_ID, {
        type: "geojson",
        data: geoJsonData,
      });

      map.addLayer({
        id: ROUTE_CASING_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#0A0E14",
          "line-width": ["case", ["boolean", ["get", "is_worst"], false], 9, 7],
          "line-opacity": 0.75,
        },
      });

      map.addLayer({
        id: ROUTE_LINE_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": [
            "match",
            ["get", "risk_level"],
            "LOW",
            "#00E676",
            "MEDIUM",
            "#FFD600",
            "HIGH",
            "#FF1744",
            "UNKNOWN",
            "#94A3B8",
            "#00E5FF",
          ],
          "line-width": ["case", ["boolean", ["get", "is_worst"], false], 5.5, 4],
          "line-opacity": 0.95,
        },
      });
    };

    if (map.isStyleLoaded()) {
      syncRouteLayers();
    } else {
      map.once("load", syncRouteLayers);
    }

    map.on("styledata", syncRouteLayers);

    return () => {
      map.off("styledata", syncRouteLayers);
    };
  }, [map, waypoints, routeRiskResult]);

  function handleUndo() {
    if (waypoints.length === 0) {
      return;
    }
    onRouteRiskResult(null);
    reset();
    onWaypointsChange(waypoints.slice(0, -1));
  }

  function handleClear() {
    onRouteRiskResult(null);
    reset();
    onWaypointsChange([]);
  }

  function handleAnalyzeRoute() {
    if (waypoints.length < 2) {
      return;
    }
    mutate(
      {
        route: {
          type: "LineString",
          coordinates: waypoints.map((wp) => [wp.lng, wp.lat]),
        },
        altitudeBand,
      },
      {
        onSuccess: (brief) => {
          onRouteRiskResult(brief.rf_risk, brief);
        },
      }
    );
  }

  if (!isActive && waypoints.length === 0) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Route risk drawing controls"
      className="pointer-events-auto fixed bottom-5 left-1/2 z-20 flex w-[min(94vw,42rem)] -translate-x-1/2 flex-col gap-2"
    >
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-signalRed/50 bg-darkSurface/95 px-3 py-2 text-xs text-rose-200 shadow-lg"
        >
          Route risk analysis failed: {error.message}
        </div>
      )}

      <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex h-2.5 w-2.5 rounded-full ${
              isActive ? "animate-pulse bg-signalCyan" : "bg-slate-500"
            }`}
          />
          <div className="text-xs">
            <p className="font-medium text-slate-100">
              {waypoints.length < 2
                ? "Click map to place at least 2 waypoints"
                : `${waypoints.length} waypoints · ${altitudeBand}m band`}
            </p>
            <p className="text-[11px] text-slate-400">
              {isActive
                ? "Drawing mode active"
                : "Route plotted on map"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={waypoints.length === 0 || isPending}
            className="min-h-[34px] rounded-lg border border-darkBorder bg-darkBg/80 px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={waypoints.length === 0 || isPending}
            className="min-h-[34px] rounded-lg border border-darkBorder bg-darkBg/80 px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-signalRed/60 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={handleAnalyzeRoute}
            disabled={waypoints.length < 2 || isPending}
            className="flex min-h-[34px] items-center gap-1.5 rounded-lg bg-signalCyan px-3 text-xs font-semibold text-darkBg transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isPending && (
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-darkBg/30 border-t-darkBg"
              />
            )}
            <span>{isPending ? "Analyzing..." : "Analyze Route"}</span>
          </button>
          {isActive && onExitRouteMode && (
            <button
              type="button"
              onClick={onExitRouteMode}
              className="min-h-[34px] rounded-lg border border-darkBorder px-2.5 text-xs font-medium text-slate-300 transition-colors hover:bg-darkBorder/50"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
