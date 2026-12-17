import Link from "next/link";

export const metadata = {
  title: "Privacy Policy & Advisory Notice",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#f6f5f1] px-4 py-12 text-[#111418] dark:bg-darkBg dark:text-slate-100 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6 rounded-xl border border-[#d9d5cc] bg-white p-6 shadow-sm dark:border-darkBorder dark:bg-darkSurface sm:p-8">
        <div className="flex items-center justify-between border-b border-[#d9d5cc] pb-4 dark:border-darkBorder">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-sky-700 dark:text-signalCyan">
              ALTISIGNAL ADVISORY BETA · DATA &amp; PRIVACY NOTICE
            </p>
            <h1 className="mt-1 font-headline text-2xl font-bold">
              Privacy Policy &amp; DPDP Consent Notice
            </h1>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-[#d9d5cc] px-3 py-1.5 font-mono text-xs hover:border-signalCyan dark:border-darkBorder"
          >
            Back Home
          </Link>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="font-headline text-base font-semibold text-[#111418] dark:text-white">
            1. Advisory Beta &amp; Non-Official Airspace Disclaimer
          </h2>
          <p>
            AltiSignal is an <strong>Advisory Beta</strong> tool for pre-flight RF signal planning.
            Airspace zones displayed on the map are stored in AltiSignal&apos;s own PostGIS
            database and are <strong>NOT an official live DGCA DigitalSky feed</strong>. Pilots
            must independently verify official DigitalSky permissions, NOTAMs, and flight rules
            before every takeoff.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="font-headline text-base font-semibold text-[#111418] dark:text-white">
            2. Personal Data We Collect
          </h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Account Data:</strong> Username, email address, optional organisation, and
              optional mobile phone number (used solely for restricted-zone breach alerts).
            </li>
            <li>
              <strong>Telemetry &amp; Location:</strong> GPS coordinates, barometric altitude, and
              cellular radio metrics (RSRP, RSRQ, SINR, Cell ID, PCI) submitted via the web
              simulator or Android Measurement Agent.
            </li>
            <li>
              <strong>First-Party Cookies:</strong> Essential HttpOnly session &amp; CSRF cookies (
              <code className="font-mono">altisignal_access</code>,{" "}
              <code className="font-mono">altisignal_refresh</code>,{" "}
              <code className="font-mono">altisignal_csrf</code>,{" "}
              <code className="font-mono">altisignal_session</code>) and optional preference cookies (
              <code className="font-mono">altisignal_prefs</code>).
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="font-headline text-base font-semibold text-[#111418] dark:text-white">
            3. Privacy Controls &amp; Your Rights (DPDP Act)
          </h2>
          <p>
            Raw uploaded telemetry coordinates are restricted to your own account and administrators;
            shared map visualizations display only aggregated Uber H3 resolution-8 hexagons. Under
            India&apos;s Digital Personal Data Protection (DPDP) Act, you have the right to access,
            correct, or request deletion of your account and personal telemetry data, and to withdraw
            optional cookie/location consent at any time.
          </p>
        </section>
      </div>
    </div>
  );
}
