"use client";

import React from "react";
import Link from "next/link";
import { ThemeToggleButton } from "@/providers/ThemeProvider";

interface AuthShellProps {
  mode: "login" | "register";
  children: React.ReactNode;
}

export function AuthShell({ mode, children }: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f6f5f1] text-[#111418] transition-colors dark:bg-darkBg dark:text-slate-100">
      {/* Top Flight-Deck Bar */}
      <header className="sticky top-0 z-40 border-b border-[#d9d5cc] bg-white/85 backdrop-blur-xl dark:border-darkBorder/80 dark:bg-darkSurface/85">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-signalCyan/40 bg-signalCyan/10 text-signalCyan">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                  <circle cx="12" cy="12" r="2.5" />
                  <path strokeLinecap="round" d="M12 3v3m0 12v3m9-9h-3M6 12H3" />
                </svg>
              </span>
              <span className="font-headline text-sm font-bold tracking-wider uppercase">
                AltiSignal
              </span>
            </Link>
            <span className="hidden rounded border border-[#d9d5cc] bg-[#f6f5f1] px-1.5 py-0.5 font-mono text-[10px] tracking-widest text-slate-600 dark:border-darkBorder dark:bg-darkBg dark:text-slate-400 sm:inline-block">
              AVIONICS &amp; RF
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] text-emerald-700 dark:text-signalGreen sm:flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-signalGreen" />
              <span>DGCA DIGITALSKY SYNCED</span>
            </div>
            <ThemeToggleButton />
          </div>
        </div>
      </header>

      {/* Split Console */}
      <main className="grid flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Left 45% Flight-Deck Brief */}
        <section className="relative hidden flex-col justify-between overflow-hidden border-r border-[#d9d5cc] bg-white p-8 dark:border-darkBorder dark:bg-darkSurface lg:col-span-5 lg:flex xl:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage:
                "linear-gradient(#0ea5e9 1px, transparent 1px), linear-gradient(90deg, #0ea5e9 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />

          <div className="relative z-10 space-y-6">
            <div className="inline-flex items-center gap-2 rounded border border-[#d9d5cc] bg-[#f6f5f1] px-2.5 py-1 font-mono text-[10px] tracking-wider text-slate-600 uppercase dark:border-darkBorder dark:bg-darkBg dark:text-slate-300">
              <span className="h-2 w-2 rounded-full bg-signalGreen" />
              <span>UAS-OPERATOR GATEWAY · PAN-INDIA</span>
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[11px] font-medium tracking-widest text-sky-700 uppercase dark:text-signalCyan">
                3D Cellular Propagation &amp; Airspace Interlock
              </p>
              <h2 className="font-headline text-2xl font-bold leading-tight tracking-tight xl:text-3xl">
                Pre-Flight RF Intelligence Before Every Takeoff
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Verify 0m–120m AGL cellular reliability, inspect DGCA DigitalSky &amp; Military
                restricted radii, and pair your mobile field controller in seconds.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] p-3.5 dark:border-darkBorder dark:bg-darkBg/80">
                <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  <span>SPATIAL GRID</span>
                  <span className="font-semibold text-emerald-700 dark:text-signalGreen">H3 RES-8</span>
                </div>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                  0.737 <span className="text-[10px] font-normal text-slate-500">km²/HEX</span>
                </p>
              </div>
              <div className="rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] p-3.5 dark:border-darkBorder dark:bg-darkBg/80">
                <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  <span>AIRSPACE RINGS</span>
                  <span className="font-semibold text-sky-700 dark:text-signalCyan">SYNCED</span>
                </div>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                  29 <span className="text-[10px] font-normal text-slate-500">ZONES</span>
                </p>
              </div>
              <div className="rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] p-3.5 dark:border-darkBorder dark:bg-darkBg/80">
                <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  <span>BREACH RELAY</span>
                  <span className="font-semibold text-rose-600 dark:text-signalRed">ACTIVE</span>
                </div>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                  &lt;2.0s <span className="text-[10px] font-normal text-slate-500">ALERT</span>
                </p>
              </div>
              <div className="rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] p-3.5 dark:border-darkBorder dark:bg-darkBg/80">
                <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  <span>ALTITUDE BANDS</span>
                  <span className="font-semibold text-amber-600 dark:text-signalYellow">3GPP</span>
                </div>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                  0–120m <span className="text-[10px] font-normal text-slate-500">AGL</span>
                </p>
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-8 border-t border-[#d9d5cc] pt-4 dark:border-darkBorder">
            <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-slate-500 dark:text-slate-400">
              <span>SYSTEM TELEMETRY</span>
              <span>IST (UTC+05:30)</span>
            </div>
            <div className="space-y-1.5 rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] p-3 font-mono text-[11px] dark:border-darkBorder dark:bg-darkBg">
              <div className="flex items-center justify-between">
                <span>
                  <span className="text-sky-700 dark:text-signalCyan">[AUTH]</span> HttpOnly JWT + CSRF Cookies
                </span>
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-signalGreen">
                  ENFORCED
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>
                  <span className="text-sky-700 dark:text-signalCyan">[RF]</span> 3GPP TR 36.777 + XGBoost
                </span>
                <span className="text-[10px] font-semibold">18+ CITIES</span>
              </div>
              <div className="flex items-center justify-between">
                <span>
                  <span className="text-sky-700 dark:text-signalCyan">[NFZ]</span> Military Perimeter Alerts
                </span>
                <span className="text-[10px] font-semibold text-amber-700 dark:text-signalYellow">
                  SMS READY
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Right 55% Credential Form */}
        <section className="flex items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7">
          <div className="w-full max-w-md rounded-xl border border-[#d9d5cc] bg-white p-7 shadow-sm dark:border-darkBorder dark:bg-darkSurface sm:p-8">
            <div className="mb-6 grid grid-cols-2 rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] p-1 text-xs font-medium dark:border-darkBorder dark:bg-darkBg">
              <Link
                href="/login"
                className={`rounded-md py-2 text-center transition-colors ${
                  mode === "login"
                    ? "bg-white font-semibold text-[#111418] shadow-sm dark:bg-darkSurface dark:text-white"
                    : "text-slate-600 hover:text-[#111418] dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className={`rounded-md py-2 text-center transition-colors ${
                  mode === "register"
                    ? "bg-white font-semibold text-[#111418] shadow-sm dark:bg-darkSurface dark:text-white"
                    : "text-slate-600 hover:text-[#111418] dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Create Account
              </Link>
            </div>
            {children}
          </div>
        </section>
      </main>
    </div>
  );
}
