"use client";

import React, { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { jwtDecode } from "jwt-decode";
import {
  clearStoredTokens,
  fetchProfile,
  getStoredTokens,
  login as loginRequest,
  refreshToken as refreshTokenRequest,
  storeTokens,
} from "@/lib/api";
import type { ContributorProfile, TokenResponse } from "@/types";

interface JwtPayload {
  exp?: number;
  user_id?: number | string;
}

export interface AuthContextValue {
  token: TokenResponse | null;
  user: ContributorProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

function isTokenExpired(jwt: string, bufferSeconds = 30): boolean {
  try {
    const decoded = jwtDecode<JwtPayload>(jwt);
    if (typeof decoded.exp !== "number") {
      return true;
    }
    const nowSeconds = Date.now() / 1000;
    return decoded.exp <= nowSeconds + bufferSeconds;
  } catch {
    return true;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<TokenResponse | null>(null);
  const [user, setUser] = useState<ContributorProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const logout = useCallback(() => {
    clearStoredTokens();
    setToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    let active = true;

    async function hydrateAuth() {
      const stored = getStoredTokens();
      if (!stored) {
        if (active) {
          setIsLoading(false);
        }
        return;
      }

      let activeTokens: TokenResponse = stored;

      if (isTokenExpired(stored.access)) {
        if (isTokenExpired(stored.refresh, 5)) {
          clearStoredTokens();
          if (active) {
            setIsLoading(false);
          }
          return;
        }

        try {
          const refreshed = await refreshTokenRequest(stored.refresh);
          activeTokens = {
            access: refreshed.access,
            refresh: refreshed.refresh ?? stored.refresh,
          };
          storeTokens(activeTokens);
        } catch {
          clearStoredTokens();
          if (active) {
            setIsLoading(false);
          }
          return;
        }
      }

      if (!active) {
        return;
      }

      setToken(activeTokens);
      try {
        const profile = await fetchProfile();
        if (active) {
          setUser(profile);
          const latest = getStoredTokens();
          if (latest) {
            setToken(latest);
          }
        }
      } catch {
        clearStoredTokens();
        if (active) {
          setToken(null);
          setUser(null);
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

  const login = useCallback(async (username: string, password: string) => {
    const tokens = await loginRequest(username, password);
    storeTokens(tokens);
    setToken(tokens);
    try {
      const profile = await fetchProfile();
      setUser(profile);
    } catch (error) {
      clearStoredTokens();
      setToken(null);
      setUser(null);
      throw error;
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token && user),
      isLoading,
      login,
      logout,
    }),
    [token, user, isLoading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
