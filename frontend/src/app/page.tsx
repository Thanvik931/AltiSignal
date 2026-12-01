"use client";

import Image from "next/image";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { ThemeToggleButton } from "@/providers/ThemeProvider";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Sign In & Open Country-Wide Map",
    description:
      "Create an operator account, allow GPS location if desired, and explore H3 cellular coverage plus DGCA DigitalSky Red/Yellow airport rings across major Indian cities.",
  },
  {
    step: "02",
    title: "Switch Satellite View & Altitude Bands",
    description:
      "Toggle Dark, Light, or Esri World Imagery Satellite in the top bar, slide between 0m and 120m AGL, and enable Gap View to expose aerial dead zones.",
  },
  {
    step: "03",
    title: "Plan Flight Route & Ask Copilot",
    description:
      "Draw waypoints on the map for an XGBoost RF link-loss + DigitalSky airspace verdict, or open Copilot for grounded DGCA & 3GPP guidance.",
  },
  {
    step: "04",
    title: "Pair Laptop Map with Mobile Controller",
    description:
      "Start Simulator on your laptop, scan the QR code with your phone to open /controller, and pilot the drone from mobile while watching live telemetry on the laptop map.",
  },
];

export default function HomePage() {
  const { isAuthenticated, user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-darkBg dark:text-slate-100">
      {/* Top navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-darkBorder/80 dark:bg-darkBg/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:border-signalCyan/40 dark:bg-signalCyan/10 dark:text-signalCyan">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-5 w-5"
              >
                <circle cx="12" cy="12" r="2.5" />
                <path
                  strokeLinecap="round"
                  d="M12 3v3m0 12v3m9-9h-3M6 12H3m14.364-6.364-2.121 2.121M8.757 15.243l-2.121 2.121m10.728 0-2.121-2.121M8.757 8.757 6.636 6.636"
                />
              </svg>
            </span>
            <span className="text-xl font-bold tracking-tight text-cyan-600 dark:text-signalCyan">
              AltiSignal
            </span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Main navigation">
            <ThemeToggleButton />
            {isAuthenticated ? (
              <>
                <span className="hidden text-xs text-slate-400 sm:inline">
                  Signed in as <strong className="text-slate-200">{user?.username}</strong>
                </span>
                <Link
                  href="/map"
                  className="rounded-lg bg-signalCyan px-4 py-2 text-sm font-semibold text-darkBg transition hover:bg-cyan-300"
                >
                  Open Coverage Map
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg border border-darkBorder px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-signalCyan/60 hover:text-signalCyan"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="rounded-lg bg-signalCyan px-4 py-2 text-sm font-semibold text-darkBg transition hover:bg-cyan-300"
                >
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Hero section */}
      <main>
        <section className="relative overflow-hidden border-b border-darkBorder/70">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(0,229,255,0.12),transparent_55%)]"
          />
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:py-20">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-signalCyan/30 bg-signalCyan/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-signalCyan">
                Altitude-Aware 4G / 5G Telemetry
              </span>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
                Ground signal maps lie to{" "}
                <span className="text-cyan-700 dark:text-signalCyan">drone operators.</span>
              </h1>
              <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
                Cellular towers are tilted toward the ground. A corridor with full bars on your
                phone at 0 m can drop into a dead zone at 90 m AGL. AltiSignal crowdsources real
                altitude-tagged RF measurements and predicts link-loss risk before takeoff.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={isAuthenticated ? "/map" : "/register"}
                  className="rounded-xl bg-signalCyan px-6 py-3 text-sm font-bold text-darkBg shadow-lg shadow-signalCyan/20 transition hover:bg-cyan-300"
                >
                  {isAuthenticated ? "Launch Interactive Map" : "Get Started Free"}
                </Link>
                <Link
                  href="/login"
                  className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition hover:border-signalCyan/60 dark:border-darkBorder dark:bg-darkSurface dark:text-slate-200"
                >
                  {isAuthenticated ? "Switch Account" : "Operator Sign In"}
                </Link>
              </div>

              <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-darkBorder/80 pt-6">
                <div>
                  <dt className="text-xs text-slate-400">Altitude Bands</dt>
                  <dd className="mt-1 font-mono text-lg font-bold text-signalGreen">0m – 120m</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Spatial Grid</dt>
                  <dd className="mt-1 font-mono text-lg font-bold text-signalCyan">H3 Res-8</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Risk Model</dt>
                  <dd className="mt-1 font-mono text-lg font-bold text-signalYellow">XGBoost</dd>
                </div>
              </dl>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-darkBorder bg-darkSurface shadow-2xl">
              <Image
                src="/images/hero-drone-rf.jpg"
                alt="Autonomous drone hovering above a city skyline with 3D hexagonal cellular RF coverage layers"
                width={1200}
                height={800}
                priority
                className="h-auto w-full object-cover"
              />
              <div className="border-t border-darkBorder bg-darkSurface/90 px-4 py-3 text-xs text-slate-300">
                Real-time 3D H3 hexagonal RF coverage across drone flight corridors
              </div>
            </div>
          </div>
        </section>

        {/* How it works / Gap View showcase */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div className="order-2 overflow-hidden rounded-2xl border border-darkBorder bg-darkSurface shadow-2xl lg:order-1">
              <Image
                src="/images/coverage-gap-3d.jpg"
                alt="3D visualization showing strong green street-level cellular signal versus red dead-zone pockets at drone altitude"
                width={1200}
                height={800}
                className="h-auto w-full object-cover"
              />
              <div className="border-t border-darkBorder bg-darkSurface/90 px-4 py-3 text-xs text-slate-300">
                Gap View detects cells where ground RSRP is strong (&gt; -85 dBm) but aerial RSRP drops
              </div>
            </div>

            <div className="order-1 lg:order-2">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
                How to Use AltiSignal
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                Built as a two-screen flight console: plan routes &amp; inspect airspace on your laptop, then fly from your phone.
              </p>

              <div className="mt-6 space-y-4">
                {WORKFLOW_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="flex gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-darkBorder dark:bg-darkSurface/70"
                  >
                    <span className="font-mono text-sm font-bold text-cyan-700 dark:text-signalCyan">
                      {item.step}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {item.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-darkBorder bg-darkSurface/50 px-4 py-6 text-center text-xs text-slate-500">
        AltiSignal — Advisory pre-flight cellular coverage intelligence. Always verify airspace &amp; BVLOS safety regulations independently.
      </footer>
    </div>
  );
}
