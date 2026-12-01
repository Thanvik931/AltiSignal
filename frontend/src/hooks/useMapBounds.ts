"use client";

import { useCallback, useState } from "react";
import type { MapBounds } from "@/types";

function areBoundsEqual(a: MapBounds | null, b: MapBounds): boolean {
  if (!a) {
    return false;
  }
  const eps = 1e-5;
  return (
    Math.abs(a.swLng - b.swLng) < eps &&
    Math.abs(a.swLat - b.swLat) < eps &&
    Math.abs(a.neLng - b.neLng) < eps &&
    Math.abs(a.neLat - b.neLat) < eps
  );
}

export function useMapBounds(initialBounds: MapBounds | null = null) {
  const [mapBounds, setMapBounds] = useState<MapBounds | null>(initialBounds);

  const updateMapBounds = useCallback((nextBounds: MapBounds) => {
    setMapBounds((prev) => (areBoundsEqual(prev, nextBounds) ? prev : nextBounds));
  }, []);

  return {
    mapBounds,
    setMapBounds: updateMapBounds,
  };
}
