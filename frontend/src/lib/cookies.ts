export const ALTISIGNAL_CONSENT_COOKIE = "altisignal_consent";
export const ALTISIGNAL_PREFS_COOKIE = "altisignal_prefs";

export type CookieConsentChoice = "essential" | "all";

export interface AltiSignalPrefs {
  altitudeBand?: "0" | "30" | "60" | "90" | "120";
  basemapMode?: "auto" | "satellite";
}

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export function setCookie(name: string, value: string, maxAgeSeconds = ONE_YEAR_SECONDS): void {
  if (typeof document === "undefined") return;
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`;
}

export function deleteCookie(name: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${encodeURIComponent(name)}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function getCookieConsent(): CookieConsentChoice | null {
  const val = getCookie(ALTISIGNAL_CONSENT_COOKIE);
  return val === "essential" || val === "all" ? val : null;
}

export function setCookieConsent(choice: CookieConsentChoice): void {
  setCookie(ALTISIGNAL_CONSENT_COOKIE, choice);
  if (choice === "essential") {
    deleteCookie(ALTISIGNAL_PREFS_COOKIE);
  }
}

export function readAltiSignalPrefs(): AltiSignalPrefs {
  if (getCookieConsent() !== "all") return {};
  const raw = getCookie(ALTISIGNAL_PREFS_COOKIE);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as AltiSignalPrefs;
  } catch {
    return {};
  }
}

export function writeAltiSignalPrefs(next: AltiSignalPrefs): void {
  if (getCookieConsent() !== "all") return;
  const merged = { ...readAltiSignalPrefs(), ...next };
  setCookie(ALTISIGNAL_PREFS_COOKIE, JSON.stringify(merged));
}
