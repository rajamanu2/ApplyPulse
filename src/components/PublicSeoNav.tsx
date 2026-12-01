import React from "react";
import Link from "next/link";
import { ArrowRight, Briefcase } from "lucide-react";
import { COMPETITOR_SEO_PAGES, PLATFORM_SEO_PAGES } from "@/lib/seo-config";

export function PublicSeoHeader() {
  return (
    <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-black/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 font-extrabold text-[#1d1d1f] no-underline"
        >
          <span className="inline-flex items-center justify-center rounded-xl bg-[#1d1d1f] text-white p-2">
            <Briefcase className="w-4 h-4" />
          </span>
          <span className="tracking-tight text-base">ApplyPulse</span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-[#52525b]">
          <Link
            href="/free-ats-resume-checker"
            className="text-indigo-700 hover:text-indigo-900 no-underline"
          >
            Free ATS Checker
          </Link>
          <Link
            href="/auto-apply/linkedin"
            className="hover:text-[#1d1d1f] no-underline"
          >
            LinkedIn
          </Link>
          <Link
            href="/auto-apply/naukri"
            className="hover:text-[#1d1d1f] no-underline"
          >
            Naukri
          </Link>
          <Link
            href="/auto-apply/workday"
            className="hover:text-[#1d1d1f] no-underline"
          >
            Workday
          </Link>
          <Link
            href="/vs/fastapply"
            className="hover:text-[#1d1d1f] no-underline"
          >
            vs FastApply
          </Link>
          <Link
            href="/vs/simplify"
            className="hover:text-[#1d1d1f] no-underline"
          >
            vs Simplify
          </Link>
        </nav>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] text-white px-4 py-2 text-xs font-semibold hover:bg-indigo-700 transition-colors no-underline"
        >
          Start Auto-Applying <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </header>
  );
}

export function PublicSeoFooter() {
  return (
    <footer className="bg-[#f5f5f7] border-t border-black/10 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
        <div className="space-y-2">
          <div className="font-extrabold text-sm text-[#1d1d1f]">ApplyPulse</div>
          <p className="text-[#52525b] leading-relaxed">
            AI Career OS for auto applying across 125+ Indian &amp; global job portals,
            ATS resume optimization, verified HR outreach, and live AI mock interviews.
          </p>
        </div>

        <div>
          <div className="font-bold text-[#1d1d1f] uppercase tracking-wider mb-3">
            Free Tools
          </div>
          <ul className="space-y-2 pl-0 list-none">
            <li>
              <Link href="/free-ats-resume-checker" className="text-[#52525b] hover:text-indigo-700 no-underline">
                Free ATS Resume Checker
              </Link>
            </li>
            <li>
              <Link href="/" className="text-[#52525b] hover:text-indigo-700 no-underline">
                Auto Apply Portal (₹0 Students)
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <div className="font-bold text-[#1d1d1f] uppercase tracking-wider mb-3">
            Auto Apply by Platform
          </div>
          <ul className="space-y-2 pl-0 list-none">
            {PLATFORM_SEO_PAGES.map((p) => (
              <li key={p.slug}>
                <Link href={`/auto-apply/${p.slug}`} className="text-[#52525b] hover:text-indigo-700 no-underline">
                  {p.shortTitle}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="font-bold text-[#1d1d1f] uppercase tracking-wider mb-3">
            Comparisons
          </div>
          <ul className="space-y-2 pl-0 list-none">
            {COMPETITOR_SEO_PAGES.map((c) => (
              <li key={c.slug}>
                <Link href={`/vs/${c.slug}`} className="text-[#52525b] hover:text-indigo-700 no-underline">
                  ApplyPulse vs {c.competitorName}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-black/5 py-4 text-center text-xs text-[#6e6e73]">
        © {new Date().getFullYear()} ApplyPulse Career OS. All rights reserved.
      </div>
    </footer>
  );
}
