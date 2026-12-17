"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import * as maplibregl from "maplibre-gl";
import QRCode from "qrcode";
import { useAuth } from "@/hooks/useAuth";
import { createDroneSession, fetchDroneLive } from "@/lib/api";
import type { AltitudeBand, CellStatFeature, DroneLiveState } from "@/types";

interface DroneSimulatorProps {
  map: maplibregl.Map | null;
  isActive: boolean;
  altitudeBand: AltitudeBand;
  cellFeatures: CellStatFeature[];
  onClose: () => void;
}

/**
 * Laptop Live Drone Tracker & Mobile QR Pairing Panel.
 * Creates a backend DroneSession, generates a scannable QR code for
 * the phone (/controller), and tracks the phone-steered drone live on the map.
 */
export function DroneSimulator({
  map,
  isActive,
  altitudeBand,
  onClose,
}: DroneSimulatorProps) {
  const { userLocation } = useAuth();
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const [session, setSession] = useState<DroneLiveState | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [controllerUrl, setControllerUrl] = useState<string>("");
  const [lanHost, setLanHost] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return (
        window.localStorage.getItem("altisignal_lan_host") ||
        process.env.NEXT_PUBLIC_LAN_HOST ||
        "192.168.1.7"
      );
    }
    return process.env.NEXT_PUBLIC_LAN_HOST || "192.168.1.7";
  });
  const [isLocalhostOrigin, setIsLocalhostOrigin] = useState(false);
  const [copied, setCopied] = useState(false);

  // Create live drone session & QR code when opened
  useEffect(() => {
    if (!isActive || !map) {
      markerRef.current?.remove();
      markerRef.current = null;
      setSession(null);
      setQrDataUrl(null);
      return;
    }

    let cancelled = false;

    const resolveStartCoords = (): Promise<{ lat: number; lng: number }> => {
      if (userLocation) {
        return Promise.resolve({ lat: userLocation.lat, lng: userLocation.lng });
      }
      if (typeof navigator !== "undefined" && "geolocation" in navigator) {
        return new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            () => {
              const center = map.getCenter();
              resolve({ lat: center.lat, lng: center.lng });
            },
            { enableHighAccuracy: true, timeout: 4000, maximumAge: 60000 }
          );
        });
      }
      const center = map.getCenter();
      return Promise.resolve({ lat: center.lat, lng: center.lng });
    };

    void (async () => {
      try {
        const coords = await resolveStartCoords();
        if (cancelled) return;
        const created = await createDroneSession(coords.lat, coords.lng, Number(altitudeBand));
        if (cancelled) return;
        setSession(created);
        map.flyTo({ center: [created.lng, created.lat], zoom: 14.2, duration: 800 });

        const el = document.createElement("div");
        el.className =
          "flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#1f4e79] bg-[#14171a] text-sky-400";
        el.innerHTML =
          '<svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2.5"/><path d="M5 5l4 4m6 0l4-4M5 19l4-4m6 0l4 4"/></svg>';

        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([created.lng, created.lat])
          .addTo(map);
        markerRef.current = marker;
      } catch {
        // Session creation failed
      }
    })();

    return () => {
      cancelled = true;
      markerRef.current?.remove();
      markerRef.current = null;
    };
  }, [isActive, map, altitudeBand, userLocation]);

  // Build reachable LAN URL & QR code (replaces localhost with Laptop LAN IP so phone can connect)
  useEffect(() => {
    if (!isActive || !session?.session_id) return;
    let cancelled = false;

    const host = window.location.hostname;
    const onLocalhost = host === "localhost" || host === "127.0.0.1";
    setIsLocalhostOrigin(onLocalhost);

    const origin = onLocalhost
      ? `${window.location.protocol}//${lanHost.trim() || "192.168.1.7"}:${window.location.port || "3000"}`
      : window.location.origin;

    const url = `${origin}/controller?session=${encodeURIComponent(
      session.session_id
    )}&pair=${encodeURIComponent(session.pair_token ?? "")}`;
    setControllerUrl(url);

    void QRCode.toDataURL(url, { width: 148, margin: 1 }).then((qr) => {
      if (!cancelled) setQrDataUrl(qr);
    });

    return () => {
      cancelled = true;
    };
  }, [isActive, session?.session_id, session?.pair_token, lanHost]);

  // Poll live telemetry from backend so mobile stick inputs move the drone on the laptop map
  useEffect(() => {
    if (!isActive || !session?.session_id) return;
    let active = true;

    const timer = window.setInterval(() => {
      void fetchDroneLive(session.session_id, session.pair_token)
        .then((next) => {
          if (!active) return;
          setSession((prev) => (prev ? { ...next, pair_token: prev.pair_token } : next));
          markerRef.current?.setLngLat([next.lng, next.lat]);
        })
        .catch(() => {});
    }, 300);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isActive, session?.session_id, session?.pair_token]);

  if (!isActive) return null;

  const statusBadge =
    session?.airspace_status === "breach"
      ? "border-[#b3261e] text-[#b3261e] dark:text-rose-300"
      : session?.airspace_status === "warning"
        ? "border-[#a15c00] text-[#a15c00] dark:text-amber-300"
        : "border-[#1a7f37] text-[#1a7f37] dark:text-emerald-300";

  return (
    <div
      data-testid="drone-simulator"
      className="glass-panel pointer-events-auto fixed bottom-24 left-1/2 z-20 w-[min(94vw,29rem)] -translate-x-1/2 rounded-[10px] p-4 md:bottom-5"
    >
      <div className="flex items-center justify-between border-b border-slate-300/40 pb-2 dark:border-[#2c323a]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider">
            Phone-Paired Drone ({session?.session_id ?? "Starting..."})
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Scan QR on mobile to steer · Laptop tracks live
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-[6px] border border-slate-300/60 px-2.5 py-1 text-xs dark:border-[#2c323a]"
        >
          Close
        </button>
      </div>

      <div className="mt-3 flex items-center gap-3">
        {qrDataUrl && (
          <Image
            src={qrDataUrl}
            alt="Scan with phone to open Mobile Drone Controller"
            width={112}
            height={112}
            unoptimized
            className="h-28 w-28 shrink-0 rounded-[6px] border border-[#cfcac0] bg-white p-1"
          />
        )}

        <div className="min-w-0 flex-1 space-y-2">
          <div className="grid grid-cols-2 gap-1.5 text-center">
            <div className="rounded-[6px] border border-slate-300/40 p-1.5 dark:border-[#2c323a]">
              <p className="font-mono text-sm font-bold">{Math.round(session?.alt_m ?? 0)}m</p>
              <p className="text-[10px] uppercase text-slate-500">Alt</p>
            </div>
            <div className="rounded-[6px] border border-slate-300/40 p-1.5 dark:border-[#2c323a]">
              <p className="font-mono text-sm font-bold">{Math.round(session?.rsrp_dbm ?? -80)} dBm</p>
              <p className="text-[10px] uppercase text-slate-500">RF</p>
            </div>
          </div>

          <div className={`rounded-[6px] border px-2 py-1 text-center text-[11px] font-semibold ${statusBadge}`}>
            {session?.airspace_status?.toUpperCase() ?? "OK"}{" "}
            {session?.zone_name ? `· ${session.zone_name}` : ""}
          </div>

          {session?.breach_alert && (
            <div
              role="alert"
              className="rounded-[6px] border border-red-500 bg-red-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 dark:text-rose-200"
            >
              {session.breach_alert}
            </div>
          )}

          {isLocalhostOrigin && (
            <div className="flex items-center gap-1.5">
              <label htmlFor="lan-ip-input" className="shrink-0 text-[10px] text-slate-500 dark:text-slate-400">
                Laptop Wi-Fi IP:
              </label>
              <input
                id="lan-ip-input"
                type="text"
                value={lanHost}
                onChange={(e) => {
                  const val = e.target.value;
                  setLanHost(val);
                  window.localStorage.setItem("altisignal_lan_host", val);
                }}
                className="min-w-0 flex-1 rounded-[5px] border border-slate-300/60 bg-white/70 px-1.5 py-0.5 font-mono text-[11px] dark:border-[#2c323a] dark:bg-[#14171a]"
              />
            </div>
          )}

          {controllerUrl && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(controllerUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="w-full rounded-[6px] border border-slate-300/60 px-2 py-1 text-[11px] font-medium dark:border-[#2c323a]"
            >
              {copied ? "Copied Controller Link" : "Copy Mobile Controller Link"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
