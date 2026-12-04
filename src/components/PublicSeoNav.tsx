"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Building2,
  FileCheck2,
  Globe,
  Menu,
  Scale,
  X,
  Zap,
} from "lucide-react";
import { COMPETITOR_SEO_PAGES, PLATFORM_SEO_PAGES } from "@/lib/seo-config";
import {
  ApplyPulseEmblem,
  SakugaActionButton,
  SakugaSparkIcon,
} from "./SakugaNavEffects";
import { MapaBrandFooter } from "./MapaBrandFooter";

export function PublicSeoHeader() {
  const [navOpen, setNavOpen] = useState(false);

  return (
    <header className="sticky-top w-100 max-w-full" style={{ zIndex: 40 }}>
      <nav
        className="navbar navbar-expand-lg navbar-light navbar-editorial py-2 w-100 max-w-full"
        aria-label="Primary navigation"
      >
        <div className="container-fluid px-3 px-sm-4 px-xl-5">
          <Link
            href="/"
            className="navbar-brand sakuga-brand d-inline-flex align-items-center gap-2 fw-bold text-nowrap text-dark"
          >
            <ApplyPulseEmblem />
            <span className="tracking-tight" style={{ fontSize: "1.06rem" }}>
              ApplyPulse
            </span>
          </Link>

          <button
            className="navbar-toggler d-lg-none d-inline-flex align-items-center justify-content-center"
            type="button"
            aria-controls="applypulse-seo-nav"
            aria-expanded={navOpen}
            aria-label="Toggle navigation"
            onClick={() => setNavOpen((v) => !v)}
          >
            {navOpen ? (
              <X className="w-4 h-4 text-[#1d1d1f]" />
            ) : (
              <Menu className="w-4 h-4 text-[#1d1d1f]" />
            )}
          </button>

          <div
            id="applypulse-seo-nav"
            className={`collapse navbar-collapse ${navOpen ? "show" : ""}`}
          >
            <ul className="navbar-nav mx-lg-auto mb-3 mb-lg-0 pt-3 pt-lg-0 align-items-lg-center gap-1 gap-xl-2">
              <li className="nav-item">
                <Link
                  href="/free-ats-resume-checker"
                  onClick={() => setNavOpen(false)}
                  className="nav-link sakuga-nav-link sakuga-nav-featured d-inline-flex align-items-center gap-1.5 text-nowrap"
                >
                  <FileCheck2 className="w-4 h-4 sakuga-nav-icon" />
                  <span>Free ATS Checker</span>
                  <SakugaSparkIcon color="#6366f1" />
                </Link>
              </li>

              <li className="d-none d-lg-flex align-items-center" aria-hidden="true">
                <span className="sakuga-nav-divider" />
              </li>

              <li className="nav-item">
                <Link
                  href="/auto-apply/linkedin"
                  onClick={() => setNavOpen(false)}
                  className="nav-link sakuga-nav-link d-inline-flex align-items-center gap-1.5 text-nowrap"
                >
                  <Globe className="w-3.5 h-3.5 sakuga-nav-icon" />
                  <span>LinkedIn</span>
                </Link>
              </li>

              <li className="nav-item">
                <Link
                  href="/auto-apply/naukri"
                  onClick={() => setNavOpen(false)}
                  className="nav-link sakuga-nav-link d-inline-flex align-items-center gap-1.5 text-nowrap"
                >
                  <Briefcase className="w-3.5 h-3.5 sakuga-nav-icon" />
                  <span>Naukri</span>
                </Link>
              </li>

              <li className="nav-item">
                <Link
                  href="/auto-apply/workday"
                  onClick={() => setNavOpen(false)}
                  className="nav-link sakuga-nav-link d-inline-flex align-items-center gap-1.5 text-nowrap"
                >
                  <Building2 className="w-3.5 h-3.5 sakuga-nav-icon" />
                  <span>Workday</span>
                </Link>
              </li>

              <li className="d-none d-xl-flex align-items-center" aria-hidden="true">
                <span className="sakuga-nav-divider" />
              </li>

              <li className="nav-item">
                <Link
                  href="/vs/fastapply"
                  onClick={() => setNavOpen(false)}
                  className="nav-link sakuga-nav-link d-inline-flex align-items-center gap-1.5 text-nowrap"
                >
                  <Zap className="w-3.5 h-3.5 sakuga-nav-icon" />
                  <span>vs FastApply</span>
                </Link>
              </li>

              <li className="nav-item">
                <Link
                  href="/vs/simplify"
                  onClick={() => setNavOpen(false)}
                  className="nav-link sakuga-nav-link d-inline-flex align-items-center gap-1.5 text-nowrap"
                >
                  <Scale className="w-3.5 h-3.5 sakuga-nav-icon" />
                  <span>vs Simplify</span>
                </Link>
              </li>
            </ul>

            <div className="d-flex align-items-center gap-2 pt-2 pt-lg-0 pb-2 pb-lg-0 ms-lg-2">
              <SakugaActionButton
                href="/"
                variant="dark"
                onClick={() => setNavOpen(false)}
              >
                <span>Start Auto-Applying</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </SakugaActionButton>
            </div>
          </div>
        </div>
      </nav>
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
          <p className="text-[#52525b] leading-relaxed pt-1">
            A platform from{" "}
            <a
              href="https://mapasoftec.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#1d1d1f] hover:text-indigo-700 underline decoration-black/20 underline-offset-2"
            >
              mapasoftec.com
            </a>{" "}
            · Contact:{" "}
            <a
              href="mailto:people.info@mapasoftec.com"
              className="font-semibold text-indigo-700 hover:text-indigo-800 no-underline"
            >
              people.info@mapasoftec.com
            </a>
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
      <MapaBrandFooter />
    </footer>
  );
}
