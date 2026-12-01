import type { MetadataRoute } from "next";
import {
  COMPETITOR_SEO_PAGES,
  getSiteUrl,
  PLATFORM_SEO_PAGES,
} from "@/lib/seo-config";

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/free-ats-resume-checker`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
    },
  ];

  const platformRoutes: MetadataRoute.Sitemap = PLATFORM_SEO_PAGES.map((p) => ({
    url: `${siteUrl}/auto-apply/${p.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  const competitorRoutes: MetadataRoute.Sitemap = COMPETITOR_SEO_PAGES.map(
    (c) => ({
      url: `${siteUrl}/vs/${c.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
    })
  );

  return [...staticRoutes, ...platformRoutes, ...competitorRoutes];
}
