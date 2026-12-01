"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getBaseUrl } from "@/lib/api";
import type { LiveMeasurementEvent } from "@/types";

export interface LiveUpdatesState {
  isConnected: boolean;
  lastEvent: LiveMeasurementEvent | null;
}

/**
 * Connects to the Django SSE endpoint (/api/v1/measurements/stream/)
 * using HttpOnly cookies (withCredentials: true — no tokens in URLs).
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

    const streamUrl = `${getBaseUrl()}/api/v1/measurements/stream/`;
    const source = new EventSource(streamUrl, { withCredentials: true });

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
