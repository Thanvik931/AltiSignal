"use client";

import React, { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ApiError,
  acceptPrivacyConsent,
  clearAuthFlagCookie,
  demoLogin as demoLoginRequest,
  fetchProfile,
  hasAuthFlagCookie,
  login as loginRequest,
  logoutSession,
  setAuthFlagCookie,
} from "@/lib/api";
import type { ContributorProfile } from "@/types";

export interface UserLocation {
  lat: number;
  lng: number;
}

export interface AuthContextValue {
  user: ContributorProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  userLocation: UserLocation | null;
  locationPermission: "idle" | "granted" | "denied";
  requestLocation: () => void;
  login: (username: string, password: string) => Promise<void>;
  demoLogin: () => Promise<void>;
  logout: () => void;
  acceptConsent: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<ContributorProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locationPermission, setLocationPermission] = useState<"idle" | "granted" | "denied">(
    "idle"
  );

  const requestLocation = useCallback(() => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setLocationPermission("denied");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setLocationPermission("granted");
      },
      () => {
        setLocationPermission("denied");
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  }, []);

  const logout = useCallback(() => {
    void logoutSession();
    setUser(null);
    setUserLocation(null);
    setLocationPermission("idle");
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    let active = true;

    async function hydrateAuth() {
      if (!hasAuthFlagCookie()) {
        if (active) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        const profile = await fetchProfile();
        if (active) {
          setUser(profile);
          setAuthFlagCookie();
        }
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clearAuthFlagCookie();
          if (active) {
            setUser(null);
          }
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void hydrateAuth();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await loginRequest(username, password);
      setAuthFlagCookie();
      setUser(res.user);
      requestLocation();
    },
    [requestLocation]
  );

  const demoLogin = useCallback(async () => {
    const res = await demoLoginRequest();
    setAuthFlagCookie();
    setUser(res.user);
    requestLocation();
  }, [requestLocation]);

  const acceptConsent = useCallback(async () => {
    const updated = await acceptPrivacyConsent("2026-12");
    setUser(updated);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      userLocation,
      locationPermission,
      requestLocation,
      login,
      demoLogin,
      logout,
      acceptConsent,
    }),
    [user, isLoading, userLocation, locationPermission, requestLocation, login, demoLogin, logout, acceptConsent]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
