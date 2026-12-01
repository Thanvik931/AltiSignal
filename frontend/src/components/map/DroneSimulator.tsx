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
 * Simulated Drone Flight Demo with kinematics (heading, speed, battery drain),
 * Return-to-Home (RTH), and real-time RF + altitude status.
 */
export function DroneSimulator({
  map,
  isActive,
  altitudeBand,
  cellFeatures,
  onClose,
}: DroneSimulatorProps) {
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const homeRef = useRef<{ lng: number; lat: number } | null>(null);
  const [isFlying, setIsFlying] = useState(true);
  const [pos, setPos] = useState<{ lng: number; lat: number } | null>(null);
  const [batteryPct, setBatteryPct] = useState<number>(96.0);
  const [headingDeg, setHeadingDeg] = useState<number>(0);
  const angleRef = useRef(0);

  useEffect(() => {
    if (!isActive || !map) {
      markerRef.current?.remove();
      markerRef.current = null;
      homeRef.current = null;
      setPos(null);
      return;
    }

    const center = map.getCenter();
    const initial = { lng: center.lng, lat: center.lat };
    homeRef.current = initial;
    setPos(initial);
    setBatteryPct(96.0);

    const el = document.createElement("div");
    el.className =
      "flex h-9 w-9 items-center justify-center rounded-full border-2 border-signalCyan bg-darkBg/95 text-signalCyan shadow-[0_0_18px_rgba(0,229,255,0.65)]";
    el.innerHTML =
      '<svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2.5"/><path d="M5 5l4 4m6 0l4-4M5 19l4-4m6 0l4 4"/></svg>';

    const marker = new maplibregl.Marker({ element: el })
      .setLngLat([initial.lng, initial.lat])
      .addTo(map);
    markerRef.current = marker;

    return () => {
      marker.remove();
      markerRef.current = null;
    };
  }, [isActive, map]);

  // Kinematics tick: 250ms loop with ~1.5%/min battery drain
  useEffect(() => {
    if (!isActive || !isFlying || !map || !markerRef.current) return;

    const timer = window.setInterval(() => {
      angleRef.current += 0.08;
      const c = homeRef.current ?? map.getCenter();
      const radius = 0.004;
      const nextLng = c.lng + Math.cos(angleRef.current) * radius;
      const nextLat = c.lat + Math.sin(angleRef.current) * radius * 0.75;
      const deg = Math.round(((angleRef.current * 180) / Math.PI + 90) % 360);

      markerRef.current?.setLngLat([nextLng, nextLat]);
      setPos({ lng: nextLng, lat: nextLat });
      setHeadingDeg(deg);
      setBatteryPct((b) => Math.max(5.0, +(b - 0.00625).toFixed(2)));
    }, 250);

    return () => window.clearInterval(timer);
  }, [isActive, isFlying, map]);

  function nudge(dlng: number, dlat: number, deg: number) {
    if (!pos || !markerRef.current) return;
    setIsFlying(false);
    const next = { lng: pos.lng + dlng, lat: pos.lat + dlat };
    markerRef.current.setLngLat([next.lng, next.lat]);
    setPos(next);
    setHeadingDeg(deg);
    setBatteryPct((b) => Math.max(5.0, +(b - 0.05).toFixed(2)));
    map?.panTo([next.lng, next.lat], { duration: 250 });
  }

  function returnHome() {
    if (!homeRef.current || !markerRef.current) return;
    setIsFlying(false);
    markerRef.current.setLngLat([homeRef.current.lng, homeRef.current.lat]);
    setPos(homeRef.current);
    map?.panTo([homeRef.current.lng, homeRef.current.lat], { duration: 400 });
  }

  if (!isActive || !pos) return null;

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
      className="glass-panel pointer-events-auto fixed bottom-24 left-1/2 z-20 w-[min(94vw,27rem)] -translate-x-1/2 rounded-2xl p-3.5 md:bottom-5"
    >
      <div className="flex items-center justify-between border-b border-slate-300/20 pb-2 dark:border-darkBorder">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-signalCyan" />
          <span className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-signalCyan">
            Simulated Drone ({isFlying ? "11.2 m/s" : "Hover"})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            HDG {headingDeg}° · {batteryPct.toFixed(0)}%
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-0.5 text-xs text-slate-400 hover:text-slate-100"
          >
            Close
          </button>
        </div>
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
              linkHealthy
                ? "text-emerald-600 dark:text-signalGreen"
                : "text-rose-600 dark:text-signalRed"
            }`}
          >
            {estRsrp.toFixed(0)} dBm
          </p>
        </div>
        <div className="rounded-lg bg-slate-900/10 p-2 dark:bg-darkBg/80">
          <p className="text-[10px] uppercase text-slate-500 dark:text-slate-400">Link Status</p>
          <p
            className={`font-mono text-sm font-bold ${
              linkHealthy
                ? "text-emerald-600 dark:text-signalGreen"
                : "text-rose-600 dark:text-signalRed"
            }`}
          >
            {linkHealthy ? "OK" : "WEAK"}
          </p>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setIsFlying((prev) => !prev)}
          className="min-h-[36px] flex-1 rounded-lg bg-signalCyan px-2.5 text-xs font-semibold text-darkBg hover:bg-cyan-300"
        >
          {isFlying ? "Pause" : "Orbit"}
        </button>
        <button
          type="button"
          onClick={returnHome}
          className="min-h-[36px] rounded-lg border border-slate-300/60 px-2.5 text-xs font-semibold text-slate-700 dark:border-darkBorder dark:text-slate-200"
        >
          RTH
        </button>
        <div className="flex items-center gap-1" aria-label="Manual drone steering">
          <button
            type="button"
            onClick={() => nudge(-0.002, 0, 270)}
            className="h-9 w-8 rounded-lg border border-slate-300/40 text-xs font-bold dark:border-darkBorder"
            title="Fly West"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => nudge(0, 0.002, 0)}
            className="h-9 w-8 rounded-lg border border-slate-300/40 text-xs font-bold dark:border-darkBorder"
            title="Fly North"
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => nudge(0, -0.002, 180)}
            className="h-9 w-8 rounded-lg border border-slate-300/40 text-xs font-bold dark:border-darkBorder"
            title="Fly South"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => nudge(0.002, 0, 90)}
            className="h-9 w-8 rounded-lg border border-slate-300/40 text-xs font-bold dark:border-darkBorder"
            title="Fly East"
          >
            →
          </button>
        </div>
      </div>
    </div>
  );
}
