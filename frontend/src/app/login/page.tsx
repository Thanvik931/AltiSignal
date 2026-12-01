"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading } = useAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const usernameId = useId();
  const passwordId = useId();

  useEffect(() => {
    document.title = "Sign In | AltiSignal";
  }, []);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/map");
    }
  }, [isAuthenticated, isLoading, router]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    if (!trimmedUsername) {
      setError("Please enter your username.");
      usernameRef.current?.focus();
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      passwordRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await login(trimmedUsername, password);
      router.push("/map");
    } catch (err) {
      if (err instanceof ApiError && (err.status === 400 || err.status === 401 || err.status === 403)) {
        setError("Invalid credentials");
      } else {
        setError("Unable to sign in right now. Check connection and try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-darkBg px-4 py-10">
      {/* Subtle radar-cyan atmospheric backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(0,229,255,0.12),transparent_55%)]"
      />

      <div className="relative w-full max-w-md rounded-2xl border border-darkBorder bg-darkSurface/95 p-8 shadow-2xl backdrop-blur-md">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-signalCyan/30 bg-signalCyan/10 text-signalCyan">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-6 w-6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 3v3m0 12v3m9-9h-3M6 12H3m14.364-6.364-2.121 2.121M8.757 15.243l-2.121 2.121m10.728 0-2.121-2.121M8.757 8.757 6.636 6.636"
              />
              <circle cx="12" cy="12" r="2.5" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-signalCyan">AltiSignal</h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Altitude-aware 4G/5G coverage &amp; link-loss prediction for drone operations
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {error && (
            <div
              id={errorId}
              role="alert"
              aria-live="assertive"
              className="flex items-center gap-2.5 rounded-lg border border-signalRed/50 bg-signalRed/10 px-3.5 py-2.5 text-sm text-rose-200"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-4 w-4 shrink-0 text-signalRed"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 6a1 1 0 112 0v4a1 1 0 11-2 0V6zm1 8a1.25 1.25 0 100-2.5 1.25 1.25 0 000 2.5z"
                  clipRule="evenodd"
                />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor={usernameId} className="text-sm font-medium text-slate-200">
              Username <span aria-hidden="true" className="text-signalCyan">*</span>
            </label>
            <input
              ref={usernameRef}
              id={usernameId}
              name="username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError(null);
              }}
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              required
              aria-invalid={Boolean(error) && !username.trim()}
              aria-describedby={error ? errorId : undefined}
              placeholder="Enter operator username"
              className="min-h-[48px] w-full rounded-lg border border-darkBorder bg-darkBg px-3.5 py-2.5 text-base text-slate-100 placeholder-slate-500 transition-colors focus:border-signalCyan focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={passwordId} className="text-sm font-medium text-slate-200">
              Password <span aria-hidden="true" className="text-signalCyan">*</span>
            </label>
            <div className="relative">
              <input
                ref={passwordRef}
                id={passwordId}
                name="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                aria-invalid={Boolean(error) && !password}
                aria-describedby={error ? errorId : undefined}
                placeholder="Enter password"
                className="min-h-[48px] w-full rounded-lg border border-darkBorder bg-darkBg py-2.5 pl-3.5 pr-12 text-base text-slate-100 placeholder-slate-500 transition-colors focus:border-signalCyan focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-pressed={showPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex min-w-[44px] items-center justify-center rounded-r-lg text-slate-400 transition-colors hover:text-slate-200"
              >
                {showPassword ? (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="h-5 w-5"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 3l18 18M10.584 10.587a2 2 0 002.828 2.829M9.363 5.365A9.466 9.466 0 0112 5c4.527 0 8.273 2.944 9.542 7a9.77 9.77 0 01-2.517 4.027M6.228 6.228A9.856 9.856 0 002.458 12c1.269 4.056 5.015 7 9.542 7a9.5 9.5 0 004.244-.992"
                    />
                  </svg>
                ) : (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="h-5 w-5"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-signalCyan px-4 py-2.5 text-sm font-semibold text-darkBg transition-all hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-darkBg/30 border-t-darkBg"
                />
                <span>Signing in...</span>
              </>
            ) : (
              <span>Sign In</span>
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          New contributor?{" "}
          <Link href="/register" className="font-semibold text-signalCyan hover:underline">
            Create an account
          </Link>
          {" · "}
          <Link href="/" className="text-slate-300 hover:underline">
            Home
          </Link>
        </p>

        <p className="mt-4 text-center text-xs text-slate-500">
          Results are advisory only. Verify flight safety independently before takeoff.
        </p>
      </div>
    </main>
  );
}
