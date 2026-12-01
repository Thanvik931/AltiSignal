"use client";

import { useState } from "react";
import { askFlightCopilot } from "@/lib/api";
import type { AltitudeBand, MissionBriefResponse, RagAskResponse } from "@/types";

interface FlightCopilotProps {
  altitudeBand: AltitudeBand;
  missionBrief: MissionBriefResponse | null;
}

const QUICK_PROMPTS = [
  "Why does signal drop at 90m?",
  "Do I need DGCA permission here?",
  "Can I control my drone from mobile?",
];

export function FlightCopilot({ altitudeBand, missionBrief }: FlightCopilotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<RagAskResponse | null>(null);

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
    <>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        data-testid="copilot-toggle"
        className="fixed bottom-28 right-4 z-20 flex items-center gap-2 rounded-full border border-signalCyan/50 bg-darkSurface/95 px-3.5 py-2 text-xs font-semibold text-signalCyan shadow-xl backdrop-blur-md transition hover:bg-signalCyan hover:text-darkBg md:bottom-5"
      >
        <span className="h-2 w-2 rounded-full bg-signalCyan" />
        <span>{isOpen ? "Close Copilot" : "Flight Copilot (RAG)"}</span>
      </button>

      {isOpen && (
        <section
          aria-label="Flight Copilot RAG Assistant"
          className="glass-panel fixed bottom-40 right-4 z-30 flex max-h-[65vh] w-[min(92vw,24rem)] flex-col rounded-2xl p-4 text-slate-100 shadow-2xl md:bottom-16"
        >
          <div className="flex items-center justify-between border-b border-darkBorder pb-2.5">
            <div>
              <h2 className="text-sm font-bold text-signalCyan">AltiSignal Flight Copilot</h2>
              <p className="text-[11px] text-slate-400">
                Grounded in DGCA Rules, 3GPP TR 36.777 &amp; live {altitudeBand}m data
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close copilot"
              className="rounded-md px-2 py-1 text-xs text-slate-400 hover:text-white"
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
                className="rounded-lg border border-darkBorder bg-darkBg/80 px-2 py-1 text-[11px] text-slate-300 transition hover:border-signalCyan/60 hover:text-signalCyan"
              >
                {p}
              </button>
            ))}
          </div>

          <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1 text-xs">
            {error && <p className="text-signalRed">{error}</p>}
            {response ? (
              <>
                <div className="whitespace-pre-line rounded-xl border border-darkBorder bg-darkBg/75 p-3 leading-relaxed text-slate-200">
                  {response.answer}
                </div>
                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Retrieved Sources ({response.citations.length})
                  </p>
                  {response.citations.map((c) => (
                    <div
                      key={c.doc_id}
                      className="rounded-lg border border-darkBorder/80 bg-darkSurface/90 p-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-signalCyan">{c.title}</span>
                        <span className="font-mono text-[10px] text-slate-400">{c.category}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="py-4 text-center text-slate-400">
                Ask about DGCA airspace rules, UIN/RPC compliance, or why cellular signal drops at{" "}
                {altitudeBand}m.
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk();
            }}
            className="mt-3 flex gap-2 border-t border-darkBorder pt-2.5"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about this airspace or RF..."
              className="min-h-[38px] flex-1 rounded-lg border border-darkBorder bg-darkBg px-3 text-xs text-slate-100 placeholder-slate-500 focus:border-signalCyan focus:outline-none"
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
      )}
    </>
  );
}
