import React from "react";
import type { Metadata } from "next";
import { FreeAtsCheckerClient } from "@/components/FreeAtsCheckerClient";
import { PublicSeoFooter, PublicSeoHeader } from "@/components/PublicSeoNav";
import { buildFaqJsonLd } from "@/lib/seo-config";

export const metadata: Metadata = {
  title: "Free ATS Resume Checker — Instant 100-Point Score (No Login)",
  description:
    "Check your resume ATS score free with zero signup. Get a 5-pillar ATS grade, missing JD keywords, Workday/Greenhouse formatting audit, and quick fixes in seconds.",
  alternates: {
    canonical: "/free-ats-resume-checker",
  },
  openGraph: {
    title: "Free ATS Resume Checker (No Login) | ApplyPulse",
    description:
      "Instant 5-pillar ATS resume score, missing keyword radar, and Workday/Naukri formatting checks — 100% free.",
  },
};

const ATS_FAQS = [
  {
    question: "How is my ATS resume score calculated?",
    answer:
      "ApplyPulse evaluates five recruiter-critical pillars: Skills Match (35 points), Quantified Impact Metrics (20 points), Section Completeness (20 points), Action Verbs (15 points), and Target Role Alignment (10 points).",
  },
  {
    question: "Do I need to create an account to check my resume?",
    answer:
      "No. You can run unlimited instant text scans on this page with zero login. Sign up only when you want to generate a 1-click Harvard ATS PDF or auto-apply across 125+ portals.",
  },
  {
    question: "What ATS score do I need to pass Workday, Greenhouse, and Naukri?",
    answer:
      "Aim for 75+ (Grade A or A+) with strong skill keyword coverage and at least 3 quantified metrics before batch-applying to competitive tech roles.",
  },
];

export default function FreeAtsResumeCheckerPage() {
  const faqJsonLd = buildFaqJsonLd(ATS_FAQS);

  return (
    <div className="min-h-screen bg-[#f5f5f7] flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <PublicSeoHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-12">
        <section className="max-w-3xl space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-black/10 text-indigo-700 text-xs font-bold">
            100% Free · No Login Required · Instant Results
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#1d1d1f] leading-[1.08]">
            Free ATS Resume Checker &amp; Keyword Scanner
          </h1>
          <p className="text-sm sm:text-base text-[#52525b] leading-relaxed">
            Test your resume against real Applicant Tracking Systems (Workday, Greenhouse,
            Lever, LinkedIn, and Naukri) in 5 seconds. Discover missing keywords and fix
            formatting issues before you auto apply for jobs.
          </p>
        </section>

        <FreeAtsCheckerClient />

        <section className="pt-8 border-t border-black/10 space-y-5">
          <h2 className="text-2xl font-extrabold text-[#1d1d1f]">
            ATS Resume Checker FAQ
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ATS_FAQS.map((faq) => (
              <div
                key={faq.question}
                className="rounded-3xl bg-white border border-black/5 p-6 space-y-2"
              >
                <h3 className="text-base font-bold text-[#1d1d1f]">{faq.question}</h3>
                <p className="text-xs sm:text-sm text-[#52525b] leading-relaxed">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <PublicSeoFooter />
    </div>
  );
}
