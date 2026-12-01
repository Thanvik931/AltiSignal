"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { fetchAirspaceZones } from "@/lib/api";
import type { AirspaceZonesResponse, MapBounds } from "@/types";

export function useAirspaceZones(bbox: MapBounds | null, enabled = true) {
  return useQuery<AirspaceZonesResponse, Error>({
    queryKey: ["airspaceZones", bbox],
    queryFn: () => {
      if (!bbox) {
        throw new Error("Map bounds are required to fetch airspace zones.");
      }
      return fetchAirspaceZones(bbox);
    },
    enabled: bbox !== null && enabled,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}
