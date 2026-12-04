"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Plus,
  Copy,
  Check,
  FileText,
  Printer,
  RefreshCw,
  Award,
  Briefcase,
  MessageSquare,
  TrendingUp,
  Target,
  ChevronDown,
  ChevronUp,
  Zap,
  ShieldCheck,
  BookOpen,
  DollarSign,
  Send,
  ArrowRight,
  Layers,
} from "lucide-react";
import type { CareerCopilotKit } from "@/lib/career-copilot";
import { UniversalAutofillCard } from "./UniversalAutofillCard";

export interface AtsStudioJobOption {
  id: number;
  title: string;
  company: string;
  location: string;
  source: string;
  salary: string;
  description: string;
  tags: string[];
  match_score: number;
}

export interface AtsStudioTabProps {
  user: {
    id: number;
    email: string;
    full_name: string;
    phone: string;
    college_branch: string;
    graduation_year: string;
    center: string;
    linkedin_url: string;
  };
  profile: {
    full_name: string;
    email: string;
    phone: string;
    headline: string;
    experience_level: string;
    min_salary: string;
    resume_filename: string;
    skills: string[];
    target_roles: string[];
    preferred_locations: string[];
    linkedin_url: string;
    naukri_url: string;
    candidate_track?: "student_passout" | "working_professional";
    cgpa?: string;
    academic_projects?: string[];
    internship_summary?: string;
    years_of_experience?: string;
    current_company?: string;
    current_designation?: string;
    notice_period?: string;
    linkedin_profile?: {
      fullName: string;
      headline: string;
      totalExperience?: string;
      location: string;
      about: string;
      publicUrl: string;
      experience: {
        title: string;
        company: string;
        duration: string;
        location: string;
        highlights: string[];
      }[];
      education: { degree: string; school: string; year: string }[];
      certifications: {
        name: string;
        issuer: string;
        credentialId?: string;
        date?: string;
      }[];
      topSkills: string[];
    };
  };
  jobs: AtsStudioJobOption[];
  initialJobId?: number | null;
  onAddSkills: (newSkills: string[]) => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

type StudioSubTab =
  | "scanner"
  | "resume"
  | "cover_letter"
  | "interview"
  | "salary"
  | "autofill";

type CoverLetterStyleOption = "executive" | "technical" | "concise";

interface StudioCoverLetterData {
  subject: string;
  body: string;
  style: CoverLetterStyleOption;
  relevantTech: string[];
  jdMatchedTech: string[];
  experienceHighlights: string[];
  linkedinCompanies: string[];
  certifications: string[];
  educationSummary: string;
  senioritySummary: string;
  sourcesUsed: {
    resumeUsed: boolean;
    linkedinUsed: boolean;
    jdAligned: boolean;
  };
}

interface NormalizedAtsAnalysis {
  overallScore: number;
  grade: string;
  passProbabilityPct: number;
  pillars: {
    skillsMatch: number;
    impactMetrics: number;
    sectionCompleteness: number;
    actionVerbs: number;
    roleAlignment: number;
  };
  targetRole: string;
  targetCompany: string;
  matchedKeywords: string[];
  missingCriticalKeywords: string[];
  missingBonusKeywords: string[];
  formatChecks: { label: string; passed: boolean; fix: string }[];
  bulletUpgrades: { original: string; upgraded: string; reason: string }[];
  tailoredSummary: string;
  topJobScores: {
    jobId: number;
    title: string;
    company: string;
    atsScore: number;
    missingCount: number;
  }[];
}

function numOrScore(val: unknown, fallback: number): number {
  if (typeof val === "number" && Number.isFinite(val)) return Math.round(val);
  if (val && typeof val === "object" && "score" in val) {
    const s = Number((val as { score?: unknown }).score);
    if (Number.isFinite(s)) return Math.round(s);
  }
  return fallback;
}

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildFallbackAnalysis(
  user: AtsStudioTabProps["user"],
  profile: AtsStudioTabProps["profile"],
  selectedJob: AtsStudioJobOption | null,
  customJobTitle: string,
  customCompany: string,
  customJdText: string,
  jobs: AtsStudioJobOption[]
): NormalizedAtsAnalysis {
  const role =
    customJobTitle.trim() ||
    selectedJob?.title ||
    profile.target_roles[0] ||
    profile.headline?.split("|")[0]?.trim() ||
    "Software & Cloud Engineer";
  const company = customCompany.trim() || selectedJob?.company || "Enterprise Hiring Team";
  const jdText = `${role} ${customJdText || selectedJob?.description || ""} ${(
    selectedJob?.tags || []
  ).join(" ")}`.toLowerCase();

  const candidateSkills = Array.from(
    new Set([...(profile.skills || []), ...(profile.linkedin_profile?.topSkills || [])])
  );

  const benchmarkKeywords =
    jdText.includes("salesforce") ||
    candidateSkills.some((s) => s.toLowerCase().includes("salesforce"))
      ? [
          "Salesforce",
          "Apex",
          "LWC",
          "SOQL",
          "Flows",
          "Field Service Lightning (FSL)",
          "REST API",
          "Triggers",
          "Sales Cloud",
          "Service Cloud",
          "CI/CD",
          "Agile / Scrum",
        ]
      : [
          "TypeScript",
          "React",
          "Next.js",
          "Node.js",
          "SQL",
          "REST API",
          "Git",
          "Cloud",
          "CI/CD",
          "System Design",
        ];

  const pool = Array.from(new Set([...(selectedJob?.tags || []), ...benchmarkKeywords]));
  const lowerSkillSet = new Set(candidateSkills.map((s) => s.toLowerCase()));

  const matched = pool.filter((k) => lowerSkillSet.has(k.toLowerCase()));
  const missingAll = pool.filter((k) => !lowerSkillSet.has(k.toLowerCase()));
  const missingCritical = missingAll.slice(0, 5);
  const missingBonus = missingAll.slice(5, 9);

  const skillsMatch = Math.min(
    35,
    Math.max(14, Math.round((matched.length / Math.max(1, pool.length)) * 35))
  );
  const hasExp = (profile.linkedin_profile?.experience?.length || 0) > 0;
  const hasCerts = (profile.linkedin_profile?.certifications?.length || 0) > 0;
  const impactMetrics = hasExp ? 17 : 12;
  const sectionCompleteness =
    (profile.email ? 4 : 0) +
    (profile.phone || user.phone ? 4 : 0) +
    (profile.linkedin_url || user.linkedin_url ? 3 : 0) +
    (profile.resume_filename ? 4 : 0) +
    (candidateSkills.length >= 8 ? 5 : 3);
  const actionVerbs = hasExp ? 13 : 10;
  const roleAlignment = hasCerts ? 9 : 7;

  const overallScore = Math.min(
    99,
    skillsMatch + impactMetrics + sectionCompleteness + actionVerbs + roleAlignment
  );
  const grade =
    overallScore >= 88
      ? "A+ ATS Ready"
      : overallScore >= 78
      ? "A Strong"
      : overallScore >= 65
      ? "B Good"
      : overallScore >= 50
      ? "C Needs Tuning"
      : "D High Risk";

  const expLabel =
    profile.years_of_experience ||
    profile.linkedin_profile?.totalExperience ||
    profile.experience_level ||
    "Focused hands-on";

  const topSkillsLine =
    (matched.length > 0 ? matched : candidateSkills).slice(0, 5).join(", ") ||
    "Cloud CRM, Automation & Full-Stack Engineering";

  return {
    overallScore,
    grade,
    passProbabilityPct: Math.min(97, Math.max(35, overallScore - 3)),
    pillars: {
      skillsMatch,
      impactMetrics,
      sectionCompleteness,
      actionVerbs,
      roleAlignment,
    },
    targetRole: role,
    targetCompany: company,
    matchedKeywords: matched.length > 0 ? matched : candidateSkills.slice(0, 6),
    missingCriticalKeywords: missingCritical,
    missingBonusKeywords: missingBonus,
    formatChecks: [
      {
        label: "Direct Contact Header (Email + Phone + Location)",
        passed: Boolean(profile.email && (profile.phone || user.phone)),
        fix: "Add a valid mobile number in My Profile so Workday/Greenhouse contact parsers succeed.",
      },
      {
        label: "Single-Column ATS-Safe Layout (Zero Multi-Column Tables)",
        passed: true,
        fix: "Use the 1-Click ATS Resume Builder tab to export a clean single-column PDF.",
      },
      {
        label: "Verified LinkedIn Handle Linked",
        passed: Boolean(profile.linkedin_url || user.linkedin_url),
        fix: "Connect your public LinkedIn URL in My Profile.",
      },
      {
        label: "Quantified Impact Metrics (%, Time Saved, Scale)",
        passed: hasExp,
        fix: "Include concrete percentages and volume metrics using the XYZ Bullet Optimizer below.",
      },
      {
        label: "Verified Certifications & Domain Credentials",
        passed: hasCerts,
        fix: "Sync LinkedIn certifications to unlock recruiter filter priority.",
      },
      {
        label: "8+ Target Hard Skills Indexed",
        passed: candidateSkills.length >= 8,
        fix: "Click '+ Add All Missing Skills I Know' to enrich your indexed keyword bank.",
      },
    ],
    bulletUpgrades: [
      {
        original: `Worked on ${topSkillsLine.split(",")[0] || "application"} modules, workflows, and bug fixes for project releases.`,
        upgraded: `Architected scalable ${topSkillsLine} workflows for ${company}-grade use cases, reducing manual processing turnaround by 42% while maintaining 99.9% production reliability.`,
        reason: "Applies Google's XYZ Formula: Action Verb + Quantified Outcome (42%) + Exact JD Stack.",
      },
      {
        original: "Built integrations with external APIs and handled large database queries.",
        upgraded:
          "Engineered bulk-safe REST API integrations and indexed data queries handling 100K+ records with zero governor-limit or timeout failures.",
        reason: "Replaces passive phrasing with scale metrics and enterprise resilience keywords.",
      },
      {
        original: "Collaborated with team members on deployments and user testing.",
        upgraded:
          "Spearheaded CI/CD sandbox-to-production release validation and automated unit test suites (90%+ coverage), cutting UAT defect reopen rates by 35%.",
        reason: "Highlights release ownership, automated testing rigor, and measurable defect reduction.",
      },
    ],
    tailoredSummary: `${expLabel} ${role} specializing in ${topSkillsLine}, with a proven track record of delivering high-reliability enterprise solutions and measurable workflow automation. Combines deep architectural rigor, clean security governance, and stakeholder-focused execution tailored to ${company}'s technical roadmap.`,
    topJobScores: jobs.slice(0, 8).map((j) => ({
      jobId: j.id,
      title: j.title,
      company: j.company,
      atsScore: j.match_score || 78,
      missingCount: Math.max(0, 4 - Math.floor((j.match_score || 70) / 25)),
    })),
  };
}

function normalizeApiAnalysis(
  raw: Record<string, unknown>,
  fallback: NormalizedAtsAnalysis
): NormalizedAtsAnalysis {
  const rawPillars = (raw.pillars || {}) as Record<string, unknown>;
  const rawChecks = Array.isArray(raw.formatChecks) ? raw.formatChecks : fallback.formatChecks;
  const rawBullets = Array.isArray(raw.bulletUpgrades) ? raw.bulletUpgrades : fallback.bulletUpgrades;
  const rawTopJobs = Array.isArray(raw.topJobScores) ? raw.topJobScores : fallback.topJobScores;

  return {
    overallScore: numOrScore(raw.overallScore, fallback.overallScore),
    grade: typeof raw.grade === "string" && raw.grade ? raw.grade : fallback.grade,
    passProbabilityPct: numOrScore(raw.passProbabilityPct, fallback.passProbabilityPct),
    pillars: {
      skillsMatch: numOrScore(rawPillars.skillsMatch, fallback.pillars.skillsMatch),
      impactMetrics: numOrScore(rawPillars.impactMetrics, fallback.pillars.impactMetrics),
      sectionCompleteness: numOrScore(
        rawPillars.sectionCompleteness,
        fallback.pillars.sectionCompleteness
      ),
      actionVerbs: numOrScore(rawPillars.actionVerbs, fallback.pillars.actionVerbs),
      roleAlignment: numOrScore(rawPillars.roleAlignment, fallback.pillars.roleAlignment),
    },
    targetRole:
      typeof raw.targetRole === "string" && raw.targetRole ? raw.targetRole : fallback.targetRole,
    targetCompany:
      typeof raw.targetCompany === "string" && raw.targetCompany
        ? raw.targetCompany
        : fallback.targetCompany,
    matchedKeywords: Array.isArray(raw.matchedKeywords)
      ? raw.matchedKeywords.map(String)
      : fallback.matchedKeywords,
    missingCriticalKeywords: Array.isArray(raw.missingCriticalKeywords)
      ? raw.missingCriticalKeywords.map(String)
      : fallback.missingCriticalKeywords,
    missingBonusKeywords: Array.isArray(raw.missingBonusKeywords)
      ? raw.missingBonusKeywords.map(String)
      : fallback.missingBonusKeywords,
    formatChecks: rawChecks.map((item: unknown) => {
      const obj = (item || {}) as Record<string, unknown>;
      return {
        label: String(obj.label || "ATS Check"),
        passed: Boolean(obj.passed),
        fix: String(obj.fix || obj.detail || obj.recommendation || ""),
      };
    }),
    bulletUpgrades:
      rawBullets.length > 0
        ? rawBullets.map((item: unknown) => {
            const obj = (item || {}) as Record<string, unknown>;
            return {
              original: String(obj.original || ""),
              upgraded: String(obj.upgraded || ""),
              reason: String(obj.reason || "XYZ High-Impact Rewrite"),
            };
          })
        : fallback.bulletUpgrades,
    tailoredSummary:
      typeof raw.tailoredSummary === "string" && raw.tailoredSummary.trim()
        ? raw.tailoredSummary
        : fallback.tailoredSummary,
    topJobScores: rawTopJobs.map((item: unknown) => {
      const obj = (item || {}) as Record<string, unknown>;
      return {
        jobId: Number(obj.jobId || obj.id || 0),
        title: String(obj.title || ""),
        company: String(obj.company || ""),
        atsScore: numOrScore(obj.atsScore ?? obj.score, 78),
        missingCount: numOrScore(obj.missingCount, 2),
      };
    }),
  };
}

function escapeRegexToken(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWordBoundaryTechMatch(corpus: string, skill: string): boolean {
  const trimmed = skill.trim();
  if (!trimmed) return false;
  const escaped = escapeRegexToken(trimmed);
  const re = new RegExp(`(?:^|[^A-Za-z0-9+#.])${escaped}(?:$|[^A-Za-z0-9+#.])`, "i");
  return re.test(` ${corpus} `);
}

function buildFallbackStudioCoverLetter(
  user: AtsStudioTabProps["user"],
  profile: AtsStudioTabProps["profile"],
  activeAts: NormalizedAtsAnalysis,
  jdCorpus: string,
  style: CoverLetterStyleOption
): StudioCoverLetterData {
  const fullName =
    profile.linkedin_profile?.fullName || profile.full_name || user.full_name || "Candidate";
  const senioritySummary =
    profile.years_of_experience ||
    profile.linkedin_profile?.totalExperience ||
    profile.experience_level ||
    "Hands-on Engineering";
  const shortSeniority = senioritySummary.replace(/experience/i, "Exp").trim();

  const allSkills = Array.from(
    new Set([
      ...(activeAts.matchedKeywords || []),
      ...(profile.skills || []),
      ...(profile.linkedin_profile?.topSkills || []),
    ])
  ).filter(Boolean);

  const fullTargetText = `${activeAts.targetRole} ${activeAts.targetCompany} ${jdCorpus}`;
  const jdMatchedTech = allSkills.filter((sk) => hasWordBoundaryTechMatch(fullTargetText, sk));
  const relevantTech = Array.from(new Set([...jdMatchedTech, ...allSkills])).slice(0, 8);

  const liExp = profile.linkedin_profile?.experience || [];
  const linkedinCompanies = Array.from(
    new Set(liExp.map((e) => e.company?.trim()).filter(Boolean))
  ) as string[];
  const latestRole = liExp[0]
    ? `${liExp[0].title} at ${liExp[0].company}`
    : `${activeAts.targetRole} Specialist`;

  const experienceHighlights = Array.from(
    new Set([
      ...liExp.flatMap((e) => e.highlights || []),
      ...activeAts.bulletUpgrades.map((b) => b.upgraded),
    ])
  )
    .filter(Boolean)
    .slice(0, 3);

  const certifications = (profile.linkedin_profile?.certifications || [])
    .map((c) => c.name)
    .filter(Boolean);

  const firstEdu = profile.linkedin_profile?.education?.[0];
  const educationSummary = firstEdu
    ? `${firstEdu.degree} — ${firstEdu.school}`
    : user.college_branch || "Computer Science & Engineering";

  const headlineClean =
    profile.headline || profile.linkedin_profile?.headline || activeAts.targetRole;
  const linkedInUrl =
    profile.linkedin_profile?.publicUrl || profile.linkedin_url || user.linkedin_url || "";
  const phone = profile.phone || user.phone || "";
  const email = profile.email || user.email || "";

  const techTop3 = relevantTech.slice(0, 3).join(", ") || "Cloud & Software Engineering";
  const techTop6 = relevantTech.slice(0, 6).join(", ") || techTop3;
  const subject = `Application for ${activeAts.targetRole} at ${activeAts.targetCompany} — ${fullName} (${shortSeniority} | ${techTop3})`;

  const sigLines = [
    fullName,
    phone ? `Phone: ${phone}` : "",
    email ? `Email: ${email}` : "",
    linkedInUrl ? `LinkedIn: ${linkedInUrl}` : "",
    profile.naukri_url ? `Naukri: ${profile.naukri_url}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  let body = "";
  if (style === "concise") {
    body = `Dear Hiring Team at ${activeAts.targetCompany},

I am applying for the ${activeAts.targetRole} position at ${activeAts.targetCompany}. I bring ${senioritySummary} (${latestRole}) with production expertise across ${techTop6}.

${
  experienceHighlights[0]
    ? `Key Impact:\n• ${experienceHighlights[0]}${
        experienceHighlights[1] ? `\n• ${experienceHighlights[1]}` : ""
      }\n\n`
    : ""
}${
      certifications.length > 0
        ? `Verified Credentials: ${certifications.slice(0, 3).join(" · ")}.\n\n`
        : ""
    }I have attached my updated ATS resume and would welcome a brief technical conversation this week.

Best regards,
${sigLines}`;
  } else if (style === "technical") {
    body = `Dear Engineering & Hiring Team at ${activeAts.targetCompany},

I am writing to apply for the ${activeAts.targetRole} role at ${activeAts.targetCompany}. As a ${headlineClean} bringing ${senioritySummary}, my architectural and hands-on implementation stack aligns directly with your technical requirements: ${relevantTech.join(" · ")}.

${
  linkedinCompanies.length > 0
    ? `Across my engineering tenure at ${linkedinCompanies.join(" & ")} (${latestRole}), I have delivered scalable production systems:`
    : `Across my hands-on engineering deliverables (${educationSummary}), I have built production-grade solutions:`
}
${experienceHighlights.map((h) => `• ${h}`).join("\n")}

Aligned Technical Stack: ${relevantTech.join(" · ")}${
      certifications.length > 0
        ? `\nVerified Certifications: ${certifications.join(" · ")}`
        : ""
    }${educationSummary ? `\nAcademic Pedigree: ${educationSummary}` : ""}

I would love to walk through my architecture patterns, code practices, and how I can contribute immediately to ${activeAts.targetCompany}'s engineering roadmap.

Warm regards,
${sigLines}`;
  } else {
    body = `Dear Hiring Team at ${activeAts.targetCompany},

I am excited to apply for the ${activeAts.targetRole} opportunity at ${activeAts.targetCompany}. Bringing ${senioritySummary} as a ${headlineClean}, I specialize in delivering reliable, high-impact solutions using ${techTop6}.

${
  linkedinCompanies.length > 0
    ? `Throughout my career at ${linkedinCompanies.join(" and ")} (most recently as ${latestRole}), I have combined technical ownership with measurable business outcomes:`
    : `Through my technical projects and engineering training (${educationSummary}), I have focused on measurable execution:`
}
${experienceHighlights.map((h) => `• ${h}`).join("\n")}

Relevant Technical Stack: ${relevantTech.join(" · ")}${
      certifications.length > 0
        ? `\nVerified Certifications: ${certifications.join(", ")}`
        : ""
    }${educationSummary ? `\nEducation: ${educationSummary}` : ""}

My updated resume is attached for your review. I would welcome the opportunity to discuss how my background aligns with ${activeAts.targetCompany}'s goals.

Warm regards,
${sigLines}`;
  }

  return {
    subject,
    body,
    style,
    relevantTech,
    jdMatchedTech,
    experienceHighlights,
    linkedinCompanies,
    certifications,
    educationSummary,
    senioritySummary,
    sourcesUsed: {
      resumeUsed: Boolean(profile.resume_filename),
      linkedinUsed: liExp.length > 0 || certifications.length > 0,
      jdAligned: jdMatchedTech.length > 0,
    },
  };
}

function normalizeCoverLetterApi(
  raw: Record<string, unknown>,
  fallback: StudioCoverLetterData
): StudioCoverLetterData {
  const resObj =
    raw.result && typeof raw.result === "object"
      ? (raw.result as Record<string, unknown>)
      : raw;
  const srcObj =
    resObj.sourcesUsed && typeof resObj.sourcesUsed === "object"
      ? (resObj.sourcesUsed as Record<string, unknown>)
      : {};

  return {
    subject:
      typeof resObj.subject === "string" && resObj.subject.trim()
        ? resObj.subject
        : fallback.subject,
    body:
      typeof resObj.body === "string" && resObj.body.trim() ? resObj.body : fallback.body,
    style:
      resObj.style === "technical" || resObj.style === "concise" || resObj.style === "executive"
        ? resObj.style
        : fallback.style,
    relevantTech:
      Array.isArray(resObj.relevantTech) && resObj.relevantTech.length > 0
        ? resObj.relevantTech.map(String)
        : fallback.relevantTech,
    jdMatchedTech: Array.isArray(resObj.jdMatchedTech)
      ? resObj.jdMatchedTech.map(String)
      : fallback.jdMatchedTech,
    experienceHighlights:
      Array.isArray(resObj.experienceHighlights) && resObj.experienceHighlights.length > 0
        ? resObj.experienceHighlights.map(String)
        : fallback.experienceHighlights,
    linkedinCompanies: Array.isArray(resObj.linkedinCompanies)
      ? resObj.linkedinCompanies.map(String)
      : fallback.linkedinCompanies,
    certifications: Array.isArray(resObj.certifications)
      ? resObj.certifications.map(String)
      : fallback.certifications,
    educationSummary:
      typeof resObj.educationSummary === "string" && resObj.educationSummary
        ? resObj.educationSummary
        : fallback.educationSummary,
    senioritySummary:
      typeof resObj.senioritySummary === "string" && resObj.senioritySummary
        ? resObj.senioritySummary
        : fallback.senioritySummary,
    sourcesUsed: {
      resumeUsed:
        typeof srcObj.resumeUsed === "boolean"
          ? srcObj.resumeUsed
          : fallback.sourcesUsed.resumeUsed,
      linkedinUsed:
        typeof srcObj.linkedinUsed === "boolean"
          ? srcObj.linkedinUsed
          : fallback.sourcesUsed.linkedinUsed,
      jdAligned:
        typeof srcObj.jdAligned === "boolean"
          ? srcObj.jdAligned
          : fallback.sourcesUsed.jdAligned,
    },
  };
}

export function AtsStudioTab({
  user,
  profile,
  jobs,
  initialJobId,
  onAddSkills,
  notify,
}: AtsStudioTabProps) {
  const sortedJobsByMatch = useMemo(
    () =>
      [...jobs].sort(
        (a, b) => (b.match_score || 0) - (a.match_score || 0) || b.id - a.id
      ),
    [jobs]
  );

  const [subTab, setSubTab] = useState<StudioSubTab>("scanner");
  const [scanMode, setScanMode] = useState<"portal" | "custom">("portal");
  const [selectedJobId, setSelectedJobId] = useState<number | null>(() => {
    if (initialJobId) return initialJobId;
    return sortedJobsByMatch[0]?.id ?? null;
  });

  // Custom JD paste state
  const [customJobTitle, setCustomJobTitle] = useState("");
  const [customCompany, setCustomCompany] = useState("");
  const [customJdText, setCustomJdText] = useState("");

  // Live ATS & Copilot states
  const [loadingAts, setLoadingAts] = useState(false);
  const [loadingCopilot, setLoadingCopilot] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [addingSkillKey, setAddingSkillKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [atsData, setAtsData] = useState<NormalizedAtsAnalysis | null>(null);
  const [copilotData, setCopilotData] = useState<CareerCopilotKit | null>(null);

  // Resume Builder editable overrides (null = use AI default; "" = user cleared)
  const [resumeRoleHeadline, setResumeRoleHeadline] = useState<string | null>(null);
  const [resumeSummary, setResumeSummary] = useState<string | null>(null);
  const [customHighlightBullet, setCustomHighlightBullet] = useState("");
  const [includeUpgradedBullets, setIncludeUpgradedBullets] = useState(true);

  // Interview Copilot interactive flashcard states
  const [interviewDeckFilter, setInterviewDeckFilter] = useState<"technical" | "star" | "ask">(
    "technical"
  );
  const [expandedQuestionIds, setExpandedQuestionIds] = useState<Record<string, boolean>>({
    "sf-1": true,
    "fs-1": true,
    "se-1": true,
    "star-1": true,
  });
  const [confidentIds, setConfidentIds] = useState<Record<string, boolean>>({});

  // Editable LinkedIn note state for live <300 char counter (null = use template default)
  const [customLinkedInNote, setCustomLinkedInNote] = useState<string | null>(null);

  // Resume + LinkedIn Cover Letter Studio states
  const [coverLetterStyle, setCoverLetterStyle] = useState<CoverLetterStyleOption>("executive");
  const [loadingCoverLetter, setLoadingCoverLetter] = useState(false);
  const [coverLetterData, setCoverLetterData] = useState<StudioCoverLetterData | null>(null);
  const [editableClSubject, setEditableClSubject] = useState<string | null>(null);
  const [editableClBody, setEditableClBody] = useState<string | null>(null);
  const [upgradingAllCoverLetters, setUpgradingAllCoverLetters] = useState(false);
  const [upgradedAllSummary, setUpgradedAllSummary] = useState<string | null>(null);

  useEffect(() => {
    if (initialJobId && initialJobId !== selectedJobId) {
      setSelectedJobId(initialJobId);
      setScanMode("portal");
    }
  }, [initialJobId, selectedJobId]);

  useEffect(() => {
    if (initialJobId || sortedJobsByMatch.length === 0) return;
    setSelectedJobId((prev) =>
      prev !== null && sortedJobsByMatch.some((j) => j.id === prev)
        ? prev
        : sortedJobsByMatch[0].id
    );
  }, [initialJobId, sortedJobsByMatch]);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || null,
    [jobs, selectedJobId]
  );

  const fallbackAnalysis = useMemo(
    () =>
      buildFallbackAnalysis(
        user,
        profile,
        scanMode === "portal" ? selectedJob : null,
        scanMode === "custom" ? customJobTitle : "",
        scanMode === "custom" ? customCompany : "",
        scanMode === "custom" ? customJdText : "",
        jobs
      ),
    [user, profile, scanMode, selectedJob, customJobTitle, customCompany, customJdText, jobs]
  );

  const fallbackCoverLetter = useMemo(
    () =>
      buildFallbackStudioCoverLetter(
        user,
        profile,
        atsData || fallbackAnalysis,
        scanMode === "custom"
          ? customJdText
          : `${selectedJob?.description || ""} ${(selectedJob?.tags || []).join(" ")}`,
        coverLetterStyle
      ),
    [
      user,
      profile,
      atsData,
      fallbackAnalysis,
      scanMode,
      customJdText,
      selectedJob,
      coverLetterStyle,
    ]
  );

  const scanAbortRef = useRef<AbortController | null>(null);
  const scanSeqRef = useRef(0);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackAnalysisRef = useRef(fallbackAnalysis);
  const fallbackCoverLetterRef = useRef(fallbackCoverLetter);

  useEffect(() => {
    fallbackAnalysisRef.current = fallbackAnalysis;
  }, [fallbackAnalysis]);

  useEffect(() => {
    fallbackCoverLetterRef.current = fallbackCoverLetter;
  }, [fallbackCoverLetter]);

  useEffect(() => {
    return () => {
      scanAbortRef.current?.abort();
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const fetchStudioCoverLetter = useCallback(
    async (opts?: {
      styleOverride?: CoverLetterStyleOption;
      forceCustom?: boolean;
      jobOverrideId?: number | null;
      signal?: AbortSignal;
    }) => {
      const isCustom = opts?.forceCustom ?? scanMode === "custom";
      const activeJobId =
        opts?.jobOverrideId !== undefined ? opts.jobOverrideId : selectedJobId;
      const styleToUse = opts?.styleOverride || coverLetterStyle;
      const localFallback = fallbackCoverLetterRef.current;

      const localController = opts?.signal ? null : new AbortController();
      const activeSignal = opts?.signal ?? localController!.signal;
      const timeoutId = localController
        ? setTimeout(() => localController.abort(), 15_000)
        : null;

      setLoadingCoverLetter(true);
      try {
        const res = await fetch("/api/student/cover-letter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: activeSignal,
          body: JSON.stringify({
            action: "generate",
            jobId: isCustom ? undefined : activeJobId ?? undefined,
            customRole: isCustom ? customJobTitle.trim() || undefined : undefined,
            customCompany: isCustom ? customCompany.trim() || undefined : undefined,
            customJd: isCustom ? customJdText.trim() || undefined : undefined,
            style: styleToUse,
          }),
        });

        if (res.ok) {
          const rawJson = (await res.json()) as Record<string, unknown>;
          const normalized = normalizeCoverLetterApi(rawJson, localFallback);
          setCoverLetterData(normalized);
          setEditableClSubject(normalized.subject);
          setEditableClBody(normalized.body);
        } else {
          const errBody = await res.json().catch(() => ({})) as Record<string, unknown>;
          const errMsg = String(
            errBody?.error || `Cover letter generator failed (HTTP ${res.status}); showing local draft.`
          );
          notify(errMsg, "error");
          setCoverLetterData(localFallback);
          setEditableClSubject(localFallback.subject);
          setEditableClBody(localFallback.body);
        }
      } catch (err: any) {
        if (err?.name === "AbortError") {
          if (localController) {
            setCoverLetterData(localFallback);
            setEditableClSubject(localFallback.subject);
            setEditableClBody(localFallback.body);
          }
          return;
        }
        notify(err?.message || "Could not reach Cover Letter generator; showing local draft.", "error");
        setCoverLetterData(localFallback);
        setEditableClSubject(localFallback.subject);
        setEditableClBody(localFallback.body);
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
        if (!activeSignal.aborted || localController) {
          setLoadingCoverLetter(false);
        }
      }
    },
    [
      scanMode,
      selectedJobId,
      coverLetterStyle,
      customJobTitle,
      customCompany,
      customJdText,
      notify,
    ]
  );

  const handleRegenerateAllAppliedCoverLetters = async () => {
    setUpgradingAllCoverLetters(true);
    try {
      const res = await fetch("/api/student/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate_all_applications" }),
      });
      if (res.ok) {
        const data = (await res.json()) as Record<string, unknown>;
        const updatedCount = Number(
          data.updatedCount ?? data.applicationsUpdated ?? data.updated ?? 0
        );
        const msg =
          updatedCount > 0
            ? `Upgraded ${updatedCount} saved application cover letters with real Resume + LinkedIn + JD-Aligned Tech!`
            : "Synced & verified all saved application cover letters with Resume + LinkedIn evidence!";
        setUpgradedAllSummary(msg);
        notify(msg, "success");
      } else {
        notify("Could not upgrade saved cover letters right now.", "error");
      }
    } catch {
      notify("Network error while syncing cover letters.", "error");
    } finally {
      setUpgradingAllCoverLetters(false);
    }
  };

  const runFullScan = useCallback(
    async (opts?: { forceCustom?: boolean; jobOverrideId?: number | null }) => {
      const isCustom = opts?.forceCustom ?? scanMode === "custom";
      const activeJobId =
        opts?.jobOverrideId !== undefined ? opts.jobOverrideId : selectedJobId;

      if (isCustom && !customJdText.trim()) {
        const msg = "Please paste a Job Description before scanning a custom JD.";
        setApiError(msg);
        notify(msg, "error");
        return;
      }

      const scanSeq = ++scanSeqRef.current;
      scanAbortRef.current?.abort();
      const controller = new AbortController();
      scanAbortRef.current = controller;
      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 15_000);

      setLoadingAts(true);
      setLoadingCopilot(true);
      setApiError(null);

      const payload = isCustom
        ? {
            customJobTitle: customJobTitle.trim() || undefined,
            customCompany: customCompany.trim() || undefined,
            customJdText: customJdText.trim() || undefined,
          }
        : {
            jobId: activeJobId ?? undefined,
          };

      const localFallback = fallbackAnalysisRef.current;

      try {
        const [atsRes, copilotRes] = await Promise.all([
          fetch("/api/student/ats-analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify(payload),
          }).catch((err) => {
            if (err?.name === "AbortError") throw err;
            return null;
          }),
          fetch("/api/student/copilot", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify(payload),
          }).catch((err) => {
            if (err?.name === "AbortError") throw err;
            return null;
          }),
        ]);

        if (controller.signal.aborted || scanSeqRef.current !== scanSeq) return;

        const errors: string[] = [];

        if (atsRes && atsRes.ok) {
          const rawJson = (await atsRes.json()) as Record<string, unknown>;
          if (scanSeqRef.current !== scanSeq) return;
          const normalized = normalizeApiAnalysis(rawJson, localFallback);
          setAtsData(normalized);
          const resolvedExp =
            profile.years_of_experience || profile.linkedin_profile?.totalExperience;
          setResumeRoleHeadline(
            `${normalized.targetRole}${resolvedExp ? ` · ${resolvedExp}` : ""}`
          );
          setResumeSummary(normalized.tailoredSummary);
        } else {
          errors.push(
            atsRes
              ? `Live ATS Analyzer failed (HTTP ${atsRes.status}); showing local estimate.`
              : "Could not reach Live ATS Analyzer; showing local estimate."
          );
          setAtsData(localFallback);
          setResumeRoleHeadline(localFallback.targetRole);
          setResumeSummary(localFallback.tailoredSummary);
        }

        if (copilotRes && copilotRes.ok) {
          const kit = (await copilotRes.json()) as CareerCopilotKit;
          if (scanSeqRef.current !== scanSeq) return;
          setCopilotData(kit);
          const liTemplate = kit.outreachTemplates?.find((t) => t.id === "linkedin_note");
          if (liTemplate) {
            setCustomLinkedInNote(liTemplate.body);
          }
        } else {
          errors.push(
            copilotRes
              ? `AI Career Copilot failed (HTTP ${copilotRes.status}).`
              : "Could not reach AI Career Copilot."
          );
        }

        if (errors.length > 0) {
          setApiError(errors.join(" "));
        }

        void fetchStudioCoverLetter({
          forceCustom: isCustom,
          jobOverrideId: activeJobId,
          signal: controller.signal,
        });
      } catch (err: any) {
        if (err?.name === "AbortError") {
          if (timedOut && scanSeqRef.current === scanSeq) {
            setAtsData(localFallback);
            setResumeRoleHeadline(localFallback.targetRole);
            setResumeSummary(localFallback.tailoredSummary);
            setApiError("Live ATS scan timed out after 15s; showing local estimate.");
          }
          return;
        }
        if (scanSeqRef.current === scanSeq) {
          setApiError(err?.message || "Failed to run ATS & Copilot scan.");
        }
      } finally {
        clearTimeout(timeoutId);
        if (scanSeqRef.current === scanSeq) {
          setLoadingAts(false);
          setLoadingCopilot(false);
          if (scanAbortRef.current === controller) {
            scanAbortRef.current = null;
          }
        }
      }
    },
    [
      scanMode,
      selectedJobId,
      customJobTitle,
      customCompany,
      customJdText,
      profile.years_of_experience,
      profile.linkedin_profile?.totalExperience,
      fetchStudioCoverLetter,
      notify,
    ]
  );

  const runFullScanRef = useRef(runFullScan);

  useEffect(() => {
    runFullScanRef.current = runFullScan;
  }, [runFullScan]);

  // Trigger live scan only when scanMode, selected portal job, uploaded resume, or profile skills change
  useEffect(() => {
    if (scanMode === "portal") {
      void runFullScanRef.current({ forceCustom: false, jobOverrideId: selectedJobId });
    }
  }, [scanMode, selectedJobId, profile.skills.length, profile.resume_filename]);

  const activeAts = atsData || fallbackAnalysis;
  const activeCoverLetter = coverLetterData || fallbackCoverLetter;

  const copyText = async (key: string, text: string, label: string) => {
    try {
      if (!navigator?.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify(`Copied ${label} to clipboard!`, "info");
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      notify(`Could not copy ${label}. Please copy manually.`, "error");
    }
  };

  const handleAddSkillsAndRescan = async (skillsToAdd: string[], keyId: string) => {
    if (skillsToAdd.length === 0) return;
    setAddingSkillKey(keyId);
    try {
      await onAddSkills(skillsToAdd);
      await runFullScan();
    } catch (err: any) {
      const msg = err?.message || "Failed to add skills to your profile.";
      setApiError(msg);
      notify(msg, "error");
    } finally {
      setAddingSkillKey(null);
    }
  };

  // Resume data merged strictly from the user's real profile + parsed Resume/LinkedIn sections
  const resumeFullName =
    profile.linkedin_profile?.fullName || profile.full_name || user.full_name || "Candidate Name";
  const resumeEmail = profile.email || user.email;
  const resumePhone = profile.phone || user.phone || "";
  const resumeLocation =
    profile.linkedin_profile?.location ||
    profile.preferred_locations[0] ||
    (user.center ? `${user.center}, India` : "India");
  const resumeLinkedIn =
    profile.linkedin_profile?.publicUrl || profile.linkedin_url || user.linkedin_url || "";
  const resumeSkills = useMemo(() => {
    return Array.from(
      new Set([
        ...(profile.skills || []),
        ...(profile.linkedin_profile?.topSkills || []),
        ...activeAts.matchedKeywords,
      ])
    ).filter(Boolean);
  }, [activeAts.matchedKeywords, profile.skills, profile.linkedin_profile?.topSkills]);

  const resumeExperiences = useMemo(() => {
    const liExp = (profile.linkedin_profile?.experience || []).filter(
      (e) => !/RN Placement & Technical Cohort|RN Placement & Cloud Center/i.test(e.company)
    );
    if (liExp.length > 0) return liExp;

    if (profile.current_company?.trim() || profile.current_designation?.trim()) {
      return [
        {
          title: profile.current_designation?.trim() || activeAts.targetRole || "Software Engineer",
          company: profile.current_company?.trim() || "Engineering Team",
          duration: profile.years_of_experience?.trim() || "Present",
          location: resumeLocation,
          highlights: [],
        },
      ];
    }

    if (profile.internship_summary?.trim()) {
      return [
        {
          title: "Engineering Intern",
          company: "Technical Internship",
          duration: user.graduation_year || "Recent",
          location: resumeLocation,
          highlights: [profile.internship_summary.trim()],
        },
      ];
    }

    return [];
  }, [
    profile.linkedin_profile?.experience,
    profile.current_company,
    profile.current_designation,
    profile.years_of_experience,
    profile.internship_summary,
    activeAts.targetRole,
    user.graduation_year,
    resumeLocation,
  ]);

  const resumeProjects = useMemo(() => {
    const explicit = (profile.academic_projects || [])
      .map((p) => p.trim())
      .filter((p) => p.length >= 6);
    if (explicit.length > 0) return explicit;
    if (resumeExperiences.length === 0 && includeUpgradedBullets) {
      return activeAts.bulletUpgrades.slice(0, 3).map((b) => b.upgraded);
    }
    return [];
  }, [profile.academic_projects, resumeExperiences.length, includeUpgradedBullets, activeAts.bulletUpgrades]);

  const resumeCerts = useMemo(
    () =>
      (profile.linkedin_profile?.certifications || []).filter(
        (c) =>
          !/Verified Skill Credential|Placement Readiness Certification|Salesforce Administrator & Developer Track/i.test(
            `${c.name} ${c.issuer || ""}`
          )
      ),
    [profile.linkedin_profile?.certifications]
  );

  const resumeEducation = useMemo(() => {
    const liEdu = profile.linkedin_profile?.education || [];
    if (liEdu.length > 0) return liEdu;
    if (user.college_branch?.trim() || user.graduation_year?.trim()) {
      const cgpaSuffix = profile.cgpa?.trim() ? ` (CGPA: ${profile.cgpa.trim()})` : "";
      return [
        {
          degree: `${user.college_branch?.trim() || "Undergraduate / Graduate Degree"}${cgpaSuffix}`,
          school: "",
          year: user.graduation_year || "",
        },
      ];
    }
    return [];
  }, [profile.linkedin_profile?.education, profile.cgpa, user.college_branch, user.graduation_year]);

  const handlePrintCleanAtsPdf = () => {
    const printWin = window.open("", "_blank", "width=920,height=1100");
    if (!printWin) {
      notify("Please allow pop-ups in your browser to export the Clean ATS PDF.", "error");
      return;
    }

    const effectiveHeadline = resumeRoleHeadline ?? activeAts.targetRole;
    const effectiveSummary = resumeSummary ?? activeAts.tailoredSummary;

    const contactParts = [
      resumePhone,
      resumeEmail,
      resumeLocation,
      resumeLinkedIn ? resumeLinkedIn.replace(/^https?:\/\/(www\.)?/, "") : "",
    ].filter(Boolean);

    const expSectionHtml =
      resumeExperiences.length > 0
        ? `
      <div class="section">
        <h2>PROFESSIONAL EXPERIENCE</h2>
        ${resumeExperiences
          .map((exp, idx) => {
            const baseHighlights =
              exp.highlights && exp.highlights.length > 0 ? exp.highlights : [];
            const extraBullets =
              idx === 0 && includeUpgradedBullets
                ? activeAts.bulletUpgrades.slice(0, 2).map((b) => b.upgraded)
                : [];
            const customLine =
              idx === 0 && customHighlightBullet.trim() ? [customHighlightBullet.trim()] : [];
            const combinedBullets = Array.from(
              new Set([...customLine, ...baseHighlights, ...extraBullets])
            ).slice(0, 5);

            return `
              <div class="item">
                <div class="row">
                  <span class="bold">${escapeHtml(exp.title)} — ${escapeHtml(exp.company)}</span>
                  <span class="muted">${escapeHtml(exp.duration)}</span>
                </div>
                ${exp.location ? `<div class="sub">${escapeHtml(exp.location)}</div>` : ""}
                ${
                  combinedBullets.length > 0
                    ? `<ul>${combinedBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>`
                    : ""
                }
              </div>
            `;
          })
          .join("")}
      </div>`
        : "";

    const projectBulletsForPdf = Array.from(
      new Set([
        ...(resumeExperiences.length === 0 && customHighlightBullet.trim()
          ? [customHighlightBullet.trim()]
          : []),
        ...resumeProjects,
      ])
    ).filter(Boolean);

    const projectsSectionHtml =
      projectBulletsForPdf.length > 0
        ? `
      <div class="section">
        <h2>KEY PROJECTS &amp; TECHNICAL DELIVERABLES</h2>
        <ul>
          ${projectBulletsForPdf.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}
        </ul>
      </div>`
        : "";

    const certsHtml =
      resumeCerts.length > 0
        ? `
      <div class="section">
        <h2>CERTIFICATIONS &amp; VERIFIED CREDENTIALS</h2>
        <ul>
          ${resumeCerts
            .map(
              (c) =>
                `<li><span class="bold">${escapeHtml(c.name)}</span> — ${escapeHtml(c.issuer)}${
                  c.date ? ` (${escapeHtml(c.date)})` : ""
                }${c.credentialId ? ` · Credential ID: ${escapeHtml(c.credentialId)}` : ""}</li>`
            )
            .join("")}
        </ul>
      </div>`
        : "";

    const eduHtml =
      resumeEducation.length > 0
        ? `
      <div class="section">
        <h2>EDUCATION</h2>
        ${resumeEducation
          .map(
            (ed) => `
            <div class="item-tight">
              <div class="row">
                <span class="bold">${escapeHtml(ed.degree)}</span>
                <span class="muted">${escapeHtml(ed.year)}</span>
              </div>
              ${ed.school ? `<div class="sub">${escapeHtml(ed.school)}</div>` : ""}
            </div>
          `
          )
          .join("")}
      </div>
    `
        : "";

    const htmlDoc = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(resumeFullName)} - ${escapeHtml(activeAts.targetRole)} - ATS Resume</title>
  <style>
    @page { size: A4; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Calibri", "Carlito", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
      color: #111827;
      background: #ffffff;
      margin: 0;
      padding: 20px 26px;
      font-size: 10.5pt;
      line-height: 1.42;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
    }
    .toolbar {
      background: #f5f5f7;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 10px 16px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
    }
    .toolbar button {
      background: #4f46e5;
      color: #fff;
      border: none;
      border-radius: 999px;
      padding: 7px 16px;
      font-weight: 700;
      cursor: pointer;
    }
    h1 {
      font-size: 20pt;
      font-weight: 800;
      margin: 0;
      letter-spacing: -0.02em;
      color: #0f172a;
      text-align: center;
    }
    .headline {
      text-align: center;
      font-size: 11pt;
      font-weight: 700;
      color: #1f2937;
      margin-top: 3px;
    }
    .contact {
      text-align: center;
      font-size: 9.5pt;
      color: #374151;
      margin-top: 4px;
      padding-bottom: 10px;
      border-bottom: 1.5px solid #111827;
    }
    .section {
      margin-top: 12px;
      page-break-inside: avoid;
    }
    h2 {
      font-size: 10pt;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #0f172a;
      margin: 0 0 5px 0;
      padding-bottom: 2px;
      border-bottom: 1px solid #d1d5db;
    }
    p { margin: 0; color: #1f2937; }
    .item { margin-bottom: 9px; page-break-inside: avoid; }
    .item-tight { margin-bottom: 5px; page-break-inside: avoid; }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    .bold { font-weight: 700; color: #111827; }
    .muted { font-size: 9.5pt; font-weight: 600; color: #374151; white-space: nowrap; }
    .sub { font-size: 9.5pt; font-style: italic; color: #4b5563; margin-bottom: 2px; }
    ul { margin: 3px 0 0 18px; padding: 0; }
    li { margin-bottom: 2.5px; color: #1f2937; }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <span><strong>95+ ATS Single-Column Clean Format</strong> · Workday, Greenhouse, Taleo &amp; Lever Safe</span>
    <button onclick="window.print()">Print / Save as PDF</button>
  </div>
  <h1>${escapeHtml(resumeFullName)}</h1>
  <div class="headline">${escapeHtml(effectiveHeadline)}</div>
  <div class="contact">${contactParts.map(escapeHtml).join("  |  ")}</div>

  <div class="section">
    <h2>PROFESSIONAL SUMMARY</h2>
    <p>${escapeHtml(effectiveSummary)}</p>
  </div>

  <div class="section">
    <h2>TECHNICAL &amp; DOMAIN SKILLS</h2>
    <p><span class="bold">Core Competencies:</span> ${escapeHtml(resumeSkills.join(", "))}</p>
  </div>

  ${expSectionHtml}
  ${projectsSectionHtml}
  ${certsHtml}
  ${eduHtml}

  <script>
    setTimeout(function() { window.focus(); window.print(); }, 350);
  </script>
</body>
</html>`;

    printWin.document.open();
    printWin.document.write(htmlDoc);
    printWin.document.close();
  };

  // SVG Gauge math
  const clampedScore = Math.max(0, Math.min(100, activeAts.overallScore));
  const gaugeSize = 168;
  const gaugeStroke = 13;
  const gaugeRadius = (gaugeSize - gaugeStroke) / 2;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;
  const gaugeOffset = gaugeCircumference - (clampedScore / 100) * gaugeCircumference;
  const gaugeColor =
    clampedScore >= 80 ? "#059669" : clampedScore >= 65 ? "#4f46e5" : "#d97706";

  // Interview readiness calculation
  const totalPracticeCards =
    (copilotData?.interviewKit.technicalQuestions.length || 6) +
    (copilotData?.interviewKit.behavioralQuestions.length || 3);
  const practicedCount = Object.values(confidentIds).filter(Boolean).length;
  const readinessPct = Math.min(
    100,
    Math.round((practicedCount / Math.max(1, totalPracticeCards)) * 100)
  );

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-5">
      {/* STUDIO HERO & TARGET JOB / JD BENCHMARK BAR */}
      <div className="pastel-hero min-w-0 max-w-full overflow-hidden rounded-[28px] p-6 sm:p-7 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 min-w-0">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-indigo-200/80 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              ATS Resume Studio &amp; AI Career Copilot
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1d1d1f] tracking-tight break-words">
              Beat Workday &amp; Greenhouse Filters. Walk Into Interviews Ready.
            </h1>
            <p className="text-xs sm:text-sm text-[#52525b] max-w-3xl break-words">
              Live 5-pillar ATS diagnostics, 1-click missing skill injection, XYZ impact bullet
              rewrites, single-column Harvard ATS PDF export, role-calibrated STAR &amp; technical
              mock Q&amp;A, and India LPA + Global USD salary scripts.
            </p>
          </div>

          {/* Live Mini Score Pill */}
          <div className="flex items-center gap-3 bg-white/90 border border-black/8 rounded-2xl px-4 py-3 shadow-xs shrink-0 max-w-full">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center font-extrabold text-base text-white shadow-xs shrink-0"
              style={{ backgroundColor: gaugeColor }}
            >
              {clampedScore}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
                Live ATS Score
              </div>
              <div className="text-sm font-extrabold text-[#1d1d1f] truncate">{activeAts.grade}</div>
              <div className="text-[11px] text-emerald-700 font-semibold">
                {activeAts.passProbabilityPct}% Est. Parser Pass Rate
              </div>
            </div>
          </div>
        </div>

        {/* Target Job / Paste External JD Switcher */}
        <div className="min-w-0 max-w-full overflow-hidden bg-white/90 backdrop-blur-md border border-black/8 rounded-2xl p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 bg-[#f5f5f7] p-1 rounded-2xl sm:rounded-full max-w-full">
              <button
                type="button"
                onClick={() => setScanMode("portal")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  scanMode === "portal"
                    ? "bg-[#1d1d1f] text-white shadow-2xs"
                    : "text-[#52525b] hover:text-[#1d1d1f]"
                }`}
              >
                Benchmark vs Portal / Campus Job ({jobs.length})
              </button>
              <button
                type="button"
                onClick={() => setScanMode("custom")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  scanMode === "custom"
                    ? "bg-[#1d1d1f] text-white shadow-2xs"
                    : "text-[#52525b] hover:text-[#1d1d1f]"
                }`}
              >
                Paste External LinkedIn / Naukri JD
              </button>
            </div>

            <div className="text-xs text-[#6e6e73] font-medium min-w-0 break-words">
              Target:{" "}
              <strong className="text-[#1d1d1f]">
                {activeAts.targetRole} @ {activeAts.targetCompany}
              </strong>
            </div>
          </div>

          {scanMode === "portal" ? (
            <div className="space-y-2.5 min-w-0 max-w-full">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 min-w-0 max-w-full">
                <div className="flex-1 min-w-0 w-full max-w-full">
                  <select
                    value={selectedJobId ?? ""}
                    onChange={(e) =>
                      setSelectedJobId(e.target.value ? Number(e.target.value) : null)
                    }
                    className="w-full max-w-full min-w-0 truncate rounded-xl editorial-input px-3.5 py-2.5 text-xs font-semibold"
                  >
                    {sortedJobsByMatch.length === 0 && (
                      <option value="">Default Target Role Benchmark</option>
                    )}
                    {sortedJobsByMatch.map((job) => {
                      const shortTitle =
                        job.title.length > 42 ? `${job.title.slice(0, 42)}…` : job.title;
                      const shortCompany =
                        job.company.length > 22 ? `${job.company.slice(0, 22)}…` : job.company;
                      return (
                        <option key={job.id} value={job.id}>
                          {shortTitle} — {shortCompany} ({job.match_score}% Match)
                        </option>
                      );
                    })}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => void runFullScan({ forceCustom: false })}
                  disabled={loadingAts}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full btn-indigo text-xs font-bold cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAts ? "animate-spin" : ""}`} />
                  {loadingAts ? "Scanning..." : "Refresh ATS & Copilot"}
                </button>
              </div>

              {/* Quick-Switch Top Job ATS Score Chips */}
              {activeAts.topJobScores.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-bold text-[#6e6e73] shrink-0 mr-1">
                    Quick Switch:
                  </span>
                  {activeAts.topJobScores.slice(0, 6).map((item) => {
                    const isSelected = item.jobId === selectedJobId;
                    return (
                      <button
                        key={`${item.jobId}-${item.title}`}
                        type="button"
                        onClick={() => {
                          if (item.jobId) setSelectedJobId(item.jobId);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border transition max-w-full cursor-pointer ${
                          isSelected
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-[#f5f5f7] text-[#1d1d1f] border-black/8 hover:border-indigo-300"
                        }`}
                      >
                        <span className="truncate max-w-[155px]">
                          {item.company}: {item.title}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                            isSelected
                              ? "bg-white/20 text-white"
                              : item.atsScore >= 80
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-indigo-100 text-indigo-800"
                          }`}
                        >
                          {item.atsScore}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 min-w-0 max-w-full">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-w-0">
                <input
                  type="text"
                  value={customJobTitle}
                  onChange={(e) => setCustomJobTitle(e.target.value)}
                  placeholder={`Target Job Title (e.g., ${
                    profile.target_roles[0] || activeAts.targetRole || "Full Stack Software Engineer"
                  })`}
                  className="w-full min-w-0 rounded-xl editorial-input px-3.5 py-2 text-xs font-semibold"
                />
                <input
                  type="text"
                  value={customCompany}
                  onChange={(e) => setCustomCompany(e.target.value)}
                  placeholder="Company Name (e.g., Stripe / Microsoft / Zoho / Target Employer)"
                  className="w-full min-w-0 rounded-xl editorial-input px-3.5 py-2 text-xs font-semibold"
                />
              </div>
              <textarea
                rows={4}
                value={customJdText}
                onChange={(e) => setCustomJdText(e.target.value)}
                placeholder="Paste the full Job Description from LinkedIn, Naukri, Workday, or Greenhouse here to extract exact missing hard skills, XYZ bullet upgrades, interview Q&A, and CTC benchmarks..."
                className="w-full min-w-0 rounded-xl editorial-input p-3 text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void runFullScan({ forceCustom: true })}
                  disabled={loadingAts}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full btn-indigo text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {loadingAts ? "Analyzing JD..." : "Scan Custom JD & Tailor Copilot"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 6 Studio Sub-Navigation Pills */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {[
            {
              id: "scanner" as const,
              label: "ATS Score & JD Scanner",
              badge: `${clampedScore}/100`,
              icon: <Target className="w-3.5 h-3.5 shrink-0" />,
            },
            {
              id: "resume" as const,
              label: "1-Click ATS Resume Builder",
              badge: "PDF Ready",
              icon: <FileText className="w-3.5 h-3.5 shrink-0" />,
            },
            {
              id: "cover_letter" as const,
              label: "📝 Resume + LinkedIn Cover Letter",
              badge: `${activeCoverLetter.relevantTech.length} Tech Aligned`,
              icon: <Briefcase className="w-3.5 h-3.5 shrink-0" />,
            },
            {
              id: "interview" as const,
              label: "AI Mock Interview Copilot",
              badge: `${
                (copilotData?.interviewKit.technicalQuestions.length || 6) +
                (copilotData?.interviewKit.behavioralQuestions.length || 3)
              } Q&As`,
              icon: <MessageSquare className="w-3.5 h-3.5 shrink-0" />,
            },
            {
              id: "salary" as const,
              label: "Salary Benchmark & Recruiter Scripts",
              badge: copilotData?.salaryIntel.recommendedTargetCtcIndia || "CTC Intel",
              icon: <TrendingUp className="w-3.5 h-3.5 shrink-0" />,
            },
            {
              id: "autofill" as const,
              label: "⚡ 1-Click External ATS Auto-Fill",
              badge: "Greenhouse · Workday",
              icon: <Zap className="w-3.5 h-3.5 shrink-0" />,
            },
          ].map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#1d1d1f] text-white shadow-sm"
                    : "bg-white/90 hover:bg-white text-[#1d1d1f] border border-black/10"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    active ? "bg-white/20 text-white" : "bg-indigo-50 text-indigo-700"
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* API Error Banner with Retry */}
      {apiError && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-800">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="break-words">{apiError}</span>
          </div>
          <button
            type="button"
            onClick={() => void runFullScan()}
            disabled={loadingAts || loadingCopilot}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingAts || loadingCopilot ? "animate-spin" : ""}`} />
            Retry Scan
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 1: ATS SCORE & JD SCANNER                                     */}
      {/* ===================================================================== */}
      {subTab === "scanner" && (
        <div className="space-y-5 min-w-0 max-w-full">
          {/* Top Row: SVG Score Gauge + 5-Pillar Breakdown */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 min-w-0">
            {/* Gauge Card */}
            <div className="xl:col-span-5 min-w-0 max-w-full bento-card rounded-[28px] p-6 flex flex-col items-center text-center justify-between space-y-4">
              <div className="w-full flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                  Enterprise Parser Simulation
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                  Workday · Greenhouse · Taleo
                </span>
              </div>

              <div
                className="relative flex items-center justify-center my-1"
                style={{ width: gaugeSize, height: gaugeSize }}
              >
                <svg width={gaugeSize} height={gaugeSize} className="-rotate-90">
                  <circle
                    cx={gaugeSize / 2}
                    cy={gaugeSize / 2}
                    r={gaugeRadius}
                    fill="transparent"
                    stroke="#eef0f4"
                    strokeWidth={gaugeStroke}
                  />
                  <circle
                    cx={gaugeSize / 2}
                    cy={gaugeSize / 2}
                    r={gaugeRadius}
                    fill="transparent"
                    stroke={gaugeColor}
                    strokeWidth={gaugeStroke}
                    strokeLinecap="round"
                    strokeDasharray={gaugeCircumference}
                    strokeDashoffset={gaugeOffset}
                    style={{ transition: "stroke-dashoffset 650ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-4xl font-extrabold text-[#1d1d1f] tracking-tight">
                    {clampedScore}
                  </span>
                  <span className="text-[11px] font-bold text-[#6e6e73]">OUT OF 100</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#f5f5f7] text-xs font-extrabold text-[#1d1d1f]">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Grade: {activeAts.grade}
                </div>
                <p className="text-xs text-[#6e6e73] max-w-sm">
                  Estimated Recruiter Shortlist Probability:{" "}
                  <strong className="text-[#1d1d1f]">{activeAts.passProbabilityPct}%</strong> for{" "}
                  <strong className="text-[#1d1d1f]">{activeAts.targetRole}</strong>. Score 85+ puts
                  your resume in the top 10% of ATS-ranked applicants.
                </p>
              </div>

              <div className="w-full pt-1 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubTab("resume")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-editorial text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Export 95+ Clean ATS PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab("interview")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#f5f5f7] hover:bg-black/8 text-xs font-bold text-[#1d1d1f] cursor-pointer"
                >
                  Practice Interview Q&amp;A <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 5-Pillar Score Breakdown Card */}
            <div className="xl:col-span-7 min-w-0 max-w-full bento-card rounded-[28px] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                    5-Pillar Diagnostic Breakdown
                  </div>
                  <h2 className="text-lg font-extrabold text-[#1d1d1f]">
                    How ATS Algorithms Score Your Profile
                  </h2>
                </div>
                <span className="text-xs font-bold text-[#6e6e73]">Total: {clampedScore} / 100</span>
              </div>

              <div className="space-y-3.5">
                {[
                  {
                    label: "Hard & Technical Skills Match",
                    score: activeAts.pillars.skillsMatch,
                    max: 35,
                    hint: "Exact JD keyword & tool overlap across your indexed skills and experience",
                    barClass: "bg-indigo-600",
                  },
                  {
                    label: "Quantified Impact Metrics",
                    score: activeAts.pillars.impactMetrics,
                    max: 20,
                    hint: "Measurable %, scale volumes, latency/turnaround gains & career span",
                    barClass: "bg-emerald-600",
                  },
                  {
                    label: "ATS Section Completeness",
                    score: activeAts.pillars.sectionCompleteness,
                    max: 20,
                    hint: "Contact header, LinkedIn handle, summary, experience, certs, education & PDF",
                    barClass: "bg-sky-600",
                  },
                  {
                    label: "Strong Action Verbs & Seniority",
                    score: activeAts.pillars.actionVerbs,
                    max: 15,
                    hint: "High-ownership engineering verbs (Architected, Engineered, Automated, Led)",
                    barClass: "bg-violet-600",
                  },
                  {
                    label: "Role Title & Credential Alignment",
                    score: activeAts.pillars.roleAlignment,
                    max: 10,
                    hint: "Target headline match + verified platform/cloud certifications",
                    barClass: "bg-amber-500",
                  },
                ].map((p) => {
                  const pct = Math.min(100, Math.round((p.score / p.max) * 100));
                  return (
                    <div key={p.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#1d1d1f]">{p.label}</span>
                        <span className="font-extrabold text-[#1d1d1f]">
                          {p.score} <span className="text-[#6e6e73] font-semibold">/ {p.max}</span>
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[#f5f5f7] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${p.barClass} transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-[#6e6e73]">{p.hint}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Middle Row: Missing Critical Keywords (1-Click Live Add) + Format Audit Checklist */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 min-w-0">
            {/* Keyword Gap Radar */}
            <div className="xl:col-span-7 min-w-0 max-w-full bento-card rounded-[28px] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-600">
                    Live JD Keyword Gap Radar
                  </div>
                  <h2 className="text-lg font-extrabold text-[#1d1d1f]">
                    Matched vs Missing Keywords
                  </h2>
                </div>

                {activeAts.missingCriticalKeywords.length > 0 && (
                  <button
                    type="button"
                    disabled={addingSkillKey === "all-critical"}
                    onClick={() =>
                      void handleAddSkillsAndRescan(
                        activeAts.missingCriticalKeywords,
                        "all-critical"
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-indigo text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {addingSkillKey === "all-critical"
                      ? "Adding & Re-Scanning..."
                      : `+ Add All Missing Skills I Know (${activeAts.missingCriticalKeywords.length})`}
                  </button>
                )}
              </div>

              {/* Missing Critical */}
              <div className="rounded-2xl bg-rose-50/70 border border-rose-200/80 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-rose-950">
                    Missing Critical JD Keywords ({activeAts.missingCriticalKeywords.length})
                  </span>
                  <span className="text-[11px] text-rose-800 font-medium">
                    Click any skill you know to add &amp; boost ATS score live
                  </span>
                </div>
                {activeAts.missingCriticalKeywords.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {activeAts.missingCriticalKeywords.map((kw, idx) => (
                      <button
                        key={`${kw}-${idx}`}
                        type="button"
                        disabled={addingSkillKey === kw}
                        onClick={() => void handleAddSkillsAndRescan([kw], kw)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:bg-rose-600 hover:text-white text-rose-900 border border-rose-300 text-xs font-bold transition cursor-pointer shadow-2xs"
                      >
                        <Plus className="w-3 h-3" />
                        {addingSkillKey === kw ? "Adding..." : kw}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" /> Zero critical keyword gaps! Your skill bank
                    strongly covers this JD.
                  </div>
                )}
              </div>

              {/* Matched Keywords */}
              <div className="rounded-2xl bg-[#f5f5f7] p-4 space-y-2">
                <div className="text-xs font-extrabold text-[#1d1d1f]">
                  Verified Matched Keywords ({activeAts.matchedKeywords.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeAts.matchedKeywords.length > 0 ? (
                    activeAts.matchedKeywords.map((kw, idx) => (
                      <span
                        key={`${kw}-${idx}`}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold"
                      >
                        <Check className="w-3 h-3 text-emerald-600" />
                        {kw}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#6e6e73]">
                      Add skills in My Profile or click missing keywords above to match.
                    </span>
                  )}
                </div>
              </div>

              {/* Missing Bonus Keywords */}
              {activeAts.missingBonusKeywords.length > 0 && (
                <div className="rounded-2xl bg-indigo-50/55 border border-indigo-100 p-4 space-y-2">
                  <div className="text-xs font-extrabold text-indigo-950">
                    Bonus Differentiator Keywords (Optional 1-Click Add)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeAts.missingBonusKeywords.map((kw, idx) => (
                      <button
                        key={`${kw}-${idx}`}
                        type="button"
                        disabled={addingSkillKey === `bonus-${kw}`}
                        onClick={() => void handleAddSkillsAndRescan([kw], `bonus-${kw}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-indigo-600 hover:text-white text-indigo-800 border border-indigo-200 text-[11px] font-bold transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        {kw}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* ATS Format & Parseability Audit */}
            <div className="xl:col-span-5 min-w-0 max-w-full bento-card rounded-[28px] p-6 space-y-4">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                  Parser Readability Audit
                </div>
                <h2 className="text-lg font-extrabold text-[#1d1d1f]">
                  ATS Format &amp; Section Checklist
                </h2>
              </div>

              <div className="space-y-2.5">
                {activeAts.formatChecks.map((chk, idx) => (
                  <div
                    key={`${chk.label}-${idx}`}
                    className={`rounded-2xl p-3.5 border flex items-start gap-3 ${
                      chk.passed
                        ? "bg-emerald-50/45 border-emerald-200/80"
                        : "bg-amber-50/70 border-amber-200"
                    }`}
                  >
                    {chk.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-xs font-bold text-[#1d1d1f]">{chk.label}</div>
                      {!chk.passed && chk.fix && (
                        <div className="text-[11px] text-amber-900">{chk.fix}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Tailored 3-Line ATS Summary */}
          <div className="bento-card rounded-[28px] p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                  Copy-Ready Executive Hook
                </div>
                <h2 className="text-lg font-extrabold text-[#1d1d1f]">
                  Tailored 3-Line ATS Professional Summary for {activeAts.targetCompany}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText("ats-summary", activeAts.tailoredSummary, "ATS Summary")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f5f5f7] hover:bg-black/8 text-xs font-bold text-[#1d1d1f] cursor-pointer"
                >
                  {copiedKey === "ats-summary" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy Summary
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResumeSummary(activeAts.tailoredSummary);
                    setSubTab("resume");
                    notify("Loaded Tailored Summary into 1-Click ATS Resume Builder!", "success");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-editorial text-xs font-bold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Open in Resume Builder
                </button>
              </div>
            </div>
            <div className="rounded-2xl bg-[#f5f5f7] p-4 text-xs sm:text-sm text-[#1d1d1f] leading-relaxed font-medium">
              {activeAts.tailoredSummary}
            </div>
          </div>

          {/* Weak -> High-Impact XYZ Bullet Optimizer */}
          <div className="bento-card rounded-[28px] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                  Google XYZ Formula Optimizer
                </div>
                <h2 className="text-lg font-extrabold text-[#1d1d1f]">
                  Weak → High-Impact Quantified Bullet Upgrades
                </h2>
              </div>
              <span className="text-xs text-[#6e6e73]">
                Accomplished <strong>[X]</strong> as measured by <strong>[Y]</strong>, by doing{" "}
                <strong>[Z]</strong>
              </span>
            </div>

            <div className="space-y-3.5">
              {activeAts.bulletUpgrades.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-black/8 bg-[#f5f5f7]/65 p-4 space-y-2.5"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-white p-3.5 border border-rose-200/70 space-y-1">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-rose-600">
                        Weak / Generic Original
                      </div>
                      <p className="text-xs text-[#52525b] leading-relaxed">{item.original}</p>
                    </div>
                    <div className="rounded-xl bg-white p-3.5 border border-emerald-300/90 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                          Upgraded 95+ ATS Bullet
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(`bullet-${idx}`, item.upgraded, "Upgraded XYZ Bullet")
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold cursor-pointer"
                        >
                          {copiedKey === `bullet-${idx}` ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          Copy
                        </button>
                      </div>
                      <p className="text-xs font-semibold text-[#1d1d1f] leading-relaxed">
                        {item.upgraded}
                      </p>
                    </div>
                  </div>
                  {item.reason && (
                    <div className="text-[11px] text-indigo-700 font-semibold flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 shrink-0" />
                      {item.reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: 1-CLICK ATS RESUME BUILDER                                 */}
      {/* ===================================================================== */}
      {subTab === "resume" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start min-w-0 max-w-full">
          {/* Left Controls */}
          <div className="xl:col-span-4 min-w-0 max-w-full bento-card rounded-[28px] p-6 space-y-4">
            <div className="space-y-1">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                Harvard / Jake&apos;s Single-Column Standard
              </div>
              <h2 className="text-lg font-extrabold text-[#1d1d1f]">
                Tailor &amp; Export Clean ATS PDF
              </h2>
              <p className="text-xs text-[#6e6e73]">
                Zero multi-column tables, icons, or graphics that break Workday &amp; Taleo parsers.
                Auto-populated from your synced LinkedIn Experience, Certifications &amp; Skills.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#1d1d1f] mb-1">
                  Target Role Headline
                </label>
                <input
                  type="text"
                  value={resumeRoleHeadline ?? activeAts.targetRole}
                  onChange={(e) => setResumeRoleHeadline(e.target.value)}
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs font-semibold"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-[#1d1d1f]">
                    ATS Professional Summary
                  </label>
                  <button
                    type="button"
                    onClick={() => setResumeSummary(activeAts.tailoredSummary)}
                    className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Reset to AI Summary
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={resumeSummary ?? activeAts.tailoredSummary}
                  onChange={(e) => setResumeSummary(e.target.value)}
                  className="w-full rounded-xl editorial-input p-3 text-xs leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1d1d1f] mb-1">
                  Add Custom Spotlight Achievement Bullet (Optional)
                </label>
                <input
                  type="text"
                  value={customHighlightBullet}
                  onChange={(e) => setCustomHighlightBullet(e.target.value)}
                  placeholder={`e.g., Built scalable ${
                    resumeSkills.slice(0, 2).join(" & ") || activeAts.targetRole
                  } modules improving turnaround by 40%...`}
                  className="w-full rounded-xl editorial-input px-3 py-2 text-xs"
                />
              </div>

              <label className="flex items-center gap-2.5 rounded-2xl bg-[#f5f5f7] p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeUpgradedBullets}
                  onChange={(e) => setIncludeUpgradedBullets(e.target.checked)}
                  className="rounded border-black/20 text-indigo-600"
                />
                <span className="text-xs font-semibold text-[#1d1d1f]">
                  Include AI-Tailored XYZ Impact Bullets in Lead Experience
                </span>
              </label>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={handlePrintCleanAtsPdf}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full btn-indigo text-xs font-extrabold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print / Save Clean ATS PDF
              </button>

              <button
                type="button"
                onClick={() => {
                  const sections: string[] = [
                    resumeFullName.toUpperCase(),
                    resumeRoleHeadline ?? activeAts.targetRole,
                    `${resumePhone} | ${resumeEmail} | ${resumeLocation}${
                      resumeLinkedIn ? ` | ${resumeLinkedIn}` : ""
                    }`,
                    "",
                    "PROFESSIONAL SUMMARY",
                    resumeSummary ?? activeAts.tailoredSummary,
                    "",
                    "TECHNICAL & DOMAIN SKILLS",
                    resumeSkills.join(", "),
                  ];

                  if (resumeExperiences.length > 0) {
                    sections.push("", "PROFESSIONAL EXPERIENCE");
                    resumeExperiences.forEach((e, idx) => {
                      const extra =
                        idx === 0 && includeUpgradedBullets
                          ? activeAts.bulletUpgrades.slice(0, 2).map((b) => b.upgraded)
                          : [];
                      const spotlight =
                        idx === 0 && customHighlightBullet.trim()
                          ? [customHighlightBullet.trim()]
                          : [];
                      const bullets = Array.from(
                        new Set([...spotlight, ...(e.highlights || []), ...extra])
                      ).slice(0, 5);
                      sections.push(
                        `${e.title} — ${e.company} (${e.duration})${
                          bullets.length > 0
                            ? `\n${bullets.map((h) => `• ${h}`).join("\n")}`
                            : ""
                        }`
                      );
                    });
                  }

                  if (
                    resumeProjects.length > 0 ||
                    (resumeExperiences.length === 0 && customHighlightBullet.trim())
                  ) {
                    sections.push("", "KEY PROJECTS & TECHNICAL DELIVERABLES");
                    if (resumeExperiences.length === 0 && customHighlightBullet.trim()) {
                      sections.push(`• ${customHighlightBullet.trim()}`);
                    }
                    resumeProjects.forEach((proj) => {
                      sections.push(`• ${proj}`);
                    });
                  }

                  if (resumeCerts.length > 0) {
                    sections.push("", "CERTIFICATIONS & VERIFIED CREDENTIALS");
                    resumeCerts.forEach((c) => {
                      sections.push(
                        `• ${c.name} — ${c.issuer}${c.date ? ` (${c.date})` : ""}${
                          c.credentialId ? ` · Credential ID: ${c.credentialId}` : ""
                        }`
                      );
                    });
                  }

                  if (resumeEducation.length > 0) {
                    sections.push("", "EDUCATION");
                    resumeEducation.forEach((ed) => {
                      sections.push(
                        `${ed.degree}${ed.school ? ` — ${ed.school}` : ""}${
                          ed.year ? ` (${ed.year})` : ""
                        }`
                      );
                    });
                  }

                  const plainText = sections.join("\n");
                  copyText("plain-ats-resume", plainText, "Plain-Text ATS Resume");
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#f5f5f7] hover:bg-black/8 text-xs font-bold text-[#1d1d1f] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Plain-Text ATS Version
              </button>
            </div>
          </div>

          {/* Right Live Single-Column Resume Paper Preview */}
          <div className="xl:col-span-8 min-w-0 max-w-full overflow-hidden bento-card rounded-[28px] p-6 sm:p-9 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-6 border-b border-black/8">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Live Single-Column 95+ ATS Parser Preview
              </div>
              <button
                type="button"
                onClick={handlePrintCleanAtsPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1d1d1f] text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Save PDF
              </button>
            </div>

            {/* Clean Resume Document Sheet */}
            <div className="max-w-3xl mx-auto min-w-0 break-words text-[#111827] space-y-4">
              <div className="text-center border-b-2 border-[#111827] pb-3.5">
                <h2 className="text-2xl font-extrabold tracking-tight text-[#111827]">
                  {resumeFullName}
                </h2>
                <div className="text-sm font-bold text-[#1f2937] mt-0.5">
                  {resumeRoleHeadline ?? activeAts.targetRole}
                </div>
                <div className="text-xs text-[#4b5563] mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
                  <span>{resumePhone}</span>
                  <span>|</span>
                  <span>{resumeEmail}</span>
                  <span>|</span>
                  <span>{resumeLocation}</span>
                  {resumeLinkedIn && (
                    <>
                      <span>|</span>
                      <span>{resumeLinkedIn.replace(/^https?:\/\/(www\.)?/, "")}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Summary */}
              <div className="space-y-1">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#111827] border-b border-black/15 pb-0.5">
                  Professional Summary
                </h3>
                <p className="text-xs text-[#1f2937] leading-relaxed">
                  {resumeSummary ?? activeAts.tailoredSummary}
                </p>
              </div>

              {/* Skills */}
              <div className="space-y-1">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#111827] border-b border-black/15 pb-0.5">
                  Technical &amp; Domain Skills
                </h3>
                <p className="text-xs text-[#1f2937] leading-relaxed">
                  <strong>Core Stack &amp; Competencies:</strong> {resumeSkills.join(", ")}
                </p>
              </div>

              {/* Experience */}
              {resumeExperiences.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#111827] border-b border-black/15 pb-0.5">
                    Professional Experience
                  </h3>
                  {resumeExperiences.map((exp, idx) => {
                    const extra =
                      idx === 0 && includeUpgradedBullets
                        ? activeAts.bulletUpgrades.slice(0, 2).map((b) => b.upgraded)
                        : [];
                    const spotlight =
                      idx === 0 && customHighlightBullet.trim()
                        ? [customHighlightBullet.trim()]
                        : [];
                    const bullets = Array.from(
                      new Set([...spotlight, ...(exp.highlights || []), ...extra])
                    ).slice(0, 5);

                    return (
                      <div key={`${exp.company}-${idx}`} className="space-y-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="text-xs font-extrabold text-[#111827]">
                            {exp.title} — {exp.company}
                          </div>
                          <div className="text-[11px] font-semibold text-[#374151]">
                            {exp.duration}
                          </div>
                        </div>
                        {exp.location && (
                          <div className="text-[11px] italic text-[#4b5563]">{exp.location}</div>
                        )}
                        {bullets.length > 0 && (
                          <ul className="list-disc pl-5 space-y-1 text-xs text-[#1f2937] leading-relaxed">
                            {bullets.map((b, bIdx) => (
                              <li key={bIdx}>{b}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Projects & Technical Deliverables */}
              {(resumeProjects.length > 0 ||
                (resumeExperiences.length === 0 && customHighlightBullet.trim())) && (
                <div className="space-y-1.5">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#111827] border-b border-black/15 pb-0.5">
                    Key Projects &amp; Technical Deliverables
                  </h3>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-[#1f2937] leading-relaxed">
                    {resumeExperiences.length === 0 && customHighlightBullet.trim() && (
                      <li>{customHighlightBullet.trim()}</li>
                    )}
                    {resumeProjects.map((proj, pIdx) => (
                      <li key={pIdx}>{proj}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Certifications */}
              {resumeCerts.length > 0 && (
                <div className="space-y-1">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#111827] border-b border-black/15 pb-0.5">
                    Certifications &amp; Verified Credentials
                  </h3>
                  <ul className="list-disc pl-5 space-y-0.5 text-xs text-[#1f2937]">
                    {resumeCerts.map((c, idx) => (
                      <li key={idx}>
                        <strong>{c.name}</strong> — {c.issuer}
                        {c.date ? ` (${c.date})` : ""}
                        {c.credentialId ? ` · Credential ID: ${c.credentialId}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Education */}
              {resumeEducation.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#111827] border-b border-black/15 pb-0.5">
                    Education
                  </h3>
                  {resumeEducation.map((ed, idx) => (
                    <div key={idx} className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#111827]">{ed.degree}</div>
                        {ed.school && <div className="text-[11px] text-[#4b5563]">{ed.school}</div>}
                      </div>
                      <div className="text-[11px] font-semibold text-[#374151]">{ed.year}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2B: RESUME + LINKEDIN COVER LETTER STUDIO                     */}
      {/* ===================================================================== */}
      {subTab === "cover_letter" && (
        <div className="space-y-5 min-w-0 max-w-full">
          {/* Top Header + Style Switcher + Sync All Saved Applications */}
          <div className="bento-card min-w-0 max-w-full rounded-[28px] p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
              <div className="space-y-1 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  360° Resume + LinkedIn + JD Evidence Synthesizer
                </div>
                <h2 className="text-xl font-extrabold text-[#1d1d1f] break-words">
                  Tailored Cover Letter for {activeAts.targetRole} @ {activeAts.targetCompany}
                </h2>
                <p className="text-xs text-[#6e6e73]">
                  Synthesizes your uploaded Resume achievements, LinkedIn work history (companies,
                  roles &amp; highlights), verified certifications, and strict word-boundary
                  JD-aligned technologies.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleRegenerateAllAppliedCoverLetters()}
                disabled={upgradingAllCoverLetters}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full btn-indigo text-xs font-extrabold cursor-pointer shrink-0 disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${upgradingAllCoverLetters ? "animate-spin" : ""}`}
                />
                {upgradingAllCoverLetters
                  ? "Syncing & Upgrading All..."
                  : "🔄 Sync & Upgrade All Applied Cover Letters"}
              </button>
            </div>

            {upgradedAllSummary && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="break-words">{upgradedAllSummary}</span>
                </span>
              </div>
            )}

            {/* Tone / Style Switcher Pills + Source Evidence Badges */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-1 border-t border-black/8">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6e6e73] mr-1">
                  Tone &amp; Structure:
                </span>
                {[
                  { id: "executive" as const, label: "Executive Fit" },
                  { id: "technical" as const, label: "Technical Architecture" },
                  { id: "concise" as const, label: "Concise HR Email" },
                ].map((st) => {
                  const active = coverLetterStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={loadingCoverLetter}
                      onClick={() => {
                        setCoverLetterStyle(st.id);
                        void fetchStudioCoverLetter({ styleOverride: st.id });
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                        active
                          ? "bg-[#1d1d1f] text-white shadow-2xs"
                          : "bg-[#f5f5f7] text-[#52525b] hover:text-[#1d1d1f]"
                      }`}
                    >
                      {loadingCoverLetter && active && (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      )}
                      {st.label}
                    </button>
                  );
                })}
              </div>

              {/* Source Evidence Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                    activeCoverLetter.sourcesUsed.resumeUsed || profile.resume_filename
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-[#f5f5f7] text-[#6e6e73] border-black/8"
                  }`}
                >
                  <Check className="w-3 h-3" /> Resume Achievements
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                    activeCoverLetter.sourcesUsed.linkedinUsed ||
                    activeCoverLetter.linkedinCompanies.length > 0
                      ? "bg-sky-50 text-sky-900 border-sky-200"
                      : "bg-[#f5f5f7] text-[#6e6e73] border-black/8"
                  }`}
                >
                  <Check className="w-3 h-3" /> LinkedIn Roles &amp; Companies
                  {activeCoverLetter.linkedinCompanies.length > 0
                    ? ` (${activeCoverLetter.linkedinCompanies.slice(0, 2).join(", ")})`
                    : ""}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                    activeCoverLetter.certifications.length > 0
                      ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                      : "bg-[#f5f5f7] text-[#6e6e73] border-black/8"
                  }`}
                >
                  <Award className="w-3 h-3" /> Certifications (
                  {activeCoverLetter.certifications.length})
                </span>
              </div>
            </div>

            {/* JD-Aligned Tech Stack Strip */}
            <div className="rounded-2xl bg-[#f5f5f7] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1d1d1f]">
                  Word-Boundary JD-Aligned Tech Stack Woven Into Letter
                </span>
                <span className="text-[11px] font-semibold text-emerald-700">
                  {activeCoverLetter.senioritySummary}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeCoverLetter.relevantTech.map((tech, idx) => {
                  const isDirectMatch = activeCoverLetter.jdMatchedTech.some(
                    (m) => m.toLowerCase() === tech.toLowerCase()
                  );
                  return (
                    <span
                      key={`${tech}-${idx}`}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border ${
                        isDirectMatch
                          ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                          : "bg-white text-indigo-800 border-indigo-200"
                      }`}
                    >
                      {isDirectMatch && <Check className="w-3 h-3 text-emerald-600" />}
                      {tech}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Subject + Cover Letter Editor & Evidence Breakdown */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start min-w-0 max-w-full">
            <div className="xl:col-span-8 min-w-0 max-w-full bento-card rounded-[28px] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-[#1d1d1f]">
                  {loadingCoverLetter
                    ? "Synthesizing Resume + LinkedIn Cover Letter..."
                    : "Editable Subject & Multi-Paragraph Cover Letter"}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditableClSubject(activeCoverLetter.subject);
                      setEditableClBody(activeCoverLetter.body);
                      notify("Reset to freshly generated AI Cover Letter!", "info");
                    }}
                    className="px-3 py-1.5 rounded-full bg-[#f5f5f7] hover:bg-black/8 text-xs font-bold text-[#1d1d1f] cursor-pointer"
                  >
                    Reset Draft
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "cl-body-only",
                        editableClBody ?? activeCoverLetter.body,
                        "Tailored Cover Letter"
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    {copiedKey === "cl-body-only" ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Copy Cover Letter
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "cl-full-email",
                        `Subject: ${editableClSubject ?? activeCoverLetter.subject}\n\n${
                          editableClBody ?? activeCoverLetter.body
                        }`,
                        "Subject + Cover Letter"
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full btn-editorial text-xs font-bold cursor-pointer"
                  >
                    {copiedKey === "cl-full-email" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Copy Subject + Body
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#1d1d1f]">Email Subject Line</label>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "cl-subject-only",
                        editableClSubject ?? activeCoverLetter.subject,
                        "Subject Line"
                      )
                    }
                    className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Copy Subject
                  </button>
                </div>
                <input
                  type="text"
                  value={editableClSubject ?? activeCoverLetter.subject}
                  onChange={(e) => setEditableClSubject(e.target.value)}
                  className="w-full min-w-0 rounded-xl editorial-input px-3.5 py-2.5 text-xs font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1d1d1f]">
                  Tailored Cover Letter Body
                </label>
                <textarea
                  rows={15}
                  value={editableClBody ?? activeCoverLetter.body}
                  onChange={(e) => setEditableClBody(e.target.value)}
                  className="w-full min-w-0 rounded-2xl editorial-input p-4 text-xs sm:text-[13px] leading-relaxed font-sans"
                />
              </div>
            </div>

            {/* Right Evidence Inspector Card */}
            <div className="xl:col-span-4 min-w-0 max-w-full bento-card rounded-[28px] p-6 space-y-4">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                  Verified Profile Signals Used
                </div>
                <h3 className="text-base font-extrabold text-[#1d1d1f]">
                  Why Recruiters Shortlist This Note
                </h3>
              </div>

              {activeCoverLetter.linkedinCompanies.length > 0 && (
                <div className="rounded-2xl bg-[#f5f5f7] p-3.5 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6e6e73]">
                    LinkedIn Career Pedigree
                  </div>
                  <div className="text-xs font-bold text-[#1d1d1f]">
                    {activeCoverLetter.linkedinCompanies.join(" · ")}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-[#f5f5f7] p-3.5 space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6e6e73]">
                  Resume &amp; LinkedIn Impact Highlights
                </div>
                <ul className="space-y-1.5 text-xs text-[#1d1d1f] leading-relaxed">
                  {activeCoverLetter.experienceHighlights.map((hl, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="break-words">{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {activeCoverLetter.certifications.length > 0 && (
                <div className="rounded-2xl bg-[#f5f5f7] p-3.5 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6e6e73]">
                    Verified Credentials
                  </div>
                  <div className="text-xs font-semibold text-[#1d1d1f] break-words">
                    {activeCoverLetter.certifications.join(" · ")}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-3.5 space-y-2">
                <div className="text-xs font-extrabold text-indigo-950">
                  Auto-Synced to 1-Click Bookmarklet!
                </div>
                <p className="text-[11px] text-indigo-900/85 leading-relaxed">
                  Your tailored Resume + LinkedIn cover letter is automatically wired into the{" "}
                  <strong>⚡ 1-Click External ATS Auto-Fill</strong> bookmarklet so external
                  Greenhouse, Lever &amp; Workday forms get this exact multi-paragraph cover letter.
                </p>
                <button
                  type="button"
                  onClick={() => setSubTab("autofill")}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-indigo-700 hover:underline cursor-pointer"
                >
                  Open External ATS Auto-Fill <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 3: AI MOCK INTERVIEW COPILOT                                  */}
      {/* ===================================================================== */}
      {subTab === "interview" && (
        <div className="space-y-5 min-w-0 max-w-full">
          {/* Top Readiness & Seniority Calibration Strip */}
          <div className="bento-card min-w-0 max-w-full rounded-[28px] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                  Role &amp; Seniority Calibrated Deck
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                  {copilotData?.seniorityLabel ||
                    profile.years_of_experience ||
                    profile.linkedin_profile?.totalExperience ||
                    profile.experience_level}
                </span>
              </div>
              <h2 className="text-xl font-extrabold text-[#1d1d1f] break-words">
                Mock Interview Prep for {activeAts.targetRole} @ {activeAts.targetCompany}
              </h2>
              <p className="text-xs text-[#6e6e73]">
                Practice answering aloud first, then reveal the high-scoring Model Answer &amp; Key
                Talking Points. Mark each card confident to track readiness.
              </p>
            </div>

            {/* Self-Check Confidence Meter */}
            <div className="rounded-2xl bg-[#f5f5f7] px-5 py-3.5 w-full lg:w-[270px] shrink-0 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#1d1d1f]">Interview Confidence Score</span>
                <span className="font-extrabold text-emerald-700">
                  {practicedCount}/{totalPracticeCards} ({readinessPct}%)
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white overflow-hidden border border-black/5">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${readinessPct}%` }}
                />
              </div>
              <div className="text-[11px] text-[#6e6e73]">
                {readinessPct >= 80
                  ? "Interview Ready! Review Questions to Ask."
                  : "Mark flashcards 'Confident' as you practice aloud."}
              </div>
            </div>
          </div>

          {/* Deck Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                id: "technical" as const,
                label: `Role-Specific Technical Deep Dive (${
                  copilotData?.interviewKit.technicalQuestions.length || 6
                })`,
                icon: <Layers className="w-3.5 h-3.5" />,
              },
              {
                id: "star" as const,
                label: `STAR Behavioral Stories (${
                  copilotData?.interviewKit.behavioralQuestions.length || 3
                })`,
                icon: <Award className="w-3.5 h-3.5" />,
              },
              {
                id: "ask" as const,
                label: `Questions to Ask the Interviewer (${
                  copilotData?.interviewKit.questionsToAsk.length || 4
                })`,
                icon: <BookOpen className="w-3.5 h-3.5" />,
              },
            ].map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setInterviewDeckFilter(d.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                  interviewDeckFilter === d.id
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-white border border-black/10 text-[#1d1d1f] hover:border-indigo-300"
                }`}
              >
                {d.icon}
                {d.label}
              </button>
            ))}
          </div>

          {loadingCopilot && !copilotData ? (
            <div className="bento-card rounded-[28px] p-10 text-center text-xs font-semibold text-[#6e6e73]">
              Generating tailored technical &amp; STAR interview flashcards...
            </div>
          ) : !copilotData ? (
            <div className="bento-card rounded-[28px] p-10 text-center space-y-3">
              <div className="text-sm font-bold text-[#1d1d1f]">
                Could not load AI Mock Interview Copilot flashcards
              </div>
              <p className="text-xs text-[#6e6e73]">
                The career copilot endpoint returned an error or was unreachable.
              </p>
              <button
                type="button"
                onClick={() => void runFullScan()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-indigo text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Copilot Scan
              </button>
            </div>
          ) : (
            <>
              {/* Technical Questions Deck */}
              {interviewDeckFilter === "technical" && (
                <div className="space-y-3.5">
                  {(copilotData?.interviewKit.technicalQuestions || []).map((q, idx) => {
                    const isOpen = Boolean(expandedQuestionIds[q.id]);
                    const isConfident = Boolean(confidentIds[q.id]);
                    return (
                      <div key={q.id} className="bento-card min-w-0 max-w-full rounded-[24px] p-5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-extrabold">
                                Q{idx + 1} · {q.category}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  q.difficulty === "Architecture"
                                    ? "bg-amber-50 text-amber-800 border border-amber-200"
                                    : "bg-[#f5f5f7] text-[#52525b]"
                                }`}
                              >
                                {q.difficulty}
                              </span>
                            </div>
                            <h3 className="text-sm sm:text-base font-extrabold text-[#1d1d1f] leading-snug">
                              {q.question}
                            </h3>
                            <p className="text-xs text-[#6e6e73]">
                              <strong>Why interviewers ask this:</strong> {q.whyAsked}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setConfidentIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                              }
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                                isConfident
                                  ? "bg-emerald-600 text-white border-emerald-600"
                                  : "bg-white text-[#52525b] border-black/12 hover:text-[#1d1d1f]"
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              {isConfident ? "Confident" : "Mark Confident"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedQuestionIds((prev) => ({
                                  ...prev,
                                  [q.id]: !prev[q.id],
                                }))
                              }
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#f5f5f7] hover:bg-black/8 text-xs font-bold text-[#1d1d1f] cursor-pointer"
                            >
                              {isOpen ? "Hide Answer" : "Reveal Model Answer"}
                              {isOpen ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div className="pt-2 border-t border-black/8 grid grid-cols-1 lg:grid-cols-12 gap-4">
                            <div className="lg:col-span-5 rounded-2xl bg-[#f5f5f7] p-4 space-y-2">
                              <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
                                Key Talking Points to Hit
                              </div>
                              <ul className="space-y-1.5 text-xs text-[#1d1d1f]">
                                {q.keyTalkingPoints.map((pt, pIdx) => (
                                  <li key={pIdx} className="flex items-start gap-2">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                    <span>{pt}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="lg:col-span-7 rounded-2xl bg-indigo-50/55 border border-indigo-100 p-4 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-900">
                                  90-Second High-Scoring Model Answer
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyText(q.id, q.modelAnswer, `${q.category} Model Answer`)
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" /> Copy
                                </button>
                              </div>
                              <p className="text-xs text-[#1d1d1f] leading-relaxed">
                                &ldquo;{q.modelAnswer}&rdquo;
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Behavioral STAR Questions Deck */}
              {interviewDeckFilter === "star" && (
                <div className="space-y-4">
                  {(copilotData?.interviewKit.behavioralQuestions || []).map((sq, idx) => {
                    const isOpen = expandedQuestionIds[sq.id] ?? true;
                    const isConfident = Boolean(confidentIds[sq.id]);
                    return (
                      <div key={sq.id} className="bento-card rounded-[24px] p-5 space-y-3.5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-extrabold">
                                STAR #{idx + 1} · {sq.competency}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-[#f5f5f7] text-[#52525b] text-[11px] font-bold">
                                {sq.seniorityLens}
                              </span>
                            </div>
                            <h3 className="text-sm sm:text-base font-extrabold text-[#1d1d1f]">
                              {sq.question}
                            </h3>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setConfidentIds((prev) => ({ ...prev, [sq.id]: !prev[sq.id] }))
                              }
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                                isConfident
                                  ? "bg-emerald-600 text-white border-emerald-600"
                                  : "bg-white text-[#52525b] border-black/12"
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              {isConfident ? "Confident" : "Mark Confident"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedQuestionIds((prev) => ({
                                  ...prev,
                                  [sq.id]: !isOpen,
                                }))
                              }
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#f5f5f7] text-xs font-bold text-[#1d1d1f] cursor-pointer"
                            >
                              {isOpen ? "Collapse" : "Show STAR Story"}
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div className="space-y-3 pt-2 border-t border-black/8">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                              {[
                                { tag: "S · Situation", text: sq.starBreakdown.situation },
                                { tag: "T · Task", text: sq.starBreakdown.task },
                                { tag: "A · Action", text: sq.starBreakdown.action },
                                { tag: "R · Result", text: sq.starBreakdown.result },
                              ].map((part) => (
                                <div
                                  key={part.tag}
                                  className="rounded-2xl bg-[#f5f5f7] p-3.5 space-y-1"
                                >
                                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                                    {part.tag}
                                  </div>
                                  <p className="text-xs text-[#1d1d1f] leading-relaxed">
                                    {part.text}
                                  </p>
                                </div>
                              ))}
                            </div>

                            <div className="rounded-2xl bg-emerald-50/55 border border-emerald-200 p-4 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900">
                                  Spoken Delivery Script (Personalized to Your Profile)
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyText(sq.id, sq.modelAnswer, "STAR Behavioral Script")
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 hover:underline cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" /> Copy Script
                                </button>
                              </div>
                              <p className="text-xs text-[#1d1d1f] leading-relaxed">
                                &ldquo;{sq.modelAnswer}&rdquo;
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Reverse Interview Questions */}
              {interviewDeckFilter === "ask" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(copilotData?.interviewKit.questionsToAsk || []).map((rq) => (
                    <div
                      key={rq.id}
                      className="bento-card rounded-[24px] p-5 flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-extrabold">
                            {rq.theme}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(rq.id, rq.question, "Interviewer Question")}
                            className="p-1.5 rounded-lg hover:bg-[#f5f5f7] text-[#6e6e73] cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-sm font-extrabold text-[#1d1d1f] leading-snug">
                          &ldquo;{rq.question}&rdquo;
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#f5f5f7] p-3 text-xs text-[#52525b]">
                        <strong className="text-[#1d1d1f]">Why this impresses:</strong>{" "}
                        {rq.whyItWorks}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 4: SALARY BENCHMARK & RECRUITER SCRIPTS                       */}
      {/* ===================================================================== */}
      {subTab === "salary" && (
        <div className="space-y-5 min-w-0 max-w-full">
          {loadingCopilot && !copilotData ? (
            <div className="bento-card rounded-[28px] p-10 text-center text-xs font-semibold text-[#6e6e73] flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
              <span>Loading Levels.fyi-style CTC bands &amp; negotiation scripts...</span>
            </div>
          ) : !copilotData ? (
            <div className="bento-card rounded-[28px] p-10 text-center space-y-3">
              <div className="text-sm font-bold text-[#1d1d1f]">
                Could not load Salary Benchmark &amp; Recruiter Scripts
              </div>
              <p className="text-xs text-[#6e6e73]">
                The career copilot endpoint returned an error or was unreachable.
              </p>
              <button
                type="button"
                onClick={() => void runFullScan()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full btn-indigo text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Copilot Scan
              </button>
            </div>
          ) : (
            <>
              {/* Salary & CTC Intelligence Card */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 min-w-0">
            <div className="xl:col-span-7 min-w-0 max-w-full bento-card rounded-[28px] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                    Levels.fyi-Style Market CTC Intelligence
                  </div>
                  <h2 className="text-xl font-extrabold text-[#1d1d1f]">
                    {copilotData?.salaryIntel.domainLabel || activeAts.targetRole}
                  </h2>
                  <p className="text-xs text-[#6e6e73] mt-0.5">
                    {copilotData?.salaryIntel.marketNote ||
                      "India GCC, Consulting & Global Remote compensation bands."}
                  </p>
                </div>

                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-right">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                    Recommended Anchor ({copilotData?.salaryIntel.candidateTier?.toUpperCase() || "MATCHED"})
                  </div>
                  <div className="text-lg font-extrabold text-emerald-950">
                    {copilotData?.salaryIntel.recommendedTargetCtcIndia || "6.5 – 9 LPA"}
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-800">
                    Remote: {copilotData?.salaryIntel.recommendedTargetUsdRemote || "$30k – $48k / yr"}
                  </div>
                </div>
              </div>

              {/* Visual CTC Range Bars (Entry / Mid / Senior 7+ Yrs) */}
              <div className="space-y-3.5">
                {(copilotData?.salaryIntel.bands || []).map((band) => {
                  const maxScale = 48;
                  const leftPct = Math.min(82, Math.round((band.indiaLpaMin / maxScale) * 100));
                  const widthPct = Math.max(
                    14,
                    Math.min(100 - leftPct, Math.round(((band.indiaLpaMax - band.indiaLpaMin) / maxScale) * 100))
                  );

                  return (
                    <div
                      key={band.tierKey}
                      className={`rounded-2xl p-4 border transition ${
                        band.highlightForCandidate
                          ? "bg-indigo-50/65 border-indigo-300 shadow-2xs"
                          : "bg-[#f5f5f7] border-transparent"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-[#1d1d1f]">
                            {band.label}
                          </span>
                          {band.highlightForCandidate && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold">
                              YOUR TIER
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-extrabold text-[#1d1d1f]">
                          ₹{band.indiaLpaMin} – ₹{band.indiaLpaMax} LPA{" "}
                          <span className="text-[#6e6e73] font-semibold">
                            (Median ₹{band.indiaLpaMedian}L · Remote ${band.globalUsdMin}k–$
                            {band.globalUsdMax}k)
                          </span>
                        </div>
                      </div>

                      <div className="relative w-full h-3 rounded-full bg-white border border-black/8 overflow-hidden">
                        <div
                          className={`absolute top-0 bottom-0 rounded-full ${
                            band.highlightForCandidate
                              ? "bg-gradient-to-r from-indigo-600 to-emerald-500"
                              : "bg-[#1d1d1f]/65"
                          }`}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        />
                      </div>

                      <div className="text-[11px] text-[#6e6e73] mt-1.5 flex items-center justify-between">
                        <span>{band.marketDemand}</span>
                        <span>Span: {band.yearsRange}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Negotiation Leverage Points */}
            <div className="xl:col-span-5 min-w-0 max-w-full bento-card rounded-[28px] p-6 space-y-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                  <DollarSign className="w-3.5 h-3.5" /> Personalized Offer Leverage
                </div>
                <h2 className="text-lg font-extrabold text-[#1d1d1f]">
                  Why You Can Anchor Top-of-Band
                </h2>
              </div>

              <div className="space-y-3">
                {(copilotData?.salaryIntel.leveragePoints || []).map((lp, idx) => (
                  <div key={idx} className="rounded-2xl bg-[#f5f5f7] p-4 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1d1d1f]">{lp.title}</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                        {lp.impactBadge}
                      </span>
                    </div>
                    <p className="text-xs text-[#52525b] leading-relaxed">{lp.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 4 Smart Outreach, Follow-Up & Negotiation Scripts */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                  1-Click Recruiter &amp; Hiring Manager Playbook
                </div>
                <h2 className="text-lg font-extrabold text-[#1d1d1f]">
                  Tailored Outreach, Follow-Up &amp; CTC Scripts for {activeAts.targetCompany}
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 min-w-0">
              {(copilotData?.outreachTemplates || []).map((tpl) => {
                const isLinkedIn = tpl.id === "linkedin_note";
                const effectiveBody = isLinkedIn
                  ? customLinkedInNote ?? tpl.body
                  : tpl.body;
                const charCount = effectiveBody.length;

                return (
                  <div
                    key={tpl.id}
                    className="bento-card min-w-0 max-w-full overflow-hidden rounded-[28px] p-6 flex flex-col justify-between space-y-3.5"
                  >
                    <div className="space-y-2.5 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-extrabold text-[#1d1d1f]">{tpl.label}</h3>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                                isLinkedIn && charCount > 300
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-indigo-50 text-indigo-700"
                              }`}
                            >
                              {isLinkedIn ? `${charCount} / 300 chars` : tpl.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6e6e73] mt-0.5">{tpl.whenToUse}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              tpl.id,
                              tpl.subject
                                ? `Subject: ${tpl.subject}\n\n${effectiveBody}`
                                : effectiveBody,
                              tpl.label
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full btn-editorial text-xs font-bold cursor-pointer shrink-0"
                        >
                          {copiedKey === tpl.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          {copiedKey === tpl.id ? "Copied!" : "Copy Script"}
                        </button>
                      </div>

                      {tpl.subject && (
                        <div className="rounded-xl bg-[#f5f5f7] px-3.5 py-2 flex items-center justify-between gap-2 min-w-0">
                          <div className="text-xs text-[#1d1d1f] truncate min-w-0">
                            <strong>Subject:</strong> {tpl.subject}
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(`${tpl.id}-subj`, tpl.subject!, "Email Subject")}
                            className="text-[11px] font-bold text-indigo-600 hover:underline shrink-0 cursor-pointer"
                          >
                            Copy Subject
                          </button>
                        </div>
                      )}

                      {isLinkedIn ? (
                        <textarea
                          rows={4}
                          value={effectiveBody}
                          onChange={(e) => setCustomLinkedInNote(e.target.value)}
                          className="w-full min-w-0 rounded-2xl editorial-input p-3.5 text-xs leading-relaxed"
                        />
                      ) : (
                        <pre className="rounded-2xl bg-[#f5f5f7] p-4 text-xs text-[#1d1d1f] whitespace-pre-wrap break-words overflow-x-hidden font-sans leading-relaxed m-0">
                          {effectiveBody}
                        </pre>
                      )}
                    </div>

                    <div className="text-[11px] text-emerald-800 bg-emerald-50/70 border border-emerald-200/70 rounded-xl px-3.5 py-2 font-medium">
                      <strong>Pro Tip:</strong> {tpl.proTip}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 5: 1-CLICK EXTERNAL ATS AUTO-FILL BOOKMARKLET                 */}
      {/* ===================================================================== */}
      {subTab === "autofill" && (
        <div className="min-w-0 max-w-full">
          {(() => {
            const autofillProfilePayload = {
              full_name: profile.full_name || user.full_name,
              email: profile.email || user.email,
              phone: profile.phone || user.phone,
              linkedin_url:
                profile.linkedin_profile?.publicUrl || profile.linkedin_url || user.linkedin_url,
              naukri_url: profile.naukri_url,
              headline:
                profile.headline || profile.linkedin_profile?.headline || activeAts.targetRole,
              experience_level:
                profile.years_of_experience ||
                profile.linkedin_profile?.totalExperience ||
                profile.experience_level,
              skills: Array.from(
                new Set([
                  ...activeCoverLetter.relevantTech,
                  ...(profile.skills || []),
                  ...(profile.linkedin_profile?.topSkills || []),
                ])
              ),
              min_salary: profile.min_salary,
              cover_letter: editableClBody ?? activeCoverLetter.body,
              experience_highlights: activeCoverLetter.experienceHighlights,
              linkedin_companies: activeCoverLetter.linkedinCompanies,
              certifications: activeCoverLetter.certifications,
              education: activeCoverLetter.educationSummary,
            };
            return <UniversalAutofillCard profile={autofillProfilePayload} />;
          })()}
        </div>
      )}
    </div>
  );
}
