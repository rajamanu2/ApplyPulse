"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileSearch,
  Globe,
  Mail,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  COMPETITOR_SEO_PAGES,
  HOMEPAGE_FAQS,
  PLATFORM_SEO_PAGES,
} from "@/lib/seo-config";
import { MapaBrandFooter } from "./MapaBrandFooter";

export function SeoLandingSections() {
  return (
    <div id="seo-sections" className="w-full bg-white border-t border-black/5">
      {/* Free ATS Checker SEO Magnet Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pt-14 pb-8">
        <div className="rounded-[28px] bg-gradient-to-r from-[#eef2ff] via-[#f5f3ff] to-[#ecfdf5] border border-black/5 p-7 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-indigo-700 text-xs font-bold border border-indigo-100">
              <FileSearch className="w-3.5 h-3.5" /> Free Public Tool · Zero Login Required
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1d1d1f]">
              Check Your Resume ATS Score Free Before Auto-Applying
            </h2>
            <p className="text-sm sm:text-base text-[#52525b] leading-relaxed">
              Run our 5-pillar ATS resume scanner on any job description to get your
              100-point pass score, missing critical keywords, formatting checks, and
              Google XYZ bullet upgrades instantly — no signup required.
            </p>
          </div>
          <Link
            href="/free-ats-resume-checker"
            className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] text-white px-6 py-3.5 text-sm font-semibold hover:bg-indigo-700 transition-colors shrink-0 no-underline"
          >
            Open Free ATS Resume Checker <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* How Auto Apply Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-2">
            AI Job Application Engine
          </p>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#1d1d1f]">
            How ApplyPulse Auto Applies for Jobs in 3 Steps
          </h2>
          <p className="text-sm sm:text-base text-[#52525b] mt-2">
            Replace 4 disconnected job tools with one real-time AI Career Operating System
            built for both Indian and global tech markets.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              icon: Sparkles,
              step: "Step 01",
              title: "Upload Resume & Optimize ATS Score",
              desc: "Parse your resume or sync LinkedIn once. Our 5-pillar ATS Studio identifies missing JD keywords, rewrites weak bullets into XYZ metrics, and exports a clean single-column Harvard PDF.",
            },
            {
              icon: Zap,
              step: "Step 02",
              title: "Auto Apply Across 125+ Portals + Direct HRs",
              desc: "Batch-apply to match-scored openings across LinkedIn, Naukri, Indeed, Workday, Greenhouse, and Lever — plus email 180+ verified HRs directly with your tailored resume attached.",
            },
            {
              icon: Mail,
              step: "Step 03",
              title: "Track Gmail Interviews & Practice Live AI Mocks",
              desc: "Real-time Gmail IMAP sync detects recruiter replies and HackerRank invites, drafts tone-calibrated responses, exports .ics calendar invites, and prepares you with 6-Level AI Mock Interviews.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-3xl bg-[#f5f5f7] border border-black/5 p-6 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="h-10 w-10 rounded-2xl bg-white border border-black/5 flex items-center justify-center text-indigo-600">
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#6e6e73]">
                    {item.step}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-[#1d1d1f]">{item.title}</h3>
                <p className="text-sm text-[#52525b] leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Supported Portals & ATS Platforms */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 border-t border-black/5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-2">
              125+ Supported Job Boards &amp; Enterprise ATS
            </p>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#1d1d1f]">
              Auto Apply on LinkedIn, Naukri, Workday, Indeed &amp; More
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-full w-fit">
            <Globe className="w-3.5 h-3.5" /> India + US/UK/EU/Remote Coverage
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {PLATFORM_SEO_PAGES.map((platform) => (
            <Link
              key={platform.slug}
              href={`/auto-apply/${platform.slug}`}
              className="group rounded-3xl bg-[#f5f5f7] hover:bg-[#eef2ff] border border-black/5 p-6 transition-colors flex flex-col justify-between gap-4 no-underline"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-700 bg-white px-2.5 py-1 rounded-full border border-black/5">
                    {platform.regionBadge}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#6e6e73] group-hover:text-indigo-700 transition-colors" />
                </div>
                <h3 className="text-lg font-bold text-[#1d1d1f]">
                  {platform.shortTitle}
                </h3>
                <p className="text-xs sm:text-sm text-[#52525b] leading-relaxed">
                  {platform.subheadline}
                </p>
              </div>
              <span className="text-xs font-bold text-indigo-700">
                Explore {platform.name} automation →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ApplyPulse vs FastApply vs Simplify Comparison */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 border-t border-black/5">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-2">
            Transparent Benchmark
          </p>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#1d1d1f]">
            Why Job Seekers Choose ApplyPulse Over FastApply &amp; Simplify
          </h2>
          <p className="text-sm sm:text-base text-[#52525b] mt-2">
            Compare features, India + Global coverage, and monthly pricing side by side.
          </p>
        </div>

        <div className="overflow-x-auto rounded-3xl border border-black/10 bg-white shadow-xs">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f5f5f7] border-b border-black/10">
                <th className="py-4 px-5 font-bold text-[#1d1d1f]">Capability</th>
                <th className="py-4 px-5 font-extrabold text-indigo-700">ApplyPulse</th>
                <th className="py-4 px-5 font-bold text-[#52525b]">FastApply</th>
                <th className="py-4 px-5 font-bold text-[#52525b]">Simplify Copilot+</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {[
                ["Monthly Pricing", "₹0 Students · ₹899–₹2,500/mo", "USD tiers + AI add-ons", "$39.99/mo (~₹3,400/mo)"],
                ["Job Portals", "125+ India, Global & Direct ATS", "US boards + major ATS", "US-heavy ATS autofill"],
                ["5-Pillar ATS Score + Harvard PDF", "Included Free", "Paid add-on", "Paid tier"],
                ["Direct Verified HR Cold Emailing", "Included (180+ HRs + .xlsx)", "Not included", "Not included"],
                ["Real-Time Gmail Interview Sync", "Included + AI Replies + .ics", "Not included", "Not included"],
                ["6-Level Live AI Mock Interviews", "Included (Lv.1 → Lv.6 PRO)", "Not included", "Not included"],
              ].map(([cap, ap, fa, si]) => (
                <tr key={cap}>
                  <td className="py-3.5 px-5 font-semibold text-[#1d1d1f]">{cap}</td>
                  <td className="py-3.5 px-5 font-semibold text-emerald-700">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" /> {ap}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-[#52525b]">{fa}</td>
                  <td className="py-3.5 px-5 text-[#52525b]">{si}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          {COMPETITOR_SEO_PAGES.map((comp) => (
            <Link
              key={comp.slug}
              href={`/vs/${comp.slug}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f5f7] hover:bg-[#eef2ff] border border-black/10 px-4 py-2 text-xs font-semibold text-[#1d1d1f] no-underline transition-colors"
            >
              ApplyPulse vs {comp.competitorName} <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ))}
        </div>
      </section>

      {/* Transparent Pricing Summary */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 border-t border-black/5">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-2">
            Transparent INR &amp; Global Pricing
          </p>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#1d1d1f]">
            ₹0 Full Access for Students. Fair Monthly Plans for Pros.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              name: "Passout Students",
              price: "₹0",
              cadence: "100% Full Access",
              highlight: true,
              items: [
                "Auto-apply across 125+ portals",
                "5-Pillar ATS Studio & Harvard PDF",
                "Direct HR outreach & campus drives",
                "6-Level Live AI Mock Interviews",
              ],
            },
            {
              name: "Starter 500",
              price: "₹899",
              cadence: "per month (~$10.50)",
              highlight: false,
              items: [
                "500 highest-match auto-applies/mo",
                "25 direct verified HR cold emails",
                "ATS Score + Harvard PDF builder",
                "Manual 1-click Gmail reply sync",
              ],
            },
            {
              name: "Pro Unlimited",
              price: "₹1,500",
              cadence: "per month (~$17.50)",
              highlight: false,
              items: [
                "Unlimited job auto-applies",
                "100 direct verified HR cold emails",
                "60-min automated Gmail sync",
                "Universal External ATS Bookmarklet",
              ],
            },
            {
              name: "Ultimate Pro Max",
              price: "₹2,500",
              cadence: "per month (~$29)",
              highlight: false,
              items: [
                "Unlimited auto-applies + Unlimited HRs",
                "Real-time 5-min Gmail interview sync",
                "AI HR Reply Drafter + .ics invites",
                "Priority 6-Level AI Mock Interviews",
              ],
            },
          ].map((plan) => (
            <div
              key={plan.name}
              className={`rounded-3xl p-6 border flex flex-col justify-between gap-4 ${
                plan.highlight
                  ? "bg-emerald-50/70 border-emerald-200"
                  : "bg-[#f5f5f7] border-black/5"
              }`}
            >
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#6e6e73]">
                  {plan.name}
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-[#1d1d1f]">
                    {plan.price}
                  </span>
                  <span className="text-xs text-[#52525b]">{plan.cadence}</span>
                </div>
                <ul className="mt-4 space-y-2 text-xs text-[#3f3f46] pl-0 list-none">
                  {plan.items.map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1d1d1f] text-white py-2.5 px-4 text-xs font-semibold hover:bg-indigo-700 transition-colors no-underline"
              >
                Get Started <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ Section (Matches FAQPage JSON-LD) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 border-t border-black/5">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-2">
            Frequently Asked Questions
          </p>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#1d1d1f]">
            Everything About Auto Applying for Jobs with ApplyPulse
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {HOMEPAGE_FAQS.map((faq) => (
            <div
              key={faq.question}
              className="rounded-3xl bg-[#f5f5f7] border border-black/5 p-6 space-y-2"
            >
              <h3 className="text-base font-bold text-[#1d1d1f]">{faq.question}</h3>
              <p className="text-sm text-[#52525b] leading-relaxed">{faq.answer}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SEO Footer */}
      <footer className="bg-[#f5f5f7] border-t border-black/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div className="space-y-2">
            <div className="font-extrabold text-[#1d1d1f] text-base">ApplyPulse</div>
            <p className="text-xs text-[#52525b] leading-relaxed">
              AI Career Operating System for auto applying to jobs across 125+ global
              and Indian portals, ATS resume optimization, direct HR outreach, and live
              interview prep.
            </p>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 pt-1">
              <ShieldCheck className="w-4 h-4" /> Safe, Match-Scored Job Automation
            </div>
            <p className="text-xs text-[#52525b] leading-relaxed pt-1">
              A platform from{" "}
              <a
                href="https://mapasoftec.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#1d1d1f] hover:text-indigo-700 underline decoration-black/20 underline-offset-2"
              >
                mapasoftec.com
              </a>{" "}
              · Need help?{" "}
              <a
                href="mailto:people.info@mapasoftec.com"
                className="font-semibold text-indigo-700 hover:text-indigo-800 no-underline"
              >
                people.info@mapasoftec.com
              </a>
            </p>
          </div>

          <div>
            <div className="font-bold text-[#1d1d1f] mb-3 text-xs uppercase tracking-wider">
              Free Tools
            </div>
            <ul className="space-y-2 pl-0 list-none text-xs">
              <li>
                <Link href="/free-ats-resume-checker" className="text-[#52525b] hover:text-indigo-700 no-underline">
                  Free ATS Resume Checker
                </Link>
              </li>
              <li>
                <a
                  href="#top"
                  onClick={(e) => {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="text-[#52525b] hover:text-indigo-700 no-underline"
                >
                  Student Full Access (₹0)
                </a>
              </li>
              <li>
                <a
                  href="#top"
                  onClick={(e) => {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="text-[#52525b] hover:text-indigo-700 no-underline"
                >
                  Working Professionals Portal
                </a>
              </li>
            </ul>
          </div>

          <div>
            <div className="font-bold text-[#1d1d1f] mb-3 text-xs uppercase tracking-wider">
              Auto Apply by Platform
            </div>
            <ul className="space-y-2 pl-0 list-none text-xs">
              {PLATFORM_SEO_PAGES.map((p) => (
                <li key={p.slug}>
                  <Link
                    href={`/auto-apply/${p.slug}`}
                    className="text-[#52525b] hover:text-indigo-700 no-underline"
                  >
                    {p.shortTitle}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="font-bold text-[#1d1d1f] mb-3 text-xs uppercase tracking-wider">
              Comparisons
            </div>
            <ul className="space-y-2 pl-0 list-none text-xs">
              {COMPETITOR_SEO_PAGES.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={`/vs/${c.slug}`}
                    className="text-[#52525b] hover:text-indigo-700 no-underline"
                  >
                    ApplyPulse vs {c.competitorName}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <MapaBrandFooter />
      </footer>
    </div>
  );
}
