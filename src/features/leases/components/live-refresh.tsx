"use client";

import { useEffect } from "react";

import { useRouter } from "@/i18n/navigation";

import { type LiveEventType, subscribeLiveEvent } from "../lib/live-thread";

/** Revalidates the server-rendered view when its authorized live signal arrives. */
export function LiveRefresh({ type, id }: { type: LiveEventType; id?: string }) {
  const router = useRouter();
  useEffect(() => subscribeLiveEvent(type, () => router.refresh(), id), [id, router, type]);
  return null;
}
