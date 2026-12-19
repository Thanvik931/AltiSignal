"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import { AuthShell } from "@/components/ui/AuthShell";

export default function LoginPage() {
  const router = useRouter();
  const { login, demoLogin, isAuthenticated, isLoading } = useAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDemoSubmitting, setIsDemoSubmitting] = useState(false);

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

  async function handleDemoAccess() {
    setError(null);
    setIsDemoSubmitting(true);
    try {
      await demoLogin();
      router.push("/map");
    } catch {
      setError("Read-only demo is currently unavailable. Please sign in or register.");
    } finally {
      setIsDemoSubmitting(false);
    }
  }

  return (
    <AuthShell mode="login">
      <div className="mb-6">
        <h1 className="font-headline text-2xl font-bold tracking-tight">Operator Sign In</h1>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Access the pan-India 3D RF map, Mission Briefs, and Mobile Controller pairing.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && (
          <div
            id={errorId}
            role="alert"
            aria-live="assertive"
            className="rounded-lg border border-signalRed/50 bg-signalRed/10 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={usernameId} className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-700 dark:text-slate-300">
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
            className="min-h-[46px] w-full rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] px-3.5 py-2.5 text-sm placeholder-slate-400 focus:border-signalCyan focus:outline-none dark:border-darkBorder dark:bg-darkBg dark:text-slate-100"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={passwordId} className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-700 dark:text-slate-300">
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
              className="min-h-[46px] w-full rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] py-2.5 pl-3.5 pr-14 text-sm placeholder-slate-400 focus:border-signalCyan focus:outline-none dark:border-darkBorder dark:bg-darkBg dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-pressed={showPassword}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex min-w-[48px] items-center justify-center font-mono text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting || isDemoSubmitting}
          className="mt-2 min-h-[46px] w-full rounded-lg bg-signalCyan px-4 py-2.5 font-headline text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Authenticating..." : "Sign In to Flight Deck"}
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[#d9d5cc] dark:border-darkBorder" />
          <span className="mx-3 font-mono text-[10px] uppercase tracking-widest text-slate-500">
            or
          </span>
          <div className="flex-grow border-t border-[#d9d5cc] dark:border-darkBorder" />
        </div>

        <button
          type="button"
          onClick={handleDemoAccess}
          disabled={isSubmitting || isDemoSubmitting}
          className="min-h-[44px] w-full rounded-lg border border-signalCyan/50 bg-signalCyan/10 px-4 py-2.5 font-headline text-xs font-semibold uppercase tracking-wider text-sky-700 transition hover:bg-signalCyan/20 disabled:cursor-not-allowed disabled:opacity-60 dark:text-signalCyan"
        >
          {isDemoSubmitting ? "Starting Demo..." : "Explore Read-Only Demo"}
        </button>
        <p className="text-center font-mono text-[10px] text-slate-500 dark:text-slate-400">
          View-only access to map, airspace zones, and route risk. No data uploads or edits.
        </p>

        <p className="pt-2 text-center text-xs text-slate-600 dark:text-slate-400">
          New operator?{" "}
          <Link href="/register" className="font-semibold text-sky-700 hover:underline dark:text-signalCyan">
            Create Contributor Account
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
