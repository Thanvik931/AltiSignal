"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import type { AltitudeBand, CellStatFeature } from "@/types";

interface DroneSimulatorProps {
  map: maplibregl.Map | null;
  isActive: boolean;
  altitudeBand: AltitudeBand;
  cellFeatures: CellStatFeature[];
  onClose: () => void;
}

/**
 * Simulated Drone Flight Demo (controllable from desktop or mobile).
 * Flies a virtual UAV marker anywhere on the globe, sampling nearby
 * H3 cell RSRP or 3GPP path-loss physics in real time.
 */
export function DroneSimulator({
  map,
  isActive,
  altitudeBand,
  cellFeatures,
  onClose,
}: DroneSimulatorProps) {
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const [isFlying, setIsFlying] = useState(true);
  const [pos, setPos] = useState<{ lng: number; lat: number } | null>(null);
  const angleRef = useRef(0);

  // Initialize drone at current map center when activated
  useEffect(() => {
    if (!isActive || !map) {
      markerRef.current?.remove();
      markerRef.current = null;
      setPos(null);
      return;
    }

    const center = map.getCenter();
    const initial = { lng: center.lng, lat: center.lat };
    setPos(initial);

    const el = document.createElement("div");
    el.className =
      "flex h-9 w-9 items-center justify-center rounded-full border-2 border-signalCyan bg-darkBg/95 text-signalCyan shadow-[0_0_18px_rgba(0,229,255,0.65)]";
    el.innerHTML =
      '<svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2.5"/><path d="M5 5l4 4m6 0l4-4M5 19l4-4m6 0l4 4"/></svg>';

    const marker = new maplibregl.Marker({ element: el }).setLngLat([initial.lng, initial.lat]).addTo(map);
    markerRef.current = marker;

    return () => {
      marker.remove();
      markerRef.current = null;
    };
  }, [isActive, map]);

  // Orbit flight loop when isFlying=true
  useEffect(() => {
    if (!isActive || !isFlying || !map || !markerRef.current) return;

    const timer = window.setInterval(() => {
      angleRef.current += 0.08;
      const c = map.getCenter();
      const radius = 0.004;
      const nextLng = c.lng + Math.cos(angleRef.current) * radius;
      const nextLat = c.lat + Math.sin(angleRef.current) * radius * 0.75;
      markerRef.current?.setLngLat([nextLng, nextLat]);
      setPos({ lng: nextLng, lat: nextLat });
    }, 250);

    return () => window.clearInterval(timer);
  }, [isActive, isFlying, map]);

  function nudge(dlng: number, dlat: number) {
    if (!pos || !markerRef.current) return;
    setIsFlying(false);
    const next = { lng: pos.lng + dlng, lat: pos.lat + dlat };
    markerRef.current.setLngLat([next.lng, next.lat]);
    setPos(next);
    map?.panTo([next.lng, next.lat], { duration: 250 });
  }

  if (!isActive || !pos) return null;

  // Find nearest mapped cell RSRP or estimate from altitude
  let estRsrp = -78 - (Number(altitudeBand) / 120) * 28;
  if (cellFeatures.length > 0) {
    let bestDist = Infinity;
    for (const f of cellFeatures) {
      if (!f.geometry || f.properties.mean_rsrp === null) continue;
      const [cx, cy] = f.geometry.coordinates;
      const d = Math.hypot(cx - pos.lng, cy - pos.lat);
      if (d < bestDist) {
        bestDist = d;
        estRsrp = f.properties.mean_rsrp;
      }
    }
  }

  const linkHealthy = estRsrp > -105;

  return (
    <div
      data-testid="drone-simulator"
      className="glass-panel pointer-events-auto fixed bottom-24 left-1/2 z-20 w-[min(92vw,26rem)] -translate-x-1/2 rounded-2xl p-3.5 md:bottom-5"
    >
      <div className="flex items-center justify-between border-b border-slate-300/20 pb-2 dark:border-darkBorder">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-signalCyan" />
          <span className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-signalCyan">
            Simulated Drone Flight
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md px-2 py-0.5 text-xs text-slate-400 hover:text-slate-100"
        >
          Close
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-slate-900/10 p-2 dark:bg-darkBg/80">
          <p className="text-[10px] uppercase text-slate-500 dark:text-slate-400">Altitude</p>
          <p className="font-mono text-sm font-bold text-cyan-600 dark:text-signalCyan">
            {altitudeBand}m
          </p>
        </div>
        <div className="rounded-lg bg-slate-900/10 p-2 dark:bg-darkBg/80">
          <p className="text-[10px] uppercase text-slate-500 dark:text-slate-400">Est. RSRP</p>
          <p
            className={`font-mono text-sm font-bold ${
              linkHealthy ? "text-emerald-600 dark:text-signalGreen" : "text-rose-600 dark:text-signalRed"
            }`}
          >
            {estRsrp.toFixed(0)} dBm
          </p>
        </div>
        <div className="rounded-lg bg-slate-900/10 p-2 dark:bg-darkBg/80">
          <p className="text-[10px] uppercase text-slate-500 dark:text-slate-400">Link</p>
          <p
            className={`font-mono text-sm font-bold ${
              linkHealthy ? "text-emerald-600 dark:text-signalGreen" : "text-rose-600 dark:text-signalRed"
            }`}
          >
            {linkHealthy ? "STRONG" : "WEAK"}
          </p>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsFlying((prev) => !prev)}
          className="min-h-[36px] flex-1 rounded-lg bg-signalCyan px-3 text-xs font-semibold text-darkBg hover:bg-cyan-300"
        >
          {isFlying ? "Pause Auto-Orbit" : "Resume Auto-Orbit"}
        </button>
        <div className="flex items-center gap-1" aria-label="Manual drone steering">
          <button
            type="button"
            onClick={() => nudge(-0.002, 0)}
            className="h-9 w-9 rounded-lg border border-slate-300/40 text-xs font-bold dark:border-darkBorder"
            title="Fly West"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => nudge(0, 0.002)}
            className="h-9 w-9 rounded-lg border border-slate-300/40 text-xs font-bold dark:border-darkBorder"
            title="Fly North"
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => nudge(0, -0.002)}
            className="h-9 w-9 rounded-lg border border-slate-300/40 text-xs font-bold dark:border-darkBorder"
            title="Fly South"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => nudge(0.002, 0)}
            className="h-9 w-9 rounded-lg border border-slate-300/40 text-xs font-bold dark:border-darkBorder"
            title="Fly East"
          >
            →
          </button>
        </div>
      </div>
    </div>
  );
}
