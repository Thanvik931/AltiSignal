"use client";

import { useId } from "react";
import type { AltitudeBand, MissionBriefResponse, RiskLevel, RouteRiskResponse } from "@/types";

interface RouteRiskPanelProps {
  result: RouteRiskResponse;
  missionBrief?: MissionBriefResponse | null;
  onSelectAltitude?: (band: AltitudeBand) => void;
  onClose: () => void;
}

function getRiskBadgeClasses(riskLevel: RiskLevel): string {
  switch (riskLevel) {
    case "LOW":
      return "border-signalGreen/40 bg-signalGreen/15 text-signalGreen";
    case "MEDIUM":
      return "border-signalYellow/40 bg-signalYellow/15 text-signalYellow";
    case "HIGH":
      return "border-signalRed/45 bg-signalRed/15 text-signalRed";
    default:
      return "border-slate-600 bg-slate-800/70 text-slate-300";
  }
}

function getOverallRiskTextColor(overallRisk: number, hasKnownSegments: boolean): string {
  if (!hasKnownSegments) {
    return "text-slate-300";
  }
  if (overallRisk < 0.2) {
    return "text-signalGreen";
  }
  if (overallRisk < 0.4) {
    return "text-signalYellow";
  }
  return "text-signalRed";
}

function getOverallRiskLabel(overallRisk: number, hasKnownSegments: boolean): RiskLevel {
  if (!hasKnownSegments) {
    return "UNKNOWN";
  }
  if (overallRisk < 0.2) {
    return "LOW";
  }
  if (overallRisk < 0.4) {
    return "MEDIUM";
  }
  return "HIGH";
}

export function RouteRiskPanel({
  result,
  missionBrief,
  onSelectAltitude,
  onClose,
}: RouteRiskPanelProps) {
  const headingId = useId();
  const tableHeadingId = useId();

  const hasKnownSegments = result.segments.some((seg) => seg.risk_level !== "UNKNOWN");
  const overallPercent = `${(result.overall_risk * 100).toFixed(1)}%`;
  const overallLevel = getOverallRiskLabel(result.overall_risk, hasKnownSegments);
  const overallTextColor = getOverallRiskTextColor(result.overall_risk, hasKnownSegments);

  return (
    <section
      aria-labelledby={headingId}
      className="glass-panel rounded-2xl p-4 text-slate-100"
    >
      {/* Header row with title, model version badge, and close button */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-darkBorder pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 id={headingId} className="text-sm font-semibold tracking-tight text-slate-100">
              Route Link-Loss Risk
            </h2>
            <span className="rounded-md border border-darkBorder bg-darkBg px-2 py-0.5 font-mono text-[11px] text-signalCyan">
              {result.model_version}
            </span>
          </div>
          {result.altitude_band && (
            <p className="mt-0.5 text-xs text-slate-400">
              Evaluated at {result.altitude_band}m AGL across {result.segments.length}{" "}
              {result.segments.length === 1 ? "segment" : "segments"}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close route risk panel"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-darkBorder bg-darkBg/70 text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
        >
          <svg
            viewBox="0 0 20 20"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* Overall risk summary + advisory */}
      {missionBrief && (
        <div className="mt-3 rounded-xl border border-darkBorder bg-darkBg/85 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                  missionBrief.verdict === "GO"
                    ? "border-signalGreen/40 bg-signalGreen/15 text-signalGreen"
                    : missionBrief.verdict === "CAUTION" ||
                        missionBrief.verdict === "INSUFFICIENT_DATA" ||
                        missionBrief.verdict === "PERMISSION_REQUIRED" ||
                        missionBrief.verdict === "UNVERIFIED_AIRSPACE"
                      ? "border-signalYellow/40 bg-signalYellow/15 text-signalYellow"
                      : "border-signalRed/45 bg-signalRed/15 text-signalRed"
                }`}
              >
                MISSION BRIEF: {missionBrief.verdict.replace(/_/g, " ")}
              </span>
              <a
                href="https://digitalsky.dgca.gov.in/home"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-medium text-signalCyan underline underline-offset-2 hover:text-cyan-300"
              >
                Verify on DigitalSky ↗
              </a>
              {missionBrief.recommended_altitude_band &&
                missionBrief.recommended_altitude_band !== result.altitude_band &&
                onSelectAltitude && (
                  <button
                    type="button"
                    onClick={() => onSelectAltitude(missionBrief.recommended_altitude_band!)}
                    className="rounded-md border border-signalCyan/50 bg-signalCyan/15 px-2 py-0.5 text-[11px] font-semibold text-signalCyan hover:bg-signalCyan/25"
                  >
                    Switch to {missionBrief.recommended_altitude_band}m
                  </button>
                )}
            </div>
          </div>
          <p className="mt-1.5 text-xs text-slate-200">{missionBrief.summary}</p>
          {missionBrief.airspace_hits.length > 0 && (
            <ul className="mt-2 space-y-1 border-t border-darkBorder/70 pt-2 text-[11px] text-slate-300">
              {missionBrief.airspace_hits.map((hit) => (
                <li key={hit.name} className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-signalYellow">{hit.name}</span>
                  <span className="text-slate-400">
                    (max {hit.max_altitude_m}m · {hit.rule_citation})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[auto,1fr]">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-darkBorder bg-darkBg/80 px-3.5 py-2.5 sm:flex-col sm:items-start sm:justify-center">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Overall Risk
            </p>
            <p className={`mt-0.5 font-mono text-2xl font-bold tabular-nums ${overallTextColor}`}>
              {hasKnownSegments ? overallPercent : "N/A"}
            </p>
          </div>
          <span
            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getRiskBadgeClasses(overallLevel)}`}
          >
            {overallLevel}
          </span>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-xl border border-darkBorder bg-darkBg/60 px-3.5 py-2.5">
          <p className="text-xs leading-relaxed text-slate-300">{result.advisory}</p>
          {result.worst_segment_index !== null && (
            <p className="text-[11px] text-slate-400">
              Critical segment:{" "}
              <span className="font-mono font-semibold text-slate-200">
                Segment #{result.worst_segment_index + 1}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Per-segment responsive breakdown table */}
      <div className="mt-3">
        <h3 id={tableHeadingId} className="visually-hidden">
          Per-segment link-loss risk breakdown
        </h3>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby={tableHeadingId}
          className="route-table-wrapper rounded-xl border border-darkBorder bg-darkBg/70 p-1"
        >
          <table className="route-table text-left text-xs">
            <caption className="visually-hidden">
              Link-loss probability, mean RSRP, and telemetry coverage per route segment
            </caption>
            <thead>
              <tr className="border-b border-darkBorder text-[11px] uppercase tracking-wider text-slate-400">
                <th scope="col" className="px-3 py-2 font-semibold">
                  Segment
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Risk
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Loss Prob.
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Mean RSRP
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Coverage
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-darkBorder/60">
              {result.segments.map((segment) => {
                const isWorst =
                  result.worst_segment_index === segment.segment_index &&
                  result.segments.length > 1;
                return (
                  <tr
                    key={segment.segment_index}
                    className={
                      isWorst
                        ? "bg-signalRed/5"
                        : "transition-colors hover:bg-darkSurface/60"
                    }
                  >
                    <th scope="row" className="whitespace-nowrap px-3 py-2 font-mono text-slate-100">
                      <span className="inline-flex items-center gap-1.5">
                        <span>#{segment.segment_index + 1}</span>
                        {isWorst && (
                          <span className="rounded bg-signalRed/20 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-rose-200">
                            Peak
                          </span>
                        )}
                      </span>
                    </th>
                    <td data-label="Risk" className="px-3 py-2">
                      <span
                        className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getRiskBadgeClasses(segment.risk_level)}`}
                      >
                        {segment.risk_level}
                      </span>
                    </td>
                    <td
                      data-label="Loss Prob."
                      className="px-3 py-2 font-mono tabular-nums text-slate-100"
                    >
                      {segment.risk_level === "UNKNOWN"
                        ? "—"
                        : `${(segment.link_loss_probability * 100).toFixed(1)}%`}
                    </td>
                    <td
                      data-label="Mean RSRP"
                      className="px-3 py-2 font-mono tabular-nums text-slate-200"
                    >
                      {segment.mean_rsrp !== null ? `${segment.mean_rsrp.toFixed(1)} dBm` : "—"}
                    </td>
                    <td
                      data-label="Coverage"
                      className="px-3 py-2 font-mono tabular-nums text-slate-300"
                    >
                      {`${Math.round(segment.data_coverage * 100)}%`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
        <strong>Advisory Beta:</strong> {result.advisory} Airspace zones are sourced from
        AltiSignal&apos;s local database, not an official live DigitalSky feed.
      </p>
    </section>
  );
}
