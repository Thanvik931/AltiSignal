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
  onChange,
}: {
  label: string;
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
    <div className="flex flex-col items-center gap-2 select-none">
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
        className="relative h-36 w-36 touch-none rounded-full border border-slate-300 bg-slate-200/70 dark:border-[#2c323a] dark:bg-[#1b1f23]"
      >
        <div
          style={{
            left: `${50 + knob.x * 32}%`,
            top: `${50 - knob.y * 32}%`,
          }}
          className="absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#1f4e79] bg-[#1f4e79] dark:border-sky-500 dark:bg-sky-600"
        />
      </div>
      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
        {label}
      </span>
    </div>
  );
}

function ControllerInner() {
  const params = useSearchParams();
  const sessionId = params.get("session") ?? "";
  const pairToken = params.get("pair") ?? "";

  const [drone, setDrone] = useState<DroneLiveState | null>(null);
  const [connError, setConnError] = useState<string | null>(null);
  const [toast, setToast] = useState("Left stick: turn & climb. Right stick: move.");
  const leftStickRef = useRef<StickVector>({ x: 0, y: 0 });
  const rightStickRef = useRef<StickVector>({ x: 0, y: 0 });
  const lastStatusRef = useRef<string>("ok");

  useEffect(() => {
    document.title = "Mobile Drone Controller | AltiSignal";
  }, []);

  // Poll live drone telemetry from backend at ~3 Hz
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
            if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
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

  // Send stick vectors at ~5 Hz while non-zero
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
      <main className="flex min-h-screen items-center justify-center bg-[#f4f2ee] px-4 text-[#1b1f24] dark:bg-[#14171a] dark:text-slate-100">
        <div className="max-w-md rounded-[10px] border border-[#cfcac0] bg-[#faf9f6] p-6 text-center dark:border-[#2c323a] dark:bg-[#1b1f23]">
          <h1 className="text-lg font-bold">Mobile Drone Controller</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Open the AltiSignal Map on your laptop, start Simulated Drone Flight, and scan the QR
            code with your phone to pair this controller.
          </p>
        </div>
      </main>
    );
  }

  const statusColor =
    drone?.airspace_status === "breach"
      ? "border-[#b3261e] bg-[#b3261e]/15 text-[#b3261e] dark:text-rose-300"
      : drone?.airspace_status === "warning"
        ? "border-[#a15c00] bg-[#a15c00]/15 text-[#a15c00] dark:text-amber-300"
        : "border-[#1a7f37] bg-[#1a7f37]/15 text-[#1a7f37] dark:text-emerald-300";

  return (
    <main className="flex min-h-screen flex-col justify-between bg-[#f4f2ee] p-4 text-[#1b1f24] dark:bg-[#14171a] dark:text-slate-100">
      {/* Status Banner */}
      <div className="space-y-3">
        <div className={`rounded-[10px] border px-4 py-3 text-center ${statusColor}`}>
          <p className="text-base font-bold uppercase tracking-wide">
            {connError
              ? "Disconnected"
              : drone?.phase === "landed"
                ? "Landed"
                : drone?.airspace_status === "breach"
                  ? "BREACH"
                  : drone?.airspace_status === "warning"
                    ? "WARNING"
                    : "ALL CLEAR"}
          </p>
          <p className="mt-0.5 text-xs">
            {connError || drone?.zone_name || `Paired to ${sessionId}`}
          </p>
          {drone?.breach_alert && (
            <p
              role="alert"
              className="mt-2 rounded-[6px] border border-red-500/60 bg-red-500/15 px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:text-rose-200"
            >
              {drone.breach_alert}
            </p>
          )}
        </div>

        {/* Telemetry Strip */}
        <div className="grid grid-cols-4 gap-2 rounded-[10px] border border-[#cfcac0] bg-[#faf9f6] p-3 text-center dark:border-[#2c323a] dark:bg-[#1b1f23]">
          <div>
            <p className="font-mono text-base font-bold">{Math.round(drone?.alt_m ?? 0)}m</p>
            <p className="text-[10px] uppercase text-slate-500">Alt</p>
          </div>
          <div>
            <p className="font-mono text-base font-bold">{drone?.speed_mps ?? 0}</p>
            <p className="text-[10px] uppercase text-slate-500">m/s</p>
          </div>
          <div>
            <p className="font-mono text-base font-bold">{Math.round(drone?.rsrp_dbm ?? -80)}</p>
            <p className="text-[10px] uppercase text-slate-500">RSRP</p>
          </div>
          <div>
            <p className="font-mono text-base font-bold">{Math.round(drone?.battery_pct ?? 98)}%</p>
            <p className="text-[10px] uppercase text-slate-500">Bat</p>
          </div>
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">{toast}</p>
      </div>

      {/* Dual Touch Joysticks */}
      <div className="my-6 flex items-center justify-around gap-4">
        <DualJoystick
          label="Turn & Climb"
          onChange={(v) => {
            leftStickRef.current = v;
          }}
        />
        <DualJoystick
          label="Move"
          onChange={(v) => {
            rightStickRef.current = v;
          }}
        />
      </div>

      {/* Return Home & Land */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            void sendDroneControl(sessionId, pairToken, { action: "home" }).then((s) => {
              setDrone(s);
              setToast("Returning to launch home point");
            });
          }}
          className="min-h-[46px] rounded-[6px] border border-[#cfcac0] bg-[#faf9f6] text-sm font-semibold dark:border-[#2c323a] dark:bg-[#1b1f23]"
        >
          Return Home
        </button>
        <button
          type="button"
          onClick={() => {
            void sendDroneControl(sessionId, pairToken, { action: "land" }).then((s) => {
              setDrone(s);
              setToast("Drone landed");
            });
          }}
          className="min-h-[46px] rounded-[6px] border border-[#b3261e] bg-[#b3261e] text-sm font-semibold text-white"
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
        <div className="flex min-h-screen items-center justify-center bg-[#14171a] text-sm text-slate-300">
          Connecting mobile controller...
        </div>
      }
    >
      <ControllerInner />
    </Suspense>
  );
}
