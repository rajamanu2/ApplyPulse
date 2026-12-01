import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo-config";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/free-ats-resume-checker",
          "/auto-apply/",
          "/vs/",
        ],
        disallow: ["/api/", "/admin"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
