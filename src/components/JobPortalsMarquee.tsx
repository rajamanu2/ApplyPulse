"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Globe2, Sparkles } from "lucide-react";
import {
  JOB_PLATFORMS,
  JOB_PLATFORM_CATEGORIES,
  type JobPlatformCategory,
  type JobPlatformMeta,
} from "@/lib/job-platforms";

const CATEGORY_LABEL_MAP = new Map<string, string>(
  JOB_PLATFORM_CATEGORIES.map((c) => [c.id, c.label])
);

const PORTAL_DOMAIN_OVERRIDES: Record<string, string> = {
  campus_drive: "linkedin.com",
  ashby_live: "ashbyhq.com",
  lever_live: "lever.co",
  workday_jobs: "workday.com",
  bamboohr_jobs: "bamboohr.com",
  zohorecruit: "zoho.com",
  greenhouse_live: "greenhouse.io",
  smartrecruiters: "smartrecruiters.com",
  deloitte_sf: "deloitte.com",
  tcs_careers: "tcs.com",
  infosys_careers: "infosys.com",
  wipro_careers: "wipro.com",
  cognizant_careers: "cognizant.com",
  capgemini_india: "capgemini.com",
  tech_mahindra: "techmahindra.com",
  hcltech_careers: "hcltech.com",
  freshworks_careers: "freshworks.com",
  pwc_india: "pwc.com",
  ey_gds: "ey.com",
  kpmg_india: "kpmg.com",
  servicenow_jobs: "servicenow.com",
};

const MONOGRAM_PALETTES = [
  "bg-indigo-50 text-indigo-700 border-indigo-200/80",
  "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  "bg-violet-50 text-violet-700 border-violet-200/80",
  "bg-sky-50 text-sky-700 border-sky-200/80",
  "bg-amber-50 text-amber-700 border-amber-200/80",
  "bg-rose-50 text-rose-700 border-rose-200/80",
  "bg-slate-100 text-slate-700 border-slate-200/80",
];

function getPortalDomain(platform: JobPlatformMeta): string {
  const override = PORTAL_DOMAIN_OVERRIDES[platform.id];
  if (override) return override;
  try {
    const rawUrl = platform.buildSearchUrl("dev", "dev");
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./i, "");
  } catch {
    return `${platform.id.replace(/_/g, "")}.com`;
  }
}

function getPortalMonogram(label: string): string {
  const words = label
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return "JP";
}

function getPaletteIndex(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % MONOGRAM_PALETTES.length;
}

function renderFlagshipSvg(id: string, sizeClass: string): React.ReactNode | null {
  switch (id) {
    case "linkedin_queue":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#0A66C2" />
          <path
            fill="#FFFFFF"
            d="M7.5 9.6v8.1H5V9.6h2.5zM6.25 5.6a1.45 1.45 0 1 1 0 2.9 1.45 1.45 0 0 1 0-2.9zm3.75 4h2.4v1.1h.03c.33-.63 1.15-1.3 2.37-1.3 2.53 0 3 1.67 3 3.84v4.46h-2.5v-3.95c0-.94-.02-2.15-1.31-2.15-1.31 0-1.51 1.03-1.51 2.08v4.02H10V9.6z"
          />
        </svg>
      );
    case "google_careers":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
          />
        </svg>
      );
    case "microsoft_careers":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect x="2" y="2" width="9.2" height="9.2" rx="1" fill="#F25022" />
          <rect x="12.8" y="2" width="9.2" height="9.2" rx="1" fill="#7FBA00" />
          <rect x="2" y="12.8" width="9.2" height="9.2" rx="1" fill="#00A4EF" />
          <rect x="12.8" y="12.8" width="9.2" height="9.2" rx="1" fill="#FFB900" />
        </svg>
      );
    case "amazon_jobs":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#232F3E" />
          <path
            fill="#FFFFFF"
            d="M14.7 13.7c-.8 0-1.9.1-2.5.4-.5.2-.9.7-.9 1.3 0 .8.6 1.2 1.3 1.2.6 0 1.2-.3 1.6-.8.4-.5.5-1.1.5-1.8v-.3zm2.1 4.1c-.1.1-.3.1-.5 0-.7-.6-.8-.9-1.2-1.4-1.1 1.2-1.9 1.5-3.4 1.5-1.7 0-3-1.1-3-3.1 0-1.6.9-2.7 2.1-3.2 1.1-.5 2.6-.6 3.8-.7v-.3c0-.5 0-1.1-.3-1.5-.3-.4-.8-.5-1.3-.5-.9 0-1.7.5-1.9 1.4-.1.2-.2.4-.4.4l-2-.2c-.2 0-.4-.2-.3-.5.5-2.1 2.4-2.8 4.2-2.8 1.1 0 2.5.3 3.4 1.1 1.1 1 1 2.3 1 3.7v3.4c0 1 .4 1.4.8 2 .1.2.1.4 0 .5l-1.3 1z"
          />
          <path
            fill="#FF9900"
            d="M18.9 18.8c-2 1.5-4.9 2.2-7.4 2.2-3.5 0-6.7-1.3-9.1-3.5-.2-.2 0-.4.2-.3 2.6 1.5 5.8 2.4 9.1 2.4 2.2 0 4.7-.5 6.9-1.4.3-.1.6.2.3.6z"
          />
        </svg>
      );
    case "apple_careers":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <path
            fill="#1D1D1F"
            d="M16.36 12.63c-.02-2.36 1.93-3.5 2.02-3.56-1.1-1.61-2.81-1.83-3.41-1.85-1.44-.15-2.83.86-3.57.86-.74 0-1.88-.84-3.1-.82-1.58.02-3.05.93-3.86 2.34-1.66 2.88-.42 7.13 1.18 9.46.79 1.14 1.73 2.42 2.96 2.37 1.19-.05 1.64-.77 3.08-.77 1.43 0 1.84.77 3.09.74 1.28-.02 2.09-1.15 2.87-2.29.91-1.32 1.28-2.61 1.3-2.68-.03-.01-2.54-.97-2.56-3.8zm-2.35-6.9c.65-.8 1.1-1.9.98-3.01-.95.04-2.1.63-2.78 1.42-.6.7-1.13 1.83-.99 2.91 1.06.08 2.14-.53 2.79-1.32z"
          />
        </svg>
      );
    case "meta_careers":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <path
            fill="#0668E1"
            d="M6.8 6.5c-2.6 0-4.8 2.7-4.8 6 0 2.6 1.4 4.5 3.4 4.5 1.7 0 2.9-1.2 4.6-4.1l1.2-2.1c1.7-2.9 3.3-4.3 5.5-4.3 2.8 0 5.3 2.8 5.3 6.2 0 3.3-2.1 5.8-4.9 5.8-1.9 0-3.3-1-4.8-3.4l-.8-1.3-1.2 2c-1.4 2.2-2.8 3.2-4.8 3.2C2.3 19 0 16.2 0 12.5 0 8.1 3 4.5 6.8 4.5c2 0 3.6 1.1 5.1 3.5l.6 1 1.1-1.7C15 5.4 16.6 4.5 18.7 4.5c3 0 5.3 2.7 5.3 6.2h-2.1c0-2.3-1.4-4.1-3.2-4.1-1.4 0-2.4.7-3.6 2.6l-1.5 2.4 1.3 2.1c1.1 1.8 2 2.6 3.2 2.6 1.7 0 2.8-1.5 2.8-3.6 0-2.3-1.5-4.1-3.2-4.1-1.5 0-2.5 1-3.9 3.4l-1.2 2.1c-1.9 3.3-3.6 4.9-6.2 4.9C3.3 19 1 16.3 1 12.5c0-3.6 2.5-6 5.8-6z"
          />
        </svg>
      );
    case "netflix_jobs":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#141414" />
          <path fill="#B20710" d="M7 4h3v16H7zM14 4h3v16h-3z" />
          <path fill="#E50914" d="M7 4h3l7 16h-3z" />
        </svg>
      );
    case "nvidia_careers":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#76B900" />
          <path
            fill="#FFFFFF"
            d="M11.5 7.2c3.2 0 5.7 2 6.8 4.8-1.1 2.7-3.6 4.8-6.8 4.8-2.9 0-5.1-1.7-6.3-4 1-1.9 2.9-3.4 5.2-3.7v1.5c-1.4.3-2.5 1.2-3.2 2.3.9 1.4 2.4 2.3 4.3 2.3 2.2 0 4-1.3 4.9-3.2-.9-1.9-2.7-3.2-4.9-3.2-.4 0-.7 0-1.1.1V7.3c.3-.1.7-.1 1.1-.1z"
          />
        </svg>
      );
    case "openai_careers":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <path
            fill="#10A37F"
            d="M21.2 10.1a5.4 5.4 0 0 0-.46-4.44 5.46 5.46 0 0 0-5.88-2.62 5.45 5.45 0 0 0-8.18.88 5.4 5.4 0 0 0-3.62 2.63 5.46 5.46 0 0 0 .67 6.39 5.4 5.4 0 0 0 .46 4.44 5.46 5.46 0 0 0 5.88 2.62 5.45 5.45 0 0 0 8.18-.88 5.4 5.4 0 0 0 3.62-2.63 5.46 5.46 0 0 0-.67-6.39zM13.1 20.1a4.06 4.06 0 0 1-2.61-.95l.13-.07 4.33-2.5a.7.7 0 0 0 .35-.61v-6.1l1.83 1.06a.06.06 0 0 1 .04.05v5.05a4.07 4.07 0 0 1-4.07 4.07zm-8.74-3.73a4.05 4.05 0 0 1-.48-2.72l.13.08 4.33 2.5a.7.7 0 0 0 .7 0l5.28-3.05v2.11a.06.06 0 0 1-.03.05l-4.37 2.52a4.07 4.07 0 0 1-5.56-1.49zm-1.14-9.4a4.05 4.05 0 0 1 2.12-1.78v5.15a.7.7 0 0 0 .35.61l5.28 3.05-1.83 1.06a.06.06 0 0 1-.06 0L4.7 12.54a4.07 4.07 0 0 1-1.48-5.57zm15 3.49-5.28-3.05 1.83-1.06a.06.06 0 0 1 .06 0l4.37 2.52a4.07 4.07 0 0 1-.63 7.34v-5.14a.7.7 0 0 0-.35-.61zm1.82-2.74-.13-.08-4.33-2.5a.7.7 0 0 0-.7 0L9.6 8.19V6.08a.06.06 0 0 1 .03-.05L14 3.5a4.07 4.07 0 0 1 6.04 4.22zM8.6 13.48l-1.83-1.06a.06.06 0 0 1-.04-.05V7.32a4.07 4.07 0 0 1 6.68-3.12l-.13.07-4.33 2.5a.7.7 0 0 0-.35.61v6.1zm.99-2.14 2.35-1.36 2.35 1.36v2.72L11.94 15.4 9.59 14.06v-2.72z"
          />
        </svg>
      );
    case "anthropic_careers":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#191919" />
          <path fill="#D97757" d="M13.8 5h2.5l4.2 14h-2.5l-1-3.4h-4.6l-1 3.4H8.9L13.8 5zm-.7 8.4h3.2L14.7 8l-1.6 5.4zM6.4 5h2.4l3.5 14H9.9L6.4 5z" />
        </svg>
      );
    case "stripe_jobs":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#635BFF" />
          <path
            fill="#FFFFFF"
            d="M11.1 9.5c0-.7.6-1 1.5-1 1.3 0 3 .4 4.3 1.1V6.1c-1.4-.6-2.9-.8-4.3-.8-3.5 0-5.8 1.8-5.8 4.8 0 4.7 6.5 3.9 6.5 6 0 .8-.7 1.1-1.7 1.1-1.5 0-3.4-.6-4.9-1.4v3.5c1.6.7 3.3 1 4.9 1 3.6 0 6.1-1.8 6.1-4.8 0-5-6.6-4.1-6.6-6z"
          />
        </svg>
      );
    case "github_careers":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <path
            fill="#181717"
            d="M12 1.5A10.5 10.5 0 0 0 8.68 22c.53.1.72-.23.72-.5v-1.78c-2.93.64-3.55-1.41-3.55-1.41-.48-1.22-1.17-1.55-1.17-1.55-.96-.65.07-.64.07-.64 1.06.08 1.62 1.09 1.62 1.09.94 1.61 2.47 1.15 3.07.88.1-.68.37-1.15.67-1.41-2.34-.27-4.8-1.17-4.8-5.21 0-1.15.41-2.09 1.09-2.83-.11-.27-.47-1.34.1-2.79 0 0 .89-.28 2.9 1.08a10.1 10.1 0 0 1 5.28 0c2.01-1.36 2.9-1.08 2.9-1.08.57 1.45.21 2.52.1 2.79.68.74 1.09 1.68 1.09 2.83 0 4.05-2.47 4.94-4.82 5.2.38.33.72.97.72 1.96v2.91c0 .28.19.61.73.5A10.5 10.5 0 0 0 12 1.5z"
          />
        </svg>
      );
    case "gitlab_jobs":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <path fill="#E24329" d="M12 21.4 15.8 9.8H8.2L12 21.4z" />
          <path fill="#FC6D26" d="M12 21.4 8.2 9.8H2.8L12 21.4z" />
          <path fill="#FCA326" d="M2.8 9.8 1.6 13.4c-.1.3 0 .7.3.9L12 21.4 2.8 9.8z" />
          <path fill="#E24329" d="M2.8 9.8h5.4L5.9 2.7c-.1-.4-.7-.4-.8 0L2.8 9.8z" />
          <path fill="#FC6D26" d="M12 21.4l3.8-11.6h5.4L12 21.4z" />
          <path fill="#FCA326" d="M21.2 9.8l1.2 3.6c.1.3 0 .7-.3.9L12 21.4l9.2-11.6z" />
          <path fill="#E24329" d="M21.2 9.8h-5.4l2.3-7.1c.1-.4.7-.4.8 0l2.3 7.1z" />
        </svg>
      );
    case "salesforce_careers":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <path
            fill="#00A1E0"
            d="M10.1 5.5c1.1 0 2.1.4 2.8 1.1.7-.4 1.5-.6 2.3-.6 2.5 0 4.6 2 4.7 4.5 1.8.6 3.1 2.3 3.1 4.3 0 2.5-2 4.6-4.6 4.6-.4 0-.8-.1-1.2-.2-.7.8-1.7 1.3-2.9 1.3-1 0-1.9-.4-2.6-1-.8.7-1.8 1.1-3 1.1-2.3 0-4.2-1.7-4.5-3.9C2.4 16.4 1 14.8 1 12.8c0-2 1.5-3.7 3.4-4 .5-1.9 2.3-3.3 4.4-3.3h1.3z"
          />
        </svg>
      );
    case "indeed":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#2164F3" />
          <circle cx="12.2" cy="6.6" r="2" fill="#FFFFFF" />
          <path
            fill="#FFFFFF"
            d="M10.5 10.2h3.4v9.2h-3.4z"
          />
          <path
            fill="#93C5FD"
            d="M7.4 11.4c1.3-2.5 4.2-3.9 7.1-3.1-2 .4-3.7 1.6-4.5 3.4-.5 1.2-.6 2.5-.2 3.8l-2-.8c-.7-1.1-.8-2.2-.4-3.3z"
          />
        </svg>
      );
    case "glassdoor":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#0CAA41" />
          <path
            fill="#FFFFFF"
            d="M15.8 5.2H9.2c-1.4 0-2.5 1.1-2.5 2.5v1.6h9.1V7.7h2.5V5.2h-2.5zm0 5.5H8.2v2.5h5.1v3.6H6.7v2h9.1c1.4 0 2.5-1.1 2.5-2.5v-5.6h-2.5z"
          />
        </svg>
      );
    case "naukri_queue":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#275DF5" />
          <path
            fill="#FFFFFF"
            d="M7 18V6h2.7l5 7.5V6H17v12h-2.7l-5-7.6V18H7z"
          />
        </svg>
      );
    case "ycombinator":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#FF6600" />
          <path
            fill="#FFFFFF"
            d="M7.2 6h2.4l2.4 5.1L14.4 6h2.4l-3.7 7.3V18h-2.2v-4.7L7.2 6z"
          />
        </svg>
      );
    case "upwork":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#14A800" />
          <path
            fill="#FFFFFF"
            d="M17.2 8.2c-1.7 0-2.9 1.1-3.5 2.8-.6-1.2-1-2.5-1.3-3.8H10v5.1c0 1.1-.9 2-2 2s-2-.9-2-2V7.2H3.6v5.1c0 2.4 2 4.3 4.4 4.3s4.4-1.9 4.4-4.3v-.9c.4.8 1 1.6 1.7 2.3l-1.4 5.1h2.4l1-3.7c.4.1.8.2 1.1.2 2.4 0 4.3-1.9 4.3-4.3s-1.9-4.8-4.3-4.8zm0 6.8c-.6 0-1.2-.2-1.7-.6l.5-1.9c.3-1 .9-1.9 1.7-1.9 1.1 0 1.9.9 1.9 2.2s-.9 2.2-2.4 2.2z"
          />
        </svg>
      );
    case "greenhouse_live":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#24A47F" />
          <path
            fill="#FFFFFF"
            d="M12 4.8c-3.9 0-7 3.1-7 7 0 2.3 1.1 4.4 2.8 5.6V19h8.4v-1.6c1.7-1.2 2.8-3.3 2.8-5.6 0-3.9-3.1-7-7-7zm0 10.8a3.8 3.8 0 1 1 0-7.6 3.8 3.8 0 0 1 0 7.6z"
          />
        </svg>
      );
    case "lever_live":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#1F2937" />
          <path fill="#10B981" d="M7.5 5.5h3v9.5h6v3h-9v-12.5z" />
        </svg>
      );
    case "workday_jobs":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#0875E1" />
          <path
            fill="#F59E0B"
            d="M6.2 7.2c1.6-2 4-3.2 5.8-3.2s4.2 1.2 5.8 3.2l-1.5 1.2C15 6.8 13.3 6 12 6s-3 .8-4.3 2.4L6.2 7.2z"
          />
          <path
            fill="#FFFFFF"
            d="M5.5 10.2h2.3l1.3 5.2 1.6-5.2h2.6l1.6 5.2 1.3-5.2h2.3l-2.3 8.2h-2.5L12 13.5l-1.7 4.9H7.8l-2.3-8.2z"
          />
        </svg>
      );
    case "ashby_live":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#4F46E5" />
          <path
            fill="#FFFFFF"
            d="M12 5.2 18.2 18.5h-2.7l-1.2-2.7H9.7l-1.2 2.7H5.8L12 5.2zm0 4.5-1.5 3.6h3L12 9.7z"
          />
        </svg>
      );
    case "adobe_careers":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#FA0F00" />
          <path
            fill="#FFFFFF"
            d="M13.9 5.5H19v13L13.9 5.5zM10.1 5.5H5v13l5.1-13zM12 10.3l3.1 8.2h-2.1l-.9-2.5H9.8L12 10.3z"
          />
        </svg>
      );
    case "stackoverflow_jobs":
      return (
        <svg viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
          <rect width="24" height="24" rx="5" fill="#F48024" />
          <path
            fill="#FFFFFF"
            d="M7 15.2h9.5v2H7v-2zm0 3h10.5v1.6H5.5v-5.2H7v3.6zm1-4.5 8.8 1.8.4-1.8-8.8-1.8-.4 1.8zm1.1-3.3 8 3.7.8-1.7-8-3.7-.8 1.7zm2.2-3 6.8 5.6 1.2-1.4-6.8-5.6-1.2 1.4z"
          />
        </svg>
      );
    default:
      return null;
  }
}

export function PortalLogoBadge({
  platform,
  size = "md",
}: {
  platform: JobPlatformMeta;
  size?: "sm" | "md";
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const boxClass =
    size === "sm"
      ? "w-[22px] h-[22px] rounded-md"
      : "w-[26px] h-[26px] rounded-lg";
  const svgClass = size === "sm" ? "w-4 h-4" : "w-[18px] h-[18px]";
  const imgPx = size === "sm" ? 16 : 18;

  const flagshipSvg = renderFlagshipSvg(platform.id, svgClass);
  if (flagshipSvg) {
    return (
      <span
        className={`${boxClass} bg-white border border-black/[0.06] flex items-center justify-center shrink-0 overflow-hidden shadow-2xs`}
      >
        {flagshipSvg}
      </span>
    );
  }

  const domain = getPortalDomain(platform);
  const monogram = getPortalMonogram(platform.label);
  const paletteClass = MONOGRAM_PALETTES[getPaletteIndex(platform.id)];

  if (imgFailed) {
    return (
      <span
        className={`${boxClass} ${paletteClass} border flex items-center justify-center shrink-0 font-extrabold text-[9px] tracking-tight`}
      >
        {monogram}
      </span>
    );
  }

  return (
    <span
      className={`${boxClass} bg-white border border-black/[0.07] flex items-center justify-center shrink-0 overflow-hidden shadow-2xs`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
        alt=""
        width={imgPx}
        height={imgPx}
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        className="object-contain rounded-xs"
      />
    </span>
  );
}

function PortalPill({
  platform,
  compact = false,
  ariaHidden = false,
}: {
  platform: JobPlatformMeta;
  compact?: boolean;
  ariaHidden?: boolean;
}) {
  const categoryLabel = CATEGORY_LABEL_MAP.get(platform.category) || "Job Portal";

  return (
    <div
      aria-hidden={ariaHidden || undefined}
      title={`${platform.label} — ${categoryLabel}`}
      className={`portal-pill-card inline-flex items-center gap-2 rounded-full bg-white/95 border border-black/[0.08] shadow-2xs shrink-0 select-none ${
        compact ? "px-2.5 py-1.5" : "px-3 py-1.5"
      }`}
    >
      <PortalLogoBadge platform={platform} size={compact ? "sm" : "md"} />
      <span
        className={`font-semibold text-[#1d1d1f] whitespace-nowrap ${
          compact ? "text-[11px]" : "text-xs"
        }`}
      >
        {platform.label}
      </span>
      {platform.liveApi && (
        <span
          className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
          aria-label="Live API connected"
        />
      )}
    </div>
  );
}

export function HeroPortalTicker() {
  const flagshipPortals = useMemo(() => JOB_PLATFORMS.slice(0, 24), []);
  const trackItems = useMemo(
    () => [...flagshipPortals, ...flagshipPortals],
    [flagshipPortals]
  );

  return (
    <div className="bento-card rounded-2xl px-3.5 py-2.5 flex items-center gap-3 min-w-0 w-full overflow-hidden">
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        <span>Live Portals</span>
      </div>

      <div className="portal-marquee-mask min-w-0 flex-1">
        <div
          className="portal-marquee-track portal-marquee-track--left gap-2"
          style={{ "--marquee-duration": "42s" } as React.CSSProperties}
        >
          {trackItems.map((platform, idx) => (
            <PortalPill
              key={`${platform.id}-${idx}`}
              platform={platform}
              compact
              ariaHidden={idx >= flagshipPortals.length}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function JobPortalsMarquee() {
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] =
    useState<JobPlatformCategory>("all");

  // Partition ALL portals in JOB_PLATFORMS into 3 balanced rows without dropping any portal
  const { row1, row2, row3 } = useMemo(() => {
    const r1: JobPlatformMeta[] = [];
    const r2: JobPlatformMeta[] = [];
    const r3: JobPlatformMeta[] = [];
    const seen = new Set<string>();

    for (const p of JOB_PLATFORMS) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      if (p.category === "big_tech" || p.category === "global_tech") {
        r1.push(p);
      } else if (p.category === "india" || p.category === "campus") {
        r2.push(p);
      } else {
        r3.push(p);
      }
    }

    // Rebalance if any row is significantly shorter so all 3 tracks feel lush and even
    const allOrdered = [...r1, ...r2, ...r3];
    if (r1.length < 18 || r2.length < 18 || r3.length < 18) {
      const third = Math.ceil(allOrdered.length / 3);
      return {
        row1: allOrdered.slice(0, third),
        row2: allOrdered.slice(third, third * 2),
        row3: allOrdered.slice(third * 2),
      };
    }

    return { row1: r1, row2: r2, row3: r3 };
  }, []);

  const filteredDirectory = useMemo(() => {
    if (selectedCategory === "all") return JOB_PLATFORMS;
    return JOB_PLATFORMS.filter((p) => p.category === selectedCategory);
  }, [selectedCategory]);

  const rows = [
    {
      key: "global-big-tech",
      items: row1,
      direction: "left" as const,
      duration: "58s",
    },
    {
      key: "india-campus",
      items: row2,
      direction: "right" as const,
      duration: "64s",
    },
    {
      key: "ats-remote-freelance",
      items: row3,
      direction: "left" as const,
      duration: "60s",
    },
  ];

  return (
    <section
      aria-label="Supported job portals showcase"
      className="w-full max-w-[100vw] overflow-hidden bg-[#f5f5f7] border-t border-black/5 py-10 sm:py-12"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 mb-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>125+ Integrated Job Portals &amp; Enterprise ATS</span>
            </p>
            <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#1d1d1f]">
              Auto-apply across every major job board, career page &amp; ATS
            </h2>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-black/[0.08] text-xs font-semibold text-[#1d1d1f] shadow-2xs w-fit">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>{JOB_PLATFORMS.length} Portals Connected · Hover to Pause</span>
          </div>
        </div>
      </div>

      {/* 3-Row Alternating Infinite Marquee */}
      <div className="space-y-3 w-full">
        {rows.map((row) => {
          const doubled = [...row.items, ...row.items];
          return (
            <div key={row.key} className="portal-marquee-mask py-0.5">
              <div
                className={`portal-marquee-track ${
                  row.direction === "left"
                    ? "portal-marquee-track--left"
                    : "portal-marquee-track--right"
                } gap-2.5`}
                style={{ "--marquee-duration": row.duration } as React.CSSProperties}
              >
                {doubled.map((platform, idx) => (
                  <PortalPill
                    key={`${row.key}-${platform.id}-${idx}`}
                    platform={platform}
                    ariaHidden={idx >= row.items.length}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Expandable Full Portals Directory */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 mt-6 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDirectoryOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white hover:bg-[#fafafa] border border-black/10 text-xs font-bold text-[#1d1d1f] shadow-2xs transition cursor-pointer"
        >
          <Globe2 className="w-3.5 h-3.5 text-indigo-600" />
          <span>
            {directoryOpen
              ? `Hide ${JOB_PLATFORMS.length} Portals Directory`
              : `View All ${JOB_PLATFORMS.length} Portals Directory`}
          </span>
          {directoryOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-[#6e6e73]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[#6e6e73]" />
          )}
        </button>

        {directoryOpen && (
          <div className="w-full mt-5 bento-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {JOB_PLATFORM_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-[#1d1d1f] text-white shadow-xs"
                        : "bg-[#f5f5f7] text-[#52525b] hover:text-[#1d1d1f]"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
              {filteredDirectory.map((platform) => (
                <div
                  key={platform.id}
                  title={`${platform.label} — ${
                    CATEGORY_LABEL_MAP.get(platform.category) || "Job Portal"
                  }`}
                  className="flex items-center gap-2 rounded-2xl bg-[#f5f5f7]/70 hover:bg-white border border-black/[0.06] px-2.5 py-2 transition"
                >
                  <PortalLogoBadge platform={platform} size="sm" />
                  <span className="text-xs font-semibold text-[#1d1d1f] truncate">
                    {platform.label}
                  </span>
                  {platform.liveApi && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 ml-auto"
                      aria-label="Live API connected"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
