import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import {
  buildFaqJsonLd,
  PLATFORM_SEO_PAGES,
} from "@/lib/seo-config";
import { PublicSeoFooter, PublicSeoHeader } from "@/components/PublicSeoNav";

export function generateStaticParams() {
  return PLATFORM_SEO_PAGES.map((p) => ({ platform: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ platform: string }>;
}): Promise<Metadata> {
  const { platform } = await params;
  const page = PLATFORM_SEO_PAGES.find((p) => p.slug === platform);
  if (!page) return {};

  return {
    title: page.metaTitle,
    description: page.metaDescription,
    alternates: {
      canonical: `/auto-apply/${page.slug}`,
    },
    openGraph: {
      title: `${page.metaTitle} | ApplyPulse`,
      description: page.metaDescription,
    },
  };
}

export default async function PlatformAutoApplyPage({
  params,
}: {
  params: Promise<{ platform: string }>;
}) {
  const { platform } = await params;
  const page = PLATFORM_SEO_PAGES.find((p) => p.slug === platform);
  if (!page) notFound();

  const faqJsonLd = buildFaqJsonLd(page.faqs);

  return (
    <div className="min-h-screen bg-[#f5f5f7] flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <PublicSeoHeader />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-12">
        <section className="rounded-[32px] bg-gradient-to-br from-[#eef2ff] via-white to-[#ecfdf5] border border-black/5 p-8 sm:p-12 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-black/10 text-indigo-700 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" /> {page.regionBadge}
            </span>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              Students: ₹0 Full Access
            </span>
          </div>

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
              Auto Apply on {page.name} Free <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/free-ats-resume-checker"
              className="inline-flex items-center gap-2 rounded-full bg-white border border-black/15 text-[#1d1d1f] px-6 py-3.5 text-sm font-semibold hover:bg-[#f5f5f7] transition-colors no-underline"
            >
              Check Resume ATS Score Free
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-white border border-black/5 p-7 space-y-4">
            <h2 className="text-xl font-extrabold text-[#1d1d1f]">
              Why Applying Manually on {page.name} Slows You Down
            </h2>
            <ul className="space-y-3 pl-0 list-none text-sm text-[#52525b]">
              {page.painPoints.map((pt) => (
                <li key={pt} className="flex items-start gap-2.5">
                  <span className="text-rose-500 font-bold">•</span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl bg-white border border-black/5 p-7 space-y-4">
            <h2 className="text-xl font-extrabold text-[#1d1d1f]">
              What You Get with ApplyPulse for {page.name}
            </h2>
            <ul className="space-y-3 pl-0 list-none text-sm text-[#1d1d1f]">
              {page.keyBenefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="space-y-5">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1d1d1f]">
            How to Auto Apply on {page.name} in 3 Steps
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {page.howItWorks.map((item) => (
              <div
                key={item.step}
                className="rounded-3xl bg-white border border-black/5 p-6 space-y-2.5"
              >
                <div className="text-xs font-extrabold text-indigo-600">
                  STEP {item.step}
                </div>
                <h3 className="text-lg font-bold text-[#1d1d1f]">{item.title}</h3>
                <p className="text-sm text-[#52525b] leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-extrabold text-[#1d1d1f]">
            {page.name} Auto Apply FAQ
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {page.faqs.map((faq) => (
              <div
                key={faq.question}
                className="rounded-3xl bg-white border border-black/5 p-6 space-y-2"
              >
                <h3 className="text-base font-bold text-[#1d1d1f]">{faq.question}</h3>
                <p className="text-sm text-[#52525b] leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <PublicSeoFooter />
    </div>
  );
}
