"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getBaseUrl, getStoredTokens } from "@/lib/api";
import type { LiveMeasurementEvent } from "@/types";

export interface LiveUpdatesState {
  isConnected: boolean;
  lastEvent: LiveMeasurementEvent | null;
}

/**
 * Connects to the Django SSE endpoint (/api/v1/measurements/stream/)
 * and invalidates cellStats / gapCells queries whenever new measurements arrive.
 */
export function useLiveUpdates(enabled: boolean): LiveUpdatesState {
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<LiveMeasurementEvent | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      setIsConnected(false);
      return;
    }

    const tokens = getStoredTokens();
    if (!tokens?.access) {
      return;
    }

    const streamUrl = `${getBaseUrl()}/api/v1/measurements/stream/?token=${encodeURIComponent(
      tokens.access
    )}`;
    const source = new EventSource(streamUrl);

    source.addEventListener("connected", () => {
      setIsConnected(true);
    });

    source.addEventListener("measurement", (event) => {
      try {
        const parsed = JSON.parse(event.data) as LiveMeasurementEvent;
        setLastEvent(parsed);
        void queryClient.invalidateQueries({ queryKey: ["cellStats"] });
        void queryClient.invalidateQueries({ queryKey: ["gapCells"] });
      } catch {
        // Ignore malformed payloads
      }
    });

    source.onerror = () => {
      setIsConnected(false);
    };

    return () => {
      source.close();
      setIsConnected(false);
    };
  }, [enabled, queryClient]);

  return { isConnected, lastEvent };
}
