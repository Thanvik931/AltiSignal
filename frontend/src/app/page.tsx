"use client";

import Image from "next/image";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { ThemeToggleButton } from "@/providers/ThemeProvider";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Sign In & Country-Wide Map",
    description:
      "Create an operator account with your mobile number for breach alerts, then inspect H3 cellular coverage and 29 DGCA & Military airspace rings across India.",
  },
  {
    step: "02",
    title: "Satellite View & Altitude Bands",
    description:
      "Switch between Dark, Light, and Esri World Imagery Satellite maps, scrub 0m–120m AGL, and toggle Gap View to expose hidden aerial dead zones.",
  },
  {
    step: "03",
    title: "Mission Brief & RAG Copilot",
    description:
      "Draw any flight corridor for an XGBoost link-loss + DigitalSky verdict (Go / Caution / No-Go), or query the grounded Flight Copilot for cited regulations.",
  },
  {
    step: "04",
    title: "QR-Paired Laptop Map + Mobile Controller",
    description:
      "Launch Simulator on your laptop, scan the LAN QR code from your phone to open /controller, and steer live with instant restricted-area alerts.",
  },
];

const SPEC_METRICS = [
  { label: "Altitude Stratification", value: "0m – 120m AGL", detail: "5 discrete flight bands" },
  { label: "Spatial Grid", value: "H3 Res-8", detail: "~0.737 km² across 18+ cities" },
  { label: "Propagation Engine", value: "XGBoost + 3GPP", detail: "TR 36.777 UMa-AV calibrated" },
  { label: "Airspace & Defence", value: "29 Zones Synced", detail: "DGCA rings + Military radii" },
];

export default function HomePage() {
  const { isAuthenticated, user } = useAuth();

  return (
    <div className="min-h-screen bg-[#f6f5f1] text-[#111418] transition-colors dark:bg-darkBg dark:text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#d9d5cc] bg-white/90 backdrop-blur-xl dark:border-darkBorder/80 dark:bg-[#111418]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-signalCyan/40 bg-signalCyan/10 text-signalCyan">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                  <circle cx="12" cy="12" r="2.5" />
                  <path strokeLinecap="round" d="M12 3v3m0 12v3m9-9h-3M6 12H3" />
                </svg>
              </span>
              <span className="font-headline text-lg font-bold tracking-tight">AltiSignal</span>
            </Link>
            <span className="hidden rounded border border-[#d9d5cc] bg-[#f6f5f1] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-700 dark:border-darkBorder dark:bg-darkSurface dark:text-signalCyan sm:inline-block">
              ADVISORY BETA
            </span>
          </div>

          <nav aria-label="Primary" className="flex items-center gap-2.5 sm:gap-3">
            <div className="hidden items-center gap-2 rounded-md border border-[#d9d5cc] bg-[#f6f5f1] px-2.5 py-1 font-mono text-[11px] text-slate-600 dark:border-darkBorder dark:bg-darkSurface dark:text-slate-300 md:flex">
              <span className="h-2 w-2 animate-pulse rounded-full bg-signalGreen" />
              <span>SYS OP · 29 ZONES ACTIVE</span>
            </div>

            <ThemeToggleButton />

            {isAuthenticated ? (
              <>
                <span className="hidden font-mono text-xs text-slate-600 dark:text-slate-400 sm:inline">
                  {user?.username}
                </span>
                <Link
                  href="/map"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-signalCyan px-3.5 py-2 font-headline text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-sky-600"
                >
                  Open Coverage Map
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg border border-[#d9d5cc] px-3.5 py-2 text-xs font-medium transition hover:border-signalCyan dark:border-darkBorder dark:hover:bg-darkSurface"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="rounded-lg bg-signalCyan px-3.5 py-2 font-headline text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-sky-600"
                >
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Telemetry Ticker */}
      <div className="border-b border-[#d9d5cc] bg-white px-4 py-2 font-mono text-[11px] text-slate-600 dark:border-darkBorder dark:bg-[#0d1217] dark:text-slate-400 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-signalGreen">
              <span className="h-1.5 w-1.5 rounded-full bg-signalGreen" />
              DGCA DIGITALSKY &amp; MILITARY NFZ SYNC
            </span>
            <span className="hidden text-slate-400 sm:inline">|</span>
            <span className="hidden text-sky-700 dark:text-signalCyan sm:inline">
              3GPP TR 36.777 AIRBORNE UAV MATRIX
            </span>
          </div>
          <span className="rounded border border-[#d9d5cc] bg-[#f6f5f1] px-2 py-0.5 text-[10px] dark:border-darkBorder dark:bg-darkSurface">
            PAN-INDIA · UTC+05:30 IST
          </span>
        </div>
      </div>

      <main>
        {/* Asymmetric Flight-Deck Hero */}
        <section className="relative border-b border-[#d9d5cc] py-12 dark:border-darkBorder lg:py-20">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded border border-[#d9d5cc] bg-white px-3 py-1 font-mono text-[11px] tracking-wider text-sky-700 dark:border-darkBorder dark:bg-darkSurface dark:text-signalCyan">
                <span className="h-2 w-2 rounded-full bg-signalCyan" />
                <span>ALTITUDE-AWARE 4G/5G TELEMETRY · 0m–120m AGL</span>
              </div>

              <h1 className="font-headline text-3xl font-bold leading-[1.12] tracking-tight sm:text-5xl">
                Ground signal maps lie to{" "}
                <span className="text-sky-600 dark:text-signalCyan">drone operators.</span>
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                Cellular base stations are mechanically tilted toward street traffic. A corridor
                with full bars at 0 m can drop into a dead zone at 90 m AGL. AltiSignal models true
                3D airborne RF propagation combined with DGCA DigitalSky and military restricted
                radii before takeoff.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={isAuthenticated ? "/map" : "/register"}
                  className="inline-flex items-center gap-2 rounded-lg bg-signalCyan px-5 py-3 font-headline text-xs font-semibold uppercase tracking-wider text-white shadow-sm transition hover:bg-sky-600"
                >
                  {isAuthenticated ? "Launch Flight Map" : "Create Operator Account"}
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#d9d5cc] bg-white px-5 py-3 font-mono text-xs font-medium transition hover:border-signalCyan dark:border-darkBorder dark:bg-darkSurface"
                >
                  {isAuthenticated ? "Switch Account" : "Operator Sign In"}
                </Link>
              </div>
            </div>

            {/* Framed Avionics HUD + Visual */}
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-xl border border-[#d9d5cc] bg-white shadow-sm dark:border-darkBorder dark:bg-darkSurface">
                <div className="flex items-center justify-between border-b border-[#d9d5cc] px-4 py-2.5 font-mono text-[11px] dark:border-darkBorder">
                  <span className="font-semibold">AVIONICS HUD · 3D H3 SLICE</span>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-signalGreen">
                    GREEN CORRIDOR
                  </span>
                </div>
                <Image
                  src="/images/hero-drone-rf.jpg"
                  alt="Autonomous drone hovering above a city skyline with 3D hexagonal cellular RF coverage layers"
                  width={1200}
                  height={800}
                  priority
                  className="h-auto w-full object-cover"
                />
                <div className="grid grid-cols-3 gap-2 border-t border-[#d9d5cc] p-3 font-mono text-[11px] dark:border-darkBorder">
                  <div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">ALTITUDE</p>
                    <p className="font-bold tabular-nums">90m AGL</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">MEAN RSRP</p>
                    <p className="font-bold tabular-nums text-sky-700 dark:text-signalCyan">-84 dBm</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">AIRSPACE</p>
                    <p className="font-bold text-emerald-700 dark:text-signalGreen">VERIFIED</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Card Telemetry Spec Strip */}
        <section className="border-b border-[#d9d5cc] bg-white py-8 dark:border-darkBorder dark:bg-darkSurface/50">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
            {SPEC_METRICS.map((m) => (
              <div
                key={m.label}
                className="rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] p-4 dark:border-darkBorder dark:bg-darkBg"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {m.label}
                </p>
                <p className="mt-1 font-headline text-lg font-bold tabular-nums">{m.value}</p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{m.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Propagation Paradox + How to Use */}
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid items-start gap-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="overflow-hidden rounded-xl border border-[#d9d5cc] bg-white shadow-sm dark:border-darkBorder dark:bg-darkSurface">
                <Image
                  src="/images/coverage-gap-3d.jpg"
                  alt="3D visualization showing strong green street-level cellular signal versus red dead-zone pockets at drone altitude"
                  width={1200}
                  height={800}
                  className="h-auto w-full object-cover"
                />
                <div className="border-t border-[#d9d5cc] px-4 py-3 text-xs text-slate-600 dark:border-darkBorder dark:text-slate-300">
                  <strong>Gap View:</strong> Exposes corridors where 0 m RSRP is strong (&gt; -85 dBm)
                  but 60–120 m RSRP drops by &ge; 10 dB.
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-sky-700 dark:text-signalCyan">
                Operator Quickstart
              </p>
              <h2 className="mt-1 font-headline text-2xl font-bold sm:text-3xl">
                How to Use AltiSignal
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Built as a two-screen flight console: plan routes &amp; verify airspace on your
                laptop, then steer live from your mobile phone.
              </p>

              <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
                {WORKFLOW_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-xl border border-[#d9d5cc] bg-white p-4 dark:border-darkBorder dark:bg-darkSurface"
                  >
                    <span className="font-mono text-xs font-bold text-sky-700 dark:text-signalCyan">
                      STEP {item.step}
                    </span>
                    <h3 className="mt-1 font-headline text-sm font-semibold">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#d9d5cc] bg-white px-4 py-6 text-center font-mono text-[11px] text-slate-500 dark:border-darkBorder dark:bg-darkSurface/60 dark:text-slate-400">
        AltiSignal (Advisory Beta) — Airspace zones are stored in AltiSignal&apos;s local database
        and are NOT an official live DigitalSky feed.{" "}
        <Link href="/privacy" className="underline hover:text-signalCyan">
          Privacy Policy
        </Link>
      </footer>
    </div>
  );
}
