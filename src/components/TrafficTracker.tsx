"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const VISITOR_STORAGE_KEY = "ap_vid";

function getOrCreateVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VISITOR_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function TrafficTrackerInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastSentRef = useRef<string>("");

  useEffect(() => {
    if (!pathname || pathname.startsWith("/api")) return;

    const search = searchParams?.toString() || "";
    const fullKey = `${pathname}?${search}`;
    if (lastSentRef.current === fullKey) return;
    lastSentRef.current = fullKey;

    const visitorId = getOrCreateVisitorId();
    const utmSource = searchParams?.get("utm_source") || "";
    const utmMedium = searchParams?.get("utm_medium") || "";
    const utmCampaign = searchParams?.get("utm_campaign") || "";

    let referrer = "";
    try {
      if (document.referrer) {
        const refUrl = new URL(document.referrer);
        if (refUrl.host !== window.location.host) {
          referrer = refUrl.hostname;
        }
      }
    } catch {
      referrer = "";
    }

    const payload = JSON.stringify({
      visitorId,
      path: pathname,
      referrer,
      utmSource,
      utmMedium,
      utmCampaign,
    });

    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([payload], { type: "application/json" });
        const sent = navigator.sendBeacon("/api/public/track", blob);
        if (sent) return;
      }
    } catch {
      // Fallback to fetch below
    }

    fetch("/api/public/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  }, [pathname, searchParams]);

  return null;
}

export function TrafficTracker() {
  return (
    <Suspense fallback={null}>
      <TrafficTrackerInner />
    </Suspense>
  );
}
