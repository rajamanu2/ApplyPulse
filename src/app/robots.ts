import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo-config";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: [
          "HTTrack",
          "WebStripper",
          "SiteSnagger",
          "Teleport",
          "wget",
          "ia_archiver",
          "CCBot",
          "GPTBot",
          "ClaudeBot",
          "Bytespider",
        ],
        disallow: ["/"],
      },
      {
        userAgent: "*",
        allow: [
          "/",
          "/free-ats-resume-checker",
          "/auto-apply/",
          "/vs/",
        ],
        disallow: ["/api/", "/admin", "/_next/"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
