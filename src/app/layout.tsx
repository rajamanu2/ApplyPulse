import type { Metadata } from "next";
import "./globals.css";
import {
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
  getSiteUrl,
} from "@/lib/seo-config";
import { TrafficTracker } from "@/components/TrafficTracker";
import { SakugaClickVfx } from "@/components/SakugaClickVfx";
import { GoogleTag } from "@/components/GoogleTag";
import { Analytics } from "@vercel/analytics/next";

const siteUrl = getSiteUrl();
const googleSiteVerification =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  ...(googleSiteVerification
    ? {
        verification: {
          google: googleSiteVerification,
        },
      }
    : {}),
  title: {
    default: "ApplyPulse — Auto Apply for Jobs with AI Across 125+ Portals",
    template: "%s | ApplyPulse",
  },
  description:
    "Auto apply for jobs on LinkedIn, Naukri, Indeed, Workday, Greenhouse & 125+ portals with AI. Includes Free 5-Pillar ATS Resume Checker, Harvard PDF builder, direct HR email outreach, Gmail interview tracking & AI mock interviews. ₹0 for students.",
  keywords: [
    "auto apply for jobs",
    "auto job apply",
    "job ai",
    "ai job",
    "AI job application tool",
    "auto apply jobs India",
    "auto apply LinkedIn",
    "auto apply Naukri",
    "Workday autofill",
    "free ATS resume checker",
    "FastApply alternative",
    "Simplify Copilot alternative",
    "AI career copilot",
    "ApplyPulse",
    "applypulse.in",
  ],
  authors: [{ name: "MAPA Softec", url: "https://mapasoftec.com" }],
  creator: "MAPA Softec",
  publisher: "MAPA Softec (mapasoftec.com)",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: "ApplyPulse",
    title: "ApplyPulse — Auto Apply for Jobs with AI Across 125+ Portals",
    description:
      "Auto apply for jobs on LinkedIn, Naukri, Workday, Indeed & Greenhouse with AI resume tailoring, direct HR outreach, and Gmail interview tracking. ₹0 for students.",
  },
  twitter: {
    card: "summary_large_image",
    title: "ApplyPulse — Auto Apply for Jobs with AI Across 125+ Portals",
    description:
      "Auto apply to 125+ job portals, check your ATS resume score free, email verified HRs, and track interviews in Gmail.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const orgJsonLd = buildOrganizationJsonLd(siteUrl);
  const appJsonLd = buildSoftwareApplicationJsonLd(siteUrl);

  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(appJsonLd) }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <GoogleTag />
        <SakugaClickVfx />
        <TrafficTracker />
        {process.env.VERCEL === "1" && <Analytics />}
        {children}
      </body>
    </html>
  );
}
