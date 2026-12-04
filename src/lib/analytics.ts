"use client";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export type ConversionAction = "sign_up" | "ats_check" | "extension_install";

const GOOGLE_ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID?.trim() || "";
const GOOGLE_ADS_SIGNUP_LABEL =
  process.env.NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL?.trim() || "";
const GOOGLE_ADS_ATS_LABEL =
  process.env.NEXT_PUBLIC_GOOGLE_ADS_ATS_LABEL?.trim() || "";

/**
 * Safely dispatches a GA4 / Google Tag event when gtag.js is loaded.
 */
export function trackGtagEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === "undefined" || typeof window.gtag !== "function") {
    return;
  }
  try {
    window.gtag("event", eventName, params || {});
  } catch {
    // Ignore analytics errors so user flows never break
  }
}

/**
 * Fires both a GA4 event and, when configured, a Google Ads conversion event.
 */
export function trackConversion(
  action: ConversionAction,
  params?: Record<string, string | number | boolean>
): void {
  trackGtagEvent(action, params);

  if (!GOOGLE_ADS_ID) return;

  const labelMap: Record<ConversionAction, string> = {
    sign_up: GOOGLE_ADS_SIGNUP_LABEL,
    ats_check: GOOGLE_ADS_ATS_LABEL,
    extension_install: "",
  };

  const label = labelMap[action];
  if (!label) return;

  trackGtagEvent("conversion", {
    send_to: `${GOOGLE_ADS_ID}/${label}`,
    ...params,
  });
}
