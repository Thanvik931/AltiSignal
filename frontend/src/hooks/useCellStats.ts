"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { fetchCells } from "@/lib/api";
import type { AltitudeBand, CellStatsResponse, MapBounds } from "@/types";

export function useCellStats(
  bbox: MapBounds | null,
  altitudeBand: AltitudeBand,
  enabled = true
) {
  return useQuery<CellStatsResponse, Error>({
    queryKey: ["cellStats", bbox, altitudeBand],
    queryFn: () => {
      if (!bbox) {
        throw new Error("Map bounds are required to fetch cell statistics.");
      }
      return fetchCells(bbox, altitudeBand);
    },
    enabled: bbox !== null && enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}
