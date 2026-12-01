"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) {
      return;
    }
    if (isAuthenticated) {
      router.replace("/map");
    } else {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-darkBg px-4">
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center gap-3 text-center"
      >
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-darkBorder border-t-signalCyan" />
        <p className="text-sm font-medium tracking-wide text-slate-300">
          Initializing AltiSignal telemetry...
        </p>
      </div>
    </main>
  );
}
