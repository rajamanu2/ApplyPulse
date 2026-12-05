import { getDb, VERIFIED_SUBMITTED_SQL } from "./db";
import { sendHrEmail } from "./email-service";
import { decryptSecret } from "./crypto";
import { ensureLinkedInProfileSync, LinkedInProfileRecord } from "./linkedin-profile";
import { getPlatformLabel, JOB_PLATFORMS } from "./job-platforms";
import { publishRealtimeEvent } from "./realtime-bus";
import { checkQuotaForStudent, getUserSubscription } from "./subscriptions";
import { classifyJobExperienceTier } from "./track-regulation";
import {
  extractRelevantTechForTarget,
  generateTailoredCoverLetter,
} from "./cover-letter-engine";
import { resolveRequiredResumeAttachment } from "./pdf-resume-builder";
import {
  extractSkillsFromText,
  isCorruptedFieldValue,
  normalizeAndDedupeSkills,
} from "./resume-parser";

export type CandidateTrack = "student_passout" | "working_professional";

export interface StudentProfileData {
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  college_branch: string;
  graduation_year: string;
  linkedin_url: string;
  linkedin_connected: boolean;
  naukri_url: string;
  naukri_connected: boolean;
  headline: string;
  resume_filename: string;
  resume_path: string;
  resume_text: string;
  skills: string[];
  target_roles: string[];
  preferred_locations: string[];
  experience_level: string;
  min_salary: string;
  candidate_track: CandidateTrack;
  cgpa: string;
  active_backlogs: number;
  academic_projects: string[];
  internship_summary: string;
  years_of_experience: string;
  current_company: string;
  current_designation: string;
  current_ctc: string;
  notice_period: string;
  auto_apply_enabled: boolean;
  daily_limit: number;
  min_match_score: number;
  onboarding_completed: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  smtp_verified: boolean;
  has_smtp_pass: boolean;
  email_subject_template: string;
  email_body_template: string;
  linkedin_profile: LinkedInProfileRecord;
  linkedin_synced_at: string;
  google_gmail_connected?: boolean;
}

export interface HrContactRecord {
  id: number;
  company: string;
  company_type: string;
  location: string;
  primary_email: string;
  other_emails: string;
  careers_url: string;
  email_type: string;
  notes: string;
  source: string;
  source_file: string;
}

export function safeJsonArray(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function getStudentProfileById(
  userId: number,
  includeSecretPass = false
): (StudentProfileData & { smtp_pass?: string }) | null {
  const linkedinProfile = ensureLinkedInProfileSync(userId);
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id as user_id, u.full_name, u.email, u.phone, u.college_branch, u.graduation_year,
              u.linkedin_url, u.linkedin_connected, u.naukri_url, u.naukri_connected,
              p.headline, p.resume_filename, p.resume_path, p.resume_text, p.skills_json,
              p.target_roles_json, p.preferred_locations_json, p.experience_level, p.min_salary,
              p.auto_apply_enabled, p.daily_limit, p.min_match_score, p.onboarding_completed,
              p.smtp_host, p.smtp_port, p.smtp_user, p.smtp_pass, p.smtp_verified,
              p.email_subject_template, p.email_body_template, p.linkedin_synced_at,
              p.google_gmail_connected
       FROM users u
       LEFT JOIN student_profiles p ON p.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId);

  if (!row) return null;

  let personaRow: Record<string, unknown> | undefined;
  try {
    personaRow = db
      .prepare(
        `SELECT candidate_track, cgpa, active_backlogs, academic_projects_json,
                internship_summary, years_of_experience, current_company,
                current_designation, current_ctc, notice_period
         FROM student_profiles
         WHERE user_id = ?`
      )
      .get(userId) as Record<string, unknown> | undefined;
  } catch {
    // Safe fallback if Round 8 persona columns are not migrated yet
  }

  const rawTrack = String(personaRow?.candidate_track || "").trim();
  const emailLower = String(row.email || "").trim().toLowerCase();
  const expSignal = `${String(row.experience_level || "")} ${linkedinProfile.totalExperience || ""} ${String(personaRow?.years_of_experience || "")}`;
  const resolvedTrack: CandidateTrack =
    rawTrack === "working_professional"
      ? "working_professional"
      : rawTrack === "student_passout"
        ? "student_passout"
        : emailLower !== "student@apc.edu" &&
            /\b([1-9]\d*)\+?\s*(?:years?|yrs?)|\bsenior\b|\blead\b/i.test(expSignal)
          ? "working_professional"
          : "student_passout";

  const rawBranch = String(row.college_branch || "");
  const safeBranch = isCorruptedFieldValue(rawBranch) ? "" : rawBranch;

  const base: StudentProfileData & { smtp_pass?: string } = {
    user_id: Number(row.user_id),
    full_name: String(row.full_name),
    email: String(row.email),
    phone: String(row.phone || ""),
    college_branch: safeBranch,
    graduation_year: String(row.graduation_year || "2026"),
    linkedin_url: String(row.linkedin_url || ""),
    linkedin_connected: Boolean(row.linkedin_connected),
    naukri_url: String(row.naukri_url || ""),
    naukri_connected: Boolean(row.naukri_connected),
    headline: String(row.headline || ""),
    resume_filename: String(row.resume_filename || ""),
    resume_path: String(row.resume_path || ""),
    resume_text: String(row.resume_text || ""),
    skills: normalizeAndDedupeSkills(safeJsonArray(row.skills_json)),
    target_roles: safeJsonArray(row.target_roles_json),
    preferred_locations: safeJsonArray(row.preferred_locations_json),
    experience_level: String(row.experience_level || "Fresher / Entry Level"),
    min_salary: String(row.min_salary || "4 LPA"),
    candidate_track: resolvedTrack,
    cgpa: String(personaRow?.cgpa || ""),
    active_backlogs: Number(personaRow?.active_backlogs || 0),
    academic_projects: safeJsonArray(personaRow?.academic_projects_json),
    internship_summary: String(personaRow?.internship_summary || ""),
    years_of_experience: String(
      personaRow?.years_of_experience ||
        (resolvedTrack === "working_professional" ? linkedinProfile.totalExperience || "" : "")
    ),
    current_company: String(
      personaRow?.current_company ||
        (resolvedTrack === "working_professional"
          ? linkedinProfile.experience?.[0]?.company || ""
          : "")
    ),
    current_designation: String(
      personaRow?.current_designation ||
        (resolvedTrack === "working_professional"
          ? linkedinProfile.experience?.[0]?.title || ""
          : "")
    ),
    current_ctc: String(personaRow?.current_ctc || ""),
    notice_period: String(personaRow?.notice_period || "Immediate / 30 Days"),
    auto_apply_enabled: Boolean(row.auto_apply_enabled ?? 1),
    daily_limit: Number(row.daily_limit || 100),
    min_match_score: Number(row.min_match_score || 45),
    onboarding_completed: Boolean(row.onboarding_completed),
    smtp_host: String(row.smtp_host || "smtp.gmail.com"),
    smtp_port: Number(row.smtp_port || 587),
    smtp_user: String(row.smtp_user || ""),
    smtp_verified: Boolean(row.smtp_verified),
    has_smtp_pass: Boolean(row.smtp_pass),
    email_subject_template: String(
      row.email_subject_template || "Application for {{role}} — {{student_name}}"
    ),
    email_body_template: String(
      row.email_body_template ||
        "Dear Hiring Team at {{company}},\n\nI am {{student_name}} applying for {{role}}.\n\nBest regards,\n{{student_name}}"
    ),
    linkedin_profile: linkedinProfile,
    linkedin_synced_at: String(row.linkedin_synced_at || linkedinProfile.syncedAt || ""),
    google_gmail_connected: Boolean(row.google_gmail_connected),
  };

  if (includeSecretPass) {
    base.smtp_pass = decryptSecret(String(row.smtp_pass || ""));
  }

  return base;
}

function escapeRegexToken(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesSkillTokenStrictly(haystack: string, rawSkill: string): boolean {
  const skill = rawSkill.trim();
  if (!skill || !haystack) return false;
  const escaped = escapeRegexToken(skill);
  const lower = skill.toLowerCase();

  // Single-character or ultra-short ambiguous tokens (C, R, Go, AI, JS, TS, UI, QA, BI)
  // require strict non-identifier & non-symbol boundaries so "AI" never matches "email" and "C" never matches "C++"
  if (lower === "c" || lower === "r") {
    return new RegExp(`(?<![a-zA-Z0-9+#.])${escaped}(?![a-zA-Z0-9+#.])`, "i").test(haystack);
  }
  if (skill.length <= 3 && /^[a-z0-9]+$/i.test(skill)) {
    return new RegExp(`(?<![a-zA-Z0-9.])${escaped}(?![a-zA-Z0-9])`, "i").test(haystack);
  }
  return new RegExp(`(?<![a-zA-Z0-9])${escaped}(?![a-zA-Z0-9+#])`, "i").test(haystack);
}

function unpackExtractedTech(
  extracted: unknown
): { relevantTech: string[]; jdMatchedTech: string[] } {
  if (Array.isArray(extracted)) {
    const arr = extracted.map(String).filter(Boolean);
    return { relevantTech: arr, jdMatchedTech: [] };
  }
  if (extracted && typeof extracted === "object") {
    const obj = extracted as { relevantTech?: unknown; jdMatchedTech?: unknown };
    return {
      relevantTech: Array.isArray(obj.relevantTech)
        ? obj.relevantTech.map(String).filter(Boolean)
        : [],
      jdMatchedTech: Array.isArray(obj.jdMatchedTech)
        ? obj.jdMatchedTech.map(String).filter(Boolean)
        : [],
    };
  }
  return { relevantTech: [], jdMatchedTech: [] };
}

function deduplicateSkillsCaseInsensitive(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const trimmed = (raw || "").trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

type TechDomainKey =
  | "salesforce"
  | "fullstack_web"
  | "backend_api"
  | "data_ai"
  | "java_enterprise"
  | "cloud_devops"
  | "qa_testing"
  | "mobile"
  | "core_engineering";

const DOMAIN_DETECTORS: Array<{ domain: TechDomainKey; pattern: RegExp }> = [
  {
    domain: "salesforce",
    pattern:
      /\b(salesforce|sfdc|apex|lwc|lightning web|aura|soql|sosl|field service lightning|fsl|sales cloud|service cloud|cpq|omnistudio|mulesoft|trailhead)\b/i,
  },
  {
    domain: "fullstack_web",
    pattern:
      /\b(react|react\.js|reactjs|next\.js|nextjs|vue|vue\.js|angular|typescript|javascript|tailwind|html5?|css3?|redux|frontend|front-end|full[- ]?stack|mern|web developer|ui engineer)\b/i,
  },
  {
    domain: "data_ai",
    pattern:
      /\b(data scientist|data science|data analyst|data analytics|data engineer|machine learning|deep learning|artificial intelligence|genai|llm|pandas|numpy|scikit|pytorch|tensorflow|power bi|tableau|snowflake|spark|airflow|etl|bigquery|nlp|analytics)\b/i,
  },
  {
    domain: "java_enterprise",
    pattern: /\b(java|spring|spring boot|hibernate|j2ee|maven|gradle|microservices)\b/i,
  },
  {
    domain: "backend_api",
    pattern:
      /\b(node\.js|nodejs|express|nestjs|fastapi|django|flask|golang|rust|c#|\.net|graphql|grpc|backend|back-end|api engineer|postgresql|mysql|mongodb|redis)\b/i,
  },
  {
    domain: "cloud_devops",
    pattern:
      /\b(devops|sre|site reliability|kubernetes|k8s|docker|terraform|ansible|jenkins|github actions|ci\/cd|aws|azure|gcp|cloud architect|cloud engineer|platform engineer|linux)\b/i,
  },
  {
    domain: "qa_testing",
    pattern:
      /\b(qa|quality assurance|sdet|test automation|automation tester|selenium|playwright|cypress|junit|testng|manual testing)\b/i,
  },
  {
    domain: "mobile",
    pattern: /\b(android|ios|swift|kotlin|flutter|react native|mobile developer|mobile app)\b/i,
  },
  {
    domain: "core_engineering",
    pattern: /\b(embedded|vlsi|verilog|iot|autocad|matlab|mechanical|civil|electrical|firmware)\b/i,
  },
];

// Specialized job title families that require matching domain skills from the candidate
const STRICT_SPECIALIZED_JOB_DOMAINS: Array<{
  domain: TechDomainKey;
  titlePattern: RegExp;
}> = [
  {
    domain: "salesforce",
    titlePattern:
      /\b(salesforce|sfdc|apex|lwc|field service lightning|fsl|omnistudio|cpq|mulesoft)\b/i,
  },
  {
    domain: "data_ai",
    titlePattern:
      /\b(data scientist|data analyst|data engineer|machine learning|ml engineer|ai engineer|deep learning|power bi|tableau|bi analyst|analytics engineer|nlp)\b/i,
  },
  {
    domain: "mobile",
    titlePattern: /\b(ios developer|ios engineer|android developer|android engineer|flutter|react native|swift)\b/i,
  },
  {
    domain: "qa_testing",
    titlePattern: /\b(qa |quality assurance|sdet|test automation|selenium|playwright)\b/i,
  },
  {
    domain: "core_engineering",
    titlePattern: /\b(embedded|vlsi|firmware|mechanical|civil engineer|structural|autocad)\b/i,
  },
  {
    domain: "java_enterprise",
    titlePattern: /\b(java developer|java engineer|spring boot|j2ee)\b/i,
  },
  {
    domain: "cloud_devops",
    titlePattern: /\b(devops|site reliability|sre|kubernetes|terraform|aws cloud engineer|platform engineer)\b/i,
  },
  {
    domain: "fullstack_web",
    titlePattern:
      /\b(react|next\.js|nextjs|angular|vue|frontend|front-end|ui developer|full[- ]?stack)\b/i,
  },
];

const ROLE_STOPWORDS = new Set([
  "and",
  "the",
  "for",
  "with",
  "from",
  "senior",
  "junior",
  "associate",
  "lead",
  "principal",
  "staff",
  "intern",
  "internship",
  "trainee",
  "fresher",
  "graduate",
  "entry",
  "level",
  "years",
  "year",
  "yrs",
  "exp",
  "experience",
  "developer",
  "engineer",
  "engineering",
  "specialist",
  "consultant",
  "architect",
  "analyst",
  "manager",
  "executive",
  "member",
  "technical",
  "technology",
  "tech",
  "software",
  "cloud",
  "remote",
  "india",
  "role",
]);

function detectDomainsFromText(text: string): Set<TechDomainKey> {
  const out = new Set<TechDomainKey>();
  if (!text) return out;
  for (const entry of DOMAIN_DETECTORS) {
    if (entry.pattern.test(text)) {
      out.add(entry.domain);
    }
  }
  if (/\bpython\b/i.test(text)) {
    out.add("data_ai");
    out.add("backend_api");
  }
  if (/\b(sql|postgresql|mysql)\b/i.test(text) && !out.has("salesforce")) {
    if (/\b(pandas|power bi|tableau|analytics|machine learning|data)\b/i.test(text)) {
      out.add("data_ai");
    }
  }
  return out;
}

function doesCandidateMatchRolePhrase(role: string, jobTitle: string, candidateDomains: Set<TechDomainKey>): boolean {
  const rLower = role.toLowerCase().trim();
  const jLower = jobTitle.toLowerCase().trim();
  if (!rLower || !jLower) return false;

  // Check specialized job gate first: generic "Software Engineer" must NOT claim a match on "Salesforce Admin" or "iOS Developer"
  for (const spec of STRICT_SPECIALIZED_JOB_DOMAINS) {
    if (spec.titlePattern.test(jLower) && !candidateDomains.has(spec.domain)) {
      return false;
    }
  }

  const phrases = [
    "full stack",
    "fullstack",
    "full-stack",
    "frontend",
    "front-end",
    "front end",
    "backend",
    "back-end",
    "back end",
    "software engineer",
    "software developer",
    "sde",
    "web developer",
    "data analyst",
    "data scientist",
    "data engineer",
    "machine learning",
    "ai engineer",
    "ml engineer",
    "business analyst",
    "product manager",
    "devops",
    "cloud engineer",
    "cloud architect",
    "qa engineer",
    "test engineer",
    "sdet",
    "salesforce developer",
    "salesforce administrator",
    "salesforce admin",
    "salesforce architect",
    "java developer",
    "python developer",
    "node.js",
    "react",
    "next.js",
  ];

  for (const phrase of phrases) {
    if (rLower.includes(phrase) && jLower.includes(phrase)) {
      return true;
    }
  }

  // Allow cross-synonym equivalence within general SWE roles (when specialized check above passed)
  const swePattern = /\b(software engineer|software developer|sde|full[- ]?stack|application developer)\b/i;
  if (swePattern.test(rLower) && swePattern.test(jLower)) {
    return true;
  }

  const meaningfulTokens = role
    .split(/[^a-zA-Z0-9+#.]+/)
    .filter((t) => t.length >= 3 && !ROLE_STOPWORDS.has(t.toLowerCase()));

  return meaningfulTokens.some((t) => matchesSkillTokenStrictly(jobTitle, t));
}

export function scoreJobForStudent(
  job: {
    source?: string;
    title: string;
    company: string;
    location: string;
    remote: boolean;
    description: string;
    tags: string[];
  },
  profile: StudentProfileData
): { score: number; matchedSkills: string[]; reasons: string[] } {
  const titleAndTags = `${job.title} ${job.tags.join(" ")}`;
  const haystack = `${job.title} ${job.description} ${job.tags.join(" ")}`;

  const candidateSkills = deduplicateSkillsCaseInsensitive([
    ...profile.skills,
    ...(profile.linkedin_profile?.topSkills || []),
  ]);

  const candidateRolePool = deduplicateSkillsCaseInsensitive([
    ...profile.target_roles,
    profile.current_designation || "",
    profile.linkedin_profile?.experience?.[0]?.title || "",
    profile.headline || "",
  ]);

  const candidateCorpus = `${candidateSkills.join(" ")} ${candidateRolePool.join(" ")}`;
  const candidateDomains = detectDomainsFromText(candidateCorpus);
  const jobTitleDomains = detectDomainsFromText(titleAndTags);
  const jobFullDomains = detectDomainsFromText(haystack);

  const { jdMatchedTech } = unpackExtractedTech(
    extractRelevantTechForTarget(profile, {
      company: job.company,
      roleTitle: job.title,
      jobDescription: job.description,
      jobTags: job.tags,
      location: job.location,
    })
  );

  const directBoundaryHits = candidateSkills.filter((skill) =>
    matchesSkillTokenStrictly(haystack, skill)
  );
  const titleSkillHits = candidateSkills.filter((skill) =>
    matchesSkillTokenStrictly(titleAndTags, skill)
  );

  const exactMatched = deduplicateSkillsCaseInsensitive([
    ...titleSkillHits,
    ...jdMatchedTech,
    ...directBoundaryHits,
  ]);

  // Check if the job is strictly in a specialized domain that the candidate does NOT possess
  let strictDomainMismatch = false;
  for (const spec of STRICT_SPECIALIZED_JOB_DOMAINS) {
    if (spec.titlePattern.test(titleAndTags) && !candidateDomains.has(spec.domain)) {
      strictDomainMismatch = true;
      break;
    }
  }

  // Also penalize when a candidate is strictly specialized (e.g. pure Salesforce or pure Data) and the job has zero overlap
  if (
    !strictDomainMismatch &&
    candidateDomains.size > 0 &&
    jobTitleDomains.size > 0 &&
    Array.from(jobTitleDomains).every((d) => !candidateDomains.has(d))
  ) {
    // Allow close adjacency between fullstack_web <-> backend_api
    const webBackendBridge =
      (candidateDomains.has("fullstack_web") && jobTitleDomains.has("backend_api")) ||
      (candidateDomains.has("backend_api") && jobTitleDomains.has("fullstack_web"));
    if (!webBackendBridge) {
      strictDomainMismatch = true;
    }
  }

  if (strictDomainMismatch) {
    // Hard cap unrelated domain jobs at 18-32% so Salesforce jobs never rank high for React/Data users (and vice versa)
    const lowScore = Math.min(32, 18 + Math.min(3, exactMatched.length) * 4);
    return {
      score: lowScore,
      matchedSkills: exactMatched.slice(0, 3),
      reasons:
        exactMatched.length > 0
          ? [`Different primary domain (partial overlap: ${exactMatched.slice(0, 2).join(", ")})`]
          : ["Outside your primary resume tech track"],
    };
  }

  const sharedDomains = Array.from(jobFullDomains).filter((d) => candidateDomains.has(d));
  const hasDomainAlignment =
    sharedDomains.length > 0 ||
    (candidateDomains.has("fullstack_web") &&
      /\b(software engineer|software developer|sde|web|frontend|full[- ]?stack)\b/i.test(job.title));

  const reasons: string[] = [];
  let roleHit = false;
  for (const role of candidateRolePool) {
    if (doesCandidateMatchRolePhrase(role, job.title, candidateDomains)) {
      roleHit = true;
      reasons.push(`Role match: "${role.slice(0, 44)}"`);
      break;
    }
  }

  // Unrelated zero-overlap jobs without domain or role match stay low (24-38%)
  if (exactMatched.length === 0 && !hasDomainAlignment && !roleHit) {
    return {
      score: 26,
      matchedSkills: [],
      reasons: ["Low overlap with your current resume skills"],
    };
  }

  let score = hasDomainAlignment ? 48 : 34;

  // Reward exact verified skill matches strongly
  if (exactMatched.length >= 5) score += 34;
  else if (exactMatched.length === 4) score += 31;
  else if (exactMatched.length === 3) score += 27;
  else if (exactMatched.length === 2) score += 22;
  else if (exactMatched.length === 1) score += 14;

  if (titleSkillHits.length > 0) {
    score += Math.min(8, titleSkillHits.length * 4);
  }

  if (roleHit) {
    score += 11;
  }

  // Dual-Persona Track Fit (applied ONLY after domain relevance passes!)
  const jobSrc = (job.source || "").toLowerCase();
  if (profile.candidate_track === "student_passout") {
    if (
      jobSrc === "campus_drive" ||
      jobSrc === "naukri_campus" ||
      jobSrc === "joinsuperset" ||
      jobSrc === "cuvette"
    ) {
      score += 6;
      reasons.push("Campus & Passout Drive fit");
    }
    if (
      /\b(fresher|graduate|trainee|intern|internship|associate|entry|0\s*-\s*2|2025|2026|2027|campus)\b/i.test(
        haystack
      )
    ) {
      score += 5;
      reasons.push("Entry-level / Passout friendly");
    } else if (/\b(7\+|8\+|10\+|principal|staff|director|vp)\b/i.test(job.title)) {
      score -= 10;
    }
  } else if (profile.candidate_track === "working_professional") {
    if (
      /\b(senior|lead|architect|specialist|principal|staff|[3-9]\+\s*(?:years?|yrs?)|engineer\s*ii|sde[- ]?[23]|consultant)\b/i.test(
        haystack
      )
    ) {
      score += 7;
      reasons.push("Lateral seniority match");
    } else if (/\b(intern|internship|campus trainee)\b/i.test(job.title)) {
      score -= 12;
    }
  }

  const locLower = job.location.toLowerCase();
  const prefLocs = profile.preferred_locations.map((l) => l.toLowerCase());
  if (job.remote && (prefLocs.includes("remote") || prefLocs.length === 0)) {
    score += 4;
    reasons.push("Remote friendly");
  } else if (prefLocs.some((loc) => loc && locLower.includes(loc))) {
    score += 4;
    reasons.push("Preferred location");
  }

  const matchedSkills = exactMatched.slice(0, 8);
  if (matchedSkills.length > 0) {
    reasons.unshift(`Resume skills matched: ${matchedSkills.slice(0, 4).join(", ")}`);
  }

  return {
    score: Math.min(99, Math.max(18, score)),
    matchedSkills,
    reasons,
  };
}

export function scoreHrContactForStudent(
  contact: HrContactRecord,
  profile: StudentProfileData
): { score: number; matchedSkills: string[]; suggestedRole: string } {
  const haystack = `${contact.company} ${contact.company_type} ${contact.notes} ${contact.source_file}`;
  const haystackLower = haystack.toLowerCase();

  const candidateSkills = deduplicateSkillsCaseInsensitive([
    ...profile.skills,
    ...(profile.linkedin_profile?.topSkills || []),
  ]);

  const candidateRoles = deduplicateSkillsCaseInsensitive([
    ...profile.target_roles,
    profile.current_designation || "",
    profile.linkedin_profile?.experience?.[0]?.title || "",
  ]);

  const candidateDomains = detectDomainsFromText(
    `${candidateSkills.join(" ")} ${candidateRoles.join(" ")} ${profile.headline || ""}`
  );
  const hasSalesforceBackground = candidateDomains.has("salesforce");

  const isMultiPracticeEnterprise =
    /\b(deloitte|accenture|capgemini|cognizant|infosys|tcs|tata consultancy|wipro|tech mahindra|hcl|ibm|pwc|ey|kpmg|ntt|ltimindtree|mindtree|persistent|coforge|mphasis|hexaware|zoho|freshworks|amazon|google|microsoft|oracle|flipkart|razorpay|swiggy|paytm)\b/i.test(
      contact.company
    );

  const mentionsSalesforce = /\b(salesforce|sfdc|apex|lwc|crm partner)\b/i.test(haystack);
  const isSalesforceOnlyBoutique = mentionsSalesforce && !isMultiPracticeEnterprise;

  const primaryCandidateRole =
    profile.target_roles[0] ||
    profile.current_designation ||
    profile.linkedin_profile?.experience?.[0]?.title?.trim() ||
    (hasSalesforceBackground ? "Salesforce Developer" : "Software Engineer");

  // NEVER suggest a Salesforce role unless the student themselves is in the Salesforce track!
  const suggestedRole =
    mentionsSalesforce && hasSalesforceBackground
      ? candidateRoles.find((r) => /salesforce/i.test(r)) || "Salesforce Developer"
      : primaryCandidateRole;

  // If HR contact is a pure Salesforce boutique and student is NOT Salesforce -> low relevance score (24-32%)
  if (isSalesforceOnlyBoutique && !hasSalesforceBackground) {
    return {
      score: 26,
      matchedSkills: [],
      suggestedRole,
    };
  }

  const directHits = candidateSkills.filter((skill) =>
    matchesSkillTokenStrictly(haystack, skill)
  );

  const hrDomains = detectDomainsFromText(haystack);
  const domainOverlap = Array.from(hrDomains).some((d) => candidateDomains.has(d));

  const isBroadTechRecruiter =
    isMultiPracticeEnterprise ||
    /\b(product|saas|fintech|e-commerce|ecommerce|ai|data|analytics|full[- ]?stack|software|engineering|technology|it services|cloud|startup|campus)\b/i.test(
      haystack
    );

  // If candidate is strictly specialized in Salesforce, prioritize Salesforce HRs & multi-practice cloud consultancies
  if (hasSalesforceBackground && candidateDomains.size === 1 && !mentionsSalesforce && !isMultiPracticeEnterprise) {
    const baseNonSf = isBroadTechRecruiter ? 54 : 38;
    return {
      score: Math.min(68, baseNonSf + directHits.length * 6),
      matchedSkills: candidateSkills.slice(0, 4),
      suggestedRole,
    };
  }

  let score = domainOverlap ? 74 : isBroadTechRecruiter ? 68 : 48;

  if (directHits.length > 0) {
    score += Math.min(18, directHits.length * 6);
  }
  if (mentionsSalesforce && hasSalesforceBackground) {
    score += 16;
  }
  if (
    candidateDomains.has("data_ai") &&
    /\b(data|ai|analytics|machine learning|python|bi|fintech)\b/i.test(haystack)
  ) {
    score += 14;
  }
  if (
    (candidateDomains.has("fullstack_web") || candidateDomains.has("backend_api")) &&
    /\b(product|saas|web|frontend|full[- ]?stack|software|fintech|startup|engineering)\b/i.test(haystack)
  ) {
    score += 12;
  }

  const locLower = contact.location.toLowerCase();
  if (
    profile.preferred_locations.some((loc) => loc && locLower.includes(loc.toLowerCase())) ||
    locLower.includes("india") ||
    locLower.includes("remote") ||
    !locLower
  ) {
    score += 5;
  }

  const matchedSkills =
    directHits.length > 0
      ? deduplicateSkillsCaseInsensitive([...directHits, ...candidateSkills]).slice(0, 6)
      : candidateSkills.slice(0, 5);

  return {
    score: Math.min(98, Math.max(22, score)),
    matchedSkills,
    suggestedRole,
  };
}

export function renderEmailTemplate(
  template: string,
  vars: {
    student_name: string;
    company: string;
    role: string;
    skills: string;
    experience_level: string;
    linkedin_url: string;
    naukri_url: string;
    phone: string;
  }
): string {
  return template
    .replaceAll("{{student_name}}", vars.student_name)
    .replaceAll("{{company}}", vars.company)
    .replaceAll("{{role}}", vars.role)
    .replaceAll("{{skills}}", vars.skills || "Software Development")
    .replaceAll("{{experience_level}}", vars.experience_level)
    .replaceAll("{{linkedin_url}}", vars.linkedin_url || "Available on request")
    .replaceAll("{{naukri_url}}", vars.naukri_url || "Available on request")
    .replaceAll("{{phone}}", vars.phone || "Available on request");
}

function stripHtml(html: string): string {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRssItems(xml: string): Array<{
  title: string;
  link: string;
  description: string;
  pubDate: string;
  guid: string;
}> {
  const items: Array<{
    title: string;
    link: string;
    description: string;
    pubDate: string;
    guid: string;
  }> = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const pick = (tag: string) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
      return m ? stripHtml(m[1]) : "";
    };
    items.push({
      title: pick("title"),
      link: pick("link"),
      description: pick("description"),
      pubDate: pick("pubDate"),
      guid: pick("guid") || pick("link"),
    });
  }
  return items;
}

export function extractDynamicJobTags(
  jobText: string,
  feedTags: string[] = []
): string[] {
  const cleanText = stripHtml(jobText || "");
  const extracted = extractSkillsFromText(cleanText);
  const cleanFeedTags = (feedTags || [])
    .map((t) => String(t || "").trim())
    .filter(
      (t) =>
        t.length > 1 &&
        !/^(remote|full-?time|part-?time|contract|internship|entry-?level|junior|senior|mid|lead|hybrid|worldwide|global|anywhere|competitive|engineering|tech)$/i.test(
          t
        )
    );
  const merged = Array.from(new Set([...extracted, ...cleanFeedTags]));
  if (merged.length > 0) {
    return merged.slice(0, 8);
  }
  const fallback: string[] = [];
  if (/\b(?:frontend|react|vue|angular|ui|web)\b/i.test(cleanText)) fallback.push("React", "JavaScript", "TypeScript");
  if (/\b(?:backend|api|server|microservices|distributed)\b/i.test(cleanText)) fallback.push("Node.js", "REST API", "SQL");
  if (/\b(?:python|ai|ml|data|analytics|machine learning)\b/i.test(cleanText)) fallback.push("Python", "SQL", "Machine Learning");
  if (/\b(?:cloud|devops|aws|azure|infra|kubernetes|docker)\b/i.test(cleanText)) fallback.push("AWS", "Docker", "DevOps");
  if (/\b(?:salesforce|crm|apex|lwc)\b/i.test(cleanText)) fallback.push("Salesforce", "Apex", "LWC");
  if (/\b(?:java|spring)\b/i.test(cleanText)) fallback.push("Java", "Spring Boot", "SQL");
  if (/\b(?:qa|test|automation)\b/i.test(cleanText)) fallback.push("QA Automation", "Testing", "Selenium");
  if (fallback.length === 0) fallback.push("Software Engineer", "Full Stack", "TypeScript", "SQL");
  return Array.from(new Set(fallback)).slice(0, 8);
}

export async function syncOpenJobsFromApis(): Promise<{
  added: number;
  sources: Record<string, number>;
  errors: string[];
}> {
  const db = getDb();
  const insertJob = db.prepare(
    `INSERT OR IGNORE INTO jobs (external_id, source, title, company, location, remote, salary, description, tags_json, apply_url, hr_email, posted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)`
  );

  let added = 0;
  const sources: Record<string, number> = Object.fromEntries(
    JOB_PLATFORMS.map((p) => [p.id, 0])
  );
  const errors: string[] = [];

  const stagedJobs: Array<{
    extId: string;
    src: string;
    title: string;
    company: string;
    location: string;
    remote: number;
    salary: string;
    desc: string;
    tags: string[];
    url: string;
    postedAt: string;
  }> = [];

  let syncClosed = false;
  const syncStartedAt = Date.now();

  const saveJob = (
    extId: string,
    src: string,
    title: string,
    company: string,
    location: string,
    remote: number,
    salary: string,
    desc: string,
    tags: string[],
    url: string,
    postedAt: string
  ) => {
    if (syncClosed) return;
    stagedJobs.push({
      extId,
      src,
      title: title || "Open Role",
      company: company || "Hiring Company",
      location: location || "Remote / Global",
      remote,
      salary: salary || "Competitive",
      desc: stripHtml(desc).slice(0, 600),
      tags: tags.filter(Boolean).slice(0, 8),
      url: url || "",
      postedAt: postedAt || new Date().toISOString(),
    });
  };

  const recordSyncError = (label: string, err: unknown) => {
    if (syncClosed) return;
    errors.push(`${label}: ${err instanceof Error ? err.message : "unreachable"}`);
  };

  const directGreenhouseBoards: Array<{
    board: string;
    sourceId: string;
    company: string;
    compBand: string;
    isDirectAtsLabel?: boolean;
  }> = [
    {
      board: "cloudflare",
      sourceId: "greenhouse_live",
      company: "Cloudflare",
      compBand: "Competitive + Equity",
      isDirectAtsLabel: true,
    },
    {
      board: "postman",
      sourceId: "greenhouse_live",
      company: "Postman",
      compBand: "Competitive + Equity",
      isDirectAtsLabel: true,
    },
    {
      board: "stripe",
      sourceId: "stripe_jobs",
      company: "Stripe",
      compBand: "24 - 55 LPA / $140k+",
    },
    {
      board: "gitlab",
      sourceId: "gitlab_jobs",
      company: "GitLab",
      compBand: "$95k - $165k (100% Remote)",
    },
    {
      board: "anthropic",
      sourceId: "anthropic_careers",
      company: "Anthropic",
      compBand: "$180k - $320k + Equity",
    },
    {
      board: "datadog",
      sourceId: "datadog_jobs",
      company: "Datadog",
      compBand: "20 - 42 LPA / Competitive",
    },
    {
      board: "vercel",
      sourceId: "greenhouse_live",
      company: "Vercel",
      compBand: "22 - 45 LPA / $130k+",
      isDirectAtsLabel: true,
    },
    {
      board: "figma",
      sourceId: "greenhouse_live",
      company: "Figma",
      compBand: "$140k - $220k + Equity",
      isDirectAtsLabel: true,
    },
    {
      board: "coinbase",
      sourceId: "greenhouse_live",
      company: "Coinbase",
      compBand: "$130k - $210k (Remote)",
      isDirectAtsLabel: true,
    },
    {
      board: "discord",
      sourceId: "greenhouse_live",
      company: "Discord",
      compBand: "$135k - $205k + Equity",
      isDirectAtsLabel: true,
    },
    {
      board: "twilio",
      sourceId: "greenhouse_live",
      company: "Twilio",
      compBand: "18 - 38 LPA / Competitive",
      isDirectAtsLabel: true,
    },
    {
      board: "robinhood",
      sourceId: "greenhouse_live",
      company: "Robinhood",
      compBand: "$130k - $195k + Stock",
      isDirectAtsLabel: true,
    },
    {
      board: "brex",
      sourceId: "greenhouse_live",
      company: "Brex",
      compBand: "$120k - $190k (Remote)",
      isDirectAtsLabel: true,
    },
    {
      board: "scaleai",
      sourceId: "greenhouse_live",
      company: "Scale AI",
      compBand: "$140k - $220k + Equity",
      isDirectAtsLabel: true,
    },
    {
      board: "razorpay",
      sourceId: "greenhouse_live",
      company: "Razorpay",
      compBand: "16 - 36 LPA (Bengaluru)",
      isDirectAtsLabel: true,
    },
  ];

  const directAshbyBoards: Array<{
    board: string;
    company: string;
    compBand: string;
    homepage: string;
  }> = [
    {
      board: "linear",
      company: "Linear",
      compBand: "$120k - $190k + Equity",
      homepage: "https://linear.app/careers",
    },
    {
      board: "supabase",
      company: "Supabase",
      compBand: "$110k - $185k (100% Remote)",
      homepage: "https://supabase.com/careers",
    },
    {
      board: "ramp",
      company: "Ramp",
      compBand: "$130k - $210k + Equity",
      homepage: "https://ramp.com/careers",
    },
    {
      board: "deel",
      company: "Deel",
      compBand: "$90k - $160k (Global Remote)",
      homepage: "https://www.deel.com/careers",
    },
    {
      board: "notion",
      company: "Notion",
      compBand: "$135k - $210k + Stock",
      homepage: "https://www.notion.so/careers",
    },
  ];

  const directLeverBoards: Array<{
    board: string;
    company: string;
    compBand: string;
    homepage: string;
  }> = [
    {
      board: "palantir",
      company: "Palantir Technologies",
      compBand: "$140k - $220k / 28 - 55 LPA",
      homepage: "https://www.palantir.com/careers/",
    },
  ];

  const euXmlFeeds = [
    {
      url: "https://germantechjobs.de/job_feed.xml",
      sourceId: "germantechjobs",
      defaultLoc: "Berlin / Munich, Germany (EU Blue Card / Visa)",
      defaultSal: "€72k - €108k + Visa Support",
    },
    {
      url: "https://swissdevjobs.ch/job_feed.xml",
      sourceId: "swissdevjobs",
      defaultLoc: "Zurich / Geneva, Switzerland",
      defaultSal: "CHF 115k - CHF 150k",
    },
  ];

  // Execute all external public job API & ATS fetches strictly in parallel (< 3.5s ceiling)
  const feedTasks: Array<Promise<void>> = [
    // 1. Remotive
    (async () => {
      try {
        const res = await fetch("https://remotive.com/api/remote-jobs?limit=25", {
          signal: AbortSignal.timeout(3200),
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          jobs?: Array<{
            id: number;
            title: string;
            company_name: string;
            candidate_required_location?: string;
            salary?: string;
            description?: string;
            tags?: string[];
            url?: string;
            publication_date?: string;
          }>;
        };
        for (const j of (json.jobs || []).slice(0, 25)) {
          const dynamicTags = extractDynamicJobTags(
            `${j.title} ${j.description || ""}`,
            j.tags || []
          );
          saveJob(
            `remotive-${j.id}`,
            "remotive",
            j.title,
            j.company_name,
            j.candidate_required_location || "Remote / Worldwide",
            1,
            j.salary || "Competitive",
            j.description || "",
            dynamicTags,
            j.url || "",
            j.publication_date || new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError("Remotive", err);
      }
    })(),

    // 2. Arbeitnow
    (async () => {
      try {
        const res = await fetch("https://www.arbeitnow.com/api/job-board-api", {
          signal: AbortSignal.timeout(3200),
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          data?: Array<{
            slug: string;
            title: string;
            company_name: string;
            location?: string;
            remote?: boolean;
            description?: string;
            tags?: string[];
            url?: string;
            created_at?: number;
          }>;
        };
        for (const j of (json.data || []).slice(0, 20)) {
          const dynamicTags = extractDynamicJobTags(
            `${j.title} ${j.description || ""}`,
            j.tags || []
          );
          saveJob(
            `arbeitnow-${j.slug}`,
            "arbeitnow",
            j.title,
            j.company_name,
            j.location || "Remote / Global",
            j.remote ? 1 : 0,
            "Competitive",
            j.description || "",
            dynamicTags,
            j.url || "",
            j.created_at ? new Date(j.created_at * 1000).toISOString() : new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError("Arbeitnow", err);
      }
    })(),

    // 3. RemoteOK (World's largest remote tech JSON API)
    (async () => {
      try {
        const res = await fetch("https://remoteok.com/api", {
          signal: AbortSignal.timeout(3200),
          headers: { Accept: "application/json", "User-Agent": "ApplyPulseStudentPortal/1.0" },
        });
        if (!res.ok) return;
        const arr = (await res.json()) as Array<{
          id?: string;
          position?: string;
          company?: string;
          location?: string;
          salary_min?: number;
          salary_max?: number;
          description?: string;
          tags?: string[];
          url?: string;
          date?: string;
        }>;
        for (const j of arr.slice(1, 26)) {
          if (!j.id || !j.position) continue;
          const sal =
            j.salary_min && j.salary_max
              ? `$${Math.round(j.salary_min / 1000)}k - $${Math.round(j.salary_max / 1000)}k`
              : "Competitive";
          const dynamicTags = extractDynamicJobTags(
            `${j.position} ${j.description || ""}`,
            j.tags || []
          );
          saveJob(
            `remoteok-${j.id}`,
            "remoteok",
            j.position,
            j.company || "Remote Company",
            j.location || "Remote / Worldwide",
            1,
            sal,
            j.description || "",
            dynamicTags,
            j.url || "https://remoteok.com",
            j.date || new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError("RemoteOK", err);
      }
    })(),

    // 4. Jobicy (Remote tech, CRM, data, engineering JSON API)
    (async () => {
      try {
        const res = await fetch("https://jobicy.com/api/v2/remote-jobs?count=25", {
          signal: AbortSignal.timeout(3200),
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          jobs?: Array<{
            id: number;
            jobTitle: string;
            companyName: string;
            jobGeo?: string;
            annualSalaryMin?: string;
            annualSalaryMax?: string;
            salaryCurrency?: string;
            jobExcerpt?: string;
            jobIndustry?: string[];
            url?: string;
            pubDate?: string;
          }>;
        };
        for (const j of (json.jobs || []).slice(0, 25)) {
          const sal =
            j.annualSalaryMin && j.annualSalaryMax
              ? `${j.salaryCurrency || "$"}${j.annualSalaryMin} - ${j.annualSalaryMax}`
              : "Competitive";
          const dynamicTags = extractDynamicJobTags(
            `${j.jobTitle} ${j.jobExcerpt || ""}`,
            j.jobIndustry || []
          );
          saveJob(
            `jobicy-${j.id}`,
            "jobicy",
            j.jobTitle,
            j.companyName,
            j.jobGeo || "Remote / Worldwide",
            1,
            sal,
            j.jobExcerpt || "",
            dynamicTags,
            j.url || "",
            j.pubDate || new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError("Jobicy", err);
      }
    })(),

    // 5. Himalayas (Modern remote startup jobs JSON API)
    (async () => {
      try {
        const res = await fetch("https://himalayas.app/jobs/api?limit=20", {
          signal: AbortSignal.timeout(3200),
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          jobs?: Array<{
            guid?: string;
            title?: string;
            companyName?: string;
            locationRestrictions?: string[];
            minSalary?: number;
            maxSalary?: number;
            excerpt?: string;
            categories?: string[];
            applicationLink?: string;
            pubDate?: number;
          }>;
        };
        for (const j of (json.jobs || []).slice(0, 20)) {
          if (!j.title) continue;
          const sal =
            j.minSalary && j.maxSalary
              ? `$${Math.round(j.minSalary / 1000)}k - $${Math.round(j.maxSalary / 1000)}k`
              : "Competitive";
          const dynamicTags = extractDynamicJobTags(
            `${j.title} ${j.excerpt || ""}`,
            j.categories || []
          );
          saveJob(
            `himalayas-${j.guid || j.title}`,
            "himalayas",
            j.title,
            j.companyName || "Startup",
            j.locationRestrictions?.length ? j.locationRestrictions.join(", ") : "Remote / Global",
            1,
            sal,
            j.excerpt || "",
            dynamicTags,
            j.applicationLink || "https://himalayas.app/jobs",
            j.pubDate ? new Date(j.pubDate * 1000).toISOString() : new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError("Himalayas", err);
      }
    })(),

    // 6. The Muse (Entry-level, internship & software roles JSON API)
    (async () => {
      try {
        const res = await fetch(
          "https://www.themuse.com/api/public/jobs?category=Software%20Engineering&level=Entry%20Level&page=1",
          { signal: AbortSignal.timeout(3200), headers: { Accept: "application/json" } }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          results?: Array<{
            id: number;
            name: string;
            company?: { name?: string };
            locations?: Array<{ name?: string }>;
            contents?: string;
            categories?: Array<{ name?: string }>;
            refs?: { landing_page?: string };
            publication_date?: string;
          }>;
        };
        for (const j of (json.results || []).slice(0, 15)) {
          const dynamicTags = extractDynamicJobTags(
            `${j.name} ${j.contents || ""}`,
            j.categories?.map((c) => c.name || "").filter(Boolean) || []
          );
          saveJob(
            `themuse-${j.id}`,
            "themuse",
            j.name,
            j.company?.name || "Tech Employer",
            j.locations?.map((l) => l.name).filter(Boolean).join(", ") || "Flexible / Remote",
            0,
            "Competitive",
            j.contents || "",
            dynamicTags,
            j.refs?.landing_page || "https://www.themuse.com/jobs",
            j.publication_date || new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError("The Muse", err);
      }
    })(),

    // 7. We Work Remotely (Live RSS XML feed)
    (async () => {
      try {
        const res = await fetch("https://weworkremotely.com/remote-jobs.rss", {
          signal: AbortSignal.timeout(3200),
        });
        if (!res.ok) return;
        const xml = await res.text();
        const items = parseRssItems(xml).slice(0, 20);
        for (const item of items) {
          if (!item.title) continue;
          const [companyPart, ...roleParts] = item.title.split(":");
          const company = roleParts.length > 0 ? companyPart.trim() : "Remote Company";
          const role = roleParts.length > 0 ? roleParts.join(":").trim() : item.title;
          const dynamicTags = extractDynamicJobTags(
            `${role} ${company} ${item.description || ""}`,
            ["Remote"]
          );
          saveJob(
            `wwr-${item.guid}`,
            "weworkremotely",
            role,
            company,
            "Remote / Worldwide",
            1,
            "Competitive",
            item.description,
            dynamicTags,
            item.link,
            item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError("We Work Remotely", err);
      }
    })(),

    // 8. Working Nomads Public JSON API
    (async () => {
      try {
        const res = await fetch("https://www.workingnomads.com/api/exposed_jobs/", {
          signal: AbortSignal.timeout(3200),
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const arr = (await res.json()) as Array<{
          url?: string;
          title?: string;
          description?: string;
          company_name?: string;
          category_name?: string;
          tags?: string;
          location?: string;
          pub_date?: string;
        }>;
        const devJobs = arr.filter((j) =>
          /development|devops|data|system|software|salesforce/i.test(
            `${j.category_name || ""} ${j.title || ""} ${j.tags || ""}`
          )
        );
        for (const j of (devJobs.length > 0 ? devJobs : arr).slice(0, 12)) {
          if (!j.title) continue;
          const feedTags = (j.tags || "")
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          const dynamicTags = extractDynamicJobTags(
            `${j.title} ${j.description || ""}`,
            feedTags
          );
          saveJob(
            `wn-${Buffer.from(j.url || `${j.company_name}-${j.title}`).toString("base64url").slice(0, 28)}`,
            "workingnomads",
            j.title,
            j.company_name || "Working Nomads Employer",
            j.location || "Remote / Worldwide",
            1,
            "Competitive",
            j.description || `${j.title} at ${j.company_name || "Remote Tech Team"}`,
            dynamicTags,
            j.url || "https://www.workingnomads.com/jobs",
            j.pub_date || new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError("Working Nomads", err);
      }
    })(),

    // 9. Python.org Official Jobs RSS Feed
    (async () => {
      try {
        const res = await fetch("https://www.python.org/jobs/feed/rss/", {
          signal: AbortSignal.timeout(3200),
        });
        if (!res.ok) return;
        const xml = await res.text();
        const items = parseRssItems(xml).slice(0, 10);
        for (const item of items) {
          if (!item.title) continue;
          const parts = item.title.split(/\s+at\s+|\s+-\s+|\s+–\s+/i);
          const role = parts[0]?.trim() || item.title;
          const company =
            parts.length > 1 ? parts[parts.length - 1].trim() : "Python Foundation Employer";
          const dynamicTags = extractDynamicJobTags(
            `${role} ${company} ${item.description || ""}`,
            ["Python"]
          );
          saveJob(
            `pyorg-${Buffer.from(item.guid || item.title).toString("base64url").slice(0, 28)}`,
            "python_org",
            role,
            company,
            "Remote / Hybrid",
            1,
            "Competitive",
            item.description || `Official Python.org engineering listing: ${item.title}`,
            dynamicTags,
            item.link || "https://www.python.org/jobs/",
            item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError("Python.org", err);
      }
    })(),

    // 10. Hacker News YC Jobs Firebase JSON API (bounded within 3.2s budget)
    (async () => {
      try {
        const idsRes = await fetch("https://hacker-news.firebaseio.com/v0/jobstories.json", {
          signal: AbortSignal.timeout(3200),
          headers: { Accept: "application/json" },
        });
        if (!idsRes.ok || syncClosed || Date.now() - syncStartedAt > 2300) return;
        const storyIds = ((await idsRes.json()) as number[]).slice(0, 8);
        if (syncClosed || Date.now() - syncStartedAt > 2600) return;
        await Promise.allSettled(
          storyIds.map(async (sid) => {
            const itemRes = await fetch(
              `https://hacker-news.firebaseio.com/v0/item/${sid}.json`,
              {
                signal: AbortSignal.timeout(3200),
                headers: { Accept: "application/json" },
              }
            );
            if (!itemRes.ok) return;
            const item = (await itemRes.json()) as {
              id?: number;
              title?: string;
              text?: string;
              url?: string;
              time?: number;
            };
            if (!item?.id || !item.title) return;
            const hiringSplit = item.title.split(/\s+is\s+hiring\s+/i);
            const company =
              hiringSplit.length > 1
                ? hiringSplit[0].trim()
                : item.title.split("(")[0]?.trim() || "YC Backed Startup";
            const roleRaw =
              hiringSplit.length > 1
                ? hiringSplit.slice(1).join(" ").replace(/^an?\s+/i, "").trim()
                : item.title;
            const roleTitle =
              roleRaw.length > 4
                ? roleRaw.charAt(0).toUpperCase() + roleRaw.slice(1)
                : "Founding / Full-Stack Engineer";
            const dynamicTags = extractDynamicJobTags(
              `${roleTitle} ${company} ${item.text || ""}`,
              ["YC Startup"]
            );
            saveJob(
              `yc-hn-${item.id}`,
              "ycombinator",
              roleTitle,
              company,
              "Remote / Global / US",
              1,
              "$90k - $170k + Equity",
              item.text || item.title,
              dynamicTags,
              item.url || `https://news.ycombinator.com/item?id=${item.id}`,
              item.time ? new Date(item.time * 1000).toISOString() : new Date().toISOString()
            );
          })
        );
      } catch (err) {
        recordSyncError("YC Jobs", err);
      }
    })(),

    // 11. Direct Greenhouse JSON Feeds flattened in parallel (15 real boards)
    ...directGreenhouseBoards.map(async (target) => {
      try {
        const res = await fetch(
          `https://boards-api.greenhouse.io/v1/boards/${target.board}/jobs`,
          {
            signal: AbortSignal.timeout(3200),
            headers: { Accept: "application/json" },
          }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          jobs?: Array<{
            id: number;
            title: string;
            updated_at?: string;
            location?: { name?: string };
            absolute_url?: string;
          }>;
        };
        const allItems = json.jobs || [];
        const filtered = allItems.filter((j) =>
          /\b(engineer|developer|salesforce|crm|data|cloud|software|backend|frontend|systems|ai|machine learning|fullstack|full-stack|solutions|architect|qa|testing|devops|security|infrastructure)\b/i.test(
            j.title || ""
          )
        );
        for (const j of (filtered.length >= 4 ? filtered : allItems).slice(0, 8)) {
          const loc = j.location?.name || "Global / Remote";
          const isRemote = /remote|anywhere|distributed/i.test(loc) ? 1 : 0;
          const fullText = `${j.title} ${target.company} ${loc}`;
          const dynamicTags = extractDynamicJobTags(fullText, [target.company]);
          saveJob(
            `gh-${target.board}-${j.id}`,
            target.sourceId,
            j.title,
            target.isDirectAtsLabel ? `${target.company} (Greenhouse ATS)` : target.company,
            loc,
            isRemote,
            target.compBand,
            `Live ${target.company} engineering & systems role via direct Greenhouse ATS feed: ${j.title} (${loc}).`,
            dynamicTags,
            j.absolute_url || `https://boards.greenhouse.io/${target.board}`,
            j.updated_at || new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError(target.company, err);
      }
    }),

    // 12. AshbyHQ Direct Public Job Board APIs flattened in parallel (Linear, Supabase, Ramp, Deel, Notion)
    ...directAshbyBoards.map(async (target) => {
      try {
        const res = await fetch(
          `https://api.ashbyhq.com/posting-api/job-board/${target.board}`,
          {
            signal: AbortSignal.timeout(3200),
            headers: { Accept: "application/json" },
          }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          jobs?: Array<{
            id?: string;
            title?: string;
            location?: string;
            isRemote?: boolean;
            jobUrl?: string;
            applyUrl?: string;
            publishedAt?: string;
            department?: string;
            descriptionPlain?: string;
          }>;
        };
        const allJobs = json.jobs || [];
        const techJobs = allJobs.filter((j) =>
          /\b(engineer|developer|software|backend|frontend|fullstack|data|devops|systems|cloud|ai|salesforce|product|qa|security|infrastructure)\b/i.test(
            `${j.title || ""} ${j.department || ""}`
          )
        );
        const candidates = techJobs.length >= 3 ? techJobs : allJobs;
        for (const j of candidates.slice(0, 8)) {
          if (!j.title) continue;
          const loc = j.location || "Remote / Global";
          const isRemote = j.isRemote || /remote|anywhere|distributed/i.test(loc) ? 1 : 0;
          const fullDescText = `${j.title} ${j.department || ""} ${j.descriptionPlain || ""}`;
          const dynamicTags = extractDynamicJobTags(fullDescText, [target.company, j.department || ""]);
          saveJob(
            `ashby-${target.board}-${j.id || Buffer.from(j.title).toString("base64url").slice(0, 20)}`,
            "ashby_live",
            j.title,
            `${target.company} (AshbyHQ ATS)`,
            loc,
            isRemote,
            target.compBand,
            `Direct AshbyHQ ATS product & engineering role (${j.department || "Engineering"}): ${j.title}.`,
            dynamicTags,
            j.applyUrl ||
              (j.jobUrl
                ? `${j.jobUrl.replace(/\/+$/, "").replace(/\/application$/i, "")}/application`
                : "") ||
              (j.id
                ? `https://jobs.ashbyhq.com/${target.board}/${j.id}/application`
                : target.homepage),
            j.publishedAt || new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError(`AshbyHQ (${target.company})`, err);
      }
    }),

    // 13. Lever Direct Public Job Board APIs flattened in parallel
    ...directLeverBoards.map(async (target) => {
      try {
        const res = await fetch(
          `https://api.lever.co/v0/postings/${target.board}?mode=json`,
          {
            signal: AbortSignal.timeout(3200),
            headers: { Accept: "application/json" },
          }
        );
        if (!res.ok) return;
        const items = (await res.json()) as Array<{
          id?: string;
          text?: string;
          categories?: { location?: string; commitment?: string; team?: string };
          hostedUrl?: string;
          applyUrl?: string;
          createdAt?: number;
          descriptionPlain?: string;
        }>;
        const allItems = Array.isArray(items) ? items : [];
        const techJobs = allItems.filter((j) =>
          /\b(engineer|developer|software|backend|frontend|fullstack|data|devops|systems|cloud|ai|architect|infrastructure)\b/i.test(
            `${j.text || ""} ${j.categories?.team || ""}`
          )
        );
        const candidates = techJobs.length >= 3 ? techJobs : allItems;
        for (const j of candidates.slice(0, 8)) {
          if (!j.text) continue;
          const loc = j.categories?.location || "Remote / Global";
          const isRemote = /remote|anywhere|distributed/i.test(loc) ? 1 : 0;
          const fullDescText = `${j.text} ${j.categories?.team || ""} ${j.descriptionPlain || ""}`;
          const dynamicTags = extractDynamicJobTags(fullDescText, [target.company, j.categories?.team || ""]);
          saveJob(
            `lever-${target.board}-${j.id || Buffer.from(j.text).toString("base64url").slice(0, 20)}`,
            "greenhouse_live",
            j.text,
            `${target.company} (Lever ATS)`,
            loc,
            isRemote,
            target.compBand,
            `Live direct Lever ATS engineering role: ${j.text} (${loc}).`,
            dynamicTags,
            j.hostedUrl || j.applyUrl || target.homepage,
            j.createdAt ? new Date(j.createdAt).toISOString() : new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError(`Lever (${target.company})`, err);
      }
    }),

    // 14. SmartRecruiters Public Postings JSON API (Visa)
    (async () => {
      try {
        const res = await fetch(
          "https://api.smartrecruiters.com/v1/companies/Visa/postings?limit=8",
          {
            signal: AbortSignal.timeout(3200),
            headers: { Accept: "application/json" },
          }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          content?: Array<{
            id?: string;
            name?: string;
            company?: { name?: string };
            location?: { city?: string; country?: string; remote?: boolean };
            releasedDate?: string;
          }>;
        };
        for (const j of (json.content || []).slice(0, 8)) {
          if (!j.id || !j.name) continue;
          const city = [j.location?.city, j.location?.country?.toUpperCase()]
            .filter(Boolean)
            .join(", ");
          const dynamicTags = extractDynamicJobTags(
            `${j.name} ${j.company?.name || "Visa"}`,
            ["Enterprise"]
          );
          saveJob(
            `sr-visa-${j.id}`,
            "smartrecruiters",
            j.name,
            `${j.company?.name || "Visa"} (SmartRecruiters ATS)`,
            city || "Bengaluru / Global",
            j.location?.remote ? 1 : 0,
            "14 - 32 LPA / Competitive",
            `Live SmartRecruiters enterprise engineering & technology posting at Visa: ${j.name}.`,
            dynamicTags,
            `https://jobs.smartrecruiters.com/Visa/${j.id}`,
            j.releasedDate || new Date().toISOString()
          );
        }
      } catch (err) {
        recordSyncError("SmartRecruiters", err);
      }
    })(),

    // 15. European International Tech XML Feeds flattened in parallel (GermanTechJobs & SwissDevJobs)
    ...euXmlFeeds.map(async (feed) => {
      try {
        const res = await fetch(feed.url, { signal: AbortSignal.timeout(3200) });
        if (!res.ok) return;
        const xml = await res.text();
        const jobBlocks = Array.from(xml.matchAll(/<job>([\s\S]*?)<\/job>/gi)).slice(0, 8);
        if (jobBlocks.length > 0) {
          for (let idx = 0; idx < jobBlocks.length; idx++) {
            const block = jobBlocks[idx][1];
            const pickTag = (tag: string) => {
              const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
              return m ? stripHtml(m[1]) : "";
            };
            const title = pickTag("name") || pickTag("title");
            if (!title) continue;
            const company = pickTag("company") || "European Tech Employer";
            const link =
              pickTag("link") || pickTag("url") || feed.url.replace("/job_feed.xml", "/en/jobs");
            const city = pickTag("cityCategory") || pickTag("location") || feed.defaultLoc;
            const desc = pickTag("description") || `${title} at ${company} (${city})`;
            const dynamicTags = extractDynamicJobTags(
              `${title} ${company} ${desc}`,
              ["Visa / Relocation"]
            );
            saveJob(
              `${feed.sourceId}-${Buffer.from(link + idx).toString("base64url").slice(0, 24)}`,
              feed.sourceId,
              title,
              company,
              city,
              /remote/i.test(city) ? 1 : 0,
              feed.defaultSal,
              desc,
              dynamicTags,
              link,
              new Date().toISOString()
            );
          }
        } else {
          for (const item of parseRssItems(xml).slice(0, 8)) {
            if (!item.title) continue;
            const dynamicTags = extractDynamicJobTags(
              `${item.title} ${item.description || ""}`,
              ["Visa / Relocation"]
            );
            saveJob(
              `${feed.sourceId}-rss-${Buffer.from(item.guid || item.title).toString("base64url").slice(0, 24)}`,
              feed.sourceId,
              item.title,
              "European Tech Employer",
              feed.defaultLoc,
              1,
              feed.defaultSal,
              item.description || item.title,
              dynamicTags,
              item.link,
              new Date().toISOString()
            );
          }
        }
      } catch (err) {
        recordSyncError(feed.sourceId, err);
      }
    }),
  ];

  // Hard 3.5s wall-clock ceiling so slow body streams can never push total sync past 3.8s
  let hardCeilingTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.allSettled(feedTasks),
      new Promise<void>((resolve) => {
        hardCeilingTimer = setTimeout(resolve, 3500);
      }),
    ]);
  } finally {
    if (hardCeilingTimer) clearTimeout(hardCeilingTimer);
  }

  // Close async staging window & persist all live API jobs in a single fast SQLite transaction (< 50ms)
  syncClosed = true;
  db.exec("BEGIN TRANSACTION;");
  try {
    for (const j of stagedJobs) {
      const r = insertJob.run(
        j.extId,
        j.src,
        j.title,
        j.company,
        j.location,
        j.remote,
        j.salary,
        j.desc,
        JSON.stringify(j.tags),
        j.url,
        j.postedAt
      );
      if (r.changes > 0) {
        added++;
        sources[j.src] = (sources[j.src] || 0) + 1;
      }
    }
    db.exec("COMMIT;");
  } catch (txErr) {
    db.exec("ROLLBACK;");
    throw txErr;
  }

  if (added > 0) {
    try {
      publishRealtimeEvent({
        type: "jobs_synced",
        userId: null,
        data: {
          added,
          totalSources: Object.keys(sources).length,
        },
      });
    } catch {
      // Non-fatal SSE broadcast
    }
  }

  return {
    added,
    sources,
    errors,
  };
}

export interface ExternalApplyQueueItem {
  applicationId: number;
  jobId: number;
  company: string;
  roleTitle: string;
  applyUrl: string;
  atsPlatform: string;
  matchScore: number;
  coverLetter: string;
  matchedSkills: string[];
}

function detectExternalAtsPlatform(url: string): string {
  const lower = (url || "").toLowerCase();
  if (lower.includes("greenhouse.io")) return "Greenhouse";
  if (lower.includes("lever.co")) return "Lever";
  if (lower.includes("ashbyhq.com")) return "Ashby";
  if (lower.includes("myworkday")) return "Workday";
  if (lower.includes("smartrecruiters.com")) return "SmartRecruiters";
  if (lower.includes("linkedin.com")) return "LinkedIn";
  if (lower.includes("naukri.com")) return "Naukri";
  if (lower.includes("indeed.")) return "Indeed";
  if (lower.includes("wellfound.com") || lower.includes("angel.co")) return "Wellfound";
  if (lower.includes("arbeitnow.com")) return "Arbeitnow";
  if (lower.includes("remoteok.com")) return "RemoteOK";
  if (lower.includes("remotive.com")) return "Remotive";
  return "External Career Site";
}

async function probeExternalJobSiteForHrEmail(applyUrl: string): Promise<string> {
  if (!applyUrl || !/^https?:\/\//i.test(applyUrl)) return "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(applyUrl, {
      method: "GET",
      headers: { Accept: "text/html,application/xhtml+xml" },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return "";
    const html = (await res.text()).slice(0, 60000);
    const mailtos = Array.from(
      html.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)
    ).map((m) => m[1].toLowerCase());
    const valid = mailtos.find(
      (e) =>
        !/noreply|no-reply|donotreply|support@|privacy@|security@|legal@|example\.com|sentry\.io|wixpress/i.test(
          e
        ) &&
        /(hr|career|jobs|talent|recruit|hiring|people|apply|hello|team)@/i.test(e)
    );
    return valid || "";
  } catch {
    return "";
  }
}

export async function runAutoApplyWorkflow(
  triggeredBy: string,
  specificStudentId?: number,
  sourceFilter?: string,
  categoryFilter?: string
): Promise<{
  studentsProcessed: number;
  jobsMatched: number;
  hrEmailsSent: number;
  hrOutreachApplied: number;
  campusApplied: number;
  platformJobsApplied: number;
  queueItemsAdded: number;
  totalAppliedNow: number;
  totalTrackedForStudent: number;
  unappliedRemaining: number;
  planId: string;
  quotaReached: boolean;
  hrQuotaReached: boolean;
  suggestedUpgrade: string | null;
  quotaMessage: string;
  requiresGmailConnect?: boolean;
  resumeMissing?: boolean;
  deliveryError?: string;
  error?: string;
  emailsFailed?: number;
  subscription?: ReturnType<typeof getUserSubscription>;
  externalApplyQueue?: ExternalApplyQueueItem[];
  summary: string;
}> {
  const db = getDb();
  const isAdminRun = triggeredBy.startsWith("admin:");

  // Ensure open jobs are synced dynamically if table has few live jobs
  const totalLiveJobs = (
    db.prepare("SELECT COUNT(*) as c FROM jobs").get() as { c: number }
  ).c;
  if (totalLiveJobs < 25) {
    await syncOpenJobsFromApis();
  }

  const studentRows = specificStudentId
    ? db.prepare("SELECT id FROM users WHERE id = ? AND role = 'student'").all(specificStudentId)
    : db
        .prepare(
          `SELECT u.id FROM users u
           JOIN student_profiles p ON p.user_id = u.id
           WHERE u.role = 'student' AND p.auto_apply_enabled = 1`
        )
        .all();

  // If triggered by a student, fail closed upfront when no uploaded resume or verified email exists
  if (specificStudentId) {
    const studentSub = getUserSubscription(specificStudentId);
    const actualPlanId = studentSub.plan.id;
    const studentProf = getStudentProfileById(specificStudentId, true);
    const resumeGate = resolveRequiredResumeAttachment(specificStudentId, studentProf, studentProf);
    if (!resumeGate.ok) {
      const currentTracked = Number(
        (
          db
            .prepare(
              `SELECT COUNT(*) as c FROM applications WHERE student_id = ? AND ${VERIFIED_SUBMITTED_SQL}`
            )
            .get(specificStudentId) as { c?: number } | undefined
        )?.c || 0
      );
      return {
        studentsProcessed: 1,
        jobsMatched: 0,
        hrEmailsSent: 0,
        hrOutreachApplied: 0,
        campusApplied: 0,
        platformJobsApplied: 0,
        queueItemsAdded: 0,
        totalAppliedNow: 0,
        totalTrackedForStudent: currentTracked,
        unappliedRemaining: 0,
        planId: actualPlanId,
        quotaReached: false,
        hrQuotaReached: false,
        suggestedUpgrade: null,
        quotaMessage: "",
        resumeMissing: true,
        deliveryError: resumeGate.error,
        error: resumeGate.error,
        emailsFailed: 0,
        externalApplyQueue: [],
        summary: resumeGate.error,
      };
    }

    const hasActiveOutreach = Boolean(
      (studentProf?.smtp_verified && studentProf?.smtp_user && studentProf?.smtp_pass) ||
      studentProf?.google_gmail_connected
    );
    if (!hasActiveOutreach) {
      const currentTracked = Number(
        (
          db
            .prepare(
              `SELECT COUNT(*) as c FROM applications WHERE student_id = ? AND ${VERIFIED_SUBMITTED_SQL}`
            )
            .get(specificStudentId) as { c?: number } | undefined
        )?.c || 0
      );
      return {
        studentsProcessed: 1,
        jobsMatched: 0,
        hrEmailsSent: 0,
        hrOutreachApplied: 0,
        campusApplied: 0,
        platformJobsApplied: 0,
        queueItemsAdded: 0,
        totalAppliedNow: 0,
        totalTrackedForStudent: currentTracked,
        unappliedRemaining: 0,
        planId: actualPlanId,
        quotaReached: false,
        hrQuotaReached: false,
        suggestedUpgrade: null,
        quotaMessage: "",
        requiresGmailConnect: true,
        summary:
          "Connect your Gmail App Password in HR Replies & Gmail first to send real automated HR emails, or apply directly to jobs in Jobs & Drives.",
      };
    }
  }

  const isHrOnlyFilter = sourceFilter === "hr_email";
  const rawJobs = isHrOnlyFilter
    ? []
    : sourceFilter && sourceFilter !== "all"
      ? db.prepare("SELECT * FROM jobs WHERE source = ? ORDER BY id DESC").all(sourceFilter)
      : db.prepare("SELECT * FROM jobs ORDER BY id DESC").all();

  const categorySourceSet =
    categoryFilter && categoryFilter !== "all" && (!sourceFilter || sourceFilter === "all")
      ? new Set(JOB_PLATFORMS.filter((p) => p.category === categoryFilter).map((p) => p.id))
      : null;

  const allJobs = rawJobs
    .map((r) => ({
      id: Number(r.id),
      external_id: String(r.external_id),
      source: String(r.source),
      title: String(r.title),
      company: String(r.company),
      location: String(r.location),
      remote: Boolean(r.remote),
      salary: String(r.salary),
      description: String(r.description),
      tags: safeJsonArray(r.tags_json),
      apply_url: String(r.apply_url),
      hr_email: String(r.hr_email || ""),
      posted_at: String(r.posted_at),
    }))
    .filter((j) => (categorySourceSet ? categorySourceSet.has(j.source) : true));

  const shouldApplyHrContacts =
    isHrOnlyFilter ||
    ((!sourceFilter || sourceFilter === "all") && (!categoryFilter || categoryFilter === "all"));

  const allHrContacts = shouldApplyHrContacts
    ? db
        .prepare("SELECT * FROM hr_contacts ORDER BY id ASC")
        .all()
        .map((r) => ({
          id: Number(r.id),
          company: String(r.company),
          company_type: String(r.company_type),
          location: String(r.location),
          primary_email: String(r.primary_email),
          other_emails: String(r.other_emails),
          careers_url: String(r.careers_url),
          email_type: String(r.email_type),
          notes: String(r.notes),
          source: String(r.source),
          source_file: String(r.source_file),
        }))
    : [];

  let studentsProcessed = 0;
  let jobsMatched = 0;
  let hrEmailsSent = 0;
  let hrOutreachApplied = 0;
  let campusApplied = 0;
  let platformJobsApplied = 0;
  let queueItemsAdded = 0;
  let emailsFailed = 0;
  let resumeMissing = false;
  let smtpNote = "";
  const deliveryErrors: string[] = [];
  const externalApplyQueue: ExternalApplyQueueItem[] = [];

  let planId = isAdminRun ? "admin_cohort_unlimited" : "ultimate_2500";
  let quotaReached = false;
  let hrQuotaReached = false;
  let suggestedUpgrade: string | null = null;
  let quotaMessage = "";

  const insertApp = db.prepare(
    `INSERT INTO applications
      (student_id, job_id, hr_contact_id, company, role_title, channel, match_score, matched_skills_json, cover_letter, email_subject, status, verified_submission, email_message_id, apply_url, recipient_email, delivery_note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const updateQueuedApp = db.prepare(
    `UPDATE applications
     SET status = 'applied',
         verified_submission = 1,
         channel = 'hr_email',
         recipient_email = ?,
         email_message_id = ?,
         cover_letter = ?,
         email_subject = ?,
         matched_skills_json = ?,
         delivery_note = ?,
         applied_at = datetime('now'),
         updated_at = datetime('now')
     WHERE student_id = ? AND job_id = ? AND status = 'queued'`
  );

  const findNonVerifiedHrApp = db.prepare(
    `SELECT id FROM applications
     WHERE student_id = ? AND hr_contact_id = ? AND NOT (${VERIFIED_SUBMITTED_SQL})
     ORDER BY id DESC LIMIT 1`
  );

  const updateHrAppById = db.prepare(
    `UPDATE applications
     SET status = 'applied',
         verified_submission = 1,
         email_message_id = ?,
         cover_letter = ?,
         email_subject = ?,
         matched_skills_json = ?,
         delivery_note = ?,
         applied_at = datetime('now'),
         updated_at = datetime('now')
     WHERE id = ?`
  );

  const authOrConnRegex =
    /(?:^|:\s+)535(?:[- ]\d|\s+(?:5\.\d\.\d\s+)?(?:auth|login|password|credentials))|(?:Gmail REST API error|status|HTTP)\s*\(?(?:401|403)\b|\b(?:EAUTH|ETIMEDOUT|ECONNREFUSED)\b|Invalid login|Username and Password not accepted|No email account connected|invalid_grant|OAuth.*expired|access token unavailable|EMAIL_NOT_CONNECTED|RESUME_REQUIRED/i;

  for (const sRow of studentRows) {
    const profile = getStudentProfileById(Number(sRow.id), true);
    if (!profile) continue;
    studentsProcessed++;

    const resolvedName = profile.linkedin_profile?.fullName?.trim() || profile.full_name;
    const studentResume = resolveRequiredResumeAttachment(profile.user_id, profile, profile);
    if (!studentResume.ok) {
      resumeMissing = true;
      if (!smtpNote) smtpNote = studentResume.error;
      deliveryErrors.push(studentResume.error);
      continue;
    }

    let remainingHrQuota = Number.POSITIVE_INFINITY;
    let authOrConnAborted = false;
    let studentHrQuotaInfo: ReturnType<typeof checkQuotaForStudent> | null = null;
    const markHrQuotaExhausted = (markOverallIfHrOnly = false) => {
      hrQuotaReached = true;
      if (!suggestedUpgrade) {
        suggestedUpgrade = studentHrQuotaInfo?.suggestedUpgrade
          ? String(studentHrQuotaInfo.suggestedUpgrade)
          : "ultimate_2500";
      }
      if (!quotaMessage) {
        quotaMessage =
          studentHrQuotaInfo?.upgradeMessage ||
          "You've reached your Direct HR outreach quota for this billing cycle. Upgrade to Ultimate (₹2,500/mo) for Everything Unlimited!";
      }
      if (markOverallIfHrOnly && isHrOnlyFilter) {
        quotaReached = true;
      }
    };

    if (!isAdminRun && specificStudentId) {
      studentHrQuotaInfo = checkQuotaForStudent(profile.user_id, "hr");
      planId = studentHrQuotaInfo.planId;
      if (!studentHrQuotaInfo.isUnlimited) {
        remainingHrQuota = Math.max(0, Number(studentHrQuotaInfo.remaining || 0));
        if (remainingHrQuota <= 0) {
          markHrQuotaExhausted(true);
        }
      }
    }

    const existingAppliedJobIds = new Set(
      db
        .prepare(
          `SELECT job_id FROM applications WHERE student_id = ? AND job_id IS NOT NULL AND ${VERIFIED_SUBMITTED_SQL}`
        )
        .all(profile.user_id)
        .map((r) => Number(r.job_id))
    );
    const existingQueuedJobIds = new Set(
      db
        .prepare(
          "SELECT job_id FROM applications WHERE student_id = ? AND job_id IS NOT NULL AND status = 'queued'"
        )
        .all(profile.user_id)
        .map((r) => Number(r.job_id))
    );
    const existingOpenedJobIds = new Set(
      db
        .prepare(
          "SELECT job_id FROM applications WHERE student_id = ? AND job_id IS NOT NULL AND status = 'external_opened'"
        )
        .all(profile.user_id)
        .map((r) => Number(r.job_id))
    );
    const existingAppliedHrIds = new Set(
      db
        .prepare(
          `SELECT hr_contact_id FROM applications WHERE student_id = ? AND hr_contact_id IS NOT NULL AND ${VERIFIED_SUBMITTED_SQL}`
        )
        .all(profile.user_id)
        .map((r) => Number(r.hr_contact_id))
    );

    const canSendRealEmail = Boolean(
      (profile.smtp_verified && profile.smtp_user && profile.smtp_pass) ||
      profile.google_gmail_connected
    );
    const MAX_SMTP_BATCH = 25;
    let hrAttempts = 0;

    // Direct Real HR Outreach Batching (strictly real email sends, zero fake/synthetic apps)
    if (shouldApplyHrContacts && allHrContacts.length > 0 && studentResume.ok && canSendRealEmail) {
      const unappliedHr = allHrContacts
        .filter((c) => !existingAppliedHrIds.has(c.id))
        .map((contact) => ({ contact, ...scoreHrContactForStudent(contact, profile) }))
        .sort((a, b) => b.score - a.score);

      const liveDispatchedHrIds = new Set<number>();
      const smtpBatch = remainingHrQuota <= 0 ? [] : unappliedHr.slice(0, MAX_SMTP_BATCH);

      if (remainingHrQuota <= 0 && unappliedHr.length > 0) {
        markHrQuotaExhausted(true);
      }

      for (let hIdx = 0; hIdx < smtpBatch.length; hIdx++) {
        if (remainingHrQuota <= 0) {
          markHrQuotaExhausted(true);
          break;
        }
        if (hIdx > 0) {
          // Polite 150ms pacing between real SMTP sends so Gmail never flags rapid bursts
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
        const item = smtpBatch[hIdx];
        const generatedHr = generateTailoredCoverLetter(profile, {
          company: item.contact.company,
          roleTitle: item.suggestedRole,
          companyType: item.contact.company_type,
          hrNotes: item.contact.notes,
          location: item.contact.location,
          channel: "hr_email",
        });
        const subject = generatedHr.subject;
        const body = generatedHr.body;
        const matchedHrJson = JSON.stringify(
          generatedHr.relevantTech.length > 0 ? generatedHr.relevantTech : item.matchedSkills
        );

        hrAttempts++;
        const mailRes = await sendHrEmail({
          to: item.contact.primary_email,
          subject,
          body,
          replyTo: profile.email,
          studentName: resolvedName,
          resumePath: studentResume.source === "disk" ? studentResume.path : undefined,
          resumeFilename: studentResume.filename,
          resumeBuffer: studentResume.bytes,
          resumeContentType: studentResume.contentType,
          studentSmtp:
            profile.smtp_verified && profile.smtp_user && profile.smtp_pass
              ? {
                  host: profile.smtp_host,
                  port: profile.smtp_port,
                  user: profile.smtp_user,
                  pass: profile.smtp_pass,
                }
              : undefined,
          googleOAuthUserId: profile.google_gmail_connected ? profile.user_id : undefined,
          requireAttachment: true,
        });

        if (!mailRes.success) {
          emailsFailed++;
          deliveryErrors.push(mailRes.info);
          if (!smtpNote) smtpNote = mailRes.info;
          if (authOrConnRegex.test(mailRes.info)) {
            authOrConnAborted = true;
            break;
          }
          continue;
        }

        const existingNonVerifiedHr = findNonVerifiedHrApp.get(
          profile.user_id,
          item.contact.id
        ) as { id?: number } | undefined;

        if (existingNonVerifiedHr?.id) {
          updateHrAppById.run(
            mailRes.messageId || "",
            body,
            subject,
            matchedHrJson,
            mailRes.info,
            Number(existingNonVerifiedHr.id)
          );
        } else {
          insertApp.run(
            profile.user_id,
            null,
            item.contact.id,
            item.contact.company,
            item.suggestedRole,
            "hr_email",
            item.score,
            matchedHrJson,
            body,
            subject,
            "applied",
            1,
            mailRes.messageId || "",
            item.contact.careers_url,
            item.contact.primary_email,
            mailRes.info
          );
        }

        liveDispatchedHrIds.add(item.contact.id);
        hrEmailsSent++;
        hrOutreachApplied++;
        jobsMatched++;
        if (Number.isFinite(remainingHrQuota)) {
          remainingHrQuota = Math.max(0, remainingHrQuota - 1);
          if (remainingHrQuota <= 0) {
            markHrQuotaExhausted(false);
          }
        }
      }

      if (specificStudentId && smtpBatch.length > 0 && hrOutreachApplied > 0) {
        publishRealtimeEvent({
          type: "auto_apply_progress",
          userId: profile.user_id,
          data: {
            stage: "hr",
            completed: hrOutreachApplied,
            total: hrAttempts || smtpBatch.length,
            planId,
          },
        });
      }
    }

    // Also send real emails for matched job-board listings that expose a valid HR email
    // (or match a known HR contact email for the same company)
    const hrByCompanyLower = new Map<string, string>();
    for (const c of allHrContacts) {
      if (c.primary_email && /@/.test(c.primary_email)) {
        const key = c.company.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (key.length >= 3 && !hrByCompanyLower.has(key)) {
          hrByCompanyLower.set(key, c.primary_email.trim());
        }
      }
    }
    const remainingJobEmailBudget = Math.max(0, MAX_SMTP_BATCH - hrAttempts);
    if (
      !isHrOnlyFilter &&
      studentResume.ok &&
      canSendRealEmail &&
      remainingJobEmailBudget > 0 &&
      allJobs.length > 0 &&
      !hrQuotaReached &&
      remainingHrQuota > 0 &&
      !authOrConnAborted
    ) {
      const emailJobs = allJobs
        .map((j) => {
          const directEmail =
            j.hr_email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(j.hr_email.trim())
              ? j.hr_email.trim()
              : hrByCompanyLower.get(j.company.toLowerCase().replace(/[^a-z0-9]/g, "")) || "";
          return { ...j, resolvedEmail: directEmail };
        })
        .filter(
          (j) =>
            !existingAppliedJobIds.has(j.id) &&
            !existingOpenedJobIds.has(j.id) &&
            Boolean(j.resolvedEmail) &&
            (profile.candidate_track !== "student_passout" ||
              classifyJobExperienceTier(j).tier === "entry_student")
        )
        .map((job) => ({ job, ...scoreJobForStudent(job, profile) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, remainingJobEmailBudget);

      for (let jIdx = 0; jIdx < emailJobs.length; jIdx++) {
        if (remainingHrQuota <= 0) {
          markHrQuotaExhausted(false);
          break;
        }
        if (hrAttempts > 0 || jIdx > 0) {
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
        const { job, score, matchedSkills } = emailJobs[jIdx];
        const generatedJob = generateTailoredCoverLetter(profile, {
          company: job.company,
          roleTitle: job.title,
          jobDescription: job.description,
          jobTags: job.tags,
          location: job.location,
          channel: "hr_email",
        });
        const mailRes = await sendHrEmail({
          to: job.resolvedEmail,
          subject: generatedJob.subject,
          body: generatedJob.body,
          replyTo: profile.email,
          studentName: resolvedName,
          resumePath: studentResume.source === "disk" ? studentResume.path : undefined,
          resumeFilename: studentResume.filename,
          resumeBuffer: studentResume.bytes,
          resumeContentType: studentResume.contentType,
          studentSmtp:
            profile.smtp_verified && profile.smtp_user && profile.smtp_pass
              ? {
                  host: profile.smtp_host,
                  port: profile.smtp_port,
                  user: profile.smtp_user,
                  pass: profile.smtp_pass,
                }
              : undefined,
          googleOAuthUserId: profile.google_gmail_connected ? profile.user_id : undefined,
          requireAttachment: true,
        });
        if (!mailRes.success) {
          emailsFailed++;
          deliveryErrors.push(mailRes.info);
          if (!smtpNote) smtpNote = mailRes.info;
          if (authOrConnRegex.test(mailRes.info)) {
            authOrConnAborted = true;
            break;
          }
          continue;
        }
        const jobSkillsJson = JSON.stringify(
          generatedJob.relevantTech.length > 0 ? generatedJob.relevantTech : matchedSkills
        );
        if (existingQueuedJobIds.has(job.id)) {
          updateQueuedApp.run(
            job.resolvedEmail,
            mailRes.messageId || "",
            generatedJob.body,
            generatedJob.subject,
            jobSkillsJson,
            mailRes.info,
            profile.user_id,
            job.id
          );
        } else {
          insertApp.run(
            profile.user_id,
            job.id,
            null,
            job.company,
            job.title,
            "hr_email",
            score,
            jobSkillsJson,
            generatedJob.body,
            generatedJob.subject,
            "applied",
            1,
            mailRes.messageId || "",
            job.apply_url,
            job.resolvedEmail,
            mailRes.info
          );
        }
        existingAppliedJobIds.add(job.id);
        existingQueuedJobIds.delete(job.id);
        hrEmailsSent++;
        campusApplied++;
        jobsMatched++;
        if (Number.isFinite(remainingHrQuota)) {
          remainingHrQuota = Math.max(0, remainingHrQuota - 1);
          if (remainingHrQuota <= 0) {
            markHrQuotaExhausted(false);
          }
        }
      }
    }

    // External Website Agentic Apply Workflow:
    // 1) Probe top matched external job URLs for direct HR mailto: addresses -> send real email if found
    // 2) Otherwise prepare JD-aligned cover letter + 1-Click Autofill Queue items ready to launch on external sites
    if (!isHrOnlyFilter && allJobs.length > 0 && specificStudentId) {
      const unappliedExternalJobs = allJobs
        .filter(
          (j) =>
            !existingAppliedJobIds.has(j.id) &&
            !existingQueuedJobIds.has(j.id) &&
            !existingOpenedJobIds.has(j.id) &&
            j.apply_url &&
            /^https?:\/\//i.test(j.apply_url) &&
            (profile.candidate_track !== "student_passout" ||
              classifyJobExperienceTier(j).tier === "entry_student")
        )
        .map((job) => ({ job, ...scoreJobForStudent(job, profile) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 12);

      if (unappliedExternalJobs.length > 0) {
        const jobQuota = checkQuotaForStudent(profile.user_id, "job", unappliedExternalJobs.length);
        const allowedJobs = jobQuota.isUnlimited
          ? unappliedExternalJobs
          : unappliedExternalJobs.slice(0, Math.max(0, jobQuota.allowedCount));

        if (!jobQuota.isUnlimited && allowedJobs.length === 0) {
          quotaReached = true;
          if (!suggestedUpgrade) suggestedUpgrade = jobQuota.suggestedUpgrade || "pro_1500";
          if (!quotaMessage) quotaMessage = jobQuota.upgradeMessage;
        }

        const canEmailExt = Boolean(
          studentResume.ok &&
            ((profile.smtp_verified && profile.smtp_user && profile.smtp_pass) ||
              profile.google_gmail_connected)
        );

        // Probe top 6 external sites in parallel for direct recruiting mailto: links (1.8s cap)
        const probeResults = await Promise.all(
          allowedJobs.slice(0, 6).map((item) => probeExternalJobSiteForHrEmail(item.job.apply_url))
        );

        for (let idx = 0; idx < allowedJobs.length; idx++) {
          const { job, score, matchedSkills } = allowedJobs[idx];
          const discoveredEmail = idx < probeResults.length ? probeResults[idx] : "";
          const atsPlatform = detectExternalAtsPlatform(job.apply_url);
          const generatedExt = generateTailoredCoverLetter(profile, {
            company: job.company,
            roleTitle: job.title,
            jobDescription: job.description,
            jobTags: job.tags,
            location: job.location,
            channel: atsPlatform,
          });
          const extSkills =
            generatedExt.relevantTech.length > 0 ? generatedExt.relevantTech : matchedSkills;
          const extSkillsJson = JSON.stringify(extSkills);

          // If the external job page exposed a real recruiting email and HR quota allows, email directly
          if (
            discoveredEmail &&
            canEmailExt &&
            studentResume.ok &&
            !hrQuotaReached &&
            remainingHrQuota > 0 &&
            !authOrConnAborted
          ) {
            const mailRes = await sendHrEmail({
              to: discoveredEmail,
              subject: generatedExt.subject,
              body: generatedExt.body,
              replyTo: profile.email,
              studentName: resolvedName,
              resumePath: studentResume.source === "disk" ? studentResume.path : undefined,
              resumeFilename: studentResume.filename,
              resumeBuffer: studentResume.bytes,
              resumeContentType: studentResume.contentType,
              studentSmtp:
                profile.smtp_verified && profile.smtp_user && profile.smtp_pass
                  ? {
                      host: profile.smtp_host,
                      port: profile.smtp_port,
                      user: profile.smtp_user,
                      pass: profile.smtp_pass,
                    }
                  : undefined,
              googleOAuthUserId: profile.google_gmail_connected ? profile.user_id : undefined,
              requireAttachment: true,
            });
            if (mailRes.success) {
              insertApp.run(
                profile.user_id,
                job.id,
                null,
                job.company,
                job.title,
                "hr_email",
                score,
                extSkillsJson,
                generatedExt.body,
                generatedExt.subject,
                "applied",
                1,
                mailRes.messageId || "",
                job.apply_url,
                discoveredEmail,
                mailRes.info
              );
              existingAppliedJobIds.add(job.id);
              existingQueuedJobIds.delete(job.id);
              hrEmailsSent++;
              platformJobsApplied++;
              jobsMatched++;
              if (Number.isFinite(remainingHrQuota)) {
                remainingHrQuota = Math.max(0, remainingHrQuota - 1);
                if (remainingHrQuota <= 0) {
                  markHrQuotaExhausted(false);
                }
              }
              continue;
            }
            emailsFailed++;
            deliveryErrors.push(mailRes.info);
            if (!smtpNote) smtpNote = mailRes.info;
            if (authOrConnRegex.test(mailRes.info)) {
              authOrConnAborted = true;
            }
          } else if (discoveredEmail && canEmailExt && studentResume.ok && remainingHrQuota <= 0) {
            markHrQuotaExhausted(false);
          }

          // Otherwise queue for 1-Click External Site Autofill Launch
          const qRes = insertApp.run(
            profile.user_id,
            job.id,
            null,
            job.company,
            job.title,
            job.source || "external_ats",
            score,
            extSkillsJson,
            generatedExt.body,
            generatedExt.subject,
            "queued",
            0,
            "",
            job.apply_url,
            "",
            `Ready for 1-Click External Site Apply (${atsPlatform}) — tailored JD cover letter prepared`
          );
          existingQueuedJobIds.add(job.id);
          queueItemsAdded++;
          jobsMatched++;
          externalApplyQueue.push({
            applicationId: Number(qRes.lastInsertRowid),
            jobId: job.id,
            company: job.company,
            roleTitle: job.title,
            applyUrl: job.apply_url,
            atsPlatform,
            matchScore: score,
            coverLetter: generatedExt.body,
            matchedSkills: extSkills,
          });
        }
      }
    }
  }

  const totalAppliedNow = campusApplied + platformJobsApplied + hrOutreachApplied;

  const totalTrackedForStudent = specificStudentId
    ? Number(
        (
          db
            .prepare(
              `SELECT COUNT(*) as c FROM applications WHERE student_id = ? AND ${VERIFIED_SUBMITTED_SQL}`
            )
            .get(specificStudentId) as { c?: number } | undefined
        )?.c || 0
      )
    : Number(
        (
          db
            .prepare(`SELECT COUNT(*) as c FROM applications WHERE ${VERIFIED_SUBMITTED_SQL}`)
            .get() as { c?: number } | undefined
        )?.c || 0
      );

  let unappliedRemaining = 0;
  if (specificStudentId) {
    const totalJobsInDb = Number(
      (db.prepare("SELECT COUNT(*) as c FROM jobs").get() as { c?: number } | undefined)?.c || 0
    );
    const totalHrInDb = Number(
      (db.prepare("SELECT COUNT(*) as c FROM hr_contacts").get() as { c?: number } | undefined)
        ?.c || 0
    );
    const appliedJobsForStudent = Number(
      (
        db
          .prepare(
            `SELECT COUNT(DISTINCT job_id) as c FROM applications WHERE student_id = ? AND job_id IS NOT NULL AND ${VERIFIED_SUBMITTED_SQL}`
          )
          .get(specificStudentId) as { c?: number } | undefined
      )?.c || 0
    );
    const appliedHrForStudent = Number(
      (
        db
          .prepare(
            `SELECT COUNT(DISTINCT hr_contact_id) as c FROM applications WHERE student_id = ? AND hr_contact_id IS NOT NULL AND ${VERIFIED_SUBMITTED_SQL}`
          )
          .get(specificStudentId) as { c?: number } | undefined
      )?.c || 0
    );
    unappliedRemaining =
      Math.max(0, totalJobsInDb - appliedJobsForStudent) +
      Math.max(0, totalHrInDb - appliedHrForStudent);
  }

  const deliveryError = smtpNote || deliveryErrors[0] || undefined;

  const summary =
    quotaReached && totalAppliedNow === 0 && queueItemsAdded === 0
      ? quotaMessage ||
        "Monthly plan quota reached — upgrade to Pro (₹1,500/mo) or Ultimate (₹2,500/mo) for Unlimited Auto-Apply!"
      : hrEmailsSent === 0 && deliveryError
        ? queueItemsAdded > 0
          ? `Email dispatch failed (${deliveryError}) — prepared ${queueItemsAdded} external site application(s) in 1-Click Queue (${totalTrackedForStudent} total submitted tracked).`
          : `Email dispatch failed: ${deliveryError}`
        : totalAppliedNow > 0 || queueItemsAdded > 0
          ? `Sent ${hrEmailsSent} real HR email(s) with resume attached${
              queueItemsAdded > 0
                ? ` & prepared ${queueItemsAdded} external site application(s) in 1-Click Queue`
                : ""
            } — ${totalTrackedForStudent} total submitted tracked!${
              quotaReached && quotaMessage ? ` (${quotaMessage})` : ""
            }`
          : `All available HR contacts & external jobs have been processed (${totalTrackedForStudent} total submitted tracked)!${
              deliveryError ? ` (${deliveryError})` : ""
            }`;

  db.prepare(
    `INSERT INTO scheduler_runs (triggered_by, students_processed, jobs_matched, hr_emails_sent, queue_items_added, summary)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(triggeredBy, studentsProcessed, jobsMatched, hrEmailsSent, queueItemsAdded, summary);

  const subscriptionSnapshot = specificStudentId
    ? getUserSubscription(specificStudentId)
    : undefined;

  if (specificStudentId) {
    publishRealtimeEvent({
      type: "auto_apply_done",
      userId: specificStudentId,
      data: {
        totalAppliedNow,
        totalTrackedForStudent,
        unappliedRemaining,
        quotaReached,
        hrQuotaReached,
        suggestedUpgrade,
        quotaMessage,
        planId,
      },
    });
  }

  return {
    studentsProcessed,
    jobsMatched,
    hrEmailsSent,
    hrOutreachApplied,
    campusApplied,
    platformJobsApplied,
    queueItemsAdded,
    totalAppliedNow,
    totalTrackedForStudent,
    unappliedRemaining,
    planId,
    quotaReached,
    hrQuotaReached,
    suggestedUpgrade,
    quotaMessage,
    resumeMissing: resumeMissing || undefined,
    deliveryError,
    error:
      hrEmailsSent === 0 && queueItemsAdded === 0 && deliveryError
        ? deliveryError
        : undefined,
    emailsFailed,
    subscription: subscriptionSnapshot,
    externalApplyQueue,
    summary,
  };
}
