"use client";

import { useEffect } from "react";

/**
 * FR-TEN-06 BR-9, AC-4: registers the service worker on public pages too, so "Mes droits" and its emergency block
 * stay readable offline after a first visit, even for a visitor without an account.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js", { scope: "/" });
  }, []);
  return null;
}
