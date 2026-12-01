import crypto from "node:crypto";
import { ImapFlow } from "imapflow";
import { getDb } from "./db";
import {
  getStudentProfileById,
  safeJsonArray,
  scoreJobForStudent,
  type StudentProfileData,
} from "./job-engine";
import { inferJobCategory } from "./rn-centers";
import { publishRealtimeEvent, RealtimePayload } from "./realtime-bus";

const GENERIC_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "icloud.com",
  "live.com",
  "proton.me",
  "protonmail.com",
  "rediffmail.com",
  "apc.edu",
]);

const JOB_PORTAL_DOMAINS = [
  // India Tech Portals, Campus & Indian IT MNCs
  "linkedin.com",
  "naukri.com",
  "instahyre.com",
  "hirist.tech",
  "hirist.com",
  "cutshort.io",
  "foundit.in",
  "monsterindia.com",
  "internshala.com",
  "unstop.com",
  "freshersworld.com",
  "shine.com",
  "apna.co",
  "timesjobs.com",
  "joinsuperset.com",
  "cuvette.tech",
  "geektrust.in",
  "geektrust.com",
  "hasjob.co",
  "ncs.gov.in",
  "tcs.com",
  "infosys.com",
  "wipro.com",
  "accenture.com",
  "cognizant.com",
  "capgemini.com",
  "techmahindra.com",
  "hcltech.com",
  "zoho.com",
  "zohocorp.com",
  "freshworks.com",
  // Big Tech & Frontier AI Labs
  "google.com",
  "microsoft.com",
  "amazon.com",
  "amazon.jobs",
  "apple.com",
  "meta.com",
  "fb.com",
  "netflix.com",
  "nvidia.com",
  "openai.com",
  "anthropic.com",
  "stripe.com",
  "gitlab.com",
  "datadoghq.com",
  "oracle.com",
  "ibm.com",
  "sap.com",
  "adobe.com",
  // Direct ATS, Salesforce Ecosystem & Big 4 Consulting
  "greenhouse.io",
  "greenhouse-mail.io",
  "lever.co",
  "hire.lever.co",
  "ashbyhq.com",
  "smartrecruiters.com",
  "myworkday.com",
  "myworkdayjobs.com",
  "workday.com",
  "bamboohr.com",
  "zohorecruit.com",
  "icims.com",
  "masonfrank.com",
  "tenthrevolution.com",
  "salesforceben.com",
  "salesforce.com",
  "trailhead.com",
  "servicenow.com",
  "deloitte.com",
  "pwc.com",
  "ey.com",
  "kpmg.com",
  // International: USA, Canada, UK, Europe, Dubai/UAE, Singapore, Japan & Australia/APAC
  "indeed.com",
  "indeedemail.com",
  "glassdoor.com",
  "dice.com",
  "builtin.com",
  "ziprecruiter.com",
  "simplyhired.com",
  "monster.com",
  "careerbuilder.com",
  "jobbank.gc.ca",
  "workopolis.com",
  "roberthalf.com",
  "ycombinator.com",
  "workatastartup.com",
  "python.org",
  "stackoverflow.com",
  "github.com",
  "welcometothejungle.com",
  "otta.com",
  "levels.fyi",
  "techcrunch.com",
  "ventureloop.com",
  "aijobs.net",
  "analyticsvidhya.com",
  "relocate.me",
  "honeypot.io",
  "reed.co.uk",
  "totaljobs.com",
  "cv-library.co.uk",
  "stepstone.de",
  "stepstone.com",
  "germantechjobs.de",
  "swissdevjobs.ch",
  "eurotechjobs.com",
  "landing.jobs",
  "bayt.com",
  "gulftalent.com",
  "naukrigulf.com",
  "mycareersfuture.gov.sg",
  "jobstreet.com",
  "jobstreet.com.sg",
  "japan-dev.com",
  "japandev.com",
  "tokyodev.com",
  "seek.com.au",
  "seek.co.nz",
  // Remote-First & Global Freelance / Contract
  "remoteok.com",
  "remotive.com",
  "jobicy.com",
  "himalayas.app",
  "themuse.com",
  "weworkremotely.com",
  "arbeitnow.com",
  "workingnomads.com",
  "dailyremote.com",
  "remote.io",
  "nodesk.co",
  "justremote.co",
  "pangian.com",
  "dynamitejobs.com",
  "remoterocketship.com",
  "4dayweek.io",
  "upwork.com",
  "turing.com",
  "toptal.com",
  "arc.dev",
  "gun.io",
  "contra.com",
  "peopleperhour.com",
  "freelancer.com",
  "wellfound.com",
  "angel.co",
  // Assessments & Campus Testing
  "hackerrank.com",
  "hackerrankforwork.com",
  "codility.com",
  "hirepro.in",
];

// Ambiguous 2-letter English/tech words that should NOT match lowercase prose unless uppercase or domain-matched
const AMBIGUOUS_TWO_LETTER_BRANDS = new Set([
  "in",
  "it",
  "ai",
  "go",
  "up",
  "on",
  "at",
  "or",
  "to",
  "by",
  "we",
  "us",
  "uk",
  "hr",
  "qa",
  "ui",
  "ux",
  "io",
  "co",
]);

const ROLE_STOPWORDS = new Set([
  "and",
  "for",
  "the",
  "with",
  "role",
  "position",
  "opening",
  "india",
  "remote",
  "hybrid",
  "onsite",
  "junior",
  "senior",
  "lead",
  "associate",
  "intern",
  "trainee",
  "fresher",
  "entry",
  "level",
  "specialist",
  "executive",
]);

// In-Flight Per-Student Mutex to prevent duplicate concurrent IMAP connections
const activeScans = new Set<number>();

function safePublishRealtime(event: RealtimePayload): void {
  try {
    publishRealtimeEvent(event);
  } catch {
    // Never fail IMAP sync or simulation if realtime bus listener errors
  }
}

export interface InboxMessageRecord {
  id: number;
  student_id: number;
  student_name?: string;
  student_center?: string;
  application_id: number | null;
  message_id: string;
  from_name: string;
  from_email: string;
  subject: string;
  snippet: string;
  body_text: string;
  category: "offer" | "interview" | "assessment" | "hr_reply" | "application_update";
  company: string;
  role_title: string;
  meeting_link: string;
  detected_date: string;
  source_type: string;
  is_unread: boolean;
  received_at: string;
  application_status?: string;
  interview_round?: string;
  interview_date?: string;
  interview_mode?: string;
}

export interface SyncGmailResult {
  ok: boolean;
  mode?: "live_gmail_imap" | "live_gmail_oauth" | "gmail_web_import" | "not_connected";
  imapConnected?: boolean;
  imapNotice?: string;
  mailboxUsed?: string;
  scanned: number;
  newReplies: number;
  interviewsDetected: number;
  totalSaved: number;
  matchedCompanies: string[];
  skippedInFlight?: boolean;
  incremental?: boolean;
  watermarkUid?: number;
  error?: string;
}

export interface ImportedGmailThreadItem {
  fromName?: string;
  fromEmail?: string;
  subject: string;
  snippet?: string;
  bodyText?: string;
  receivedAt?: string;
}

export interface GmailSyncTelemetry {
  lastUid: number;
  lastScanAt: string;
  scanError: string;
  authFailures: number;
  circuitBreakerTripped: boolean;
  scanInFlight: boolean;
}

interface TrackedApplicationCandidate {
  id: number;
  company: string;
  role_title: string;
  recipient_email: string;
  channel: string;
  match_score: number;
  status: string;
  hr_replied: boolean;
  brandRoot: string;
  compactBrand: string;
  brandRegex: RegExp | null;
  roleTokens: string[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Normalizes suffixed company names (e.g. "ServiceNow India Development Center",
 * "Deloitte USI", "EY GDS India", "TCS NextStep", "360 Degree Cloud Technologies Pvt Ltd")
 * down to their canonical brand root ("servicenow", "deloitte", "ey", "tcs", "360 degree cloud").
 */
export function normalizeCompanyBrandRoot(rawCompany: string): string {
  if (!rawCompany) return "";

  const withoutParens = rawCompany
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\.jobs\b/gi, " ")
    .replace(/\.com\b/gi, " ")
    .replace(/\.io\b/gi, " ")
    .replace(/\.ai\b/gi, " ")
    .replace(/\.in\b/gi, " ")
    .replace(/[|—–/\\,;:!?'"`]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!withoutParens) return "";

  const cleanedLower = withoutParens
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip multi-word corporate/regional suffixes first
  let stripped = cleanedLower
    .replace(
      /\b(india\s+development\s+cent(?:er|re)|development\s+cent(?:er|re)|global\s+delivery\s+cent(?:er|re)|delivery\s+cent(?:er|re)|acceleration\s+cent(?:er|re)|capability\s+cent(?:er|re)|verified\s+clients?|talent\s+network|global\s+in-house\s+cent(?:er|re))\b/g,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();

  const suffixTokens = new Set([
    "india",
    "usi",
    "gds",
    "apac",
    "emea",
    "usa",
    "global",
    "international",
    "official",
    "careers",
    "career",
    "jobs",
    "hiring",
    "recruiting",
    "recruitment",
    "talent",
    "acquisition",
    "technologies",
    "technology",
    "software",
    "systems",
    "private",
    "pvt",
    "limited",
    "ltd",
    "inc",
    "incorporated",
    "llc",
    "llp",
    "corp",
    "corporation",
    "company",
    "group",
    "holdings",
    "solutions",
    "services",
    "consulting",
    "consultancy",
    "acceleration",
    "enterprise",
    "enterprises",
    "verified",
    "clients",
    "nextstep",
    "campus",
    "drives",
    "drive",
    "labs",
    "lab",
    "gcc",
  ]);

  const rawTokens = stripped
    .split(/\s+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ""))
    .filter(Boolean);

  // Strip trailing suffix words iteratively while preserving at least 1 core brand token
  const kept = [...rawTokens];
  while (kept.length > 1 && suffixTokens.has(kept[kept.length - 1])) {
    kept.pop();
  }

  // Also strip leading generic descriptors like "official" if followed by brand
  while (kept.length > 1 && (kept[0] === "official" || kept[0] === "join")) {
    kept.shift();
  }

  const candidate = kept.join(" ").trim();
  return candidate || rawTokens[0] || "";
}

function tokenizeRoleTitle(roleTitle: string): string[] {
  return (roleTitle || "")
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !ROLE_STOPWORDS.has(t));
}

function buildApplicationCandidate(row: Record<string, unknown>): TrackedApplicationCandidate {
  const company = String(row.company || "");
  const roleTitle = String(row.role_title || "");
  const brandRoot = normalizeCompanyBrandRoot(company);
  const compactBrand = brandRoot.replace(/[^a-z0-9]/g, "");
  let brandRegex: RegExp | null = null;
  if (brandRoot.length >= 2) {
    try {
      const isAmbiguousShort =
        brandRoot.length === 2 && AMBIGUOUS_TWO_LETTER_BRANDS.has(brandRoot.toLowerCase());
      brandRegex = isAmbiguousShort
        ? new RegExp(`(^|[^A-Za-z0-9])${escapeRegex(brandRoot.toUpperCase())}([^A-Za-z0-9]|$)`)
        : new RegExp(`(^|[^a-z0-9])${escapeRegex(brandRoot)}([^a-z0-9]|$)`, "i");
    } catch {
      brandRegex = null;
    }
  }

  return {
    id: Number(row.id),
    company,
    role_title: roleTitle,
    recipient_email: String(row.recipient_email || ""),
    channel: String(row.channel || "portal"),
    match_score: Number(row.match_score || 80),
    status: String(row.status || "submitted"),
    hr_replied: Boolean(row.hr_replied),
    brandRoot,
    compactBrand,
    brandRegex,
    roleTokens: tokenizeRoleTitle(roleTitle),
  };
}

function loadStudentApplicationsForMatching(studentId: number): TrackedApplicationCandidate[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, company, role_title, recipient_email, channel, match_score, status, hr_replied
       FROM applications
       WHERE student_id = ?
       ORDER BY id DESC LIMIT 5000`
    )
    .all(studentId) as Record<string, unknown>[];

  return rows.map(buildApplicationCandidate);
}

function findBestMatchingApplication(
  apps: TrackedApplicationCandidate[],
  emailMeta: {
    fromAddr: string;
    fromDomain: string;
    fromName: string;
    subject: string;
    bodyText: string;
  }
): TrackedApplicationCandidate | undefined {
  const fromAddr = emailMeta.fromAddr.toLowerCase().trim();
  const fromDomain = emailMeta.fromDomain.toLowerCase().trim();
  const domainLabels = fromDomain
    .split(".")
    .filter((p) => p && !["com", "in", "co", "io", "org", "net", "ai", "tech", "uk", "au", "sg", "ca", "de", "mail", "careers", "jobs", "hire"].includes(p));
  const primaryDomainRoot = domainLabels[domainLabels.length - 1] || fromDomain.split(".")[0] || "";

  const headerText = `${emailMeta.fromName} ${emailMeta.subject}`;
  const bodySnippet = emailMeta.bodyText.slice(0, 900);
  const roleSearchSpace = `${emailMeta.subject} ${emailMeta.bodyText.slice(0, 650)}`.toLowerCase();

  let bestApp: TrackedApplicationCandidate | undefined;
  let bestScore = 0;

  for (const app of apps) {
    let companyScore = 0;

    // 1. Exact recipient email match
    if (app.recipient_email && app.recipient_email.toLowerCase() === fromAddr) {
      companyScore = Math.max(companyScore, 110);
    }

    // 2. Non-generic recipient domain match
    const targetDomain = extractDomain(app.recipient_email);
    if (targetDomain && !GENERIC_DOMAINS.has(targetDomain) && fromDomain && fromDomain === targetDomain) {
      companyScore = Math.max(companyScore, 92);
    }

    // 3. Sender domain brand-root match (e.g., servicenow.com -> "servicenow", zohocorp.com -> "zoho", ey.com -> "ey")
    if (
      fromDomain &&
      !GENERIC_DOMAINS.has(fromDomain) &&
      app.compactBrand.length >= 2 &&
      primaryDomainRoot
    ) {
      if (primaryDomainRoot === app.compactBrand) {
        companyScore = Math.max(companyScore, 88);
      } else if (
        app.compactBrand.length >= 4 &&
        (primaryDomainRoot.startsWith(app.compactBrand) || app.compactBrand.startsWith(primaryDomainRoot)) &&
        primaryDomainRoot.length >= 4
      ) {
        companyScore = Math.max(companyScore, 80);
      }
    }

    // 4. Strict word-boundary brand root match in From Name, Subject, or Body
    if (companyScore === 0 && app.brandRegex) {
      if (app.brandRegex.test(emailMeta.fromName)) {
        companyScore = 76;
      } else if (app.brandRegex.test(emailMeta.subject)) {
        companyScore = 72;
      } else if (app.brandRoot.length >= 3 && app.brandRegex.test(bodySnippet)) {
        // Avoid matching job portal board names solely in footer if sender is another company
        const isGenericBoardBrand = ["linkedin", "naukri", "indeed", "glassdoor", "wellfound", "internshala"].includes(
          app.compactBrand
        );
        if (!isGenericBoardBrand || app.brandRegex.test(headerText)) {
          companyScore = 52;
        }
      }
    }

    if (companyScore === 0) continue;

    // Disambiguate multiple applications at the same company by role_title token overlap
    let roleBonus = 0;
    if (app.roleTokens.length > 0) {
      let matchedTokens = 0;
      for (const tok of app.roleTokens) {
        if (roleSearchSpace.includes(tok)) {
          matchedTokens++;
        }
      }
      roleBonus += matchedTokens * 9;
      const normalizedRole = app.role_title.toLowerCase().trim();
      if (normalizedRole.length >= 5 && roleSearchSpace.includes(normalizedRole)) {
        roleBonus += 18;
      }
    }

    // Slight tie-breaker preference for high match_score & HR direct channel
    const qualityTieBreaker =
      Math.min(8, Math.round(app.match_score / 15)) + (app.channel === "hr_email" ? 2 : 0);

    const totalScore = companyScore + roleBonus + qualityTieBreaker;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestApp = app;
    }
  }

  return bestApp;
}

function extractDomain(email: string): string {
  const parts = email.toLowerCase().trim().split("@");
  return parts.length === 2 ? parts[1] : "";
}

function decodeQuotedPrintable(input: string): string {
  const softJoined = input.replace(/=\r?\n/g, "");
  return softJoined.replace(/=([0-9A-Fa-f]{2})/g, (_, hex: string) => {
    try {
      return String.fromCharCode(parseInt(hex, 16));
    } catch {
      return "";
    }
  });
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractBodyFromMimePart(headersAndBody: string): { mime: string; text: string } | null {
  const splitMatch = headersAndBody.match(/\r?\n\r?\n/);
  if (!splitMatch || splitMatch.index === undefined) return null;
  const rawHeaders = headersAndBody.slice(0, splitMatch.index);
  let rawBody = headersAndBody.slice(splitMatch.index + splitMatch[0].length);

  const ctMatch = rawHeaders.match(/content-type:\s*([^\r\n;]+)/i);
  const mime = (ctMatch?.[1] || "text/plain").trim().toLowerCase();
  const cteMatch = rawHeaders.match(/content-transfer-encoding:\s*([^\r\n]+)/i);
  const encoding = (cteMatch?.[1] || "").trim().toLowerCase();

  const boundaryMatch = rawHeaders.match(/boundary="?([^"\r\n;]+)"?/i);
  if (mime.startsWith("multipart/") && boundaryMatch?.[1]) {
    const boundary = boundaryMatch[1];
    const parts = rawBody.split(`--${boundary}`);
    let plainCandidate = "";
    let htmlCandidate = "";
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed || trimmed === "--") continue;
      const parsed = extractBodyFromMimePart(part);
      if (!parsed) continue;
      if (parsed.mime === "text/plain" && parsed.text && !plainCandidate) {
        plainCandidate = parsed.text;
      } else if (parsed.mime === "text/html" && parsed.text && !htmlCandidate) {
        htmlCandidate = parsed.text;
      }
    }
    if (plainCandidate) return { mime: "text/plain", text: plainCandidate };
    if (htmlCandidate) return { mime: "text/plain", text: htmlToPlainText(htmlCandidate) };
    return null;
  }

  if (encoding === "base64") {
    try {
      rawBody = Buffer.from(rawBody.replace(/\s+/g, ""), "base64").toString("utf8");
    } catch {
      // keep raw
    }
  } else if (encoding === "quoted-printable") {
    rawBody = decodeQuotedPrintable(rawBody);
  }

  if (mime === "text/html") {
    return { mime: "text/html", text: htmlToPlainText(rawBody) };
  }
  if (mime === "text/plain") {
    return { mime: "text/plain", text: rawBody.trim() };
  }
  return null;
}

function parseRawEmailText(rawSource?: Buffer | string): string {
  if (!rawSource) return "";
  const raw = Buffer.isBuffer(rawSource) ? rawSource.toString("utf8") : String(rawSource);
  const extracted = extractBodyFromMimePart(raw);
  const text = extracted?.text || "";
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 4500);
}

export function extractMeetingLink(text: string): { link: string; mode: string } {
  const urlMatch = text.match(
    /https?:\/\/(?:meet\.google\.com\/[a-z0-9-]+|[a-z0-9.-]*zoom\.us\/[jw]\/[^\s<>"')]+|teams\.(?:microsoft|live)\.com\/[^\s<>"')]+|calendly\.com\/[^\s<>"')]+|[a-z0-9.-]*webex\.com\/[^\s<>"')]+|(?:www\.)?hackerrank\.com\/[^\s<>"')]+|(?:app\.)?codility\.com\/[^\s<>"')]+)/i
  );
  if (!urlMatch) return { link: "", mode: "" };
  const link = urlMatch[0];
  const lower = link.toLowerCase();
  const mode = lower.includes("meet.google")
    ? "Google Meet"
    : lower.includes("zoom.us")
      ? "Zoom"
      : lower.includes("teams.")
        ? "MS Teams"
        : lower.includes("calendly")
          ? "Calendly Slot"
          : lower.includes("hackerrank")
            ? "HackerRank Online"
            : lower.includes("codility")
              ? "Codility Online"
              : "Video Call";
  return { link, mode };
}

export function extractDetectedSchedule(text: string): string {
  const patterns = [
    /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?(?:\s+(?:at|@|-)\s+\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)?(?:\s*IST)?)?/i,
    /\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}(?:\s+(?:at|@)?\s*\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)?)?/i,
    /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[0]) return m[0].trim().slice(0, 60);
  }
  return "";
}

function inferCompanyFromSender(fromName: string, fromAddr: string, subject: string): string {
  const cleanedName = fromName
    .replace(/\b(hr|recruiting|recruitment|talent|acquisition|careers|team|hiring|india)\b/gi, "")
    .replace(/[|<>()"']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleanedName.length >= 2 && !cleanedName.includes("@")) {
    return cleanedName.slice(0, 48);
  }
  const atCompany = subject.match(/(?:at|from|with|—|-)\s+([A-Z][A-Za-z0-9&.\- ]{1,32})/);
  if (atCompany?.[1]) {
    return atCompany[1].trim();
  }
  const domain = extractDomain(fromAddr);
  if (domain && !GENERIC_DOMAINS.has(domain)) {
    const root = domain.split(".")[0] || domain;
    return root.charAt(0).toUpperCase() + root.slice(1);
  }
  return "HR / Recruiter";
}

function classifyJobEmail(subject: string, bodyText: string, fromAddr: string): {
  isJobRelated: boolean;
  category: InboxMessageRecord["category"];
} {
  const combined = `${subject}\n${bodyText.slice(0, 1200)}`.toLowerCase();
  const lowerSub = subject.toLowerCase();
  const domain = extractDomain(fromAddr);

  // Exclude obvious non-job security/OTP/promotional noise
  if (
    /security alert|2-step verification|app password|sign-in attempt|password reset|bank statement|upi|swiggy|zomato|amazon\.in order/i.test(
      lowerSub
    )
  ) {
    return { isJobRelated: false, category: "application_update" };
  }

  const fromPortal = JOB_PORTAL_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
  const hrSender = /\b(hr|careers|jobs|talent|recruit|hiring|placement|people)\b/i.test(fromAddr);

  const isOffer =
    /\boffer letter\b|\bpleased to offer\b|\bjob offer\b|\boffer of employment\b|\bselected for the role\b|\bcongratulations.*selected\b|\bjoining letter\b/i.test(
      combined
    );
  const isInterview =
    /\binterview\b|\bshortlisted for.*round\b|\btechnical round\b|\bhr round\b|\bmanagerial round\b|\bschedule a call\b|\binvitation to interview\b|meet\.google\.com|zoom\.us\/j\/|teams\.microsoft\.com/i.test(
      combined
    );
  const isAssessment =
    /\bonline assessment\b|\bcoding test\b|\bhackerrank\b|\bcodility\b|\baptitude test\b|\btechnical assessment\b|\btake-home assignment\b/i.test(
      combined
    );
  const isJobSignals =
    isOffer ||
    isInterview ||
    isAssessment ||
    fromPortal ||
    hrSender ||
    /\bapplication for\b|\byour application\b|\bthank you for applying\b|\bshortlisted\b|\bresume\b|\bhiring team\b|\btalent acquisition\b|\brecruiter\b|\bjob opportunity\b|\brole of\b|\bopening for\b/i.test(
      combined
    );

  if (!isJobSignals) {
    return { isJobRelated: false, category: "application_update" };
  }

  if (isOffer) return { isJobRelated: true, category: "offer" };
  if (isInterview) return { isJobRelated: true, category: "interview" };
  if (isAssessment) return { isJobRelated: true, category: "assessment" };
  if (fromPortal && /thank you for applying|application received|application sent|job alert/i.test(combined)) {
    return { isJobRelated: true, category: "application_update" };
  }
  return { isJobRelated: true, category: "hr_reply" };
}

export function getStudentGmailSyncTelemetry(studentId: number): GmailSyncTelemetry {
  const db = getDb();
  try {
    const row = db
      .prepare(
        `SELECT gmail_last_uid, gmail_last_scan_at, gmail_scan_error, gmail_auth_failures
         FROM student_profiles
         WHERE user_id = ?`
      )
      .get(studentId);
    const authFailures = Number(row?.gmail_auth_failures || 0);
    return {
      lastUid: Number(row?.gmail_last_uid || 0),
      lastScanAt: String(row?.gmail_last_scan_at || ""),
      scanError: String(row?.gmail_scan_error || ""),
      authFailures,
      circuitBreakerTripped: authFailures >= 3,
      scanInFlight: activeScans.has(studentId),
    };
  } catch {
    return {
      lastUid: 0,
      lastScanAt: "",
      scanError: "",
      authFailures: 0,
      circuitBreakerTripped: false,
      scanInFlight: activeScans.has(studentId),
    };
  }
}

function persistWatermarkSuccess(studentId: number, maxUid: number, resetExact = false) {
  const db = getDb();
  try {
    if (resetExact) {
      db.prepare(
        `UPDATE student_profiles
         SET gmail_last_uid = ?,
             gmail_last_scan_at = datetime('now'),
             gmail_scan_error = '',
             gmail_auth_failures = 0
         WHERE user_id = ?`
      ).run(maxUid, studentId);
    } else {
      db.prepare(
        `UPDATE student_profiles
         SET gmail_last_uid = CASE WHEN ? > COALESCE(gmail_last_uid, 0) THEN ? ELSE COALESCE(gmail_last_uid, 0) END,
             gmail_last_scan_at = datetime('now'),
             gmail_scan_error = '',
             gmail_auth_failures = 0
         WHERE user_id = ?`
      ).run(maxUid, maxUid, studentId);
    }
  } catch {
    // Column not migrated yet — ignore safely
  }
}

function persistScanFailure(studentId: number, errorText: string, isAuthError: boolean) {
  const db = getDb();
  try {
    if (isAuthError) {
      db.prepare(
        `UPDATE student_profiles
         SET gmail_auth_failures = COALESCE(gmail_auth_failures, 0) + 1,
             gmail_scan_error = ?,
             gmail_last_scan_at = datetime('now')
         WHERE user_id = ?`
      ).run(errorText.slice(0, 300), studentId);
    } else {
      db.prepare(
        `UPDATE student_profiles
         SET gmail_scan_error = ?,
             gmail_last_scan_at = datetime('now')
         WHERE user_id = ?`
      ).run(errorText.slice(0, 300), studentId);
    }
  } catch {
    // Column not migrated yet — ignore safely
  }
}

export function backfillManualRepliesToInbox(studentId?: number) {
  const db = getDb();
  const rows = studentId
    ? db
        .prepare(
          `SELECT id, student_id, company, role_title, recipient_email, status, reply_summary,
                  reply_received_at, interview_round, interview_date, interview_mode, meeting_link, updated_at
           FROM applications
           WHERE student_id = ? AND (hr_replied = 1 OR status IN ('replied', 'interview', 'offer', 'placed'))`
        )
        .all(studentId)
    : db
        .prepare(
          `SELECT id, student_id, company, role_title, recipient_email, status, reply_summary,
                  reply_received_at, interview_round, interview_date, interview_mode, meeting_link, updated_at
           FROM applications
           WHERE hr_replied = 1 OR status IN ('replied', 'interview', 'offer', 'placed')`
        )
        .all();

  for (const r of rows) {
    const appId = Number(r.id);
    const sid = Number(r.student_id);
    const existingMsg = db
      .prepare("SELECT id FROM gmail_messages WHERE student_id = ? AND application_id = ? LIMIT 1")
      .get(sid, appId);
    if (existingMsg) continue;

    const status = String(r.status || "replied");
    const category: InboxMessageRecord["category"] =
      status === "offer" || status === "placed"
        ? "offer"
        : status === "interview" || String(r.interview_round || "")
          ? "interview"
          : "hr_reply";

    const summary =
      String(r.reply_summary || "").trim() ||
      `HR update logged for ${String(r.company)} (${String(r.role_title)})`;
    const receivedAt = String(r.reply_received_at || r.updated_at || new Date().toISOString());

    db.prepare(
      `INSERT OR IGNORE INTO gmail_messages
        (student_id, application_id, message_id, from_name, from_email, subject, snippet, body_text, category, company, role_title, meeting_link, detected_date, source_type, is_unread, received_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'portal_logged', 0, ?)`
    ).run(
      sid,
      appId,
      `manual-app-${appId}`,
      `${String(r.company)} HR`,
      String(r.recipient_email || "hr@company.com"),
      `${category === "interview" ? "Interview Update" : category === "offer" ? "Offer / Selection" : "HR Reply"} — ${String(r.role_title)} at ${String(r.company)}`,
      summary.slice(0, 180),
      summary,
      category,
      String(r.company),
      String(r.role_title),
      String(r.meeting_link || ""),
      String(r.interview_date || ""),
      receivedAt
    );
  }
}

export function listStudentInboxMessages(studentId: number): InboxMessageRecord[] {
  backfillManualRepliesToInbox(studentId);
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT gm.*, a.status as application_status, a.interview_round, a.interview_date, a.interview_mode
       FROM gmail_messages gm
       LEFT JOIN applications a ON a.id = gm.application_id
       WHERE gm.student_id = ?
       ORDER BY gm.received_at DESC, gm.id DESC
       LIMIT 250`
    )
    .all(studentId);

  return rows.map((r) => ({
    id: Number(r.id),
    student_id: Number(r.student_id),
    application_id: r.application_id ? Number(r.application_id) : null,
    message_id: String(r.message_id),
    from_name: String(r.from_name || ""),
    from_email: String(r.from_email || ""),
    subject: String(r.subject || "(No Subject)"),
    snippet: String(r.snippet || ""),
    body_text: String(r.body_text || ""),
    category: (String(r.category || "hr_reply") as InboxMessageRecord["category"]),
    company: String(r.company || ""),
    role_title: String(r.role_title || ""),
    meeting_link: String(r.meeting_link || ""),
    detected_date: String(r.detected_date || ""),
    source_type: String(r.source_type || "gmail_imap"),
    is_unread: Boolean(r.is_unread),
    received_at: String(r.received_at || ""),
    application_status: r.application_status ? String(r.application_status) : undefined,
    interview_round: r.interview_round ? String(r.interview_round) : undefined,
    interview_date: r.interview_date ? String(r.interview_date) : undefined,
    interview_mode: r.interview_mode ? String(r.interview_mode) : undefined,
  }));
}

function normalizeImportedDate(raw?: string): string {
  if (!raw || !raw.trim()) return new Date().toISOString();
  const parsed = Date.parse(raw.trim());
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    if (d.getUTCFullYear() < 2020) {
      d.setUTCFullYear(new Date().getUTCFullYear());
    }
    return d.toISOString();
  }
  return new Date().toISOString();
}

function processSingleIncomingEmailIntoDb(params: {
  studentId: number;
  selfEmailLower: string;
  sourceType: "gmail_imap" | "gmail_web_sync" | "gmail_oauth";
  fromAddr: string;
  fromName: string;
  subject: string;
  bodyText: string;
  msgDate: string;
  messageId: string;
  apps: TrackedApplicationCandidate[];
  hrContacts: Array<{ company: string; email: string; domain: string; brandRoot: string }>;
  matchedCompanies: string[];
}): { saved: boolean; newReply: boolean; interviewDetected: boolean } {
  const {
    studentId,
    selfEmailLower,
    sourceType,
    fromName,
    subject,
    bodyText,
    msgDate,
    messageId,
    apps,
    hrContacts,
    matchedCompanies,
  } = params;
  const fromAddr = params.fromAddr.toLowerCase().trim();

  if (!subject && !bodyText) {
    return { saved: false, newReply: false, interviewDetected: false };
  }
  if (fromAddr && selfEmailLower && fromAddr === selfEmailLower) {
    return { saved: false, newReply: false, interviewDetected: false };
  }

  const db = getDb();
  const fromDomain = extractDomain(fromAddr);

  // 1. Match against ALL 830+ (up to 5,000) student applications using brand-root + role overlap
  let matchApp = findBestMatchingApplication(apps, {
    fromAddr,
    fromDomain,
    fromName,
    subject,
    bodyText,
  });

  // 2. Check if sender matches an HR contact in our 182+ HR database
  const matchedHr = hrContacts.find(
    (h) =>
      (fromAddr && h.email === fromAddr) ||
      (h.domain && !GENERIC_DOMAINS.has(h.domain) && h.domain === fromDomain) ||
      (h.brandRoot.length >= 3 &&
        normalizeCompanyBrandRoot(fromName) === h.brandRoot)
  );

  // 3. Classify job/HR/interview relevance
  const classification = classifyJobEmail(subject, bodyText, fromAddr);
  if (!matchApp && !matchedHr && !classification.isJobRelated) {
    return { saved: false, newReply: false, interviewDetected: false };
  }

  const category: InboxMessageRecord["category"] = classification.isJobRelated
    ? classification.category
    : "hr_reply";

  const companyName =
    matchApp?.company ||
    matchedHr?.company ||
    inferCompanyFromSender(fromName, fromAddr, subject);
  const roleTitle =
    matchApp?.role_title ||
    subject.replace(/^(re|fwd):\s*/gi, "").slice(0, 80) ||
    "Software / Placement Role";

  const meeting = extractMeetingLink(`${subject}\n${bodyText}`);
  const detectedSchedule = extractDetectedSchedule(`${subject}\n${bodyText}`);
  const snippet = (bodyText || subject).replace(/\s+/g, " ").trim().slice(0, 200);
  const summary = `${fromName || fromAddr || companyName}: "${subject.slice(0, 120)}"${
    snippet ? ` — ${snippet.slice(0, 110)}` : ""
  }`;

  let newReply = false;
  let interviewDetected = false;

  // 4. Auto-create application row in Tracker if actionable reply arrives without existing row
  if (!matchApp && ["offer", "interview", "assessment", "hr_reply"].includes(category)) {
    const autoStatus =
      category === "offer"
        ? "offer"
        : category === "interview" || category === "assessment"
          ? "interview"
          : "replied";
    const autoRound =
      category === "offer"
        ? "Offer / Selected"
        : category === "assessment"
          ? "Online Assessment"
          : category === "interview"
            ? "HR / Technical Interview"
            : "HR Screening";
    const jobCat = inferJobCategory(roleTitle, companyName);

    const insertApp = db
      .prepare(
        `INSERT INTO applications
          (student_id, company, role_title, channel, match_score, status, recipient_email, delivery_note, hr_replied, reply_summary, reply_received_at, interview_round, interview_date, interview_mode, meeting_link, job_category, applied_at, updated_at)
         VALUES (?, ?, ?, 'gmail_sync', 88, ?, ?, 'Auto-detected from Gmail Inbox', 1, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .run(
        studentId,
        companyName,
        roleTitle,
        autoStatus,
        fromAddr || `hr@${normalizeCompanyBrandRoot(companyName).replace(/\s+/g, "") || "company"}.com`,
        summary.slice(0, 260),
        msgDate,
        autoRound,
        detectedSchedule,
        meeting.mode,
        meeting.link,
        jobCat,
        msgDate
      );

    const newAppId = Number(insertApp.lastInsertRowid);
    matchApp = buildApplicationCandidate({
      id: newAppId,
      company: companyName,
      role_title: roleTitle,
      recipient_email: fromAddr,
      channel: "gmail_sync",
      match_score: 88,
      status: autoStatus,
      hr_replied: 1,
    });
    apps.unshift(matchApp);
    newReply = true;
    if (autoStatus === "interview" || autoStatus === "offer") {
      interviewDetected = true;
    }
    if (!matchedCompanies.includes(companyName)) {
      matchedCompanies.push(companyName);
    }
  } else if (matchApp && category !== "application_update") {
    // Upgrade existing tracked application among the 830+ applied jobs!
    const nextStatus =
      matchApp.status === "placed"
        ? "placed"
        : category === "offer"
          ? "offer"
          : category === "interview" || category === "assessment"
            ? "interview"
            : matchApp.status === "interview" || matchApp.status === "offer"
              ? matchApp.status
              : "replied";

    const nextRound =
      category === "offer"
        ? "Offer / Placed"
        : category === "assessment"
          ? "Online Assessment"
          : category === "interview"
            ? "Interview Scheduled"
            : "HR Screening Reply";

    if (!matchApp.hr_replied || nextStatus !== matchApp.status || meeting.link) {
      db.prepare(
        `UPDATE applications
         SET hr_replied = 1,
             status = ?,
             reply_summary = ?,
             reply_received_at = CASE WHEN reply_received_at = '' THEN ? ELSE reply_received_at END,
             interview_round = CASE WHEN interview_round = '' AND ? != '' THEN ? ELSE interview_round END,
             interview_date = CASE WHEN interview_date = '' AND ? != '' THEN ? ELSE interview_date END,
             interview_mode = CASE WHEN interview_mode = '' AND ? != '' THEN ? ELSE interview_mode END,
             meeting_link = CASE WHEN meeting_link = '' AND ? != '' THEN ? ELSE meeting_link END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        nextStatus,
        summary.slice(0, 260),
        msgDate,
        nextRound,
        nextRound,
        detectedSchedule,
        detectedSchedule,
        meeting.mode,
        meeting.mode,
        meeting.link,
        meeting.link,
        matchApp.id
      );

      if (!matchApp.hr_replied) newReply = true;
      if (
        (nextStatus === "interview" || nextStatus === "offer") &&
        matchApp.status !== "interview" &&
        matchApp.status !== "offer"
      ) {
        interviewDetected = true;
      }
      matchApp.hr_replied = true;
      matchApp.status = nextStatus;
      if (!matchedCompanies.includes(matchApp.company)) {
        matchedCompanies.push(matchApp.company);
      }
    }
  }

  // 5. Upsert full HR/Job email into gmail_messages for in-app reading
  db.prepare(
    `INSERT INTO gmail_messages
      (student_id, application_id, message_id, from_name, from_email, subject, snippet, body_text, category, company, role_title, meeting_link, detected_date, source_type, is_unread, received_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
     ON CONFLICT(student_id, message_id) DO UPDATE SET
       application_id = COALESCE(excluded.application_id, gmail_messages.application_id),
       snippet = excluded.snippet,
       body_text = CASE WHEN excluded.body_text != '' THEN excluded.body_text ELSE gmail_messages.body_text END,
       category = excluded.category,
       company = CASE WHEN excluded.company != '' THEN excluded.company ELSE gmail_messages.company END,
       role_title = CASE WHEN excluded.role_title != '' THEN excluded.role_title ELSE gmail_messages.role_title END,
       meeting_link = CASE WHEN excluded.meeting_link != '' THEN excluded.meeting_link ELSE gmail_messages.meeting_link END,
       detected_date = CASE WHEN excluded.detected_date != '' THEN excluded.detected_date ELSE gmail_messages.detected_date END`
  ).run(
    studentId,
    matchApp?.id ?? null,
    messageId,
    fromName || companyName,
    fromAddr || `recruiting@${normalizeCompanyBrandRoot(companyName).replace(/\s+/g, "") || "company"}.com`,
    subject || "(No Subject)",
    snippet,
    bodyText || snippet,
    category,
    companyName,
    roleTitle,
    meeting.link,
    detectedSchedule,
    sourceType,
    msgDate
  );

  return { saved: true, newReply, interviewDetected };
}

/**
 * Ingests HR / Recruiter threads beamed directly from the user's open mail.google.com tab
 * via the 1-Click Gmail Web Bookmarklet (?gmail_sync=...), matching them against all 830+ applications.
 */
export function ingestImportedGmailThreads(
  studentId: number,
  items: ImportedGmailThreadItem[]
): SyncGmailResult {
  const db = getDb();
  const profile = getStudentProfileById(studentId, false);
  const selfEmailLower = (profile?.smtp_user || profile?.email || "").toLowerCase().trim();

  const apps = loadStudentApplicationsForMatching(studentId);
  const hrContacts = db
    .prepare("SELECT company, primary_email FROM hr_contacts")
    .all()
    .map((r) => {
      const company = String(r.company);
      const email = String(r.primary_email || "").toLowerCase();
      return {
        company,
        email,
        domain: extractDomain(email),
        brandRoot: normalizeCompanyBrandRoot(company),
      };
    });

  let scanned = 0;
  let newReplies = 0;
  let interviewsDetected = 0;
  let totalSaved = 0;
  const matchedCompanies: string[] = [];

  const safeItems = Array.isArray(items) ? items.slice(0, 250) : [];

  db.exec("BEGIN IMMEDIATE");
  try {
    for (const item of safeItems) {
      const subject = String(item.subject || "").trim();
      const snippet = String(item.snippet || "").trim();
      const bodyText = String(item.bodyText || snippet || subject).trim();
      const fromName = String(item.fromName || "").trim();
      const fromEmail = String(item.fromEmail || "").trim().toLowerCase();
      if (!subject && !bodyText) continue;

      scanned++;
      const msgDate = normalizeImportedDate(item.receivedAt);
      const stableHash = crypto
        .createHash("sha1")
        .update(`${fromEmail || fromName}|${subject}|${snippet.slice(0, 80)}`)
        .digest("hex")
        .slice(0, 16);
      const messageId = `gmail-web-${stableHash}`;

      const outcome = processSingleIncomingEmailIntoDb({
        studentId,
        selfEmailLower,
        sourceType: "gmail_web_sync",
        fromAddr: fromEmail,
        fromName,
        subject,
        bodyText,
        msgDate,
        messageId,
        apps,
        hrContacts,
        matchedCompanies,
      });

      if (outcome.saved) totalSaved++;
      if (outcome.newReply) newReplies++;
      if (outcome.interviewDetected) interviewsDetected++;
    }
    db.exec("COMMIT");
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore
    }
    throw err;
  }

  if (newReplies > 0 || totalSaved > 0) {
    safePublishRealtime({
      type: "gmail_reply_detected",
      userId: studentId,
      data: {
        studentId,
        mode: "gmail_web_import",
        newReplies,
        interviewsDetected,
        totalSaved,
        matchedCompanies,
      },
    });
  }

  return {
    ok: true,
    mode: "gmail_web_import",
    imapConnected: false,
    scanned,
    newReplies,
    interviewsDetected,
    totalSaved,
    matchedCompanies,
  };
}

function computeProfileRoleRelevance(
  roleTitle: string,
  company: string,
  baseMatchScore: number,
  profile: StudentProfileData | null
): number {
  let score = Number(baseMatchScore || 50);
  if (!profile) return score;

  const roleLower = (roleTitle || "").toLowerCase();
  const haystack = `${roleTitle} ${company}`.toLowerCase();
  const profileCorpus = `${profile.skills.join(" ")} ${profile.target_roles.join(" ")} ${profile.headline}`.toLowerCase();

  for (const targetRole of profile.target_roles) {
    const cleanTarget = targetRole.toLowerCase().trim();
    if (!cleanTarget) continue;
    if (roleLower.includes(cleanTarget) || cleanTarget.includes(roleLower)) {
      score += 45;
    } else {
      for (const tok of tokenizeRoleTitle(cleanTarget)) {
        if (tok.length >= 3 && roleLower.includes(tok)) {
          score += 16;
        }
      }
    }
  }

  for (const skill of profile.skills) {
    const cleanSkill = skill.toLowerCase().trim();
    if (cleanSkill.length >= 2 && haystack.includes(cleanSkill)) {
      score += 20;
    }
  }

  for (const hTok of tokenizeRoleTitle(profile.headline || "")) {
    if (hTok.length >= 3 && haystack.includes(hTok)) {
      score += 8;
    }
  }

  // Penalize domain-disjoint roles so e.g. a Full-Stack or Python student never gets Salesforce/irrelevant replies
  if (
    /\bsalesforce|apex|lwc|vlocity|mulesoft\b/i.test(roleLower) &&
    !/\bsalesforce|apex|lwc|crm|vlocity|mulesoft\b/i.test(profileCorpus)
  ) {
    score -= 65;
  }
  if (
    /\bdata scientist|machine learning|mlops|deep learning|data engineer\b/i.test(roleLower) &&
    !/\bpython|data|machine learning|ml|pandas|spark|analytics|ai|sql\b/i.test(profileCorpus)
  ) {
    score -= 45;
  }
  if (
    /\bandroid|ios|swift|kotlin|flutter|react native\b/i.test(roleLower) &&
    !/\bandroid|ios|swift|kotlin|flutter|react native|mobile\b/i.test(profileCorpus)
  ) {
    score -= 45;
  }

  return score;
}

function resolveProfileOfferCtc(profile: StudentProfileData | null): {
  totalLabel: string;
  breakdownLabel: string;
} {
  const rawMin = (profile?.min_salary || "").trim();
  const numMatch = rawMin.match(/(\d+(?:\.\d+)?)/);
  const parsedLpa = numMatch ? parseFloat(numMatch[1]) : 0;
  const isExperienced =
    Boolean(profile && !/fresher|graduating|student|entry|intern/i.test(profile.experience_level || "")) ||
    parsedLpa >= 10;

  const targetTotal =
    parsedLpa >= 3 && parsedLpa <= 80
      ? Math.round((parsedLpa * 1.25 + 1) * 2) / 2
      : isExperienced
        ? 18.5
        : 8.5;

  const fixedBase = Math.round(targetTotal * 0.84 * 10) / 10;
  const variableBonus = Math.round(targetTotal * 0.1 * 10) / 10;
  const joiningBonus = Math.max(0.5, Math.round((targetTotal - fixedBase - variableBonus) * 10) / 10);

  return {
    totalLabel: `${targetTotal} LPA`,
    breakdownLabel: `₹${targetTotal} LPA (₹${fixedBase}L Fixed Base + ₹${variableBonus}L Performance Bonus + ₹${joiningBonus}L Joining Bonus)`,
  };
}

export function extractImapErrorDetails(err: unknown, imapHost = "imap.gmail.com"): {
  friendlyError: string;
  isAuthErr: boolean;
  rawMsg: string;
} {
  const e = err as {
    responseText?: string;
    authenticationFailed?: boolean;
    serverResponseCode?: string;
    code?: string;
    message?: string;
  };

  const responseText = String(e?.responseText || "");
  const message = String(e?.message || "");
  const code = String(e?.code || "");
  const serverResponseCode = String(e?.serverResponseCode || "");

  const fullErrText = [responseText, message, code, serverResponseCode]
    .filter(Boolean)
    .join(" ");

  const isAuthErr =
    Boolean(e?.authenticationFailed) ||
    /535|AUTHENTICATIONFAILED|Invalid credentials|Application-specific password|Web login required|Username and Password not accepted/i.test(
      fullErrText
    );

  const isImapDisabled =
    /IMAP access is disabled|disabled in your account|enable imap/i.test(fullErrText);

  const isNetworkTimeout =
    /ETIMEDOUT|ECONNREFUSED|ENOTFOUND|greetingTimeout|connectionTimeout|socketTimeout|timeout/i.test(
      fullErrText
    );

  let friendlyError: string;
  if (isImapDisabled) {
    friendlyError =
      "IMAP access is disabled in your Gmail account. Please enable it in Gmail Settings -> Forwarding and POP/IMAP -> Enable IMAP, then save changes.";
  } else if (isAuthErr) {
    friendlyError =
      "Google rejected the credentials. Gmail requires a 16-character Google App Password (NOT your normal Google account password; Chrome may have autofilled your regular password). Visit myaccount.google.com/apppasswords to create an App Password for 'Mail', then paste those 16 letters.";
  } else if (isNetworkTimeout) {
    friendlyError = `Could not reach ${imapHost}:993 within timeout (${fullErrText}). If your college/office Wi-Fi blocks IMAP port 993, connect via 'Continue with Google (Gmail OAuth)' or use the '1-Click Sync Open Gmail Tab' button instead!`;
  } else {
    friendlyError = `Gmail connection notice (${fullErrText || "Command failed"}). Verify your 16-character Google App Password (ensure no spaces/dashes), or connect directly with 1-Click Google OAuth.`;
  }

  return { friendlyError, isAuthErr, rawMsg: fullErrText };
}

async function acquireBestGmailMailboxLock(client: ImapFlow, isGmailHost: boolean): Promise<{
  lock: Awaited<ReturnType<ImapFlow["getMailboxLock"]>>;
  mailboxPath: string;
}> {
  // Try INBOX first — always available, enabled and fastest across all Gmail/Workspace accounts
  try {
    const lock = await client.getMailboxLock("INBOX");
    return { lock, mailboxPath: "INBOX" };
  } catch (inboxErr) {
    if (isGmailHost) {
      try {
        const lock = await client.getMailboxLock("[Gmail]/All Mail");
        return { lock, mailboxPath: "[Gmail]/All Mail" };
      } catch {
        try {
          const mailboxes = await client.list();
          const allMail = mailboxes.find((m) => m.specialUse === "\\All");
          if (allMail?.path) {
            const lock = await client.getMailboxLock(allMail.path);
            return { lock, mailboxPath: allMail.path };
          }
        } catch {
          // ignore
        }
      }
    }
    throw inboxErr;
  }
}

export async function syncGmailRepliesForStudent(
  studentId: number,
  options?: {
    forceFullScan?: boolean;
    background?: boolean;
    strictLiveImap?: boolean;
  }
): Promise<SyncGmailResult> {
  if (activeScans.has(studentId)) {
    return {
      ok: true,
      skippedInFlight: true,
      scanned: 0,
      newReplies: 0,
      interviewsDetected: 0,
      totalSaved: 0,
      matchedCompanies: [],
    };
  }

  const isBackground = Boolean(options?.background);
  const strictLiveImap = Boolean(options?.strictLiveImap);
  const profile = getStudentProfileById(studentId, true);
  const db = getDb();

  // 0. Check Google OAuth 2.0 REST API Priority Path
  let hasGoogleOAuth = false;
  try {
    const oAuthRow = db
      .prepare(
        "SELECT google_gmail_connected, google_refresh_token FROM student_profiles WHERE user_id = ?"
      )
      .get(studentId) as { google_gmail_connected?: number; google_refresh_token?: string } | undefined;
    hasGoogleOAuth = Boolean(oAuthRow?.google_gmail_connected && oAuthRow?.google_refresh_token);
  } catch {
    hasGoogleOAuth = false;
  }

  if (hasGoogleOAuth) {
    try {
      const { fetchRecentGmailViaRestApi } = await import("./google-oauth");
      const restEmails = await fetchRecentGmailViaRestApi(studentId, 60);
      let newReplies = 0;
      let interviewsDetected = 0;
      const matchedCompanies: string[] = [];
      const apps = loadStudentApplicationsForMatching(studentId);
      const hrContacts = db
        .prepare("SELECT company, primary_email FROM hr_contacts")
        .all()
        .map((r) => {
          const company = String(r.company);
          const email = String(r.primary_email || "").toLowerCase();
          return {
            company,
            email,
            domain: extractDomain(email),
            brandRoot: normalizeCompanyBrandRoot(company),
          };
        });

      for (const item of restEmails) {
        const outcome = processSingleIncomingEmailIntoDb({
          studentId,
          selfEmailLower: (profile?.email || "").toLowerCase(),
          sourceType: "gmail_oauth",
          fromAddr: item.fromAddr,
          fromName: item.fromName,
          subject: item.subject,
          bodyText: item.bodyText,
          msgDate: item.msgDate,
          messageId: item.messageId,
          apps,
          hrContacts,
          matchedCompanies,
        });
        if (outcome.saved) {
          if (outcome.newReply) newReplies++;
          if (outcome.interviewDetected) interviewsDetected++;
        }
      }

      const totalSaved = Number(
        (
          db.prepare("SELECT COUNT(*) as c FROM gmail_messages WHERE student_id = ?").get(studentId) as
            | { c?: number }
            | undefined
        )?.c || 0
      );

      if (newReplies > 0) {
        safePublishRealtime({
          type: "gmail_reply_detected",
          userId: studentId,
          data: {
            studentId,
            mode: "live_gmail_oauth",
            newReplies,
            interviewsDetected,
            matchedCompanies,
          },
        });
      }

      return {
        ok: true,
        mode: "live_gmail_oauth",
        imapConnected: true,
        scanned: restEmails.length,
        newReplies,
        interviewsDetected,
        totalSaved,
        matchedCompanies,
      };
    } catch {
      // Fall through to live IMAP if Google OAuth is not configured or throws
    }
  }

  const rawSmtpUser = (profile?.smtp_user || "").trim();
  const rawSmtpPass = (profile?.smtp_pass || "").trim();
  const isDemoOrMissingCreds =
    !profile ||
    !rawSmtpUser ||
    !rawSmtpPass ||
    rawSmtpUser.toLowerCase().endsWith("@apc.edu");

  if (isDemoOrMissingCreds) {
    let existingRealCount = 0;
    try {
      const row = db.prepare("SELECT COUNT(*) as c FROM gmail_messages WHERE student_id = ?").get(studentId) as { c?: number } | undefined;
      existingRealCount = Number(row?.c || 0);
    } catch {
      existingRealCount = 0;
    }

    return {
      ok: false,
      mode: "not_connected",
      imapConnected: false,
      scanned: 0,
      newReplies: 0,
      interviewsDetected: 0,
      totalSaved: existingRealCount,
      matchedCompanies: [],
      error: "Connect your personal @gmail.com address & 16-character Google App Password below to enable live Gmail inbox scanning.",
    };
  }

  activeScans.add(studentId);

  try {
    const forceFullScan = Boolean(options?.forceFullScan);

    // Read incremental IMAP UID watermark safely
    let lastUid = 0;
    try {
      const wmRow = db
        .prepare("SELECT gmail_last_uid FROM student_profiles WHERE user_id = ?")
        .get(studentId) as { gmail_last_uid?: number } | undefined;
      lastUid = Number(wmRow?.gmail_last_uid || 0);
    } catch {
      lastUid = 0;
    }

    const apps = loadStudentApplicationsForMatching(studentId);

    const hrContacts = db
      .prepare("SELECT company, primary_email FROM hr_contacts")
      .all()
      .map((r) => {
        const company = String(r.company);
        const email = String(r.primary_email || "").toLowerCase();
        return {
          company,
          email,
          domain: extractDomain(email),
          brandRoot: normalizeCompanyBrandRoot(company),
        };
      });

    const isGmailHost =
      (profile.smtp_host || "").includes("gmail") ||
      rawSmtpUser.toLowerCase().endsWith("@gmail.com") ||
      rawSmtpUser.toLowerCase().endsWith("@googlemail.com");
    const imapHost = isGmailHost
      ? "imap.gmail.com"
      : (profile.smtp_host || "smtp.gmail.com").replace(/^smtp\./i, "imap.");
    const pass = isGmailHost
      ? rawSmtpPass.replace(/[\s-]+/g, "")
      : rawSmtpPass.trim();

    const client = new ImapFlow({
      host: imapHost,
      port: 993,
      secure: true,
      auth: {
        user: rawSmtpUser,
        pass,
      },
      connectionTimeout: 12000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      tls: { servername: imapHost, minVersion: "TLSv1.2" },
      logger: false,
    });
    client.on("error", () => {});

    let scanned = 0;
    let newReplies = 0;
    let interviewsDetected = 0;
    let totalSaved = 0;
    let maxUid = lastUid;
    let usedIncremental = false;
    let mailboxUsed = "INBOX";
    let resetWatermarkExact = false;
    const matchedCompanies: string[] = [];

    try {
      await client.connect();
      const acquired = await acquireBestGmailMailboxLock(client, isGmailHost);
      const lock = acquired.lock;
      mailboxUsed = acquired.mailboxPath;

      try {
        const mailboxObj = client.mailbox && typeof client.mailbox === "object" ? client.mailbox : null;
        const uidNext = Number((mailboxObj && "uidNext" in mailboxObj ? (mailboxObj as any).uidNext : 0) || 0);

        // If mailbox switched and stored watermark exceeds uidNext, run clean scan
        const invalidWatermarkForMailbox = uidNext > 0 && lastUid >= uidNext;
        if (invalidWatermarkForMailbox || forceFullScan) {
          maxUid = 0;
          resetWatermarkExact = true;
        }

        // Helper to score relevance from envelope in Pass 1
        const scoreEnvelope = (fromAddr: string, fromName: string, subject: string): number => {
          let score = 0;
          const fromLower = fromAddr.toLowerCase();
          const fromDomain = extractDomain(fromLower);
          const subjLower = subject.toLowerCase();
          const nameLower = fromName.toLowerCase();
          const fullHaystack = `${fromLower} ${nameLower} ${subjLower}`;

          for (const app of apps) {
            const appRecipient = (app.recipient_email || "").toLowerCase();
            const appDomain = extractDomain(appRecipient);
            if (appRecipient && fromLower === appRecipient) {
              score += 100;
              break;
            }
            if (appDomain && fromDomain === appDomain) {
              score += 80;
              break;
            }
            if (app.brandRoot && fullHaystack.includes(app.brandRoot)) {
              score += 60;
              break;
            }
            if (app.compactBrand && fullHaystack.includes(app.compactBrand)) {
              score += 50;
              break;
            }
          }

          for (const hr of hrContacts) {
            if (hr.email && fromLower === hr.email) {
              score += 70;
              break;
            }
            if (hr.domain && fromDomain === hr.domain) {
              score += 50;
              break;
            }
          }

          if (JOB_PORTAL_DOMAINS.includes(fromDomain)) {
            score += 40;
          }

          if (/\b(interview|offer letter|selected|shortlist|hiring manager)\b/i.test(fullHaystack)) {
            score += 50;
          } else if (/\b(assessment|coding challenge|test link|hackerrank|codesignal)\b/i.test(fullHaystack)) {
            score += 40;
          } else if (/\b(application|applied|careers|recruiter|talent|hr round)\b/i.test(fullHaystack)) {
            score += 30;
          }

          return score;
        };

        interface EnvelopedCandidate {
          uid: number;
          fromAddr: string;
          fromName: string;
          subject: string;
          dateStr: string;
          messageId: string;
          score: number;
        }

        const candidateEnvelopes: EnvelopedCandidate[] = [];

        // PASS 1: Determine target UIDs and fetch ONLY { uid: true, envelope: true } (0 body bytes!)
        let uidsToFetch: number[] | string = [];
        if (lastUid > 0 && !forceFullScan && !invalidWatermarkForMailbox) {
          usedIncremental = true;
          if (uidNext > lastUid + 1 || uidNext === 0) {
            uidsToFetch = `${lastUid + 1}:*`;
          } else if (uidNext > 1 && uidNext - 1 > maxUid) {
            maxUid = uidNext - 1;
          }
        } else {
          const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
          const searched = await client.search({ since }, { uid: true });
          const allUids = Array.isArray(searched) ? searched : [];
          uidsToFetch = allUids.slice(-120);
          if (uidNext > 1 && uidNext - 1 > maxUid) {
            maxUid = uidNext - 1;
          }
        }

        const hasUidsToFetch =
          typeof uidsToFetch === "string" || (Array.isArray(uidsToFetch) && uidsToFetch.length > 0);

        if (hasUidsToFetch) {
          for await (const msg of client.fetch(
            uidsToFetch as any,
            { uid: true, envelope: true },
            { uid: true }
          )) {
            if (msg.uid && msg.uid > maxUid) {
              maxUid = msg.uid;
            }
            if (usedIncremental && msg.uid && msg.uid <= lastUid) {
              continue;
            }

            scanned++;
            const fromAddr = msg.envelope?.from?.[0]?.address?.toLowerCase() || "";
            const fromName = msg.envelope?.from?.[0]?.name || "";
            const subject = (msg.envelope?.subject || "").trim();
            const dateStr = msg.envelope?.date
              ? new Date(msg.envelope.date).toISOString()
              : new Date().toISOString();
            const messageId =
              (msg.envelope?.messageId || "").trim() || `imap-uid-${msg.uid || Date.now()}-${dateStr}`;

            if (!fromAddr) continue;

            const score = scoreEnvelope(fromAddr, fromName, subject);
            if (score > 0) {
              candidateEnvelopes.push({
                uid: msg.uid,
                fromAddr,
                fromName,
                subject,
                dateStr,
                messageId,
                score,
              });
            }
          }
        }

        // PASS 2: Fetch ONLY first 16KB of source for top matched envelopes (up to 35 messages)
        candidateEnvelopes.sort((a, b) => b.score - a.score || b.uid - a.uid);
        const topMatched = candidateEnvelopes.slice(0, 35);
        const topUids = topMatched.map((m) => m.uid);

        if (topUids.length > 0) {
          for await (const msg of client.fetch(
            topUids,
            { uid: true, envelope: true, source: { start: 0, maxLength: 16384 } },
            { uid: true }
          )) {
            const fromAddr = msg.envelope?.from?.[0]?.address?.toLowerCase() || "";
            const fromName = msg.envelope?.from?.[0]?.name || "";
            const subject = (msg.envelope?.subject || "").trim();
            const msgDate = msg.envelope?.date
              ? new Date(msg.envelope.date).toISOString()
              : new Date().toISOString();
            const messageId =
              (msg.envelope?.messageId || "").trim() || `imap-uid-${msg.uid || Date.now()}-${msgDate}`;

            if (!fromAddr) continue;

            const bodyText = parseRawEmailText(msg.source);

            const outcome = processSingleIncomingEmailIntoDb({
              studentId,
              selfEmailLower: rawSmtpUser.toLowerCase(),
              sourceType: "gmail_imap",
              fromAddr,
              fromName,
              subject,
              bodyText,
              msgDate,
              messageId,
              apps,
              hrContacts,
              matchedCompanies,
            });

            if (outcome.saved) totalSaved++;
            if (outcome.newReply) newReplies++;
            if (outcome.interviewDetected) interviewsDetected++;
          }
        }
      } finally {
        lock.release();
      }

      await client.logout();
      persistWatermarkSuccess(studentId, maxUid, resetWatermarkExact);

      if (newReplies > 0) {
        safePublishRealtime({
          type: "gmail_reply_detected",
          userId: studentId,
          data: {
            studentId,
            mode: "live_gmail_imap",
            mailboxUsed,
            newReplies,
            interviewsDetected,
            matchedCompanies,
            watermarkUid: maxUid,
            incremental: usedIncremental,
          },
        });
      }

      return {
        ok: true,
        mode: "live_gmail_imap",
        imapConnected: true,
        mailboxUsed,
        scanned,
        newReplies,
        interviewsDetected,
        totalSaved,
        matchedCompanies,
        incremental: usedIncremental,
        watermarkUid: maxUid,
      };
    } catch (err) {
      try {
        await client.logout();
      } catch {
        // ignore
      }

      const { friendlyError, isAuthErr } = extractImapErrorDetails(err, imapHost);
      persistScanFailure(studentId, friendlyError, isAuthErr);

      const existingRealCount = Number(
        (
          db.prepare("SELECT COUNT(*) as c FROM gmail_messages WHERE student_id = ?").get(studentId) as
            | { c?: number }
            | undefined
        )?.c ?? totalSaved
      );

      return {
        ok: false,
        mode: "not_connected",
        imapConnected: false,
        scanned: 0,
        newReplies: 0,
        interviewsDetected: 0,
        totalSaved: existingRealCount,
        matchedCompanies: [],
        incremental: usedIncremental,
        watermarkUid: maxUid,
        error: friendlyError,
      };
    }
  } finally {
    activeScans.delete(studentId);
  }
}

export async function syncGmailWorkerPool(options?: {
  concurrency?: number;
  onlyRealtimeTier?: boolean;
}): Promise<{
  ok: boolean;
  concurrency: number;
  onlyRealtimeTier: boolean;
  totalEligible: number;
  processed: number;
  succeeded: number;
  failed: number;
  skippedInFlight: number;
  totalScanned: number;
  totalNewReplies: number;
  totalInterviewsDetected: number;
  durationMs: number;
}> {
  const startedAt = Date.now();
  const concurrency = Math.max(1, Math.min(24, options?.concurrency ?? 6));
  const onlyRealtimeTier = Boolean(options?.onlyRealtimeTier);
  const db = getDb();

  let studentIds: number[] = [];

  if (onlyRealtimeTier) {
    try {
      const rows = db
        .prepare(
          `SELECT p.user_id
           FROM student_profiles p
           LEFT JOIN subscriptions s ON s.user_id = p.user_id AND s.status = 'active'
           WHERE p.smtp_verified = 1
             AND p.smtp_user != ''
             AND p.smtp_pass != ''
             AND COALESCE(p.gmail_auth_failures, 0) < 3
             AND (
               s.plan_id IN ('ultimate_2500', 'pro_1500')
               OR COALESCE(p.plan_tier, '') IN ('ultimate_2500', 'pro_1500')
             )`
        )
        .all();
      studentIds = rows.map((r) => Number(r.user_id));
    } catch {
      try {
        const fallbackRows = db
          .prepare(
            `SELECT user_id
             FROM student_profiles
             WHERE smtp_verified = 1
               AND smtp_user != ''
               AND smtp_pass != ''
               AND COALESCE(gmail_auth_failures, 0) < 3`
          )
          .all();
        studentIds = fallbackRows.map((r) => Number(r.user_id));
      } catch {
        const minimalRows = db
          .prepare("SELECT user_id FROM student_profiles WHERE smtp_verified = 1")
          .all();
        studentIds = minimalRows.map((r) => Number(r.user_id));
      }
    }
  } else {
    try {
      const rows = db
        .prepare(
          `SELECT user_id
           FROM student_profiles
           WHERE smtp_verified = 1
             AND smtp_user != ''
             AND smtp_pass != ''
             AND COALESCE(gmail_auth_failures, 0) < 3`
        )
        .all();
      studentIds = rows.map((r) => Number(r.user_id));
    } catch {
      const minimalRows = db
        .prepare("SELECT user_id FROM student_profiles WHERE smtp_verified = 1")
        .all();
      studentIds = minimalRows.map((r) => Number(r.user_id));
    }
  }

  let cursor = 0;
  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let skippedInFlight = 0;
  let totalScanned = 0;
  let totalNewReplies = 0;
  let totalInterviewsDetected = 0;

  const workerCount = Math.min(concurrency, Math.max(1, studentIds.length));

  const runWorker = async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= studentIds.length) break;

      const sid = studentIds[idx];
      processed++;
      const res = await syncGmailRepliesForStudent(sid, { background: true });

      if (res.skippedInFlight) {
        skippedInFlight++;
        continue;
      }

      totalScanned += res.scanned;
      totalNewReplies += res.newReplies;
      totalInterviewsDetected += res.interviewsDetected;

      if (res.ok) {
        succeeded++;
        if (res.newReplies > 0) {
          safePublishRealtime({
            type: "gmail_sync_status",
            userId: sid,
            data: {
              studentId: sid,
              scanned: res.scanned,
              newReplies: res.newReplies,
              interviewsDetected: res.interviewsDetected,
              matchedCompanies: res.matchedCompanies,
              watermarkUid: res.watermarkUid ?? 0,
              incremental: Boolean(res.incremental),
            },
          });
        }
      } else {
        failed++;
      }
    }
  };

  if (studentIds.length > 0) {
    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  }

  const durationMs = Date.now() - startedAt;

  // Publish pool telemetry to Placement Cell admins (userId: 0 -> delivered to isAdmin listeners)
  safePublishRealtime({
    type: "gmail_sync_status",
    userId: 0,
    data: {
      poolRun: true,
      concurrency,
      onlyRealtimeTier,
      totalEligible: studentIds.length,
      processed,
      succeeded,
      failed,
      skippedInFlight,
      totalScanned,
      totalNewReplies,
      totalInterviewsDetected,
      durationMs,
    },
  });

  return {
    ok: true,
    concurrency,
    onlyRealtimeTier,
    totalEligible: studentIds.length,
    processed,
    succeeded,
    failed,
    skippedInFlight,
    totalScanned,
    totalNewReplies,
    totalInterviewsDetected,
    durationMs,
  };
}

function formatTomorrowSlotLabel(): string {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const tomorrowIst = new Date(Date.now() + istOffsetMs + 24 * 60 * 60 * 1000);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthName = months[tomorrowIst.getUTCMonth()] || "Nov";
  const day = tomorrowIst.getUTCDate();
  const year = tomorrowIst.getUTCFullYear();
  return `${monthName} ${day}, ${year} at 11:00 AM IST`;
}

function pickTopProfileMatchedOpenJob(profile: StudentProfileData | null): {
  jobId: number | null;
  company: string;
  roleTitle: string;
  hrEmail: string;
  matchScore: number;
} {
  const db = getDb();
  const openJobs = db
    .prepare(
      `SELECT id, title, company, location, remote, description, tags_json, hr_email
       FROM jobs
       ORDER BY id DESC
       LIMIT 1000`
    )
    .all() as Record<string, unknown>[];

  if (openJobs.length > 0 && profile) {
    let bestJob: Record<string, unknown> | null = null;
    let bestCombined = -Infinity;
    let bestEngineScore = 82;

    for (const j of openJobs) {
      const title = String(j.title || "");
      const company = String(j.company || "");
      const scored = scoreJobForStudent(
        {
          title,
          company,
          location: String(j.location || ""),
          remote: Boolean(j.remote),
          description: String(j.description || ""),
          tags: safeJsonArray(j.tags_json),
        },
        profile
      );
      const relevance = computeProfileRoleRelevance(title, company, scored.score, profile);
      if (relevance > bestCombined) {
        bestCombined = relevance;
        bestEngineScore = scored.score;
        bestJob = j;
      }
    }

    if (bestJob) {
      return {
        jobId: Number(bestJob.id),
        company: String(bestJob.company || "Hiring Partner"),
        roleTitle: String(bestJob.title || profile.target_roles[0] || "Applied Role"),
        hrEmail: String(bestJob.hr_email || ""),
        matchScore: Math.max(70, bestEngineScore),
      };
    }
  }

  return {
    jobId: null,
    company: "Hiring Partner",
    roleTitle: profile?.target_roles?.[0] || profile?.headline || "Applied Role",
    hrEmail: "",
    matchScore: 85,
  };
}

export function simulateRealtimeHrReply(
  studentId: number,
  scenario: "interview" | "offer" | "assessment" | "hr_reply" = "interview"
): {
  ok: boolean;
  scenario: "interview" | "offer" | "assessment" | "hr_reply";
  messageId: number;
  applicationId: number;
  company: string;
  roleTitle: string;
  subject: string;
  meetingLink: string;
  detectedDate: string;
} {
  const db = getDb();
  const profile = getStudentProfileById(studentId, false);
  const studentName = profile?.full_name || "Candidate";
  const offerComp = resolveProfileOfferCtc(profile);

  // Pull strictly from THIS student's own applications, ranked by live relevance to their profile & un-replied status
  const rawCandidateApps = db
    .prepare(
      `SELECT id, company, role_title, recipient_email, match_score, hr_replied
       FROM applications
       WHERE student_id = ?
       ORDER BY match_score DESC, id DESC
       LIMIT 5000`
    )
    .all(studentId) as Record<string, unknown>[];

  const rankedApps = [...rawCandidateApps].sort((a, b) => {
    const unrepliedBoostA = Boolean(a.hr_replied) ? 0 : 120;
    const unrepliedBoostB = Boolean(b.hr_replied) ? 0 : 120;
    const scoreA =
      unrepliedBoostA +
      computeProfileRoleRelevance(
        String(a.role_title || ""),
        String(a.company || ""),
        Number(a.match_score || 0),
        profile
      );
    const scoreB =
      unrepliedBoostB +
      computeProfileRoleRelevance(
        String(b.role_title || ""),
        String(b.company || ""),
        Number(b.match_score || 0),
        profile
      );
    return scoreB - scoreA;
  });

  const chosenApp =
    rankedApps.length > 0
      ? rankedApps[Math.floor(Math.random() * Math.min(rankedApps.length, 5))]
      : null;

  const matchedOpenJob = !chosenApp ? pickTopProfileMatchedOpenJob(profile) : null;

  const company = chosenApp
    ? String(chosenApp.company)
    : String(matchedOpenJob?.company || "Hiring Partner");
  const roleTitle = chosenApp
    ? String(chosenApp.role_title)
    : String(matchedOpenJob?.roleTitle || profile?.target_roles?.[0] || "Applied Role");
  const cleanDomain =
    normalizeCompanyBrandRoot(company)
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 22) || "company";

  const candidateEmail = chosenApp
    ? String(chosenApp.recipient_email || "")
    : String(matchedOpenJob?.hrEmail || "");
  const fromEmail =
    candidateEmail.includes("@") && !GENERIC_DOMAINS.has(extractDomain(candidateEmail))
      ? candidateEmail
      : `talent.acquisition@${cleanDomain}.com`;
  const fromName = `${company} Talent Acquisition`;

  const tomorrowSlot = formatTomorrowSlotLabel();
  const nowIso = new Date().toISOString();

  let subject = "";
  let bodyText = "";
  let meetingLink = "";
  let interviewMode = "";
  let detectedDate = "";
  let interviewRound = "";
  let appStatus = "replied";
  let placedCtc = "";

  if (scenario === "interview") {
    meetingLink = "https://meet.google.com/apc-hr-round";
    interviewMode = "Google Meet";
    detectedDate = tomorrowSlot;
    interviewRound = "Technical & Hiring Manager Round";
    appStatus = "interview";
    subject = `Invitation to Interview: ${roleTitle} at ${company} (${tomorrowSlot})`;
    bodyText = [
      `Hi ${studentName},`,
      "",
      `Thank you for applying for the ${roleTitle} position at ${company}. Our hiring panel was impressed with your background and project experience, and we would love to invite you to a live video interview!`,
      "",
      `Interview Schedule Details:`,
      `• Role: ${roleTitle}`,
      `• Scheduled Slot: ${tomorrowSlot} (45 minutes)`,
      `• Video Link (Google Meet): ${meetingLink}`,
      `• Format: Architecture walkthrough, core problem-solving & team alignment`,
      "",
      `Please reply to confirm if this slot works for you, and feel free to add the session to your calendar.`,
      "",
      `Warm regards,`,
      `${fromName}`,
      `${company} Recruiting`,
    ].join("\n");
  } else if (scenario === "offer") {
    appStatus = "offer";
    interviewRound = `Offer Letter Extended (${offerComp.totalLabel})`;
    detectedDate = tomorrowSlot;
    placedCtc = offerComp.totalLabel;
    subject = `Congratulations! Offer of Employment — ${roleTitle} at ${company} (${offerComp.totalLabel})`;
    bodyText = [
      `Dear ${studentName},`,
      "",
      `Congratulations! Following your strong performance across our technical and hiring-manager interviews, we are pleased to offer you the position of ${roleTitle} at ${company}!`,
      "",
      `Compensation & Offer Highlights:`,
      `• Total Annual CTC: ${offerComp.breakdownLabel}`,
      `• Onboarding Briefing Call: ${tomorrowSlot}`,
      "",
      `Please review the compensation summary and reply to let us know your confirmation or if you would like to hop on a quick call to discuss any details before formal letter signing.`,
      "",
      `Welcome aboard!`,
      `${fromName}`,
      `${company} People & Talent Team`,
    ].join("\n");
  } else if (scenario === "assessment") {
    appStatus = "interview";
    interviewRound = "Online Coding Assessment (HackerRank)";
    interviewMode = "HackerRank Online";
    detectedDate = tomorrowSlot;
    meetingLink = `https://www.hackerrank.com/test/${cleanDomain}-technical-challenge`;
    subject = `Action Required: Online Technical Assessment for ${roleTitle} — ${company}`;
    bodyText = [
      `Hi ${studentName},`,
      "",
      `Your profile has been shortlisted for the ${roleTitle} opening at ${company}! As the next step in our hiring process, please complete our 75-minute online technical assessment on HackerRank.`,
      "",
      `Assessment Details:`,
      `• Assessment Link: ${meetingLink}`,
      `• Recommended Completion Window: By ${tomorrowSlot}`,
      `• Focus: Practical implementation & problem-solving tailored to ${roleTitle}`,
      "",
      `Once you submit the test, please drop a quick reply to this email so we can fast-track your Technical Round scheduling.`,
      "",
      `Best wishes,`,
      `${fromName}`,
    ].join("\n");
  } else {
    appStatus = "replied";
    interviewRound = "HR Screening Shortlist";
    subject = `Shortlisted Profile — Next Steps for ${roleTitle} at ${company}`;
    bodyText = [
      `Hi ${studentName},`,
      "",
      `We reviewed your application for the ${roleTitle} opening at ${company} and found a strong match with our team's requirements.`,
      "",
      `Could you reply with the following details so we can lock in your introductory HR & technical screening slot?`,
      `1. Your preferred 2-hour availability windows over the next 2 business days (IST)`,
      `2. Confirmation of your current location / openness to hybrid or remote work`,
      `3. Updated phone number & LinkedIn URL`,
      "",
      `Looking forward to speaking with you soon!`,
      "",
      `Best regards,`,
      `${fromName}`,
    ].join("\n");
  }

  const snippet = bodyText.replace(/\s+/g, " ").trim().slice(0, 200);
  const replySummary = `${fromName}: "${subject.slice(0, 110)}" — ${snippet.slice(0, 110)}`;

  let applicationId = chosenApp ? Number(chosenApp.id) : 0;

  if (applicationId > 0) {
    db.prepare(
      `UPDATE applications
       SET hr_replied = 1,
           status = CASE WHEN status = 'placed' THEN 'placed' ELSE ? END,
           reply_summary = ?,
           reply_received_at = ?,
           interview_round = ?,
           interview_date = CASE WHEN ? != '' THEN ? ELSE interview_date END,
           interview_mode = CASE WHEN ? != '' THEN ? ELSE interview_mode END,
           meeting_link = CASE WHEN ? != '' THEN ? ELSE meeting_link END,
           placed_ctc = CASE WHEN ? != '' THEN ? ELSE placed_ctc END,
           updated_at = datetime('now')
       WHERE id = ? AND student_id = ?`
    ).run(
      appStatus,
      replySummary.slice(0, 260),
      nowIso,
      interviewRound,
      detectedDate,
      detectedDate,
      interviewMode,
      interviewMode,
      meetingLink,
      meetingLink,
      placedCtc,
      placedCtc,
      applicationId,
      studentId
    );
  } else {
    const jobCat = inferJobCategory(roleTitle, company);
    const insApp = db
      .prepare(
        `INSERT INTO applications
          (student_id, job_id, company, role_title, channel, match_score, status, recipient_email, delivery_note, hr_replied, reply_summary, reply_received_at, interview_round, interview_date, interview_mode, meeting_link, placed_ctc, job_category, applied_at, updated_at)
         VALUES (?, ?, ?, ?, 'gmail_sync', ?, ?, ?, 'Real-Time Gmail HR Reply Sync', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .run(
        studentId,
        matchedOpenJob?.jobId ?? null,
        company,
        roleTitle,
        matchedOpenJob?.matchScore ?? 85,
        appStatus,
        fromEmail,
        replySummary.slice(0, 260),
        nowIso,
        interviewRound,
        detectedDate,
        interviewMode,
        meetingLink,
        placedCtc,
        jobCat,
        nowIso
      );
    applicationId = Number(insApp.lastInsertRowid);
  }

  const uniqueMsgUid = `sim-gmail-${scenario}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const insMsg = db
    .prepare(
      `INSERT INTO gmail_messages
        (student_id, application_id, message_id, from_name, from_email, subject, snippet, body_text, category, company, role_title, meeting_link, detected_date, source_type, is_unread, received_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'gmail_imap', 1, ?)`
    )
    .run(
      studentId,
      applicationId,
      uniqueMsgUid,
      fromName,
      fromEmail,
      subject,
      snippet,
      bodyText,
      scenario,
      company,
      roleTitle,
      meetingLink,
      detectedDate,
      nowIso
    );

  const insertedMessageId = Number(insMsg.lastInsertRowid);

  safePublishRealtime({
    type: "gmail_reply_detected",
    userId: studentId,
    data: {
      studentId,
      simulated: true,
      scenario,
      messageId: insertedMessageId,
      applicationId,
      company,
      roleTitle,
      subject,
      meetingLink,
      detectedDate,
      newReplies: 1,
      interviewsDetected: scenario === "interview" || scenario === "offer" || scenario === "assessment" ? 1 : 0,
      matchedCompanies: [company],
    },
  });

  return {
    ok: true,
    scenario,
    messageId: insertedMessageId,
    applicationId,
    company,
    roleTitle,
    subject,
    meetingLink,
    detectedDate,
  };
}
