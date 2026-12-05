import { createHash } from "node:crypto";

export type RegulatedTrack = "student_passout" | "working_professional";

export type JobExperienceTier = "entry_student" | "experienced_lateral";

export interface TrackSignalInput {
  candidate_track?: string | null;
  years_of_experience?: string | null;
  experience_level?: string | null;
  current_company?: string | null;
  current_designation?: string | null;
  current_ctc?: string | null;
  headline?: string | null;
  resume_text?: string | null;
  graduation_year?: string | null;
  linkedin_experiences?: Array<{
    title?: string;
    company?: string;
    duration?: string;
    date_range?: string;
    is_current?: boolean;
  }> | null;
}

export interface TrackSignalResult {
  isWorkingPro: boolean;
  reasons: string[];
  totalWorkMonths: number;
  detectedGradYear: number | null;
}

const NON_EMPLOYER_PLACEHOLDERS =
  /^(?:n\/?a|na|none|nil|null|fresher|student|intern|unemployed|self|college|university|-+|—)$/i;

const EXPERIENCED_ROLE_REGEX =
  /\b(?:senior|sr\.?|staff|principal|lead|tech\s*lead|team\s*lead|architect|manager|engineering\s*manager|director|vp|head\s+of|sde[- ]?[23]|sde[- ]?ii|sde[- ]?iii|engineer\s*ii|engineer\s*iii)\b/i;

const EXPERIENCED_YEARS_REGEX =
  /\b([2-9]|\d{2,})(?:\.\d+)?\+?\s*(?:yrs?|years?)\b/i;

const ACADEMIC_OR_INTERN_CONTEXT_REGEX =
  /\b(?:intern|internship|trainee|apprentice|fellow|campus\s+ambassador|teaching\s+assistant|b\.?\s*tech|b\.?\s*e\.?|m\.?\s*tech|m\.?\s*e\.?|mca|bca|b\.?\s*sc|m\.?\s*sc|b\.?\s*com|m\.?\s*com|bba|mba|bachelor|master|university|college|school|10th|12th|hsc|ssc|cbse|icse|diploma|academic\s+project|capstone)\b/i;

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

export function parseYearsNumeric(raw?: string | null): number {
  const s = String(raw || "").trim();
  if (!s) return 0;
  const match = s.match(/(\d+(?:\.\d+)?)/);
  return match ? parseFloat(match[1]) || 0 : 0;
}

export function parseGraduationYear(raw?: string | null): number | null {
  const s = String(raw || "").trim();
  if (!s) return null;
  const matches = s.match(/\b(19\d{2}|20[0-3]\d)\b/g);
  if (!matches || matches.length === 0) return null;
  const years = matches.map((m) => Number(m)).filter((y) => y >= 1980 && y <= 2035);
  return years.length > 0 ? Math.max(...years) : null;
}

function parseMonthYearToken(
  monthRaw: string | undefined,
  yearRaw: string
): { year: number; month: number } | null {
  const year = Number(yearRaw);
  if (!Number.isFinite(year) || year < 1990 || year > 2035) return null;
  if (!monthRaw) return { year, month: 6 };
  const trimmed = monthRaw.trim().toLowerCase();
  if (/^\d{1,2}$/.test(trimmed)) {
    const m = Number(trimmed);
    if (m >= 1 && m <= 12) return { year, month: m };
  }
  const m = MONTH_MAP[trimmed];
  return m ? { year, month: m } : { year, month: 6 };
}

function monthsBetween(
  start: { year: number; month: number },
  end: { year: number; month: number }
): number {
  const diff = (end.year - start.year) * 12 + (end.month - start.month) + 1;
  return diff > 0 && diff <= 480 ? diff : 0;
}

/**
 * Estimates total non-internship, non-academic work months from resume text
 * by scanning line-by-line for employment date ranges.
 */
export function estimateNonInternWorkMonths(resumeText?: string | null): number {
  const text = String(resumeText || "");
  if (!text.trim()) return 0;

  const now = new Date();
  const currentYM = { year: now.getFullYear(), month: now.getMonth() + 1 };
  const lines = text.split(/\r?\n/);

  const monthNames =
    "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
  const rangeRegex = new RegExp(
    `(?:(${monthNames}|\\d{1,2})[\\s./-]+)?(20\\d{2}|19\\d{2})\\s*(?:-|–|—|to)\\s*(?:(present|current|till\\s*date|now|ongoing)|(?:(${monthNames}|\\d{1,2})[\\s./-]+)?(20\\d{2}|19\\d{2}))`,
    "gi"
  );

  let totalMonths = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const context = [lines[i - 1] || "", line, lines[i + 1] || ""].join(" ");
    if (ACADEMIC_OR_INTERN_CONTEXT_REGEX.test(context)) {
      continue;
    }

    rangeRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rangeRegex.exec(line)) !== null) {
      const start = parseMonthYearToken(match[1], match[2]);
      const end = match[3]
        ? currentYM
        : parseMonthYearToken(match[4], match[5]);
      if (!start || !end) continue;
      // Ignore single-year future or invalid ranges
      if (start.year > currentYM.year) continue;
      const m = monthsBetween(start, end);
      if (m > 0) {
        totalMonths += m;
      }
    }
  }
  return totalMonths;
}

function extractLatestDegreeYearFromResume(resumeText?: string | null): number | null {
  const text = String(resumeText || "");
  if (!text.trim()) return null;
  const degreeRegex =
    /\b(?:b\.?\s*tech|b\.?\s*e\.?|m\.?\s*tech|m\.?\s*e\.?|mca|bca|b\.?\s*sc|m\.?\s*sc|bachelor|master|b\.?\s*com|mba|bba)\b[^\n]{0,80}\b(20[0-3]\d)\b/gi;
  const years: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = degreeRegex.exec(text)) !== null) {
    const y = Number(match[1]);
    if (y >= 2000 && y <= 2035) years.push(y);
  }
  return years.length > 0 ? Math.max(...years) : null;
}

export function detectWorkingProfessionalSignals(input: TrackSignalInput): TrackSignalResult {
  const reasons: string[] = [];
  const currentYear = new Date().getFullYear();

  if (parseYearsNumeric(input.years_of_experience) >= 2) {
    reasons.push("years_of_experience_gte_2");
  }

  const company = String(input.current_company || "").trim();
  if (company && !NON_EMPLOYER_PLACEHOLDERS.test(company)) {
    reasons.push("current_company_present");
  }

  const ctc = String(input.current_ctc || "").trim();
  if (ctc && !/^(?:0|0\.0+|n\/?a|na|none|nil|fresher|-+|—)$/i.test(ctc)) {
    reasons.push("current_ctc_present");
  }

  const expLevel = String(input.experience_level || "").trim();
  if (
    expLevel &&
    !/fresher|student|entry|intern|0-1/i.test(expLevel) &&
    (EXPERIENCED_YEARS_REGEX.test(expLevel) || EXPERIENCED_ROLE_REGEX.test(expLevel))
  ) {
    reasons.push("experience_level_experienced");
  }

  const designation = String(input.current_designation || "").trim();
  if (designation && EXPERIENCED_ROLE_REGEX.test(designation)) {
    reasons.push("current_designation_senior");
  }

  const headline = String(input.headline || "").trim();
  if (
    headline &&
    !/graduating\s+student|class\s+of\s+\d{4}/i.test(headline) &&
    (EXPERIENCED_YEARS_REGEX.test(headline) || EXPERIENCED_ROLE_REGEX.test(headline))
  ) {
    reasons.push("headline_experienced");
  }

  const resumeText = String(input.resume_text || "");
  if (
    resumeText &&
    /\b([2-9]|\d{2,})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp|industry|software|development|engineering)\b/i.test(
      resumeText
    )
  ) {
    reasons.push("resume_explicit_years");
  }

  const totalWorkMonths = estimateNonInternWorkMonths(resumeText);
  if (totalWorkMonths >= 15) {
    reasons.push("resume_employment_timeline_gte_15m");
  }

  if (Array.isArray(input.linkedin_experiences)) {
    const nonInternRoles = input.linkedin_experiences.filter((exp) => {
      const title = String(exp.title || "").trim();
      const comp = String(exp.company || "").trim();
      if (!title && !comp) return false;
      if (ACADEMIC_OR_INTERN_CONTEXT_REGEX.test(title)) return false;
      return Boolean(comp && !NON_EMPLOYER_PLACEHOLDERS.test(comp));
    });
    if (nonInternRoles.some((exp) => EXPERIENCED_ROLE_REGEX.test(String(exp.title || "")))) {
      reasons.push("linkedin_senior_role");
    }
    if (nonInternRoles.some((exp) => exp.is_current)) {
      reasons.push("linkedin_current_employer");
    }
    if (nonInternRoles.length >= 2) {
      reasons.push("linkedin_multiple_fulltime_roles");
    }
  }

  const explicitGradYear = parseGraduationYear(input.graduation_year);
  const resumeGradYear = extractLatestDegreeYearFromResume(resumeText);
  const detectedGradYear = explicitGradYear ?? resumeGradYear;
  if (detectedGradYear !== null && detectedGradYear <= currentYear - 2) {
    reasons.push(`graduated_past_${detectedGradYear}`);
  }

  return {
    isWorkingPro: reasons.length > 0,
    reasons,
    totalWorkMonths,
    detectedGradYear,
  };
}

export function hasWorkingProfessionalSignals(input: TrackSignalInput): boolean {
  return detectWorkingProfessionalSignals(input).isWorkingPro;
}

const ENTRY_TITLE_REGEX =
  /\b(intern|internship|fresher|trainee|graduate\s+engineer|campus|apprentice|junior|jr\.?|entry[- ]level)\b/i;

const CAMPUS_SOURCES = new Set([
  "campus_drive",
  "naukri_campus",
  "joinsuperset",
  "cuvette",
]);

/**
 * Classifies whether a job posting is eligible for student_passout accounts
 * or is an experienced/lateral role requiring the working_professional track.
 */
export function classifyJobExperienceTier(job: {
  title: string;
  description?: string;
  tags?: string[];
  source?: string;
}): { tier: JobExperienceTier; reason: string } {
  const source = String(job.source || "").toLowerCase().trim();
  if (CAMPUS_SOURCES.has(source)) {
    return { tier: "entry_student", reason: "Campus / fresher source" };
  }

  const title = String(job.title || "").trim();
  const tags = Array.isArray(job.tags) ? job.tags.join(" ") : "";
  const description = String(job.description || "");

  if (EXPERIENCED_ROLE_REGEX.test(title)) {
    return {
      tier: "experienced_lateral",
      reason: `Experienced role title (${title})`,
    };
  }

  // Explicitly entry-level titles (without senior markers) are student eligible
  if (ENTRY_TITLE_REGEX.test(title)) {
    return { tier: "entry_student", reason: "Entry-level / intern / trainee title" };
  }

  // Check explicit years requirements in title, tags, or description
  // Exclude "0-2 years" or "0 - 1 years" which are fresher-friendly
  const combined = `${title} ${tags} ${description.slice(0, 1200)}`;
  const expReqRegex =
    /(?:minimum|at\s+least|requires?|experience[:\s]+)?\b([2-9]|1\d)\s*(?:\+|to\s*\d+|-\s*\d+)?\s*(?:years?|yrs?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = expReqRegex.exec(combined)) !== null) {
    const idx = m.index;
    const prefix = combined.slice(Math.max(0, idx - 6), idx);
    // Skip "0-2 years" or "1-2 years"
    if (/(?:0|1)\s*[-–to]+\s*$/i.test(prefix)) {
      continue;
    }
    return {
      tier: "experienced_lateral",
      reason: `Requires ${m[0].trim()} experience`,
    };
  }

  return { tier: "entry_student", reason: "Entry / open eligibility" };
}

export function computeResumeHash(resumeText?: string | null): string {
  const normalized = String(resumeText || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  if (normalized.length < 50) return "";
  return createHash("sha256").update(normalized).digest("hex");
}

export function normalizePhoneForDedup(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 10) return "";
  return digits.slice(-10);
}

export function normalizeLinkedInForDedup(url?: string | null): string {
  const raw = String(url || "").trim().toLowerCase();
  if (!raw) return "";
  const m = raw.match(/linkedin\.com\/in\/([a-z0-9_-]+)/i);
  return m ? m[1] : "";
}
