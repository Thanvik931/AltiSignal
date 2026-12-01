"use client";

import { useMutation } from "@tanstack/react-query";
import { submitRouteRisk } from "@/lib/api";
import type { AltitudeBand, GeoJSONLineString, RouteRiskResponse } from "@/types";

export interface RouteRiskMutationVariables {
  route: GeoJSONLineString;
  altitudeBand: AltitudeBand;
}

export function useRouteRisk() {
  return useMutation<RouteRiskResponse, Error, RouteRiskMutationVariables>({
    mutationFn: ({ route, altitudeBand }) => submitRouteRisk(route, altitudeBand),
  });
}
