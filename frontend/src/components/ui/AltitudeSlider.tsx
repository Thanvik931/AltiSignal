"use client";

import { useId } from "react";
import { ALTITUDE_BANDS, type AltitudeBand } from "@/types";

interface AltitudeSliderProps {
  value: AltitudeBand;
  onChange: (nextAltitude: AltitudeBand) => void;
}

const DISPLAY_BANDS: readonly AltitudeBand[] = ["120", "90", "60", "30", "0"] as const;

function DroneMarkerIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 text-darkBg"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Rotors */}
      <circle cx="5" cy="6" r="2.2" />
      <circle cx="19" cy="6" r="2.2" />
      <circle cx="5" cy="18" r="2.2" />
      <circle cx="19" cy="18" r="2.2" />
      {/* Arms */}
      <path d="M6.8 7.8L10 10.5M17.2 7.8L14 10.5M6.8 16.2L10 13.5M17.2 16.2L14 13.5" />
      {/* Airframe core */}
      <rect x="9.5" y="9.5" width="5" height="5" rx="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function AltitudeSlider({ value, onChange }: AltitudeSliderProps) {
  const sliderId = useId();
  const activeIndex = Math.max(0, ALTITUDE_BANDS.indexOf(value));
  const rowIndex = DISPLAY_BANDS.length - 1 - activeIndex;
  const centerPercent = (rowIndex * 2 + 1) * 10;
  const fillHeightPercent = 90 - centerPercent;

  return (
    <section
      data-testid="altitude-slider"
      aria-label="Altitude band selector"
      className="glass-panel flex flex-col items-center gap-3 rounded-2xl px-3 py-3.5 text-[#111418] dark:text-slate-100"
    >
      <div className="flex flex-col items-center text-center">
        <label
          htmlFor={sliderId}
          className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          Altitude
        </label>
        <output
          htmlFor={sliderId}
          className="mt-0.5 font-mono text-sm font-bold text-sky-700 dark:text-signalCyan"
        >
          {value}m
        </output>
        <span className="text-[10px] text-slate-500">AGL</span>
      </div>

      <div className="flex items-stretch gap-2">
        {/* Vertical rail + moving drone indicator + accessible native range input */}
        <div className="relative h-56 w-8">
          {/* Base rail line aligned between top (120m) and bottom (0m) stops */}
          <div
            aria-hidden="true"
            className="absolute bottom-[10%] left-1/2 top-[10%] w-1 -translate-x-1/2 rounded-full bg-slate-300 dark:bg-darkBorder"
          />

          {/* Active cyan fill from bottom up to active altitude */}
          <div
            aria-hidden="true"
            style={{ top: `${centerPercent}%`, height: `${fillHeightPercent}%` }}
            className="absolute left-1/2 w-1 -translate-x-1/2 rounded-full bg-signalCyan transition-[top,height] duration-300 ease-out motion-reduce:transition-none"
          />

          {/* Discrete stop ticks */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid grid-rows-5 place-items-center"
          >
            {DISPLAY_BANDS.map((band) => {
              const isActive = band === value;
              return (
                <span
                  key={band}
                  className={`h-2 w-2 rounded-full transition-colors ${
                    isActive ? "bg-signalCyan" : "bg-slate-400 dark:bg-slate-600"
                  }`}
                />
              );
            })}
          </div>

          {/* Animated drone icon badge locked to active altitude */}
          <div
            aria-hidden="true"
            style={{ top: `${centerPercent}%` }}
            className="pointer-events-none absolute left-1/2 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-signalCyan shadow-sm transition-[top] duration-300 ease-out motion-reduce:transition-none dark:border-darkBg"
          >
            <DroneMarkerIcon />
          </div>

          {/* Native vertical range input for full keyboard, screen-reader, and drag support */}
          <input
            id={sliderId}
            type="range"
            min={0}
            max={ALTITUDE_BANDS.length - 1}
            step={1}
            value={activeIndex}
            aria-valuetext={`${value} meters above ground level`}
            onChange={(event) => {
              const nextBand = ALTITUDE_BANDS[Number(event.target.value)];
              if (nextBand) {
                onChange(nextBand);
              }
            }}
            style={{ writingMode: "vertical-lr", direction: "rtl" }}
            className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        {/* Clickable discrete altitude stop labels */}
        <div className="grid h-56 grid-rows-5" role="group" aria-label="Altitude stops">
          {DISPLAY_BANDS.map((band) => {
            const isSelected = band === value;
            return (
              <button
                key={band}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChange(band)}
                className={`flex items-center justify-between gap-1.5 rounded-lg px-2 text-left font-mono text-xs transition-colors ${
                  isSelected
                    ? "bg-signalCyan/15 font-bold text-signalCyan ring-1 ring-signalCyan/40"
                    : "font-medium text-slate-400 hover:bg-darkBorder/40 hover:text-slate-200"
                }`}
              >
                <span>{band}m</span>
                {band === "0" && (
                  <span className="font-sans text-[9px] uppercase tracking-wide text-slate-500">
                    GND
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
