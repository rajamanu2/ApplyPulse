import fs from "node:fs";
import { getDb } from "./db";
import {
  EMPTY_LINKEDIN_PROFILE,
  ensureLinkedInProfileSync,
  humanizeLinkedInHandle,
  parseStoredLinkedInProfile,
  sanitizeLinkedInUrl,
  type LinkedInCertificationItem,
  type LinkedInEducationItem,
  type LinkedInExperienceItem,
  type LinkedInProfileRecord,
} from "./linkedin-profile";
import { extractStructuredFieldsFromResume, extractTextFromBuffer } from "./resume-parser";

export type CoverLetterStyle = "executive" | "technical" | "concise";

export type EngineeringDomain =
  | "salesforce"
  | "fullstack"
  | "backend_cloud"
  | "data_ai"
  | "qa_devops";

export interface CoverLetterTargetContext {
  company: string;
  roleTitle: string;
  jobDescription?: string;
  jobTags?: string[];
  location?: string;
  companyType?: string;
  hrNotes?: string;
  channel?: string;
}

export interface GeneratedCoverLetterResult {
  subject: string;
  body: string;
  style: CoverLetterStyle;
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

export interface CoverLetterCandidateInput {
  user_id?: number;
  full_name?: string;
  email?: string;
  phone?: string;
  college_branch?: string;
  graduation_year?: string;
  linkedin_url?: string;
  naukri_url?: string;
  headline?: string;
  resume_filename?: string;
  resume_path?: string;
  resume_text?: string;
  skills?: string[];
  target_roles?: string[];
  preferred_locations?: string[];
  experience_level?: string;
  candidate_track?: "student_passout" | "working_professional";
  cgpa?: string;
  active_backlogs?: number;
  academic_projects?: string[];
  internship_summary?: string;
  years_of_experience?: string;
  current_company?: string;
  current_designation?: string;
  current_ctc?: string;
  notice_period?: string;
  email_subject_template?: string;
  email_body_template?: string;
  linkedin_profile?: Partial<LinkedInProfileRecord> | null;
}

export interface ExtractedRelevantTechResult {
  relevantTech: string[];
  jdMatchedTech: string[];
  verifiedInventory: string[];
  targetDomain: EngineeringDomain;
  resumeUsed: boolean;
  linkedinUsed: boolean;
}

interface CanonicalTechEntry {
  canonical: string;
  shortLabel: string;
  domain: EngineeringDomain;
  aliases: string[];
  patterns: RegExp[];
  foundational?: boolean;
}

/**
 * Escapes regex metacharacters (`+`, `.`, `#`, `*`, `?`, etc.) and builds
 * a strict non-alphanumeric boundary regex so short tokens (`C`, `R`, `Go`,
 * `AI`, `JS`, `TS`, `UI`, `QA`, `BI`) NEVER match inside normal English words.
 */
export function buildStrictSkillRegex(rawSkill: string): RegExp {
  const trimmed = (rawSkill || "").trim();
  if (!trimmed) {
    return /(?!x)x/;
  }

  const lower = trimmed.toLowerCase();

  if (lower === "go" || lower === "golang") {
    return /(?<![A-Za-z0-9.@])(?:golang|Go)(?![A-Za-z0-9+#])/;
  }
  if (lower === "java") {
    return /(?<![A-Za-z0-9])java(?![A-Za-z0-9]|script)/i;
  }
  if (lower === "c") {
    return /(?<![A-Za-z0-9.#+])C(?![A-Za-z0-9+#])/;
  }
  if (lower === "r") {
    return /(?<![A-Za-z0-9.&])R(?![A-Za-z0-9&#+])/;
  }
  if (lower === "c++") {
    return /(?<![A-Za-z0-9])c\+\+(?![A-Za-z0-9+#])/i;
  }
  if (lower === "c#") {
    return /(?<![A-Za-z0-9])c#(?![A-Za-z0-9+#])/i;
  }
  if (lower === ".net" || lower === "dotnet") {
    return /(?<![A-Za-z0-9])(?:\.net|dotnet)(?![A-Za-z0-9])/i;
  }
  if (lower === "ai") {
    return /(?<![A-Za-z0-9.@])(?:AI|Artificial\s+Intelligence|GenAI|Agentforce)(?![A-Za-z0-9])/;
  }
  if (lower === "js") {
    return /(?<![A-Za-z0-9])(?:JS|JavaScript)(?![A-Za-z0-9])/i;
  }
  if (lower === "ts") {
    return /(?<![A-Za-z0-9])(?:TS|TypeScript)(?![A-Za-z0-9])/i;
  }
  if (lower === "ui") {
    return /(?<![A-Za-z0-9])UI(?![A-Za-z0-9])/;
  }
  if (lower === "qa") {
    return /(?<![A-Za-z0-9])QA(?![A-Za-z0-9])/i;
  }
  if (lower === "bi") {
    return /(?<![A-Za-z0-9])(?:Power\s*BI|BI)(?![A-Za-z0-9])/;
  }
  if (lower === "ml") {
    return /(?<![A-Za-z0-9])(?:ML|Machine\s+Learning)(?![A-Za-z0-9])/;
  }

  const escaped = trimmed
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s+");

  const isVeryShort = trimmed.length <= 2;
  return new RegExp(
    `(?<![A-Za-z0-9.@])${escaped}(?![A-Za-z0-9+#])`,
    isVeryShort ? "" : "i"
  );
}

export function hasStrictSkillMatch(haystack: string, skill: string): boolean {
  if (!haystack || !skill || !skill.trim()) return false;
  return buildStrictSkillRegex(skill).test(haystack);
}

const CANONICAL_TECH_DICTIONARY: CanonicalTechEntry[] = [
  // ── Salesforce Ecosystem ──
  {
    canonical: "Salesforce",
    shortLabel: "Salesforce",
    domain: "salesforce",
    aliases: ["salesforce", "sfdc", "salesforce crm", "crm"],
    patterns: [/(?<![A-Za-z0-9])(?:salesforce|sfdc)(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Apex",
    shortLabel: "Apex",
    domain: "salesforce",
    aliases: ["apex", "apex classes", "apex programming"],
    patterns: [/(?<![A-Za-z0-9])apex(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Lightning Web Components (LWC)",
    shortLabel: "LWC",
    domain: "salesforce",
    aliases: ["lwc", "lightning web components", "lightning web component", "aura"],
    patterns: [
      /(?<![A-Za-z0-9])lwc(?![A-Za-z0-9])/i,
      /lightning\s+web\s+components?/i,
    ],
  },
  {
    canonical: "Salesforce Flows",
    shortLabel: "Flows",
    domain: "salesforce",
    aliases: ["flows", "flow", "salesforce flows", "record-triggered flows", "process builder"],
    patterns: [
      /salesforce\s+flows?/i,
      /record[- ]triggered\s+flows?/i,
      /screen\s+flows?/i,
      /process\s+builder/i,
      /(?<![A-Za-z0-9])flows(?![A-Za-z0-9])/i,
    ],
  },
  {
    canonical: "SOQL & SOSL",
    shortLabel: "SOQL",
    domain: "salesforce",
    aliases: ["soql", "sosl", "soql & sosl", "soql/sosl"],
    patterns: [/(?<![A-Za-z0-9])(?:soql|sosl)(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Field Service Lightning (FSL)",
    shortLabel: "FSL",
    domain: "salesforce",
    aliases: ["field service lightning", "field service lightning (fsl)", "fsl", "salesforce fsl"],
    patterns: [
      /field\s+service\s+lightning/i,
      /(?<![A-Za-z0-9])fsl(?![A-Za-z0-9])/i,
    ],
  },
  {
    canonical: "Sales Cloud",
    shortLabel: "Sales Cloud",
    domain: "salesforce",
    aliases: ["sales cloud", "salesforce admin", "salesforce administrator"],
    patterns: [/sales\s+cloud/i, /salesforce\s+admin(?:istrator)?/i],
  },
  {
    canonical: "Service Cloud",
    shortLabel: "Service Cloud",
    domain: "salesforce",
    aliases: ["service cloud", "omni-channel"],
    patterns: [/service\s+cloud/i, /omni[- ]channel/i],
  },
  {
    canonical: "Experience Cloud",
    shortLabel: "Experience Cloud",
    domain: "salesforce",
    aliases: ["experience cloud", "community cloud"],
    patterns: [/experience\s+cloud/i, /community\s+cloud/i],
  },
  {
    canonical: "Triggers & Batch Apex",
    shortLabel: "Batch Apex",
    domain: "salesforce",
    aliases: ["triggers", "batch apex", "triggers & batch apex", "queueable apex", "async apex"],
    patterns: [
      /batch\s*\/?\s*queueable\s+apex/i,
      /batch\s+apex/i,
      /queueable\s+apex/i,
      /apex\s+classes\s*(?:&|and)\s*triggers/i,
      /trigger\s+frameworks?/i,
    ],
  },
  {
    canonical: "REST & SOAP APIs",
    shortLabel: "REST APIs",
    domain: "salesforce",
    aliases: ["rest api", "rest apis", "soap api", "rest & soap apis", "rest/soap"],
    patterns: [
      /rest\s*(?:\/|&|and)\s*soap/i,
      /rest(?:ful)?\s+apis?/i,
      /soap\s+apis?/i,
    ],
    foundational: true,
  },
  {
    canonical: "Copado / CI-CD",
    shortLabel: "Copado CI/CD",
    domain: "salesforce",
    aliases: ["copado", "copado / ci-cd", "sfdx", "gearset", "change sets"],
    patterns: [
      /(?<![A-Za-z0-9])(?:copado|sfdx|gearset)(?![A-Za-z0-9])/i,
      /sandbox[- ]to[- ]production\s+ci\/cd/i,
    ],
  },
  {
    canonical: "Agentforce & Einstein AI",
    shortLabel: "Agentforce",
    domain: "salesforce",
    aliases: ["agentforce", "agentforce / ai", "einstein ai"],
    patterns: [/(?<![A-Za-z0-9])agentforce(?![A-Za-z0-9])/i, /einstein\s+(?:ai|gpt|copilot)/i],
  },

  // ── Full-Stack Engineering ──
  {
    canonical: "React.js",
    shortLabel: "React.js",
    domain: "fullstack",
    aliases: ["react", "react.js", "reactjs"],
    patterns: [/(?<![A-Za-z0-9])react(?:\.js|js)?(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Next.js",
    shortLabel: "Next.js",
    domain: "fullstack",
    aliases: ["next.js", "nextjs"],
    patterns: [/(?<![A-Za-z0-9])next(?:\.js|js)(?![A-Za-z0-9])/i],
  },
  {
    canonical: "TypeScript",
    shortLabel: "TypeScript",
    domain: "fullstack",
    aliases: ["typescript", "ts"],
    patterns: [
      /(?<![A-Za-z0-9])typescript(?![A-Za-z0-9])/i,
      /(?<![A-Za-z0-9.@])TS(?![A-Za-z0-9+#])/,
    ],
  },
  {
    canonical: "JavaScript (ES6+)",
    shortLabel: "JavaScript",
    domain: "fullstack",
    aliases: ["javascript", "javascript (es6+)", "js", "es6", "es6+"],
    patterns: [
      /(?<![A-Za-z0-9])javascript(?![A-Za-z0-9])/i,
      /(?<![A-Za-z0-9])es6\+?(?![A-Za-z0-9])/i,
      /(?<![A-Za-z0-9.@])JS(?![A-Za-z0-9+#])/,
    ],
    foundational: true,
  },
  {
    canonical: "Node.js",
    shortLabel: "Node.js",
    domain: "fullstack",
    aliases: ["node.js", "nodejs", "node"],
    patterns: [/(?<![A-Za-z0-9])node(?:\.js|js)(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Express.js",
    shortLabel: "Express.js",
    domain: "fullstack",
    aliases: ["express", "express.js", "expressjs"],
    patterns: [/(?<![A-Za-z0-9])express(?:\.js|js)(?![A-Za-z0-9])/i],
  },
  {
    canonical: "HTML5 & CSS3",
    shortLabel: "HTML5/CSS3",
    domain: "fullstack",
    aliases: ["html", "css", "html/css", "html5", "css3", "html5 & css3"],
    patterns: [/(?<![A-Za-z0-9])(?:html5?|css3?)(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Tailwind CSS",
    shortLabel: "Tailwind CSS",
    domain: "fullstack",
    aliases: ["tailwind", "tailwind css", "tailwindcss"],
    patterns: [/(?<![A-Za-z0-9])tailwind(?:\s*css)?(?![A-Za-z0-9])/i],
  },
  {
    canonical: "GraphQL",
    shortLabel: "GraphQL",
    domain: "fullstack",
    aliases: ["graphql"],
    patterns: [/(?<![A-Za-z0-9])graphql(?![A-Za-z0-9])/i],
  },

  // ── Backend & Cloud Engineering ──
  {
    canonical: "Java",
    shortLabel: "Java",
    domain: "backend_cloud",
    aliases: ["java", "core java", "java 17", "j2ee"],
    patterns: [/(?<![A-Za-z0-9])java(?![A-Za-z0-9]|script)/i],
  },
  {
    canonical: "Spring Boot",
    shortLabel: "Spring Boot",
    domain: "backend_cloud",
    aliases: ["spring boot", "spring", "spring mvc"],
    patterns: [/spring\s*boot/i, /spring\s+framework/i],
  },
  {
    canonical: "Python",
    shortLabel: "Python",
    domain: "backend_cloud",
    aliases: ["python", "python3"],
    patterns: [/(?<![A-Za-z0-9])python(?![A-Za-z0-9])/i],
  },
  {
    canonical: "FastAPI",
    shortLabel: "FastAPI",
    domain: "backend_cloud",
    aliases: ["fastapi"],
    patterns: [/(?<![A-Za-z0-9])fastapi(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Django",
    shortLabel: "Django",
    domain: "backend_cloud",
    aliases: ["django", "django rest framework"],
    patterns: [/(?<![A-Za-z0-9])django(?![A-Za-z0-9])/i],
  },
  {
    canonical: "AWS",
    shortLabel: "AWS",
    domain: "backend_cloud",
    aliases: ["aws", "amazon web services", "aws cloud"],
    patterns: [/(?<![A-Za-z0-9])aws(?![A-Za-z0-9])/i, /amazon\s+web\s+services/i],
  },
  {
    canonical: "Azure",
    shortLabel: "Azure",
    domain: "backend_cloud",
    aliases: ["azure", "microsoft azure"],
    patterns: [/(?<![A-Za-z0-9])azure(?![A-Za-z0-9])/i],
  },
  {
    canonical: "GCP",
    shortLabel: "GCP",
    domain: "backend_cloud",
    aliases: ["gcp", "google cloud", "google cloud platform"],
    patterns: [/(?<![A-Za-z0-9])gcp(?![A-Za-z0-9])/i, /google\s+cloud/i],
  },
  {
    canonical: "Docker",
    shortLabel: "Docker",
    domain: "backend_cloud",
    aliases: ["docker", "containers"],
    patterns: [/(?<![A-Za-z0-9])docker(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Kubernetes",
    shortLabel: "Kubernetes",
    domain: "backend_cloud",
    aliases: ["kubernetes", "k8s"],
    patterns: [/(?<![A-Za-z0-9])(?:kubernetes|k8s)(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Microservices",
    shortLabel: "Microservices",
    domain: "backend_cloud",
    aliases: ["microservices", "distributed systems"],
    patterns: [/(?<![A-Za-z0-9])microservices?(?![A-Za-z0-9])/i],
  },
  {
    canonical: "C# / .NET",
    shortLabel: "C#/.NET",
    domain: "backend_cloud",
    aliases: ["c#", ".net", "asp.net", ".net core"],
    patterns: [/(?<![A-Za-z0-9])(?:c#|\.net\s*core|asp\.net)(?![A-Za-z0-9+#])/i],
  },
  {
    canonical: "C++",
    shortLabel: "C++",
    domain: "backend_cloud",
    aliases: ["c++"],
    patterns: [/(?<![A-Za-z0-9])c\+\+(?![A-Za-z0-9+#])/i],
  },
  {
    canonical: "Git & GitHub",
    shortLabel: "Git",
    domain: "backend_cloud",
    aliases: ["git", "github", "git & github", "gitlab", "bitbucket"],
    patterns: [/(?<![A-Za-z0-9])(?:git|github|gitlab|bitbucket)(?![A-Za-z0-9])/i],
    foundational: true,
  },
  {
    canonical: "CI/CD Pipelines",
    shortLabel: "CI/CD",
    domain: "qa_devops",
    aliases: ["ci/cd", "ci-cd", "ci/cd pipelines", "devops", "jenkins", "github actions"],
    patterns: [/ci\/cd/i, /ci-cd/i, /(?<![A-Za-z0-9])(?:devops|jenkins)(?![A-Za-z0-9])/i, /github\s+actions/i],
    foundational: true,
  },

  // ── Data, AI & QA ──
  {
    canonical: "SQL",
    shortLabel: "SQL",
    domain: "data_ai",
    aliases: ["sql", "rdbms"],
    patterns: [/(?<![A-Za-z0-9])sql(?![A-Za-z0-9])/i],
    foundational: true,
  },
  {
    canonical: "PostgreSQL",
    shortLabel: "PostgreSQL",
    domain: "data_ai",
    aliases: ["postgresql", "postgres"],
    patterns: [/(?<![A-Za-z0-9])postgres(?:ql)?(?![A-Za-z0-9])/i],
  },
  {
    canonical: "MySQL",
    shortLabel: "MySQL",
    domain: "data_ai",
    aliases: ["mysql"],
    patterns: [/(?<![A-Za-z0-9])mysql(?![A-Za-z0-9])/i],
  },
  {
    canonical: "MongoDB",
    shortLabel: "MongoDB",
    domain: "data_ai",
    aliases: ["mongodb", "mongo", "nosql"],
    patterns: [/(?<![A-Za-z0-9])mongo(?:db)?(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Power BI",
    shortLabel: "Power BI",
    domain: "data_ai",
    aliases: ["power bi", "powerbi"],
    patterns: [/power\s*bi/i],
  },
  {
    canonical: "Tableau",
    shortLabel: "Tableau",
    domain: "data_ai",
    aliases: ["tableau"],
    patterns: [/(?<![A-Za-z0-9])tableau(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Pandas",
    shortLabel: "Pandas",
    domain: "data_ai",
    aliases: ["pandas", "numpy", "data analysis"],
    patterns: [/(?<![A-Za-z0-9])(?:pandas|numpy)(?![A-Za-z0-9])/i, /data\s+analy(?:sis|tics)/i],
  },
  {
    canonical: "Machine Learning",
    shortLabel: "Machine Learning",
    domain: "data_ai",
    aliases: ["machine learning", "ml", "scikit-learn", "tensorflow", "pytorch"],
    patterns: [
      /machine\s+learning/i,
      /(?<![A-Za-z0-9])(?:scikit-learn|tensorflow|pytorch)(?![A-Za-z0-9])/i,
    ],
  },
  {
    canonical: "Selenium",
    shortLabel: "Selenium",
    domain: "qa_devops",
    aliases: ["selenium", "selenium webdriver"],
    patterns: [/(?<![A-Za-z0-9])selenium(?![A-Za-z0-9])/i],
  },
  {
    canonical: "Playwright",
    shortLabel: "Playwright",
    domain: "qa_devops",
    aliases: ["playwright", "cypress", "testing / qa"],
    patterns: [/(?<![A-Za-z0-9])(?:playwright|cypress)(?![A-Za-z0-9])/i, /automation\s+testing/i],
  },
];

const ALIAS_TO_CANONICAL = new Map<string, CanonicalTechEntry>();
const CANONICAL_BY_NAME = new Map<string, CanonicalTechEntry>();
for (const entry of CANONICAL_TECH_DICTIONARY) {
  CANONICAL_BY_NAME.set(entry.canonical.toLowerCase(), entry);
  ALIAS_TO_CANONICAL.set(entry.canonical.toLowerCase(), entry);
  for (const alias of entry.aliases) {
    ALIAS_TO_CANONICAL.set(alias.toLowerCase(), entry);
  }
}

const NOISE_SKILL_SET = new Set([
  "agile / scrum",
  "agile",
  "scrum",
  "communication",
  "teamwork",
  "problem solving",
  "leadership",
  "ms office",
  "word",
  "powerpoint",
  "crm",
]);

export function doesResumeMatchStudentIdentity(
  resumeText: string,
  studentName: string,
  studentEmail: string,
  linkedinHandle: string
): boolean {
  if (!resumeText || resumeText.trim().length < 30) return false;
  const headerSlice = resumeText.slice(0, 900).toLowerCase();
  const emailMatch = headerSlice.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);

  if (emailMatch && studentEmail && emailMatch[0].toLowerCase() === studentEmail.toLowerCase()) {
    return true;
  }

  const candidateTokens = `${studentName} ${humanizeLinkedInHandle(linkedinHandle)}`
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(
      (t) =>
        t.length >= 3 &&
        !["student", "user", "profile", "india", "resume", "curriculum", "vitae"].includes(t)
    );

  if (candidateTokens.length > 0 && candidateTokens.some((tk) => headerSlice.includes(tk))) {
    return true;
  }

  if (emailMatch && studentEmail && emailMatch[0].toLowerCase() !== studentEmail.toLowerCase()) {
    return false;
  }

  // Check if the resume starts with an explicit name header belonging to a different person (e.g., "PUVVALA LIKHITA")
  const topLines = resumeText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3)
    .slice(0, 3);
  for (const ln of topLines) {
    if (
      /^[A-Za-z][A-Za-z .'-]{3,48}$/.test(ln) &&
      !/^(resume|curriculum\s+vitae|professional\s+summary|summary|profile|objective|contact|work\s+experience|education|skills)$/i.test(
        ln
      )
    ) {
      const headerNameTokens = ln
        .toLowerCase()
        .split(/[^a-z]+/)
        .filter((t) => t.length >= 3);
      if (
        headerNameTokens.length >= 2 &&
        candidateTokens.length > 0 &&
        !headerNameTokens.some((ht) => candidateTokens.includes(ht))
      ) {
        return false;
      }
      break;
    }
  }

  return candidateTokens.length === 0;
}

function normalizeRawSkillToCanonical(rawSkill: string): string | null {
  const cleaned = (rawSkill || "").trim();
  if (!cleaned || cleaned.length > 60) return null;
  const lower = cleaned.toLowerCase();
  if (NOISE_SKILL_SET.has(lower) && lower !== "crm") {
    return null;
  }
  const direct = ALIAS_TO_CANONICAL.get(lower);
  if (direct) return direct.canonical;

  for (const entry of CANONICAL_TECH_DICTIONARY) {
    if (entry.patterns.some((p) => p.test(cleaned))) {
      return entry.canonical;
    }
  }

  if (lower === "crm") return "Salesforce";
  if (cleaned.length <= 1) return null;
  return cleaned;
}

export function inferTargetEngineeringDomain(target: CoverLetterTargetContext): EngineeringDomain {
  const primarySignal = `${target.roleTitle || ""} ${(target.jobTags || []).join(" ")}`;
  const fullSignal = `${primarySignal} ${target.companyType || ""} ${target.hrNotes || ""} ${
    target.jobDescription || ""
  }`;

  if (
    /(?<![A-Za-z0-9])(?:salesforce|sfdc|apex|lwc|soql|fsl|trailhead|agentforce|cpq|mulesoft|vlocity)(?![A-Za-z0-9])/i.test(
      primarySignal
    ) ||
    /field\s+service\s+lightning|sales\s+cloud|service\s+cloud|salesforce/i.test(fullSignal)
  ) {
    return "salesforce";
  }

  if (
    /(?<![A-Za-z0-9])(?:qa|sdet|selenium|playwright|cypress|devops|sre|kubernetes|k8s|jenkins)(?![A-Za-z0-9])/i.test(
      primarySignal
    ) ||
    /automation\s+test|quality\s+assurance|site\s+reliability|devops\s+engineer/i.test(
      primarySignal
    )
  ) {
    return "qa_devops";
  }

  if (
    /data\s+(?:analyst|scientist|engineer)|machine\s+learning|power\s*bi|tableau|business\s+intelligence|analytics|ai\s+engineer/i.test(
      primarySignal
    )
  ) {
    return "data_ai";
  }

  if (
    /full[- ]?stack|front[- ]?end|react|next\.js|typescript|angular|vue|mern|web\s+developer|ui\s+engineer/i.test(
      primarySignal
    )
  ) {
    return "fullstack";
  }

  if (/java\b|spring\s*boot|python|backend|back[- ]?end|cloud|aws|microservices|golang|\.net/i.test(fullSignal)) {
    return "backend_cloud";
  }

  return "fullstack";
}

function resolveCandidateResumeAndLinkedIn(profile: CoverLetterCandidateInput): {
  linkedin: LinkedInProfileRecord;
  verifiedResumeText: string;
  resumeUsed: boolean;
  linkedinUsed: boolean;
  linkedinHandle: string;
  sanitizedLinkedInUrl: string;
} {
  let rawResumeText = String(profile.resume_text || "");
  let linkedinRecord: LinkedInProfileRecord = {
    ...EMPTY_LINKEDIN_PROFILE,
    ...(profile.linkedin_profile || {}),
    experience: Array.isArray(profile.linkedin_profile?.experience)
      ? profile.linkedin_profile!.experience!
      : [],
    education: Array.isArray(profile.linkedin_profile?.education)
      ? profile.linkedin_profile!.education!
      : [],
    certifications: Array.isArray(profile.linkedin_profile?.certifications)
      ? profile.linkedin_profile!.certifications!
      : [],
    topSkills: Array.isArray(profile.linkedin_profile?.topSkills)
      ? profile.linkedin_profile!.topSkills!
      : [],
    openToRoles: Array.isArray(profile.linkedin_profile?.openToRoles)
      ? profile.linkedin_profile!.openToRoles!
      : [],
  };

  if (profile.user_id) {
    if (!linkedinRecord.synced && linkedinRecord.experience.length === 0) {
      try {
        linkedinRecord = ensureLinkedInProfileSync(profile.user_id);
      } catch {
        // Fallback safely if DB unavailable
      }
    }

    if (!rawResumeText.trim()) {
      try {
        const db = getDb();
        const row = db
          .prepare(
            "SELECT resume_text, resume_path, resume_filename FROM student_profiles WHERE user_id = ?"
          )
          .get(profile.user_id) as
          | { resume_text?: string; resume_path?: string; resume_filename?: string }
          | undefined;
        if (row?.resume_text && String(row.resume_text).trim().length > 30) {
          rawResumeText = String(row.resume_text);
        } else if (row?.resume_path && fs.existsSync(String(row.resume_path))) {
          rawResumeText = extractTextFromBuffer(
            fs.readFileSync(String(row.resume_path)),
            String(row.resume_filename || "resume.pdf")
          );
        }
      } catch {
        // Ignore
      }
    }
  }

  const rawLinkedInUrl = linkedinRecord.publicUrl || String(profile.linkedin_url || "");
  const { publicUrl: sanitizedLinkedInUrl, handle: parsedHandle } =
    sanitizeLinkedInUrl(rawLinkedInUrl);
  const linkedinHandle = linkedinRecord.handle || parsedHandle;
  const candidateName =
    linkedinRecord.fullName || String(profile.full_name || "").trim() || "Candidate";
  const candidateEmail = String(profile.email || "").trim();

  const identityMatches = doesResumeMatchStudentIdentity(
    rawResumeText,
    candidateName,
    candidateEmail,
    linkedinHandle
  );
  const verifiedResumeText = identityMatches ? rawResumeText.trim() : "";
  const resumeUsed = verifiedResumeText.length >= 40;

  const hasRealLinkedInData = Boolean(
    linkedinRecord.synced ||
      sanitizedLinkedInUrl ||
      linkedinRecord.experience.length > 0 ||
      linkedinRecord.topSkills.length > 0
  );

  return {
    linkedin: linkedinRecord,
    verifiedResumeText,
    resumeUsed,
    linkedinUsed: hasRealLinkedInData,
    linkedinHandle,
    sanitizedLinkedInUrl,
  };
}

/**
 * Extracts and ranks 5–8 strictly verified, word-boundary-matched technologies
 * aligned to the target role, JD, tags, and engineering domain.
 */
export function extractRelevantTechForTarget(
  profile: CoverLetterCandidateInput,
  target: CoverLetterTargetContext
): ExtractedRelevantTechResult {
  const { linkedin, verifiedResumeText, resumeUsed, linkedinUsed } =
    resolveCandidateResumeAndLinkedIn(profile);

  const inventorySet = new Set<string>();
  const addCanonical = (item: string | null) => {
    if (item && !inventorySet.has(item)) {
      inventorySet.add(item);
    }
  };

  for (const s of profile.skills || []) {
    addCanonical(normalizeRawSkillToCanonical(s));
  }
  for (const s of linkedin.topSkills || []) {
    addCanonical(normalizeRawSkillToCanonical(s));
  }

  const linkedinCorpus = [
    profile.headline || "",
    linkedin.headline || "",
    linkedin.about || "",
    ...(linkedin.experience || []).flatMap((exp) => [exp.title, ...(exp.highlights || [])]),
    ...(linkedin.certifications || []).map((c) => c.name),
  ].join("\n");

  const combinedEvidenceCorpus = `${linkedinCorpus}\n${verifiedResumeText}`;
  for (const entry of CANONICAL_TECH_DICTIONARY) {
    if (entry.patterns.some((p) => p.test(combinedEvidenceCorpus))) {
      addCanonical(entry.canonical);
    }
  }

  let targetDomain = inferTargetEngineeringDomain(target);
  // If target role is generic ("Software Engineer") and candidate is overwhelmingly a specialist
  // while JD has no explicit tech signals, keep domain aligned with candidate's strongest stack
  const targetPrimaryText = `${target.roleTitle || ""} ${(target.jobTags || []).join(" ")} ${
    target.jobDescription || ""
  } ${target.companyType || ""} ${target.hrNotes || ""}`.trim();

  const verifiedInventory = Array.from(inventorySet);
  const sfSkillsInInventory = verifiedInventory.filter(
    (s) => CANONICAL_BY_NAME.get(s.toLowerCase())?.domain === "salesforce"
  );
  if (
    sfSkillsInInventory.length >= 4 &&
    !/react|next\.js|java\b|spring|python|django|fastapi|selenium|playwright|data\s+analyst|machine\s+learning/i.test(
      targetPrimaryText
    ) &&
    /salesforce|crm|cloud|consultant|developer|administrator/i.test(
      `${target.roleTitle} ${target.companyType || ""} ${target.hrNotes || ""}`
    )
  ) {
    targetDomain = "salesforce";
  }

  const titleAndTagsCorpus = `${target.roleTitle || ""} ${(target.jobTags || []).join(" ")}`;
  const fullTargetCorpus = `${titleAndTagsCorpus}\n${target.jobDescription || ""}\n${
    target.companyType || ""
  }\n${target.hrNotes || ""}`;

  // Priority 1: Candidate's verified technologies that directly match the target job's title, tags, or JD
  const titleMatched: string[] = [];
  const bodyMatched: string[] = [];

  for (const tech of verifiedInventory) {
    const dictEntry = CANONICAL_BY_NAME.get(tech.toLowerCase());
    if (dictEntry) {
      if (dictEntry.patterns.some((p) => p.test(titleAndTagsCorpus))) {
        titleMatched.push(tech);
      } else if (dictEntry.patterns.some((p) => p.test(fullTargetCorpus))) {
        bodyMatched.push(tech);
      }
    } else if (hasStrictSkillMatch(titleAndTagsCorpus, tech)) {
      titleMatched.push(tech);
    } else if (hasStrictSkillMatch(fullTargetCorpus, tech)) {
      bodyMatched.push(tech);
    }
  }

  const jdMatchedTech = Array.from(new Set([...titleMatched, ...bodyMatched]));

  // Priority 2: Domain-relevant core stack from candidate's verified inventory
  const sameDomainTech: string[] = [];
  const adjacentFoundationalTech: string[] = [];
  const otherVerifiedTech: string[] = [];

  const ADJACENT_DOMAINS: Record<EngineeringDomain, EngineeringDomain[]> = {
    salesforce: ["backend_cloud", "data_ai"],
    fullstack: ["backend_cloud", "data_ai"],
    backend_cloud: ["fullstack", "data_ai", "qa_devops"],
    data_ai: ["backend_cloud"],
    qa_devops: ["backend_cloud", "fullstack"],
  };

  for (const tech of verifiedInventory) {
    if (jdMatchedTech.includes(tech)) continue;
    const entry = CANONICAL_BY_NAME.get(tech.toLowerCase());
    if (!entry) {
      otherVerifiedTech.push(tech);
      continue;
    }
    if (entry.domain === targetDomain) {
      sameDomainTech.push(tech);
    } else if (entry.foundational || ADJACENT_DOMAINS[targetDomain].includes(entry.domain)) {
      adjacentFoundationalTech.push(tech);
    } else {
      otherVerifiedTech.push(tech);
    }
  }

  const ranked: string[] = [...jdMatchedTech, ...sameDomainTech];

  // Add clean foundational skills (e.g. REST APIs, SQL, Git, JS) up to 7–8 without polluting with unrelated domain noise
  if (ranked.length < 7) {
    for (const f of adjacentFoundationalTech) {
      if (ranked.length >= 7) break;
      // Avoid mixing e.g. Spring Boot into a pure Salesforce role when candidate already has 5+ Salesforce skills
      const entry = CANONICAL_BY_NAME.get(f.toLowerCase());
      if (ranked.length >= 5 && entry && !entry.foundational) continue;
      if (!ranked.includes(f)) ranked.push(f);
    }
  }

  // Only pull from otherVerifiedTech if we still have fewer than 5 technologies
  if (ranked.length < 5) {
    for (const o of [...adjacentFoundationalTech, ...otherVerifiedTech]) {
      if (ranked.length >= 6) break;
      if (!ranked.includes(o)) ranked.push(o);
    }
  }

  // Fallback for brand-new empty profiles so relevantTech always has 5–8 clean technologies
  if (ranked.length < 5) {
    const domainDefaults: Record<EngineeringDomain, string[]> = {
      salesforce: [
        "Salesforce",
        "Apex",
        "Lightning Web Components (LWC)",
        "Salesforce Flows",
        "SOQL & SOSL",
        "REST & SOAP APIs",
      ],
      fullstack: [
        "React.js",
        "Next.js",
        "TypeScript",
        "JavaScript (ES6+)",
        "Node.js",
        "SQL",
      ],
      backend_cloud: [
        "Python",
        "Java",
        "REST & SOAP APIs",
        "SQL",
        "AWS",
        "Git & GitHub",
      ],
      data_ai: ["SQL", "Python", "Pandas", "Power BI", "PostgreSQL"],
      qa_devops: [
        "Selenium",
        "Playwright",
        "CI/CD Pipelines",
        "Docker",
        "Git & GitHub",
      ],
    };
    for (const fallbackSkill of domainDefaults[targetDomain]) {
      if (ranked.length >= 5) break;
      if (!ranked.includes(fallbackSkill)) ranked.push(fallbackSkill);
    }
  }

  const relevantTech = ranked.slice(0, 8);

  return {
    relevantTech,
    jdMatchedTech: jdMatchedTech.slice(0, 8),
    verifiedInventory,
    targetDomain,
    resumeUsed,
    linkedinUsed,
  };
}

function extractResumeActionBullets(resumeText: string): string[] {
  if (!resumeText) return [];
  const rawLines = resumeText
    .split(/\r?\n/)
    .map((ln) => ln.replace(/^[•▪◦\-*–—►]+\s*/, "").replace(/\s+/g, " ").trim());

  const actionVerbRe =
    /\b(architected|built|developed|automated|integrated|reduced|improved|deployed|engineered|designed|implemented|led|optimized|configured|migrated|delivered|spearheaded|customized|created|owned|executed|containerized)\b/i;
  const metricSignalRe =
    /(?:\b\d+(?:\.\d+)?\s*(?:%|\+|x\b)|(?:\b\d+\+?\s*(?:users|clients|apis|flows|objects|modules|dashboards|badges|pipelines|projects|territories)))/i;

  const bullets: string[] = [];
  for (const ln of rawLines) {
    if (ln.length < 45 || ln.length > 190) continue;
    if (
      /^(professional\s+summary|summary|experience|work\s+experience|education|certifications|skills|technical\s+skills|declaration|linkedin\.com|https?:\/\/)/i.test(
        ln
      )
    ) {
      continue;
    }
    if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(ln)) continue;
    if (/^i\s+hereby\s+declare/i.test(ln)) continue;

    if (actionVerbRe.test(ln) || metricSignalRe.test(ln)) {
      const normalized = ln.endsWith(".") ? ln : `${ln}.`;
      bullets.push(normalized);
    }
  }
  return bullets;
}

function tokenOverlapRatio(a: string, b: string): number {
  const tokA = new Set(
    a
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4)
  );
  const tokB = new Set(
    b
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4)
  );
  if (tokA.size === 0 || tokB.size === 0) return 0;
  let shared = 0;
  for (const t of tokA) {
    if (tokB.has(t)) shared++;
  }
  return shared / Math.min(tokA.size, tokB.size);
}

function cleanCompanyName(rawCompany: string): string {
  return (rawCompany || "")
    .split(/\s*\/\s*Enterprise|\s*·\s*/i)[0]
    .trim();
}

function isSyntheticCohortExperience(exp: LinkedInExperienceItem): boolean {
  return /RN Placement & Technical Cohort/i.test(exp.company) || /Active Cohort/i.test(exp.duration);
}

const FULL_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const SHORT_MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatPassoutDateLabel(raw?: string): {
  monthYear: string;
  shortMonthYear: string;
  yearOnly: string;
  isValid: boolean;
} {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { monthYear: "2026", shortMonthYear: "2026", yearOnly: "2026", isValid: false };
  }

  // ISO calendar date "YYYY-MM-DD" or "YYYY-MM" (1990–2039)
  const isoMatch = trimmed.match(
    /^((?:19|20)\d{2})-(0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?$/
  );
  if (isoMatch) {
    const yearOnly = isoMatch[1];
    const mIdx = parseInt(isoMatch[2], 10) - 1;
    return {
      monthYear: `${FULL_MONTH_NAMES[mIdx]} ${yearOnly}`,
      shortMonthYear: `${SHORT_MONTH_NAMES[mIdx]} ${yearOnly}`,
      yearOnly,
      isValid: true,
    };
  }

  // Slash or hyphen DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(
    /^(?:0?[1-9]|[12]\d|3[01])[\/\-](0?[1-9]|1[0-2])[\/\-]((?:19|20)\d{2})$/
  );
  if (dmyMatch) {
    const mIdx = parseInt(dmyMatch[1], 10) - 1;
    const yearOnly = dmyMatch[2];
    return {
      monthYear: `${FULL_MONTH_NAMES[mIdx]} ${yearOnly}`,
      shortMonthYear: `${SHORT_MONTH_NAMES[mIdx]} ${yearOnly}`,
      yearOnly,
      isValid: true,
    };
  }

  // Human "May 2026" / "June 2027"
  const namedMonthMatch = trimmed.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+((?:19|20)\d{2})\b/i
  );
  if (namedMonthMatch) {
    const prefix = namedMonthMatch[1].slice(0, 3).toLowerCase();
    const mIdx = SHORT_MONTH_NAMES.findIndex((m) => m.toLowerCase() === prefix);
    const yearOnly = namedMonthMatch[2];
    if (mIdx >= 0) {
      return {
        monthYear: `${FULL_MONTH_NAMES[mIdx]} ${yearOnly}`,
        shortMonthYear: `${SHORT_MONTH_NAMES[mIdx]} ${yearOnly}`,
        yearOnly,
        isValid: true,
      };
    }
  }

  // 4-digit year "YYYY"
  const yearMatch = trimmed.match(/\b((?:19|20)\d{2})\b/);
  if (yearMatch) {
    const yearOnly = yearMatch[1];
    return {
      monthYear: yearOnly,
      shortMonthYear: yearOnly,
      yearOnly,
      isValid: true,
    };
  }

  return {
    monthYear: trimmed,
    shortMonthYear: trimmed,
    yearOnly: trimmed,
    isValid: Boolean(trimmed),
  };
}

function humanizeEmbeddedIsoDates(text: string): string {
  if (!text) return "";
  return text.replace(
    /\b((?:19|20)\d{2})-(0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g,
    (_full, yr: string, mo: string) => {
      const idx = parseInt(mo, 10) - 1;
      return `${FULL_MONTH_NAMES[idx] || mo} ${yr}`;
    }
  );
}

function resolveSeniority(params: {
  profile: CoverLetterCandidateInput;
  linkedin: LinkedInProfileRecord;
  verifiedResumeText: string;
  realExperiences: LinkedInExperienceItem[];
}): {
  senioritySummary: string;
  shortSeniority: string;
  isEntryLevel: boolean;
  effectiveTrack: "student_passout" | "working_professional";
} {
  const { profile, linkedin, verifiedResumeText, realExperiences } = params;

  // Explicit Graduating / About-to-Passout Student Track
  if (profile.candidate_track === "student_passout") {
    const gradFmt = formatPassoutDateLabel(profile.graduation_year);
    const cgpaPart =
      profile.cgpa && profile.cgpa.trim() ? ` · CGPA ${profile.cgpa.trim()}` : "";
    return {
      senioritySummary: `Class of ${gradFmt.monthYear} Graduating Engineer${cgpaPart}`,
      shortSeniority: `Class of ${gradFmt.shortMonthYear}`,
      isEntryLevel: true,
      effectiveTrack: "student_passout",
    };
  }

  const expTextPool = [
    profile.years_of_experience || "",
    linkedin.totalExperience || "",
    profile.experience_level || "",
    linkedin.headline || "",
    profile.headline || "",
    linkedin.about || "",
    verifiedResumeText.slice(0, 1200),
  ].join(" ");

  const yearsMatch = expTextPool.match(
    /\b(\d{1,2})\+?\s*(?:years?|yrs?)(?:\s+of)?(?:\s+professional)?(?:\s+experience|\s+exp)?\b/i
  );
  if (yearsMatch?.[1] && parseInt(yearsMatch[1], 10) >= 1) {
    const yrs = parseInt(yearsMatch[1], 10);
    return {
      senioritySummary: `${yrs}+ Years of Experience`,
      shortSeniority: `${yrs}+ Yrs Exp`,
      isEntryLevel: false,
      effectiveTrack: "working_professional",
    };
  }

  // Check multi-year career spans in LinkedIn experience items (e.g., "2018 – 2021", "2021 – Present")
  const allYears: number[] = [];
  for (const exp of realExperiences) {
    const yrMatches = exp.duration.match(/\b(20\d{2}|19\d{2})\b/g);
    if (yrMatches) {
      for (const y of yrMatches) allYears.push(parseInt(y, 10));
    }
    if (/present|current/i.test(exp.duration)) {
      allYears.push(2025);
    }
  }
  if (allYears.length >= 2) {
    const span = Math.max(...allYears) - Math.min(...allYears);
    if (span >= 2) {
      return {
        senioritySummary: `${span}+ Years of Experience`,
        shortSeniority: `${span}+ Yrs Exp`,
        isEntryLevel: false,
        effectiveTrack: "working_professional",
      };
    }
  }

  if (profile.candidate_track === "working_professional") {
    const explicitYrs = (profile.years_of_experience || "").trim();
    return {
      senioritySummary: explicitYrs || "Experienced Working Professional",
      shortSeniority: explicitYrs ? explicitYrs.replace(/Experience/i, "Exp").trim() : "Working Pro",
      isEntryLevel: false,
      effectiveTrack: "working_professional",
    };
  }

  const rawExpLevel = (linkedin.totalExperience || profile.experience_level || "").trim();
  if (rawExpLevel && !/fresher|entry|graduating|student/i.test(rawExpLevel)) {
    return {
      senioritySummary: rawExpLevel,
      shortSeniority: rawExpLevel.replace(/Experience/i, "Exp").trim(),
      isEntryLevel: false,
      effectiveTrack: "working_professional",
    };
  }

  if (realExperiences.length > 0 && !/intern|trainee/i.test(realExperiences[0].title)) {
    return {
      senioritySummary: "Experienced Engineering Professional",
      shortSeniority: "Experienced",
      isEntryLevel: false,
      effectiveTrack: "working_professional",
    };
  }

  const gradFmt = formatPassoutDateLabel(profile.graduation_year);
  return {
    senioritySummary: `Class of ${gradFmt.monthYear} Graduating Candidate`,
    shortSeniority: `Class of ${gradFmt.shortMonthYear}`,
    isEntryLevel: true,
    effectiveTrack: "student_passout",
  };
}

function formatEducationSummary(
  education: LinkedInEducationItem[],
  resumeText: string,
  collegeBranch?: string,
  graduationYear?: string
): string {
  if (education && education.length > 0) {
    const top = education[0];
    const deg = humanizeEmbeddedIsoDates(
      (top.degree || "").replace(/\s*—\s*Computer & Information Sciences/i, "").trim()
    );
    const school = humanizeEmbeddedIsoDates((top.school || "").trim());
    if (deg && school && !deg.toLowerCase().includes(school.toLowerCase())) {
      return `${deg} — ${school}`;
    }
    if (deg) return deg;
  }

  if (resumeText) {
    const structured = extractStructuredFieldsFromResume(resumeText);
    if (structured.education) return humanizeEmbeddedIsoDates(structured.education);
  }

  const branch = humanizeEmbeddedIsoDates((collegeBranch || "").trim());
  const yrRaw = (graduationYear || "").trim();
  if (branch && yrRaw) {
    const formattedYr = formatPassoutDateLabel(yrRaw).monthYear;
    return `${branch} (${formattedYr})`;
  }
  return branch || "";
}

function extractCertificationsList(
  linkedinCerts: LinkedInCertificationItem[],
  resumeText: string
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  const pushCert = (name: string) => {
    const clean = (name || "").replace(/\s+/g, " ").trim();
    if (!clean || clean.length < 5) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  };

  for (const c of linkedinCerts || []) {
    if (
      /Verified Skill Credential|Placement Readiness Certification|Salesforce Administrator & Developer Track/i.test(
        `${c.name} ${c.issuer || ""}`
      )
    ) {
      continue;
    }
    pushCert(c.name);
  }

  if (resumeText) {
    const lines = resumeText.split(/\r?\n/).map((l) => l.replace(/^[•▪\-*]\s*/, "").trim());
    for (const ln of lines) {
      if (
        ln.length >= 10 &&
        ln.length <= 110 &&
        /\b(salesforce\s+certified|aws\s+certified|microsoft\s+certified|certified\s+[a-z0-9 ]+(?:developer|administrator|architect|specialist|associate)|trailhead\s+ranger)\b/i.test(
          ln
        ) &&
        !/^(summary|about|experience|i\s+am|leading|developed)/i.test(ln)
      ) {
        const cleaned = ln.split(/\s*[-|]\s*(?:Credential|Issued|Verified|http)/i)[0].trim();
        pushCert(cleaned);
      }
    }
  }

  return out.slice(0, 5);
}

function isDefaultBoilerplateTemplate(tpl?: string): boolean {
  const cleaned = (tpl || "").trim();
  if (!cleaned) return true;
  if (
    /candidate\s+(?:with\s+skills|specializing)\s+in\s+\{\{skills\}\}/i.test(
      cleaned
    )
  ) {
    return true;
  }
  if (/I have hands-on project experience and would love to contribute/i.test(cleaned)) {
    return true;
  }
  if (/I am \{\{student_name\}\} applying for \{\{role\}\}/i.test(cleaned)) {
    return true;
  }
  return false;
}

function renderCustomUserTemplate(
  template: string,
  vars: {
    student_name: string;
    company: string;
    role: string;
    relevantTech: string[];
    senioritySummary: string;
    linkedinCompanies: string[];
    experienceHighlights: string[];
    certifications: string[];
    educationSummary: string;
    linkedin_url: string;
    naukri_url: string;
    phone: string;
  }
): string {
  return template
    .replaceAll("{{student_name}}", vars.student_name)
    .replaceAll("{{company}}", vars.company)
    .replaceAll("{{role}}", vars.role)
    .replaceAll("{{skills}}", vars.relevantTech.join(", "))
    .replaceAll("{{relevant_tech}}", vars.relevantTech.join(" · "))
    .replaceAll("{{experience_level}}", vars.senioritySummary)
    .replaceAll("{{linkedin_companies}}", vars.linkedinCompanies.join(", "))
    .replaceAll(
      "{{experience_highlights}}",
      vars.experienceHighlights.map((h) => `• ${h}`).join("\n")
    )
    .replaceAll("{{certifications}}", vars.certifications.join(" · "))
    .replaceAll("{{education}}", vars.educationSummary)
    .replaceAll("{{linkedin_url}}", vars.linkedin_url || "Available on request")
    .replaceAll("{{naukri_url}}", vars.naukri_url || "Available on request")
    .replaceAll("{{phone}}", vars.phone || "Available on request");
}

function cleanHeadlineForProse(
  rawHeadline: string,
  fallbackRole: string,
  relevantTech: string[]
): string {
  const trimmed = (rawHeadline || "").trim();
  if (
    !trimmed ||
    /job\s*seeker/i.test(trimmed) ||
    trimmed === "Software Engineer & B.Tech Civil Graduate"
  ) {
    return `${fallbackRole} (${relevantTech.slice(0, 3).join(", ")})`;
  }
  const primarySegment = trimmed
    .split("|")[0]
    .replace(/\(\s*\d+\+?\s*(?:Years?|Yrs?)\s*(?:Exp(?:erience)?)?\s*\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return primarySegment || fallbackRole;
}

export function getShortTechTag(canonical: string): string {
  return CANONICAL_BY_NAME.get(canonical.toLowerCase())?.shortLabel || canonical;
}

/**
 * Generates a recruiter-ready, zero-fluff tailored cover letter combining:
 * 1. Candidate's verified Resume impact bullets & metrics
 * 2. LinkedIn work history (real companies, roles, durations, certifications, education, Trailhead/GitHub)
 * 3. Strict word-boundary JD-matched & domain-aligned technical stack
 */
function extractJdFocusSummary(
  jobDescription?: string,
  roleTitle?: string,
  jdMatchedTech: string[] = [],
  jobTags: string[] = []
): { hookClause: string; askPhrase: string } {
  const cleanJd = (jobDescription || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Look for a concrete requirement/responsibility sentence in the JD
  if (cleanJd.length >= 30) {
    const sentences = cleanJd
      .split(/(?<=[.!?])\s+|\s*•\s*|\s*-\s+(?=[A-Z])/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 28 && s.length <= 180);

    const actionSentence = sentences.find((s) =>
      /\b(build|building|design|designing|develop|developing|scale|scaling|own|owning|lead|leading|architect|maintain|integrate|integrating|deliver|delivering|collaborate|ship|shipping|automate|automating|optimize|optimizing|manage|managing)\b/i.test(
        s
      ) && !/^(about us|who we are|equal opportunity|benefits|salary|location|apply now)/i.test(s)
    );

    if (actionSentence) {
      const trimmedPhrase = actionSentence
        .replace(/^(we are looking for (?:a|an) [^,]+ to |looking for someone to |you will |responsibilities include |the ideal candidate will )/i, "")
        .replace(/[.!?]+$/, "")
        .trim();
      if (trimmedPhrase.length >= 20 && trimmedPhrase.length <= 140) {
        const lowerFirst = trimmedPhrase.charAt(0).toLowerCase() + trimmedPhrase.slice(1);
        return {
          hookClause: `—especially the focus on ${lowerFirst}`,
          askPhrase: lowerFirst,
        };
      }
    }
  }

  const stack = (jdMatchedTech.length > 0 ? jdMatchedTech : jobTags).slice(0, 4);
  if (stack.length > 0) {
    return {
      hookClause: `—especially around ${stack.join(", ")}`,
      askPhrase: `work across ${stack.join(", ")} and ship reliable production features`,
    };
  }

  return {
    hookClause: roleTitle ? `—especially the ${roleTitle} work your team is focused on` : "",
    askPhrase: `step in and contribute to your ${roleTitle || "engineering"} roadmap`,
  };
}

function possessiveCompany(name: string): string {
  const clean = (name || "your team").trim();
  return /s$/i.test(clean) ? `${clean}'` : `${clean}'s`;
}

export function generateTailoredCoverLetter(
  profile: CoverLetterCandidateInput,
  target: CoverLetterTargetContext,
  style: CoverLetterStyle = "executive"
): GeneratedCoverLetterResult {
  const validStyle: CoverLetterStyle =
    style === "technical" || style === "concise" ? style : "executive";

  const company = (target.company || "Hiring Organization").trim();
  const headlineRoleFallback = (profile.headline || "")
    .split("|")[0]
    .replace(/\(\s*Class\s+of[^)]*\)/gi, "")
    .trim();
  const roleTitle = (
    target.roleTitle ||
    profile.target_roles?.[0] ||
    profile.current_designation ||
    headlineRoleFallback ||
    "Software Engineer"
  ).trim();

  const { linkedin, verifiedResumeText, resumeUsed, linkedinUsed, sanitizedLinkedInUrl } =
    resolveCandidateResumeAndLinkedIn(profile);

  const techExtraction = extractRelevantTechForTarget(profile, {
    ...target,
    company,
    roleTitle,
  });
  const { relevantTech, jdMatchedTech } = techExtraction;

  const resolvedName =
    (linkedin.fullName && linkedin.fullName !== "Student" ? linkedin.fullName : "") ||
    String(profile.full_name || "").trim() ||
    "Candidate";

  const allExperiences = linkedin.experience || [];
  const realExperiences = allExperiences.filter((e) => !isSyntheticCohortExperience(e));

  const linkedinCompanies = Array.from(
    new Set(
      [
        profile.current_company ? cleanCompanyName(profile.current_company) : "",
        ...realExperiences.map((e) => cleanCompanyName(e.company)),
      ].filter((c) => c.length > 1)
    )
  );

  const { senioritySummary, shortSeniority, isEntryLevel, effectiveTrack } = resolveSeniority({
    profile,
    linkedin,
    verifiedResumeText,
    realExperiences,
  });

  // Score and combine LinkedIn experience bullets + Resume impact bullets + Persona Capstone/Internship bullets
  const candidateBullets: Array<{ text: string; score: number }> = [];
  const targetRoleWords = roleTitle
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const scoreBullet = (bullet: string, sourceBoost: number): number => {
    let sc = sourceBoost;
    for (const tech of jdMatchedTech) {
      const entry = CANONICAL_BY_NAME.get(tech.toLowerCase());
      if (entry ? entry.patterns.some((p) => p.test(bullet)) : hasStrictSkillMatch(bullet, tech)) {
        sc += 18;
      }
    }
    for (const tech of relevantTech) {
      const entry = CANONICAL_BY_NAME.get(tech.toLowerCase());
      if (entry ? entry.patterns.some((p) => p.test(bullet)) : hasStrictSkillMatch(bullet, tech)) {
        sc += 10;
      }
    }
    for (const w of targetRoleWords) {
      if (bullet.toLowerCase().includes(w)) sc += 5;
    }
    if (/\b\d+(?:\+|%|x\b)/.test(bullet)) sc += 8;
    return sc;
  };

  if (effectiveTrack === "student_passout") {
    if (profile.internship_summary && profile.internship_summary.trim().length >= 20) {
      const internLine = profile.internship_summary.trim();
      candidateBullets.push({
        text: internLine.endsWith(".") ? internLine : `${internLine}.`,
        score: scoreBullet(internLine, 26),
      });
    }
    for (const proj of profile.academic_projects || []) {
      const cleanedProj = (proj || "").replace(/^[•▪\-*]\s*/, "").trim();
      if (cleanedProj.length >= 18) {
        const formattedProj = /capstone|project|built|developed/i.test(cleanedProj)
          ? cleanedProj
          : `Academic Capstone Project: ${cleanedProj}`;
        candidateBullets.push({
          text: formattedProj.endsWith(".") ? formattedProj : `${formattedProj}.`,
          score: scoreBullet(formattedProj, 24),
        });
      }
    }
  }

  for (const exp of realExperiences.length > 0 ? realExperiences : allExperiences) {
    for (const hl of exp.highlights || []) {
      const cleaned = hl.replace(/^[•▪\-*]\s*/, "").trim();
      if (cleaned.length >= 30) {
        candidateBullets.push({
          text: cleaned.endsWith(".") ? cleaned : `${cleaned}.`,
          score: scoreBullet(cleaned, 20),
        });
      }
    }
  }

  const resumeBullets = extractResumeActionBullets(verifiedResumeText);
  for (const rb of resumeBullets) {
    candidateBullets.push({
      text: rb,
      score: scoreBullet(rb, 22),
    });
  }

  candidateBullets.sort((a, b) => b.score - a.score);

  const experienceHighlights: string[] = [];
  for (const item of candidateBullets) {
    if (experienceHighlights.length >= 3) break;
    const isDup = experienceHighlights.some(
      (existing) => tokenOverlapRatio(existing, item.text) >= 0.62
    );
    if (!isDup) {
      experienceHighlights.push(item.text);
    }
  }

  if (experienceHighlights.length === 0) {
    experienceHighlights.push(
      `Hands-on engineering delivery across ${relevantTech.slice(0, 4).join(", ")}, building scalable, maintainable production workflows.`
    );
    experienceHighlights.push(
      `End-to-end execution spanning requirements analysis, clean modular architecture, automated testing, and stakeholder collaboration.`
    );
  }

  const certifications = extractCertificationsList(
    linkedin.certifications || [],
    verifiedResumeText
  );
  const educationSummary = formatEducationSummary(
    linkedin.education || [],
    verifiedResumeText,
    profile.college_branch,
    profile.graduation_year
  );

  const resumeStructured = verifiedResumeText
    ? extractStructuredFieldsFromResume(verifiedResumeText)
    : null;
  const portfolioUrl =
    linkedin.trailheadOrPortfolioUrl ||
    resumeStructured?.trailheadUrl ||
    resumeStructured?.githubUrl ||
    "";
  const naukriUrl =
    profile.naukri_url &&
    /^https?:\/\//i.test(profile.naukri_url) &&
    !/mnjuser\/profile$/i.test(profile.naukri_url.trim())
      ? profile.naukri_url.trim()
      : "";
  const phone = String(profile.phone || resumeStructured?.phone || "").trim();
  const email = String(profile.email || resumeStructured?.email || "").trim();

  const subject = `Application for ${roleTitle} at ${company} — ${resolvedName} (${shortSeniority} | ${relevantTech
    .slice(0, 3)
    .join(", ")})`;

  const proseHeadline = cleanHeadlineForProse(
    (effectiveTrack === "working_professional" && profile.current_designation
      ? profile.current_designation
      : "") ||
      linkedin.headline ||
      profile.headline ||
      "",
    roleTitle,
    relevantTech
  );

  const latestExp = realExperiences[0];
  const latestRoleSummary =
    effectiveTrack === "working_professional" &&
    profile.current_designation?.trim() &&
    profile.current_company?.trim()
      ? `${profile.current_designation.trim()} at ${cleanCompanyName(profile.current_company)}`
      : latestExp
        ? `${latestExp.title} at ${cleanCompanyName(latestExp.company)}${
            latestExp.duration
              ? ` (${latestExp.duration.split("·")[0].trim()})`
              : ""
          }`
        : proseHeadline;
  const companyList = linkedinCompanies.slice(0, 3).join(", ");
  const gradFmt = formatPassoutDateLabel(profile.graduation_year);
  const gradClassLabel = `Class of ${gradFmt.monthYear}`;
  const cgpaText =
    profile.cgpa && profile.cgpa.trim() ? ` (CGPA: ${profile.cgpa.trim()})` : "";
  const availabilityLine =
    effectiveTrack === "student_passout"
      ? `Availability: Immediate full-time / internship joining (${gradClassLabel} · Zero Notice Period)`
      : `Availability & Notice Period: ${(profile.notice_period || "Immediate / 30 Days").trim()}`;

  // Respect user's custom template ONLY when intentionally customized away from default boilerplate
  if (
    validStyle === "executive" &&
    profile.email_body_template &&
    !isDefaultBoilerplateTemplate(profile.email_body_template)
  ) {
    const customRendered = renderCustomUserTemplate(profile.email_body_template, {
      student_name: resolvedName,
      company,
      role: roleTitle,
      relevantTech,
      senioritySummary,
      linkedinCompanies,
      experienceHighlights,
      certifications,
      educationSummary,
      linkedin_url: sanitizedLinkedInUrl,
      naukri_url: naukriUrl,
      phone,
    });

    return {
      subject,
      body: customRendered,
      style: validStyle,
      relevantTech,
      jdMatchedTech,
      experienceHighlights,
      linkedinCompanies,
      certifications,
      educationSummary,
      senioritySummary,
      sourcesUsed: {
        resumeUsed,
        linkedinUsed,
        jdAligned: jdMatchedTech.length > 0,
      },
    };
  }

  // Build clean signature links block
  const signatureLinks: string[] = [];
  if (sanitizedLinkedInUrl) signatureLinks.push(`LinkedIn: ${sanitizedLinkedInUrl}`);
  if (portfolioUrl) signatureLinks.push(`Trailhead / Portfolio: ${portfolioUrl}`);
  if (naukriUrl) signatureLinks.push(`Naukri: ${naukriUrl}`);
  const contactParts = [phone ? `Phone: ${phone}` : "", email ? `Email: ${email}` : ""].filter(
    Boolean
  );
  if (contactParts.length > 0) signatureLinks.push(contactParts.join("  |  "));

  let body = "";
  const jdFocus = extractJdFocusSummary(
    target.jobDescription,
    roleTitle,
    jdMatchedTech,
    target.jobTags || []
  );
  const companyPossessive = possessiveCompany(company);
  const naturalRoleLine =
    !isEntryLevel && latestRoleSummary
      ? `Most recently as ${latestRoleSummary}`
      : educationSummary
        ? `Coming from a ${gradClassLabel} ${educationSummary}${cgpaText} background`
        : `As a ${proseHeadline}`;

  if (validStyle === "concise") {
    const conciseBullets = experienceHighlights
      .filter((b) => !/\|/.test(b))
      .slice(0, 2)
      .map((b) => `• ${b}`)
      .join("\n");
    const certSnippet =
      certifications.length > 0
        ? ` I also hold ${certifications.slice(0, 2).join(" and ")}.`
        : "";

    body = [
      `Hi ${company} Hiring Team,`,
      `I came across your ${roleTitle} opening${jdFocus.hookClause}, and I'd love to be considered. ${naturalRoleLine} (${senioritySummary}), I've been working hands-on with ${relevantTech.slice(0, 5).join(", ")}—which maps directly to what your JD is asking for.`,
      conciseBullets,
      `I've attached my resume below.${certSnippet} ${availabilityLine}. Would you be open to a quick 15-minute chat this week to see if I'd be a good fit for ${company}?`,
      `Thanks so much,\n${resolvedName}${
        signatureLinks.length > 0 ? `\n${signatureLinks.join("\n")}` : ""
      }`,
    ]
      .filter(Boolean)
      .join("\n\n");
  } else if (validStyle === "technical") {
    const careerContext =
      !isEntryLevel && latestRoleSummary
        ? `${naturalRoleLine}, here's how my day-to-day work lines up with what you need for ${roleTitle}:`
        : `Grounded in ${
            educationSummary || "computer science & engineering"
          }${cgpaText} (${gradClassLabel}) and hands-on project builds, here's what I've shipped that aligns with your JD:`;

    const techBullets = experienceHighlights
      .filter((b) => !/\|/.test(b))
      .map((b) => `• ${b}`)
      .join("\n");
    const stackLine = `Core stack matching your JD: ${(jdMatchedTech.length > 0
      ? jdMatchedTech
      : relevantTech.slice(0, 5)
    ).join(", ")}${relevantTech.length > jdMatchedTech.length ? ` (plus ${relevantTech.slice(0, 6).join(", ")})` : ""}.`;
    const extraCreds = [
      certifications.length > 0 ? `Certifications: ${certifications.slice(0, 4).join(", ")}` : "",
      educationSummary ? `Education: ${educationSummary}${cgpaText}` : "",
      availabilityLine,
    ]
      .filter(Boolean)
      .join("\n");

    body = [
      `Hi ${company} Engineering & Hiring Team,`,
      `Reading through your ${roleTitle} job description, it looks like you're looking for someone who can ${jdFocus.askPhrase}. With ${senioritySummary} as a ${proseHeadline}, that's exactly the kind of work I enjoy doing.`,
      `${careerContext}${techBullets ? `\n${techBullets}` : ""}`,
      `${stackLine}${extraCreds ? `\n${extraCreds}` : ""}`,
      `My resume is attached—if my background looks relevant to ${companyPossessive} roadmap, I'd be glad to walk through my work on a quick call.\n\nBest,\n${resolvedName}\n${proseHeadline}${
        signatureLinks.length > 0 ? `\n${signatureLinks.join("\n")}` : ""
      }`,
    ].join("\n\n");
  } else {
    // "executive" (default — conversational, JD-first, humanized)
    const cleanBullets = experienceHighlights.filter((b) => !/\|/.test(b));
    const careerParagraph =
      !isEntryLevel && latestRoleSummary
        ? `${naturalRoleLine}, I've spent my time solving problems very similar to what's outlined in your ${roleTitle} JD:${
            cleanBullets.length > 0 ? `\n${cleanBullets.map((b) => `• ${b}`).join("\n")}` : ""
          }`
        : `Through my ${gradClassLabel} studies (${
            educationSummary || "Engineering"
          }${cgpaText}) and hands-on builds, I've focused on the exact skills your ${roleTitle} JD highlights:${
            cleanBullets.length > 0 ? `\n${cleanBullets.map((b) => `• ${b}`).join("\n")}` : ""
          }`;

    const stackAndCredLines: string[] = [
      `Skills matching this role: ${relevantTech.slice(0, 7).join(", ")}.`,
    ];
    if (certifications.length > 0) {
      stackAndCredLines.push(
        `Certifications: ${certifications.slice(0, 4).join(", ")}.`
      );
    }
    if (educationSummary && !isEntryLevel) {
      stackAndCredLines.push(`Education: ${educationSummary}${cgpaText}.`);
    }
    stackAndCredLines.push(`${availabilityLine}.`);

    body = [
      `Hi ${company} Hiring Team,`,
      `I'm reaching out regarding the ${roleTitle} role at ${company}${jdFocus.hookClause}. With ${senioritySummary} as a ${proseHeadline} working across ${relevantTech.slice(0, 5).join(", ")}, I'd love to bring that hands-on experience to your team.`,
      careerParagraph,
      stackAndCredLines.join("\n"),
      `I've attached my resume for a closer look. Would love to connect for a quick chat about how I can help ${companyPossessive} team hit the ground running.\n\nWarm regards,\n${resolvedName}\n${proseHeadline}${
        signatureLinks.length > 0 ? `\n${signatureLinks.join("\n")}` : ""
      }`,
    ].join("\n\n");
  }

  return {
    subject,
    body,
    style: validStyle,
    relevantTech,
    jdMatchedTech,
    experienceHighlights,
    linkedinCompanies,
    certifications,
    educationSummary,
    senioritySummary,
    sourcesUsed: {
      resumeUsed,
      linkedinUsed,
      jdAligned: jdMatchedTech.length > 0,
    },
  };
}

function parseJsonStringArray(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export interface BackfillCoverLettersResult {
  studentsProcessed: number;
  applicationsUpdated: number;
  resumeEnrichedCount: number;
  linkedinEnrichedCount: number;
  durationMs: number;
}

/**
 * Upgrades all existing `applications` (for one student or all students) inside a single
 * fast SQLite transaction so every saved application has a tailored Resume + LinkedIn + JD
 * cover letter, subject line, and clean word-boundary matched technologies.
 */
export function backfillStudentApplicationCoverLetters(
  studentId?: number
): BackfillCoverLettersResult {
  const startedAt = Date.now();
  const db = getDb();

  const studentRows = (
    studentId !== undefined
      ? db
          .prepare(
            `SELECT u.id as user_id, u.full_name, u.email, u.phone, u.college_branch, u.graduation_year,
                    u.linkedin_url, u.naukri_url,
                    p.headline, p.resume_filename, p.resume_path, p.resume_text,
                    p.skills_json, p.target_roles_json, p.preferred_locations_json,
                    p.experience_level, p.email_subject_template, p.email_body_template,
                    p.linkedin_profile_json
             FROM users u
             LEFT JOIN student_profiles p ON p.user_id = u.id
             WHERE u.id = ?`
          )
          .all(studentId)
      : db
          .prepare(
            `SELECT u.id as user_id, u.full_name, u.email, u.phone, u.college_branch, u.graduation_year,
                    u.linkedin_url, u.naukri_url,
                    p.headline, p.resume_filename, p.resume_path, p.resume_text,
                    p.skills_json, p.target_roles_json, p.preferred_locations_json,
                    p.experience_level, p.email_subject_template, p.email_body_template,
                    p.linkedin_profile_json
             FROM users u
             LEFT JOIN student_profiles p ON p.user_id = u.id
             WHERE u.role = 'student'`
          )
          .all()
  ) as Array<Record<string, unknown>>;

  if (studentRows.length === 0) {
    return {
      studentsProcessed: 0,
      applicationsUpdated: 0,
      resumeEnrichedCount: 0,
      linkedinEnrichedCount: 0,
      durationMs: Date.now() - startedAt,
    };
  }

  const jobMap = new Map<
    number,
    {
      title: string;
      company: string;
      location: string;
      description: string;
      tags: string[];
      source: string;
    }
  >();
  const rawJobs = db
    .prepare("SELECT id, source, title, company, location, description, tags_json FROM jobs")
    .all() as Array<Record<string, unknown>>;
  for (const j of rawJobs) {
    jobMap.set(Number(j.id), {
      source: String(j.source || ""),
      title: String(j.title || ""),
      company: String(j.company || ""),
      location: String(j.location || ""),
      description: String(j.description || ""),
      tags: parseJsonStringArray(j.tags_json),
    });
  }

  const hrMap = new Map<
    number,
    {
      company: string;
      company_type: string;
      location: string;
      notes: string;
      source_file: string;
    }
  >();
  const rawHr = db
    .prepare("SELECT id, company, company_type, location, notes, source_file FROM hr_contacts")
    .all() as Array<Record<string, unknown>>;
  for (const h of rawHr) {
    hrMap.set(Number(h.id), {
      company: String(h.company || ""),
      company_type: String(h.company_type || ""),
      location: String(h.location || ""),
      notes: String(h.notes || ""),
      source_file: String(h.source_file || ""),
    });
  }

  // Prepare candidate profiles outside the write transaction
  const preparedProfiles = new Map<number, CoverLetterCandidateInput>();
  for (const row of studentRows) {
    const uid = Number(row.user_id);
    let linkedinProfile = parseStoredLinkedInProfile(row.linkedin_profile_json);
    if (!linkedinProfile.synced || linkedinProfile.experience.length === 0) {
      linkedinProfile = ensureLinkedInProfileSync(uid);
    }

    let personaRow: Record<string, unknown> | undefined;
    try {
      personaRow = db
        .prepare(
          `SELECT candidate_track, cgpa, active_backlogs, academic_projects_json,
                  internship_summary, years_of_experience, current_company,
                  current_designation, current_ctc, notice_period
           FROM student_profiles WHERE user_id = ?`
        )
        .get(uid) as Record<string, unknown> | undefined;
    } catch {
      // Safe fallback prior to Round 8 migration
    }

    let resumeText = String(row.resume_text || "");
    if (!resumeText.trim() && row.resume_path && fs.existsSync(String(row.resume_path))) {
      try {
        resumeText = extractTextFromBuffer(
          fs.readFileSync(String(row.resume_path)),
          String(row.resume_filename || "resume.pdf")
        );
      } catch {
        // ignore
      }
    }

    const rawTrack = String(personaRow?.candidate_track || "").trim();
    const emailLower = String(row.email || "").trim().toLowerCase();
    const expCheck = `${String(row.experience_level || "")} ${linkedinProfile.totalExperience || ""} ${String(personaRow?.years_of_experience || "")}`;
    const candidateTrack: "student_passout" | "working_professional" =
      rawTrack === "working_professional"
        ? "working_professional"
        : rawTrack === "student_passout"
          ? "student_passout"
          : emailLower !== "student@apc.edu" &&
              /\b([1-9]\d*)\+?\s*(?:years?|yrs?)|\bsenior\b|\blead\b/i.test(expCheck)
            ? "working_professional"
            : "student_passout";

    preparedProfiles.set(uid, {
      user_id: uid,
      full_name: String(row.full_name || ""),
      email: String(row.email || ""),
      phone: String(row.phone || ""),
      college_branch: String(row.college_branch || ""),
      graduation_year: String(row.graduation_year || "2026"),
      linkedin_url: String(row.linkedin_url || ""),
      naukri_url: String(row.naukri_url || ""),
      headline: String(row.headline || ""),
      resume_filename: String(row.resume_filename || ""),
      resume_path: String(row.resume_path || ""),
      resume_text: resumeText,
      skills: parseJsonStringArray(row.skills_json),
      target_roles: parseJsonStringArray(row.target_roles_json),
      preferred_locations: parseJsonStringArray(row.preferred_locations_json),
      experience_level: String(row.experience_level || "Fresher / Entry Level"),
      candidate_track: candidateTrack,
      cgpa: String(personaRow?.cgpa || ""),
      active_backlogs: Number(personaRow?.active_backlogs || 0),
      academic_projects: parseJsonStringArray(personaRow?.academic_projects_json),
      internship_summary: String(personaRow?.internship_summary || ""),
      years_of_experience: String(personaRow?.years_of_experience || ""),
      current_company: String(personaRow?.current_company || ""),
      current_designation: String(personaRow?.current_designation || ""),
      current_ctc: String(personaRow?.current_ctc || ""),
      notice_period: String(personaRow?.notice_period || "Immediate / 30 Days"),
      email_subject_template: String(row.email_subject_template || ""),
      email_body_template: String(row.email_body_template || ""),
      linkedin_profile: linkedinProfile,
    });
  }

  const appRows = (
    studentId !== undefined
      ? db
          .prepare(
            "SELECT id, student_id, job_id, hr_contact_id, company, role_title, channel FROM applications WHERE student_id = ?"
          )
          .all(studentId)
      : db
          .prepare(
            "SELECT id, student_id, job_id, hr_contact_id, company, role_title, channel FROM applications"
          )
          .all()
  ) as Array<Record<string, unknown>>;

  const updateStmt = db.prepare(
    `UPDATE applications
     SET cover_letter = ?,
         email_subject = ?,
         matched_skills_json = ?,
         match_score = CASE WHEN match_score < ? THEN ? ELSE match_score END,
         updated_at = datetime('now')
     WHERE id = ?`
  );

  let applicationsUpdated = 0;
  let resumeEnrichedCount = 0;
  let linkedinEnrichedCount = 0;

  db.exec("BEGIN TRANSACTION;");
  try {
    for (const app of appRows) {
      const uid = Number(app.student_id);
      const profile = preparedProfiles.get(uid);
      if (!profile) continue;

      const jobId = app.job_id ? Number(app.job_id) : null;
      const hrId = app.hr_contact_id ? Number(app.hr_contact_id) : null;
      const job = jobId ? jobMap.get(jobId) : undefined;
      const hr = hrId ? hrMap.get(hrId) : undefined;

      const target: CoverLetterTargetContext = job
        ? {
            company: job.company || String(app.company || ""),
            roleTitle: job.title || String(app.role_title || ""),
            jobDescription: job.description,
            jobTags: job.tags,
            location: job.location,
            channel: String(app.channel || job.source),
          }
        : hr
          ? {
              company: hr.company || String(app.company || ""),
              roleTitle: String(
                app.role_title ||
                  profile.target_roles?.[0] ||
                  profile.current_designation ||
                  profile.headline?.split("|")[0]?.trim() ||
                  "Software Engineer"
              ),
              companyType: hr.company_type,
              hrNotes: `${hr.notes} ${hr.source_file}`.trim(),
              location: hr.location,
              channel: String(app.channel || "hr_email"),
            }
          : {
              company: String(app.company || "Hiring Company"),
              roleTitle: String(
                app.role_title ||
                  profile.target_roles?.[0] ||
                  profile.current_designation ||
                  "Software Engineer"
              ),
              channel: String(app.channel || "external_ats"),
            };

      const generated = generateTailoredCoverLetter(profile, target, "executive");
      const computedScore = Math.min(
        98,
        Math.max(
          52,
          50 + generated.jdMatchedTech.length * 10 + Math.min(20, generated.relevantTech.length * 3)
        )
      );

      updateStmt.run(
        generated.body,
        generated.subject,
        JSON.stringify(generated.relevantTech),
        computedScore,
        computedScore,
        Number(app.id)
      );

      applicationsUpdated++;
      if (generated.sourcesUsed.resumeUsed) resumeEnrichedCount++;
      if (generated.sourcesUsed.linkedinUsed) linkedinEnrichedCount++;
    }
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }

  return {
    studentsProcessed: preparedProfiles.size,
    applicationsUpdated,
    resumeEnrichedCount,
    linkedinEnrichedCount,
    durationMs: Date.now() - startedAt,
  };
}
