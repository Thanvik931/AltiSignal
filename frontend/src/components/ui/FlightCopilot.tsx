"use client";

import { useState } from "react";
import { askFlightCopilot } from "@/lib/api";
import type { AltitudeBand, MissionBriefResponse, RagAskResponse } from "@/types";

interface FlightCopilotProps {
  isOpen: boolean;
  onClose: () => void;
  altitudeBand: AltitudeBand;
  missionBrief: MissionBriefResponse | null;
}

const QUICK_PROMPTS = [
  "Why does signal drop at 90m?",
  "Do I need DGCA permission here?",
  "Can I control my drone from mobile?",
];

export function FlightCopilot({
  isOpen,
  onClose,
  altitudeBand,
  missionBrief,
}: FlightCopilotProps) {
  const [question, setQuestion] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<RagAskResponse | null>(null);

  if (!isOpen) return null;

  async function handleAsk(promptText?: string) {
    const q = (promptText ?? question).trim();
    if (!q || isLoading) return;

    setIsLoading(true);
    setError(null);
    if (promptText) setQuestion(promptText);

    try {
      const res = await askFlightCopilot({
        question: q,
        altitude_band: altitudeBand,
        verdict: missionBrief?.verdict,
        overall_risk: missionBrief?.rf_risk.overall_risk,
        airspace_hits: missionBrief?.airspace_hits,
      });
      setResponse(res);
    } catch {
      setError("Unable to reach Flight Copilot right now.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section
      aria-label="Flight Copilot RAG Assistant"
      className="glass-panel fixed inset-x-3 bottom-24 top-[4.5rem] z-30 flex flex-col rounded-2xl p-4 text-slate-900 shadow-2xl dark:text-slate-100 md:inset-x-auto md:bottom-auto md:right-3 md:top-[4.5rem] md:max-h-[calc(100vh-5.5rem)] md:w-96"
    >
      <div className="flex items-center justify-between border-b border-slate-300/40 pb-2.5 dark:border-darkBorder">
        <div>
          <h2 className="text-sm font-bold text-cyan-600 dark:text-signalCyan">
            AltiSignal Flight Copilot
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Grounded in DGCA Rules, 3GPP TR 36.777 &amp; live {altitudeBand}m data
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close copilot"
          className="rounded-md px-2 py-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          ✕
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void handleAsk(p)}
            className="rounded-lg border border-slate-300/60 bg-white/60 px-2 py-1 text-[11px] text-slate-700 transition hover:border-signalCyan hover:text-cyan-700 dark:border-darkBorder dark:bg-darkBg/80 dark:text-slate-300 dark:hover:text-signalCyan"
          >
            {p}
          </button>
        ))}
      </div>

      <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1 text-xs">
        {error && <p className="text-signalRed">{error}</p>}
        {response ? (
          <>
            <div className="whitespace-pre-line rounded-xl border border-slate-300/50 bg-white/70 p-3 leading-relaxed text-slate-800 dark:border-darkBorder dark:bg-darkBg/75 dark:text-slate-200">
              {response.answer}
            </div>
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Retrieved Sources ({response.citations.length})
              </p>
              {response.citations.map((c) => (
                <div
                  key={c.doc_id}
                  className="rounded-lg border border-slate-300/50 bg-white/60 p-2 dark:border-darkBorder/80 dark:bg-darkSurface/90"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-cyan-700 dark:text-signalCyan">
                      {c.title}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {c.category}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="py-6 text-center text-slate-500 dark:text-slate-400">
            Ask about airspace rules, UIN/RPC compliance, or why cellular signal drops at{" "}
            {altitudeBand}m.
          </p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk();
        }}
        className="mt-3 flex gap-2 border-t border-slate-300/40 pt-2.5 dark:border-darkBorder"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about airspace or RF..."
          className="min-h-[38px] flex-1 rounded-lg border border-slate-300/70 bg-white px-3 text-xs text-slate-900 placeholder-slate-400 focus:border-signalCyan focus:outline-none dark:border-darkBorder dark:bg-darkBg dark:text-slate-100 dark:placeholder-slate-500"
        />
        <button
          type="submit"
          disabled={isLoading || !question.trim()}
          className="min-h-[38px] rounded-lg bg-signalCyan px-3 text-xs font-semibold text-darkBg disabled:opacity-50"
        >
          {isLoading ? "..." : "Ask"}
        </button>
      </form>
    </section>
  );
}
