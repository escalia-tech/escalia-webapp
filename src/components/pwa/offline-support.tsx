"use client";

import { useEffect, useState } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { CACHE_OWNER_KEY, cacheBelongsToSomeoneElse } from "@/lib/pwa/offline";

/** Empties the page cache of the service worker (sign-in, sign-out, another person). */
export function clearOfflinePages(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.controller?.postMessage({ type: "clear-pages" });
  void caches?.delete("escalia-tenant-pages-v1");
}

/**
 * FR-TEN-01 BR-9: registers the service worker, empties its page cache when the signed-in session changes, and
 * when the network is gone shows "Hors ligne – données du {date} à {heure}" and disables the page's controls.
 * `renderedAt` is when the server rendered the page; a page served from the cache keeps the time it was saved.
 */
const OFFLINE_INERT = "main form, main button, main a[download]";

export function OfflineSupport({ sessionKey, renderedAt }: { sessionKey: string; renderedAt: string }) {
  const t = useTranslations("common.offline");
  const format = useFormatter();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    if (cacheBelongsToSomeoneElse(localStorage.getItem(CACHE_OWNER_KEY), sessionKey)) {
      clearOfflinePages();
      localStorage.setItem(CACHE_OWNER_KEY, sessionKey);
    }
    void navigator.serviceWorker.register("/sw.js", { scope: "/" });
  }, [sessionKey]);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-offline", offline);
    // UX audit PR-15: actions are really out of reach offline (no click, no keyboard), not only greyed out.
    for (const control of document.querySelectorAll(OFFLINE_INERT)) control.toggleAttribute("inert", offline);
  }, [offline]);

  if (!offline) return null;
  const saved = new Date(renderedAt);
  return (
    <div
      role="status"
      className="sticky top-(--header-height) z-40 bg-amber-100 px-4 py-2 text-center text-sm text-amber-950"
    >
      {t("banner", {
        date: format.dateTime(saved, { dateStyle: "medium" }),
        time: format.dateTime(saved, { timeStyle: "short" }),
      })}
    </div>
  );
}

/** On the sign-in page nobody is signed in: nothing of the last person stays offline. */
export function ClearOfflineCache() {
  useEffect(() => {
    clearOfflinePages();
    localStorage.removeItem(CACHE_OWNER_KEY);
  }, []);
  return null;
}
