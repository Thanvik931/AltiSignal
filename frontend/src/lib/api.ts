import type {
  AirspaceZonesResponse,
  AltitudeBand,
  CellStatsResponse,
  ContributorProfile,
  DroneLiveState,
  GapCell,
  GeoJSONLineString,
  MapBounds,
  MissionBriefResponse,
  RagAskResponse,
  RegisterRequest,
  RouteRiskRequest,
  RouteRiskResponse,
} from "@/types";

export const AUTH_FLAG_COOKIE = "altisignal_auth";

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

export function getBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/+$/, "");
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (
      configured === "http://localhost:8000" &&
      host &&
      host !== "localhost" &&
      host !== "127.0.0.1"
    ) {
      return `${window.location.protocol}//${host}:8000`;
    }
  }
  return configured;
}

export function hasAuthFlagCookie(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  return document.cookie.split(";").some((part) => part.trim().startsWith(`${AUTH_FLAG_COOKIE}=1`));
}

export function setAuthFlagCookie(): void {
  if (typeof document === "undefined") {
    return;
  }
  document.cookie = `${AUTH_FLAG_COOKIE}=1; path=/; SameSite=Lax`;
}

export function clearAuthFlagCookie(): void {
  if (typeof document === "undefined") {
    return;
  }
  document.cookie = `${AUTH_FLAG_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}

let pendingRefresh: Promise<boolean> | null = null;

async function attemptCookieRefresh(): Promise<boolean> {
  if (pendingRefresh) {
    return pendingRefresh;
  }

  pendingRefresh = (async () => {
    try {
      const csrf = getCsrfToken();
      const headers: Record<string, string> = { Accept: "application/json" };
      if (csrf) {
        headers["X-CSRFToken"] = csrf;
      }
      const res = await fetch(`${getBaseUrl()}/api/v1/auth/cookie/refresh/`, {
        method: "POST",
        credentials: "include",
        headers,
      });
      if (!res.ok) {
        clearAuthFlagCookie();
        return false;
      }
      setAuthFlagCookie();
      return true;
    } catch {
      clearAuthFlagCookie();
      return false;
    } finally {
      pendingRefresh = null;
    }
  })();

  return pendingRefresh;
}

interface ApiFetchOptions extends RequestInit {
  skipRefresh?: boolean;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (typeof data === "object" && data !== null) {
      const record = data as Record<string, unknown>;
      if (typeof record.detail === "string") {
        return record.detail;
      }
      if (typeof record.error === "string") {
        return record.error;
      }
      if (Array.isArray(record.non_field_errors) && record.non_field_errors.length > 0) {
        return record.non_field_errors.map(String).join(" ");
      }
      const fieldMessages: string[] = [];
      for (const [key, val] of Object.entries(record)) {
        if (Array.isArray(val) && val.length > 0) {
          fieldMessages.push(`${key}: ${val.map(String).join(" ")}`);
        } else if (typeof val === "string" && val.trim()) {
          fieldMessages.push(`${key}: ${val}`);
        }
      }
      if (fieldMessages.length > 0) {
        return fieldMessages.join(" | ");
      }
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return response.statusText || `Request failed (${response.status})`;
}

function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith("altisignal_csrf="));
  return match ? decodeURIComponent(match.slice("altisignal_csrf=".length)) : null;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { skipRefresh = false, headers: customHeaders, ...init } = options;

  const headers = new Headers(customHeaders);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (init.body && typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const method = (init.method ?? "GET").toUpperCase();
  if (!["GET", "HEAD", "OPTIONS", "TRACE"].includes(method) && !headers.has("X-CSRFToken")) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers.set("X-CSRFToken", csrf);
    }
  }

  const url = `${getBaseUrl()}${path}`;
  let response = await fetch(url, {
    ...init,
    credentials: "include",
    headers,
  });

  if (response.status === 401 && !skipRefresh) {
    const refreshed = await attemptCookieRefresh();
    if (refreshed) {
      response = await fetch(url, {
        ...init,
        credentials: "include",
        headers,
      });
    }
  }

  if (!response.ok) {
    const detail = await parseErrorMessage(response);
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as T;
}

function formatBboxParam(bbox: MapBounds): string {
  const swLng = bbox.swLng.toFixed(6);
  const swLat = bbox.swLat.toFixed(6);
  const neLng = bbox.neLng.toFixed(6);
  const neLat = bbox.neLat.toFixed(6);
  return `${swLng},${swLat},${neLng},${neLat}`;
}

export async function login(
  username: string,
  password: string
): Promise<{ user: ContributorProfile }> {
  return apiFetch<{ user: ContributorProfile }>("/api/v1/auth/cookie/login/", {
    method: "POST",
    body: JSON.stringify({ username, password }),
    skipRefresh: true,
  });
}

export async function demoLogin(): Promise<{ user: ContributorProfile }> {
  return apiFetch<{ user: ContributorProfile }>("/api/v1/auth/cookie/demo/", {
    method: "POST",
    skipRefresh: true,
  });
}

export async function logoutSession(): Promise<void> {
  try {
    await apiFetch<{ logged_out: boolean }>("/api/v1/auth/cookie/logout/", {
      method: "POST",
      skipRefresh: true,
    });
  } finally {
    clearAuthFlagCookie();
  }
}

export async function registerUser(payload: RegisterRequest): Promise<ContributorProfile> {
  return apiFetch<ContributorProfile>("/api/v1/auth/register/", {
    method: "POST",
    body: JSON.stringify(payload),
    skipRefresh: true,
  });
}

export async function fetchProfile(): Promise<ContributorProfile> {
  return apiFetch<ContributorProfile>("/api/v1/contributors/me/", {
    method: "GET",
  });
}

export async function acceptPrivacyConsent(
  version = "2026-12"
): Promise<ContributorProfile> {
  return apiFetch<ContributorProfile>("/api/v1/contributors/me/consent/", {
    method: "POST",
    body: JSON.stringify({
      privacy_accepted: true,
      privacy_policy_version: version,
    }),
  });
}

export async function fetchCells(
  bbox: MapBounds,
  altitude: AltitudeBand
): Promise<CellStatsResponse> {
  const params = new URLSearchParams({
    bbox: formatBboxParam(bbox),
    altitude,
  });
  return apiFetch<CellStatsResponse>(`/api/v1/cells/?${params.toString()}`, {
    method: "GET",
  });
}

export async function fetchGapCells(bbox: MapBounds, altitude: AltitudeBand): Promise<GapCell[]> {
  const params = new URLSearchParams({
    bbox: formatBboxParam(bbox),
    altitude,
  });
  return apiFetch<GapCell[]>(`/api/v1/cells/gap/?${params.toString()}`, {
    method: "GET",
  });
}

export async function fetchAirspaceZones(
  bbox?: MapBounds
): Promise<AirspaceZonesResponse> {
  const qs = bbox ? `?bbox=${encodeURIComponent(formatBboxParam(bbox))}` : "";
  return apiFetch<AirspaceZonesResponse>(`/api/v1/cells/zones/${qs}`, {
    method: "GET",
  });
}

export async function submitRouteRisk(
  route: GeoJSONLineString,
  altitude: AltitudeBand
): Promise<RouteRiskResponse> {
  const payload: RouteRiskRequest = {
    route,
    altitude_band: altitude,
  };
  return apiFetch<RouteRiskResponse>("/api/v1/predictions/route-risk/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function submitMissionBrief(
  route: GeoJSONLineString,
  altitude: AltitudeBand
): Promise<MissionBriefResponse> {
  const payload: RouteRiskRequest = {
    route,
    altitude_band: altitude,
  };
  return apiFetch<MissionBriefResponse>("/api/v1/predictions/mission-brief/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function askFlightCopilot(payload: {
  question: string;
  altitude_band: AltitudeBand;
  route?: GeoJSONLineString;
  verdict?: string;
  overall_risk?: number;
  airspace_hits?: MissionBriefResponse["airspace_hits"];
}): Promise<RagAskResponse> {
  return apiFetch<RagAskResponse>("/api/v1/predictions/rag-ask/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createDroneSession(
  lat: number,
  lng: number,
  alt_m: number
): Promise<DroneLiveState> {
  return apiFetch<DroneLiveState>("/api/v1/predictions/drone/session/", {
    method: "POST",
    body: JSON.stringify({ lat, lng, alt_m }),
  });
}

export async function fetchDroneLive(
  sessionId: string,
  pairToken?: string
): Promise<DroneLiveState> {
  const headers: Record<string, string> = {};
  if (pairToken) {
    headers["X-Pair-Token"] = pairToken;
  }
  return apiFetch<DroneLiveState>(`/api/v1/predictions/drone/${sessionId}/live/`, {
    method: "GET",
    headers,
    skipRefresh: true,
  });
}

export async function sendDroneControl(
  sessionId: string,
  pairToken: string,
  cmd: { fwd?: number; right?: number; yaw?: number; climb?: number; action?: "home" | "land" }
): Promise<DroneLiveState> {
  return apiFetch<DroneLiveState>(`/api/v1/predictions/drone/${sessionId}/control/`, {
    method: "POST",
    headers: { "X-Pair-Token": pairToken },
    body: JSON.stringify(cmd),
    skipRefresh: true,
  });
}
