import { H3HexagonLayer } from "@deck.gl/geo-layers";
import type { PickingInfo } from "@deck.gl/core";
import type { CellStatFeature } from "@/types";

export interface HexagonLayerOptions {
  features: CellStatFeature[];
  onHover?: (info: PickingInfo<CellStatFeature>) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getRsrpColor(
  meanRsrp: number | null,
  confidence: number | null
): [number, number, number, number] {
  const normalizedConfidence = clamp(confidence ?? 0.5, 0.15, 1.0);
  const alpha = Math.round(75 + normalizedConfidence * 150);

  if (meanRsrp === null || Number.isNaN(meanRsrp)) {
    return [100, 116, 139, alpha];
  }

  if (meanRsrp > -85) {
    return [0, 230, 118, alpha]; // signalGreen #00E676
  }

  if (meanRsrp >= -105) {
    return [255, 214, 0, alpha]; // signalYellow #FFD600
  }

  return [255, 23, 68, alpha]; // signalRed #FF1744
}

export function createHexagonLayer({
  features,
  onHover,
}: HexagonLayerOptions): H3HexagonLayer<CellStatFeature> {
  return new H3HexagonLayer<CellStatFeature>({
    id: "coverage-h3-layer",
    data: features,
    pickable: true,
    filled: true,
    stroked: true,
    extruded: false,
    autoHighlight: true,
    highlightColor: [0, 229, 255, 110],
    lineWidthMinPixels: 1,
    getHexagon: (feature) => feature.properties.h3_index,
    getFillColor: (feature) =>
      getRsrpColor(feature.properties.mean_rsrp, feature.properties.confidence),
    getLineColor: [43, 56, 72, 180],
    updateTriggers: {
      getFillColor: [features],
    },
    onHover,
  });
}
