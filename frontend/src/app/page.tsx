"use client";

import Image from "next/image";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { ThemeToggleButton } from "@/providers/ThemeProvider";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Capture 1 Hz RF + Barometer Data",
    description:
      "Contributors fly or walk with the Kotlin Android agent, recording RSRP, RSRQ, SINR, Cell ID, PCI, and relative barometric altitude.",
  },
  {
    step: "02",
    title: "Aggregate into 3D H3 Hex Grids",
    description:
      "Measurements are validated, indexed into Uber H3 resolution-8 hexagons in PostGIS, and bucketed into 0m, 30m, 60m, 90m, and 120m bands.",
  },
  {
    step: "03",
    title: "Inspect Altitude & Coverage Gaps",
    description:
      "Drag the altitude slider to see signal degradation above rooftop level and toggle Gap View to expose hidden aerial dead zones.",
  },
  {
    step: "04",
    title: "Predict Drone Route Risk",
    description:
      "Draw any planned flight path on the map to get per-segment link-loss probabilities powered by 3GPP TR 36.777 + XGBoost.",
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
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                Ground signal maps lie to{" "}
                <span className="text-signalCyan">drone operators.</span>
              </h1>
              <p className="mt-4 text-base leading-relaxed text-slate-300 sm:text-lg">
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
                  className="rounded-xl border border-darkBorder bg-darkSurface px-6 py-3 text-sm font-semibold text-slate-200 transition hover:border-signalCyan/60"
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
              <h2 className="text-2xl font-bold text-white sm:text-3xl">
                How to Use AltiSignal
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                Designed for both desktop flight planners and field operators on mobile devices.
              </p>

              <div className="mt-6 space-y-4">
                {WORKFLOW_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="flex gap-4 rounded-xl border border-darkBorder bg-darkSurface/70 p-4"
                  >
                    <span className="font-mono text-sm font-bold text-signalCyan">{item.step}</span>
                    <div>
                      <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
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
