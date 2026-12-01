"use client";

import { useMutation } from "@tanstack/react-query";
import { submitMissionBrief, submitRouteRisk } from "@/lib/api";
import type {
  AltitudeBand,
  GeoJSONLineString,
  MissionBriefResponse,
  RouteRiskResponse,
} from "@/types";

export interface RouteRiskMutationVariables {
  route: GeoJSONLineString;
  altitudeBand: AltitudeBand;
}

export function useRouteRisk() {
  return useMutation<RouteRiskResponse, Error, RouteRiskMutationVariables>({
    mutationFn: ({ route, altitudeBand }) => submitRouteRisk(route, altitudeBand),
  });
}

export function useMissionBrief() {
  return useMutation<MissionBriefResponse, Error, RouteRiskMutationVariables>({
    mutationFn: ({ route, altitudeBand }) => submitMissionBrief(route, altitudeBand),
  });
}
