"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { fetchGapCells } from "@/lib/api";
import type { AltitudeBand, GapCell, MapBounds } from "@/types";

export function useGapCells(
  bbox: MapBounds | null,
  altitudeBand: AltitudeBand,
  enabled = true
) {
  return useQuery<GapCell[], Error>({
    queryKey: ["gapCells", bbox, altitudeBand],
    queryFn: () => {
      if (!bbox) {
        throw new Error("Map bounds are required to fetch gap cells.");
      }
      return fetchGapCells(bbox, altitudeBand);
    },
    enabled: bbox !== null && enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}
