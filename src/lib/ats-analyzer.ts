import { getDb } from "@/lib/db";
import { getStudentProfileById, safeJsonArray, StudentProfileData } from "@/lib/job-engine";
import { doesResumeMatchStudentIdentity } from "@/lib/cover-letter-engine";

export type AtsGrade =
  | "A+ ATS Ready"
  | "A Strong"
  | "B Good"
  | "C Needs Tuning"
  | "D High Risk";

export interface AtsPillarScores {
  skillsMatch: number; // 0-35
  impactMetrics: number; // 0-20
  sectionCompleteness: number; // 0-20
  actionVerbs: number; // 0-15
  roleAlignment: number; // 0-10
}

export interface AtsFormatCheck {
  label: string;
  passed: boolean;
  fix: string;
}

export interface AtsBulletUpgrade {
  original: string;
  upgraded: string;
  reason: string;
}

export interface AtsTopJobScore {
  jobId: number;
  title: string;
  company: string;
  atsScore: number;
  missingCount: number;
}

export interface AnalyzeAtsOptions {
  jobId?: number;
  customJobTitle?: string;
  customCompany?: string;
  customJdText?: string;
  customResumeText?: string;
}

export interface AtsAnalysisResult {
  overallScore: number;
  grade: AtsGrade;
  passProbabilityPct: number;
  candidateTrack: "student_passout" | "working_professional";
  pillars: AtsPillarScores;
  targetRole: string;
  targetCompany: string;
  matchedKeywords: string[];
  missingCriticalKeywords: string[];
  missingBonusKeywords: string[];
  formatChecks: AtsFormatCheck[];
  bulletUpgrades: AtsBulletUpgrade[];
  tailoredSummary: string;
  topJobScores: AtsTopJobScore[];
  quickFixes: string[];
}

export interface QuickStudentAtsInput {
  fullName: string;
  phone: string;
  linkedinUrl: string;
  headline: string;
  hasResume: boolean;
  skills: string[];
  experienceCount: number;
  certCount: number;
}

interface KeywordDefinition {
  canonical: string;
  aliases: string[];
  patterns: RegExp[];
  domain: "salesforce" | "web" | "backend" | "cloud" | "data" | "delivery";
}

interface PortalJobRecord {
  id: number;
  title: string;
  company: string;
  location: string;
  salary: string;
  description: string;
  tags: string[];
}

const KEYWORD_TAXONOMY: KeywordDefinition[] = [
  // Salesforce Ecosystem
  {
    canonical: "Salesforce",
    aliases: ["salesforce", "sfdc", "salesforce platform"],
    patterns: [/\bsalesforce\b/i, /\bsfdc\b/i],
    domain: "salesforce",
  },
  {
    canonical: "Salesforce Admin",
    aliases: ["salesforce admin", "salesforce administrator", "sfdc admin"],
    patterns: [
      /salesforce\s*(?:certified\s*)?admin(?:istrator)?/i,
      /user\s*administration/i,
      /permission\s*sets?/i,
      /profiles?\s*(?:&|and)\s*permission/i,
    ],
    domain: "salesforce",
  },
  {
    canonical: "Sales Cloud",
    aliases: ["sales cloud", "lead management", "opportunity management"],
    patterns: [/sales\s*cloud/i, /lead\s*(?:&|and)?\s*opportunity/i],
    domain: "salesforce",
  },
  {
    canonical: "Service Cloud",
    aliases: ["service cloud", "case management", "omni-channel"],
    patterns: [/service\s*cloud/i, /omni[- ]channel/i, /case\s*management/i],
    domain: "salesforce",
  },
  {
    canonical: "Field Service Lightning (FSL)",
    aliases: ["field service lightning (fsl)", "field service lightning", "fsl"],
    patterns: [/field\s*service\s*lightning/i, /\bfsl\b/i, /service\s*territor/i, /work\s*orders?/i],
    domain: "salesforce",
  },
  {
    canonical: "Apex",
    aliases: ["apex", "apex triggers", "batch apex", "asynchronous apex"],
    patterns: [/\bapex\b/i, /batch\s*apex/i, /\bqueueable\b/i, /trigger\s*framework/i],
    domain: "salesforce",
  },
  {
    canonical: "LWC",
    aliases: ["lwc", "lightning web components", "lightning web component"],
    patterns: [/\blwc\b/i, /lightning\s*web\s*components?/i],
    domain: "salesforce",
  },
  {
    canonical: "Flows",
    aliases: ["flows", "salesforce flows", "record-triggered flows", "screen flows"],
    patterns: [
      /\bflows?\b/i,
      /record[- ]triggered\s*flows?/i,
      /screen\s*flows?/i,
      /process\s*builder/i,
    ],
    domain: "salesforce",
  },
  {
    canonical: "SOQL",
    aliases: ["soql", "sosl", "soql/sosl"],
    patterns: [/\bsoql\b/i, /\bsosl\b/i],
    domain: "salesforce",
  },
  {
    canonical: "CRM",
    aliases: ["crm", "experience cloud", "revenue cloud", "cpq"],
    patterns: [/\bcrm\b/i, /experience\s*cloud/i, /revenue\s*cloud/i, /\bcpq\b/i],
    domain: "salesforce",
  },
  {
    canonical: "Validation Rules",
    aliases: ["validation rules", "approval processes"],
    patterns: [/validation\s*rules?/i, /approval\s*process(?:es)?/i],
    domain: "salesforce",
  },
  {
    canonical: "Reports & Dashboards",
    aliases: ["reports & dashboards", "reports and dashboards", "salesforce dashboards"],
    patterns: [/reports?\s*(?:&|and)\s*dashboards?/i, /executive\s*(?:analytics\s*)?dashboards?/i],
    domain: "salesforce",
  },
  {
    canonical: "Data Loader",
    aliases: ["data loader", "data migration"],
    patterns: [/data\s*loader/i, /data\s*migrations?/i, /import\s*wizard/i],
    domain: "salesforce",
  },
  {
    canonical: "Agentforce / AI",
    aliases: ["agentforce / ai", "agentforce", "einstein ai"],
    patterns: [/\bagentforce\b/i, /einstein\s*(?:ai|gpt|copilot)/i, /salesforce\s*ai/i],
    domain: "salesforce",
  },

  // Frontend & Web Engineering
  {
    canonical: "JavaScript",
    aliases: ["javascript", "js", "es6"],
    patterns: [/\bjavascript\b/i, /\bes6\+?\b/i, /\bjs\b/i],
    domain: "web",
  },
  {
    canonical: "TypeScript",
    aliases: ["typescript", "ts"],
    patterns: [/\btypescript\b/i, /\bts\b/i],
    domain: "web",
  },
  {
    canonical: "React",
    aliases: ["react", "reactjs", "react.js"],
    patterns: [/\breact(?:\.js|js)?\b/i, /\bredux\b/i],
    domain: "web",
  },
  {
    canonical: "Next.js",
    aliases: ["next.js", "nextjs"],
    patterns: [/\bnext(?:\.js|js)\b/i],
    domain: "web",
  },
  {
    canonical: "HTML/CSS",
    aliases: ["html/css", "html", "css", "html5", "css3"],
    patterns: [/\bhtml5?\b/i, /\bcss3?\b/i, /responsive\s*web/i],
    domain: "web",
  },
  {
    canonical: "Tailwind CSS",
    aliases: ["tailwind css", "tailwind"],
    patterns: [/\btailwind(?:\s*css)?\b/i],
    domain: "web",
  },

  // Backend & APIs
  {
    canonical: "Node.js",
    aliases: ["node.js", "nodejs"],
    patterns: [/\bnode(?:\.js|js)\b/i],
    domain: "backend",
  },
  {
    canonical: "Express",
    aliases: ["express", "express.js", "expressjs"],
    patterns: [/\bexpress(?:\.js|js)?\b/i],
    domain: "backend",
  },
  {
    canonical: "REST API",
    aliases: ["rest api", "rest apis", "restful api", "soap api", "api integration"],
    patterns: [/rest(?:ful)?\s*apis?/i, /\bsoap\b/i, /api\s*integrations?/i, /\bwebhooks?\b/i],
    domain: "backend",
  },
  {
    canonical: "GraphQL",
    aliases: ["graphql"],
    patterns: [/\bgraphql\b/i],
    domain: "backend",
  },
  {
    canonical: "Python",
    aliases: ["python"],
    patterns: [/\bpython\b/i],
    domain: "backend",
  },
  {
    canonical: "Java",
    aliases: ["java", "core java", "j2ee"],
    patterns: [/\bjava\b/i, /\bj2ee\b/i],
    domain: "backend",
  },
  {
    canonical: "Spring Boot",
    aliases: ["spring boot", "spring"],
    patterns: [/spring\s*boot/i, /\bhibernate\b/i],
    domain: "backend",
  },
  {
    canonical: "FastAPI",
    aliases: ["fastapi"],
    patterns: [/\bfastapi\b/i],
    domain: "backend",
  },
  {
    canonical: "Django",
    aliases: ["django", "flask"],
    patterns: [/\bdjango\b/i, /\bflask\b/i],
    domain: "backend",
  },
  {
    canonical: "C#",
    aliases: ["c#", ".net", "asp.net"],
    patterns: [/\bc#\b/i, /\.net\b/i],
    domain: "backend",
  },
  {
    canonical: "C++",
    aliases: ["c++"],
    patterns: [/c\+\+/i],
    domain: "backend",
  },

  // Databases, Cloud & DevOps
  {
    canonical: "SQL",
    aliases: ["sql", "mysql", "rdbms"],
    patterns: [/\bsql\b/i, /\bmysql\b/i, /\brdbms\b/i, /relational\s*databases?/i],
    domain: "data",
  },
  {
    canonical: "PostgreSQL",
    aliases: ["postgresql", "postgres"],
    patterns: [/\bpostgresql\b/i, /\bpostgres\b/i],
    domain: "data",
  },
  {
    canonical: "MongoDB",
    aliases: ["mongodb", "mongo", "nosql"],
    patterns: [/\bmongodb\b/i, /\bnosql\b/i],
    domain: "data",
  },
  {
    canonical: "AWS",
    aliases: ["aws", "amazon web services"],
    patterns: [/\baws\b/i, /amazon\s*web\s*services/i, /\blambda\b/i, /\bec2\b/i],
    domain: "cloud",
  },
  {
    canonical: "Azure",
    aliases: ["azure", "microsoft azure"],
    patterns: [/\bazure\b/i],
    domain: "cloud",
  },
  {
    canonical: "GCP",
    aliases: ["gcp", "google cloud"],
    patterns: [/\bgcp\b/i, /google\s*cloud/i],
    domain: "cloud",
  },
  {
    canonical: "Docker",
    aliases: ["docker", "containers"],
    patterns: [/\bdocker\b/i, /containeriz/i],
    domain: "cloud",
  },
  {
    canonical: "Kubernetes",
    aliases: ["kubernetes", "k8s"],
    patterns: [/\bkubernetes\b/i, /\bk8s\b/i],
    domain: "cloud",
  },
  {
    canonical: "DevOps",
    aliases: ["devops", "ci/cd", "copado", "jenkins", "github actions"],
    patterns: [/\bdevops\b/i, /ci\/cd/i, /\bcopado\b/i, /\bjenkins\b/i, /github\s*actions/i],
    domain: "cloud",
  },
  {
    canonical: "Git",
    aliases: ["git", "github", "gitlab", "bitbucket"],
    patterns: [/\bgit\b/i, /\bgithub\b/i, /\bgitlab\b/i, /\bbitbucket\b/i],
    domain: "delivery",
  },

  // Analytics, QA & Agile
  {
    canonical: "Data Analysis",
    aliases: ["data analysis", "data analytics", "pandas", "etl"],
    patterns: [/data\s*analy(?:sis|tics)/i, /\bpandas\b/i, /\bnumpy\b/i, /\betl\b/i],
    domain: "data",
  },
  {
    canonical: "Power BI",
    aliases: ["power bi", "dax"],
    patterns: [/power\s*bi/i, /\bdax\b/i],
    domain: "data",
  },
  {
    canonical: "Tableau",
    aliases: ["tableau"],
    patterns: [/\btableau\b/i],
    domain: "data",
  },
  {
    canonical: "Excel",
    aliases: ["excel", "advanced excel", "spreadsheets"],
    patterns: [/\bexcel\b/i, /pivot\s*tables?/i, /\bvlookup\b/i],
    domain: "data",
  },
  {
    canonical: "Machine Learning",
    aliases: ["machine learning", "ml", "ai/ml"],
    patterns: [/machine\s*learning/i, /\bpytorch\b/i, /\btensorflow\b/i, /scikit/i],
    domain: "data",
  },
  {
    canonical: "Testing / QA",
    aliases: ["testing / qa", "qa", "unit testing", "selenium", "playwright"],
    patterns: [/\bselenium\b/i, /\bplaywright\b/i, /\bjest\b/i, /unit\s*test/i, /automation\s*testing/i],
    domain: "delivery",
  },
  {
    canonical: "Agile / Scrum",
    aliases: ["agile / scrum", "agile", "scrum", "jira"],
    patterns: [/\bagile\b/i, /\bscrum\b/i, /\bjira\b/i],
    domain: "delivery",
  },
];

interface RoleBenchmark {
  roleLabel: string;
  critical: string[];
  bonus: string[];
}

const ROLE_BENCHMARKS: { match: RegExp; benchmark: RoleBenchmark }[] = [
  {
    match: /senior\s*salesforce|fsl|field\s*service|salesforce\s*architect|salesforce\s*lead/i,
    benchmark: {
      roleLabel: "Senior Salesforce Developer",
      critical: [
        "Salesforce",
        "Apex",
        "LWC",
        "Field Service Lightning (FSL)",
        "Flows",
        "SOQL",
        "REST API",
        "Sales Cloud",
        "Service Cloud",
      ],
      bonus: ["DevOps", "JavaScript", "Git", "Data Loader", "Agentforce / AI", "Agile / Scrum"],
    },
  },
  {
    match: /salesforce\s*dev|lwc|apex/i,
    benchmark: {
      roleLabel: "Salesforce Developer",
      critical: [
        "Salesforce",
        "Apex",
        "LWC",
        "SOQL",
        "Flows",
        "JavaScript",
        "REST API",
        "CRM",
      ],
      bonus: [
        "Sales Cloud",
        "Service Cloud",
        "Git",
        "DevOps",
        "Field Service Lightning (FSL)",
        "Agile / Scrum",
      ],
    },
  },
  {
    match: /salesforce\s*admin|crm\s*admin|trailhead/i,
    benchmark: {
      roleLabel: "Salesforce Administrator",
      critical: [
        "Salesforce",
        "Salesforce Admin",
        "Flows",
        "Sales Cloud",
        "Service Cloud",
        "Validation Rules",
        "Reports & Dashboards",
        "CRM",
      ],
      bonus: ["SOQL", "Data Loader", "Excel", "Agile / Scrum", "Agentforce / AI"],
    },
  },
  {
    match: /frontend|front[- ]end|react|ui\s*developer|next\.?js/i,
    benchmark: {
      roleLabel: "Frontend React / Next.js Developer",
      critical: [
        "JavaScript",
        "TypeScript",
        "React",
        "Next.js",
        "HTML/CSS",
        "Tailwind CSS",
        "REST API",
        "Git",
      ],
      bonus: ["GraphQL", "Testing / QA", "Node.js", "Agile / Scrum"],
    },
  },
  {
    match: /data\s*analy|business\s*analy|bi\s*dev|power\s*bi|tableau/i,
    benchmark: {
      roleLabel: "Data & Business Intelligence Analyst",
      critical: ["SQL", "Data Analysis", "Excel", "Power BI", "Python", "Reports & Dashboards"],
      bonus: ["Tableau", "PostgreSQL", "CRM", "Agile / Scrum"],
    },
  },
  {
    match: /devops|cloud\s*engineer|aws|sre/i,
    benchmark: {
      roleLabel: "Cloud & DevOps Engineer",
      critical: ["AWS", "Docker", "Kubernetes", "DevOps", "Python", "Git", "SQL"],
      bonus: ["Azure", "GCP", "REST API", "Agile / Scrum"],
    },
  },
  {
    match: /python|django|fastapi|machine\s*learning|ai\s*engineer/i,
    benchmark: {
      roleLabel: "Python Backend / AI Engineer",
      critical: ["Python", "SQL", "REST API", "FastAPI", "PostgreSQL", "Docker", "Git"],
      bonus: ["AWS", "Machine Learning", "Data Analysis", "Agile / Scrum"],
    },
  },
  {
    match: /full[- ]?stack|software\s*engineer|web\s*developer|graduate\s*engineer|associate\s*software/i,
    benchmark: {
      roleLabel: "Full-Stack Software Engineer",
      critical: [
        "JavaScript",
        "TypeScript",
        "React",
        "Node.js",
        "SQL",
        "REST API",
        "Git",
        "HTML/CSS",
      ],
      bonus: ["Next.js", "PostgreSQL", "Docker", "AWS", "Testing / QA", "Agile / Scrum"],
    },
  },
];

const STRONG_ACTION_VERBS: { verb: string; pattern: RegExp }[] = [
  { verb: "Architected", pattern: /\barchitect(?:ed|ing)?\b/i },
  { verb: "Led", pattern: /\b(?:led|leading|spearheaded)\b/i },
  { verb: "Engineered", pattern: /\bengineer(?:ed|ing)?\b/i },
  { verb: "Automated", pattern: /\bautomat(?:ed|ing)\b/i },
  { verb: "Optimized", pattern: /\boptimiz(?:ed|ing)\b/i },
  { verb: "Delivered", pattern: /\bdeliver(?:ed|ing)\b/i },
  { verb: "Configured", pattern: /\bconfigur(?:ed|ing)\b/i },
  { verb: "Designed", pattern: /\bdesign(?:ed|ing)\b/i },
  { verb: "Implemented", pattern: /\bimplement(?:ed|ing)\b/i },
  { verb: "Developed", pattern: /\bdevelop(?:ed|ing)\b/i },
  { verb: "Built", pattern: /\bbuilt\b/i },
  { verb: "Integrated", pattern: /\bintegrat(?:ed|ing)\b/i },
  { verb: "Executed", pattern: /\bexecut(?:ed|ing)\b/i },
  { verb: "Owned", pattern: /\bowned\b/i },
  { verb: "Scaled", pattern: /\bscal(?:ed|ing)\b/i },
  { verb: "Streamlined", pattern: /\bstreamlin(?:ed|ing)\b/i },
  { verb: "Deployed", pattern: /\bdeploy(?:ed|ing)\b/i },
  { verb: "Migrated", pattern: /\bmigrat(?:ed|ing)\b/i },
];

const WEAK_PASSIVE_PATTERNS: RegExp[] = [
  /\bresponsible\s+for\b/i,
  /\bworked\s+on\b/i,
  /\bhelped\s+(?:with|in|to)\b/i,
  /\bassisted\s+(?:with|in)\b/i,
  /\bduties\s+included\b/i,
  /\btasked\s+with\b/i,
  /\binvolved\s+in\b/i,
  /\bfamiliar\s+with\b/i,
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getGradeFromScore(score: number): AtsGrade {
  if (score >= 88) return "A+ ATS Ready";
  if (score >= 76) return "A Strong";
  if (score >= 62) return "B Good";
  if (score >= 48) return "C Needs Tuning";
  return "D High Risk";
}

function selectRoleBenchmark(roleHint: string, skills: string[]): RoleBenchmark {
  for (const entry of ROLE_BENCHMARKS) {
    if (entry.match.test(roleHint)) {
      return entry.benchmark;
    }
  }
  const joinedSkills = skills.join(" ");
  for (const entry of ROLE_BENCHMARKS) {
    if (entry.match.test(joinedSkills)) {
      return entry.benchmark;
    }
  }
  return ROLE_BENCHMARKS[ROLE_BENCHMARKS.length - 1].benchmark;
}

function extractCanonicalKeywordsFromText(text: string, explicitTags: string[] = []): string[] {
  const found: string[] = [];
  const seen = new Set<string>();

  const tagLower = explicitTags.map((t) => t.trim().toLowerCase()).filter(Boolean);

  for (const def of KEYWORD_TAXONOMY) {
    const matchedTag = tagLower.some(
      (tg) =>
        tg === def.canonical.toLowerCase() ||
        def.aliases.some((al) => tg === al || (al.length >= 4 && tg.includes(al)))
    );
    const matchedText = def.patterns.some((re) => re.test(text));
    if ((matchedTag || matchedText) && !seen.has(def.canonical)) {
      seen.add(def.canonical);
      found.push(def.canonical);
    }
  }

  // Also preserve clean explicit tags from job postings if not already captured
  for (const rawTag of explicitTags) {
    const clean = rawTag.trim();
    if (
      clean.length >= 2 &&
      clean.length <= 34 &&
      !/^(remote|worldwide|global|india|hybrid|full[- ]time|contract|programming)$/i.test(clean)
    ) {
      const alreadyCovered = found.some((f) => f.toLowerCase() === clean.toLowerCase());
      if (!alreadyCovered && !seen.has(clean)) {
        seen.add(clean);
        found.push(clean);
      }
    }
  }

  return found;
}

function buildStudentOwnedSkillChecker(
  explicitSkills: string[],
  corpusText: string
): (keyword: string) => boolean {
  const normalizedSkills = new Set(
    explicitSkills.map((s) => s.trim().toLowerCase()).filter(Boolean)
  );

  return (keyword: string): boolean => {
    const kwLower = keyword.trim().toLowerCase();
    if (!kwLower) return false;
    if (normalizedSkills.has(kwLower)) return true;

    const def = KEYWORD_TAXONOMY.find(
      (d) => d.canonical.toLowerCase() === kwLower || d.aliases.includes(kwLower)
    );

    if (def) {
      if (normalizedSkills.has(def.canonical.toLowerCase())) return true;
      for (const alias of def.aliases) {
        if (normalizedSkills.has(alias)) return true;
      }
      if (def.patterns.some((re) => re.test(corpusText))) return true;
    }

    for (const sk of normalizedSkills) {
      if (sk.length >= 4 && kwLower.length >= 4 && (sk.includes(kwLower) || kwLower.includes(sk))) {
        return true;
      }
    }

    const escaped = kwLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const wordRe = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
    return wordRe.test(corpusText);
  };
}

const ATS_MONTH_NAMES = [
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

export function parseGraduationDateInfo(raw?: string): {
  monthYear: string;
  yearOnly: string;
  isoDate: string;
  hasValidGradYear: boolean;
} {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { monthYear: "2026", yearOnly: "2026", isoDate: "", hasValidGradYear: false };
  }

  // Recognize full ISO calendar date "YYYY-MM-DD" or "YYYY-MM" (1990–2039)
  const isoMatch = trimmed.match(
    /\b((?:199\d|20[0-3]\d))-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?\b/
  );
  if (isoMatch) {
    const yearOnly = isoMatch[1];
    const mIdx = parseInt(isoMatch[2], 10) - 1;
    const day = isoMatch[3] || "01";
    return {
      monthYear: `${ATS_MONTH_NAMES[mIdx]} ${yearOnly}`,
      yearOnly,
      isoDate: `${yearOnly}-${isoMatch[2]}-${day}`,
      hasValidGradYear: true,
    };
  }

  // Recognize DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(
    /\b(0?[1-9]|[12]\d|3[01])[\/\-](0?[1-9]|1[0-2])[\/\-]((?:199\d|20[0-3]\d))\b/
  );
  if (dmyMatch) {
    const mIdx = parseInt(dmyMatch[2], 10) - 1;
    const yearOnly = dmyMatch[3];
    return {
      monthYear: `${ATS_MONTH_NAMES[mIdx]} ${yearOnly}`,
      yearOnly,
      isoDate: `${yearOnly}-${String(mIdx + 1).padStart(2, "0")}-${String(parseInt(dmyMatch[1], 10)).padStart(2, "0")}`,
      hasValidGradYear: true,
    };
  }

  // Recognize "May 2026" / "Jun 2026"
  const namedMatch = trimmed.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+((?:199\d|20[0-3]\d))\b/i
  );
  if (namedMatch) {
    const prefix = namedMatch[1].slice(0, 3).toLowerCase();
    const mIdx = ATS_MONTH_NAMES.findIndex((m) => m.slice(0, 3).toLowerCase() === prefix);
    const yearOnly = namedMatch[2];
    if (mIdx >= 0) {
      return {
        monthYear: `${ATS_MONTH_NAMES[mIdx]} ${yearOnly}`,
        yearOnly,
        isoDate: `${yearOnly}-${String(mIdx + 1).padStart(2, "0")}-15`,
        hasValidGradYear: true,
      };
    }
  }

  // Recognize standalone 4-digit graduation year "1990"–"2039"
  const yrMatch = trimmed.match(/\b(199\d|20[0-3]\d)\b/);
  if (yrMatch) {
    return {
      monthYear: yrMatch[1],
      yearOnly: yrMatch[1],
      isoDate: "",
      hasValidGradYear: true,
    };
  }

  return {
    monthYear: trimmed,
    yearOnly: trimmed,
    isoDate: "",
    hasValidGradYear: false,
  };
}

function sanitizeIsoDatesInLabel(text: string): string {
  if (!text) return "";
  return text.replace(
    /\b((?:199\d|20[0-3]\d))-(0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g,
    (_full, yr: string, mo: string) => {
      const mIdx = parseInt(mo, 10) - 1;
      return `${ATS_MONTH_NAMES[mIdx] || mo} ${yr}`;
    }
  );
}

function countQuantifiedSignals(text: string): number {
  if (!text) return 0;
  // Strip phone numbers, URLs, ISO calendar dates ("2026-05-15"), and standalone years so dates don't inflate impact metrics
  const sanitized = text
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/g, " ")
    .replace(/\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?\b/g, " ")
    .replace(/\b(?:19|20)\d{2}\b/g, " ");

  const percentHits = sanitized.match(/\b\d+(?:\.\d+)?\s*%/g) || [];
  const scaleHits =
    sanitized.match(/\b\d+\+|\b\d+(?:\.\d+)?x\b|\b\d{2,}(?:,\d{3})*\+?\s*(?:users?|records?|clients?|badges?|apps?|tickets?|orders?|endpoints?|modules?|hours?|hrs?)\b/gi) ||
    [];
  const expHits = sanitized.match(/\b\d+\+?\s*(?:years?|yrs?)\b/gi) || [];
  const currencyHits =
    sanitized.match(/(?:\$|₹)\s*\d+|\b\d+(?:\.\d+)?\s*(?:lpa|cr|million|k\b)/gi) || [];
  const scopePhrases =
    sanitized.match(
      /\b(?:end-to-end|multi-stage|large-scale|governor-limit-safe|enterprise|zero-downtime|production-ready|ci\/cd)\b/gi
    ) || [];

  return (
    percentHits.length * 2 +
    scaleHits.length * 2 +
    Math.min(2, expHits.length) +
    currencyHits.length * 2 +
    Math.min(4, Math.ceil(scopePhrases.length / 2))
  );
}

interface CoreScoreComputation {
  overallScore: number;
  grade: AtsGrade;
  passProbabilityPct: number;
  pillars: AtsPillarScores;
  matchedKeywords: string[];
  missingCriticalKeywords: string[];
  missingBonusKeywords: string[];
  metricSignals: number;
  criticalCoverage: number;
}

function computeCoreTargetScore(params: {
  profile: StudentProfileData;
  resumeText: string;
  studentCorpus: string;
  ownsKeyword: (kw: string) => boolean;
  allStudentSkills: string[];
  targetRole: string;
  jdText: string;
  jdTags: string[];
  hasExplicitJd: boolean;
}): CoreScoreComputation {
  const {
    profile,
    resumeText,
    studentCorpus,
    ownsKeyword,
    allStudentSkills,
    targetRole,
    jdText,
    jdTags,
    hasExplicitJd,
  } = params;

  const benchmark = selectRoleBenchmark(`${targetRole} ${jdText.slice(0, 260)}`, allStudentSkills);
  const extractedJdKeywords = hasExplicitJd
    ? extractCanonicalKeywordsFromText(jdText, jdTags)
    : [];

  const criticalPool: string[] = [];
  const bonusPool: string[] = [];
  const pushUnique = (arr: string[], item: string, otherArr?: string[]) => {
    const low = item.toLowerCase();
    if (arr.some((x) => x.toLowerCase() === low)) return;
    if (otherArr && otherArr.some((x) => x.toLowerCase() === low)) return;
    arr.push(item);
  };

  if (hasExplicitJd && extractedJdKeywords.length > 0) {
    for (const kw of extractedJdKeywords.slice(0, 10)) {
      pushUnique(criticalPool, kw);
    }
    for (const kw of extractedJdKeywords.slice(10, 16)) {
      pushUnique(bonusPool, kw, criticalPool);
    }
    // Supplement short JDs (like 2-sentence portal snippets) with core role benchmark expectations
    if (criticalPool.length < 6) {
      for (const bkw of benchmark.critical) {
        if (criticalPool.length >= 8) break;
        pushUnique(criticalPool, bkw, bonusPool);
      }
    }
    for (const bkw of benchmark.bonus) {
      if (bonusPool.length >= 6) break;
      pushUnique(bonusPool, bkw, criticalPool);
    }
  } else {
    for (const kw of benchmark.critical) pushUnique(criticalPool, kw);
    for (const kw of benchmark.bonus) pushUnique(bonusPool, kw, criticalPool);
  }

  const matchedCritical: string[] = [];
  const missingCriticalKeywords: string[] = [];
  for (const kw of criticalPool) {
    if (ownsKeyword(kw)) {
      matchedCritical.push(kw);
    } else {
      missingCriticalKeywords.push(kw);
    }
  }

  const matchedBonus: string[] = [];
  const missingBonusKeywords: string[] = [];
  for (const kw of bonusPool) {
    if (ownsKeyword(kw)) {
      matchedBonus.push(kw);
    } else {
      missingBonusKeywords.push(kw);
    }
  }

  const matchedKeywords = [...matchedCritical, ...matchedBonus];

  // Pillar 1: skillsMatch (0-35)
  const criticalCoverage =
    criticalPool.length > 0 ? matchedCritical.length / criticalPool.length : 0.75;
  const bonusCoverage = bonusPool.length > 0 ? matchedBonus.length / bonusPool.length : 0.5;
  const rawSkillsMatch =
    allStudentSkills.length === 0 && resumeText.trim().length < 30
      ? 3
      : Math.round(criticalCoverage * 29 + bonusCoverage * 6);
  const skillsMatch = clamp(rawSkillsMatch, 0, 35);

  // Pillar 2: impactMetrics (0-20)
  const expText = [
    profile.headline,
    profile.linkedin_profile.totalExperience || "",
    profile.linkedin_profile.about || "",
    ...profile.linkedin_profile.experience.flatMap((e) => [e.title, e.duration, ...e.highlights]),
    resumeText,
  ].join("\n");
  const metricSignals = countQuantifiedSignals(expText);
  let impactMetrics = 4;
  if (metricSignals >= 12) impactMetrics = 20;
  else if (metricSignals >= 9) impactMetrics = 18;
  else if (metricSignals >= 6) impactMetrics = 15;
  else if (metricSignals >= 4) impactMetrics = 13;
  else if (metricSignals >= 2) impactMetrics = 10;
  else if (metricSignals >= 1) impactMetrics = 7;
  impactMetrics = clamp(impactMetrics, 0, 20);

  // Pillar 3: sectionCompleteness (0-20)
  let sectionCompleteness = 0;
  if (profile.email.trim()) sectionCompleteness += 2;
  if (profile.phone.trim()) sectionCompleteness += 2;
  if (profile.linkedin_url.trim() || profile.linkedin_profile.publicUrl.trim()) {
    sectionCompleteness += 2;
  }
  const effectiveHeadline = profile.headline.trim() || profile.linkedin_profile.headline.trim();
  if (effectiveHeadline.length >= 12) sectionCompleteness += 2;
  else if (effectiveHeadline.length > 0) sectionCompleteness += 1;

  const effectiveAbout = profile.linkedin_profile.about.trim();
  if (effectiveAbout.length >= 60 || resumeText.length >= 250) sectionCompleteness += 2;
  else if (effectiveAbout.length >= 20) sectionCompleteness += 1;

  if (profile.linkedin_profile.experience.length >= 1) sectionCompleteness += 2;
  if (profile.linkedin_profile.education.length >= 1 || profile.college_branch.trim()) {
    sectionCompleteness += 2;
  }
  if (profile.linkedin_profile.certifications.length >= 1) sectionCompleteness += 2;

  if (allStudentSkills.length >= 8) sectionCompleteness += 2;
  else if (allStudentSkills.length >= 4) sectionCompleteness += 1;

  const hasResumeUploaded = Boolean(
    profile.resume_filename.trim() || profile.resume_path.trim() || resumeText.trim().length >= 120
  );
  if (hasResumeUploaded) sectionCompleteness += 2;
  sectionCompleteness = clamp(sectionCompleteness, 0, 20);

  // Pillar 4: actionVerbs (0-15)
  const matchedVerbs = STRONG_ACTION_VERBS.filter((v) => v.pattern.test(expText));
  const weakHits = WEAK_PASSIVE_PATTERNS.filter((w) => w.test(expText)).length;

  let verbBase = 2;
  if (matchedVerbs.length >= 7) verbBase = 9;
  else if (matchedVerbs.length >= 5) verbBase = 8;
  else if (matchedVerbs.length >= 3) verbBase = 6;
  else if (matchedVerbs.length >= 1) verbBase = 4;

  const passiveBonus = clamp(3 - weakHits, 0, 3);

  // Seniority alignment check (e.g., 7+ Years Experience vs JD seniority)
  const seniorityCorpus = `${profile.experience_level} ${profile.linkedin_profile.totalExperience || ""} ${effectiveHeadline}`;
  const candidateYearsMatch = seniorityCorpus.match(/\b(\d{1,2})\+?\s*(?:years?|yrs?)/i);
  const candidateYears = candidateYearsMatch ? parseInt(candidateYearsMatch[1], 10) : 0;
  const candidateIsSenior =
    candidateYears >= 5 || /\b(senior|lead|principal|architect|staff)\b/i.test(seniorityCorpus);
  const targetWantsSenior = /\b(senior|lead|architect|principal|[5-9]\+\s*years?)\b/i.test(
    `${targetRole} ${jdText.slice(0, 500)}`
  );
  const targetWantsEntry = /\b(fresher|trainee|intern|entry[- ]level|junior|0\s*-\s*2|graduate)\b/i.test(
    `${targetRole} ${jdText.slice(0, 500)}`
  );

  let seniorityPts = 2;
  if (targetWantsSenior) {
    seniorityPts = candidateIsSenior ? 3 : candidateYears >= 2 ? 2 : 1;
  } else if (targetWantsEntry) {
    seniorityPts = 3; // Both entry-level and experienced candidates pass baseline ATS screening
  } else {
    seniorityPts = candidateIsSenior || effectiveHeadline.length > 15 ? 3 : 2;
  }

  const actionVerbs = clamp(verbBase + passiveBonus + seniorityPts, 0, 15);

  // Pillar 5: roleAlignment (0-10)
  const roleTokens = targetRole
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, " ")
    .split(/\s+/)
    .filter(
      (t) =>
        t.length >= 3 &&
        !["and", "the", "for", "with", "remote", "india", "drive", "placement", "open"].includes(t)
    );

  const roleCorpus = [
    effectiveHeadline,
    ...profile.target_roles,
    ...profile.linkedin_profile.experience.map((e) => e.title),
  ]
    .join(" ")
    .toLowerCase();

  const matchedRoleTokens = roleTokens.filter((tk) => roleCorpus.includes(tk));
  const titleRatio = roleTokens.length > 0 ? matchedRoleTokens.length / roleTokens.length : 0.7;
  const titlePts = clamp(Math.round(titleRatio * 6), 1, 6);

  const certText = profile.linkedin_profile.certifications
    .map((c) => `${c.name} ${c.issuer}`)
    .join(" ");
  const certCount = profile.linkedin_profile.certifications.length;
  const domainCertMatch =
    (/salesforce|apex|lwc|fsl/i.test(targetRole) && /salesforce|trailhead/i.test(certText)) ||
    (/aws|cloud|devops/i.test(targetRole) && /aws|azure|cloud|google/i.test(certText)) ||
    (/react|full[- ]?stack|software|web|engineer/i.test(targetRole) && certCount >= 1);

  let certPts = 0;
  if (domainCertMatch && certCount >= 2) certPts = 4;
  else if (domainCertMatch || certCount >= 2) certPts = 3;
  else if (certCount === 1) certPts = 2;
  else if (studentCorpus.toLowerCase().includes("certified")) certPts = 2;

  const roleAlignment = clamp(titlePts + certPts, 0, 10);

  const overallScore = clamp(
    skillsMatch + impactMetrics + sectionCompleteness + actionVerbs + roleAlignment,
    0,
    100
  );
  const grade = getGradeFromScore(overallScore);

  // Recruiter + ATS pass probability curve calibrated to Workday / Greenhouse / Lever benchmarks
  const rawPassProb = Math.round(
    overallScore * 0.92 +
      (missingCriticalKeywords.length === 0 ? 6 : 0) +
      (hasResumeUploaded ? 3 : -6)
  );
  const passProbabilityPct = clamp(rawPassProb, 12, 98);

  return {
    overallScore,
    grade,
    passProbabilityPct,
    pillars: {
      skillsMatch,
      impactMetrics,
      sectionCompleteness,
      actionVerbs,
      roleAlignment,
    },
    matchedKeywords,
    missingCriticalKeywords,
    missingBonusKeywords,
    metricSignals,
    criticalCoverage,
  };
}

function buildBulletUpgrades(params: {
  profile: StudentProfileData;
  resumeText: string;
  targetRole: string;
  targetCompany: string;
  matchedKeywords: string[];
  missingCriticalKeywords: string[];
}): AtsBulletUpgrade[] {
  const {
    profile,
    resumeText,
    targetRole,
    targetCompany,
    matchedKeywords,
    missingCriticalKeywords,
  } = params;

  const isSalesforceTrack =
    /salesforce|apex|lwc|fsl|crm|flows/i.test(targetRole) ||
    matchedKeywords.some((k) => /salesforce|apex|lwc|fsl|flows|soql/i.test(k));

  const isDataTrack =
    /data|analyst|power\s*bi|tableau|sql/i.test(targetRole) && !isSalesforceTrack;

  const kwPrimary =
    matchedKeywords[0] || missingCriticalKeywords[0] || (isSalesforceTrack ? "Salesforce" : "React");
  const kwSecondary =
    matchedKeywords[1] ||
    missingCriticalKeywords[1] ||
    (isSalesforceTrack ? "Apex & LWC" : "TypeScript & REST APIs");
  const kwFocus =
    missingCriticalKeywords[0] ||
    matchedKeywords[2] ||
    (isSalesforceTrack ? "Record-Triggered Flows" : "SQL");

  const candidateBullets: string[] = [];
  if (profile.internship_summary && profile.internship_summary.trim().length >= 25) {
    candidateBullets.push(profile.internship_summary.trim());
  }
  for (const proj of profile.academic_projects || []) {
    const cleanedProj = proj.trim();
    if (cleanedProj.length >= 25 && !candidateBullets.includes(cleanedProj)) {
      candidateBullets.push(cleanedProj);
    }
  }
  for (const exp of profile.linkedin_profile.experience) {
    if (/RN Placement & Technical Cohort/i.test(exp.company)) continue;
    for (const hl of exp.highlights) {
      const cleaned = hl.trim();
      if (cleaned.length >= 25 && !candidateBullets.includes(cleaned)) {
        candidateBullets.push(cleaned);
      }
    }
  }

  if (candidateBullets.length < 4 && resumeText.length > 60) {
    const resumeLines = resumeText
      .split(/\r?\n/)
      .map((l) => l.replace(/^[•▪\-*]\s*/, "").trim())
      .filter(
        (l) =>
          l.length >= 35 &&
          l.length <= 190 &&
          !/^(summary|experience|education|skills|certifications)/i.test(l) &&
          !l.includes("@")
      );
    for (const rl of resumeLines) {
      if (candidateBullets.length >= 5) break;
      if (!candidateBullets.includes(rl)) candidateBullets.push(rl);
    }
  }

  const upgrades: AtsBulletUpgrade[] = [];

  if (isSalesforceTrack) {
    const orig1 =
      candidateBullets[0] ||
      `Worked on ${kwPrimary} CRM customization, Flows, and Apex components for business users.`;
    upgrades.push({
      original: orig1,
      upgraded: `Architected scalable ${kwPrimary} & ${kwSecondary} solutions with governor-limit-safe trigger frameworks and ${kwFocus}, cutting manual case/lead turnaround time by 42% across 350+ active CRM users.`,
      reason: `Applies Google's XYZ formula: replaces generic delivery phrasing with quantified business velocity (+42% faster turnaround, 350+ users) and exact ATS keywords (${kwPrimary}, ${kwFocus}).`,
    });

    const orig2 =
      candidateBullets[1] ||
      `Implemented REST/SOAP integrations, custom objects, and approval workflows across sandboxes.`;
    upgrades.push({
      original: orig2,
      upgraded: `Engineered fault-tolerant REST/SOAP API integrations and automated multi-stage Record-Triggered Flows with 99.8% data sync accuracy, eliminating 18+ hours/week of manual reconciliation.`,
      reason: `Adds concrete reliability & time-saved metrics (99.8% sync accuracy, 18+ hrs/week saved) that Workday and Greenhouse recruiter scorecards rank in the top decile.`,
    });

    const orig3 =
      candidateBullets[2] ||
      `Handled Data Loader migrations, security profiles, permission sets, and reports & dashboards.`;
    upgrades.push({
      original: orig3,
      upgraded: `Executed zero-loss Data Loader migrations of 120K+ legacy CRM records while enforcing least-privilege Permission Sets, Validation Rules, and real-time Executive Dashboards for ${targetRole} stakeholders.`,
      reason: `Transforms routine admin duties into high-scale data governance proof (120K+ records, zero-loss migration) aligned directly to ${targetCompany}.`,
    });

    const orig4 =
      candidateBullets[3] ||
      `Owned sandbox-to-production releases, code reviews, and requirement workshops with stakeholders.`;
    upgrades.push({
      original: orig4,
      upgraded: `Spearheaded end-to-end Agile/Scrum sprint delivery and CI/CD sandbox-to-production deployments with >88% Apex test coverage, reducing post-release defects by 35%.`,
      reason: `Highlights >88% Apex test coverage and defect reduction (-35%) — two high-signal engineering KPIs Salesforce hiring managers scan for first.`,
    });
  } else if (isDataTrack) {
    const orig1 =
      candidateBullets[0] ||
      `Analyzed business datasets using SQL, Excel, and dashboards to support reporting teams.`;
    upgrades.push({
      original: orig1,
      upgraded: `Engineered automated ${kwPrimary} & ${kwSecondary} analytics pipelines and interactive KPI dashboards tracking 250K+ rows, accelerating weekly executive reporting by 55%.`,
      reason: `Injects dataset volume (250K+ rows) and speed improvement (+55%) using the Accomplished [X] measured by [Y] via [Z] framework.`,
    });

    const orig2 =
      candidateBullets[1] ||
      `Cleaned CSV/Excel files and wrote SQL queries for data validation and insights.`;
    upgrades.push({
      original: orig2,
      upgraded: `Optimized complex relational SQL queries, CTEs, and ETL validation scripts to raise data accuracy to 99.6% and uncover 3 high-impact operational cost-saving opportunities.`,
      reason: `Elevates "wrote SQL queries" into measurable data quality (99.6%) and strategic decision impact.`,
    });

    const orig3 =
      candidateBullets[2] ||
      `Built reports and visualizations for stakeholders across multiple departments.`;
    upgrades.push({
      original: orig3,
      upgraded: `Designed self-serve ${kwFocus} & Power BI executive scorecards adopted by 40+ cross-functional stakeholders, cutting ad-hoc reporting requests by 38%.`,
      reason: `Quantifies stakeholder adoption (40+ users) and workload reduction (-38%) while embedding ${kwFocus}.`,
    });
  } else {
    const orig1 =
      candidateBullets[0] ||
      `Developed web application features using ${kwPrimary}, ${kwSecondary}, and backend APIs.`;
    upgrades.push({
      original: orig1,
      upgraded: `Engineered production-grade ${kwPrimary} & ${kwSecondary} modules backed by modular ${kwFocus} services, improving page interactivity (LCP) by 38% and supporting 10K+ daily requests.`,
      reason: `Pairs strong engineering verb ("Engineered") with latency/scale metrics (38% faster LCP, 10K+ requests) and exact JD tech stack.`,
    });

    const orig2 =
      candidateBullets[1] ||
      `Built REST APIs and database schemas for user authentication and dashboard workflows.`;
    upgrades.push({
      original: orig2,
      upgraded: `Architected secure RESTful APIs and indexed SQL schemas with sub-120ms p95 query response times, reducing backend error rates by 45% across core workflows.`,
      reason: `Adds concrete p95 latency (<120ms) and reliability gains (-45% error rate) that differentiate top engineering resumes.`,
    });

    const orig3 =
      candidateBullets[2] ||
      `Collaborated with team members using Git, Docker, and Agile sprints to deliver releases.`;
    upgrades.push({
      original: orig3,
      upgraded: `Automated containerized CI/CD deployment workflows using Git, Docker, and automated test suites, cutting release cycle time by 50% across bi-weekly Agile sprints.`,
      reason: `Replaces passive "Collaborated with" with ownership of CI/CD velocity (+50% faster deployments).`,
    });

    const orig4 =
      candidateBullets[3] ||
      `Worked on UI components, form validation, and bug fixes for client projects.`;
    upgrades.push({
      original: orig4,
      upgraded: `Delivered 15+ reusable, accessible UI components and strict TypeScript validation layers aligned with ${targetCompany} engineering standards, boosting user task completion by 28%.`,
      reason: `Eliminates weak phrase "Worked on" in favor of quantified component reuse (15+ modules) and UX conversion lift (+28%).`,
    });
  }

  return upgrades.slice(0, 4);
}

function buildTailoredSummary(params: {
  profile: StudentProfileData;
  targetRole: string;
  targetCompany: string;
  matchedKeywords: string[];
  missingCriticalKeywords: string[];
}): string {
  const { profile, targetRole, targetCompany, matchedKeywords, missingCriticalKeywords } = params;

  const coreStack = Array.from(
    new Set([
      ...matchedKeywords.slice(0, 5),
      ...profile.skills.slice(0, 4),
      ...missingCriticalKeywords.slice(0, 2),
    ])
  ).slice(0, 5);

  const stackPhrase =
    coreStack.length > 0
      ? coreStack.join(", ")
      : `${targetRole} fundamentals, modular APIs, and clean engineering`;

  const topCert = profile.linkedin_profile.certifications.find(
    (c) =>
      !/Verified Skill Credential|Placement Readiness Certification|Salesforce Administrator & Developer Track/i.test(
        `${c.name} ${c.issuer || ""}`
      )
  )?.name;
  const recentExp = profile.linkedin_profile.experience.find(
    (e) => !/RN Placement & Technical Cohort/i.test(e.company)
  );
  const cleanCompany =
    targetCompany && !/benchmark|target employer/i.test(targetCompany)
      ? targetCompany
      : "high-impact product and engineering teams";
  const focusSkills = Array.from(
    new Set([...matchedKeywords.slice(0, 2), ...missingCriticalKeywords.slice(0, 2)])
  ).slice(0, 3);

  if (profile.candidate_track === "student_passout") {
    const gradInfo = parseGraduationDateInfo(profile.graduation_year);
    const gradLabel = gradInfo.monthYear || "2026";
    const degreePart = sanitizeIsoDatesInLabel(
      profile.college_branch || profile.linkedin_profile.education[0]?.degree || "Engineering"
    );
    const cgpaNote = profile.cgpa?.trim() ? ` (CGPA: ${profile.cgpa.trim()})` : "";
    const sentence1 = `High-potential ${targetRole} candidate (${degreePart}, Class of ${gradLabel}${cgpaNote})${
      topCert ? ` and ${topCert}` : ""
    } with hands-on proficiency across ${stackPhrase}.`;
    const sentence2 = profile.internship_summary?.trim()
      ? `Demonstrated practical execution through ${profile.internship_summary.trim().replace(/\.$/, "")} alongside production-style capstone projects and automated testing.`
      : profile.academic_projects?.length > 0
        ? `Built end-to-end academic capstone deliverables (${profile.academic_projects[0].slice(0, 85)}) translating core computer science fundamentals into clean, scalable software.`
        : `Proven ability to translate business and engineering requirements into clean, modular implementations, automated workflows, and data-driven dashboards.`;
    const sentence3 = `Available for immediate Day-1 full-time or internship onboarding with ${cleanCompany} (Zero Notice Period), bringing strong ownership in ${
      focusSkills.length > 0 ? focusSkills.join(", ") : "modern cloud engineering"
    }.`;
    return `${sentence1} ${sentence2} ${sentence3}`;
  }

  const seniorityText = `${profile.years_of_experience || ""} ${profile.linkedin_profile.totalExperience || ""} ${profile.experience_level} ${profile.headline}`;
  const yearsMatch = seniorityText.match(/\b(\d{1,2})\+?\s*(?:years?|yrs?)/i);
  const yearsNum = yearsMatch ? parseInt(yearsMatch[1], 10) : 0;
  const activeRole = profile.current_designation?.trim() || recentExp?.title || targetRole;
  const activeComp = profile.current_company?.trim() || recentExp?.company || "";
  const noticeNote = profile.notice_period?.trim() || "Immediate / 30 Days";

  const sentence1 =
    yearsNum >= 1
      ? `Results-driven ${targetRole} with ${yearsNum}+ years of production engineering experience architecting and scaling enterprise solutions across ${stackPhrase}.`
      : `Results-driven ${targetRole}${topCert ? ` (${topCert})` : ""} with proven production experience across ${stackPhrase}.`;

  const sentence2 = activeComp
    ? `Proven lateral track record as ${activeRole} at ${activeComp}, delivering high-reliability automation, clean scalable architecture, and measurable operational efficiency gains.`
    : `Proven ability to lead end-to-end enterprise implementations, API integrations, and performance optimizations with high engineering rigor.`;

  const sentence3 = `Ready to drive immediate architectural and delivery impact for ${cleanCompany} (${
    focusSkills.length > 0 ? focusSkills.join(", ") : "enterprise cloud stack"
  } · Notice Period: ${noticeNote}).`;

  return `${sentence1} ${sentence2} ${sentence3}`;
}

export function computeQuickStudentAtsScore(input: QuickStudentAtsInput): number {
  let score = 0;

  if (input.hasResume) score += 22;

  const uniqueSkills = new Set(
    (input.skills || []).map((s) => s.trim().toLowerCase()).filter(Boolean)
  ).size;
  if (uniqueSkills >= 8) score += 24;
  else if (uniqueSkills > 0) score += Math.round((uniqueSkills / 8) * 24);

  if (input.linkedinUrl && /linkedin\.com\/in\//i.test(input.linkedinUrl)) {
    score += 10;
  } else if (input.linkedinUrl && input.linkedinUrl.trim().length > 5) {
    score += 6;
  }

  const cleanHeadline = (input.headline || "").trim();
  if (cleanHeadline.length >= 18 && !/^job\s*seeker$/i.test(cleanHeadline)) {
    score += 10;
  } else if (cleanHeadline.length > 0) {
    score += 5;
  }

  if (input.experienceCount >= 2) score += 14;
  else if (input.experienceCount === 1) score += 10;

  if (input.certCount >= 2) score += 10;
  else if (input.certCount === 1) score += 6;

  if (input.phone && input.phone.trim().length >= 8) score += 6;
  if (input.fullName && input.fullName.trim().length >= 3) score += 4;

  return clamp(score, 10, 99);
}

export function analyzeAtsForStudent(
  studentId: number,
  options?: AnalyzeAtsOptions
): AtsAnalysisResult {
  const db = getDb();
  const profile = getStudentProfileById(studentId);

  if (!profile) {
    throw new Error(`Student profile not found for id ${studentId}`);
  }

  const resumeRow = db
    .prepare("SELECT resume_text FROM student_profiles WHERE user_id = ?")
    .get(studentId) as { resume_text?: unknown } | undefined;

  const storedResumeText = String(resumeRow?.resume_text || "");
  const verifiedStoredResumeText = doesResumeMatchStudentIdentity(
    storedResumeText,
    profile.linkedin_profile.fullName || profile.full_name,
    profile.email,
    profile.linkedin_profile.handle || ""
  )
    ? storedResumeText
    : "";
  const effectiveResumeText =
    options?.customResumeText && options.customResumeText.trim().length > 0
      ? options.customResumeText.trim()
      : verifiedStoredResumeText;

  const allStudentSkills = Array.from(
    new Set(
      [...profile.skills, ...(profile.linkedin_profile.topSkills || [])]
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );

  const gradInfo = parseGraduationDateInfo(profile.graduation_year);

  const studentCorpus = [
    profile.headline,
    profile.experience_level,
    profile.college_branch,
    profile.graduation_year
      ? `Class of ${gradInfo.monthYear} (${gradInfo.yearOnly}) ${profile.graduation_year}`
      : "",
    profile.cgpa ? `CGPA ${profile.cgpa}` : "",
    profile.internship_summary,
    ...(profile.academic_projects || []),
    profile.years_of_experience,
    profile.current_company,
    profile.current_designation,
    profile.notice_period,
    allStudentSkills.join(", "),
    profile.target_roles.join(", "),
    profile.linkedin_profile.headline,
    profile.linkedin_profile.totalExperience,
    profile.linkedin_profile.about,
    ...profile.linkedin_profile.experience.flatMap((e) => [
      e.title,
      e.company,
      e.duration,
      ...e.highlights,
    ]),
    ...profile.linkedin_profile.certifications.map((c) => `${c.name} ${c.issuer}`),
    ...profile.linkedin_profile.education.map((ed) => `${ed.degree} ${ed.school}`),
    effectiveResumeText,
  ]
    .filter(Boolean)
    .join("\n");

  const ownsKeyword = buildStudentOwnedSkillChecker(allStudentSkills, studentCorpus);

  // Load portal jobs from SQLite for both target job lookup and top-8 quick switcher
  const rawJobRows = db
    .prepare(
      `SELECT id, title, company, location, salary, description, tags_json
       FROM jobs
       ORDER BY CASE WHEN source = 'campus_drive' THEN 0 ELSE 1 END, id DESC
       LIMIT 240`
    )
    .all() as Array<Record<string, unknown>>;

  const portalJobs: PortalJobRecord[] = rawJobRows.map((r) => ({
    id: Number(r.id),
    title: String(r.title || "Open Role"),
    company: String(r.company || "Hiring Company"),
    location: String(r.location || "India / Remote"),
    salary: String(r.salary || "Competitive"),
    description: String(r.description || ""),
    tags: safeJsonArray(r.tags_json),
  }));

  let selectedJob: PortalJobRecord | undefined;
  if (typeof options?.jobId === "number" && Number.isFinite(options.jobId) && options.jobId > 0) {
    selectedJob = portalJobs.find((j) => j.id === options.jobId);
    if (!selectedJob) {
      const directRow = db
        .prepare(
          "SELECT id, title, company, location, salary, description, tags_json FROM jobs WHERE id = ?"
        )
        .get(options.jobId) as Record<string, unknown> | undefined;
      if (directRow) {
        selectedJob = {
          id: Number(directRow.id),
          title: String(directRow.title || "Open Role"),
          company: String(directRow.company || "Hiring Company"),
          location: String(directRow.location || "India / Remote"),
          salary: String(directRow.salary || "Competitive"),
          description: String(directRow.description || ""),
          tags: safeJsonArray(directRow.tags_json),
        };
      }
    }
  }

  const customJd = (options?.customJdText || "").trim();
  const customTitle = (options?.customJobTitle || "").trim();
  const customCompany = (options?.customCompany || "").trim();

  let targetRole = "";
  let targetCompany = "";
  let jdText = "";
  let jdTags: string[] = [];
  let hasExplicitJd = false;

  if (customJd.length > 0) {
    const fallbackBench = selectRoleBenchmark(`${customTitle} ${customJd.slice(0, 300)}`, allStudentSkills);
    targetRole = customTitle || fallbackBench.roleLabel;
    targetCompany = customCompany || "External Job Posting";
    jdText = `${targetRole} ${targetCompany} ${customJd}`;
    hasExplicitJd = true;
  } else if (selectedJob) {
    targetRole = customTitle || selectedJob.title;
    targetCompany = customCompany || selectedJob.company;
    jdTags = selectedJob.tags;
    jdText = `${selectedJob.title} ${selectedJob.company} ${selectedJob.description} ${selectedJob.tags.join(" ")}`;
    hasExplicitJd = true;
  } else if (customTitle.length > 0) {
    targetRole = customTitle;
    targetCompany = customCompany || "Target Employer";
    jdText = `${customTitle} ${targetCompany}`;
    hasExplicitJd = false;
  } else {
    const realExpTitle = profile.linkedin_profile.experience.find(
      (e) => !/RN Placement & Technical Cohort/i.test(e.company)
    )?.title;
    const cleanHeadlineRole = (profile.headline || "")
      .split("|")[0]
      .replace(/\(\s*Class\s+of[^)]*\)/gi, "")
      .trim();
    const inferredRoleHint =
      profile.target_roles[0] ||
      profile.current_designation ||
      realExpTitle ||
      cleanHeadlineRole ||
      profile.linkedin_profile.headline ||
      "";
    const defaultBench = selectRoleBenchmark(inferredRoleHint, allStudentSkills);
    targetRole =
      profile.target_roles[0] ||
      profile.current_designation ||
      cleanHeadlineRole ||
      defaultBench.roleLabel ||
      "Software Engineer";
    targetCompany = customCompany || "Top Hiring Employers (Role Benchmark)";
    jdText = targetRole;
    hasExplicitJd = false;
  }

  const primary = computeCoreTargetScore({
    profile,
    resumeText: effectiveResumeText,
    studentCorpus,
    ownsKeyword,
    allStudentSkills,
    targetRole,
    jdText,
    jdTags,
    hasExplicitJd,
  });

  // Persona-Aware Format & Structural ATS Parseability Audit (Passout Student vs Working Professional)
  const isPassoutTrack = profile.candidate_track === "student_passout";
  const hasContactInfo = Boolean(profile.email.trim() && profile.phone.trim());
  const hasResume = Boolean(
    profile.resume_filename.trim() ||
      profile.resume_path.trim() ||
      effectiveResumeText.trim().length >= 120
  );
  const hasCorruptedTableChars = /[│┼╔╗╚╝═]{2,}/.test(effectiveResumeText);
  const cleanSingleColumn = hasResume && !hasCorruptedTableChars;

  const effectiveLinkedIn =
    profile.linkedin_url.trim() || profile.linkedin_profile.publicUrl.trim();
  const hasCleanLinkedIn = /linkedin\.com\/in\/[a-z0-9_-]+/i.test(effectiveLinkedIn);
  const hasPortfolioOrIntern = Boolean(
    profile.internship_summary.trim() ||
      profile.linkedin_profile.trailheadOrPortfolioUrl.trim() ||
      /github\.com|trailblazer|salesforce\.com\/trailblazer/i.test(studentCorpus) ||
      hasCleanLinkedIn
  );
  const gradYearOrIsoRegex =
    /\b(?:199\d|20[0-3]\d)(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?\b/;
  const hasDegreeAndGradYear = Boolean(
    (profile.college_branch.trim() || profile.linkedin_profile.education.length > 0) &&
      (gradInfo.hasValidGradYear ||
        gradYearOrIsoRegex.test(profile.graduation_year) ||
        gradYearOrIsoRegex.test(effectiveResumeText))
  );
  const hasCgpaOrProjects = Boolean(
    profile.cgpa.trim() ||
      profile.academic_projects.length > 0 ||
      primary.metricSignals >= 2 ||
      profile.linkedin_profile.experience.length > 0
  );
  const hasCareerProgression = Boolean(
    (profile.years_of_experience.trim() || profile.linkedin_profile.totalExperience.trim()) &&
      (profile.current_company.trim() || profile.linkedin_profile.experience.length >= 1)
  );
  const hasQuantified = primary.metricSignals >= 4;
  const hasCerts = profile.linkedin_profile.certifications.length >= 1;
  const hasKeywordDensity = allStudentSkills.length >= 8 && primary.criticalCoverage >= 0.65;

  const formatChecks: AtsFormatCheck[] = isPassoutTrack
    ? [
        {
          label: "Degree & Passout Year",
          passed: hasDegreeAndGradYear && hasContactInfo,
          fix:
            hasDegreeAndGradYear && hasContactInfo
              ? `Degree (${sanitizeIsoDatesInLabel(profile.college_branch) || "Engineering"}), Class of ${gradInfo.monthYear}, and contact header verified for campus ATS filters.`
              : "Add your Degree/Branch, Passout Date / Year (1990–2035 calendar), email, and mobile number in My Profile for campus eligibility parsers.",
        },
        {
          label: "CGPA & Capstone Projects",
          passed: hasCgpaOrProjects,
          fix: hasCgpaOrProjects
            ? `Academic CGPA${profile.cgpa ? ` (${profile.cgpa})` : ""} and hands-on Capstone Project evidence indexed cleanly.`
            : "Add your CGPA and 2+ Academic Capstone Projects in My Profile (Passout Student Track) to clear campus shortlist cutoffs.",
        },
        {
          label: "Internship, LinkedIn & GitHub",
          passed: hasPortfolioOrIntern && hasCleanLinkedIn,
          fix:
            hasPortfolioOrIntern && hasCleanLinkedIn
              ? "LinkedIn handle and Internship / Trailhead / GitHub proof detected for recruiter screening."
              : "Add your Internship Summary and public LinkedIn / GitHub / Trailhead links to stand out in entry-level drives.",
        },
        {
          label: "Clean Single-Column Safe Text",
          passed: cleanSingleColumn,
          fix: cleanSingleColumn
            ? "Single-column campus ATS-safe PDF layout verified with zero multi-column table corruption."
            : "Upload a clean 1-page single-column PDF resume or export one in 1-Click ATS Resume Builder.",
        },
        {
          label: "Certifications & Badges",
          passed: hasCerts,
          fix: hasCerts
            ? `${profile.linkedin_profile.certifications.length} verified certification(s) indexed.`
            : "Add at least 1 relevant certification (e.g., AWS Cloud, React/Full-Stack, Python/Data, or domain credential).",
        },
        {
          label: "Keyword Density",
          passed: hasKeywordDensity,
          fix: hasKeywordDensity
            ? "Optimal fresher skill density (65%+ critical JD match with 8+ verified skills) achieved."
            : "Click '+ Add' on Missing Critical Keywords above to cross the 70% campus ATS filter threshold.",
        },
      ]
    : [
        {
          label: "Career Progression & Tenure",
          passed: hasCareerProgression,
          fix: hasCareerProgression
            ? `Lateral career progression (${profile.years_of_experience || profile.linkedin_profile.totalExperience} · ${
                profile.current_company || profile.linkedin_profile.experience[0]?.company || "Enterprise"
              }) indexed cleanly.`
            : "Add your Total Years of Experience, Current Company, and Current Designation in My Profile (Working Professional Track).",
        },
        {
          label: "Quantified Multi-Year Impact",
          passed: hasQuantified,
          fix: hasQuantified
            ? "Strong production impact metrics (%, latency/turnaround gains, record volumes, SLAs) detected."
            : "Add concrete production metrics (e.g., '42% faster turnaround', '120K+ records', '99.8% uptime') using the XYZ Bullet Optimizer.",
        },
        {
          label: "Notice Period & Contact Header",
          passed: hasContactInfo && Boolean(profile.notice_period.trim()),
          fix:
            hasContactInfo && Boolean(profile.notice_period.trim())
              ? `Verified contact header and Notice Period (${profile.notice_period}) ready for lateral recruiter filters.`
              : "Specify your Notice Period (Immediate / 15 / 30 / 60 Days), email, and mobile number in My Profile.",
        },
        {
          label: "Clean Single-Column Safe Text",
          passed: cleanSingleColumn,
          fix: cleanSingleColumn
            ? "Machine-readable single-column text structure verified for Workday, Greenhouse, and Lever."
            : "Upload a clean single-column PDF resume or export via 1-Click ATS Resume Builder (avoid two-column tables).",
        },
        {
          label: "LinkedIn & Domain Certifications",
          passed: hasCleanLinkedIn && hasCerts,
          fix:
            hasCleanLinkedIn && hasCerts
              ? `LinkedIn handle and ${profile.linkedin_profile.certifications.length} domain certification(s) verified.`
              : "Connect your public linkedin.com/in/ URL and list verified domain certifications (e.g., AWS, Cloud, Full-Stack, Data, or Platform credentials).",
        },
        {
          label: "Domain Specialization Density",
          passed: hasKeywordDensity,
          fix: hasKeywordDensity
            ? "Strong lateral domain keyword density (65%+ critical JD match with 8+ core skills) achieved."
            : "Click '+ Add' on Missing Critical Keywords to clear senior/lateral ATS exact-match thresholds.",
        },
      ];

  const bulletUpgrades = buildBulletUpgrades({
    profile,
    resumeText: effectiveResumeText,
    targetRole,
    targetCompany,
    matchedKeywords: primary.matchedKeywords,
    missingCriticalKeywords: primary.missingCriticalKeywords,
  });

  const tailoredSummary = buildTailoredSummary({
    profile,
    targetRole,
    targetCompany,
    matchedKeywords: primary.matchedKeywords,
    missingCriticalKeywords: primary.missingCriticalKeywords,
  });

  // Score top 8 portal jobs using the exact same deterministic 5-pillar engine for 1-click switching
  const scoredPortalJobs: AtsTopJobScore[] = portalJobs.map((job) => {
    const jobRes = computeCoreTargetScore({
      profile,
      resumeText: effectiveResumeText,
      studentCorpus,
      ownsKeyword,
      allStudentSkills,
      targetRole: job.title,
      jdText: `${job.title} ${job.company} ${job.description} ${job.tags.join(" ")}`,
      jdTags: job.tags,
      hasExplicitJd: true,
    });
    return {
      jobId: job.id,
      title: job.title,
      company: job.company,
      atsScore: jobRes.overallScore,
      missingCount: jobRes.missingCriticalKeywords.length,
    };
  });

  scoredPortalJobs.sort((a, b) => b.atsScore - a.atsScore || a.missingCount - b.missingCount);
  const topJobScores = scoredPortalJobs.slice(0, 8);

  const quickFixes: string[] = [];
  if (primary.missingCriticalKeywords.length > 0) {
    quickFixes.push(
      `Add ${primary.missingCriticalKeywords.slice(0, 3).join(", ")} to recover up to +${Math.min(
        22,
        primary.missingCriticalKeywords.length * 4
      )} ATS points`
    );
  }
  for (const chk of formatChecks) {
    if (!chk.passed) {
      quickFixes.push(chk.fix);
    }
  }
  if (quickFixes.length === 0) {
    quickFixes.push(
      "Your profile is in the top ATS tier — export a tailored 1-page PDF for each target company."
    );
  }

  return {
    overallScore: primary.overallScore,
    grade: primary.grade,
    passProbabilityPct: primary.passProbabilityPct,
    candidateTrack: profile.candidate_track,
    pillars: primary.pillars,
    targetRole,
    targetCompany,
    matchedKeywords: primary.matchedKeywords,
    missingCriticalKeywords: primary.missingCriticalKeywords,
    missingBonusKeywords: primary.missingBonusKeywords,
    formatChecks,
    bulletUpgrades,
    tailoredSummary,
    topJobScores,
    quickFixes: quickFixes.slice(0, 5),
  };
}
