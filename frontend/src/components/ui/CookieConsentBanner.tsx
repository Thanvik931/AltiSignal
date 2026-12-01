"use client";

import { useEffect, useState } from "react";
import { getCookieConsent, setCookieConsent } from "@/lib/cookies";

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (getCookieConsent() === null) {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  return (
    <aside
      data-testid="cookie-consent-banner"
      aria-label="AltiSignal Cookie Preferences"
      className="glass-panel fixed bottom-3 left-3 z-50 w-[min(92vw,24rem)] rounded-2xl p-3.5 text-xs text-slate-900 shadow-2xl dark:text-slate-100"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold text-slate-900 dark:text-white">AltiSignal Cookies</p>
        <span className="rounded bg-signalCyan/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-700 dark:text-signalCyan">
          1st-party
        </span>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
        We use essential HttpOnly session cookies (<code className="font-mono">altisignal_access</code>,{" "}
        <code className="font-mono">altisignal_csrf</code>) for secure sign-in, plus optional{" "}
        <code className="font-mono">altisignal_prefs</code> to remember your altitude band &amp; satellite view.
      </p>
      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setCookieConsent("essential");
            setVisible(false);
          }}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:border-slate-400 dark:border-darkBorder dark:text-slate-300"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={() => {
            setCookieConsent("all");
            setVisible(false);
          }}
          className="rounded-lg bg-signalCyan px-3 py-1.5 text-[11px] font-semibold text-darkBg transition hover:bg-cyan-300"
        >
          Accept All
        </button>
      </div>
    </aside>
  );
}
