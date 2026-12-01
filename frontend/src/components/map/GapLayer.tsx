import { H3HexagonLayer } from "@deck.gl/geo-layers";
import type { PickingInfo } from "@deck.gl/core";
import type { GapCell } from "@/types";

export interface GapLayerOptions {
  gapCells: GapCell[];
  visible: boolean;
  pulseFactor: number;
  onHover?: (info: PickingInfo<GapCell>) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createGapLayer({
  gapCells,
  visible,
  pulseFactor,
  onHover,
}: GapLayerOptions): H3HexagonLayer<GapCell> {
  const clampedPulse = clamp(pulseFactor, 0, 1);

  return new H3HexagonLayer<GapCell>({
    id: "gap-h3-layer",
    data: visible ? gapCells : [],
    visible,
    pickable: true,
    filled: true,
    stroked: true,
    extruded: false,
    autoHighlight: true,
    highlightColor: [255, 255, 255, 90],
    lineWidthMinPixels: 2,
    getHexagon: (cell) => cell.h3_index,
    getFillColor: (cell) => {
      const confidenceScale = 0.65 + 0.35 * clamp(cell.confidence ?? 0.8, 0, 1);
      const alpha = Math.round((105 + clampedPulse * 105) * confidenceScale);
      return [255, 23, 68, alpha];
    },
    getLineColor: [255, 82, 82, 235],
    updateTriggers: {
      getFillColor: [clampedPulse, gapCells],
    },
    onHover,
  });
}
