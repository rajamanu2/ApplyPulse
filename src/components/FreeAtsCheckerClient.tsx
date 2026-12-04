"use client";

import React, { useState } from "react";
import Link from "next/link";
import { trackConversion } from "@/lib/analytics";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileSearch,
  Sparkles,
  XCircle,
} from "lucide-react";

interface PublicAtsResult {
  overallScore: number;
  grade: string;
  passProbabilityPct: number;
  wordCount: number;
  pillars: {
    skillsMatch: number;
    impactMetrics: number;
    sectionCompleteness: number;
    actionVerbs: number;
    roleAlignment: number;
  };
  matchedKeywords: string[];
  missingKeywords: string[];
  formatChecks: { label: string; passed: boolean; fix: string }[];
  quickFixes: string[];
}

const SAMPLE_RESUME = `Aarav Sharma
aarav.sharma@gmail.com | +91 98765 43210 | linkedin.com/in/aaravsharma | github.com/aaravsharma

EDUCATION
B.Tech in Computer Science, 2026 | CGPA: 8.7/10

TECHNICAL SKILLS
TypeScript, React, Next.js, Node.js, Python, SQL, PostgreSQL, REST API, Git, Docker

EXPERIENCE & PROJECTS
Software Engineering Intern — FinStack Labs
- Built a real-time analytics dashboard in React and Node.js serving 12,000+ monthly active users.
- Optimized PostgreSQL queries and Redis caching, reducing API latency by 42%.
- Automated CI/CD test pipelines with Docker and GitHub Actions, cutting deployment time by 55%.`;

const SAMPLE_JD = `We are hiring a Full Stack Software Engineer with strong TypeScript, React, Next.js, Node.js, PostgreSQL, AWS, Docker, Kubernetes, CI/CD, and System Design experience.`;

export function FreeAtsCheckerClient() {
  const [targetRole, setTargetRole] = useState("Full Stack Software Engineer");
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicAtsResult | null>(null);

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/public/ats-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetRole, resumeText, jobDescription }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to analyze resume.");
      } else {
        setResult(data.result);
        trackConversion("ats_check", {
          target_role: targetRole.trim() || "general",
        });
      }
    } catch {
      setError("Network error while scanning resume. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function fillSample() {
    setTargetRole("Full Stack Software Engineer");
    setResumeText(SAMPLE_RESUME);
    setJobDescription(SAMPLE_JD);
    setError(null);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
      <form
        onSubmit={handleAnalyze}
        className="lg:col-span-6 rounded-[28px] bg-white border border-black/10 p-6 sm:p-8 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#1d1d1f]">
            Paste Your Resume &amp; Target Job
          </h2>
          <button
            type="button"
            onClick={fillSample}
            className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 bg-indigo-50 px-3 py-1.5 rounded-full cursor-pointer"
          >
            Load Sample Resume
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#1d1d1f] mb-1.5">
            Target Job Title
          </label>
          <input
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="e.g., Software Engineer, AI Engineer, Salesforce Admin"
            className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm bg-[#fafafa] focus:bg-white focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#1d1d1f] mb-1.5">
            Resume Text (Copy &amp; Paste)
          </label>
          <textarea
            rows={9}
            required
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
            placeholder="Paste your resume text here (contact info, skills, experience, projects, education)..."
            className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm bg-[#fafafa] focus:bg-white focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#1d1d1f] mb-1.5">
            Target Job Description (Optional — improves keyword accuracy)
          </label>
          <textarea
            rows={4}
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste the LinkedIn, Naukri, or Workday job description..."
            className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm bg-[#fafafa] focus:bg-white focus:outline-none focus:border-indigo-500"
          />
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full bg-[#1d1d1f] hover:bg-indigo-700 text-white py-3.5 px-5 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
        >
          <FileSearch className="w-4 h-4" />
          {loading ? "Scanning 5 ATS Pillars..." : "Run Free ATS Resume Score"}
        </button>
      </form>

      <div className="lg:col-span-6 space-y-5">
        {!result ? (
          <div className="rounded-[28px] bg-[#f5f5f7] border border-black/5 p-8 text-center space-y-4">
            <div className="h-12 w-12 rounded-2xl bg-white border border-black/5 mx-auto flex items-center justify-center text-indigo-600">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-[#1d1d1f]">
              Your Instant 5-Pillar ATS Report Appears Here
            </h3>
            <p className="text-sm text-[#52525b] max-w-md mx-auto leading-relaxed">
              We score <strong>Skills Match (35)</strong>, <strong>Impact Metrics (20)</strong>,{" "}
              <strong>Section Completeness (20)</strong>, <strong>Action Verbs (15)</strong>, and{" "}
              <strong>Role Alignment (10)</strong> — identical to how Workday, Greenhouse,
              Lever, and Naukri ATS filters rank candidates.
            </p>
          </div>
        ) : (
          <div className="rounded-[28px] bg-white border border-black/10 p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-black/5">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                  ATS Readiness Score
                </div>
                <div className="text-4xl font-extrabold text-[#1d1d1f] mt-1">
                  {result.overallScore}
                  <span className="text-lg font-semibold text-[#6e6e73]">/100</span>
                </div>
              </div>
              <div className="text-right space-y-1">
                <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                  {result.grade}
                </span>
                <div className="text-xs text-[#52525b]">
                  Est. Recruiter Pass Rate:{" "}
                  <strong className="text-[#1d1d1f]">{result.passProbabilityPct}%</strong>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
              {[
                ["Skills", result.pillars.skillsMatch, 35],
                ["Impact", result.pillars.impactMetrics, 20],
                ["Sections", result.pillars.sectionCompleteness, 20],
                ["Verbs", result.pillars.actionVerbs, 15],
                ["Role Fit", result.pillars.roleAlignment, 10],
              ].map(([label, val, max]) => (
                <div
                  key={String(label)}
                  className="rounded-2xl bg-[#f5f5f7] border border-black/5 p-3"
                >
                  <div className="text-[11px] font-semibold text-[#6e6e73]">{label}</div>
                  <div className="text-base font-extrabold text-[#1d1d1f] mt-0.5">
                    {val}/{max}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[#6e6e73]">
                Matched Keywords ({result.matchedKeywords.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {result.matchedKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>

            {result.missingKeywords.length > 0 && (
              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-rose-700">
                  Missing Target Keywords ({result.missingKeywords.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.missingKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold"
                    >
                      + {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#6e6e73]">
                ATS Format &amp; Hygiene Checks
              </div>
              {result.formatChecks.map((check) => (
                <div
                  key={check.label}
                  className="flex items-start gap-2.5 text-xs bg-[#f5f5f7] rounded-xl px-3.5 py-2.5"
                >
                  {check.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold text-[#1d1d1f]">{check.label}</div>
                    {!check.passed && (
                      <div className="text-[#52525b] mt-0.5">{check.fix}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-4 space-y-2.5">
              <div className="text-xs font-bold text-indigo-900">
                Ready to auto-apply with this resume across 125+ portals?
              </div>
              <p className="text-xs text-indigo-800">
                Activate ApplyPulse to generate a 1-click Harvard ATS PDF, auto-apply on
                LinkedIn, Naukri, Workday &amp; Greenhouse, and email verified HRs automatically.
              </p>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-700 text-white px-4 py-2 text-xs font-semibold hover:bg-indigo-800 no-underline"
              >
                Start Auto-Applying Free <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
