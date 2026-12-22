"use client";

import { useEffect } from "react";

import { useRouter } from "next/navigation";

/** Refreshes a repair detail while its asynchronous playback copy is being prepared. */
export function RepairPlaybackRefresh({ pending }: { pending: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!pending) return;
    const interval = window.setInterval(() => router.refresh(), 15_000);
    return () => window.clearInterval(interval);
  }, [pending, router]);

  return null;
}
