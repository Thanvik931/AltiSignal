"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { fetchDroneLive, sendDroneControl } from "@/lib/api";
import type { DroneLiveState } from "@/types";

interface StickVector {
  x: number;
  y: number;
}

function DualJoystick({
  label,
  sublabel,
  onChange,
}: {
  label: string;
  sublabel: string;
  onChange: (vec: StickVector) => void;
}) {
  const ringRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<StickVector>({ x: 0, y: 0 });

  const updateFromEvent = useCallback(
    (clientX: number, clientY: number) => {
      const el = ringRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const rad = rect.width / 2;
      let x = (clientX - cx) / rad;
      let y = -(clientY - cy) / rad;
      const mag = Math.hypot(x, y);
      if (mag > 1) {
        x /= mag;
        y /= mag;
      }
      const cleanX = Math.abs(x) < 0.08 ? 0 : +x.toFixed(2);
      const cleanY = Math.abs(y) < 0.08 ? 0 : +y.toFixed(2);
      const next = { x: cleanX, y: cleanY };
      setKnob(next);
      onChange(next);
    },
    [onChange]
  );

  return (
    <div className="flex select-none flex-col items-center gap-2">
      <div
        ref={ringRef}
        onPointerDown={(e) => {
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromEvent(e.clientX, e.clientY);
          e.preventDefault();
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            updateFromEvent(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            pointerIdRef.current = null;
            setKnob({ x: 0, y: 0 });
            onChange({ x: 0, y: 0 });
          }
        }}
        onPointerCancel={() => {
          pointerIdRef.current = null;
          setKnob({ x: 0, y: 0 });
          onChange({ x: 0, y: 0 });
        }}
        className="relative h-36 w-36 touch-none rounded-full border border-[#d9d5cc] bg-white shadow-inner dark:border-darkBorder dark:bg-darkSurface"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-slate-300 dark:border-slate-700"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1/2 top-2 bottom-2 w-px bg-slate-200 dark:bg-slate-800"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1/2 left-2 right-2 h-px bg-slate-200 dark:bg-slate-800"
        />
        <div
          style={{
            left: `${50 + knob.x * 32}%`,
            top: `${50 - knob.y * 32}%`,
          }}
          className="absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-signalCyan shadow-md dark:border-darkBg"
        />
      </div>
      <div className="text-center">
        <p className="font-headline text-xs font-semibold uppercase tracking-wider">{label}</p>
        <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">{sublabel}</p>
      </div>
    </div>
  );
}

function ControllerInner() {
  const params = useSearchParams();
  const sessionId = params.get("session") ?? "";
  const pairToken = params.get("pair") ?? "";

  const [drone, setDrone] = useState<DroneLiveState | null>(null);
  const [connError, setConnError] = useState<string | null>(null);
  const [toast, setToast] = useState("Left stick: Yaw & Climb · Right stick: Pitch & Roll");
  const [notifPerm, setNotifPerm] = useState<string>("default");
  const leftStickRef = useRef<StickVector>({ x: 0, y: 0 });
  const rightStickRef = useRef<StickVector>({ x: 0, y: 0 });
  const lastStatusRef = useRef<string>("ok");

  useEffect(() => {
    document.title = "Mobile Flight Deck | AltiSignal";
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPerm(Notification.permission);
    }
  }, []);

  useEffect(() => {
    if (!sessionId || !pairToken) return;
    let active = true;

    const poll = async () => {
      try {
        const state = await fetchDroneLive(sessionId, pairToken);
        if (!active) return;
        setDrone(state);
        setConnError(null);

        if (state.airspace_status !== lastStatusRef.current) {
          if (state.airspace_status === "breach") {
            if (navigator.vibrate) {
              navigator.vibrate([300, 100, 300, 100, 400]);
            }
            if (
              typeof window !== "undefined" &&
              "Notification" in window &&
              Notification.permission === "granted"
            ) {
              new Notification("AltiSignal RESTRICTED AREA BREACH", {
                body:
                  state.breach_alert ||
                  "Your drone is in a restricted area. Get it back immediately or legal action will be taken.",
              });
            }
          } else if (state.airspace_status === "warning" && navigator.vibrate) {
            navigator.vibrate([120]);
          }
          lastStatusRef.current = state.airspace_status;
        }
      } catch {
        if (active) setConnError("Connection lost or pairing link expired.");
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), 350);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [sessionId, pairToken]);

  useEffect(() => {
    if (!sessionId || !pairToken) return;
    const timer = window.setInterval(() => {
      const L = leftStickRef.current;
      const R = rightStickRef.current;
      if (L.x === 0 && L.y === 0 && R.x === 0 && R.y === 0) return;
      void sendDroneControl(sessionId, pairToken, {
        fwd: R.y,
        right: R.x,
        yaw: L.x,
        climb: L.y,
      })
        .then((next) => setDrone(next))
        .catch(() => {});
    }, 200);

    return () => window.clearInterval(timer);
  }, [sessionId, pairToken]);

  if (!sessionId || !pairToken) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f5f1] px-4 text-[#111418] dark:bg-darkBg dark:text-slate-100">
        <div className="max-w-md rounded-xl border border-[#d9d5cc] bg-white p-6 text-center dark:border-darkBorder dark:bg-darkSurface">
          <p className="font-mono text-[10px] uppercase tracking-widest text-sky-700 dark:text-signalCyan">
            GROUND CONTROL STATION
          </p>
          <h1 className="mt-1 font-headline text-xl font-bold">Mobile Drone Controller</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Open the AltiSignal Map on your laptop, start Simulated Drone Flight, and scan the QR
            code with your phone to pair this controller.
          </p>
        </div>
      </main>
    );
  }

  const altPct = Math.min(100, Math.max(0, Math.round(((drone?.alt_m ?? 0) / 120) * 100)));
  const statusBanner =
    drone?.airspace_status === "breach"
      ? "border-signalRed bg-signalRed/15 text-red-700 dark:text-rose-200"
      : drone?.airspace_status === "warning"
        ? "border-signalYellow bg-signalYellow/15 text-amber-800 dark:text-amber-200"
        : "border-signalGreen bg-signalGreen/15 text-emerald-800 dark:text-emerald-200";

  return (
    <main className="flex min-h-screen flex-col justify-between bg-[#f6f5f1] p-3.5 text-[#111418] dark:bg-darkBg dark:text-slate-100">
      <div className="space-y-2.5">
        {/* Pairing & C2 Link Header */}
        <header className="rounded-xl border border-[#d9d5cc] bg-white px-3 py-2.5 dark:border-darkBorder dark:bg-darkSurface">
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="flex items-center gap-1.5 font-semibold text-sky-700 dark:text-signalCyan">
              <span className="h-2 w-2 animate-pulse rounded-full bg-signalGreen" />
              PAIR: {sessionId}
            </span>
            <span className="rounded bg-[#f6f5f1] px-2 py-0.5 text-[10px] font-semibold uppercase dark:bg-darkBg">
              {drone?.phase ?? "SYNC"}
            </span>
          </div>
        </header>

        {/* Airspace / Breach Banner */}
        <div className={`rounded-xl border px-3.5 py-2.5 text-center ${statusBanner}`}>
          <p className="font-headline text-sm font-bold uppercase tracking-wider">
            {connError
              ? "DISCONNECTED"
              : drone?.phase === "landed"
                ? "LANDED"
                : drone?.airspace_status === "breach"
                  ? "RESTRICTED AREA BREACH"
                  : drone?.airspace_status === "warning"
                    ? "AIRSPACE / RF CAUTION"
                    : "AIRSPACE ALL CLEAR"}
          </p>
          <p className="mt-0.5 font-mono text-[11px]">
            {connError || drone?.zone_name || "Green Zone Clearance Active"}
          </p>
          {drone?.breach_alert && (
            <p
              role="alert"
              className="mt-2 rounded-lg border border-signalRed/60 bg-signalRed/20 px-2.5 py-1.5 text-xs font-semibold"
            >
              {drone.breach_alert}
            </p>
          )}
        </div>

        {/* 4-Column Tabular Telemetry Strip */}
        <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-[#d9d5cc] bg-white p-2 text-center dark:border-darkBorder dark:bg-darkSurface">
          <div className="rounded-lg bg-[#f6f5f1] p-2 dark:bg-darkBg">
            <p className="font-mono text-[9px] text-slate-500">ALT AGL</p>
            <p className="font-mono text-base font-bold tabular-nums">{Math.round(drone?.alt_m ?? 0)}m</p>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div className="h-full bg-signalCyan" style={{ width: `${altPct}%` }} />
            </div>
          </div>
          <div className="rounded-lg bg-[#f6f5f1] p-2 dark:bg-darkBg">
            <p className="font-mono text-[9px] text-slate-500">SPEED</p>
            <p className="font-mono text-base font-bold tabular-nums">{drone?.speed_mps ?? 0}</p>
            <p className="font-mono text-[9px] text-slate-400">m/s</p>
          </div>
          <div className="rounded-lg bg-[#f6f5f1] p-2 dark:bg-darkBg">
            <p className="font-mono text-[9px] text-slate-500">RSRP</p>
            <p className="font-mono text-base font-bold tabular-nums text-sky-700 dark:text-signalCyan">
              {Math.round(drone?.rsrp_dbm ?? -80)}
            </p>
            <p className="font-mono text-[9px] text-slate-400">dBm</p>
          </div>
          <div className="rounded-lg bg-[#f6f5f1] p-2 dark:bg-darkBg">
            <p className="font-mono text-[9px] text-slate-500">BATTERY</p>
            <p className="font-mono text-base font-bold tabular-nums text-emerald-700 dark:text-signalGreen">
              {Math.round(drone?.battery_pct ?? 98)}%
            </p>
            <p className="font-mono text-[9px] text-slate-400">HDG {Math.round(drone?.heading_deg ?? 0)}°</p>
          </div>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <p className="text-center font-mono text-[11px] text-slate-500 dark:text-slate-400">{toast}</p>
          {notifPerm === "default" && (
            <button
              type="button"
              onClick={() => {
                if ("Notification" in window) {
                  void Notification.requestPermission().then((p) => setNotifPerm(p));
                }
              }}
              className="rounded-md border border-[#d9d5cc] bg-white px-3 py-1 font-mono text-[11px] font-medium dark:border-darkBorder dark:bg-darkSurface"
            >
              Enable Breach Alerts
            </button>
          )}
        </div>
      </div>

      {/* Dual Touch Joysticks */}
      <div className="my-5 flex items-center justify-around gap-3">
        <DualJoystick
          label="Turn & Climb"
          sublabel="YAW / THROTTLE"
          onChange={(v) => {
            leftStickRef.current = v;
          }}
        />
        <DualJoystick
          label="Move"
          sublabel="PITCH / ROLL"
          onChange={(v) => {
            rightStickRef.current = v;
          }}
        />
      </div>

      {/* Safety Action Dock */}
      <div className="grid grid-cols-2 gap-3 pb-1">
        <button
          type="button"
          onClick={() => {
            void sendDroneControl(sessionId, pairToken, { action: "home" }).then((s) => {
              setDrone(s);
              setToast("Returning to launch home point");
            });
          }}
          className="min-h-[48px] rounded-lg border border-[#d9d5cc] bg-white font-headline text-xs font-semibold uppercase tracking-wider transition hover:border-signalCyan dark:border-darkBorder dark:bg-darkSurface"
        >
          Return Home (RTH)
        </button>
        <button
          type="button"
          onClick={() => {
            void sendDroneControl(sessionId, pairToken, { action: "land" }).then((s) => {
              setDrone(s);
              setToast("Drone landed");
            });
          }}
          className="min-h-[48px] rounded-lg bg-signalRed font-headline text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-red-600"
        >
          Land Now
        </button>
      </div>
    </main>
  );
}

export default function ControllerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-darkBg font-mono text-xs text-slate-300">
          Connecting mobile flight deck...
        </div>
      }
    >
      <ControllerInner />
    </Suspense>
  );
}
