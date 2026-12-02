import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import zlib from "node:zlib";
import { getDb } from "./db";
import { ensureLinkedInProfileSync, type LinkedInProfileRecord } from "./linkedin-profile";
import { extractRelevantTechForTarget } from "./cover-letter-engine";
import { publishRealtimeEvent, type RealtimeEventType } from "./realtime-bus";

function getSessionTokenSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET environment variable must be configured in production");
  }
  return "apc-student-job-portal-dev-secret-change-me";
}

export type CandidateTrack = "student_passout" | "working_professional";

export type InterviewDomain =
  | "salesforce"
  | "fullstack"
  | "data_python"
  | "java_backend"
  | "cloud_devops";

export interface StageBlueprint {
  level: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  focusAreas: string[];
  questionCount: number;
  timeLimitSec: number;
  passThreshold: number;
  isProLevel: boolean;
  badgeLabel: string;
}

export interface StageSummary extends StageBlueprint {
  unlocked: boolean;
  completed: boolean;
  bestScore: number;
  attempts: number;
  badgeEarned: string;
  lastCompletedAt: string;
  unlockRequirementText: string;
}

export interface InterviewQuestion {
  id: string;
  index: number;
  questionNumber: number;
  totalQuestions: number;
  level: number;
  category: string;
  difficulty:
    | "Foundation"
    | "Deep-Dive"
    | "Debugging"
    | "Architecture"
    | "Leadership"
    | "PRO Bar-Raiser";
  prompt: string;
  question: string;
  spokenIntro: string;
  timeLimitSec: number;
  expectedKeywords: string[];
  focusHints: string[];
  expectedFocusHints: string[];
  starterOutline: string;
  modelAnswer: string;
  referenceAnswer: string;
  isFollowUp: boolean;
  parentQuestionId?: string;
  missedConceptFocus?: string;
}

export interface InterviewRubricBreakdown {
  technicalDepth: number; // 0-30
  starStructure: number; // 0-20
  resumeGrounding: number; // 0-20
  communicationClarity: number; // 0-15
  productionReadiness: number; // 0-15
}

export interface RubricPillarItem {
  key: keyof InterviewRubricBreakdown;
  label: string;
  score: number;
  maxScore: number;
}

export interface AnswerEvaluation {
  totalScore: number;
  score: number;
  passedQuestion: boolean;
  rubric: InterviewRubricBreakdown;
  pillars: RubricPillarItem[];
  interviewerFeedback: string;
  spokenFeedback: string;
  matchedConcepts: string[];
  missedConcepts: string[];
  improvementTips: string[];
  modelAnswer: string;
  referenceAnswer: string;
  wordCount: number;
  fillerCount: number;
  probeBoostApplied?: number;
  followUpBonus?: number;
}

export interface AnswerTurnRecord {
  questionId: string;
  questionIndex: number;
  questionNumber: number;
  category: string;
  prompt: string;
  isFollowUp: boolean;
  parentQuestionId?: string;
  answerText: string;
  durationSec: number;
  usedVoice: boolean;
  skipped: boolean;
  score: number;
  finalScore: number;
  probeBoostApplied: number;
  evaluation: AnswerEvaluation;
  submittedAt: string;
}

export interface StageCompletionResult {
  sessionId: number;
  level: number;
  stageTitle: string;
  candidateTrack: CandidateTrack;
  targetRole: string;
  targetCompany: string;
  overallScore: number;
  passThreshold: number;
  passed: boolean;
  isProLevel: boolean;
  proCertified: boolean;
  newlyUnlockedLevel: number | null;
  unlockedNextLevel: number | null;
  nextLevel: number | null;
  badgeEarned: string;
  rubricAverages: InterviewRubricBreakdown;
  pillarAverages: InterviewRubricBreakdown;
  questionReviews: AnswerTurnRecord[];
  summaryMessage: string;
  completedAt: string;
}

export interface InterviewSessionPayload {
  id: number;
  userId: number;
  candidateTrack: CandidateTrack;
  level: number;
  stageTitle: string;
  targetRole: string;
  targetCompany: string;
  status: "in_progress" | "completed" | "abandoned";
  currentQuestionIdx: number;
  totalQuestions: number;
  overallScore: number;
  passed: boolean;
  passThreshold: number;
  isProLevel: boolean;
  questions: InterviewQuestion[];
  answers: AnswerTurnRecord[];
  currentQuestion: InterviewQuestion | null;
  feedback: StageCompletionResult | null;
  startedAt: string;
  completedAt: string;
  sessionToken?: string;
}

export interface RecentSessionSummary {
  id: number;
  level: number;
  stageTitle: string;
  candidateTrack: CandidateTrack;
  targetRole: string;
  targetCompany: string;
  status: "in_progress" | "completed" | "abandoned";
  overallScore: number;
  passed: boolean;
  passThreshold: number;
  isProLevel: boolean;
  totalQuestions: number;
  answeredCount: number;
  startedAt: string;
  completedAt: string;
  sessionToken?: string;
}

export interface CandidateInterviewContext {
  userId: number;
  fullName: string;
  firstName: string;
  email: string;
  headline: string;
  candidateTrack: CandidateTrack;
  trackLabel: string;
  collegeBranch: string;
  graduationYear: string;
  cgpa: string;
  academicProjects: string[];
  internshipSummary: string;
  yearsOfExperience: string;
  currentCompany: string;
  currentDesignation: string;
  noticePeriod: string;
  experienceLevel: string;
  minSalary: string;
  resumeText: string;
  skills: string[];
  verifiedStack: string[];
  targetRoles: string[];
  targetRole: string;
  targetCompany: string;
  targetJdText: string;
  primaryDomain: InterviewDomain;
  domainLabel: string;
  featuredProjectOrRole: string;
  featuredHighlightClaim: string;
  certifications: string[];
  educationSummary: string;
  linkedinProfile: LinkedInProfileRecord;
}

export const STAGE_BLUEPRINTS: StageBlueprint[] = [
  {
    level: 1,
    title: "Stage 1: Elevator Pitch, Resume & Core Foundations",
    shortTitle: "Elevator Pitch & Foundations",
    subtitle: "Self-Intro · Resume Walkthrough · Core Skill Fundamentals",
    description:
      "Warm-up live screening covering your persona-tailored 60-second pitch, a real project/role walkthrough from your Resume & LinkedIn, and core concepts from your #1 and #2 verified skills.",
    focusAreas: ["Persona Elevator Pitch", "Resume Project Walkthrough", "Primary Skill #1 Core", "Primary Skill #2 Core"],
    questionCount: 4,
    timeLimitSec: 90,
    passThreshold: 62,
    isProLevel: false,
    badgeLabel: "Stage 1 · Core Foundations Cleared",
  },
  {
    level: 2,
    title: "Stage 2: Technical Stack Deep-Dive",
    shortTitle: "Technical Stack Deep-Dive",
    subtitle: "Internals · Execution Order · Scale Limits · Framework Mastery",
    description:
      "Deep domain-specific engineering round tailored to your exact Resume + LinkedIn stack and target role—testing internal execution mechanics, state/query architecture, and security.",
    focusAreas: ["Execution Lifecycle", "Governor / Scale Limits", "UI / API Architecture", "Async & Security Patterns"],
    questionCount: 4,
    timeLimitSec: 120,
    passThreshold: 65,
    isProLevel: false,
    badgeLabel: "Stage 2 · Stack Specialist Cleared",
  },
  {
    level: 3,
    title: "Stage 3: Live Debugging, Optimization & Logic",
    shortTitle: "Live Debugging & Optimization",
    subtitle: "Bottleneck Root-Cause · Query/Memory Fixes · Algorithmic Logic",
    description:
      "Practical scenario debugging and step-by-step logic walkthroughs: eliminating N+1 / SOQL 101 storms, concurrency race conditions, memory/latency spikes, and O(N) data logic.",
    focusAreas: ["Query / Limit Storms", "Async & Callout Traps", "Race Conditions & Locks", "O(N) Logic Walkthrough"],
    questionCount: 4,
    timeLimitSec: 150,
    passThreshold: 68,
    isProLevel: false,
    badgeLabel: "Stage 3 · Live Debugger Cleared",
  },
  {
    level: 4,
    title: "Stage 4: System Design, Architecture & Integrations",
    shortTitle: "System Design & Integrations",
    subtitle: "Schema & APIs · Fault Tolerance · RBAC Security · CI/CD",
    description:
      "End-to-end scalable application design for Passout Students or enterprise multi-system fault-tolerant integrations, DLQs, RBAC, and zero-downtime releases for Working Professionals.",
    focusAreas: ["Data Model & APIs", "Retries & Fault Tolerance", "Multi-Tenant Security", "Observability & CI/CD"],
    questionCount: 4,
    timeLimitSec: 150,
    passThreshold: 70,
    isProLevel: false,
    badgeLabel: "Stage 4 · System Architect Cleared",
  },
  {
    level: 5,
    title: "Stage 5: Behavioral STAR, Leadership & Offer/CTC Strategy",
    shortTitle: "Behavioral STAR & Offer Strategy",
    subtitle: "STAR Ownership · Stakeholder Alignment · Joining / CTC Defense",
    description:
      "Hiring-manager behavioral round testing Situation-Task-Action-Result storytelling, engineering ownership, conflict resolution, and strategic Campus Joining or Lateral Notice/CTC positioning.",
    focusAreas: ["High-Stakes Ownership", "Stakeholder Alignment", "Mentorship & Agility", "Offer & CTC Strategy"],
    questionCount: 4,
    timeLimitSec: 120,
    passThreshold: 70,
    isProLevel: false,
    badgeLabel: "Stage 5 · Hiring Manager Ready",
  },
  {
    level: 6,
    title: "Stage 6 PRO: Live Bar-Raiser Gauntlet (Pro Certification)",
    shortTitle: "PRO Bar-Raiser Gauntlet",
    subtitle: "War-Room Outage · Resume Cross-Exam · 10x Scale · Top 1% Pitch",
    description:
      "Executive Principal Bar-Raiser simulation: live production war-room triage, resume claim stress-testing, 50K/min consistency trade-offs, security audit, and closing 60-second executive pitch.",
    focusAreas: [
      "War-Room Incident Triage",
      "Resume Claim Cross-Exam",
      "High-Scale Consistency",
      "Security & IDOR Audit",
      "Closing Top 1% Pitch",
    ],
    questionCount: 5,
    timeLimitSec: 120,
    passThreshold: 75,
    isProLevel: true,
    badgeLabel: "🏆 Level 6 PRO Interview Certified",
  },
];

let __interviewTablesEnsured = false;

/**
 * Idempotently creates `interview_stage_progress` and `interview_sessions`
 * plus indexes and safe column migrations so the engine works immediately
 * even before `db.ts` global migrations run.
 */
export function ensureInterviewTables(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS interview_stage_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      candidate_track TEXT DEFAULT 'student_passout',
      target_role TEXT DEFAULT '',
      level INTEGER NOT NULL,
      unlocked INTEGER DEFAULT 0,
      completed INTEGER DEFAULT 0,
      best_score INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 0,
      badge_earned TEXT DEFAULT '',
      last_completed_at TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(user_id, level),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS interview_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      candidate_track TEXT DEFAULT 'student_passout',
      level INTEGER NOT NULL,
      stage_title TEXT NOT NULL,
      target_role TEXT DEFAULT '',
      target_company TEXT DEFAULT '',
      status TEXT DEFAULT 'in_progress',
      current_question_idx INTEGER DEFAULT 0,
      total_questions INTEGER DEFAULT 4,
      overall_score INTEGER DEFAULT 0,
      passed INTEGER DEFAULT 0,
      questions_json TEXT DEFAULT '[]',
      answers_json TEXT DEFAULT '[]',
      feedback_json TEXT DEFAULT '{}',
      started_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_iv_progress_user ON interview_stage_progress(user_id, level);
    CREATE INDEX IF NOT EXISTS idx_iv_sessions_user ON interview_sessions(user_id, started_at DESC);
  `);

  if (!__interviewTablesEnsured) {
    const safeAlter = (sql: string) => {
      try {
        db.exec(sql);
      } catch {
        // Column already exists
      }
    };
    safeAlter("ALTER TABLE interview_stage_progress ADD COLUMN candidate_track TEXT DEFAULT 'student_passout'");
    safeAlter("ALTER TABLE interview_stage_progress ADD COLUMN target_role TEXT DEFAULT ''");
    safeAlter("ALTER TABLE interview_stage_progress ADD COLUMN badge_earned TEXT DEFAULT ''");
    safeAlter("ALTER TABLE interview_stage_progress ADD COLUMN last_completed_at TEXT DEFAULT ''");
    safeAlter("ALTER TABLE interview_stage_progress ADD COLUMN updated_at TEXT DEFAULT ''");
    safeAlter("ALTER TABLE interview_sessions ADD COLUMN candidate_track TEXT DEFAULT 'student_passout'");
    safeAlter("ALTER TABLE interview_sessions ADD COLUMN target_company TEXT DEFAULT ''");
    safeAlter("ALTER TABLE interview_sessions ADD COLUMN feedback_json TEXT DEFAULT '{}'");
    safeAlter("ALTER TABLE interview_sessions ADD COLUMN completed_at TEXT DEFAULT ''");
    __interviewTablesEnsured = true;
  }
}

function parseJsonStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => {
          if (typeof item === "string") return item.trim();
          if (item && typeof item === "object") {
            const obj = item as Record<string, unknown>;
            const title = String(obj.title || obj.name || "").trim();
            const summary = String(obj.description || obj.summary || obj.tech || "").trim();
            return title && summary ? `${title} (${summary})` : title || summary;
          }
          return "";
        })
        .filter(Boolean);
    }
  } catch {
    return raw
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function getBlueprint(level: number): StageBlueprint {
  const clamped = Math.max(1, Math.min(6, Math.round(level || 1)));
  return STAGE_BLUEPRINTS[clamped - 1];
}

function detectInterviewDomain(
  roleTitle: string,
  jdText: string,
  skills: string[]
): { domain: InterviewDomain; label: string } {
  const roleLower = (roleTitle || "").toLowerCase();
  const topSkillsText = skills.slice(0, 5).join(" ").toLowerCase();
  const allSkillsText = skills.join(" ").toLowerCase();

  // 1. Explicit target role takes highest priority so a "Full Stack Developer" who also knows Python stays on Full-Stack
  if (
    /\b(salesforce|sfdc|apex|lwc|lightning web|soql|sosl|fsl|field service|omnistudio|cpq|sales cloud|service cloud)\b/i.test(
      roleLower
    )
  ) {
    return { domain: "salesforce", label: "Salesforce CRM, Apex, LWC & Cloud Architecture" };
  }
  if (
    /\b(react|next\.js|nextjs|vue|angular|frontend|front-end|full[- ]?stack|web developer|ui engineer|mern)\b/i.test(
      roleLower
    )
  ) {
    return { domain: "fullstack", label: "Full-Stack TypeScript, React/Next.js & APIs" };
  }
  if (
    /\b(data scientist|data science|data analyst|data engineer|machine learning|ml engineer|ai engineer|deep learning|power bi|tableau|analytics|python developer|etl)\b/i.test(
      roleLower
    )
  ) {
    return { domain: "data_python", label: "Python, SQL, Analytics & Data/AI Engineering" };
  }
  if (/\b(java|spring|spring boot|j2ee|kotlin)\b/i.test(roleLower)) {
    return { domain: "java_backend", label: "Java, Spring Boot & Distributed Backend" };
  }
  if (
    /\b(devops|kubernetes|k8s|terraform|sre|site reliability|cloud engineer|cloud architect|platform engineer|jenkins)\b/i.test(
      roleLower
    )
  ) {
    return { domain: "cloud_devops", label: "Cloud Infrastructure, Docker, CI/CD & SRE" };
  }

  // 2. Otherwise inspect the candidate's primary top-5 skills first (unbiased by tail skills)
  if (
    /\b(salesforce|apex|lwc|lightning web|soql|sosl|fsl|field service|sales cloud|service cloud)\b/i.test(
      topSkillsText
    )
  ) {
    return { domain: "salesforce", label: "Salesforce CRM, Apex, LWC & Cloud Architecture" };
  }
  if (/\b(react|next\.js|nextjs|vue|angular|typescript|tailwind|redux)\b/i.test(topSkillsText)) {
    return { domain: "fullstack", label: "Full-Stack TypeScript, React/Next.js & APIs" };
  }
  if (
    /\b(pandas|numpy|machine learning|deep learning|power bi|tableau|pytorch|tensorflow|spark|snowflake|airflow|etl|data analysis)\b/i.test(
      allSkillsText
    ) ||
    (/\bpython\b/i.test(topSkillsText) && !/\b(react|next\.js|node\.js|javascript)\b/i.test(topSkillsText))
  ) {
    return { domain: "data_python", label: "Python, SQL, Analytics & Data/AI Engineering" };
  }
  if (/\b(java|spring|spring boot|hibernate|j2ee)\b/i.test(topSkillsText)) {
    return { domain: "java_backend", label: "Java, Spring Boot & Distributed Backend" };
  }
  if (/\b(kubernetes|terraform|docker|devops|jenkins|aws|azure|gcp)\b/i.test(topSkillsText) && !/\b(react|node\.js)\b/i.test(topSkillsText)) {
    return { domain: "cloud_devops", label: "Cloud Engineering, APIs & DevOps" };
  }

  const fallbackCorpus = `${jdText} ${allSkillsText}`.toLowerCase();
  if (/\b(salesforce|apex|lwc|soql)\b/i.test(fallbackCorpus)) {
    return { domain: "salesforce", label: "Salesforce CRM, Apex, LWC & Cloud Architecture" };
  }
  return { domain: "fullstack", label: "Software Engineering, APIs & Databases" };
}

function isResumeIdentityVerified(
  resumeText: string,
  fullName: string,
  email: string
): boolean {
  const trimmed = (resumeText || "").trim();
  if (!trimmed) return false;

  const cleanEmail = (email || "").trim().toLowerCase();
  if (cleanEmail && cleanEmail.includes("@") && trimmed.toLowerCase().includes(cleanEmail)) {
    return true;
  }

  const nameTokens = (fullName || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .split(/[^a-z]+/)
    .filter((t) => t.length >= 3 && !["student", "working", "pro", "candidate", "user"].includes(t));

  if (nameTokens.length === 0) return true;
  const headText = trimmed.slice(0, 600).toLowerCase();
  if (nameTokens.some((tok) => headText.includes(tok))) {
    return true;
  }

  // Check if the first non-empty line is explicitly another person's full name header (e.g. "PUVVALA LIKHITA")
  const firstLine = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length >= 4);

  if (
    firstLine &&
    firstLine.length <= 48 &&
    /^[A-Za-z][A-Za-z\s.'-]{3,46}$/.test(firstLine) &&
    !/\b(resume|curriculum|vitae|summary|profile|objective|education|experience|skills|projects)\b/i.test(
      firstLine
    )
  ) {
    const headerWords = firstLine
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    if (headerWords.length >= 2 && headerWords.every((hw) => !nameTokens.includes(hw))) {
      return false;
    }
  }

  return true;
}

function inferStarterSkillsFromProfile(roleTitle: string, collegeBranch: string): string[] {
  const signal = `${roleTitle} ${collegeBranch}`.toLowerCase();
  if (/\b(salesforce|apex|lwc|crm)\b/.test(signal)) {
    return ["Salesforce", "Apex", "Lightning Web Components (LWC)", "SOQL"];
  }
  if (/\b(data|analytics|machine learning|ai|python|bi|statistics)\b/.test(signal)) {
    return ["Python", "SQL", "Pandas", "Machine Learning"];
  }
  if (/\b(java|spring)\b/.test(signal)) {
    return ["Java", "Spring Boot", "SQL", "REST APIs"];
  }
  if (/\b(devops|cloud|aws|sre|kubernetes)\b/.test(signal)) {
    return ["AWS", "Docker", "CI/CD", "Linux"];
  }
  if (/\b(qa|test|sdet|automation)\b/.test(signal)) {
    return ["Playwright", "Selenium", "JavaScript", "API Testing"];
  }
  return ["React", "TypeScript", "Node.js", "SQL"];
}

function inferCandidateTrack(
  rawTrack: string,
  yearsOfExp: string,
  experienceLevel: string,
  linkedinTotalExp: string,
  linkedinHeadline: string
): CandidateTrack {
  if (rawTrack === "working_professional") return "working_professional";
  if (rawTrack === "student_passout") {
    // Respect explicit student_passout unless profile lacks explicit track and clearly shows multi-year experience
    return "student_passout";
  }

  const combined = `${yearsOfExp} ${experienceLevel} ${linkedinTotalExp} ${linkedinHeadline}`.toLowerCase();
  const yrMatch = combined.match(/(\d+)\s*\+?\s*(?:years|yrs|yr)/i);
  const yrs = yrMatch ? Number(yrMatch[1]) : 0;
  if (
    yrs >= 2 ||
    combined.includes("senior") ||
    combined.includes("lead") ||
    combined.includes("architect") ||
    combined.includes("working professional")
  ) {
    return "working_professional";
  }
  return "student_passout";
}

function extractResumeProjectSnippet(
  resumeText: string,
  academicProjects: string[],
  internshipSummary: string,
  linkedin: LinkedInProfileRecord,
  candidateTrack: CandidateTrack
): { featuredTitle: string; featuredClaim: string } {
  if (candidateTrack === "working_professional" && linkedin.experience.length > 0) {
    const primaryExp = linkedin.experience[0];
    const title = `${primaryExp.title} at ${primaryExp.company}`;
    const highlight =
      primaryExp.highlights?.[0] ||
      `delivering production systems as ${primaryExp.title} at ${primaryExp.company}`;
    return { featuredTitle: title, featuredClaim: highlight };
  }

  if (academicProjects.length > 0) {
    return {
      featuredTitle: academicProjects[0],
      featuredClaim: academicProjects[0],
    };
  }

  if (internshipSummary && internshipSummary.trim().length > 15) {
    return {
      featuredTitle: internshipSummary.trim().slice(0, 90),
      featuredClaim: internshipSummary.trim().slice(0, 180),
    };
  }

  if (resumeText && resumeText.trim().length > 40) {
    const lines = resumeText
      .split(/\r?\n/)
      .map((l) => l.replace(/^[\s•\-*▪]+/, "").trim())
      .filter((l) => l.length >= 28 && l.length <= 180);

    const projectLine = lines.find((l) =>
      /\b(built|developed|implemented|designed|engineered|automated|configured|created|deployed|led|portal|crm|dashboard|system|pipeline|api|lwc|apex)\b/i.test(
        l
      )
    );
    if (projectLine) {
      return {
        featuredTitle: projectLine.slice(0, 88),
        featuredClaim: projectLine,
      };
    }
  }

  if (linkedin.experience.length > 0) {
    const exp = linkedin.experience[0];
    return {
      featuredTitle: `${exp.title} at ${exp.company}`,
      featuredClaim: exp.highlights?.[0] || `${exp.title} at ${exp.company}`,
    };
  }

  return {
    featuredTitle:
      candidateTrack === "working_professional"
        ? "Enterprise Production Implementation"
        : "End-to-End Capstone Engineering Project",
    featuredClaim:
      candidateTrack === "working_professional"
        ? "designing scalable production workflows, clean data models, and automated API integrations"
        : "building a full-lifecycle cloud/web capstone project with authentication, relational modeling, and automated workflows",
  };
}

export function buildCandidateInterviewContext(
  userId: number,
  options?: {
    jobId?: number | null;
    customRole?: string;
    customCompany?: string;
  }
): CandidateInterviewContext | null {
  const db = getDb();
  ensureInterviewTables(db);

  const linkedinProfile = ensureLinkedInProfileSync(userId);
  const userRow = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as
    | Record<string, unknown>
    | undefined;
  if (!userRow) return null;

  const profileRow = (db
    .prepare("SELECT * FROM student_profiles WHERE user_id = ?")
    .get(userId) || {}) as Record<string, unknown>;

  let jobRow: Record<string, unknown> | undefined;
  if (options?.jobId && Number(options.jobId) > 0) {
    jobRow = db
      .prepare("SELECT id, title, company, location, description, tags_json FROM jobs WHERE id = ?")
      .get(Number(options.jobId)) as Record<string, unknown> | undefined;
  }

  const fullName = String(userRow.full_name || linkedinProfile.fullName || "Candidate").trim();
  const firstName = fullName.split(/\s+/)[0] || "Candidate";
  const collegeBranch = String(
    userRow.college_branch ||
      linkedinProfile.education?.[0]?.degree ||
      "Computer Science & Engineering"
  ).trim();
  const graduationYear = String(userRow.graduation_year || "2026").trim();

  const rawTrack = String(profileRow.candidate_track || "").trim();
  const rawYearsExp = String(profileRow.years_of_experience || "").trim();
  const experienceLevel = String(profileRow.experience_level || "Fresher / Entry Level").trim();

  const candidateTrack = inferCandidateTrack(
    rawTrack,
    rawYearsExp,
    experienceLevel,
    linkedinProfile.totalExperience || "",
    linkedinProfile.headline || ""
  );

  const yearsOfExperience =
    rawYearsExp ||
    linkedinProfile.totalExperience ||
    (candidateTrack === "working_professional" ? "3+ Years" : "Graduating Fresher");

  const realLiExperience = (linkedinProfile.experience || []).filter(
    (exp) =>
      exp.company &&
      !/rn placement & technical cohort/i.test(exp.company)
  );

  const currentCompany = String(
    profileRow.current_company ||
      (candidateTrack === "working_professional" ? realLiExperience[0]?.company || "" : "")
  ).trim();
  const currentDesignation = String(
    profileRow.current_designation ||
      (candidateTrack === "working_professional" ? realLiExperience[0]?.title || "" : "")
  ).trim();
  const cgpa = String(profileRow.cgpa || "").trim();
  const noticePeriod = String(profileRow.notice_period || "Immediate / 30 Days").trim();
  const internshipSummary = String(profileRow.internship_summary || "").trim();
  const academicProjects = parseJsonStringArray(profileRow.academic_projects_json);

  const rawSkills = parseJsonStringArray(profileRow.skills_json);
  const combinedSkills = Array.from(
    new Set([...rawSkills, ...(linkedinProfile.topSkills || [])].filter(Boolean))
  );

  const targetRoles = parseJsonStringArray(profileRow.target_roles_json);
  const cleanHeadlineRole = String(profileRow.headline || linkedinProfile.headline || "")
    .split(/[|•—-]/)[0]
    .trim();

  const resolvedRole = String(
    options?.customRole?.trim() ||
      (jobRow?.title ? String(jobRow.title) : "") ||
      targetRoles[0] ||
      currentDesignation ||
      cleanHeadlineRole ||
      (combinedSkills.some((s) => /\b(salesforce|apex|lwc|soql)\b/i.test(s))
        ? candidateTrack === "working_professional"
          ? "Senior Salesforce Developer"
          : "Salesforce Developer"
        : combinedSkills.some((s) => /\b(pandas|machine learning|power bi|tableau|data science)\b/i.test(s))
          ? "Data & AI Engineer"
          : candidateTrack === "working_professional"
            ? "Senior Software Engineer"
            : "Software Engineer")
  ).trim();

  const resolvedCompany = String(
    options?.customCompany?.trim() ||
      (jobRow?.company ? String(jobRow.company) : "") ||
      "Hiring Engineering Panel"
  ).trim();

  const jobDescription = String(jobRow?.description || "");
  const jobTags = parseJsonStringArray(jobRow?.tags_json);
  const rawResumeText = String(profileRow.resume_text || "");
  const resumeText = isResumeIdentityVerified(
    rawResumeText,
    fullName,
    String(userRow.email || "")
  )
    ? rawResumeText
    : "";

  const sanitizedLinkedinProfile: LinkedInProfileRecord = {
    ...linkedinProfile,
    experience: realLiExperience,
    certifications: (linkedinProfile.certifications || []).filter(
      (c) =>
        c.name &&
        !/verified skill credential|rn placement/i.test(`${c.name} ${c.issuer || ""}`)
    ),
  };

  const techAligned = extractRelevantTechForTarget(
    {
      user_id: userId,
      full_name: fullName,
      email: String(userRow.email || ""),
      college_branch: collegeBranch,
      graduation_year: graduationYear,
      headline: String(profileRow.headline || sanitizedLinkedinProfile.headline || ""),
      resume_text: resumeText,
      skills: combinedSkills,
      target_roles: targetRoles,
      experience_level: experienceLevel,
      linkedin_profile: sanitizedLinkedinProfile,
    },
    {
      company: resolvedCompany,
      roleTitle: resolvedRole,
      jobDescription,
      jobTags,
    }
  );

  // Keep candidate's explicit profile skills prioritized first, enriched by target-aligned verified skills
  const verifiedStack =
    combinedSkills.length > 0
      ? Array.from(
          new Set([
            ...(jobRow ? techAligned.jdMatchedTech : []),
            ...rawSkills,
            ...techAligned.relevantTech,
            ...combinedSkills,
          ])
        ).slice(0, 8)
      : inferStarterSkillsFromProfile(resolvedRole, collegeBranch);

  const { domain: primaryDomain, label: domainLabel } = detectInterviewDomain(
    resolvedRole,
    jobDescription,
    verifiedStack
  );

  const { featuredTitle, featuredClaim } = extractResumeProjectSnippet(
    resumeText,
    academicProjects,
    internshipSummary,
    sanitizedLinkedinProfile,
    candidateTrack
  );

  const certifications = sanitizedLinkedinProfile.certifications
    .map((c) => c.name)
    .filter(Boolean);

  const educationSummary =
    sanitizedLinkedinProfile.education?.[0]
      ? `${sanitizedLinkedinProfile.education[0].degree} (${sanitizedLinkedinProfile.education[0].school})`
      : `${collegeBranch} (${graduationYear})`;

  return {
    userId,
    fullName,
    firstName,
    email: String(userRow.email || ""),
    headline: String(profileRow.headline || sanitizedLinkedinProfile.headline || resolvedRole),
    candidateTrack,
    trackLabel:
      candidateTrack === "working_professional"
        ? "💼 Working Professional Lateral Track"
        : "🎓 Passout Student Interview Track",
    collegeBranch,
    graduationYear,
    cgpa,
    academicProjects,
    internshipSummary,
    yearsOfExperience,
    currentCompany,
    currentDesignation,
    noticePeriod,
    experienceLevel,
    minSalary: String(profileRow.min_salary || "6 LPA"),
    resumeText,
    skills: combinedSkills,
    verifiedStack,
    targetRoles,
    targetRole: resolvedRole,
    targetCompany: resolvedCompany,
    targetJdText: jobDescription,
    primaryDomain,
    domainLabel,
    featuredProjectOrRole: featuredTitle,
    featuredHighlightClaim: featuredClaim,
    certifications,
    educationSummary,
    linkedinProfile: sanitizedLinkedinProfile,
  };
}

interface SkillFoundationEntry {
  matcher: RegExp;
  label: string;
  category: string;
  prompt: (role: string) => string;
  expectedKeywords: string[];
  focusHints: string[];
  modelAnswer: (ctx: CandidateInterviewContext) => string;
}

const SKILL_FOUNDATION_ONTOLOGY: SkillFoundationEntry[] = [
  {
    matcher: /salesforce|admin|sales cloud|service cloud|crm/i,
    label: "Salesforce Multi-Tenant Security & Sharing Architecture",
    category: "Salesforce Core Security",
    prompt: (role) =>
      `For a ${role} role, walk me through how Salesforce enforces object-level, field-level, and record-level security—specifically contrasting Organization-Wide Defaults (OWD), Role Hierarchies, Sharing Rules, and Profiles vs Permission Sets.`,
    expectedKeywords: [
      "OWD",
      "Permission Sets",
      "Profiles",
      "Role Hierarchy",
      "Sharing Rules",
      "Field-Level Security",
      "with sharing",
    ],
    focusHints: [
      "Separate Object/Field access (Profiles & Permission Sets) from Record access (OWD + Sharing)",
      "Explain baseline restriction with OWD (Private / Public Read Only) and opening up access",
      "Mention enforcing `with sharing` and FLS/CRUD checks (`WITH USER_MODE`) in Apex/LWC",
    ],
    modelAnswer: (ctx) =>
      `In Salesforce, security is layered into object/field permissions and record-level visibility. First, Profiles establish baseline object CRUD and login settings, while Permission Sets and Permission Set Groups extend functional access modularly alongside Field-Level Security (FLS). Second, for record-level visibility, Organization-Wide Defaults (OWD) lock down the most restrictive baseline—such as Private on sensitive CRM objects—and we selectively open visibility vertically via Role Hierarchies, laterally via Criteria/Owner Sharing Rules, and dynamically via Manual or Apex Managed Sharing. In my ${ctx.verifiedStack.slice(0, 3).join(", ")} implementations, I always enforce \`with sharing\` and \`WITH USER_MODE\` in SOQL/DML so custom code never bypasses admin governance.`,
  },
  {
    matcher: /apex|trigger|soql|sosl/i,
    label: "Apex Bulkification, Collections & SOQL Fundamentals",
    category: "Apex & SOQL Core",
    prompt: () =>
      `Explain why writing SOQL or DML inside a \`for\` loop fails in Salesforce's multi-tenant runtime, and walk through how you use Apex Collections (\`List\`, \`Set\`, \`Map\`) to bulkify a trigger handling 200 records at once.`,
    expectedKeywords: [
      "Governor Limits",
      "Bulkification",
      "100 SOQL",
      "150 DML",
      "Set",
      "Map",
      "Trigger.new",
    ],
    focusHints: [
      "Cite multi-tenant Governor Limits (100 sync SOQL queries, 150 DML statements per transaction)",
      "Collect parent/related IDs in a `Set<Id>` from `Trigger.new` before querying once into a `Map<Id, SObject>`",
      "Accumulate modified records in a `List<SObject>` and execute a single DML call outside the loop",
    ],
    modelAnswer: () =>
      `Because Salesforce runs on a shared multi-tenant architecture, each synchronous transaction enforces strict Governor Limits—specifically 100 SOQL queries, 150 DML statements, and 10,000 DML rows. When Data Loader or an API batch inserts 200 records, a trigger executes in chunks of 200; placing SOQL or DML inside a loop immediately throws \`LimitException: Too many SOQL queries: 101\`. To bulkify cleanly, I first iterate over \`Trigger.new\` to gather foreign keys into a \`Set<Id>\`, execute one selective SOQL query directly into a \`Map<Id, Account>\` for O(1) lookups inside the main loop, collect mutated records in a \`List<SObject>\`, and perform a single \`Database.update(recordsToUpdate, false)\` outside the loop with partial-success error logging.`,
  },
  {
    matcher: /lwc|lightning web|aura/i,
    label: "Lightning Web Components (LWC) Reactivity & Data Access",
    category: "LWC Core Foundations",
    prompt: () =>
      `In Lightning Web Components (LWC), when do you choose reactive \`@wire\` adapters over imperative Apex calls, and how do parent-to-child \`@api\` properties differ from child-to-parent \`CustomEvent\` communication?`,
    expectedKeywords: [
      "@wire",
      "Imperative Apex",
      "@api",
      "CustomEvent",
      "Lightning Data Service",
      "@AuraEnabled",
      "cacheable=true",
    ],
    focusHints: [
      "Contrast read-only reactive caching (`@wire` + `cacheable=true`) vs user-triggered mutations (imperative Promises)",
      "Explain unidirectional data flow: `@api` down to child, `this.dispatchEvent(new CustomEvent(...))` up to parent",
      "Mention `refreshApex` or Lightning Message Service (LMS) when cross-DOM siblings coordinate",
    ],
    modelAnswer: () =>
      `In LWC, I default to \`@wire\` with Lightning Data Service (LDS) or \`@AuraEnabled(cacheable=true)\` Apex whenever rendering reactive, read-heavy data because LDS automatically caches responses client-side, respects FLS/sharing, and invalidates stale views cleanly via \`refreshApex\`. Conversely, I use imperative Apex calls (\`async/await\`) when executing DML mutations, button-click actions, or parameterized calls that must bypass client cache. For component communication, LWC enforces strict unidirectional data flow: parents pass immutable properties down via public \`@api\` fields, children notify parents upward by dispatching \`new CustomEvent('select', { detail })\`, and unrelated components across the page communicate over Lightning Message Service (LMS).`,
  },
  {
    matcher: /fsl|field service|flow|flows/i,
    label: "Declarative Flows & Field Service / Automation Foundations",
    category: "Salesforce Automation & FSL",
    prompt: () =>
      `Compare Salesforce Before-Save Record-Triggered Flows, After-Save Flows, and Apex Triggers—how do you decide which automation tool owns a business rule without creating maintenance chaos?`,
    expectedKeywords: [
      "Before-Save Flow",
      "After-Save Flow",
      "Apex Trigger",
      "Fast Field Updates",
      "Order of Execution",
      "Subflow",
      "Bulk",
    ],
    focusHints: [
      "Before-Save Flows ('Fast Field Updates') update same-record fields ~10x faster without extra DML",
      "After-Save Flows handle related-record updates, notifications, and declarative orchestration",
      "Reserve Apex Triggers for complex Map/Set cross-object logic, custom sharing, or high-scale governor control",
    ],
    modelAnswer: () =>
      `I follow a strict automation governance matrix aligned with Salesforce's Order of Execution. For same-record field defaults or status updates, Before-Save Record-Triggered Flows (Fast Field Updates) are my first choice because they run before database commit without consuming an extra DML cycle. For declarative related-record updates, approval launches, or outbound messages, I use structured After-Save Flows with clear entry conditions and fault paths. However, when logic requires complex nested \`Map<Id, List<SObject>>\` aggregations, dynamic SOQL, custom transaction rollback control, or high-volume batch performance, I encapsulate it inside a single-trigger-per-object Apex handler so admins and developers never step on competing automations.`,
  },
  {
    matcher: /react|next\.js|nextjs|redux|tailwind|frontend/i,
    label: "React Rendering, Hooks & Next.js Component Fundamentals",
    category: "React & Next.js Core",
    prompt: () =>
      `Walk through how React reconciles state updates across renders, common bugs caused by \`useEffect\` dependency arrays or stale closures, and how Next.js Server Components improve initial page load performance.`,
    expectedKeywords: [
      "Virtual DOM",
      "Reconciliation",
      "useEffect",
      "Stale Closure",
      "Server Components",
      "Hydration",
      "Key Prop",
    ],
    focusHints: [
      "Explain immutable state updates triggering render diffing and why stable list `key` props matter",
      "Highlight `useEffect` cleanup functions (`AbortController` / timers) and exhaustive dependencies",
      "Contrast zero-bundle Next.js Server Components (RSC) fetching close to the DB vs interactive `'use client'` boundaries",
    ],
    modelAnswer: () =>
      `When state updates immutably in React, React schedules a render pass, diffs the new element tree against the previous fiber tree via reconciliation using stable \`key\` props, and commits minimal DOM mutations. Most \`useEffect\` bugs happen when developers use effects for derived state instead of computing values during render, omit dependencies causing stale closures over old state, or forget cleanup functions like \`AbortController.abort()\` on unmount—leading to race conditions. In Next.js App Router, keeping data-fetching layouts as React Server Components executes queries securely on the server with zero client JS bundle overhead, hydrating only compact \`'use client'\` interactive islands.`,
  },
  {
    matcher: /javascript|typescript|es6|js|ts/i,
    label: "JavaScript Event Loop, Async Promises & TypeScript Safety",
    category: "JavaScript & TypeScript Core",
    prompt: () =>
      `Explain how the JavaScript Event Loop coordinates the Call Stack, Microtask Queue (\`Promise\` / \`async-await\`), and Macrotask Queue (\`setTimeout\` / I/O), and how TypeScript discriminated unions prevent runtime \`undefined\` crashes.`,
    expectedKeywords: [
      "Event Loop",
      "Call Stack",
      "Microtask",
      "Promise",
      "async/await",
      "TypeScript",
      "Discriminated Union",
    ],
    focusHints: [
      "Clarify single-threaded Call Stack draining ALL Microtasks (`Promise.then`) before picking the next Macrotask",
      "Mention running independent async operations concurrently with `Promise.all` instead of sequential `await` waterfalls",
      "Show how TypeScript narrowing / discriminated unions (`status: 'loading' | 'success' | 'error'`) guarantee compile-time safety",
    ],
    modelAnswer: () =>
      `JavaScript executes synchronously on a single-threaded Call Stack while offloading timers and network I/O to the host runtime. On every tick of the Event Loop, once the Call Stack empties, the engine drains the entire Microtask Queue—including resolved \`Promise\` callbacks and \`await\` continuations—before executing the next Macrotask such as \`setTimeout\`. In production code, I avoid sequential \`await\` waterfalls by parallelizing independent requests with \`Promise.allSettled\`. Pairing this with TypeScript strict mode and discriminated unions—like \`{ ok: true; data: T } | { ok: false; error: string }\`—forces exhaustive type narrowing before accessing fields, eliminating \`Cannot read properties of undefined\` crashes in production.`,
  },
  {
    matcher: /node|express|rest|graphql|api|backend/i,
    label: "REST API Design, Idempotency & Stateless Auth Security",
    category: "Backend & API Core",
    prompt: () =>
      `What makes a REST API truly production-grade—specifically around HTTP method semantics, idempotency, status codes, input validation, and securing endpoints with JWT / HttpOnly session cookies?`,
    expectedKeywords: [
      "Idempotency",
      "Status Codes",
      "Validation",
      "HttpOnly Cookie",
      "JWT",
      "Rate Limiting",
      "CORS",
    ],
    focusHints: [
      "Distinguish idempotent methods (`GET`, `PUT`, `DELETE`) from non-idempotent `POST` (and using Idempotency-Key headers)",
      "Use accurate HTTP codes (`200/201`, `400` validation, `401` unauthenticated, `403` forbidden, `429` rate limit)",
      "Explain why `HttpOnly; SameSite=Lax; Secure` cookies protect session tokens from XSS theft compared to `localStorage`",
    ],
    modelAnswer: () =>
      `A production-grade REST API starts with predictable resource contracts and strict HTTP semantics: \`GET\`, \`PUT\`, and \`DELETE\` remain idempotent, while \`POST\` mutations that create orders or trigger emails accept an \`Idempotency-Key\` so network retries never duplicate side effects. Every boundary validates payloads via schema validators before touching business logic, returning precise status codes—\`400\` for malformed input, \`401\` vs \`403\` for authentication vs RBAC authorization, and \`429\` under rate limiting. For browser auth, storing signed session/JWT tokens in \`HttpOnly\`, \`Secure\`, \`SameSite=Lax\` cookies blocks XSS token exfiltration that plagues \`localStorage\`.`,
  },
  {
    matcher: /sql|postgres|mysql|sqlite|database|mongodb/i,
    label: "Relational SQL Indexing, Joins & ACID Transactions",
    category: "SQL & Database Core",
    prompt: () =>
      `Explain ACID database transactions, when a query planner chooses a B-Tree index scan vs a full table scan, and how you write safe parameterized queries that prevent SQL injection while maintaining fast \`JOIN\` performance.`,
    expectedKeywords: [
      "ACID",
      "B-Tree Index",
      "Composite Index",
      "EXPLAIN",
      "Parameterized Query",
      "Foreign Key",
      "Transaction",
    ],
    focusHints: [
      "Define Atomicity, Consistency, Isolation, Durability in real multi-step writes",
      "Explain composite B-Tree index leftmost-prefix selectivity and avoiding functions on indexed columns in `WHERE`",
      "Always bind parameters (`?` / `$1`) instead of string concatenation to eliminate SQL injection",
    ],
    modelAnswer: () =>
      `ACID guarantees that multi-table writes—such as recording a payment and updating subscription quota—commit atomically or roll back completely without partial corruption, isolated from concurrent reads. For query speed, relational engines use B-Tree indexes in O(log N) time when \`WHERE\` and \`JOIN\` predicates match high-cardinality columns following the composite leftmost-prefix rule; wrapping an indexed column in \`LOWER(col)\` without a functional index forces a costly full sequential scan, which I verify using \`EXPLAIN ANALYZE\`. Finally, every query uses prepared parameterized placeholders (\`?\` or \`$1\`) so user input is treated strictly as data, completely neutralizing SQL injection.`,
  },
  {
    matcher: /python|fastapi|django|flask|pandas|data|ai|ml/i,
    label: "Python Runtime Efficiency, Data Structures & API Contracts",
    category: "Python & Data Core",
    prompt: () =>
      `In Python engineering, how do hash-based \`dict\`/\`set\` lookups, generators/iterators for large datasets, and typed schema validation (\`Pydantic\` / \`FastAPI\`) work together to keep services fast and memory-safe?`,
    expectedKeywords: [
      "Generator",
      "O(1) Lookup",
      "Memory",
      "Pydantic",
      "Asyncio",
      "Type Hints",
      "Batching",
    ],
    focusHints: [
      "Contrast O(1) `set`/`dict` membership lookups against O(N) list scans",
      "Explain lazy generators (`yield`) streaming millions of rows in constant memory vs materializing huge lists",
      "Highlight runtime boundary validation with Pydantic/type annotations and async I/O concurrency",
    ],
    modelAnswer: () =>
      `In Python services, algorithmic and memory discipline matter hugely. Replacing nested list membership checks with \`set\` or \`dict\` hash maps drops lookup complexity from O(N²) to O(N). When processing large CSV/ETL streams or database cursors, I use lazy generators (\`yield\`) and chunked iterators so 1M+ rows flow in constant O(1) memory instead of exhausting RAM. At the service boundary, pairing FastAPI async I/O handlers with strict Pydantic models validates and coerces incoming JSON schemas automatically, catching malformed payloads with clear 422 diagnostics before downstream database writes.`,
  },
  {
    matcher: /java|spring|kotlin|hibernate/i,
    label: "Java Memory/Collections & Spring Boot IoC Fundamentals",
    category: "Java & Spring Core",
    prompt: () =>
      `Explain how Java \`HashMap\` handles collisions and \`equals()\`/\`hashCode()\` contracts internally, and how Spring Boot Dependency Injection (\`IoC\`) and \`@Transactional\` simplify testable enterprise services.`,
    expectedKeywords: [
      "HashMap",
      "hashCode",
      "equals",
      "Dependency Injection",
      "Spring Boot",
      "@Transactional",
      "Thread Safety",
    ],
    focusHints: [
      "Explain bucket hashing, treeification at threshold 8, and why mutable keys or broken `equals/hashCode` lose entries",
      "Note `ConcurrentHashMap` for multi-threaded singleton Spring beans",
      "Show how constructor injection enables clean unit testing with mocks and `@Transactional` manages rollback on runtime exceptions",
    ],
    modelAnswer: () =>
      `Internally, Java's \`HashMap\` computes a key's \`hashCode()\` to locate an array bucket and uses \`equals()\` to resolve collisions—converting linked buckets into balanced red-black trees once bucket size exceeds 8 for O(log N) worst-case lookup. Breaking the \`equals/hashCode\` contract causes silent lookup failures, and inside multi-threaded Spring singleton services I always replace \`HashMap\` with \`ConcurrentHashMap\`. Spring Boot's IoC container wires dependencies via constructor injection so services remain immutable and trivially unit-testable without booting the full context, while declarative \`@Transactional\` proxies wrap multi-repository writes in atomic rollback boundaries.`,
  },
  {
    matcher: /docker|aws|cloud|ci\/cd|git|kubernetes|devops/i,
    label: "Containerization, CI/CD Pipelines & Cloud Least-Privilege",
    category: "Cloud & DevOps Core",
    prompt: () =>
      `Walk me through how Docker multi-stage builds, automated CI/CD quality gates, and IAM least-privilege secrets management prevent "works on my machine" failures and production security leaks.`,
    expectedKeywords: [
      "Docker",
      "Multi-Stage Build",
      "CI/CD",
      "Least Privilege",
      "Environment Variables",
      "Health Check",
      "Rollback",
    ],
    focusHints: [
      "Explain multi-stage Dockerfiles separating compile/build toolchains from minimal non-root runtime images",
      "Include CI gates (typecheck, lint, unit tests, migration dry-run) before automated staging/prod deploy",
      "Keep credentials out of Git using secret managers / encrypted env vars and scoped IAM roles",
    ],
    modelAnswer: () =>
      `To eliminate environment drift, I package services using multi-stage Dockerfiles—compiling TypeScript/artifacts in a builder stage and copying only production artifacts into a minimal non-root runtime image with health checks. Every pull request runs deterministic CI gates—\`tsc --noEmit\`, linting, unit/integration tests, and dependency audits—before promoting immutable artifacts to staging and production with instant rollback tags. Secrets never touch source control or client bundles; instead, workloads assume scoped IAM roles with least-privilege permissions and read rotated credentials from encrypted environment stores.`,
  },
  {
    matcher: /pandas|numpy|machine learning|deep learning|power bi|tableau|analytics|scikit|pytorch|tensorflow|genai|llm/i,
    label: "Data Analytics, Vectorization & ML Evaluation Rigor",
    category: "Data Science & Analytics Core",
    prompt: (role) =>
      `For a ${role} mandate, explain how vectorized DataFrame transformations outperform row-by-row loops, how you guard against train-test data leakage or metric distortion on imbalanced datasets, and how you keep BI/analytics KPIs accurate.`,
    expectedKeywords: [
      "Vectorization",
      "Data Leakage",
      "Precision",
      "Recall",
      "Cross-Validation",
      "Missing Values",
      "Aggregation",
    ],
    focusHints: [
      "Contrast C-backed vectorized Pandas/NumPy operations against slow Python `iterrows()` loops",
      "Explain fitting scalers/imputers strictly on training folds (never full dataset) and using Precision-Recall / F1 / ROC-AUC over raw accuracy",
      "Highlight validating schema nulls, grain consistency, and DAX/SQL reconciliation in BI dashboards",
    ],
    modelAnswer: () =>
      `In analytical and ML workflows, replacing row-level \`iterrows()\` loops with vectorized Pandas/NumPy operations executes over contiguous C arrays, routinely accelerating transformations 50x while cutting memory overhead. When training predictive models, I fit imputers, encoders, and feature scalers strictly inside cross-validation training Pipelines so zero future/test statistics leak into validation, and evaluate imbalanced business outcomes with Precision-Recall AUC and F1 rather than misleading raw accuracy. For executive Power BI / Tableau dashboards, I enforce single-source-of-truth Star Schema measures reconciled directly against SQL validation queries.`,
  },
  {
    matcher: /selenium|playwright|cypress|qa|testing|junit|jest/i,
    label: "Automated Testing Pyramid, Flake Elimination & CI Gates",
    category: "Quality Engineering & Automation",
    prompt: () =>
      `Walk through how you structure the Testing Pyramid across unit, API integration, and end-to-end browser tests (` +
      `Playwright / Selenium / Jest), and how you eliminate flaky timing failures in CI pipelines.`,
    expectedKeywords: [
      "Testing Pyramid",
      "Auto-Waiting",
      "Deterministic",
      "Locators",
      "API Mocking",
      "Assertions",
      "CI Gate",
    ],
    focusHints: [
      "Balance fast unit + API contract tests (80%) with high-value critical-path E2E journeys (20%)",
      "Eliminate flaky `sleep()` calls using accessible role locators (`getByRole`), explicit web-first assertions, and isolated test fixtures",
      "Capture trace/screenshot artifacts automatically on failure in CI",
    ],
    modelAnswer: () =>
      `I design test suites around a fast, deterministic Testing Pyramid: fast unit tests validate pure domain edge cases, API integration tests verify auth/DB contracts, and focused Playwright/Selenium E2E specs cover mission-critical user journeys. To eradicate CI flakiness, I ban hardcoded \`sleep()\` waits in favor of web-first auto-retrying assertions and resilient semantic locators (\`getByRole\`, \`data-testid\`), seed isolated per-worker test data so parallel specs never collide, and attach trace + DOM snapshots on any failed assertion.`,
  },
];

function buildSkillFoundationQuestion(
  skillName: string,
  slotNumber: 1 | 2,
  usedCategories: Set<string>,
  ctx: CandidateInterviewContext,
  questionIndex: number,
  totalQuestions: number,
  timeLimitSec: number
): InterviewQuestion {
  const matchedEntry = SKILL_FOUNDATION_ONTOLOGY.find(
    (item) => item.matcher.test(skillName) && !usedCategories.has(item.category)
  );

  // Never fall back to an unrelated domain (such as Salesforce) when a candidate has a custom/specialized skill!
  if (!matchedEntry) {
    const dynamicCategory = `Core Skill #${slotNumber} · ${skillName} Fundamentals`;
    usedCategories.add(dynamicCategory);
    const dynamicPrompt = `You listed ${skillName} among your top skills for ${ctx.targetRole}. Walk me through the core architectural concepts of ${skillName}, how you applied it hands-on in "${ctx.featuredProjectOrRole}", and two common production pitfalls or edge cases you actively guard against.`;
    const dynamicKeywords = [
      skillName,
      "Architecture",
      "Performance",
      "Validation",
      "Edge Cases",
      "Testing",
    ];
    const dynamicHints = [
      `Explain the core execution model and primary trade-offs of ${skillName}`,
      `Walk through a concrete implementation from "${ctx.featuredProjectOrRole}"`,
      `Highlight 1–2 production edge cases, validation guards, or performance optimizations`,
    ];
    const dynamicModel = `In my work on "${ctx.featuredProjectOrRole}", I relied on ${skillName} as a core pillar of our ${ctx.targetRole} workflow. Architecturally, I focus on clean modular boundaries, strict input validation, and predictable state/resource management so ${skillName} modules remain easy to test and extend. The two biggest production pitfalls I actively guard against are unhandled boundary inputs and performance degradation under concurrent load—which I mitigate through automated validation checks, structured error handling, and benchmarked regression tests.`;

    return {
      id: `L1_Q${questionIndex + 1}`,
      index: questionIndex,
      questionNumber: questionIndex + 1,
      totalQuestions,
      level: 1,
      category: dynamicCategory,
      difficulty: "Foundation",
      prompt: dynamicPrompt,
      question: dynamicPrompt,
      spokenIntro:
        slotNumber === 1
          ? `Great context. Let's test your #1 verified skill area—${skillName}.`
          : `Nice. Now let's check your second core foundation around ${skillName}.`,
      timeLimitSec,
      expectedKeywords: dynamicKeywords,
      focusHints: dynamicHints,
      expectedFocusHints: dynamicHints,
      starterOutline: `In ${skillName}, my engineering approach covers three parts:\n1. Core Mechanism & Design: How ${skillName} structures data/workflows cleanly.\n2. Hands-On Proof (${ctx.featuredProjectOrRole}): Specific module I built and the measurable result.\n3. Production Guardrails: Validation, error recovery, and performance testing.`,
      modelAnswer: dynamicModel,
      referenceAnswer: dynamicModel,
      isFollowUp: false,
    };
  }

  const entry = matchedEntry;
  usedCategories.add(entry.category);
  const promptText = entry.prompt(ctx.targetRole);
  const modelAns = entry.modelAnswer(ctx);

  return {
    id: `L1_Q${questionIndex + 1}`,
    index: questionIndex,
    questionNumber: questionIndex + 1,
    totalQuestions,
    level: 1,
    category: `Core Skill #${slotNumber} · ${entry.category}`,
    difficulty: "Foundation",
    prompt: promptText,
    question: promptText,
    spokenIntro:
      slotNumber === 1
        ? `Great context. Let's test your #1 verified skill area—${skillName}.`
        : `Nice. Now let's check your second core foundation around ${skillName}.`,
    timeLimitSec,
    expectedKeywords: entry.expectedKeywords,
    focusHints: entry.focusHints,
    expectedFocusHints: entry.focusHints,
    starterOutline: `In ${skillName}, the core architecture works in three parts:\n1. Mechanism & Rules: [${entry.expectedKeywords.slice(0, 3).join(", ")}]\n2. How I implemented it in my ${ctx.featuredProjectOrRole}: [Concrete example]\n3. Edge cases & production guardrails: [${entry.expectedKeywords.slice(3, 6).join(", ")}]`,
    modelAnswer: modelAns,
    referenceAnswer: modelAns,
    isFollowUp: false,
  };
}

function makeQuestion(params: {
  id: string;
  index: number;
  totalQuestions: number;
  level: number;
  category: string;
  difficulty: InterviewQuestion["difficulty"];
  prompt: string;
  spokenIntro: string;
  timeLimitSec: number;
  expectedKeywords: string[];
  focusHints: string[];
  starterOutline: string;
  modelAnswer: string;
}): InterviewQuestion {
  return {
    id: params.id,
    index: params.index,
    questionNumber: params.index + 1,
    totalQuestions: params.totalQuestions,
    level: params.level,
    category: params.category,
    difficulty: params.difficulty,
    prompt: params.prompt,
    question: params.prompt,
    spokenIntro: params.spokenIntro,
    timeLimitSec: params.timeLimitSec,
    expectedKeywords: params.expectedKeywords,
    focusHints: params.focusHints,
    expectedFocusHints: params.focusHints,
    starterOutline: params.starterOutline,
    modelAnswer: params.modelAnswer,
    referenceAnswer: params.modelAnswer,
    isFollowUp: false,
  };
}

/**
 * Generates the exact 4-question (Levels 1-5) or 5-question (Level 6 PRO)
 * interview script grounded in the candidate's persona, Resume, LinkedIn, and Target Role.
 */
export function generateStageQuestions(
  level: number,
  ctx: CandidateInterviewContext
): InterviewQuestion[] {
  const bp = getBlueprint(level);
  const t = bp.timeLimitSec;
  const top1 = ctx.verifiedStack[0] || "Core Engineering";
  const top2 = ctx.verifiedStack[1] || "SQL & REST APIs";
  const top3 = ctx.verifiedStack[2] || "Cloud Architecture";
  const stackLabel = ctx.verifiedStack.slice(0, 4).join(", ");
  const companyRef =
    ctx.currentCompany || ctx.linkedinProfile.experience?.[0]?.company || "my recent project team";
  const certLine =
    ctx.certifications.length > 0
      ? `backed by ${ctx.certifications.slice(0, 2).join(" and ")}`
      : `grounded in hands-on ${stackLabel} builds`;

  // =========================================================================
  // LEVEL 1: Elevator Pitch, Resume & Core Foundations (4 Qs, 90s)
  // =========================================================================
  if (level === 1) {
    const q1Prompt =
      ctx.candidateTrack === "working_professional"
        ? `Welcome ${ctx.firstName}! Give me a crisp 60-to-90 second executive introduction covering your ${ctx.yearsOfExperience} journey${
            ctx.currentDesignation || ctx.currentCompany
              ? `—including your work as ${ctx.currentDesignation || "Engineer"}${
                  ctx.currentCompany ? ` at ${ctx.currentCompany}` : ""
                }`
              : ""
          }, your core ${stackLabel} strengths, measurable production impact, and why you are targeting ${ctx.targetRole} at ${ctx.targetCompany}.`
        : `Welcome ${ctx.firstName}! Walk me through a sharp 60-to-90 second introduction covering your ${ctx.graduationYear} ${ctx.collegeBranch} background${
            ctx.cgpa ? ` (CGPA: ${ctx.cgpa})` : ""
          }, your hands-on ${stackLabel} capstone/internship work, and why you are excited to join ${ctx.targetCompany} as a ${ctx.targetRole}.`;

    const q1Model =
      ctx.candidateTrack === "working_professional"
        ? `I am ${ctx.fullName}, a ${ctx.currentDesignation || ctx.targetRole} bringing ${ctx.yearsOfExperience} of hands-on production experience across ${stackLabel}, ${certLine}. Most recently at ${companyRef}, I owned end-to-end delivery of scalable business workflows, governor-safe backend logic, and resilient API integrations—consistently improving release reliability and reducing manual operational overhead by over 35%. I am targeting the ${ctx.targetRole} mandate at ${ctx.targetCompany} because my production background maps directly to your stack, allowing me to contribute clean architecture and immediate velocity from week one.`
        : `I am ${ctx.fullName}, a ${ctx.graduationYear} ${ctx.collegeBranch} graduate${
            ctx.cgpa ? ` with a ${ctx.cgpa} academic record` : ""
          } specializing in ${stackLabel}, ${certLine}. Over the past year, I translated classroom fundamentals into production-style engineering through ${ctx.featuredProjectOrRole}, where I built end-to-end data models, secure workflows, and automated validations. I am eager to start my career as a ${ctx.targetRole} at ${ctx.targetCompany} because I love building reliable user-facing systems and am ready to contribute from day one with high ownership.`;

    const q2Prompt = `Looking directly at your profile, you highlighted "${ctx.featuredProjectOrRole}". Walk me through the problem statement, the exact technical architecture you personally built using ${top1} and ${top2}, the trickiest challenge you solved, and the measurable result.`;

    const q2Model = `In "${ctx.featuredProjectOrRole}", our core goal was solving ${ctx.featuredHighlightClaim}. I owned the architecture across ${stackLabel}: first, I designed a normalized schema and strict role-based security boundaries; second, I implemented bulk-safe / modular ${top1} business logic paired with responsive ${top2} interfaces; and third, I added automated validation and error telemetry. The hardest challenge was keeping response latency fast and avoiding limit/concurrency bottlenecks under batch updates, which I resolved by batching lookups in indexed maps—cutting processing time by ~45% with zero post-deployment regressions.`;

    const usedCats = new Set<string>();
    const q3 = buildSkillFoundationQuestion(top1, 1, usedCats, ctx, 2, 4, t);
    const q4 = buildSkillFoundationQuestion(top2, 2, usedCats, ctx, 3, 4, t);

    return [
      makeQuestion({
        id: "L1_Q1",
        index: 0,
        totalQuestions: 4,
        level: 1,
        category:
          ctx.candidateTrack === "working_professional"
            ? "Lateral Executive Elevator Pitch"
            : "Campus Passout Elevator Pitch",
        difficulty: "Foundation",
        prompt: q1Prompt,
        spokenIntro: "Let's kick off Stage 1 with your signature elevator pitch.",
        timeLimitSec: t,
        expectedKeywords: [
          top1,
          top2,
          ctx.candidateTrack === "working_professional" ? "experience" : ctx.graduationYear,
          "impact",
          "production",
          ctx.targetRole.split(/\s+/)[0] || "Role",
        ],
        focusHints:
          ctx.candidateTrack === "working_professional"
            ? [
                `Lead with your ${ctx.yearsOfExperience} tenure, ${companyRef}, and core ${top1}/${top2} specialization`,
                "Cite 1–2 concrete production outcomes or metrics (% latency, automation, scale)",
                `Connect your specialization directly to ${ctx.targetRole} at ${ctx.targetCompany}`,
              ]
            : [
                `State your ${ctx.graduationYear} degree/branch${ctx.cgpa ? ` & ${ctx.cgpa} CGPA` : ""} and ${top1}/${top2} focus`,
                `Highlight your real hands-on build (${ctx.featuredProjectOrRole}) with a concrete result`,
                `Close with why ${ctx.targetRole} at ${ctx.targetCompany} fits your day-1 strengths`,
              ],
        starterOutline:
          ctx.candidateTrack === "working_professional"
            ? `1. Experience & Current Role: I bring ${ctx.yearsOfExperience} as ${ctx.currentDesignation || ctx.targetRole} at ${companyRef} specializing in ${stackLabel}.\n2. Production Impact: Built and scaled [key workflow], improving [metric % / reliability].\n3. Why ${ctx.targetCompany}: Ready to bring immediate ${top1} + ${top2} ownership to your ${ctx.targetRole} team.`
            : `1. Academic & Tech Profile: ${ctx.graduationYear} ${ctx.collegeBranch} graduate focused on ${stackLabel}.\n2. Hands-On Project Proof: Built ${ctx.featuredProjectOrRole}, implementing [core modules & outcome].\n3. Career Goal: Excited to contribute immediately as a ${ctx.targetRole} at ${ctx.targetCompany}.`,
        modelAnswer: q1Model,
      }),
      makeQuestion({
        id: "L1_Q2",
        index: 1,
        totalQuestions: 4,
        level: 1,
        category: "Resume & LinkedIn Deep-Dive",
        difficulty: "Foundation",
        prompt: q2Prompt,
        spokenIntro: "Now let's zoom directly into a real highlight from your profile.",
        timeLimitSec: t,
        expectedKeywords: [top1, top2, "architecture", "validation", "performance", "testing"],
        focusHints: [
          "State the exact business/user problem in 1–2 crisp sentences (Situation & Task)",
          `Explain YOUR personal engineering contributions in ${top1} & ${top2} (not just "we")`,
          "Quantify the outcome (speed, accuracy, records handled, or user adoption)",
        ],
        starterOutline: `Situation & Goal: In ${ctx.featuredProjectOrRole}, we needed to solve [core problem].\nMy Technical Actions: Using ${top1} and ${top2}, I designed [data model / API / automation] and handled [tricky edge case].\nMeasurable Result: Delivered [X% faster / zero errors / N users or records].`,
        modelAnswer: q2Model,
      }),
      q3,
      q4,
    ];
  }

  // =========================================================================
  // LEVEL 2: Technical Stack Deep-Dive (4 Qs, 120s)
  // =========================================================================
  if (level === 2) {
    if (ctx.primaryDomain === "salesforce") {
      return [
        makeQuestion({
          id: "L2_Q1",
          index: 0,
          totalQuestions: 4,
          level: 2,
          category: "Apex Trigger Framework & Order of Execution",
          difficulty: "Deep-Dive",
          prompt:
            "Walk me through the exact Salesforce Save Order of Execution when a record is updated, and explain how you architect an enterprise Single-Trigger-Per-Object framework with recursion prevention.",
          spokenIntro: "Welcome to Stage 2. Let's go under the hood of Salesforce execution internals.",
          timeLimitSec: t,
          expectedKeywords: [
            "Before-Save Flow",
            "Before Trigger",
            "Validation Rules",
            "After Trigger",
            "After-Save Flow",
            "Roll-Up Summary",
            "Handler Pattern",
            "Recursion",
          ],
          focusHints: [
            "Sequence: System Validation -> Before-Save Flows -> Before Triggers -> Custom Validation Rules -> Duplicate Rules -> Save (no commit) -> After Triggers -> Assignment/Workflow -> After-Save Flows -> Roll-Up Summary -> Commit",
            "Enforce one trigger per SObject delegating `beforeInsert/beforeUpdate/afterUpdate` to a dedicated Handler class",
            "Guard recursion using a `Set<Id>` of processed record IDs per operation rather than a naive `boolean` flag that breaks 200+ record batches!",
          ],
          starterOutline: `1. Save Order of Execution: Before-Save Flows -> Before Triggers -> Validation Rules -> DB Save -> After Triggers -> After-Save Flows -> Roll-Ups -> Commit.\n2. Single-Trigger Handler Architecture: Logicless trigger routing context variables to Service/Domain classes.\n3. Batch-Safe Recursion Guard: Using static Set<Id> per trigger context instead of a simple boolean.`,
          modelAnswer:
            "When a record saves in Salesforce, the platform loads original values, runs system checks, executes Before-Save Record-Triggered Flows, runs `before` Apex Triggers, evaluates Custom Validation and Duplicate Rules, writes to the database without committing, fires `after` Apex Triggers (where `RecordId` is available), runs Assignment/Auto-Response/Workflow rules, executes After-Save Flows and Entitlement/Roll-Up Summary calculations (which can re-trigger parent saves), and finally commits before firing post-commit async jobs. To keep this predictable, I enforce a strict Single-Trigger-Per-Object handler pattern supported by Custom Metadata bypass switches, and I prevent infinite recursion with a transaction-scoped `Map<TriggerOperation, Set<Id>>` rather than a static boolean—because a naive boolean skips records 201–400 during bulk API chunks!",
        }),
        makeQuestion({
          id: "L2_Q2",
          index: 1,
          totalQuestions: 4,
          level: 2,
          category: "Governor Limits, Selective SOQL & Heap Optimization",
          difficulty: "Deep-Dive",
          prompt:
            "Suppose an Account hierarchy has 350,000 Contact/WorkOrder records and your query or batch hits non-selective SOQL / Heap Size limits. How do you make SOQL queries selective on large data volumes (LDV) and stay well under Governor Limits?",
          spokenIntro: "Next, let's test Large Data Volume selectivity and Governor Limit engineering.",
          timeLimitSec: t,
          expectedKeywords: [
            "Selective Query",
            "Indexed Fields",
            "External ID",
            "Skinny Table",
            "SOQL For Loop",
            "Heap Size",
            "Governor Limits",
          ],
          focusHints: [
            "Explain Salesforce Query Optimizer selectivity thresholds (<10% of first 1M rows) using indexed fields (`Id`, `Name`, `OwnerId`, Lookups, `External ID`)",
            "Avoid leading `%wildcard` LIKE filters, `!=`, or `NOT IN` null traps that force full table scans",
            "Use streaming SOQL `for (List<Contact> chunk : [SELECT ...])` loops to keep Heap under 6MB sync / 12MB async",
          ],
          starterOutline: `1. Making SOQL Selective: Filter on indexed fields / External IDs and avoid leading wildcards or negative operators.\n2. Controlling Heap & CPU: Use streaming chunked SOQL for-loops (200 records per chunk) instead of materializing 50,000 rows in memory.\n3. LDV Scaling: Skinny tables, archive policies, and Queueable/Batchable offloading.`,
          modelAnswer:
            "On objects exceeding 200,000+ rows, non-selective SOQL throws `QUERY_TIMEOUT` or `Non-selective query against large object type`. To satisfy the Query Optimizer's selectivity threshold (under 10% of the first million rows), I filter strictly on standard or custom indexed columns—such as `Id`, `RecordTypeId`, Lookups, `SystemModstamp`, or custom `External ID` fields—and eliminate leading `%` wildcards and `!= null` negative operators. To prevent breaching the 6MB synchronous / 12MB asynchronous Heap limit when iterating tens of thousands of rows, I use chunked SOQL `for (List<WorkOrder> scope : [SELECT Id, Status FROM WorkOrder WHERE ...])` loops so Salesforce streams 200-record batches without holding all 50,000 records in memory simultaneously.",
        }),
        makeQuestion({
          id: "L2_Q3",
          index: 2,
          totalQuestions: 4,
          level: 2,
          category: "LWC Architecture, LMS & Security Enforcement",
          difficulty: "Deep-Dive",
          prompt:
            "Design a high-performance Lightning Web Component workspace where sibling components share filter state on a Lightning Record Page, handle optimistic UI / error states cleanly, and enforce CRUD/FLS security end-to-end.",
          spokenIntro: "Now let's look at enterprise LWC state and security architecture.",
          timeLimitSec: t,
          expectedKeywords: [
            "Lightning Message Service",
            "@wire",
            "refreshApex",
            "Shadow DOM",
            "WITH USER_MODE",
            "Security.stripInaccessible",
            "Lightning Data Service",
          ],
          focusHints: [
            "Coordinate independent sibling LWCs on a FlexiPage using a Lightning Message Service (`LMS`) channel (`publish`/`subscribe`/`APPLICATION_SCOPE`)",
            "Combine `@wire` LDS caching with `notifyRecordUpdateAvailable` / `refreshApex` after imperative mutations",
            "Enforce field/object security in Apex controllers via `WITH USER_MODE` or `Security.stripInaccessible`",
          ],
          starterOutline: `1. Cross-Component Coordination: Publish/subscribe filter payloads over Lightning Message Service (LMS) with proper disconnectedCallback unsubscribe.\n2. Data & Cache Freshness: @wire for reads + imperative Apex for writes + notifyRecordUpdateAvailable([recordId]).\n3. Security: Enforce with sharing and WITH USER_MODE / stripInaccessible on all @AuraEnabled methods.`,
          modelAnswer:
            "When sibling LWCs sit in separate regions of a Lightning App/Record Page, they don't share a parent DOM tree, so I define a typed `messageChannel` in Lightning Message Service (LMS)—publishing filter payloads from the control component and subscribing in data components while cleaning up subscriptions in `disconnectedCallback()` to avoid memory leaks. For reads, `@wire` leverages Lightning Data Service caching; after an imperative `@AuraEnabled` DML save, I invoke `notifyRecordUpdateAvailable([{ recordId }])` or `refreshApex` so all wired components update instantaneously. On the Apex boundary, every controller runs `with sharing` and executes SOQL/DML `WITH USER_MODE` (or `Security.stripInaccessible`), returning structured `AuraHandledException` messages for toast error states.",
        }),
        makeQuestion({
          id: "L2_Q4",
          index: 3,
          totalQuestions: 4,
          level: 2,
          category: "Async Apex Matrix (Queueable, Batch, Platform Events)",
          difficulty: "Deep-Dive",
          prompt:
            "Compare `@future`, `Queueable` (with `Finalizer`), `Database.Batchable`, and `Platform Events` in Salesforce. When building an external REST sync or multi-million-row job, which pattern wins and why?",
          spokenIntro: "Final question of Stage 2—let's test your Asynchronous Apex decision matrix.",
          timeLimitSec: t,
          expectedKeywords: [
            "Queueable",
            "Finalizer",
            "Database.Batchable",
            "Database.AllowsCallouts",
            "Platform Events",
            "50 Million",
            "Chaining",
          ],
          focusHints: [
            "Explain why `Queueable` supersedes `@future` (supports complex SObject/custom types, job ID tracking, chaining, and `Transaction Finalizer` recovery)",
            "Use `Database.Batchable` (`start/execute/finish`, `Database.Stateful`) when chunking up to 50M records in 200-2000 scopes",
            "Use `Platform Events` (pub/sub event bus) to decouple real-time external integrations or escape Mixed DML / callout transaction locks",
          ],
          starterOutline: `1. @future vs Queueable: Queueable accepts non-primitive objects, returns AsyncApexJob Id, supports chaining, and attaches Finalizers for failure recovery.\n2. Batch Apex: QueryLocator scales up to 50M rows in isolated 200-row transactions with Database.AllowsCallouts.\n3. Platform Events: Event-driven pub/sub decoupling with ReplayId durability.`,
          modelAnswer:
            "While `@future` only accepts primitive collections and cannot chain, `Queueable` Apex accepts full SObjects/DTOs, returns a monitorable `AsyncApexJob` ID, supports controlled job chaining, and lets us attach a `System.Finalizer` to log unhandled limit exceptions or re-enqueue retries—making `Queueable` with `Database.AllowsCallouts` ideal for near-real-time external REST callouts. When processing 100K to 50 million records—such as nightly FSL/CRM SLA recalculations—`Database.Batchable` with a `QueryLocator` breaks work into isolated 200-record transactions with optional `Database.Stateful` counters. Finally, when multiple downstream systems must react asynchronously without tight coupling, publishing `Platform Events` (`PublishAfterCommit`) gives replayable `ReplayId` pub/sub durability.",
        }),
      ];
    }

    if (ctx.primaryDomain === "data_python") {
      return [
        makeQuestion({
          id: "L2_Q1",
          index: 0,
          totalQuestions: 4,
          level: 2,
          category: "Composite Indexing & Query Execution Plans",
          difficulty: "Deep-Dive",
          prompt:
            "How does a composite B-Tree index `(tenant_id, status, created_at DESC)` work internally, when can it satisfy a query as an Index-Only Scan, and what causes the planner to ignore the index?",
          spokenIntro: "Welcome to Stage 2. Let's dive into database indexing internals.",
          timeLimitSec: t,
          expectedKeywords: [
            "Leftmost Prefix",
            "Covering Index",
            "Index-Only Scan",
            "Cardinality",
            "EXPLAIN ANALYZE",
            "Sequential Scan",
          ],
          focusHints: [
            "Explain the leftmost-prefix rule: queries filtering `tenant_id` and `status` traverse sorted B-Tree pages in O(log N)",
            "Mention Covering Indexes (`INCLUDE`) enabling Index-Only Scans without random heap fetches",
            "Cite index-breakers: skipping `tenant_id`, wrapping columns in functions, type mismatches, or low selectivity",
          ],
          starterOutline: `1. Leftmost Prefix & Sort Order: How (tenant_id, status, created_at DESC) serves equality + range + ORDER BY without extra sort.\n2. Covering / Index-Only Scan: Including projected columns to avoid heap page lookups.\n3. Diagnosing Regressions: Reading EXPLAIN ANALYZE buffers and fixing function-wrapped predicates.`,
          modelAnswer:
            "A composite B-Tree index on `(tenant_id, status, created_at DESC)` sorts keys lexicographically—first by `tenant_id`, then `status`, and finally `created_at` descending. When a query filters equality on `tenant_id` and `status` and orders by `created_at DESC LIMIT 50`, the engine seeks directly in O(log N) without an explicit sort step. If we add frequently selected columns via `INCLUDE` (a covering index) and visibility maps are clean, PostgreSQL performs an Index-Only Scan with zero random heap I/O. Conversely, omitting `tenant_id`, applying `DATE(created_at)` instead of a range predicate, or querying a low-cardinality boolean causes the cost-based planner in `EXPLAIN (ANALYZE, BUFFERS)` to fall back to a sequential scan.",
        }),
        makeQuestion({
          id: "L2_Q2",
          index: 1,
          totalQuestions: 4,
          level: 2,
          category: "Analytical SQL Window Functions & Deduplication",
          difficulty: "Deep-Dive",
          prompt:
            "Contrast `ROW_NUMBER()`, `RANK()`, `DENSE_RANK()`, and `LAG()` window functions in SQL, and explain how you deduplicate late-arriving event logs while keeping the latest state per entity.",
          spokenIntro: "Next up—analytical SQL window functions on real event streams.",
          timeLimitSec: t,
          expectedKeywords: [
            "ROW_NUMBER",
            "PARTITION BY",
            "ORDER BY",
            "RANK",
            "DENSE_RANK",
            "LAG",
            "CTE",
          ],
          focusHints: [
            "Distinguish tie handling across `ROW_NUMBER` (strict 1,2,3), `RANK` (1,1,3), and `DENSE_RANK` (1,1,2)",
            "Show deduplication CTE: `ROW_NUMBER() OVER (PARTITION BY entity_id ORDER BY updated_at DESC, event_id DESC) = 1`",
            "Mention `LAG()` for period-over-period deltas without expensive self-joins",
          ],
          starterOutline: `1. Window Ranking Semantics: ROW_NUMBER vs RANK vs DENSE_RANK on ties.\n2. Deterministic Deduplication Pattern: CTE with PARTITION BY entity_id ORDER BY event_timestamp DESC, id DESC filtering rn = 1.\n3. Performance: Supporting index on (entity_id, event_timestamp DESC) to avoid external disk sort.`,
          modelAnswer:
            "Unlike `GROUP BY`, SQL window functions compute metrics across a sliding frame without collapsing rows. On tied values, `ROW_NUMBER()` assigns unique sequential numbers (deterministic only when a tie-breaker column is in `ORDER BY`), `RANK()` leaves gaps after ties (`1, 1, 3`), and `DENSE_RANK()` assigns consecutive ranks (`1, 1, 2`), while `LAG()` reads prior row values in a single pass without self-joins. To deduplicate late-arriving CDC events, I write a CTE computing `ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY event_ts DESC, ingestion_id DESC) AS rn` backed by a matching composite index, and filter `WHERE rn = 1` before upserting into the curated table.",
        }),
        makeQuestion({
          id: "L2_Q3",
          index: 2,
          totalQuestions: 4,
          level: 2,
          category: "Idempotent Python ETL & Backfill Engineering",
          difficulty: "Deep-Dive",
          prompt:
            "How do you design an idempotent Python ETL / data ingestion pipeline so that if a worker crashes halfway through a 2-million-row run and restarts, zero duplicate or corrupted records appear downstream?",
          spokenIntro: "Let's test production pipeline resilience and idempotency.",
          timeLimitSec: t,
          expectedKeywords: [
            "Idempotency",
            "Watermark",
            "UPSERT",
            "ON CONFLICT",
            "Staging Table",
            "Chunking",
            "Schema Validation",
          ],
          focusHints: [
            "Design deterministic natural/composite keys and load via staging table swap or atomic `INSERT ... ON CONFLICT DO UPDATE`",
            "Persist high-watermark checkpoints inside the same transaction as target batch commits",
            "Quarantine malformed rows to a dead-letter table using Pydantic/schema validation rather than losing the whole batch",
          ],
          starterOutline: `1. Atomic Staging / Upsert Strategy: Partition-level atomic replace or ON CONFLICT (event_id) DO UPDATE.\n2. Transactional Checkpointing: Advancing high-watermark cursor atomically per chunk.\n3. Data Quality Guardrails: Schema validation, row-count reconciliation, and dead-letter quarantine.`,
          modelAnswer:
            "True ETL idempotency means running the same partition window `N` times produces the exact same target state as running it once. In Python, I stream source data in bounded 10,000-row chunks to keep memory flat, validate schemas with Pydantic—routing malformed payloads to a quarantine table—and write into a partition-scoped staging table. For warehouse partitions, I perform an atomic partition swap (`INSERT OVERWRITE` / `ALTER TABLE ATTACH PARTITION`); for operational PostgreSQL targets, I execute batched `INSERT ... ON CONFLICT (natural_key) DO UPDATE WHERE EXCLUDED.updated_at >= target.updated_at` inside the same transaction that advances the high-watermark checkpoint.",
        }),
        makeQuestion({
          id: "L2_Q4",
          index: 3,
          totalQuestions: 4,
          level: 2,
          category: "OLTP vs OLAP Dimensional Data Modeling",
          difficulty: "Deep-Dive",
          prompt:
            "Contrast 3NF operational OLTP schema design against Star Schema (`Fact` + `Dimension` tables, Slowly Changing Dimensions Type 2) for executive analytics—and why running heavy BI aggregations directly on production OLTP hurts users.",
          spokenIntro: "Final question of Stage 2—data architecture trade-offs.",
          timeLimitSec: t,
          expectedKeywords: [
            "OLTP",
            "OLAP",
            "3NF",
            "Star Schema",
            "Fact Table",
            "SCD Type 2",
            "Read Replica",
          ],
          focusHints: [
            "Contrast write-optimized normalized OLTP (preventing update anomalies) vs read-optimized columnar OLAP Star Schemas",
            "Explain SCD Type 2 (`valid_from`, `valid_to`, `is_current`) for historical point-in-time accuracy",
            "Highlight isolating analytical workloads on read replicas / warehouses so OLTP buffer caches and locks stay unaffected",
          ],
          starterOutline: `1. OLTP (3NF) vs OLAP (Star Schema): Row-oriented transactional integrity vs columnar scan efficiency.\n2. Historical Tracking (SCD Type 2): Surrogate keys + effective date ranges for accurate historical reporting.\n3. Workload Isolation: CDC / incremental sync to analytics store to protect OLTP p99 latency.`,
          modelAnswer:
            "Operational OLTP databases use normalized 3NF row stores so point reads and ACID writes touch minimal pages without update anomalies; running multi-million-row BI aggregations directly on OLTP evicts hot buffer-pool pages and causes lock/I/O contention that spikes user-facing API latency. Instead, I replicate changes asynchronously into an OLAP Star Schema: immutable narrow Fact tables storing high-volume metrics and foreign keys, joined to denormalized Dimension tables using Slowly Changing Dimensions Type 2 (`surrogate_key`, `effective_from`, `effective_to`, `is_current`) so historical reports remain accurate even after a customer upgrades plans or changes territories.",
        }),
      ];
    }

    // Default / Full-Stack / Java / Cloud Deep-Dive
    return [
      makeQuestion({
        id: "L2_Q1",
        index: 0,
        totalQuestions: 4,
        level: 2,
        category: `${top1} Rendering, Concurrency & State Internals`,
        difficulty: "Deep-Dive",
        prompt: `In a complex ${stackLabel} application with live streaming updates, filters, and large tables, how do you prevent unnecessary re-renders / CPU bottlenecks and structure client vs server state cleanly?`,
        spokenIntro: `Welcome to Stage 2. Let's go deep into your ${top1} and ${top2} engineering stack.`,
        timeLimitSec: t,
        expectedKeywords: [
          "State Partitioning",
          "Memoization",
          "Debouncing",
          "Server State",
          "Virtualization",
          "Referential Equality",
        ],
        focusHints: [
          "Separate server cache state from transient local UI state (keeping filter/input state localized close to leaf components)",
          "Use debounced search/URL params, stable keys, and virtualization/pagination for 1,000+ row lists",
          "Measure with Profiler / flamegraphs before applying `useMemo` / `useCallback` at component boundaries",
        ],
        starterOutline: `1. State Colocation & Partitioning: Keep high-frequency input/stream state isolated from heavy table subtrees.\n2. Rendering & List Efficiency: Debounce filter queries, paginate/virtualize large DOM lists, preserve referential stability.\n3. Profiling Verification: Measure render commits and INP latency in DevTools.`,
        modelAnswer: `In high-density ${stackLabel} interfaces, 90% of rendering lag comes from lifting transient state too high in the tree. First, I colocate fast-changing state—like search inputs or live timers—inside isolated leaf components and debounce server filter queries by 250ms. Second, I separate remote server data from UI state, paginating or window-virtualizing large datasets so the DOM never mounts thousands of nodes at once. Third, where expensive derived computations or memoized child tables exist, I stabilize callback and object references with \`useMemo\`/\`useCallback\` verified via React Profiler flamegraphs to keep Interaction to Next Paint (INP) under 100ms.`,
      }),
      makeQuestion({
        id: "L2_Q2",
        index: 1,
        totalQuestions: 4,
        level: 2,
        category: "Server Rendering, Caching & API Boundary Design",
        difficulty: "Deep-Dive",
        prompt: `Walk me through how you architect data fetching, caching invalidation, and mutation boundaries across modern ${
          ctx.primaryDomain === "java_backend" ? "Spring Boot REST services" : "Next.js App Router / Node.js API routes"
        } so users always see fresh data without hammering the database.`,
        spokenIntro: "Next, let's examine server data flow, caching invalidation, and database protection.",
        timeLimitSec: t,
        expectedKeywords: [
          "Cache Invalidation",
          "Server Components",
          "Connection Pool",
          "Pagination",
          "Optimistic UI",
          "Index",
        ],
        focusHints: [
          "Explain co-locating initial reads on the server (avoiding client fetch waterfalls) with cursor/limit pagination",
          "Pair targeted cache invalidation / event-driven SSE updates on mutations so stale reads never linger",
          "Protect the database with indexed queries, bounded batch sizes, and connection/WAL concurrency tuning",
        ],
        starterOutline: `1. Eliminating Client Waterfalls: Parallel server-side reads with projected columns and cursor pagination.\n2. Freshness & Cache Invalidation: Event-driven / tag-based invalidation right after ACID mutations.\n3. Database Protection: Indexed predicates, WAL/connection pooling, and payload size bounds.`,
        modelAnswer: `To deliver instant loads without database overload, I fetch initial view models in parallel on the server—selecting only projected columns via indexed queries with strict cursor pagination instead of unbounded \`SELECT *\`. Static or semi-static reference data uses short TTL/tag caching, while user-specific mutations execute inside an ACID transaction that immediately invalidates affected cache tags and emits a lightweight SSE event so open tabs reconcile fresh state without polling loops. At the persistence tier, connection pooling (or SQLite WAL mode with busy timeouts) prevents lock contention under burst traffic.`,
      }),
      makeQuestion({
        id: "L2_Q3",
        index: 2,
        totalQuestions: 4,
        level: 2,
        category: "End-to-End Type Safety & Runtime Schema Validation",
        difficulty: "Deep-Dive",
        prompt:
          "Compile-time types disappear at runtime. How do you enforce end-to-end contract safety between frontend forms, backend API handlers, external webhooks, and SQL queries so malformed data never corrupts state?",
        spokenIntro: "Let's test how you bridge compile-time types with runtime untrusted inputs.",
        timeLimitSec: t,
        expectedKeywords: [
          "Runtime Validation",
          "Zod",
          "Discriminated Union",
          "Strict Mode",
          "Sanitization",
          "Error Boundary",
        ],
        focusHints: [
          "Clarify that TypeScript `as MyType` casts offer zero runtime protection on `req.json()` or external API responses",
          "Validate and narrow untrusted payloads at system edges (Zod / DTO validators) before invoking domain functions",
          "Return typed result envelopes (`{ ok: true, data } | { ok: false, error }`) handled gracefully by UI error states",
        ],
        starterOutline: `1. Edge Runtime Validation: Never trust req.json() or webhooks with 'as' casts—parse through strict schema validators.\n2. Shared Domain Types & Discriminated Unions: Enforce exhaustive handling of loading/success/error states.\n3. DB Constraints as Final Guardrail: NOT NULL, UNIQUE, CHECK, and Foreign Keys.`,
        modelAnswer:
          "Because TypeScript types are erased at compile time, casting `await request.json() as Payload` leaves APIs vulnerable to malformed or malicious inputs. I enforce a three-layer defense: first, at every untrusted boundary—HTTP bodies, query params, and external webhooks—I parse payloads through strict runtime schema validators (like Zod or typed DTO guards) that strip unknown keys and return structured `400` field errors. Second, internal services exchange discriminated union result types under `strict: true` (`noImplicitAny`, `strictNullChecks`) so every failure branch is handled explicitly. Third, the database enforces `UNIQUE`, `FOREIGN KEY`, and `NOT NULL` invariants as the ultimate source of truth.",
      }),
      makeQuestion({
        id: "L2_Q4",
        index: 3,
        totalQuestions: 4,
        level: 2,
        category: "Authentication, RBAC Authorization & OWASP Hardening",
        difficulty: "Deep-Dive",
        prompt:
          "Walk through how you secure a multi-tenant web application end-to-end against Broken Object-Level Authorization (IDOR), XSS, CSRF, brute-force attacks, and credential leakage.",
        spokenIntro: "Final question of Stage 2—application security and multi-tenant isolation.",
        timeLimitSec: t,
        expectedKeywords: [
          "IDOR",
          "RBAC",
          "HttpOnly",
          "SameSite",
          "Rate Limiting",
          "Encryption",
          "Parameterized",
        ],
        focusHints: [
          "Prevent IDOR by always scoping SQL `WHERE id = ? AND user_id = ?` to the authenticated session user, never trusting client `userId`",
          "Use signed/opaque tokens in `HttpOnly; SameSite=Lax; Secure` cookies + `bcrypt` password hashing + AES-256-GCM for stored app secrets",
          "Add sliding-window rate limiting on login/email endpoints and strict CSP/output escaping against XSS",
        ],
        starterOutline: `1. Session & Secret Cryptography: bcrypt for passwords, AES-256-GCM for stored SMTP/API secrets, HttpOnly SameSite cookies.\n2. Tenant Isolation (Anti-IDOR): Scope every read/write query by verified session user.id + role check.\n3. Abuse & Injection Defense: Parameterized SQL, XSS escaping, and IP/user rate limiting.`,
        modelAnswer:
          "Security starts with zero trust toward client parameters. To eliminate Broken Object-Level Authorization (IDOR), I derive `userId` and `role` exclusively from the HMAC/JWT-verified `HttpOnly`, `SameSite=Lax`, `Secure` session cookie and bind `WHERE id = ? AND user_id = ?` on every read, update, and file download. Passwords use adaptive `bcrypt` hashing, while reversible integration credentials (like SMTP tokens) are encrypted at rest with AES-256-GCM using environment-isolated keys. Finally, parameterized SQL queries block injection, React's automatic escaping plus strict HTML sanitization prevent XSS, and per-IP/user rate limiters guard auth and outbound email routes against brute-force abuse.",
      }),
    ];
  }

  // =========================================================================
  // LEVEL 3: Live Debugging, Optimization & Logic (4 Qs, 150s)
  // =========================================================================
  if (level === 3) {
    if (ctx.primaryDomain === "salesforce") {
      return [
        makeQuestion({
          id: "L3_Q1",
          index: 0,
          totalQuestions: 4,
          level: 3,
          category: "Live Bug #1 · SOQL 101 Governor Limit Storm",
          difficulty: "Debugging",
          prompt:
            "Production Incident: An enterprise Data Loader job updating 200 `Opportunity` / `WorkOrder` records fails with `System.LimitException: Too many SOQL queries: 101`, even though your Apex trigger has NO SOQL directly inside a `for` loop! Walk me step-by-step through how this still happens and how you diagnose and fix it permanently.",
          spokenIntro: "Welcome to Stage 3 Live Debugging! Let's diagnose a deceptive production SOQL 101 failure.",
          timeLimitSec: t,
          expectedKeywords: [
            "Debug Logs",
            "Order of Execution",
            "After-Save Flow",
            "Recursion",
            "Static Cache",
            "Map",
            "Bulkification",
          ],
          focusHints: [
            "Identify hidden culprits: cascading After-Save Flows / Workflow Field Updates / Roll-Up Summaries re-triggering parent/child triggers repeatedly in the same transaction!",
            "Capture a finest-level Debug Log / Apex Perspective timeline in Sandbox to count query invocations per handler/Flow",
            "Fix via Set<Id> transaction recursion guard, singleton selector query caching for reference data, and consolidating competing Flows + Triggers",
          ],
          starterOutline: `1. Root-Cause Isolation: Why SOQL hits 101 without a loop—cascading After-Save Flows, Roll-Up triggers, or helper methods called repeatedly.\n2. Diagnostic Steps: Reproduce with 200-record Test.startTest() batch + inspect Debug Log Cumulative Profiling.\n3. Permanent Fix: Transaction Set<Id> recursion guard + cached Selector Maps + moving static config to Custom Metadata (0 SOQL!).`,
          modelAnswer:
            "When `Too many SOQL queries: 101` fires despite clean loops, the culprit is almost always cascading re-entry across the Save Order of Execution—for example, an `after update` trigger updates child WorkOrders, which triggers a Roll-Up Summary or After-Save Flow back on the parent Account, re-entering all triggers 4–5 times while helper methods re-query `RecordType` or config tables on every pass! First, I reproduce the failure in a unit test inserting 200 records inside `Test.startTest()` and inspect the Debug Log's Cumulative Usage profiling. Second, I replace `RecordType` / config SOQL queries with zero-SOQL `Schema.SObjectType` describes and `CustomMetadata.getAll()`. Third, I add a `Map<TriggerOperation, Set<Id>>` recursion guard and memoize selector queries per transaction—dropping SOQL count from 101+ down to 4 regardless of batch size.",
        }),
        makeQuestion({
          id: "L3_Q2",
          index: 1,
          totalQuestions: 4,
          level: 3,
          category: "Live Bug #2 · Uncommitted Work Pending & Mixed DML",
          difficulty: "Debugging",
          prompt:
            "A new onboarding automation creates an `Account` + `Contact`, assigns a `PermissionSetAssignment` to a `User`, and immediately calls an external provisioning REST API—crashing in UAT with BOTH `MIXED_DML_OPERATION` and `CalloutException: You have uncommitted work pending`. How do you re-architect this transaction cleanly?",
          spokenIntro: "Scenario 2: Two classic Salesforce transaction killers in one flow.",
          timeLimitSec: t,
          expectedKeywords: [
            "Setup Object",
            "Non-Setup Object",
            "Queueable",
            "Database.AllowsCallouts",
            "Uncommitted Work",
            "Retry",
          ],
          focusHints: [
            "Explain `MIXED_DML_OPERATION`: Setup objects (`User`, `PermissionSetAssignment`) cannot be mutated in the same transaction as Non-Setup objects (`Account`, `Contact`) due to sharing recalculation",
            "Explain `Uncommitted work pending`: Salesforce forbids HTTP callouts after open DML in the same transaction so DB locks aren't held across slow network I/O",
            "Split cleanly using chained `Queueable` (`Database.AllowsCallouts`) or Platform Events with error logging",
          ],
          starterOutline: `1. Why Both Errors Occur: Setup vs Non-Setup DML sharing lock + no HTTP callouts allowed after uncommitted DML.\n2. Clean Transaction Split: Synchronous DML on Account/Contact -> enqueue Queueable #1 for External Callout -> chain Queueable #2 (or @future) for PermissionSetAssignment.\n3. Failure Recovery: Integration log object + Finalizer retry.`,
          modelAnswer:
            "Both exceptions stem from Salesforce's transaction integrity rules: mutating a Setup object (`PermissionSetAssignment`) alongside Non-Setup CRM objects (`Account`/`Contact`) corrupts sharing table calculations (`MIXED_DML_OPERATION`), and executing an HTTP callout after uncommitted DML would hold database row locks open during slow external network waits (`Uncommitted work pending`). To solve both cleanly, Step 1 commits `Account` and `Contact` synchronously and enqueues a `Queueable` job implementing `Database.AllowsCallouts`. Step 2 runs in its own isolated async transaction: it executes the outbound REST callout first, updates integration status on the Contact, and chains a lightweight second `Queueable` (or `@future` method) dedicated solely to inserting the `PermissionSetAssignment`, backed by a `Finalizer` for dead-letter logging.",
        }),
        makeQuestion({
          id: "L3_Q3",
          index: 2,
          totalQuestions: 4,
          level: 3,
          category: "Live Bug #3 · UNABLE_TO_LOCK_ROW & Parent Data Skew",
          difficulty: "Debugging",
          prompt:
            "During peak Field Service / Sales sync hours, concurrent integrations inserting `ServiceAppointment` / `Case` records fail intermittently with `UNABLE_TO_LOCK_ROW`. How do you identify data skew / lock ordering issues and eliminate the contention?",
          spokenIntro: "Scenario 3: Intermittent row lock timeouts under concurrent production load.",
          timeLimitSec: t,
          expectedKeywords: [
            "Account Data Skew",
            "10,000 Children",
            "Lock Ordering",
            "SORT",
            "FOR UPDATE",
            "Async",
          ],
          focusHints: [
            "Check for Parent Account Data Skew (>10,000 child records pointing to one generic 'Unassigned' parent Account locks the parent on every child insert!)",
            "Sort DML lists deterministically by `ParentId` (`AccountId`) across all integrations so concurrent transactions acquire locks in identical order, preventing deadlocks",
            "Move synchronous Roll-Up / parent summary updates to asynchronous `Queueable` / scheduled aggregation",
          ],
          starterOutline: `1. Diagnosing Contention: Parent lock acquisition during child DML + Account/Lookup Skew (>10k children on one parent).\n2. Immediate Mitigation: Deterministic sorting by AccountId before DML + smaller API batch sizes / serial bulk mode.\n3. Architectural Fix: Distribute generic bucket accounts, change lookup sharing behaviors, and move parent rollups async.`,
          modelAnswer:
            "`UNABLE_TO_LOCK_ROW` occurs when a transaction waits over 10 seconds for an exclusive lock on a record—most commonly when inserting child `Case` or `ServiceAppointment` records implicitly locks the parent `Account`. First, I audit for Account Data Skew: if a generic 'Bucket Account' holds >10,000 child records, every concurrent child insert competes for that single parent lock, so I shard generic accounts into balanced pools under 5,000 children each. Second, in all Apex handlers and middleware batches, I sort `List<SObject>` deterministically by `AccountId` before DML so concurrent threads acquire locks in the exact same sequence instead of deadlocking. Third, I decouple synchronous parent status roll-ups into near-real-time `Queueable` jobs.",
        }),
        makeQuestion({
          id: "L3_Q4",
          index: 3,
          totalQuestions: 4,
          level: 3,
          category: "Logic & Pseudocode · O(N) CRM Payload Deduplicator",
          difficulty: "Debugging",
          prompt:
            "Walk me through clean O(N) logic or pseudocode to deduplicate an incoming webhook batch of 5,000 Lead/Contact payloads where emails may have mixed casing/whitespace, multiple payloads in the same batch may share the same email (keep the newest `updatedAt`), and existing DB records must be updated while net-new ones are inserted.",
          spokenIntro: "Final challenge of Stage 3—walk me through your step-by-step O(N) deduplication logic.",
          timeLimitSec: t,
          expectedKeywords: [
            "O(N)",
            "Normalize",
            "toLowerCase",
            "Map",
            "Upsert",
            "External ID",
            "Null Check",
          ],
          focusHints: [
            "Step 1: Sanitize & normalize email keys (`email?.trim().toLowerCase()`), routing blank/invalid emails to an error list",
            "Step 2: Collapse intra-batch duplicates in O(N) using a `Map<String, Payload>` comparing `candidate.updatedAt > existing.updatedAt`",
            "Step 3: Query existing Contacts once via `WHERE Email IN :normalizedMap.keySet()` (or `Database.upsert` on an External ID) with partial-success error capture",
          ],
          starterOutline: `1. Input Normalization & Edge Cases: Trim + lowercase email; skip/log null or malformed records.\n2. O(N) Intra-Batch Collapse: Iterate once with Map<String, Payload> winnerByEmail, keeping max(updatedAt).\n3. Single Bulk Query/Upsert: Query existing records by winnerByEmail.keySet(), map Ids, and run Database.upsert(records, false).`,
          modelAnswer:
            "To process 5,000 webhook records in strict O(N) time and O(N) space without nested loops: First, I iterate once over the raw payload list, guarding against null/empty emails by logging invalid entries to a rejected list, and normalizing valid keys via `String key = p.email.trim().toLowerCase()`. In that same single pass, I populate `Map<String, LeadPayload> latestByEmail`—inserting when the key is absent or replacing only when `p.updatedAt > latestByEmail.get(key).updatedAt`, which cleanly resolves intra-batch duplicates. Second, I execute one selective SOQL query `SELECT Id, Email FROM Contact WHERE Email IN :latestByEmail.keySet()`, map existing `Id`s by lowercase email, construct a unified `List<SObject>`, and execute `Database.upsert(toUpsert, false)`—iterating `Database.UpsertResult[]` to capture row-level validation failures without aborting valid records.",
        }),
      ];
    }

    // Full-Stack / Backend / Data / Java / Cloud Debugging & Logic
    return [
      makeQuestion({
        id: "L3_Q1",
        index: 0,
        totalQuestions: 4,
        level: 3,
        category: "Live Bug #1 · Eliminating N+1 Query Latency Spike",
        difficulty: "Debugging",
        prompt: `Production Incident: A dashboard endpoint in your ${stackLabel} service worked fine in dev with 20 rows, but in production with 1,500 rows p99 latency spiked from 75ms to 4.8 seconds and DB CPU hit 95%. Walk me through how you diagnose an N+1 query storm + missing index and bring latency back under 80ms.`,
        spokenIntro: "Welcome to Stage 3 Live Debugging! Let's diagnose a production p99 latency spike.",
        timeLimitSec: t,
        expectedKeywords: [
          "N+1 Query",
          "EXPLAIN ANALYZE",
          "JOIN",
          "WHERE IN",
          "Composite Index",
          "Pagination",
        ],
        focusHints: [
          "Spot the N+1 pattern: 1 parent query + 1,500 per-row child queries inside an async `.map()` or ORM lazy-load loop",
          "Verify query counts & execution plan with query logging + `EXPLAIN ANALYZE`",
          "Replace with a single `LEFT JOIN` or batched `WHERE parent_id IN (...)` lookup mapped in memory in O(N), add a composite index, and enforce cursor pagination",
        ],
        starterOutline: `1. Diagnosis: Enable query counter/APM trace -> confirm 1 + 1,500 round-trips + check EXPLAIN ANALYZE.\n2. Query Fix: Batch into 1 JOIN or 1 WHERE id IN (...) query hydrated via an O(1) Map<number, Child[]>. \n3. Index & Payload Bound: Add composite index on foreign key + sort column, and paginate 50 rows/page.`,
        modelAnswer:
          "A jump from 75ms on 20 rows to 4.8s on 1,500 rows is the textbook signature of an N+1 query storm amplified by unindexed scans. First, I check structured request logs / query telemetry to confirm whether an ORM loop or `Promise.all(rows.map(...))` is firing 1,501 separate SQL queries per request, and run `EXPLAIN ANALYZE` on the slow child query. Second, I collapse all 1,500 round-trips into a single batched query (`SELECT ... WHERE parent_id IN (?)` or an aggregated `LEFT JOIN`), grouping child records into a `Map<parentId, Child[]>` in O(N) memory. Third, I add a covering composite index on `(parent_id, created_at DESC)` and enforce server-side pagination (`LIMIT 50`)—dropping DB queries from 1,501 to 2 and restoring p99 latency below 60ms.",
      }),
      makeQuestion({
        id: "L3_Q2",
        index: 1,
        totalQuestions: 4,
        level: 3,
        category: "Live Bug #2 · Memory Leak & Stale Async Race Condition",
        difficulty: "Debugging",
        prompt:
          "Users report that switching tabs rapidly in a live dashboard causes old filter results to overwrite newer results on screen, and after 30 minutes browser/server memory steadily climbs until the tab freezes. Diagnose both root causes and walk through the exact code fix.",
        spokenIntro: "Scenario 2: Out-of-order async overwrites plus a steady memory leak.",
        timeLimitSec: t,
        expectedKeywords: [
          "Race Condition",
          "AbortController",
          "Cleanup",
          "EventSource",
          "Event Listener",
          "Bounded Buffer",
        ],
        focusHints: [
          "Explain out-of-order network resolution: Request A (slow, 900ms) resolves AFTER Request B (fast, 120ms) and overwrites state unless aborted via `AbortController`",
          "Identify memory leak sources: unclosed `EventSource`/WebSocket/`setInterval` listeners on unmount, or unbounded log arrays appending forever",
          "Show exact cleanup (`return () => { controller.abort(); es.close(); }`) and ring-buffer capping (`.slice(-200)`)",
        ],
        starterOutline: `1. Fixing Stale Response Overwrites: Pass AbortController.signal into fetch() and abort prior in-flight requests inside cleanup.\n2. Plugging the Memory Leak: Close EventSource / clearInterval / removeEventListener on unmount.\n3. Bounding Live Streams: Cap in-memory event arrays (e.g. slice(-100)) so heap stays flat over hours.`,
        modelAnswer:
          "Two distinct lifecycle bugs are interacting here. First, the stale data flicker is an out-of-order async race condition: when a user switches from Filter A to Filter B, slow Request A resolves after fast Request B and blindly calls `setData()`. I fix this by creating an `AbortController` inside the effect, passing `{ signal: controller.signal }` to `fetch()`, and calling `controller.abort()` in the cleanup function whenever dependencies change. Second, the 30-minute memory climb happens when `EventSource`, `setInterval`, or global event listeners are registered on re-renders without `es.close()` / `clearInterval()` cleanup—or when live telemetry events append infinitely to state. Closing subscriptions on unmount and capping live feed arrays to the latest 100 entries (`prev.slice(-99)`) keeps heap usage completely flat.",
      }),
      makeQuestion({
        id: "L3_Q3",
        index: 2,
        totalQuestions: 4,
        level: 3,
        category: "Live Bug #3 · Concurrent Double-Execution / Quota Race",
        difficulty: "Debugging",
        prompt:
          "When a user double-clicks 'Checkout / Auto-Apply'—or two background workers pick up the same user simultaneously—duplicate emails/charges fire because both requests read `status = 'queued'` at the same millisecond! How do you make this concurrency-safe?",
        spokenIntro: "Scenario 3: Classic check-then-act (TOCTOU) race condition in production.",
        timeLimitSec: t,
        expectedKeywords: [
          "Race Condition",
          "Idempotency Key",
          "UNIQUE Constraint",
          "Atomic Update",
          "Transaction",
          "Mutex",
        ],
        focusHints: [
          "Explain why `SELECT status` followed by `UPDATE status` in application code fails under parallel requests (TOCTOU)",
          "Use an atomic compare-and-set SQL claim: `UPDATE jobs SET status = 'processing' WHERE id = ? AND status = 'queued'` checking `changes === 1`!",
          "Back it with a DB `UNIQUE(user_id, target_id)` constraint, per-user in-flight lock/mutex, and client `Idempotency-Key`",
        ],
        starterOutline: `1. Why Read-Then-Write Fails: Parallel threads read 'queued' simultaneously before either writes.\n2. Atomic Compare-and-Swap Claim: UPDATE ... SET status='processing' WHERE id=? AND status='queued' (proceed only if affectedRows === 1).\n3. Defense in Depth: DB UNIQUE constraint + Idempotency-Key header + UI disabled/in-flight guard.`,
        modelAnswer:
          "Reading `status === 'queued'` in application memory before updating is a classic Time-of-Check to Time-of-Use (TOCTOU) race condition. I eliminate it across three layers: First, at the database layer, workers claim work via a single atomic compare-and-swap statement—`UPDATE applications SET status = 'processing', updated_at = datetime('now') WHERE id = ? AND status = 'queued'`—and proceed with sending the email or charging only if `result.changes === 1`. Second, I enforce a schema-level `UNIQUE(user_id, idempotency_key)` constraint so duplicate retries resolve idempotently via `INSERT OR IGNORE` returning the existing receipt. Third, I disable the submit button while in flight and hold a lightweight per-user in-flight `Set` lock for background scans.",
      }),
      makeQuestion({
        id: "L3_Q4",
        index: 3,
        totalQuestions: 4,
        level: 3,
        category: "Logic & Pseudocode · Sliding-Window Rate Limiter",
        difficulty: "Debugging",
        prompt:
          "Walk me through the step-by-step logic and pseudocode to implement a per-user Sliding-Window (or Token-Bucket) API Rate Limiter allowing at most `K` requests per `W` seconds—covering data structures, time/space complexity, memory eviction, and boundary edge cases.",
        spokenIntro: "Final challenge of Stage 3—walk me through clean algorithmic logic and edge cases.",
        timeLimitSec: t,
        expectedKeywords: [
          "Token Bucket",
          "Sliding Window",
          "O(1)",
          "TTL Eviction",
          "Retry-After",
          "429",
          "Edge Cases",
        ],
        focusHints: [
          "State the data structure clearly: e.g., `Map<userKey, { tokens: number, lastRefillMs: number }>` for O(1) Token Bucket (or timestamp deque for exact Sliding Window)",
          "Walk through refill math: `elapsed = now - bucket.lastRefillMs`, refill `min(capacity, tokens + elapsed * rate)`, if `tokens >= 1` decrement & allow, else reject with HTTP `429` + `Retry-After`",
          "Address stale-key memory eviction (periodic sweep / LRU cap) and distributed Redis `LUA` atomicity when running multiple server instances",
        ],
        starterOutline: `1. Data Structure & Complexity: Map<string, { tokens, lastRefillMs }> achieving O(1) time and O(U) bounded space.\n2. Step-by-Step Pseudocode: Compute elapsed time -> refill capped at K -> consume 1 token or return 429 with Retry-After.\n3. Edge Cases & Scale: Clock skew clamping, idle key eviction, and atomic Redis Lua script in multi-node clusters.`,
        modelAnswer:
          "For O(1) time and O(1) per-user memory without boundary burst spikes, I use a Token Bucket stored in `Map<string, { tokens: number; lastRefillMs: number }>`. On each request for `userId` at `now = Date.now()`: (1) Fetch or initialize the bucket with `{ tokens: K, lastRefillMs: now }`; (2) Compute `elapsedSec = Math.max(0, (now - bucket.lastRefillMs) / 1000)` to guard against clock skew, and refill `bucket.tokens = Math.min(K, bucket.tokens + elapsedSec * (K / W))`, updating `lastRefillMs = now`; (3) If `bucket.tokens >= 1`, decrement `bucket.tokens -= 1` and allow the request; otherwise return HTTP `429 Too Many Requests` with `Retry-After: Math.ceil((1 - bucket.tokens) * (W / K))`. To prevent unbounded Map growth from inactive IPs, I cap map size with periodic TTL eviction of buckets idle longer than `W`, and in multi-replica production I run those exact 6 lines inside a single atomic Redis Lua script.",
      }),
    ];
  }

  // =========================================================================
  // LEVEL 4: System Design, Architecture & Integrations (4 Qs, 150s)
  // =========================================================================
  if (level === 4) {
    if (ctx.candidateTrack === "student_passout") {
      return [
        makeQuestion({
          id: "L4_Q1",
          index: 0,
          totalQuestions: 4,
          level: 4,
          category: "System Design · Data Model & Core Architecture",
          difficulty: "Architecture",
          prompt: `Design an end-to-end scalable ${
            ctx.primaryDomain === "salesforce"
              ? "Salesforce Cloud CRM & Workflow platform"
              : ctx.primaryDomain === "data_python"
                ? "Python Data Ingestion, Analytics & ML Insights platform"
                : ctx.primaryDomain === "java_backend"
                  ? "Java Spring Boot Microservices & Transactional API platform"
                  : ctx.primaryDomain === "cloud_devops"
                    ? "Cloud-Native Telemetry & Deployment Automation platform"
                    : `Full-Stack ${top1} & ${top2} Web Application`
          } inspired by your "${ctx.featuredProjectOrRole}" work for 50,000 active users. Walk through the core entities/tables, relationships, primary/foreign keys, and key indexes.`,
          spokenIntro: "Welcome to Stage 4 System Design! Let's architect a scalable end-to-end system from the ground up.",
          timeLimitSec: t,
          expectedKeywords: [
            "Schema",
            "Foreign Key",
            "Index",
            "One-to-Many",
            "Junction",
            "Normalization",
            "Audit",
          ],
          focusHints: [
            "Define 4–5 core tables/objects (`Users`, `Profiles`, `Jobs/Opportunities`, `Applications` junction, `Notifications/Logs`)",
            "Explain 1:1, 1:N, and M:N junction relationships with `UNIQUE(user_id, job_id)` duplicate prevention",
            "Specify composite indexes on high-read filter/sort columns (`(user_id, status, created_at DESC)`)",
          ],
          starterOutline: `1. Core Entities & Relationships: Users (1:1 Profiles), Jobs (1:N), Applications M:N junction with UNIQUE(user_id, job_id), Activity/Audit logs.\n2. Indexing Strategy: Composite indexes on (user_id, status, applied_at DESC) and search tags.\n3. Storage Split: Relational DB/CRM objects for transactional state + object storage (S3/Files) for PDF resumes.`,
          modelAnswer: `To support 50,000 active users cleanly, I separate structured transactional metadata from binary files. In the relational/object schema, \`Users\` links 1:1 to \`CandidateProfiles\`, while \`Jobs\` and \`Users\` connect through a many-to-many \`Applications\` junction table/object enforcing \`UNIQUE(user_id, job_id)\` so duplicate applications are structurally impossible. Binary PDF resumes live in object storage (S3 / ContentVersion) referenced by signed URLs rather than bloating database rows. Finally, I add composite indexes on \`Applications(user_id, status, created_at DESC)\` and \`Jobs(posted_at DESC, location)\` so dashboard feeds render in under 40ms.`,
        }),
        makeQuestion({
          id: "L4_Q2",
          index: 1,
          totalQuestions: 4,
          level: 4,
          category: "System Design · API Contracts, Pagination & Auth",
          difficulty: "Architecture",
          prompt:
            "For that same 50,000-user platform, design the REST/Controller API contracts for browsing feeds and submitting applications—covering Cursor vs Offset pagination, input validation, and role-based authentication (`Candidate` vs `Admin`).",
          spokenIntro: "Now let's design clean, secure API contracts and pagination.",
          timeLimitSec: t,
          expectedKeywords: [
            "Cursor Pagination",
            "Offset",
            "JWT",
            "HttpOnly",
            "RBAC",
            "Validation",
            "Idempotency",
          ],
          focusHints: [
            "Explain why Cursor Pagination (`WHERE (posted_at, id) < (?, ?) LIMIT 25`) outperforms `OFFSET 20000` on deep pages",
            "Define clean REST endpoints (`GET /api/jobs?cursor=...`, `POST /api/applications` with `Idempotency-Key`)",
            "Enforce middleware authentication + RBAC (`student` scoped to own rows vs `admin` cohort analytics)",
          ],
          starterOutline: `1. API Endpoints & Envelopes: GET /api/jobs (cursor-paginated), POST /api/applications (idempotent), GET /api/admin/overview.\n2. Why Cursor Beats Offset: O(log N) indexed seek instead of scanning & discarding 20,000 offset rows.\n3. Auth & RBAC Middleware: Signed HttpOnly session + strict role & tenant scoping.`,
          modelAnswer:
            "For high-volume feeds, `OFFSET 20000 LIMIT 25` forces the database to scan and discard 20,000 rows on every request and skips items when new jobs arrive. Instead, `GET /api/jobs?cursor=<encoded_ts_id>&limit=25` uses keyset cursor pagination (`WHERE (posted_at, id) < (?, ?) ORDER BY posted_at DESC, id DESC LIMIT 25`), staying O(log N) at any depth. Mutations like `POST /api/applications` validate payloads against a strict schema, check an `Idempotency-Key`, and derive identity from an `HttpOnly` signed session cookie—enforcing RBAC middleware so candidates can only read/mutate their own `user_id` records while verified `admin` roles access aggregated placement analytics.",
        }),
        makeQuestion({
          id: "L4_Q3",
          index: 2,
          totalQuestions: 4,
          level: 4,
          category: "System Design · Caching, Async Queues & Traffic Spikes",
          difficulty: "Architecture",
          prompt:
            "At 9:00 AM, a major campus placement drive opens and 10,000 candidates click 'Apply & Generate Tailored Email' within 3 minutes! How do you use caching and asynchronous background queues so the app stays snappy and zero emails are lost?",
          spokenIntro: "Let's stress-test your design under a 10,000-user morning traffic spike!",
          timeLimitSec: t,
          expectedKeywords: [
            "Cache",
            "Message Queue",
            "Asynchronous",
            "Worker Pool",
            "Exponential Backoff",
            "SSE",
            "Rate Limit",
          ],
          focusHints: [
            "Serve read-heavy job descriptions from an in-memory/Redis cache (`TTL 60s`) so 10,000 reads don't hit the primary DB",
            "Never send slow SMTP emails synchronously inside the HTTP request—persist `status = 'queued'` in <30ms, return `202 Accepted`, and process via bounded worker pool!",
            "Add exponential backoff retries for transient SMTP throttling + real-time SSE status push back to the UI",
          ],
          starterOutline: `1. Absorbing Read Traffic: Cache hot job listings in memory/CDN (60s TTL) -> 99% cache hit rate.\n2. Decoupling Slow Writes/Emails: Synchronous DB insert ('queued') returns 202 in <30ms; bounded async worker pool drains SMTP sends.\n3. Retries & Live UX: Exponential backoff on 421/429 SMTP limits + SSE progress notifications.`,
          modelAnswer:
            "If 10,000 requests each wait 1.5 seconds synchronously on an external SMTP handshake, worker threads exhaust immediately and users see `504 Gateway Timeout`. First, I absorb read spikes by caching active job details in memory/Redis with a 60-second TTL, offloading 99% of reads from the database. Second, when a user clicks Apply, the API validates quota, inserts `status = 'queued'` atomically in under 25ms, and returns `202 Accepted` immediately. Third, a bounded background worker pool (or Queueable/BullMQ consumer) drains the queue at controlled concurrency respecting provider SMTP rate limits, retrying transient `4xx` errors with exponential backoff and pushing live `sent` updates to the browser via Server-Sent Events (SSE).",
        }),
        makeQuestion({
          id: "L4_Q4",
          index: 3,
          totalQuestions: 4,
          level: 4,
          category: "System Design · CI/CD, Monitoring & Safe Rollbacks",
          difficulty: "Architecture",
          prompt:
            "How do you take that application from local Git commits to production safely—covering environment promotion (`Dev -> Staging -> Prod`), backward-compatible DB migrations, health checks, alerting, and instant rollback?",
          spokenIntro: "Final question of Stage 4—production delivery, observability, and rollback safety.",
          timeLimitSec: t,
          expectedKeywords: [
            "CI/CD",
            "Staging",
            "Backward Compatible",
            "Migration",
            "Health Check",
            "Structured Logging",
            "Rollback",
          ],
          focusHints: [
            "Run automated CI gates (`tsc`, unit tests, build check) -> deploy to Staging/Sandbox with realistic seed data before Production",
            "Use expand-and-contract DB migrations (add nullable/default columns first; never drop/rename live columns in-place)",
            "Expose `/api/health` readiness probes, track error rate & p95 latency alerts, and keep immutable artifact rollback ready in <60s",
          ],
          starterOutline: `1. Automated CI/CD Pipeline: PR checks (typecheck + tests) -> Staging smoke test -> Production rolling deploy.\n2. Safe Schema Migrations: Additive expand-contract migrations (ADD COLUMN DEFAULT) so old & new code coexist.\n3. Observability & Rollback: /health readiness check, structured JSON error logs, and 1-click container/release rollback.`,
          modelAnswer:
            "Every PR passes automated CI gates—strict TypeScript compilation, unit/API integration tests, and build verification—before deploying to a Staging/Sandbox environment mirroring production configs. For database changes, I strictly follow expand-and-contract migrations: Phase 1 adds nullable or defaulted columns (`ADD COLUMN ... DEFAULT ''`) so both current and new app versions run cleanly if we need an instant container rollback. During rollout, orchestrator readiness probes check `/api/health` (verifying DB connectivity) before shifting traffic, while structured logs and p95 latency / 5xx error-rate alerts let us detect regressions within 60 seconds and roll back to the previous immutable image tag.",
        }),
      ];
    }

    // Working Professional Lateral System Design (Enterprise Integrations, DLQs, Multi-Tenant RBAC, Zero-Downtime)
    return [
      makeQuestion({
        id: "L4_Q1",
        index: 0,
        totalQuestions: 4,
        level: 4,
        category: "Enterprise Integration Architecture & Contracts",
        difficulty: "Architecture",
        prompt: `Drawing on your ${ctx.yearsOfExperience} background, architect a mission-critical bi-directional integration between your core ${
          ctx.primaryDomain === "salesforce" ? "Salesforce CRM / FSL org" : `${top1} platform`
        } and an external ERP & Billing system handling 250,000 daily order/work-order events. When do you use synchronous REST vs event-driven pub/sub, and how do you propagate correlation IDs?`,
        spokenIntro: "Welcome to Stage 4 Enterprise Architecture. Let's design a resilient multi-system integration.",
        timeLimitSec: t,
        expectedKeywords: [
          "OAuth 2.0",
          "Named Credentials",
          "Event-Driven",
          "Correlation ID",
          "Idempotency",
          "Canonical Schema",
          "SLA",
        ],
        focusHints: [
          "Reserve synchronous REST only for real-time user-blocking lookups (e.g. live inventory/pricing check with strict 2s timeout); use async events/queues for order/fulfillment state sync",
          "Authenticate via OAuth 2.0 / Named Credentials / mTLS with canonical versioned schemas (`/v1/`) and external IDs",
          "Attach a global `X-Correlation-ID` + `eventId` across CRM -> Middleware/Queue -> ERP for end-to-end traceability",
        ],
        starterOutline: `1. Sync vs Async Split: Sync REST (with 2s timeout) only for live UI pricing; Event-Driven Pub/Sub (Platform Events / Kafka / Queue) for 250K daily state syncs.\n2. Security & Identity Mapping: OAuth 2.0 / Named Credentials + External ID upsert keys.\n3. End-to-End Traceability: Propagate X-Correlation-ID and schema version across every hop.`,
        modelAnswer: `At 250,000 daily events across CRM and ERP, synchronous point-to-point coupling creates cascading outages whenever ERP undergoes maintenance. I split patterns by UX latency requirements: real-time credit or slot checks use synchronous REST via OAuth 2.0 / Named Credentials with an aggressive 2.5-second timeout and graceful fallback, while all order, invoice, and status transitions publish canonical versioned events onto an asynchronous event bus (Platform Events / message broker). Every payload carries an immutable \`event_id\`, \`X-Correlation-ID\`, monotonic sequence/timestamp, and \`erp_external_id\` so downstream consumers upsert idempotently and guard against out-of-order delivery.`,
      }),
      makeQuestion({
        id: "L4_Q2",
        index: 1,
        totalQuestions: 4,
        level: 4,
        category: "Fault Tolerance · Retries, Circuit Breakers & DLQs",
        difficulty: "Architecture",
        prompt:
          "Suppose the downstream ERP or webhook endpoint goes degraded—returning intermittent `503`s and `429`s for 45 minutes. Walk through your exact fault-tolerance design: Outbox pattern, Exponential Backoff with Jitter, Circuit Breakers, and Dead-Letter Queue (DLQ) replay!",
        spokenIntro: "Now let's break the downstream system for 45 minutes and test your resilience engineering.",
        timeLimitSec: t,
        expectedKeywords: [
          "Transactional Outbox",
          "Exponential Backoff",
          "Jitter",
          "Circuit Breaker",
          "Dead-Letter Queue",
          "Replay",
          "Poison Pill",
        ],
        focusHints: [
          "Use the Transactional Outbox pattern so DB commit + outbound event creation succeed atomically (zero lost events if broker blips)",
          "Distinguish retryable errors (`429`, `502/503/504`, network timeout -> Exponential Backoff + Full Jitter) from non-retryable `400/422` poison pills (route straight to DLQ!)",
          "Trip a Circuit Breaker (`Closed -> Open -> Half-Open`) during sustained outages to prevent retry storms, and provide an audited DLQ replay tool",
        ],
        starterOutline: `1. Zero-Loss Capture: Transactional Outbox table/event committed alongside business data.\n2. Smart Retry & Thundering Herd Defense: Exponential backoff + random jitter on 429/5xx; immediate DLQ on 400 schema errors.\n3. Circuit Breaker & Replay: Open circuit on >50% failure rate, probe Half-Open, and replay DLQ idempotently once healthy.`,
        modelAnswer:
          "First, to guarantee zero dual-write loss, business mutations write an Outbox record (or `PublishAfterCommit` event) in the same local transaction. Second, the delivery worker classifies failures: `400/422` validation errors are non-retryable poison pills routed immediately to the Dead-Letter Queue (DLQ) with payload diagnostics so they don't block the queue, whereas `429` and `5xx` timeouts retry using Exponential Backoff (`2^attempt * baseMs`) plus random Full Jitter so 10,000 queued retries don't slam the recovering ERP at the exact same second. Third, if error rates exceed 50% over a 60-second window, a Circuit Breaker trips `Open`, pausing live attempts and probing `Half-Open` every 30s until recovery—after which an automated DLQ drainer replays failed events safely against idempotent `External ID` endpoints.",
      }),
      makeQuestion({
        id: "L4_Q3",
        index: 2,
        totalQuestions: 4,
        level: 4,
        category: "Multi-Tenant Security, RBAC, PII & Audit Compliance",
        difficulty: "Architecture",
        prompt:
          "How do you architect multi-tenant authorization, field-level PII protection, secret rotation, and immutable audit trails for enterprise customers with strict SOC2 / GDPR security requirements?",
        spokenIntro: "Question 3: Enterprise multi-tenant security governance and PII compliance.",
        timeLimitSec: t,
        expectedKeywords: [
          "Least Privilege",
          "RBAC",
          "Field-Level Security",
          "Encryption at Rest",
          "Secret Rotation",
          "Audit Log",
          "PII Masking",
        ],
        focusHints: [
          "Enforce tenant & role isolation in the data access layer (OWD/Sharing + `WITH USER_MODE` or PostgreSQL Row-Level Security / scoped repository guards)",
          "Encrypt PII/tokens at rest (Shield Platform Encryption / AES-256-GCM), redact PII from application logs, and rotate API keys without downtime",
          "Maintain append-only audit logs (`actor_id`, `tenant_id`, `action`, `before/after hash`, `ip`, `timestamp`) + GDPR right-to-erasure workflows",
        ],
        starterOutline: `1. Multi-Tenant & Field Authorization: Least-privilege RBAC + tenant-scoped data access + Field-Level PII masking.\n2. Cryptography & Secret Hygiene: TLS 1.3 in transit, AES-256 encryption at rest, dual-key zero-downtime secret rotation, PII log redaction.\n3. Compliance & Append-Only Audit: Immutable audit trail of privileged reads/mutations + retention/erasure automation.`,
        modelAnswer:
          "Enterprise SOC2/GDPR architecture requires defense in depth across identity, data, and observability. Access control follows strict least privilege: coarse-grained Roles/Permission Set Groups gate feature access, while tenant-scoped data guards (Row-Level Security or Salesforce Private OWD + `WITH USER_MODE` FLS) prevent cross-tenant or unauthorized field exposure. Sensitive PII and integration tokens are encrypted in transit via TLS 1.3 and at rest via AES-256-GCM / Shield Encryption, with structured log serializers automatically masking emails, tokens, and phone numbers. Secrets support dual-active key rotation without downtime, and every privileged configuration or data export writes to an immutable append-only audit table.",
      }),
      makeQuestion({
        id: "L4_Q4",
        index: 3,
        totalQuestions: 4,
        level: 4,
        category: "Observability (SLOs) & Zero-Downtime CI/CD Releases",
        difficulty: "Architecture",
        prompt:
          "Walk me through how you achieve true zero-downtime production releases—covering expand-and-contract schema/metadata migrations, feature flags, SLO/error-budget observability (`p95/p99`, distributed tracing), and automated canary rollback.",
        spokenIntro: "Final question of Stage 4—zero-downtime releases and production observability.",
        timeLimitSec: t,
        expectedKeywords: [
          "Expand and Contract",
          "Feature Flag",
          "Canary",
          "Blue-Green",
          "SLO",
          "p99 Latency",
          "Distributed Tracing",
        ],
        focusHints: [
          "Decouple deployment from release using Feature Flags / Custom Permissions and Canary or Blue/Green traffic shifting",
          "Execute schema/metadata changes in 3 phases: Expand (additive column + dual write) -> Backfill -> Contract (switch reads & drop legacy in later release)",
          "Monitor Golden Signals (Latency `p95/p99`, Traffic, Error Rate, Saturation) + OpenTelemetry / Event Monitoring traces to trigger instant rollback if SLO burns",
        ],
        starterOutline: `1. Expand-Backfill-Contract Migrations: Additive schema changes first so N and N-1 app versions run concurrently.\n2. Progressive Delivery: Feature flags + 5% -> 25% -> 100% canary rollout.\n3. Golden Signals & Instant Rollback: Track p99 latency, 5xx error budget, and distributed trace spans—auto-disable flag or roll back in <60s.`,
        modelAnswer:
          "Zero-downtime delivery relies on decoupling code deployment, database migration, and feature activation. For breaking schema or object changes, I use a 3-step Expand-Backfill-Contract workflow: Release 1 adds the new nullable column/field and dual-writes while `v1` pods still serve traffic; a throttled background job backfills historical rows; Release 2 switches reads to the new column and retires the old field only after full verification. New business logic ships dark behind Feature Flags / Custom Metadata toggles, ramping via Canary (`5% -> 25% -> 100%`) while monitoring Golden Signal SLOs—`p99` latency, `5xx` error rate, queue lag, and distributed trace spans—so any regression flips the kill-switch in seconds with zero customer downtime.",
      }),
    ];
  }

  // =========================================================================
  // LEVEL 5: Behavioral STAR, Leadership & Offer/CTC Strategy (4 Qs, 120s)
  // =========================================================================
  if (level === 5) {
    if (ctx.candidateTrack === "student_passout") {
      return [
        makeQuestion({
          id: "L5_Q1",
          index: 0,
          totalQuestions: 4,
          level: 5,
          category: "Behavioral STAR · Ownership Under Tight Deadline",
          difficulty: "Leadership",
          prompt: `Using the STAR framework (Situation, Task, Action, Result), tell me about a time during "${ctx.featuredProjectOrRole}" (or an academic/internship sprint) when a critical bug or unexpected requirement threatened your deadline. How did you take ownership and deliver?`,
          spokenIntro: "Welcome to Stage 5 Hiring Manager & Behavioral Round! Structure your stories clearly using STAR.",
          timeLimitSec: t,
          expectedKeywords: [
            "Situation",
            "Task",
            "Action",
            "Result",
            "Root Cause",
            "Prioritized",
            "Delivered",
          ],
          focusHints: [
            "Set crisp context in 2 sentences (Situation & Task—what was at stake and by when)",
            "Focus 60% of your answer on YOUR specific Actions: isolating root cause, triaging scope, testing",
            "Close with a concrete Result (delivered on time, % improvement, mentor/evaluator feedback, lesson learned)",
          ],
          starterOutline: `Situation: During ${ctx.featuredProjectOrRole}, 48 hours before demo/submission, we hit [specific blocker].\nTask: My responsibility was to stabilize [core workflow] without losing data or missing the deadline.\nAction: I reproduced the issue, refactored [specific ${top1} logic], added automated test checks, and communicated clearly.\nResult: Shipped on schedule with 0 critical bugs and improved performance by [X%].`,
          modelAnswer: `Situation: Forty-eight hours before the final evaluation of "${ctx.featuredProjectOrRole}", batch testing with realistic datasets exposed severe validation and query failures whenever multiple users submitted simultaneously. Task: As the lead builder on the ${top1} workflow, I needed to eliminate the bottleneck and guarantee zero data corruption before demo day. Action: Instead of applying a brittle UI patch, I captured failure logs, refactored row-by-row lookups into a bulk-safe indexed map, added strict server-side validation guards, and wrote repeatable test cases covering empty and duplicate inputs. Result: Response times dropped by over 50%, our live evaluation passed 100% of stress test cases cleanly, and I documented a pre-release checklist our cohort adopted afterward.`,
        }),
        makeQuestion({
          id: "L5_Q2",
          index: 1,
          totalQuestions: 4,
          level: 5,
          category: "Behavioral STAR · Team Disagreement & Alignment",
          difficulty: "Leadership",
          prompt:
            "Tell me about a time in a group project, hackathon, or lab cohort where you and a teammate disagreed on a technical design or priority. How did you resolve it constructively without ego?",
          spokenIntro: "Question 2: Let's explore how you collaborate and resolve engineering disagreements.",
          timeLimitSec: t,
          expectedKeywords: [
            "Listened",
            "Trade-Off",
            "Benchmark",
            "Prototype",
            "Alignment",
            "Team",
            "Outcome",
          ],
          focusHints: [
            "Show empathy first—articulate why your teammate's viewpoint made sense from their angle",
            "Explain how you moved the debate from opinions to objective criteria (quick prototype, complexity table, maintainability)",
            "Share the unified outcome and how team trust improved",
          ],
          starterOutline: `Situation: While building our ${top1}/${top2} module, a teammate wanted [Approach A] for speed while I favored [Approach B] for maintainability.\nTask: Align the team quickly without blocking sprint progress.\nAction: Listened to their deadline concern, built a 30-minute benchmark/comparison of both options, and proposed a hybrid plan.\nResult: Team aligned unanimously, shipped 2 days early, and avoided downstream rework.`,
          modelAnswer: `Situation: During our team capstone build, a teammate wanted to hardcode business rules directly inside UI components to finish faster, whereas I was concerned about security and duplicate logic across screens. Task: We needed to agree on an architecture within one afternoon without slowing down UI progress. Action: I first acknowledged their valid concern about our Friday milestone, then spent 30 minutes prototyping a clean centralized ${top1} validation helper with mock responses so their UI work wouldn't be blocked for a single hour. Comparing both side-by-side made the maintainability and security win obvious. Result: We adopted the centralized contract, hit our Friday milestone ahead of schedule, and saved ~6 hours of bug fixing during integration week.`,
        }),
        makeQuestion({
          id: "L5_Q3",
          index: 2,
          totalQuestions: 4,
          level: 5,
          category: "Behavioral STAR · Rapid Learning & Self-Reliance",
          difficulty: "Leadership",
          prompt: `Tell me about a time you had to pick up an unfamiliar technology or complex concept in ${top1} / ${top2} from scratch with minimal guidance and ship a working feature.`,
          spokenIntro: "Question 3: In fast-moving engineering teams, learning velocity is everything.",
          timeLimitSec: t,
          expectedKeywords: [
            "Documentation",
            "Hands-On",
            "Prototype",
            "Edge Cases",
            "Tested",
            "Shipped",
          ],
          focusHints: [
            "Describe your structured learning loop: official docs -> small isolated sandbox proof-of-concept -> edge-case testing -> code review",
            `Name specific ${top1} / ${top2} concepts you mastered rather than vague generalities`,
            "Highlight measurable impact or knowledge sharing with peers",
          ],
          starterOutline: `Situation: Our project needed [specific ${top1} capability] which nobody in our student team had built before.\nTask: Learn it accurately and deliver a production-ready module within one week.\nAction: Studied official docs, built an isolated sandbox PoC, tested failure modes, and integrated cleanly.\nResult: Shipped the working module in 5 days and created a quick-start guide for 4 teammates.`,
          modelAnswer: `Situation: When building our placement workflow, we needed automated asynchronous processing and strict role-based security in ${top1}, which none of our team had implemented before. Task: I volunteered to master the architecture and deliver a reliable module within five days. Action: Rather than copy-pasting random snippets, I read the official ${top1} architectural documentation, built a minimal sandbox proof-of-concept within 24 hours to test failure and limit edge cases, and iterated after reviewing my design with a mentor. Result: I shipped the production-grade module on day four with full validation coverage and hosted a 20-minute walkthrough so three teammates could extend it confidently.`,
        }),
        makeQuestion({
          id: "L5_Q4",
          index: 3,
          totalQuestions: 4,
          level: 5,
          category: "Campus Offer Strategy · Joining Readiness & First 90 Days",
          difficulty: "Leadership",
          prompt: `As a ${ctx.graduationYear} passout interviewing for ${ctx.targetRole} at ${ctx.targetCompany}, walk us through your joining timeline/location readiness, how you approach compensation vs engineering mentorship at this stage, and how you plan to add value in your first 30–60–90 days.`,
          spokenIntro: "Final question of Stage 5—joining readiness, expectations, and your 30-60-90 day plan.",
          timeLimitSec: t,
          expectedKeywords: [
            "Immediate",
            "30-60-90",
            "Onboarding",
            "Codebase",
            "Ownership",
            "Market",
          ],
          focusHints: [
            "Confirm clear academic/joining readiness, zero blockers, and full collaboration flexibility",
            "Frame compensation professionally around fair market entry-level standards paired with steep engineering impact",
            "Lay out a concrete 30-60-90 plan: Day 30 codebase & first bug/test PRs -> Day 60 independent feature delivery -> Day 90 end-to-end module ownership",
          ],
          starterOutline: `1. Joining & Location Readiness: Available cleanly aligned with ${ctx.graduationYear} schedule; flexible across hybrid/on-site collaboration.\n2. 30-60-90 Day Ramp Plan: Days 1-30 master codebase & ship unit tests/fixes; Days 31-60 deliver ${top1} features; Days 61-90 own production modules.\n3. Compensation Perspective: Aligned with competitive market bands for ${ctx.targetRole} while prioritizing high-impact engineering mentorship.`,
          modelAnswer: `I am fully aligned for smooth onboarding as a ${ctx.graduationYear} ${ctx.collegeBranch} graduate with complete flexibility on location and team schedules. In my first 30 days at ${ctx.targetCompany}, my goal is mastering your ${stackLabel} codebase, CI/CD standards, and shipping my first bug fixes and test coverage PRs. By day 60, I aim to deliver end-to-end ${ctx.targetRole} sprint stories independently, and by day 90 take reliable ownership of production modules and monitoring. On compensation, I look for a fair, market-competitive package aligned with ${ctx.targetCompany}'s ${ctx.targetRole} band, while placing top priority on steep learning velocity and measurable engineering contribution.`,
        }),
      ];
    }

    // Working Professional Lateral Behavioral STAR + Notice/CTC Value Defense
    return [
      makeQuestion({
        id: "L5_Q1",
        index: 0,
        totalQuestions: 4,
        level: 5,
        category: "Behavioral STAR · Production Incident & Executive Calm",
        difficulty: "Leadership",
        prompt: `Using STAR, tell me about the highest-severity production incident, release regression, or governor/scale bottleneck you handled at ${companyRef}. How did you lead triage, protect business operations, and ensure that class of bug could never recur?`,
        spokenIntro: "Welcome to Stage 5 Leadership & Offer Strategy! Walk me through a real production high-stakes story.",
        timeLimitSec: t,
        expectedKeywords: [
          "Situation",
          "Containment",
          "Root Cause",
          "RCA",
          "Guardrail",
          "SLA",
          "Impact",
        ],
        focusHints: [
          "Separate immediate customer impact containment (feature flag / rollback / batch throttle) from deep root-cause debugging",
          "Highlight calm stakeholder communication (clear ETA updates without jargon panic)",
          "End with the systemic guardrail you instituted (automated regression test, CI check, monitoring alert)",
        ],
        starterOutline: `Situation: At ${companyRef}, a peak-hour release triggered [production failure impacting X users/workflows].\nTask: Restore business continuity within SLA and eliminate root cause permanently.\nAction: Contained impact in 12 minutes via [rollback/throttle], isolated root cause in ${top1} logs, deployed bulk-safe hotfix, and led blameless RCA.\nResult: Restored 99.9% SLA, recovered 100% of queued records, and added automated CI regression checks.`,
        modelAnswer: `Situation: At ${companyRef}, following an upstream payload spike on a Monday morning, a critical ${top1} integration began timing out and queuing hundreds of customer transactions. Task: As senior engineer on point, I needed to restore operational flow within our 30-minute SLA with zero data loss. Action: First, I stabilized production in 10 minutes by throttling batch chunk sizes and enabling our fallback queue while posting crisp 15-minute status updates to business leads. Next, I traced the bottleneck via profiling logs to an unindexed lookup inside a nested handler, shipped a bulkified hotfix through sandbox smoke tests, and replayed all queued transactions idempotently. Result: Zero records were lost, processing latency improved by 62%, and I added an automated 200-record load test gate to our CI pipeline that prevented any recurrence.`,
      }),
      makeQuestion({
        id: "L5_Q2",
        index: 1,
        totalQuestions: 4,
        level: 5,
        category: "Behavioral STAR · Architecture Pushback & Business Alignment",
        difficulty: "Leadership",
        prompt:
          "Tell me about a time a client, product manager, or senior stakeholder pushed for a quick architectural shortcut that would have introduced severe technical debt, security exposure, or scale risk. How did you push back diplomatically while still hitting their business goal?",
        spokenIntro: "Question 2: Senior engineers say 'yes to the business goal' while protecting the architecture.",
        timeLimitSec: t,
        expectedKeywords: [
          "Stakeholder",
          "Trade-Off",
          "Risk",
          "Phased Delivery",
          "Security",
          "Scalability",
          "Aligned",
        ],
        focusHints: [
          "Never say a flat 'no'—translate technical risk (governor crash, IDOR leak, outage cost) into business impact stakeholders care about",
          "Propose a smart phased MVP (Phase 1 safe core in sprint 1, Phase 2 automation in sprint 2)",
          "Quantify how the phased solution met their launch date AND avoided future rewrite cost",
        ],
        starterOutline: `Situation: A stakeholder at ${companyRef} requested [risky shortcut] to meet an urgent client launch.\nTask: Hit the commercial launch date without compromising multi-tenant security or scale limits.\nAction: Quantified the outage/security risk in business terms and proposed a 2-phase architecture shipping core value on time.\nResult: Launched on schedule with zero production debt and saved 3+ weeks of emergency refactoring.`,
        modelAnswer: `Situation: At ${companyRef}, a business lead requested synchronous real-time fan-out calls across four external endpoints on every record save—and wanted to bypass role sharing rules so reports looked uniform—to hit an aggressive quarterly launch. Task: Deliver the executive visibility they needed on time without risking transaction timeouts or data-privacy violations. Action: Rather than saying "that breaks limits," I walked them through a 1-page risk matrix showing how synchronous fan-out would fail customer saves whenever a vendor API hiccuped, and proposed a two-step alternative: immediate secure ` +
          `summary fields respecting sharing rules for Day 1 launch, backed by resilient asynchronous queue sync finishing within 5 seconds. Result: Stakeholders enthusiastically approved, we hit the launch date with 100% security compliance, and the integration ran at 99.95% reliability.`,
      }),
      makeQuestion({
        id: "L5_Q3",
        index: 2,
        totalQuestions: 4,
        level: 5,
        category: "Behavioral STAR · Mentorship & Raising the Engineering Bar",
        difficulty: "Leadership",
        prompt: `Across your ${ctx.yearsOfExperience} career, share a specific example of how you elevated team velocity—through code review standards, architectural templates, CI/CD automation, or mentoring junior engineers.`,
        spokenIntro: "Question 3: Let's talk about force-multiplier impact beyond your own commits.",
        timeLimitSec: t,
        expectedKeywords: [
          "Mentored",
          "Code Review",
          "Standards",
          "Reusable",
          "CI/CD",
          "Defect Rate",
          "Velocity",
        ],
        focusHints: [
          "Give a concrete force-multiplier initiative (reusable trigger/component library, PR checklist, pair-debugging sessions)",
          "Explain how you brought teammates along constructively rather than acting as a bottleneck",
          "Cite measurable team impact (fewer UAT defects, faster PR turnaround, faster onboarding)",
        ],
        starterOutline: `Situation: As our team at ${companyRef} scaled, inconsistent patterns in ${top1}/${top2} caused slow PR reviews and UAT regressions.\nTask: Raise code quality and speed up developer onboarding without slowing sprint delivery.\nAction: Built reusable starter patterns, introduced a 10-point PR checklist, and ran weekly 30-minute architecture clinics.\nResult: Cut UAT bug reopen rates by ~40% and halved new-hire ramp-up time.`,
        modelAnswer: `Situation: When three new developers joined our ${companyRef} delivery pod, inconsistent error handling and bulkification patterns in ${top1} and ${top2} started causing lengthy PR back-and-forth and recurring UAT defects. Task: Improve both code quality and sprint velocity without becoming a single-person review bottleneck. Action: I authored a lightweight reference architecture repo—with reusable handler templates, bulk test data factories, and a concise 8-item PR self-check—and paired with junior teammates on their first complex stories to explain the *why* behind each pattern. Result: Within two sprints, PR review cycles dropped from two days to under four hours, UAT defect leakage fell by 42%, and two junior engineers began leading modules independently.`,
      }),
      makeQuestion({
        id: "L5_Q4",
        index: 3,
        totalQuestions: 4,
        level: 5,
        category: "Lateral Offer Strategy · Notice Period & CTC Value Defense",
        difficulty: "Leadership",
        prompt: `Let's discuss transition logistics and compensation for ${ctx.targetRole} at ${ctx.targetCompany}: walk me through your notice period (${ctx.noticePeriod}), how you handle clean handover while ramping fast, and how you justify your target CTC based on the senior ROI you deliver.`,
        spokenIntro: "Final question of Stage 5—lateral transition readiness and executive CTC anchoring.",
        timeLimitSec: t,
        expectedKeywords: [
          "Notice Period",
          "Handover",
          "ROI",
          "Production Ownership",
          "Total Compensation",
          "30-60-90",
        ],
        focusHints: [
          `State your exact notice timeline (${ctx.noticePeriod}), buyout/early-release options if applicable, and professional handover ethics`,
          "Anchor compensation calmly to market benchmarks for your verified stack + certifications + immediate autonomous delivery",
          "Express flexibility on total compensation structure (base, performance bonus, ESOPs) tied to 90-day impact",
        ],
        starterOutline: `1. Transition & Notice Clarity: My current notice period is ${ctx.noticePeriod}, with structured documentation handover and potential early-release discussion.\n2. Value-Anchored CTC Defense: Backed by ${ctx.yearsOfExperience} production depth in ${stackLabel} ${certLine}, reducing architectural ramp risk.\n3. Collaborative Structuring: Open to evaluating total compensation (fixed + variable/equity) aligned with senior ${ctx.targetRole} scope at ${ctx.targetCompany}.`,
        modelAnswer: `My notice period is ${ctx.noticePeriod}; I maintain thorough runbooks on my current modules so I can execute a clean, zero-friction handover—and once an offer is finalized, I can explore early-release options while studying your public domain specs ahead of Day 1. Regarding compensation, I anchor my expectations to the market band for a ${ctx.yearsOfExperience} ${ctx.targetRole} bringing verified ${stackLabel} production depth ${certLine}. Companies hire at this tier to eliminate architectural trial-and-error: in my first 60 days, I can independently own complex integrations, mentor peers, and harden production reliability. I always evaluate the holistic package—base, performance incentives, and growth scope—and am confident we can align swiftly once mutual fit is confirmed.`,
      }),
    ];
  }

  // =========================================================================
  // LEVEL 6 PRO: Live Bar-Raiser Gauntlet (5 Qs, 120s, passThreshold: 75)
  // =========================================================================
  return [
    makeQuestion({
      id: "L6_Q1",
      index: 0,
      totalQuestions: 5,
      level: 6,
      category: "PRO Gauntlet Q1 · Live Production War-Room Triage",
      difficulty: "PRO Bar-Raiser",
      prompt: `BAR-RAISER SCENARIO: It is Monday 10:15 AM peak traffic at ${ctx.targetCompany}. Fifteen minutes after a production deployment touching ${top1} and ${top2}, error rates spike to 18%, p99 latency hits 9 seconds, and the VP of Engineering joins the bridge asking you for a decision NOW. Walk through your exact minute-by-minute command of the first 15 minutes: rollback vs hotfix matrix, blast-radius containment, telemetry checks, and blameless follow-up.`,
      spokenIntro: "Welcome to Stage 6 PRO—the Principal Bar-Raiser Gauntlet. Question 1 puts you in command of a live P0 outage bridge.",
      timeLimitSec: t,
      expectedKeywords: [
        "Rollback",
        "Feature Flag",
        "Blast Radius",
        "Telemetry",
        "Data Integrity",
        "Stakeholder Comms",
        "Blameless RCA",
      ],
      focusHints: [
        "Minutes 0–3: Stop the bleeding FIRST—if deploy correlated and rollback is schema-safe, kill feature flag or roll back immediately instead of live-debugging while customers burn!",
        "Minutes 4–10: Verify error rates/p99 returning to baseline, check dead-letter queues / partial writes for silent data corruption, assign clear IC vs Comms roles",
        "Minutes 11–15: Post crisp executive summary + schedule blameless 5-Whys RCA with automated canary/load gates",
      ],
      starterOutline: `Minutes 0-3 (Containment): Correlate deploy timestamp -> flip kill-switch feature flag / execute instant rollback (never debug live while 18% of users fail!).\nMinutes 4-10 (Verification & Data Integrity): Confirm 5xx & p99 drop to baseline; inspect DLQ / DB transactions for partial corruption; update VP & support with 10-min cadence.\nMinutes 11-15+ (Systemic Prevention): Reproduce in staging with captured payloads, run blameless 5-Whys RCA, and enforce canary error-rate auto-abort.`,
      modelAnswer: `In a P0 outage at 18% error rate, rule #1 is mean-time-to-recovery over ego—we never live-debug in production while customers fail. Minutes 0–3: I claim Incident Commander, confirm the 10:00 AM release correlation via deployment markers and error logs, and immediately flip the feature kill-switch or execute our immutable artifact rollback (safe because we enforce additive backward-compatible DB migrations). Minutes 4–8: I watch 5xx error rates, DB lock saturation, and p99 latency return to baseline while a teammate audits our outbox/DLQ to confirm whether failed transactions rolled back cleanly or require idempotent replay. Minutes 9–15: I give the VP and Customer Support a 3-bullet status update—impact window, recovery confirmed, reconciliation ETA—and move root-cause reproduction to staging, followed within 24 hours by a blameless 5-Whys RCA that adds automated canary rollback thresholds.`,
    }),
    makeQuestion({
      id: "L6_Q2",
      index: 1,
      totalQuestions: 5,
      level: 6,
      category: "PRO Gauntlet Q2 · Resume Claim Cross-Examination",
      difficulty: "PRO Bar-Raiser",
      prompt: `BAR-RAISER CROSS-EXAM: On your profile, you claim experience with "${ctx.featuredHighlightClaim}". Let's stress-test that: what was the single hardest engineering trade-off you personally made there, what alternative design did you explicitly reject, and if data/traffic volume jumped 10x tomorrow morning, which exact component in your design breaks first and how would you re-architect it?`,
      spokenIntro: "Question 2: Principal cross-examination of your own resume claim under 10x scale stress.",
      timeLimitSec: t,
      expectedKeywords: [
        "Trade-Off",
        "Rejected",
        "Bottleneck",
        "10x Scale",
        "Asynchronous",
        "Partitioning",
        "Caching",
      ],
      focusHints: [
        "Be brutally honest and technical—bar-raisers immediately trust engineers who know the exact breaking point of their own code!",
        "Contrast your chosen design against a concrete rejected alternative (e.g. sync vs async, normalized vs denormalized, Flow vs Apex)",
        "Pinpoint the exact 10x bottleneck (DB write lock, Governor CPU/SOQL row limit, single-node memory) and the concrete re-architecture",
      ],
      starterOutline: `1. Core Trade-Off & Rejected Alternative: In ${ctx.featuredProjectOrRole}, I chose [Design A] and explicitly rejected [Design B] because of [latency/limit/maintenance cost].\n2. Exact 10x Breaking Point: At 10x volume, the first bottleneck would be [synchronous DB writes / lock contention / heap limit].\n3. 10x Re-Architecture: Decouple writes via partitioned async queues, add read caching/covering indexes, and shard hot keys.`,
      modelAnswer: `In that ${stackLabel} implementation, my hardest trade-off was choosing asynchronous batched processing with eventual consistency (under 3 seconds) and explicitly rejecting synchronous inline fan-out—even though synchronous code felt simpler initially—because inline processing risked breaching transaction CPU/timeout limits on bulk uploads. If volume jumped 10x overnight, I know the exact component that breaks first: write contention and index maintenance on our hot status/activity table (or parent summary locks) under burst concurrency. To scale cleanly to 10x, I would partition high-churn audit/event tables by time, buffer incoming bursts through sharded async queues with compacted batch upserts, and serve dashboard aggregates from pre-computed materialized summaries rather than live \`COUNT(*)\` scans.`,
    }),
    makeQuestion({
      id: "L6_Q3",
      index: 2,
      totalQuestions: 5,
      level: 6,
      category: "PRO Gauntlet Q3 · High-Scale Consistency Trade-Off Defense",
      difficulty: "PRO Bar-Raiser",
      prompt: `BAR-RAISER ARCHITECTURE: You are designing a high-throughput ${ctx.targetRole} workflow processing 50,000 events per minute where financial/quota accuracy AND fast user feedback both matter. Defend where you draw the line between Strong Consistency (ACID) and Eventual Consistency—and how you guarantee zero silent data loss, ordering per entity, and automated reconciliation.`,
      spokenIntro: "Question 3: Defend consistency boundaries at 50,000 events per minute.",
      timeLimitSec: t,
      expectedKeywords: [
        "Strong Consistency",
        "Eventual Consistency",
        "ACID",
        "Transactional Outbox",
        "Partition Key",
        "Idempotency",
        "Reconciliation",
      ],
      focusHints: [
        "Enforce Strong ACID Consistency strictly inside the local aggregate boundary (e.g. quota ledger / payment state + Outbox insert)",
        "Use Eventual Consistency across downstream projections (analytics, notifications, external CRM sync) partitioned by `entity_id` to preserve per-user ordering",
        "Guarantee zero silent drift via idempotency keys, DLQ alerting, and a scheduled reconciliation job comparing source vs target checksums/counts",
      ],
      starterOutline: `1. Strong ACID Boundary: Keep ledger/quota state + Transactional Outbox strictly ACID in one local DB transaction.\n2. Ordered Eventual Consistency: Stream downstream effects partitioned by user_id/account_id (preserving per-entity order) with idempotent consumers.\n3. Zero Silent Drift: Monotonic version numbers + DLQ + hourly reconciliation sweep auto-healing discrepancies.`,
      modelAnswer:
        "At 50,000 events/minute, distributed two-phase commit (2PC) across services destroys availability and latency, so I draw a surgical boundary: Strong ACID Consistency applies strictly inside the authoritative ledger/quota aggregate—committing the state transition and a Transactional Outbox event atomically with optimistic concurrency (`version = version + 1`). Everything downstream—search indexes, email notifications, analytics, and secondary CRM syncs—runs Eventually Consistent over a partitioned stream keyed by `tenant_id` or `account_id`, which guarantees strict per-entity ordering while scaling horizontally across partitions. To guarantee zero silent data loss, consumers deduplicate via `(event_id)` and monotonic entity version checks, poison messages alert via DLQ, and an automated reconciliation job compares source vs sink watermarks every 15 minutes to self-heal any drift.",
    }),
    makeQuestion({
      id: "L6_Q4",
      index: 3,
      totalQuestions: 5,
      level: 6,
      category: "PRO Gauntlet Q4 · Principal Security & Data Integrity Audit",
      difficulty: "PRO Bar-Raiser",
      prompt: `BAR-RAISER SECURITY AUDIT: You are the final Bar-Raiser signing off on a new ${stackLabel} module handling sensitive candidate/customer records, file uploads, and external webhooks before public launch. Walk through the top 4 critical vulnerabilities you audit for and the exact code/infrastructure controls you mandate before approving launch.`,
      spokenIntro: "Question 4: Principal pre-launch security and data integrity sign-off.",
      timeLimitSec: t,
      expectedKeywords: [
        "Authorization",
        "Injection",
        "Webhook Signature",
        "HMAC",
        "File Upload",
        "Rate Limiting",
        "Secrets",
      ],
      focusHints: [
        "1. Broken Object/Field Authorization (IDOR / missing `with sharing` or `user_id` scoping on every read/download)",
        "2. Injection & Untrusted File Uploads (parameterized SQL/SOQL bind variables, MIME/magic-byte validation, isolated storage outside webroot)",
        "3. Unverified Webhooks & Replay Attacks (verify HMAC-SHA256 signature + timestamp window + idempotency nonce)",
        "4. Secret Leakage & Abuse (zero client-exposed keys, encrypted secrets at rest, strict endpoint rate limits)",
      ],
      starterOutline: `1. Tenant & Object Authorization: Mandate session-scoped user_id / WITH USER_MODE checks on every API & file route.\n2. Injection & Safe File Handling: Parameterized queries only (zero string concat) + size/magic-byte validation on PDF/DOCX uploads.\n3. Webhook Authenticity: Verify HMAC-SHA256 signatures + 5-min timestamp tolerance against replay attacks.\n4. Secret & Rate-Limit Guardrails: AES-256 encrypted credentials, PII-redacted logs, and per-IP/user rate limits.`,
      modelAnswer: `Before signing off, I mandate four non-negotiable guardrails: First, Authorization & Tenant Isolation—every API handler and resume/file download route must enforce server-derived session identity (\`WHERE id = ? AND user_id = ?\` or Salesforce \`with sharing\` + \`WITH USER_MODE\`), completely blocking IDOR enumeration. Second, Injection & File Hardening—100% of SQL/dynamic SOQL must use bound parameters rather than string interpolation, and uploaded files are validated by magic bytes and byte-size caps, stored outside executable webroots with ` +
        `\`Content-Disposition: attachment\`. Third, Webhook Authenticity—inbound webhooks must verify constant-time \`crypto.timingSafeEqual\` HMAC-SHA256 signatures plus a 5-minute timestamp window to block spoofing and replay attacks. Fourth, Secrets & Abuse—integration credentials stay AES-256-GCM encrypted at rest, never serialized to client JSON or logs, backed by sliding-window rate limiters.`,
    }),
    makeQuestion({
      id: "L6_Q5",
      index: 4,
      totalQuestions: 5,
      level: 6,
      category: "PRO Gauntlet Q5 · Closing Top 1% Executive Hire Pitch",
      difficulty: "PRO Bar-Raiser",
      prompt: `FINAL PRO CERTIFICATION PITCH: We have interviewed dozens of strong candidates for ${ctx.targetRole} at ${ctx.targetCompany}. In 60 crisp seconds, convince the Hiring Committee why YOU belong in the top 1%—connecting your verified ${stackLabel} mastery, real engineering proof, and the exact measurable outcomes you will deliver in your first 90 days!`,
      spokenIntro: "Final question for your Level 6 PRO Certification—deliver your closing Top 1% executive pitch!",
      timeLimitSec: t,
      expectedKeywords: [
        top1,
        top2,
        "Ownership",
        "Production",
        "90 Days",
        "Impact",
        "Reliability",
      ],
      focusHints: [
        "Synthesize 3 pillars: (1) Deep verified stack mastery, (2) Proven execution under real constraints, (3) Concrete 90-day ROI for the team",
        "Speak with crisp executive confidence backed by real specifics from your profile—zero generic clichés",
        "Close with a memorable high-ownership commitment",
      ],
      starterOutline: `1. Verified Engineering Edge: I combine deep ${stackLabel} execution ${certLine} with production-first discipline.\n2. Proven Track Record: Demonstrated through ${ctx.featuredProjectOrRole}${ctx.currentCompany ? ` at ${ctx.currentCompany}` : ""}, delivering scalable, limit-safe architecture.\n3. 90-Day Guarantee at ${ctx.targetCompany}: Fast Week-2 shipping, rock-solid reliability, and proactive ownership across your ${ctx.targetRole} roadmap.`,
      modelAnswer: `What separates me into the top 1% for ${ctx.targetRole} at ${ctx.targetCompany} is the combination of deep ${stackLabel} architectural rigor, ${
        ctx.candidateTrack === "working_professional"
          ? `${ctx.yearsOfExperience} of battle-tested production delivery${ctx.currentCompany ? ` including ${ctx.currentCompany}` : ""}`
          : `hands-on end-to-end engineering proof across ${ctx.featuredProjectOrRole}`
      }, and an owner's mindset toward reliability and business impact. I don't just write features that pass happy-path demos—I engineer for bulk scale, strict security boundaries, observability, and clean maintainability from day one. In my first 30 days at ${ctx.targetCompany}, I will master your domain and ship high-confidence fixes; by day 60, own complex ${top1} and ${top2} deliverables independently; and by day 90, measurably improve release velocity and production resilience across the team.`,
    }),
  ];
}

const CONCEPT_SYNONYM_GROUPS: Record<string, string[]> = {
  owd: ["owd", "organization-wide", "org-wide", "org wide", "private", "public read"],
  "permission sets": ["permission set", "perm set", "permission sets"],
  profiles: ["profile", "profiles", "crud"],
  "role hierarchy": ["role hierarchy", "hierarchy", "vertical access"],
  "sharing rules": ["sharing rule", "criteria-based", "owner-based", "manual sharing", "apex sharing"],
  "field-level security": ["fls", "field-level", "field level", "stripinaccessible", "user_mode"],
  "with sharing": ["with sharing", "inherited sharing", "user_mode", "enforce sharing"],
  "governor limits": ["governor", "limit", "101", "100 soql", "150 dml", "multi-tenant", "multitenant"],
  bulkification: ["bulkif", "collection", "outside the loop", "batch", "200 records"],
  "100 soql": ["100 soql", "101", "too many soql", "query limit"],
  "150 dml": ["150 dml", "dml limit", "10,000", "10000", "database.update", "database.upsert"],
  "before-save flow": ["before-save", "before save", "fast field", "record-triggered"],
  "after-save flow": ["after-save", "after save", "flow", "related record"],
  "order of execution": ["order of execution", "save order", "before trigger", "after trigger", "commit"],
  "handler pattern": ["handler", "single trigger", "one trigger", "service layer", "domain layer"],
  recursion: ["recursion", "recursive", "static set", "set<id>", "re-entry", "loop guard"],
  "selective query": ["selective", "query optimizer", "indexed", "selectivity", "10%"],
  "soql for loop": ["soql for loop", "chunk", "stream", "200-record"],
  "heap size": ["heap", "6mb", "12mb", "memory"],
  "lightning message service": ["lms", "lightning message", "messagechannel", "publish", "subscribe"],
  "@wire": ["@wire", "wire adapter", "lds", "lightning data service", "reactive"],
  refreshapex: ["refreshapex", "notifyrecordupdateavailable", "cache invalidat"],
  queueable: ["queueable", "enqueuejob", "asyncapexjob"],
  finalizer: ["finalizer", "transaction finalizer", "recovery", "error log"],
  "database.batchable": ["batchable", "batch apex", "querylocator", "database.stateful"],
  "platform events": ["platform event", "eventbus", "pub/sub", "publishaftercommit", "replayid"],
  "n+1 query": ["n+1", "n + 1", "round-trip", "batch query", "eager load"],
  "explain analyze": ["explain", "query plan", "execution plan", "seq scan", "index scan"],
  "composite index": ["composite index", "b-tree", "leftmost", "covering index", "indexed"],
  idempotency: ["idempoten", "dedup", "duplicate", "on conflict", "upsert", "unique"],
  "idempotency key": ["idempotency-key", "idempotency key", "idempoten", "unique key"],
  "abortcontroller": ["abortcontroller", "abort()", "signal", "cancel", "stale"],
  "race condition": ["race condition", "concurrent", "atomic", "lock", "toctou", "mutex"],
  "transactional outbox": ["outbox", "dual-write", "atomic event", "publishaftercommit"],
  "exponential backoff": ["exponential backoff", "backoff", "retry", "throttl"],
  jitter: ["jitter", "thundering herd", "randomized delay"],
  "circuit breaker": ["circuit breaker", "half-open", "open circuit", "fail fast"],
  "dead-letter queue": ["dlq", "dead-letter", "dead letter", "quarantine", "poison"],
  idor: ["idor", "object-level", "user_id", "tenant isolation", "broken access"],
  rbac: ["rbac", "role-based", "authorization", "permission", "least privilege"],
  httponly: ["httponly", "samesite", "secure cookie", "session cookie"],
  rollback: ["rollback", "roll back", "revert", "kill-switch", "kill switch", "feature flag"],
  "30-60-90": ["30", "60", "90", "first month", "ramp", "onboard"],
};

function matchesConcept(lowerAnswer: string, concept: string): boolean {
  const key = concept.trim().toLowerCase();
  if (!key) return false;
  if (lowerAnswer.includes(key)) return true;

  const synonyms = CONCEPT_SYNONYM_GROUPS[key];
  if (synonyms && synonyms.some((syn) => lowerAnswer.includes(syn))) {
    return true;
  }

  // Token overlap fallback for multi-word concepts (e.g. "Cursor Pagination" -> "cursor" + "paginat")
  const tokens = key.split(/[\s/\-_]+/).filter((t) => t.length >= 4);
  if (tokens.length >= 2) {
    const matchedTokens = tokens.filter((tok) => lowerAnswer.includes(tok.slice(0, 5)));
    if (matchedTokens.length >= Math.ceil(tokens.length * 0.65)) return true;
  }
  return false;
}

/**
 * Manual 5-Pillar Deterministic Answer Evaluator (`0-100` score, zero external AI APIs):
 *  1. `technicalDepth` (0-30)
 *  2. `starStructure` (0-20)
 *  3. `resumeGrounding` (0-20)
 *  4. `communicationClarity` (0-15)
 *  5. `productionReadiness` (0-15)
 */
export function evaluateInterviewAnswer(params: {
  question: InterviewQuestion;
  answerText: string;
  ctx: CandidateInterviewContext;
  passThreshold: number;
}): AnswerEvaluation {
  const { question, ctx, passThreshold } = params;
  const raw = (params.answerText || "").trim();
  const lower = raw.toLowerCase();
  const words = raw.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  const fillerMatches =
    lower.match(/\b(um+|uh+|erm+|hmm+|like basically|you know|sort of|kind of|i guess)\b/gi) || [];
  const fillerCount = fillerMatches.length;

  if (wordCount < 5) {
    const emptyRubric: InterviewRubricBreakdown = {
      technicalDepth: wordCount > 0 ? 2 : 0,
      starStructure: 0,
      resumeGrounding: 0,
      communicationClarity: wordCount > 0 ? 2 : 0,
      productionReadiness: 0,
    };
    const total = emptyRubric.technicalDepth + emptyRubric.communicationClarity;
    const fb =
      "Your response was too brief to evaluate technical depth. Take a breath and walk me through the mechanism, a concrete example from your stack, and how you handle edge cases—aiming for at least 45–120 words.";
    return {
      totalScore: total,
      score: total,
      passedQuestion: false,
      rubric: emptyRubric,
      pillars: buildPillarList(emptyRubric),
      interviewerFeedback: fb,
      spokenFeedback: fb,
      matchedConcepts: [],
      missedConcepts: question.expectedKeywords.slice(0, 4),
      improvementTips: [
        `Cover key concepts: ${question.expectedKeywords.slice(0, 4).join(", ")}`,
        "Structure your response with Situation/Context -> Concrete Technical Actions -> Measurable Result",
        "Aim for 50–150 spoken/typed words with at least one real tool or metric",
      ],
      modelAnswer: question.modelAnswer,
      referenceAnswer: question.modelAnswer,
      wordCount,
      fillerCount,
    };
  }

  // 1. Technical Depth (0-30)
  const matchedConcepts: string[] = [];
  const missedConcepts: string[] = [];
  for (const kw of question.expectedKeywords) {
    if (matchesConcept(lower, kw)) {
      matchedConcepts.push(kw);
    } else {
      missedConcepts.push(kw);
    }
  }

  // Also check candidate's verified tech stack & engineering vocabulary
  const matchedCandidateTech = ctx.verifiedStack.filter((skill) => {
    const clean = skill.toLowerCase().replace(/\s*\(.*?\)\s*/g, "").trim();
    return clean.length >= 2 && lower.includes(clean);
  });

  for (const st of matchedCandidateTech) {
    if (!matchedConcepts.some((m) => m.toLowerCase() === st.toLowerCase())) {
      matchedConcepts.push(st);
    }
  }

  const domainTerms =
    lower.match(
      /\b(architecture|schema|query|index|cache|async|queue|latency|transaction|api|payload|bulk|governor|trigger|flow|component|state|token|security|isolation|complexity|partition|idempotent|retry|rollback|pipeline|validation|test)\b/g
    ) || [];
  const uniqueDomainTerms = new Set(domainTerms).size;

  const expectedRatio =
    question.expectedKeywords.length > 0
      ? matchedConcepts.length / question.expectedKeywords.length
      : 0.5;
  let technicalDepth = Math.round(
    Math.min(
      30,
      expectedRatio * 20 +
        Math.min(6, uniqueDomainTerms * 1.2) +
        (wordCount >= 40 ? 4 : wordCount >= 20 ? 2 : 0)
    )
  );
  if (matchedConcepts.length >= 4 && wordCount >= 45) {
    technicalDepth = Math.max(technicalDepth, 23);
  }
  technicalDepth = Math.min(30, Math.max(2, technicalDepth));

  // 2. STAR Structure (0-20)
  const hasSituation =
    /\b(in my|at |during|when |while |project|experience|scenario|context|problem|challenge|requirement|suppose|for example|for instance|architecture|system)\b/i.test(
      raw
    );
  const actionVerbMatches =
    lower.match(
      /\b(built|implemented|designed|resolved|optimized|configured|tested|queried|architected|refactored|debugged|deployed|integrated|automated|migrated|led|profiled|indexed|bulkified|created|developed|enforced|partitioned|cached|validated|monitored|isolated|throttled|mentored)\b/g
    ) || [];
  const uniqueActions = new Set(actionVerbMatches).size;
  const hasResult =
    /\b(result|reduced|improved|increased|achieved|ensured|prevented|eliminated|outcome|impact|faster|zero|cut|delivered|passed|scaled|dropped|saved|guarantee|sla|reliability)\b/i.test(
      raw
    ) || /\b\d+\s*(%|x|ms|sec|s\b|minutes|hrs|records|users|rows|rps|lpa)\b/i.test(raw);

  const situationPts = hasSituation ? 6 : wordCount >= 30 ? 3 : 1;
  const actionPts = Math.min(8, uniqueActions >= 3 ? 8 : uniqueActions === 2 ? 6 : uniqueActions === 1 ? 4 : 1);
  const resultPts = hasResult ? 6 : wordCount >= 55 ? 2 : 0;
  const starStructure = Math.min(20, situationPts + actionPts + resultPts);

  // 3. Resume & Concrete Metric Grounding (0-20)
  const hasMetric =
    /\b\d+(\.\d+)?\s*(%|percent|ms|milliseconds|sec|seconds|mins|minutes|hours|days|users|records|rows|requests|rps|x|years|yrs|lpa|mb|gb|k\b|m\b)\b/i.test(
      raw
    ) || /\b(100|150|200|10,000|50,000|99\.9|o\(n\)|o\(1\)|o\(log n\))\b/i.test(raw);

  const companyOrProjectTokens = [
    ctx.currentCompany,
    ...(ctx.linkedinProfile.experience || []).map((e) => e.company),
    ctx.targetCompany,
    ...ctx.featuredProjectOrRole.split(/\s+/).filter((w) => w.length >= 5),
  ]
    .filter(Boolean)
    .map((s) => s.toLowerCase());

  const mentionsRealEntity = companyOrProjectTokens.some((tok) => tok && lower.includes(tok));
  const concreteArtifactMatches =
    lower.match(
      /\b(map|set|list|sql|soql|dml|lwc|apex|flow|react|next\.js|typescript|python|java|spring|docker|aws|redis|postgres|sqlite|jwt|oauth|hmac|cookie|rest|webhook|dlq|cron|git|ci\/cd|jest|sandbox)\b/g
    ) || [];
  const uniqueArtifacts = new Set(concreteArtifactMatches).size;

  let resumeGrounding = 4;
  if (matchedCandidateTech.length >= 2) resumeGrounding += 5;
  else if (matchedCandidateTech.length === 1) resumeGrounding += 3;
  if (uniqueArtifacts >= 3) resumeGrounding += 5;
  else if (uniqueArtifacts >= 1) resumeGrounding += 3;
  if (hasMetric) resumeGrounding += 4;
  if (mentionsRealEntity) resumeGrounding += 3;
  resumeGrounding = Math.min(20, resumeGrounding);

  // 4. Communication Clarity & Pacing (0-15)
  let clarityBase = 4;
  if (wordCount >= 65 && wordCount <= 260) clarityBase = 13;
  else if (wordCount >= 40 && wordCount < 65) clarityBase = 11;
  else if (wordCount > 260 && wordCount <= 360) clarityBase = 12;
  else if (wordCount > 360) clarityBase = 10;
  else if (wordCount >= 22 && wordCount < 40) clarityBase = 8;
  else if (wordCount >= 12) clarityBase = 5;

  const sentenceCount = raw.split(/[.!?;\n]+/).filter((s) => s.trim().length > 3).length;
  const hasStructureMarkers =
    /\b(first|second|third|finally|step 1|1\.|additionally|furthermore|because|therefore|specifically|for example|in summary)\b/i.test(
      raw
    ) || sentenceCount >= 3;

  if (hasStructureMarkers) clarityBase += 2;
  const fillerRatio = wordCount > 0 ? fillerCount / wordCount : 0;
  if (fillerRatio > 0.08) clarityBase -= 3;
  else if (fillerRatio > 0.04) clarityBase -= 1;
  const communicationClarity = Math.min(15, Math.max(2, clarityBase));

  // 5. Production Readiness & Edge Cases (0-15)
  const prodSignals = [
    /\b(edge case|null|empty|boundary|duplicate|fallback|graceful|idempoten)\b/i.test(raw),
    /\b(limit|governor|bulk|scale|latency|p99|p95|pagination|batch|cache|index|concurrency|lock|memory)\b/i.test(
      raw
    ),
    /\b(error|exception|try|catch|retry|backoff|dlq|dead-letter|rollback|timeout|validation)\b/i.test(
      raw
    ),
    /\b(security|auth|rbac|sharing|user_mode|fls|crud|idor|encrypt|httponly|sanitize|parameterized|hmac|least privilege)\b/i.test(
      raw
    ),
    /\b(test|unit test|assert|mock|ci\/cd|staging|sandbox|log|monitor|trace|alert|sla|rca)\b/i.test(raw),
  ].filter(Boolean).length;

  const productionReadiness = Math.min(
    15,
    prodSignals >= 4
      ? 15
      : prodSignals === 3
        ? 13
        : prodSignals === 2
          ? 10
          : prodSignals === 1
            ? 7
            : wordCount >= 50
              ? 4
              : 2
  );

  const rubric: InterviewRubricBreakdown = {
    technicalDepth,
    starStructure,
    resumeGrounding,
    communicationClarity,
    productionReadiness,
  };

  const totalScore = Math.min(
    100,
    technicalDepth + starStructure + resumeGrounding + communicationClarity + productionReadiness
  );

  const tips: string[] = [];
  if (missedConcepts.length > 0 && technicalDepth < 24) {
    tips.push(
      `Weave in key domain mechanics: ${missedConcepts.slice(0, 3).join(", ")}.`
    );
  }
  if (!hasResult || !hasMetric) {
    tips.push(
      "Quantify your engineering impact with concrete numbers (e.g., % latency reduction, 200-record batch safety, SLA %, or user scale)."
    );
  }
  if (uniqueActions < 2) {
    tips.push(
      "Use decisive first-person engineering action verbs ('I architected', 'I bulkified', 'I indexed', 'I validated') to showcase personal ownership."
    );
  }
  if (prodSignals < 2) {
    tips.push(
      "Mention production edge cases—such as failure retries, security/RBAC checks, governor/rate limits, or automated tests."
    );
  }
  if (wordCount < 45) {
    tips.push(
      `Expand your explanation slightly (currently ${wordCount} words; 65–160 words hits the executive sweet spot).`
    );
  }
  if (tips.length === 0) {
    tips.push(
      "Outstanding executive-grade answer—keep maintaining this crisp structure, metric proof, and production edge-case rigor!"
    );
  }

  let interviewerFeedback = "";
  if (totalScore >= 82) {
    interviewerFeedback = `Strong bar-raiser response (${totalScore}/100)! You nailed ${
      matchedConcepts.slice(0, 3).join(", ") || "the core architecture"
    } with clear structure and production awareness.`;
  } else if (totalScore >= passThreshold) {
    interviewerFeedback = `Solid, pass-grade explanation (${totalScore}/100). You covered ${
      matchedConcepts.slice(0, 2).join(" and ") || "key fundamentals"
    } well${
      missedConcepts[0]
        ? `; mentioning ${missedConcepts.slice(0, 2).join(" and ")} would push this into top-tier territory.`
        : "."
    }`;
  } else if (totalScore >= 40) {
    interviewerFeedback = `Good start (${totalScore}/100), ${ctx.firstName}, though a live panel will probe deeper on ${
      missedConcepts.slice(0, 2).join(" and ") || "concrete implementation mechanics and measurable outcomes"
    }.`;
  } else {
    interviewerFeedback = `That stayed a bit high-level (${totalScore}/100). Be sure to anchor your answer in ${
      question.expectedKeywords.slice(0, 3).join(", ")
    } along with a concrete example and edge-case handling.`;
  }

  return {
    totalScore,
    score: totalScore,
    passedQuestion: totalScore >= passThreshold,
    rubric,
    pillars: buildPillarList(rubric),
    interviewerFeedback,
    spokenFeedback: interviewerFeedback,
    matchedConcepts: matchedConcepts.slice(0, 8),
    missedConcepts: missedConcepts.slice(0, 5),
    improvementTips: tips.slice(0, 4),
    modelAnswer: question.modelAnswer,
    referenceAnswer: question.modelAnswer,
    wordCount,
    fillerCount,
  };
}

function buildPillarList(rubric: InterviewRubricBreakdown): RubricPillarItem[] {
  return [
    { key: "technicalDepth", label: "Technical Depth", score: rubric.technicalDepth, maxScore: 30 },
    { key: "starStructure", label: "STAR Structure", score: rubric.starStructure, maxScore: 20 },
    { key: "resumeGrounding", label: "Resume Grounding", score: rubric.resumeGrounding, maxScore: 20 },
    {
      key: "communicationClarity",
      label: "Clarity & Pace",
      score: rubric.communicationClarity,
      maxScore: 15,
    },
    {
      key: "productionReadiness",
      label: "Edge Cases & Prod",
      score: rubric.productionReadiness,
      maxScore: 15,
    },
  ];
}

function buildFollowUpProbeQuestion(params: {
  parentQuestion: InterviewQuestion;
  missedConcepts: string[];
  ctx: CandidateInterviewContext;
  insertIndex: number;
  newTotalQuestions: number;
}): InterviewQuestion {
  const { parentQuestion, missedConcepts, ctx, insertIndex, newTotalQuestions } = params;
  const focus1 = missedConcepts[0] || parentQuestion.expectedKeywords[0] || "edge-case handling";
  const focus2 = missedConcepts[1];
  const focusPhrase = focus2 ? `${focus1} and ${focus2}` : focus1;

  const probePrompt = `⚡ Live Follow-Up Probe: You laid out a reasonable starting direction—now let's zoom in specifically on ${focusPhrase}. How would you implement or safeguard ${focusPhrase} in production for ${ctx.targetRole} at ${ctx.targetCompany}, and what happens if that safeguard is missing?`;

  const probeHints = [
    `Address ${focus1} directly with concrete mechanism & syntax/pattern`,
    ...(focus2 ? [`Explain how ${focus2} interacts under load or edge cases`] : []),
    "Give one concrete failure mode prevented + measurable reliability benefit (earns up to +18 bonus pts on your main question!)",
  ];

  const probeModel = `Focusing specifically on ${focusPhrase}: ${parentQuestion.modelAnswer}`;

  return {
    id: `${parentQuestion.id}_PROBE`,
    index: insertIndex,
    questionNumber: insertIndex + 1,
    totalQuestions: newTotalQuestions,
    level: parentQuestion.level,
    category: `${parentQuestion.category} · ⚡ Follow-Up Probe`,
    difficulty: parentQuestion.difficulty,
    prompt: probePrompt,
    question: probePrompt,
    spokenIntro: `Let me ask one quick follow-up probe on ${focus1} so you can lock in full credit.`,
    timeLimitSec: 75,
    expectedKeywords: missedConcepts.length > 0 ? missedConcepts : parentQuestion.expectedKeywords.slice(0, 3),
    focusHints: probeHints,
    expectedFocusHints: probeHints,
    starterOutline: `Specifically regarding ${focusPhrase}:\n1. Exact Mechanism: I enforce [${focus1}] by implementing [concrete pattern].\n2. Failure Prevented: Without this, production hits [timeout / data leak / limit crash].\n3. Verification: Validated via [automated test / metric check].`,
    modelAnswer: probeModel,
    referenceAnswer: probeModel,
    isFollowUp: true,
    parentQuestionId: parentQuestion.id,
    missedConceptFocus: focusPhrase,
  };
}

function parseSessionRow(row: Record<string, unknown>): InterviewSessionPayload {
  const level = Number(row.level || 1);
  const bp = getBlueprint(level);
  let questions: InterviewQuestion[] = [];
  let answers: AnswerTurnRecord[] = [];
  let feedback: StageCompletionResult | null = null;

  try {
    const parsedQ = JSON.parse(String(row.questions_json || "[]"));
    if (Array.isArray(parsedQ)) questions = parsedQ;
  } catch {
    questions = [];
  }

  try {
    const parsedA = JSON.parse(String(row.answers_json || "[]"));
    if (Array.isArray(parsedA)) answers = parsedA;
  } catch {
    answers = [];
  }

  try {
    const parsedF = JSON.parse(String(row.feedback_json || "{}"));
    if (parsedF && typeof parsedF === "object" && "overallScore" in parsedF) {
      feedback = parsedF as StageCompletionResult;
    }
  } catch {
    feedback = null;
  }

  const currentIdx = Number(row.current_question_idx || 0);
  const statusRaw = String(row.status || "in_progress");
  const status: InterviewSessionPayload["status"] =
    statusRaw === "completed" ? "completed" : statusRaw === "abandoned" ? "abandoned" : "in_progress";

  const currentQuestion =
    status === "in_progress" && currentIdx >= 0 && currentIdx < questions.length
      ? questions[currentIdx]
      : null;

  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    candidateTrack:
      row.candidate_track === "working_professional" ? "working_professional" : "student_passout",
    level,
    stageTitle: String(row.stage_title || bp.title),
    targetRole: String(row.target_role || ""),
    targetCompany: String(row.target_company || ""),
    status,
    currentQuestionIdx: currentIdx,
    totalQuestions: Number(row.total_questions || questions.length || bp.questionCount),
    overallScore: Number(row.overall_score || 0),
    passed: Boolean(row.passed),
    passThreshold: bp.passThreshold,
    isProLevel: bp.isProLevel,
    questions,
    answers,
    currentQuestion,
    feedback,
    startedAt: String(row.started_at || ""),
    completedAt: String(row.completed_at || ""),
  };
}

function signSessionPayload(compressedPayload: string): string {
  return crypto
    .createHmac("sha256", getSessionTokenSecret())
    .update(compressedPayload)
    .digest("base64url");
}

/**
 * Packs and signs an `interview_sessions` row using raw DEFLATE + HMAC-SHA256
 * so live interviews survive seamlessly across isolated Vercel Lambda containers.
 */
export function encodeInterviewSessionToken(sessionId: number, userId: number): string {
  try {
    const db = getDb();
    ensureInterviewTables(db);
    const row = db
      .prepare("SELECT * FROM interview_sessions WHERE id = ? AND user_id = ?")
      .get(Number(sessionId), Number(userId)) as Record<string, unknown> | undefined;

    if (!row) return "";

    const packed = {
      id: Number(row.id),
      user_id: Number(row.user_id),
      candidate_track: String(row.candidate_track || "student_passout"),
      level: Number(row.level || 1),
      stage_title: String(row.stage_title || ""),
      target_role: String(row.target_role || ""),
      target_company: String(row.target_company || ""),
      status: String(row.status || "in_progress"),
      current_question_idx: Number(row.current_question_idx || 0),
      total_questions: Number(row.total_questions || 4),
      overall_score: Number(row.overall_score || 0),
      passed: Number(row.passed || 0),
      questions_json: String(row.questions_json || "[]"),
      answers_json: String(row.answers_json || "[]"),
      feedback_json: String(row.feedback_json || "{}"),
      started_at: String(row.started_at || new Date().toISOString()),
      completed_at: String(row.completed_at || ""),
    };

    const compressed = zlib
      .deflateRawSync(Buffer.from(JSON.stringify(packed), "utf8"))
      .toString("base64url");
    return `${compressed}.${signSessionPayload(compressed)}`;
  } catch {
    return "";
  }
}

/**
 * Verifies a signed `sessionToken` and restores the `interview_sessions` row
 * into the current Lambda container's `/tmp` SQLite DB if missing or stale.
 */
export function restoreInterviewSessionFromToken(
  token: string | undefined,
  userId: number
): number | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.trim().split(".");
  if (parts.length !== 2) return null;
  const [compressed, sig] = parts;
  if (!compressed || !sig) return null;

  const expectedSig = signSessionPayload(compressed);
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const jsonStr = zlib.inflateRawSync(Buffer.from(compressed, "base64url")).toString("utf8");
    const packed = JSON.parse(jsonStr) as Record<string, unknown>;
    if (!packed || Number(packed.user_id) !== Number(userId)) {
      return null;
    }

    const db = getDb();
    ensureInterviewTables(db);

    const targetId = Number(packed.id || 0);
    if (targetId <= 0) return null;

    const existing = db
      .prepare("SELECT id, user_id, current_question_idx, status FROM interview_sessions WHERE id = ?")
      .get(targetId) as Record<string, unknown> | undefined;

    if (!existing) {
      db.prepare(
        `INSERT OR REPLACE INTO interview_sessions (
          id, user_id, candidate_track, level, stage_title, target_role, target_company,
          status, current_question_idx, total_questions, overall_score, passed,
          questions_json, answers_json, feedback_json, started_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        targetId,
        Number(userId),
        String(packed.candidate_track || "student_passout"),
        Number(packed.level || 1),
        String(packed.stage_title || ""),
        String(packed.target_role || ""),
        String(packed.target_company || ""),
        String(packed.status || "in_progress"),
        Number(packed.current_question_idx || 0),
        Number(packed.total_questions || 4),
        Number(packed.overall_score || 0),
        Number(packed.passed || 0),
        String(packed.questions_json || "[]"),
        String(packed.answers_json || "[]"),
        String(packed.feedback_json || "{}"),
        String(packed.started_at || new Date().toISOString()),
        String(packed.completed_at || "")
      );
      return targetId;
    }

    if (Number(existing.user_id) === Number(userId)) {
      const tokenIdx = Number(packed.current_question_idx || 0);
      const dbIdx = Number(existing.current_question_idx || 0);
      if (
        tokenIdx > dbIdx ||
        (String(existing.status) === "in_progress" && String(packed.status) !== "in_progress")
      ) {
        db.prepare(
          `INSERT OR REPLACE INTO interview_sessions (
            id, user_id, candidate_track, level, stage_title, target_role, target_company,
            status, current_question_idx, total_questions, overall_score, passed,
            questions_json, answers_json, feedback_json, started_at, completed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          targetId,
          Number(userId),
          String(packed.candidate_track || "student_passout"),
          Number(packed.level || 1),
          String(packed.stage_title || ""),
          String(packed.target_role || ""),
          String(packed.target_company || ""),
          String(packed.status || "in_progress"),
          tokenIdx,
          Number(packed.total_questions || 4),
          Number(packed.overall_score || 0),
          Number(packed.passed || 0),
          String(packed.questions_json || "[]"),
          String(packed.answers_json || "[]"),
          String(packed.feedback_json || "{}"),
          String(packed.started_at || new Date().toISOString()),
          String(packed.completed_at || "")
        );
      }
      return targetId;
    }

    // Rare cross-container AUTOINCREMENT ID collision with another user: insert cleanly under a fresh ID
    const inserted = db
      .prepare(
        `INSERT INTO interview_sessions (
          user_id, candidate_track, level, stage_title, target_role, target_company,
          status, current_question_idx, total_questions, overall_score, passed,
          questions_json, answers_json, feedback_json, started_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        Number(userId),
        String(packed.candidate_track || "student_passout"),
        Number(packed.level || 1),
        String(packed.stage_title || ""),
        String(packed.target_role || ""),
        String(packed.target_company || ""),
        String(packed.status || "in_progress"),
        Number(packed.current_question_idx || 0),
        Number(packed.total_questions || 4),
        Number(packed.overall_score || 0),
        Number(packed.passed || 0),
        String(packed.questions_json || "[]"),
        String(packed.answers_json || "[]"),
        String(packed.feedback_json || "{}"),
        String(packed.started_at || new Date().toISOString()),
        String(packed.completed_at || "")
      );
    return Number(inserted.lastInsertRowid);
  } catch {
    return null;
  }
}

export function getStageSummariesForUser(
  userId: number,
  candidateTrack: CandidateTrack,
  defaultRole: string
): StageSummary[] {
  const db = getDb();
  ensureInterviewTables(db);

  // Level 1 is ALWAYS unlocked by default
  db.prepare(
    `INSERT INTO interview_stage_progress (user_id, candidate_track, target_role, level, unlocked)
     VALUES (?, ?, ?, 1, 1)
     ON CONFLICT(user_id, level) DO UPDATE SET unlocked = 1`
  ).run(userId, candidateTrack, defaultRole);

  const rows = db
    .prepare("SELECT * FROM interview_stage_progress WHERE user_id = ? ORDER BY level ASC")
    .all(userId) as Array<Record<string, unknown>>;

  const byLevel = new Map<number, Record<string, unknown>>();
  for (const r of rows) {
    byLevel.set(Number(r.level), r);
  }

  // Enforce sequential cascade: if Level L-1 is completed, Level L is guaranteed unlocked
  return STAGE_BLUEPRINTS.map((bp) => {
    const row = byLevel.get(bp.level);
    const prevRow = bp.level > 1 ? byLevel.get(bp.level - 1) : undefined;
    const prevCompleted = bp.level === 1 ? true : Boolean(prevRow?.completed);
    const unlocked = bp.level === 1 || Boolean(row?.unlocked) || prevCompleted;
    const completed = Boolean(row?.completed);
    const bestScore = Number(row?.best_score || 0);
    const attempts = Number(row?.attempts || 0);
    const badgeEarned = String(row?.badge_earned || (completed ? bp.badgeLabel : ""));
    const lastCompletedAt = String(row?.last_completed_at || "");

    const prevBp = bp.level > 1 ? getBlueprint(bp.level - 1) : bp;
    const unlockRequirementText = completed
      ? bp.level < 6
        ? `✓ Cleared (${bestScore}%) · Level ${bp.level + 1} Unlocked`
        : `🏆 PRO Certified (${bestScore}%)`
      : unlocked
        ? "🔓 Ready to Start Live Interview"
        : `🔒 Clear Level ${bp.level - 1} (${prevBp.passThreshold}%+) to Unlock`;

    return {
      ...bp,
      unlocked,
      completed,
      bestScore,
      attempts,
      badgeEarned,
      lastCompletedAt,
      unlockRequirementText,
    };
  });
}

export function computeInterviewStats(stages: StageSummary[], recentSessions: RecentSessionSummary[]) {
  const highestUnlockedLevel = stages.reduce(
    (max, s) => (s.unlocked && s.level > max ? s.level : max),
    1
  );
  const completedStages = stages.filter((s) => s.completed);
  const levelsCompleted = completedStages.length;

  const completedScores = completedStages.map((s) => s.bestScore).filter((n) => n > 0);
  const sessionScores = recentSessions
    .filter((s) => s.status === "completed" && s.overallScore > 0)
    .map((s) => s.overallScore);

  const scorePool = completedScores.length > 0 ? completedScores : sessionScores;
  const averageScore =
    scorePool.length > 0
      ? Math.round(scorePool.reduce((acc, v) => acc + v, 0) / scorePool.length)
      : 0;

  const level6 = stages.find((s) => s.level === 6);
  const proCertified = Boolean(level6?.completed);

  return {
    highestUnlockedLevel,
    levelsCompleted,
    averageScore,
    proCertified,
    proBadge: proCertified ? "🏆 Level 6 PRO Interview Certified" : "",
    totalSessionsCompleted: recentSessions.filter((s) => s.status === "completed").length,
  };
}

export function getInterviewDashboardState(
  userId: number,
  options?: { jobId?: number | null; customRole?: string; customCompany?: string }
) {
  const db = getDb();
  ensureInterviewTables(db);

  const ctx = buildCandidateInterviewContext(userId, options);
  if (!ctx) return null;

  const stages = getStageSummariesForUser(userId, ctx.candidateTrack, ctx.targetRole);

  const activeRow = db
    .prepare(
      `SELECT * FROM interview_sessions
       WHERE user_id = ? AND status = 'in_progress'
       ORDER BY id DESC LIMIT 1`
    )
    .get(userId) as Record<string, unknown> | undefined;

  const activeSession = activeRow ? parseSessionRow(activeRow) : null;
  const activeSessionToken = activeSession
    ? encodeInterviewSessionToken(activeSession.id, userId)
    : "";
  if (activeSession && activeSessionToken) {
    activeSession.sessionToken = activeSessionToken;
  }

  const recentRows = db
    .prepare(
      `SELECT * FROM interview_sessions
       WHERE user_id = ?
       ORDER BY id DESC LIMIT 12`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const recentSessions: RecentSessionSummary[] = recentRows.map((r) => {
    const parsed = parseSessionRow(r);
    return {
      id: parsed.id,
      level: parsed.level,
      stageTitle: parsed.stageTitle,
      candidateTrack: parsed.candidateTrack,
      targetRole: parsed.targetRole,
      targetCompany: parsed.targetCompany,
      status: parsed.status,
      overallScore: parsed.overallScore,
      passed: parsed.passed,
      passThreshold: parsed.passThreshold,
      isProLevel: parsed.isProLevel,
      totalQuestions: parsed.totalQuestions,
      answeredCount: parsed.answers.length,
      startedAt: parsed.startedAt,
      completedAt: parsed.completedAt,
    };
  });

  const stats = computeInterviewStats(stages, recentSessions);

  return {
    ok: true as const,
    candidateTrack: ctx.candidateTrack,
    profileSummary: {
      fullName: ctx.fullName,
      headline: ctx.headline,
      candidateTrack: ctx.candidateTrack,
      trackLabel: ctx.trackLabel,
      experienceSummary:
        ctx.candidateTrack === "working_professional"
          ? `${ctx.yearsOfExperience}${ctx.currentDesignation ? ` · ${ctx.currentDesignation}` : ""}${
              ctx.currentCompany ? ` at ${ctx.currentCompany}` : ""
            }`
          : `${ctx.graduationYear} Passout · ${ctx.collegeBranch}${ctx.cgpa ? ` · CGPA ${ctx.cgpa}` : ""}`,
      primaryDomain: ctx.primaryDomain,
      domainLabel: ctx.domainLabel,
      topSkills: ctx.verifiedStack,
      targetRoles: ctx.targetRoles,
      defaultTargetRole: ctx.targetRole,
      defaultTargetCompany: ctx.targetCompany,
      currentCompany: ctx.currentCompany,
      currentDesignation: ctx.currentDesignation,
      yearsOfExperience: ctx.yearsOfExperience,
      graduationYear: ctx.graduationYear,
      collegeBranch: ctx.collegeBranch,
      cgpa: ctx.cgpa,
      noticePeriod: ctx.noticePeriod,
      certifications: ctx.certifications,
      featuredProjectOrRole: ctx.featuredProjectOrRole,
      resumeAvailable: ctx.resumeText.trim().length > 40,
      linkedinSynced: Boolean(ctx.linkedinProfile.synced),
    },
    stages,
    activeSession,
    sessionToken: activeSessionToken || undefined,
    recentSessions,
    stats,
  };
}

export function unlockStageForUser(userId: number, level: number) {
  const db = getDb();
  ensureInterviewTables(db);
  const clamped = Math.max(1, Math.min(6, Math.round(level || 1)));
  const ctx = buildCandidateInterviewContext(userId);
  if (!ctx) throw new Error("Candidate profile not found");

  db.prepare(
    `INSERT INTO interview_stage_progress (user_id, candidate_track, target_role, level, unlocked, updated_at)
     VALUES (?, ?, ?, ?, 1, datetime('now'))
     ON CONFLICT(user_id, level) DO UPDATE SET unlocked = 1, updated_at = datetime('now')`
  ).run(userId, ctx.candidateTrack, ctx.targetRole, clamped);

  const dashboard = getInterviewDashboardState(userId);
  return {
    ok: true as const,
    unlockedLevel: clamped,
    stages: dashboard?.stages || [],
    stats: dashboard?.stats,
  };
}

export function startInterviewStageSession(
  userId: number,
  options: {
    level: number;
    jobId?: number | null;
    customRole?: string;
    customCompany?: string;
    unlockForPractice?: boolean;
  }
) {
  const db = getDb();
  ensureInterviewTables(db);

  const clampedLevel = Math.max(1, Math.min(6, Math.round(options.level || 1)));
  const ctx = buildCandidateInterviewContext(userId, {
    jobId: options.jobId,
    customRole: options.customRole,
    customCompany: options.customCompany,
  });
  if (!ctx) {
    throw new Error("Candidate profile not found");
  }

  if (options.unlockForPractice) {
    unlockStageForUser(userId, clampedLevel);
  }

  const stages = getStageSummariesForUser(userId, ctx.candidateTrack, ctx.targetRole);
  const targetStage = stages.find((s) => s.level === clampedLevel);
  if (!targetStage || !targetStage.unlocked) {
    const prevBp = getBlueprint(Math.max(1, clampedLevel - 1));
    const err = new Error(
      `Stage ${clampedLevel} is currently locked. Pass Stage ${clampedLevel - 1} (${prevBp.passThreshold}%+) first to unlock it!`
    );
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  // Cleanly close any prior unfinished sessions so `activeSession` points unambiguously to this live run
  db.prepare(
    `UPDATE interview_sessions
     SET status = 'abandoned', completed_at = datetime('now')
     WHERE user_id = ? AND status = 'in_progress'`
  ).run(userId);

  const questions = generateStageQuestions(clampedLevel, ctx);
  const bp = getBlueprint(clampedLevel);

  const insertRes = db
    .prepare(
      `INSERT INTO interview_sessions (
        user_id, candidate_track, level, stage_title, target_role, target_company,
        status, current_question_idx, total_questions, overall_score, passed,
        questions_json, answers_json, feedback_json, started_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'in_progress', 0, ?, 0, 0, ?, '[]', '{}', datetime('now'))`
    )
    .run(
      userId,
      ctx.candidateTrack,
      clampedLevel,
      bp.title,
      ctx.targetRole,
      ctx.targetCompany,
      questions.length,
      JSON.stringify(questions)
    );

  const sessionId = Number(insertRes.lastInsertRowid);
  const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(sessionId) as Record<
    string,
    unknown
  >;
  const session = parseSessionRow(row);
  const sessionToken = encodeInterviewSessionToken(sessionId, userId);
  if (sessionToken) {
    session.sessionToken = sessionToken;
  }

  const interviewerGreeting =
    clampedLevel === 6
      ? `Welcome to the Level 6 PRO Bar-Raiser Gauntlet, ${ctx.firstName}. We are simulating a Principal hiring committee for ${ctx.targetRole} at ${ctx.targetCompany} (75% pass mark for PRO Certification). Let's begin Question 1.`
      : `Hi ${ctx.firstName}! I'm your AI Interviewer for ${bp.title}, tailored to your ${
          ctx.candidateTrack === "working_professional" ? ctx.yearsOfExperience : `${ctx.graduationYear} Passout`
        } profile and ${ctx.targetRole} at ${ctx.targetCompany}. Score ${bp.passThreshold}%+ to unlock Level ${Math.min(
          6,
          clampedLevel + 1
        )}. Here is Question 1!`;

  return {
    ok: true as const,
    session,
    sessionToken,
    currentQuestion: session.currentQuestion,
    interviewerGreeting,
    stages: getStageSummariesForUser(userId, ctx.candidateTrack, ctx.targetRole),
  };
}

function finalizeStageSession(params: {
  db: DatabaseSync;
  session: InterviewSessionPayload;
  questions: InterviewQuestion[];
  answers: AnswerTurnRecord[];
  ctx: CandidateInterviewContext;
}): {
  updatedSession: InterviewSessionPayload;
  stageResult: StageCompletionResult;
  stages: StageSummary[];
} {
  const { db, session, questions, answers, ctx } = params;
  const bp = getBlueprint(session.level);

  // Average over primary (non-follow-up) questions using their `finalScore` (which includes any +18 probe boost)
  const primaryTurns = answers.filter((a) => !a.isFollowUp);
  const scoringPool = primaryTurns.length > 0 ? primaryTurns : answers;

  const overallScore =
    scoringPool.length > 0
      ? Math.round(
          scoringPool.reduce((sum, turn) => sum + Number(turn.finalScore ?? turn.score ?? 0), 0) /
            Math.max(bp.questionCount, scoringPool.length)
        )
      : 0;

  const avg = (picker: (r: InterviewRubricBreakdown) => number) =>
    scoringPool.length > 0
      ? Math.round(
          scoringPool.reduce((sum, turn) => sum + picker(turn.evaluation.rubric), 0) /
            scoringPool.length
        )
      : 0;

  const rubricAverages: InterviewRubricBreakdown = {
    technicalDepth: avg((r) => r.technicalDepth),
    starStructure: avg((r) => r.starStructure),
    resumeGrounding: avg((r) => r.resumeGrounding),
    communicationClarity: avg((r) => r.communicationClarity),
    productionReadiness: avg((r) => r.productionReadiness),
  };

  const passed = overallScore >= bp.passThreshold;
  const completedAt = new Date().toISOString();

  // Check if next level was already unlocked before updating
  let newlyUnlockedLevel: number | null = null;
  if (passed && session.level < 6) {
    const nextExisting = db
      .prepare("SELECT unlocked FROM interview_stage_progress WHERE user_id = ? AND level = ?")
      .get(session.userId, session.level + 1) as Record<string, unknown> | undefined;
    if (!nextExisting || !nextExisting.unlocked) {
      newlyUnlockedLevel = session.level + 1;
    }
  }

  const badgeEarned = passed ? bp.badgeLabel : "";
  const proCertified = session.level === 6 && passed;

  const summaryMessage = proCertified
    ? `🏆 Extraordinary! You scored ${overallScore}% (Pass Mark: ${bp.passThreshold}%) on the Stage 6 PRO Bar-Raiser Gauntlet and earned the "${bp.badgeLabel}" credential!`
    : passed
      ? `🎉 Congratulations ${ctx.firstName}! You cleared Level ${session.level} with ${overallScore}% (Pass Mark: ${bp.passThreshold}%)${
          session.level < 6 ? ` and unlocked Level ${session.level + 1}!` : "!"
        }`
      : `You scored ${overallScore}% on Level ${session.level} (Pass Mark: ${bp.passThreshold}% — just ${
          bp.passThreshold - overallScore
        }% away!). Review the 10/10 model answers below and retry Level ${session.level} to unlock the next stage.`;

  const stageResult: StageCompletionResult = {
    sessionId: session.id,
    level: session.level,
    stageTitle: bp.title,
    candidateTrack: session.candidateTrack,
    targetRole: session.targetRole,
    targetCompany: session.targetCompany,
    overallScore,
    passThreshold: bp.passThreshold,
    passed,
    isProLevel: bp.isProLevel,
    proCertified,
    newlyUnlockedLevel,
    unlockedNextLevel: newlyUnlockedLevel,
    nextLevel: session.level < 6 ? session.level + 1 : null,
    badgeEarned,
    rubricAverages,
    pillarAverages: rubricAverages,
    questionReviews: answers,
    summaryMessage,
    completedAt,
  };

  // Update session row
  db.prepare(
    `UPDATE interview_sessions
     SET status = 'completed',
         current_question_idx = ?,
         total_questions = ?,
         overall_score = ?,
         passed = ?,
         questions_json = ?,
         answers_json = ?,
         feedback_json = ?,
         completed_at = datetime('now')
     WHERE id = ?`
  ).run(
    questions.length,
    questions.length,
    overallScore,
    passed ? 1 : 0,
    JSON.stringify(questions),
    JSON.stringify(answers),
    JSON.stringify(stageResult),
    session.id
  );

  // Upsert current stage progress
  db.prepare(
    `INSERT INTO interview_stage_progress (
       user_id, candidate_track, target_role, level, unlocked, completed,
       best_score, attempts, badge_earned, last_completed_at, updated_at
     ) VALUES (?, ?, ?, ?, 1, ?, ?, 1, ?, datetime('now'), datetime('now'))
     ON CONFLICT(user_id, level) DO UPDATE SET
       candidate_track = excluded.candidate_track,
       target_role = excluded.target_role,
       unlocked = 1,
       completed = CASE WHEN interview_stage_progress.completed = 1 OR excluded.completed = 1 THEN 1 ELSE 0 END,
       best_score = CASE WHEN excluded.best_score > interview_stage_progress.best_score THEN excluded.best_score ELSE interview_stage_progress.best_score END,
       attempts = interview_stage_progress.attempts + 1,
       badge_earned = CASE WHEN excluded.badge_earned != '' THEN excluded.badge_earned ELSE interview_stage_progress.badge_earned END,
       last_completed_at = CASE WHEN excluded.completed = 1 THEN datetime('now') ELSE interview_stage_progress.last_completed_at END,
       updated_at = datetime('now')`
  ).run(
    session.userId,
    session.candidateTrack,
    session.targetRole,
    session.level,
    passed ? 1 : 0,
    overallScore,
    badgeEarned
  );

  // Unlock Level L + 1 automatically if passed!
  if (passed && session.level < 6) {
    db.prepare(
      `INSERT INTO interview_stage_progress (
         user_id, candidate_track, target_role, level, unlocked, updated_at
       ) VALUES (?, ?, ?, ?, 1, datetime('now'))
       ON CONFLICT(user_id, level) DO UPDATE SET
         unlocked = 1,
         updated_at = datetime('now')`
    ).run(session.userId, session.candidateTrack, session.targetRole, session.level + 1);
  }

  // Safely publish real-time SSE event
  try {
    publishRealtimeEvent({
      type: "interview_stage_completed" as RealtimeEventType,
      userId: session.userId,
      data: {
        sessionId: session.id,
        level: session.level,
        stageTitle: bp.title,
        overallScore,
        passed,
        newlyUnlockedLevel,
        proCertified,
        badgeEarned,
      },
    });
  } catch {
    // Non-blocking SSE notification
  }

  const updatedRow = db
    .prepare("SELECT * FROM interview_sessions WHERE id = ?")
    .get(session.id) as Record<string, unknown>;
  const updatedSession = parseSessionRow(updatedRow);
  const stages = getStageSummariesForUser(session.userId, session.candidateTrack, session.targetRole);

  return { updatedSession, stageResult, stages };
}

export function submitInterviewAnswer(
  userId: number,
  params: {
    sessionId: number;
    answerText: string;
    durationSec?: number;
    usedVoice?: boolean;
  }
) {
  const db = getDb();
  ensureInterviewTables(db);

  const row = db
    .prepare("SELECT * FROM interview_sessions WHERE id = ? AND user_id = ?")
    .get(Number(params.sessionId), userId) as Record<string, unknown> | undefined;

  if (!row) {
    const err = new Error("Interview session not found");
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const session = parseSessionRow(row);
  const ctx = buildCandidateInterviewContext(userId, {
    customRole: session.targetRole,
    customCompany: session.targetCompany,
  });
  if (!ctx) {
    throw new Error("Candidate profile not found");
  }

  if (session.status !== "in_progress" || !session.currentQuestion) {
    const stages = getStageSummariesForUser(userId, ctx.candidateTrack, session.targetRole);
    return {
      ok: true as const,
      evaluation: session.answers[session.answers.length - 1]?.evaluation || null,
      followUpTriggered: false,
      nextQuestion: null,
      currentQuestion: null,
      session,
      sessionCompleted: session.status === "completed",
      stageResult: session.feedback,
      stages,
    };
  }

  const bp = getBlueprint(session.level);
  const currentQ = session.currentQuestion;
  const evaluation = evaluateInterviewAnswer({
    question: currentQ,
    answerText: params.answerText,
    ctx,
    passThreshold: bp.passThreshold,
  });

  const questions = [...session.questions];
  const answers = [...session.answers];

  let probeBoostApplied = 0;
  if (currentQ.isFollowUp && currentQ.parentQuestionId) {
    // Boost parent question's finalScore by up to +18 pts when candidate answers the follow-up probe thoughtfully
    if (evaluation.totalScore >= 32) {
      probeBoostApplied = Math.min(18, Math.max(4, Math.round(evaluation.totalScore * 0.22)));
      evaluation.probeBoostApplied = probeBoostApplied;
      evaluation.followUpBonus = probeBoostApplied;
      const parentTurn = answers.find((a) => a.questionId === currentQ.parentQuestionId);
      if (parentTurn) {
        parentTurn.probeBoostApplied = probeBoostApplied;
        parentTurn.finalScore = Math.min(100, parentTurn.score + probeBoostApplied);
        evaluation.interviewerFeedback = `${evaluation.interviewerFeedback} (+${probeBoostApplied} bonus points credited to your primary question!)`;
        evaluation.spokenFeedback = evaluation.interviewerFeedback;
      }
    }
  }

  const turnRecord: AnswerTurnRecord = {
    questionId: currentQ.id,
    questionIndex: session.currentQuestionIdx,
    questionNumber: currentQ.questionNumber,
    category: currentQ.category,
    prompt: currentQ.prompt,
    isFollowUp: currentQ.isFollowUp,
    parentQuestionId: currentQ.parentQuestionId,
    answerText: String(params.answerText || "").trim(),
    durationSec: Math.max(0, Math.round(Number(params.durationSec || 0))),
    usedVoice: Boolean(params.usedVoice),
    skipped: false,
    score: evaluation.totalScore,
    finalScore: evaluation.totalScore,
    probeBoostApplied,
    evaluation,
    submittedAt: new Date().toISOString(),
  };
  answers.push(turnRecord);

  // Dynamic Follow-Up Probe Orchestrator:
  // On primary questions, if totalScore is between 30 and 68 and a key concept was missed (max 2 probes per session)
  const existingFollowUpCount = questions.filter((q) => q.isFollowUp).length;
  const alreadyHasProbeForParent = questions.some((q) => q.parentQuestionId === currentQ.id);
  const shouldTriggerFollowUp =
    !currentQ.isFollowUp &&
    !alreadyHasProbeForParent &&
    existingFollowUpCount < 2 &&
    evaluation.totalScore >= 30 &&
    evaluation.totalScore <= 68 &&
    evaluation.missedConcepts.length > 0;

  let followUpTriggered = false;
  if (shouldTriggerFollowUp) {
    const insertIdx = session.currentQuestionIdx + 1;
    const probeQ = buildFollowUpProbeQuestion({
      parentQuestion: currentQ,
      missedConcepts: evaluation.missedConcepts,
      ctx,
      insertIndex: insertIdx,
      newTotalQuestions: bp.questionCount,
    });
    probeQ.questionNumber = currentQ.questionNumber;
    questions.splice(insertIdx, 0, probeQ);
    // Re-index array `index` while preserving logical `questionNumber` (1..4 / 1..5)
    let primaryCounter = 0;
    for (let i = 0; i < questions.length; i++) {
      if (!questions[i].isFollowUp) {
        primaryCounter += 1;
      }
      questions[i] = {
        ...questions[i],
        index: i,
        questionNumber: questions[i].isFollowUp ? Math.max(1, primaryCounter) : primaryCounter,
        totalQuestions: bp.questionCount,
      };
    }
    followUpTriggered = true;
  }

  const nextIdx = session.currentQuestionIdx + 1;
  if (nextIdx < questions.length) {
    db.prepare(
      `UPDATE interview_sessions
       SET current_question_idx = ?,
           total_questions = ?,
           questions_json = ?,
           answers_json = ?
       WHERE id = ?`
    ).run(
      nextIdx,
      questions.length,
      JSON.stringify(questions),
      JSON.stringify(answers),
      session.id
    );

    const updatedRow = db
      .prepare("SELECT * FROM interview_sessions WHERE id = ?")
      .get(session.id) as Record<string, unknown>;
    const updatedSession = parseSessionRow(updatedRow);
    const sessionToken = encodeInterviewSessionToken(session.id, userId);
    if (sessionToken) updatedSession.sessionToken = sessionToken;
    const stages = getStageSummariesForUser(userId, ctx.candidateTrack, session.targetRole);

    return {
      ok: true as const,
      evaluation,
      followUpTriggered,
      nextQuestion: updatedSession.currentQuestion,
      currentQuestion: updatedSession.currentQuestion,
      session: updatedSession,
      sessionToken,
      sessionCompleted: false,
      stageResult: null,
      stages,
    };
  }

  // All questions answered -> finalize stage!
  const { updatedSession, stageResult, stages } = finalizeStageSession({
    db,
    session,
    questions,
    answers,
    ctx,
  });
  const finalToken = encodeInterviewSessionToken(session.id, userId);
  if (finalToken) updatedSession.sessionToken = finalToken;

  return {
    ok: true as const,
    evaluation,
    followUpTriggered: false,
    nextQuestion: null,
    currentQuestion: null,
    session: updatedSession,
    sessionToken: finalToken,
    sessionCompleted: true,
    stageResult,
    stages,
  };
}

export function skipInterviewQuestion(userId: number, sessionId: number) {
  const db = getDb();
  ensureInterviewTables(db);

  const row = db
    .prepare("SELECT * FROM interview_sessions WHERE id = ? AND user_id = ?")
    .get(Number(sessionId), userId) as Record<string, unknown> | undefined;

  if (!row) {
    const err = new Error("Interview session not found");
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const session = parseSessionRow(row);
  const ctx = buildCandidateInterviewContext(userId, {
    customRole: session.targetRole,
    customCompany: session.targetCompany,
  });
  if (!ctx) throw new Error("Candidate profile not found");

  if (session.status !== "in_progress" || !session.currentQuestion) {
    const stages = getStageSummariesForUser(userId, ctx.candidateTrack, session.targetRole);
    return {
      ok: true as const,
      skipped: true,
      evaluation: null,
      followUpTriggered: false,
      nextQuestion: null,
      currentQuestion: null,
      session,
      sessionCompleted: session.status === "completed",
      stageResult: session.feedback,
      stages,
    };
  }

  const currentQ = session.currentQuestion;
  const zeroRubric: InterviewRubricBreakdown = {
    technicalDepth: 0,
    starStructure: 0,
    resumeGrounding: 0,
    communicationClarity: 0,
    productionReadiness: 0,
  };
  const skippedEval: AnswerEvaluation = {
    totalScore: 0,
    score: 0,
    passedQuestion: false,
    rubric: zeroRubric,
    pillars: buildPillarList(zeroRubric),
    interviewerFeedback:
      "Question skipped. Review the 10/10 Model Reference Answer in your scorecard so you can crush this topic on your next run!",
    spokenFeedback: "No worries—moving right along to the next question.",
    matchedConcepts: [],
    missedConcepts: currentQ.expectedKeywords.slice(0, 4),
    improvementTips: [
      `Review key concepts for ${currentQ.category}: ${currentQ.expectedKeywords.slice(0, 4).join(", ")}`,
    ],
    modelAnswer: currentQ.modelAnswer,
    referenceAnswer: currentQ.modelAnswer,
    wordCount: 0,
    fillerCount: 0,
  };

  const answers: AnswerTurnRecord[] = [
    ...session.answers,
    {
      questionId: currentQ.id,
      questionIndex: session.currentQuestionIdx,
      questionNumber: currentQ.questionNumber || session.currentQuestionIdx + 1,
      category: currentQ.category,
      prompt: currentQ.prompt,
      isFollowUp: currentQ.isFollowUp,
      parentQuestionId: currentQ.parentQuestionId,
      answerText: "[Skipped]",
      durationSec: 0,
      usedVoice: false,
      skipped: true,
      score: 0,
      finalScore: 0,
      probeBoostApplied: 0,
      evaluation: skippedEval,
      submittedAt: new Date().toISOString(),
    },
  ];

  const nextIdx = session.currentQuestionIdx + 1;
  if (nextIdx < session.questions.length) {
    db.prepare(
      `UPDATE interview_sessions
       SET current_question_idx = ?, answers_json = ?
       WHERE id = ?`
    ).run(nextIdx, JSON.stringify(answers), session.id);

    const updatedRow = db
      .prepare("SELECT * FROM interview_sessions WHERE id = ?")
      .get(session.id) as Record<string, unknown>;
    const updatedSession = parseSessionRow(updatedRow);
    const sessionToken = encodeInterviewSessionToken(session.id, userId);
    if (sessionToken) updatedSession.sessionToken = sessionToken;
    const stages = getStageSummariesForUser(userId, ctx.candidateTrack, session.targetRole);

    return {
      ok: true as const,
      skipped: true,
      evaluation: skippedEval,
      followUpTriggered: false,
      nextQuestion: updatedSession.currentQuestion,
      currentQuestion: updatedSession.currentQuestion,
      session: updatedSession,
      sessionToken,
      sessionCompleted: false,
      stageResult: null,
      stages,
    };
  }

  const { updatedSession, stageResult, stages } = finalizeStageSession({
    db,
    session,
    questions: session.questions,
    answers,
    ctx,
  });
  const finalToken = encodeInterviewSessionToken(session.id, userId);
  if (finalToken) updatedSession.sessionToken = finalToken;

  return {
    ok: true as const,
    skipped: true,
    evaluation: skippedEval,
    followUpTriggered: false,
    nextQuestion: null,
    currentQuestion: null,
    session: updatedSession,
    sessionToken: finalToken,
    sessionCompleted: true,
    stageResult,
    stages,
  };
}

export function abandonInterviewSession(userId: number, sessionId?: number) {
  const db = getDb();
  ensureInterviewTables(db);

  if (sessionId && Number(sessionId) > 0) {
    db.prepare(
      `UPDATE interview_sessions
       SET status = 'abandoned', completed_at = datetime('now')
       WHERE id = ? AND user_id = ? AND status = 'in_progress'`
    ).run(Number(sessionId), userId);
  } else {
    db.prepare(
      `UPDATE interview_sessions
       SET status = 'abandoned', completed_at = datetime('now')
       WHERE user_id = ? AND status = 'in_progress'`
    ).run(userId);
  }

  const dashboard = getInterviewDashboardState(userId);
  return {
    ok: true as const,
    abandoned: true,
    stages: dashboard?.stages || [],
    stats: dashboard?.stats,
  };
}
