"use client";

import React, { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, registerUser } from "@/lib/api";
import { AuthShell } from "@/components/ui/AuthShell";

export default function RegisterPage() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading } = useAuth();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const errorId = useId();
  const usernameId = useId();
  const emailId = useId();
  const phoneId = useId();
  const orgId = useId();
  const passwordId = useId();
  const password2Id = useId();

  useEffect(() => {
    document.title = "Create Account | AltiSignal";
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
    const trimmedEmail = email.trim();

    if (!trimmedUsername || trimmedUsername.length < 3) {
      setError("Username must be at least 3 characters.");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== password2) {
      setError("Passwords do not match.");
      return;
    }
    if (!dpdpConsent) {
      setError("Please accept the Privacy Policy and data processing consent.");
      return;
    }

    setIsSubmitting(true);
    try {
      await registerUser({
        username: trimmedUsername,
        email: trimmedEmail,
        password,
        password2,
        organisation: organisation.trim() || undefined,
        phone_number: phoneNumber.trim() || undefined,
        privacy_accepted: dpdpConsent,
      });
      await login(trimmedUsername, password);
      router.push("/map");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail || "Registration failed. Try a different username or email.");
      } else {
        setError("Unable to register right now. Check connection and try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell mode="register">
      <div className="mb-5">
        <h1 className="font-headline text-2xl font-bold tracking-tight">
          Create Contributor Account
        </h1>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Register your pilot profile and mobile number for restricted-zone breach alerts.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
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

        <div className="flex flex-col gap-1">
          <label htmlFor={usernameId} className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Username <span aria-hidden="true" className="text-signalCyan">*</span>
          </label>
          <input
            id={usernameId}
            name="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            placeholder="e.g. drone_pilot_01"
            className="min-h-[44px] w-full rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] px-3.5 py-2 text-sm placeholder-slate-400 focus:border-signalCyan focus:outline-none dark:border-darkBorder dark:bg-darkBg dark:text-slate-100"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={emailId} className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Email <span aria-hidden="true" className="text-signalCyan">*</span>
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            placeholder="pilot@example.com"
            className="min-h-[44px] w-full rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] px-3.5 py-2 text-sm placeholder-slate-400 focus:border-signalCyan focus:outline-none dark:border-darkBorder dark:bg-darkBg dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label htmlFor={phoneId} className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Mobile Number
            </label>
            <input
              id={phoneId}
              name="phone_number"
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              autoComplete="tel"
              placeholder="+91 98765 43210"
              className="min-h-[44px] w-full rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] px-3.5 py-2 text-sm placeholder-slate-400 focus:border-signalCyan focus:outline-none dark:border-darkBorder dark:bg-darkBg dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor={orgId} className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Organisation
            </label>
            <input
              id={orgId}
              name="organisation"
              type="text"
              value={organisation}
              onChange={(e) => setOrganisation(e.target.value)}
              placeholder="Drone Ops Lab"
              className="min-h-[44px] w-full rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] px-3.5 py-2 text-sm placeholder-slate-400 focus:border-signalCyan focus:outline-none dark:border-darkBorder dark:bg-darkBg dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label htmlFor={passwordId} className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Password <span aria-hidden="true" className="text-signalCyan">*</span>
            </label>
            <div className="relative">
              <input
                id={passwordId}
                name="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
                placeholder="Min 8 chars"
                className="min-h-[44px] w-full rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] py-2 pl-3.5 pr-12 text-sm placeholder-slate-400 focus:border-signalCyan focus:outline-none dark:border-darkBorder dark:bg-darkBg dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex min-w-[44px] items-center justify-center font-mono text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor={password2Id} className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Confirm <span aria-hidden="true" className="text-signalCyan">*</span>
            </label>
            <input
              id={password2Id}
              name="password2"
              type={showPassword ? "text" : "password"}
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
              required
              placeholder="Repeat password"
              className="min-h-[44px] w-full rounded-lg border border-[#d9d5cc] bg-[#f6f5f1] px-3.5 py-2 text-sm placeholder-slate-400 focus:border-signalCyan focus:outline-none dark:border-darkBorder dark:bg-darkBg dark:text-slate-100"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 pt-1 text-xs text-slate-600 dark:text-slate-400">
          <input
            type="checkbox"
            checked={dpdpConsent}
            onChange={(e) => setDpdpConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#d9d5cc] accent-signalCyan dark:border-darkBorder"
          />
          <span>
            I consent to AltiSignal processing my location, RF telemetry, and optional mobile number
            per the{" "}
            <Link href="/privacy" className="font-semibold text-sky-700 underline dark:text-signalCyan">
              Privacy Policy
            </Link>
            .
          </span>
        </label>

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 min-h-[46px] w-full rounded-lg bg-signalCyan px-4 py-2.5 font-headline text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Creating Operator..." : "Authorize & Create Account"}
        </button>

        <p className="pt-1 text-center text-xs text-slate-600 dark:text-slate-400">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-sky-700 hover:underline dark:text-signalCyan">
            Sign In
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
