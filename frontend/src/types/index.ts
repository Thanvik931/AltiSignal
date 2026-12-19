export type AltitudeBand = "0" | "30" | "60" | "90" | "120";

export const ALTITUDE_BANDS: readonly AltitudeBand[] = ["0", "30", "60", "90", "120"] as const;

export interface GeoJSONPoint {
  type: "Point";
  coordinates: [number, number];
}

export interface GeoJSONLineString {
  type: "LineString";
  coordinates: [number, number][];
}

export interface GeoJSONPolygon {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
}

export interface AirspaceZoneFeature {
  type: "Feature";
  id: number | string;
  geometry: GeoJSONPolygon;
  properties: {
    name: string;
    zone_type: "RED_NFZ" | "YELLOW_AUTH" | "TEMP_NOTICE";
    max_altitude_m: number;
    rule_citation: string;
  };
}

export interface AirspaceZonesResponse {
  type: "FeatureCollection";
  features: AirspaceZoneFeature[];
}

export interface CellStatProperties {
  h3_index: string;
  altitude_band: AltitudeBand | string;
  count: number;
  mean_rsrp: number | null;
  p10_rsrp: number | null;
  p50_rsrp: number | null;
  variance_rsrp: number | null;
  mean_rsrq: number | null;
  mean_sinr: number | null;
  fraction_below_threshold: number | null;
  confidence: number | null;
  updated_at?: string;
}

export interface CellStatFeature {
  id: number | string;
  type: "Feature";
  geometry: GeoJSONPoint | null;
  properties: CellStatProperties;
}

export interface CellStatsResponse {
  type: "FeatureCollection";
  features: CellStatFeature[];
}

export interface GapCell {
  h3_index: string;
  altitude_band: AltitudeBand | string;
  ground_rsrp: number;
  altitude_rsrp: number;
  delta_rsrp: number;
  lon: number | null;
  lat: number | null;
  confidence: number | null;
}

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "UNKNOWN";

export interface RouteRiskRequest {
  route: GeoJSONLineString;
  altitude_band: AltitudeBand;
}

export interface SegmentRisk {
  segment_index: number;
  start_lon: number;
  start_lat: number;
  end_lon: number;
  end_lat: number;
  h3_indices?: string[];
  link_loss_probability: number;
  mean_rsrp: number | null;
  data_coverage: number;
  risk_level: RiskLevel;
}

export interface RouteRiskResponse {
  altitude_band?: AltitudeBand | string;
  overall_risk: number;
  worst_segment_index: number | null;
  segments: SegmentRisk[];
  model_version: string;
  advisory: string;
}

export interface TokenResponse {
  access: string;
  refresh: string;
}

export interface RefreshTokenResponse {
  access: string;
  refresh?: string;
}

export type ContributorRole = "contributor" | "admin" | "researcher";

export interface ContributorProfile {
  id: number;
  username: string;
  email: string;
  phone_number?: string;
  role: ContributorRole;
  reputation_weight: number;
  bio?: string;
  organisation?: string;
  total_measurements: number;
  is_flagged?: boolean;
  is_demo?: boolean;
  privacy_accepted?: boolean;
  privacy_accepted_at?: string | null;
  privacy_policy_version?: string;
  created_at?: string;
}

export interface MapBounds {
  swLng: number;
  swLat: number;
  neLng: number;
  neLat: number;
}

export interface Waypoint {
  lng: number;
  lat: number;
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  password2: string;
  organisation?: string;
  phone_number?: string;
  privacy_accepted?: boolean;
}

export interface LiveMeasurementEvent {
  count: number;
  latest_band: string;
  latest_rsrp: number;
  h3_indices: string[];
}

export interface AirspaceHit {
  name: string;
  zone_type: string;
  max_altitude_m: number;
  exceeds_limit: boolean;
  rule_citation: string;
  source?: string;
  source_url?: string;
  data_version?: string;
  last_verified_at?: string | null;
  is_authoritative?: boolean;
}

export type MissionBriefVerdict =
  | "GO"
  | "CAUTION"
  | "PERMISSION_REQUIRED"
  | "UNVERIFIED_AIRSPACE"
  | "NO_GO"
  | "INSUFFICIENT_DATA";

export interface MissionBriefResponse {
  verdict: MissionBriefVerdict;
  summary: string;
  recommended_altitude_band: AltitudeBand | null;
  airspace_hits: AirspaceHit[];
  airspace_authoritative?: boolean;
  rf_risk: RouteRiskResponse;
}

export interface RagCitation {
  doc_id: string;
  title: string;
  category: string;
  score: number;
  snippet: string;
  source_url?: string;
}

export interface RagAskResponse {
  answer: string;
  citations: RagCitation[];
  live_context: {
    altitude_band: string;
    mapped_cells: number;
    avg_rsrp_dbm: number | null;
    verdict: string | null;
  };
}

export interface DroneLiveState {
  session_id: string;
  lat: number;
  lng: number;
  home_lat: number;
  home_lng: number;
  alt_m: number;
  speed_mps: number;
  heading_deg: number;
  battery_pct: number;
  rsrp_dbm: number;
  airspace_status: "ok" | "warning" | "breach";
  zone_name: string;
  registered_phone?: string;
  breach_alert?: string | null;
  phase: "airborne" | "returning" | "landed";
  pair_token?: string;
}
