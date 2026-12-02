import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { COMPETITOR_SEO_PAGES, getSiteUrl } from "@/lib/seo-config";
import { PublicSeoFooter, PublicSeoHeader } from "@/components/PublicSeoNav";

export function generateStaticParams() {
  return COMPETITOR_SEO_PAGES.map((c) => ({ competitor: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ competitor: string }>;
}): Promise<Metadata> {
  const { competitor } = await params;
  const page = COMPETITOR_SEO_PAGES.find((c) => c.slug === competitor);
  if (!page) return {};

  return {
    title: page.metaTitle,
    description: page.metaDescription,
    alternates: {
      canonical: `/vs/${page.slug}`,
    },
    openGraph: {
      title: `${page.metaTitle} | ApplyPulse`,
      description: page.metaDescription,
    },
  };
}

export default async function CompetitorComparisonPage({
  params,
}: {
  params: Promise<{ competitor: string }>;
}) {
  const { competitor } = await params;
  const page = COMPETITOR_SEO_PAGES.find((c) => c.slug === competitor);
  if (!page) notFound();

  const siteUrl = getSiteUrl();
  const comparisonJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: page.metaTitle,
    description: page.metaDescription,
    url: `${siteUrl}/vs/${page.slug}`,
    about: [
      { "@type": "SoftwareApplication", name: "ApplyPulse", applicationCategory: "BusinessApplication" },
      { "@type": "SoftwareApplication", name: page.competitorName, applicationCategory: "BusinessApplication" },
    ],
  };

  return (
    <div className="min-h-screen bg-[#f5f5f7] flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(comparisonJsonLd) }}
      />
      <PublicSeoHeader />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-12">
        <section className="rounded-[32px] bg-gradient-to-br from-[#eef2ff] via-white to-[#ecfdf5] border border-black/5 p-8 sm:p-12 space-y-5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-black/10 text-indigo-700 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" /> 2026 Auto Apply Comparison
          </span>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#1d1d1f] leading-[1.08] max-w-4xl">
            {page.headline}
          </h1>
          <p className="text-sm sm:text-lg text-[#52525b] max-w-3xl leading-relaxed">
            {page.subheadline}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] text-white px-6 py-3.5 text-sm font-semibold hover:bg-indigo-700 transition-colors no-underline"
            >
              Try ApplyPulse Free <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/free-ats-resume-checker"
              className="inline-flex items-center gap-2 rounded-full bg-white border border-black/15 text-[#1d1d1f] px-6 py-3.5 text-sm font-semibold hover:bg-[#f5f5f7] transition-colors no-underline"
            >
              Try Free ATS Resume Checker
            </Link>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-extrabold text-[#1d1d1f]">
            Feature &amp; Pricing Comparison: ApplyPulse vs {page.competitorName}
          </h2>
          <div className="overflow-x-auto rounded-3xl border border-black/10 bg-white shadow-xs">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#f5f5f7] border-b border-black/10">
                  <th className="py-4 px-5 font-bold text-[#1d1d1f]">Feature</th>
                  <th className="py-4 px-5 font-extrabold text-indigo-700">ApplyPulse</th>
                  <th className="py-4 px-5 font-bold text-[#52525b]">
                    {page.competitorName}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {page.comparisonRows.map((row) => (
                  <tr key={row.feature}>
                    <td className="py-3.5 px-5 font-semibold text-[#1d1d1f]">
                      {row.feature}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-emerald-700">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0" /> {row.applyPulse}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-[#52525b]">{row.competitor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-white border border-black/5 p-7 space-y-3">
            <h2 className="text-xl font-extrabold text-[#1d1d1f]">
              Why Candidates Switch from {page.competitorName}
            </h2>
            <ul className="space-y-3 pl-0 list-none text-sm text-[#1d1d1f]">
              {page.whySwitch.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl bg-indigo-50/70 border border-indigo-200 p-7 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                Bottom Line Verdict
              </div>
              <h2 className="text-xl font-extrabold text-[#1d1d1f]">
                Best Choice for 2026 Job Seekers
              </h2>
              <p className="text-sm text-[#3f3f46] leading-relaxed">{page.verdict}</p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-indigo-700 text-white px-5 py-3 text-sm font-semibold hover:bg-indigo-800 no-underline w-fit"
            >
              Get Started with ApplyPulse <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      <PublicSeoFooter />
    </div>
  );
}
