import type {
  AltitudeBand,
  CellStatsResponse,
  ContributorProfile,
  GapCell,
  GeoJSONLineString,
  MapBounds,
  RefreshTokenResponse,
  RegisterRequest,
  RouteRiskRequest,
  RouteRiskResponse,
  TokenResponse,
} from "@/types";

export const ACCESS_TOKEN_KEY = "altisignal_access_token";
export const REFRESH_TOKEN_KEY = "altisignal_refresh_token";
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
  const configured = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (
      host !== "localhost" &&
      host !== "127.0.0.1" &&
      (configured.includes("localhost") || configured.includes("127.0.0.1"))
    ) {
      return `${window.location.protocol}//${host}:8000`;
    }
  }
  return configured.replace(/\/+$/, "");
}

export function getStoredTokens(): TokenResponse | null {
  if (typeof window === "undefined") {
    return null;
  }
  const access = window.localStorage.getItem(ACCESS_TOKEN_KEY);
  const refresh = window.localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!access || !refresh) {
    return null;
  }
  return { access, refresh };
}

export function storeTokens(tokens: TokenResponse): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(ACCESS_TOKEN_KEY, tokens.access);
  window.localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh);
  document.cookie = `${AUTH_FLAG_COOKIE}=1; path=/; SameSite=Lax`;
}

export function clearStoredTokens(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  document.cookie = `${AUTH_FLAG_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}

export function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") {
    return {};
  }
  const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) {
    return {};
  }
  return {
    Authorization: `Bearer ${token}`,
  };
}

let pendingRefresh: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  if (pendingRefresh) {
    return pendingRefresh;
  }

  pendingRefresh = (async () => {
    const stored = getStoredTokens();
    if (!stored?.refresh) {
      clearStoredTokens();
      return null;
    }

    try {
      const refreshed = await refreshToken(stored.refresh);
      const nextTokens: TokenResponse = {
        access: refreshed.access,
        refresh: refreshed.refresh ?? stored.refresh,
      };
      storeTokens(nextTokens);
      return nextTokens.access;
    } catch {
      clearStoredTokens();
      return null;
    } finally {
      pendingRefresh = null;
    }
  })();

  return pendingRefresh;
}

interface ApiFetchOptions extends RequestInit {
  skipAuth?: boolean;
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
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return response.statusText || `Request failed (${response.status})`;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { skipAuth = false, skipRefresh = false, headers: customHeaders, ...init } = options;

  const buildHeaders = (overrideAccessToken?: string): Headers => {
    const headers = new Headers(customHeaders);
    if (!headers.has("Accept")) {
      headers.set("Accept", "application/json");
    }
    if (init.body && typeof init.body === "string" && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (!skipAuth) {
      if (overrideAccessToken) {
        headers.set("Authorization", `Bearer ${overrideAccessToken}`);
      } else {
        const authHeaders = getAuthHeaders();
        if (authHeaders.Authorization) {
          headers.set("Authorization", authHeaders.Authorization);
        }
      }
    }
    return headers;
  };

  const url = `${getBaseUrl()}${path}`;
  let response = await fetch(url, {
    ...init,
    headers: buildHeaders(),
  });

  if (response.status === 401 && !skipAuth && !skipRefresh) {
    const newAccessToken = await attemptTokenRefresh();
    if (newAccessToken) {
      response = await fetch(url, {
        ...init,
        headers: buildHeaders(newAccessToken),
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

export async function login(username: string, password: string): Promise<TokenResponse> {
  return apiFetch<TokenResponse>("/api/v1/auth/token/", {
    method: "POST",
    body: JSON.stringify({ username, password }),
    skipAuth: true,
    skipRefresh: true,
  });
}

export async function registerUser(payload: RegisterRequest): Promise<ContributorProfile> {
  return apiFetch<ContributorProfile>("/api/v1/auth/register/", {
    method: "POST",
    body: JSON.stringify(payload),
    skipAuth: true,
    skipRefresh: true,
  });
}

export async function refreshToken(refresh: string): Promise<RefreshTokenResponse> {
  return apiFetch<RefreshTokenResponse>("/api/v1/auth/token/refresh/", {
    method: "POST",
    body: JSON.stringify({ refresh }),
    skipAuth: true,
    skipRefresh: true,
  });
}

export async function fetchProfile(): Promise<ContributorProfile> {
  return apiFetch<ContributorProfile>("/api/v1/contributors/me/", {
    method: "GET",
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
