"use client";

import React, { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, registerUser } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading } = useAuth();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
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

    setIsSubmitting(true);
    try {
      await registerUser({
        username: trimmedUsername,
        email: trimmedEmail,
        password,
        password2,
        organisation: organisation.trim() || undefined,
        phone_number: phoneNumber.trim() || undefined,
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
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-darkBg px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_15%,rgba(0,229,255,0.12),transparent_55%)]"
      />

      <div className="relative w-full max-w-md rounded-2xl border border-darkBorder bg-darkSurface/95 p-7 shadow-2xl backdrop-blur-md sm:p-8">
        <div className="mb-6 text-center">
          <Link href="/" className="inline-block text-2xl font-bold tracking-tight text-signalCyan">
            AltiSignal
          </Link>
          <h1 className="mt-2 text-lg font-semibold text-slate-100">Create Contributor Account</h1>
          <p className="mt-1 text-xs text-slate-400">
            Join the crowdsourced aerial RF coverage network
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {error && (
            <div
              id={errorId}
              role="alert"
              aria-live="assertive"
              className="rounded-lg border border-signalRed/50 bg-signalRed/10 px-3.5 py-2.5 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor={usernameId} className="text-sm font-medium text-slate-200">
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
              className="min-h-[46px] w-full rounded-lg border border-darkBorder bg-darkBg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-signalCyan focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={emailId} className="text-sm font-medium text-slate-200">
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
              className="min-h-[46px] w-full rounded-lg border border-darkBorder bg-darkBg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-signalCyan focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={phoneId} className="text-sm font-medium text-slate-200">
              Mobile Number <span className="text-xs text-slate-500">(for airspace alerts)</span>
            </label>
            <input
              id={phoneId}
              name="phone_number"
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              autoComplete="tel"
              placeholder="+91 98765 43210"
              className="min-h-[46px] w-full rounded-lg border border-darkBorder bg-darkBg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-signalCyan focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={orgId} className="text-sm font-medium text-slate-200">
              Organisation <span className="text-xs text-slate-500">(optional)</span>
            </label>
            <input
              id={orgId}
              name="organisation"
              type="text"
              value={organisation}
              onChange={(e) => setOrganisation(e.target.value)}
              placeholder="e.g. KL University / Drone Lab"
              className="min-h-[46px] w-full rounded-lg border border-darkBorder bg-darkBg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-signalCyan focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={passwordId} className="text-sm font-medium text-slate-200">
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
                placeholder="Minimum 8 characters"
                className="min-h-[46px] w-full rounded-lg border border-darkBorder bg-darkBg py-2 pl-3.5 pr-12 text-sm text-slate-100 placeholder-slate-500 focus:border-signalCyan focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex min-w-[44px] items-center justify-center text-xs text-slate-400 hover:text-slate-200"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={password2Id} className="text-sm font-medium text-slate-200">
              Confirm Password <span aria-hidden="true" className="text-signalCyan">*</span>
            </label>
            <input
              id={password2Id}
              name="password2"
              type={showPassword ? "text" : "password"}
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
              required
              placeholder="Re-enter password"
              className="min-h-[46px] w-full rounded-lg border border-darkBorder bg-darkBg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-signalCyan focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-signalCyan px-4 py-2.5 text-sm font-semibold text-darkBg transition-all hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-signalCyan hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
