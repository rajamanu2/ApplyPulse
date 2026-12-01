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

// Dedicated Applicant Tracking System (ATS) domains — genuine employer hiring pipelines
const ATS_DOMAINS = [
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
  "successfactors.com",
  "jobvite.com",
  "jazzhr.com",
  "recruitee.com",
  "breezy.hr",
  "workable.com",
  "dover.com",
  "rippling.com",
  "taleo.net",
  "darwinbox.in",
  "keka.com",
  "freshteam.com",
  "joinsuperset.com",
  "brassring.com",
  "avature.net",
];

// Dedicated technical / hiring assessment platforms
const ASSESSMENT_DOMAINS = [
  "hackerrankforwork.com",
  "codility.com",
  "codesignal.com",
  "hirepro.in",
  "mettl.com",
  "testgorilla.com",
  "karat.com",
  "myamcat.com",
  "amcat.com",
  "cocubes.com",
  "glider.ai",
  "doselect.com",
  "shl.com",
  "qualified.io",
  "coderpad.io",
];

// Job boards & aggregators that send heavy newsletters/digests/alerts —
// NEVER auto-accept solely by domain; require explicit direct recruiter/interview/shortlist/offer signals
const JOB_BOARD_DOMAINS = [
  "linkedin.com",
  "naukri.com",
  "instahyre.com",
  "hirist.tech",
  "hirist.com",
  "cutshort.io",
  "foundit.in",
  "monsterindia.com",
  "monster.com",
  "internshala.com",
  "unstop.com",
  "freshersworld.com",
  "shine.com",
  "apna.co",
  "timesjobs.com",
  "cuvette.tech",
  "geektrust.in",
  "geektrust.com",
  "indeed.com",
  "indeedemail.com",
  "glassdoor.com",
  "dice.com",
  "ziprecruiter.com",
  "simplyhired.com",
  "careerbuilder.com",
  "wellfound.com",
  "angel.co",
  "naukrigulf.com",
  "bayt.com",
  "gulftalent.com",
  "jobstreet.com",
  "seek.com.au",
];

// EdTech / bootcamp / course / upskilling platforms — promotional "confirm your application" & webinar blasts
const EDTECH_BOOTCAMP_DOMAINS = [
  "codingninjas.com",
  "codingninjas.in",
  "scaler.com",
  "interviewbit.com",
  "upgrad.com",
  "coursera.org",
  "udemy.com",
  "greatlearning.in",
  "mygreatlearning.com",
  "simplilearn.com",
  "newtonschool.co",
  "masaischool.com",
  "pwskills.com",
  "geeksforgeeks.org",
  "guvi.in",
  "intellipaat.com",
  "edureka.co",
  "nxtwave.tech",
  "ccbp.in",
  "almabetter.com",
  "bosscoderacademy.com",
  "crio.do",
  "prepinsta.com",
  "leetcode.com",
  "codechef.com",
  "codecademy.com",
  "datacamp.com",
  "edx.org",
  "pluralsight.com",
  "skillshare.com",
  "byjus.com",
  "unacademy.com",
  "vedantu.com",
  "internshalatrainings.com",
  "preplaced.in",
  "topmate.io",
  "acciojob.com",
  "skillovilla.com",
  "odinschool.com",
  "herovired.com",
  "emeritus.org",
  "imarticus.org",
  "boardinfinity.com",
];

// Payment gateways, hosting, banks, ecommerce, food/travel/streaming — transactional noise unless explicit HR/recruiter
const TRANSACTIONAL_CONSUMER_DOMAINS = [
  "razorpay.com",
  "stripe.com",
  "payu.in",
  "payumoney.com",
  "phonepe.com",
  "paytm.com",
  "billdesk.com",
  "cashfree.com",
  "ccavenue.com",
  "instamojo.com",
  "paypal.com",
  "wise.com",
  "hostinger.com",
  "godaddy.com",
  "namecheap.com",
  "hdfcbank.net",
  "hdfcbank.com",
  "icicibank.com",
  "sbi.co.in",
  "axisbank.com",
  "kotak.com",
  "yesbank.in",
  "idfcfirstbank.com",
  "indusind.com",
  "americanexpress.com",
  "cred.club",
  "swiggy.in",
  "zomato.com",
  "blinkit.com",
  "zeptonow.com",
  "uber.com",
  "olacabs.com",
  "makemytrip.com",
  "goibibo.com",
  "irctc.co.in",
  "bookmyshow.com",
  "flipkart.com",
  "myntra.com",
  "meesho.com",
  "nykaa.com",
  "ajio.com",
  "bigbasket.com",
  "netflix.com",
  "spotify.com",
  "hotstar.com",
  "primevideo.com",
  "jio.com",
  "airtel.in",
];

function domainMatchesList(domain: string, list: string[]): boolean {
  if (!domain) return false;
  return list.some((d) => domain === d || domain.endsWith(`.${d}`));
}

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

export interface EmailClassificationResult {
  isJobRelated: boolean;
  excluded: boolean;
  exclusionReason?: string;
  category: InboxMessageRecord["category"];
  hasGenuineInterviewSignal: boolean;
}

// 1. Payments, receipts, invoices, banking, UPI, orders, subscriptions, billing
const NON_HR_PAYMENT_BILLING_RE =
  /\b(payment\s+(successful|received|failed|confirmation|receipt|id|declined|pending|due|reminder|processed)|paid\s+successfully|transaction\s+(id|successful|alert|receipt|reference|declined)|tax\s+invoice|invoice\s*(#|no\.?|number|for|attached|ready|generated)|order\s+(confirmed|confirmation|delivered|shipped|cancelled|canceled|id|#\d+)|has\s+shipped|out\s+for\s+delivery|upi\s+(payment|transaction|autopay|mandate|id)|debited\s+from|credited\s+to|bank\s+statement|credit\s+card\s+(statement|bill|payment)|emi\s+(due|paid|reminder)|auto-?pay|subscription\s+(renewed|activated|cancelled|canceled|expired|receipt|billing)|renewal\s+(notice|receipt|successful)|billing\s+(statement|receipt|invoice|summary)|refund\s+(processed|initiated|successful)|amount\s+paid|total\s+paid|payment\s+id\s*[:#]?\s*[a-z0-9_]+|txn\s*id|utr\s*(no|number|:)|gstin|hostinger\s+(renewal|payment|invoice|order)|razorpay\s+software|payment\s+successful\s+for)\b|(?:₹|rs\.?|inr|usd|\$)\s*[\d,]+(?:\.\d{1,2})?\s*(?:paid|debited|credited|received|charged|successfully)\b/i;

// 2. Security alerts, OTPs, 2FA, password resets, account verification, trial activations
const NON_HR_SECURITY_OTP_RE =
  /\b(security\s+alert|2-step\s+verification|two-factor|app\s+password|sign-?in\s+(attempt|alert|from|detected)|new\s+sign-?in|password\s+reset|reset\s+your\s+password|verify\s+your\s+(email|account|identity)|help\s+google\s+verify\s+your\s+account|please\s+verify\s+your\s+email|activate\s+your\s+(enterprise\s+)?trial|one-?time\s+password|\botp\b|verification\s+code|login\s+code|suspicious\s+(activity|sign-?in)|device\s+login|recovery\s+email|account\s+recovery|\[action\s+required\]|\[github\])\b/i;

// 2b. Outbound application emails / self-sent echoes (not incoming HR replies)
const NON_HR_OUTBOUND_ECHO_RE =
  /^\s*(?:application\s+for\s+.+\s+at\s+.+|re:\s*application\s+for\s+.+\s+at\s+.+)\s*(?:—|-|\|)\s*/i;

// 3. EdTech, bootcamps, courses, webinars, workshops, upskilling marketing
const NON_HR_EDTECH_BOOTCAMP_RE =
  /\b(job\s+bootcamp|coding\s+bootcamp|data\s+(science|analytics)\s+bootcamp|full\s*-?\s*stack\s+bootcamp|coding\s+ninjas|newton\s+school|masai\s+school|scaler\s+academy|great\s+learning|simplilearn|upgrad|pw\s*skills|nxt\s*wave|alma\s*better|bosscoder|acciojob|preplaced|upskill|masterclass|free\s+webinar|live\s+webinar|register\s+for\s+(the\s+)?(webinar|workshop|masterclass)|workshop\s+on|enroll\s+now|enrol\s+now|confirm\s+your\s+(seat|spot|registration)|confirm\s+your\s+application\s+to\s+learn|scholarship\s+test|batch\s+starts|limited\s+seats|certification\s+program|pg\s+program|post\s+graduate\s+program|career\s+camp|placement\s+guarantee\s+(course|program)|book\s+a\s+free\s+(demo|session|class|counselling|counseling)|early\s+bird\s+discount|flat\s+\d+%\s+off|course\s+curriculum|download\s+brochure|learn\s+how\s+.{3,60}\s+becomes)\b/i;

// 4. Job-board automated weekly/daily digests, apply-feedback, job alerts, profile promos & newsletters
const NON_HR_JOB_BOARD_DIGEST_RE =
  /\b(feedback\s+on\s+your\s+.{0,30}(job\s+)?applies|check\s+out\s+how\s+many\s+of\s+your\s+applies|applies\s+done\s+since\s+last\s+week|weekly\s+(job\s+)?(digest|summary|roundup|report|update|newsletter)|daily\s+(job\s+)?(digest|alert|alerts|roundup)|new\s+jobs?\s+(for\s+you|matching\s+your|you\s+may\s+like|based\s+on|in\s+your)|top\s+jobs?\s+for\s+you|recommended\s+jobs?|jobs?\s+recommended\s+for|\d+\+?\s+new\s+jobs?\b|job\s+alerts?\b|people\s+also\s+viewed|who\s+viewed\s+your\s+profile|profile\s+(views|appearances|strength|score|completeness)|complete\s+your\s+profile|boost\s+your\s+(profile|resume|chances)|resume\s+(score|review\s+service|writing\s+service|display|spotlight)|featured\s+profile|naukri\s+fastforward|fastforward|linkedin\s+premium|try\s+premium|inmail\s+credits|trending\s+jobs|hiring\s+now\s+near\s+you|companies\s+actively\s+hiring|apply\s+to\s+these\s+jobs|similar\s+jobs\s+for\s+you|saved\s+search|career\s+advice|unsubscribe\s+from\s+job\s+alerts|jobs\s+you\s+might\s+be\s+interested\s+in|your\s+job\s+search\s+activity)\b/i;

// 5. General marketing / promotional blasts & transactional sender local-parts
const NON_HR_MARKETING_PROMO_RE =
  /\b(limited\s+time\s+offer|flash\s+sale|exclusive\s+offer|special\s+discount|use\s+code\s+[a-z0-9]+|coupon\s+code|black\s+friday|cyber\s+monday|diwali\s+sale|festive\s+sale|upgrade\s+your\s+plan|claim\s+your\s+(discount|reward|cashback)|swiggy|zomato|amazon\.in\s+order|flipkart\s+order)\b/i;

const NON_HR_SENDER_LOCALPART_RE =
  /^(billing|payments?|invoices?|receipts?|orders?|security|account-security|alerts?|transactions?|statements?|newsletters?|marketing|promos?|promotions?|offers?|deals?|digest|jobalerts?|job-alerts?|recommendations?|recommended|weekly|daily|webinars?|events?|bootcamp|courses?|learn|admissions?|counsellor|counselor|sales|growth|campaigns?|mailer|feedback|survey|support|helpdesk|noreply-billing|no-reply-billing)[._-]?/i;

const EXPLICIT_HR_SENDER_LOCALPART_RE =
  /(^|[._-])(hr|careers?|jobs?|talent|recruit(ing|ment|er)?|hiring|placements?|people|ta|campus)([._-]|@|$)/i;

// Strict positive HR / Hiring / Interview / Offer / Assessment patterns
const GENUINE_OFFER_RE =
  /\b(offer\s+letter|pleased\s+to\s+offer|delighted\s+to\s+offer|excited\s+to\s+offer|job\s+offer|offer\s+of\s+employment|letter\s+of\s+intent|\bloi\b|joining\s+letter|appointment\s+letter|selected\s+for\s+the\s+(role|position|internship)|congratulations.{0,40}(selected|offered|joining)|ctc\s*breakup|compensation\s+package|formal\s+offer)\b/i;

const GENUINE_INTERVIEW_RE =
  /\b(invitation\s+to\s+interview|interview\s+invitation|interview\s+invite|interview\s+scheduled|scheduled\s+(an?|your)\s+interview|schedule\s+(an?|your)\s+(technical|hr|hiring|panel|final|first|second|initial|video|phone)?\s*interview|scheduling\s+(an?|your)\s+interview|interview\s+scheduling|interview\s+confirmation|confirmed.{0,25}interview|interview\s+(slot|slots|details|schedule|link|round)|book\s+(a|your)\s+(interview|slot)|select\s+(a|your)\s+(interview\s+)?slot|shortlisted\s+for\s+(the\s+)?(next|technical|hr|managerial|final|first|second|l1|l2|interview)\s+round|technical\s+(interview|round)|hr\s+(interview|round)|hiring\s+manager\s+(interview|call|round)|managerial\s+round|final\s+round|panel\s+interview|phone\s+screen(ing)?|screening\s+call|introductory\s+call\s+with.{0,30}(hr|recruiter|hiring|team|manager)|video\s+interview|live\s+interview)\b/i;

const VIDEO_OR_SCHEDULING_LINK_RE =
  /https?:\/\/(?:meet\.google\.com\/[a-z0-9-]+|[a-z0-9.-]*zoom\.us\/[jw]\/|teams\.(?:microsoft|live)\.com\/|calendly\.com\/|cal\.com\/|[a-z0-9.-]*webex\.com\/)/i;

const HIRING_CONTEXT_FOR_MEETING_RE =
  /\b(interview|recruiter|recruiting|talent\s+acquisition|hiring\s+(team|manager|panel)|shortlisted|candidate|application\s+for|role\s+of|position\s+of|hr\s+round|technical\s+round|screening)\b/i;

const GENUINE_ASSESSMENT_RE =
  /\b(online\s+(technical\s+)?assessment|coding\s+(test|assessment|challenge|round)|technical\s+(assessment|test)|aptitude\s+test|take-home\s+(assignment|project|challenge)|assessment\s+(link|invitation|invite|test)|hackerrank\s+(test|assessment|challenge|invite)|codility\s+(test|assessment|invite)|codesignal\s+(test|assessment|invite)|hirepro\s+(test|assessment)|mettl\s+(test|assessment)|testgorilla)\b/i;

const DIRECT_HR_REPLY_RE =
  /\b(shortlisted\s+(your\s+profile|for\s+the)|profile\s+(has\s+been|is)\s+shortlisted|hiring\s+(team|manager)|talent\s+acquisition|recruiting\s+team|share\s+your\s+(availability|updated\s+resume|resume|cv|current\s+ctc|expected\s+ctc)|expected\s+ctc|current\s+ctc|notice\s+period|discuss\s+(the|this)\s+(role|position|opportunity)|moving\s+forward\s+with\s+your\s+application|next\s+steps\s+for\s+(the|your)|replied\s+to\s+your\s+application|sent\s+you\s+a\s+(direct\s+)?message\s+regarding|recruiter\s+message|recruiter\s+has\s+reached\s+out|interested\s+in\s+your\s+profile)\b/i;

const APPLICATION_UPDATE_RE =
  /\b(thank\s+you\s+for\s+applying|thanks\s+for\s+applying|application\s+(received|submitted|confirmation|status|update)|we\s+have\s+received\s+your\s+application|update\s+on\s+your\s+application|unfortunately.{0,40}(not\s+moving\s+forward|not\s+selected|other\s+candidates|decided\s+not\s+to\s+proceed)|position\s+has\s+been\s+filled|application\s+is\s+under\s+review)\b/i;

export function isExcludedEmailEnvelope(
  fromAddr: string,
  fromName: string,
  subject: string
): { excluded: boolean; reason?: string } {
  const lowerAddr = (fromAddr || "").toLowerCase().trim();
  const localPart = lowerAddr.split("@")[0] || "";
  const domain = extractDomain(lowerAddr);
  const headerText = `${fromName || ""}\n${subject || ""}`;

  // Always hard-exclude payments, invoices, receipts, orders, banking
  if (NON_HR_PAYMENT_BILLING_RE.test(headerText)) {
    return { excluded: true, reason: "payment_billing" };
  }
  // Always hard-exclude security / OTP / password reset / account verification
  if (NON_HR_SECURITY_OTP_RE.test(headerText)) {
    return { excluded: true, reason: "security_otp" };
  }
  // Always hard-exclude outbound application echoes ("Application for X at Y — Candidate Name")
  if (NON_HR_OUTBOUND_ECHO_RE.test(subject || "")) {
    return { excluded: true, reason: "outbound_application_echo" };
  }
  // Always hard-exclude EdTech / bootcamp / webinar / course marketing
  if (NON_HR_EDTECH_BOOTCAMP_RE.test(headerText)) {
    return { excluded: true, reason: "edtech_bootcamp" };
  }
  // Always hard-exclude job-board digests, weekly apply feedback, job alerts
  if (NON_HR_JOB_BOARD_DIGEST_RE.test(headerText)) {
    return { excluded: true, reason: "job_board_digest" };
  }
  // General marketing/promo blasts without explicit hiring offer/interview
  if (NON_HR_MARKETING_PROMO_RE.test(headerText) && !GENUINE_INTERVIEW_RE.test(headerText) && !GENUINE_OFFER_RE.test(headerText)) {
    return { excluded: true, reason: "marketing_promo" };
  }
  // EdTech domains: exclude unless explicitly an employer hiring interview/offer (and no bootcamp/course/learn/webinar text)
  if (domainMatchesList(domain, EDTECH_BOOTCAMP_DOMAINS)) {
    const isGenuineEmployerHiring =
      EXPLICIT_HR_SENDER_LOCALPART_RE.test(localPart) &&
      (GENUINE_INTERVIEW_RE.test(headerText) || GENUINE_OFFER_RE.test(headerText)) &&
      !/\b(bootcamp|course|webinar|workshop|learn|enroll|batch|program|upskill|class|session)\b/i.test(headerText);
    if (!isGenuineEmployerHiring) {
      return { excluded: true, reason: "edtech_domain" };
    }
  }
  // Transactional / billing / marketing sender local-parts (unless ATS/assessment or explicit interview/offer)
  if (
    NON_HR_SENDER_LOCALPART_RE.test(localPart) &&
    !domainMatchesList(domain, ATS_DOMAINS) &&
    !domainMatchesList(domain, ASSESSMENT_DOMAINS) &&
    !GENUINE_INTERVIEW_RE.test(headerText) &&
    !GENUINE_OFFER_RE.test(headerText) &&
    !GENUINE_ASSESSMENT_RE.test(headerText)
  ) {
    return { excluded: true, reason: "transactional_sender" };
  }
  // Pure consumer/payment domains without HR sender or explicit interview/offer/assessment
  if (
    domainMatchesList(domain, TRANSACTIONAL_CONSUMER_DOMAINS) &&
    !EXPLICIT_HR_SENDER_LOCALPART_RE.test(localPart) &&
    !GENUINE_INTERVIEW_RE.test(headerText) &&
    !GENUINE_OFFER_RE.test(headerText) &&
    !GENUINE_ASSESSMENT_RE.test(headerText)
  ) {
    return { excluded: true, reason: "consumer_transactional_domain" };
  }

  return { excluded: false };
}

export function classifyJobEmail(
  subject: string,
  bodyText: string,
  fromAddr: string,
  fromName = ""
): EmailClassificationResult {
  const lowerAddr = (fromAddr || "").toLowerCase().trim();
  const localPart = lowerAddr.split("@")[0] || "";
  const domain = extractDomain(lowerAddr);
  const bodyHead = (bodyText || "").slice(0, 1600);
  const combined = `${fromName || ""}\n${subject || ""}\n${bodyHead}`;

  // 1. Strict Negative Blocklist / Exclusion Gate (checked FIRST — overrides everything!)
  const envCheck = isExcludedEmailEnvelope(lowerAddr, fromName, subject);
  if (envCheck.excluded) {
    return {
      isJobRelated: false,
      excluded: true,
      exclusionReason: envCheck.reason,
      category: "application_update",
      hasGenuineInterviewSignal: false,
    };
  }

  if (NON_HR_PAYMENT_BILLING_RE.test(combined)) {
    return {
      isJobRelated: false,
      excluded: true,
      exclusionReason: "payment_billing",
      category: "application_update",
      hasGenuineInterviewSignal: false,
    };
  }

  if (NON_HR_SECURITY_OTP_RE.test(combined)) {
    return {
      isJobRelated: false,
      excluded: true,
      exclusionReason: "security_otp",
      category: "application_update",
      hasGenuineInterviewSignal: false,
    };
  }

  if (NON_HR_EDTECH_BOOTCAMP_RE.test(combined)) {
    return {
      isJobRelated: false,
      excluded: true,
      exclusionReason: "edtech_bootcamp",
      category: "application_update",
      hasGenuineInterviewSignal: false,
    };
  }

  if (NON_HR_JOB_BOARD_DIGEST_RE.test(combined)) {
    return {
      isJobRelated: false,
      excluded: true,
      exclusionReason: "job_board_digest",
      category: "application_update",
      hasGenuineInterviewSignal: false,
    };
  }

  if (
    NON_HR_MARKETING_PROMO_RE.test(combined) &&
    !GENUINE_INTERVIEW_RE.test(combined) &&
    !GENUINE_OFFER_RE.test(combined)
  ) {
    return {
      isJobRelated: false,
      excluded: true,
      exclusionReason: "marketing_promo",
      category: "application_update",
      hasGenuineInterviewSignal: false,
    };
  }

  // 2. Domain & Sender Role Signals
  const fromAts = domainMatchesList(domain, ATS_DOMAINS);
  const fromAssessmentPlatform = domainMatchesList(domain, ASSESSMENT_DOMAINS);
  const fromJobBoard = domainMatchesList(domain, JOB_BOARD_DOMAINS);
  const fromTransactionalDomain = domainMatchesList(domain, TRANSACTIONAL_CONSUMER_DOMAINS);
  const hrSender = EXPLICIT_HR_SENDER_LOCALPART_RE.test(localPart) || EXPLICIT_HR_SENDER_LOCALPART_RE.test(lowerAddr);

  // 3. Strict Positive Classification Signals
  const isOffer = GENUINE_OFFER_RE.test(combined);
  const hasMeetingLinkWithHiringContext =
    VIDEO_OR_SCHEDULING_LINK_RE.test(combined) && HIRING_CONTEXT_FOR_MEETING_RE.test(combined);
  const isInterview = GENUINE_INTERVIEW_RE.test(combined) || hasMeetingLinkWithHiringContext;
  const isAssessment =
    GENUINE_ASSESSMENT_RE.test(combined) ||
    (fromAssessmentPlatform && /\b(test|assessment|challenge|invite|invitation|link|complete|deadline)\b/i.test(combined));
  const isDirectHrReply = DIRECT_HR_REPLY_RE.test(combined);
  const isApplicationUpdate = APPLICATION_UPDATE_RE.test(combined);

  // For payment/commerce/consumer domains (Razorpay, Stripe, Amazon, Flipkart, etc.),
  // require explicit HR sender OR explicit offer/interview/assessment/direct HR reply
  if (fromTransactionalDomain && !hrSender && !isOffer && !isInterview && !isAssessment && !isDirectHrReply) {
    return {
      isJobRelated: false,
      excluded: true,
      exclusionReason: "consumer_transactional_domain",
      category: "application_update",
      hasGenuineInterviewSignal: false,
    };
  }

  // For job-board domains (Naukri, LinkedIn, Indeed, Internshala, Unstop, etc.),
  // NEVER auto-accept just because of the domain! Require genuine offer/interview/assessment/direct HR reply/application update.
  if (fromJobBoard) {
    if (isOffer) {
      return { isJobRelated: true, excluded: false, category: "offer", hasGenuineInterviewSignal: true };
    }
    if (isInterview) {
      return { isJobRelated: true, excluded: false, category: "interview", hasGenuineInterviewSignal: true };
    }
    if (isAssessment) {
      return { isJobRelated: true, excluded: false, category: "assessment", hasGenuineInterviewSignal: true };
    }
    if (isDirectHrReply) {
      return { isJobRelated: true, excluded: false, category: "hr_reply", hasGenuineInterviewSignal: false };
    }
    if (isApplicationUpdate) {
      return { isJobRelated: true, excluded: false, category: "application_update", hasGenuineInterviewSignal: false };
    }
    return {
      isJobRelated: false,
      excluded: true,
      exclusionReason: "job_board_non_actionable",
      category: "application_update",
      hasGenuineInterviewSignal: false,
    };
  }

  // 4. Priority-ordered Positive Classification for Employers, Direct Recruiters & ATS
  if (isOffer) {
    return { isJobRelated: true, excluded: false, category: "offer", hasGenuineInterviewSignal: true };
  }
  if (isInterview) {
    return { isJobRelated: true, excluded: false, category: "interview", hasGenuineInterviewSignal: true };
  }
  if (isAssessment) {
    return { isJobRelated: true, excluded: false, category: "assessment", hasGenuineInterviewSignal: true };
  }
  // Automated "thank you for applying" / "application received" / rejection notices often mention
  // "hiring team" or "recruiting team" in boilerplate — keep them as application_update unless
  // there is an explicit actionable recruiter shortlist/availability/CTC request!
  const hasActionableHrFollowup =
    /\b(shortlisted|share\s+your\s+(availability|updated\s+resume|resume|cv|current\s+ctc|expected\s+ctc)|expected\s+ctc|current\s+ctc|notice\s+period|discuss\s+(the|this)\s+(role|position|opportunity)|moving\s+forward\s+with\s+your\s+application|replied\s+to\s+your\s+application)\b/i.test(
      combined
    );
  if (
    isApplicationUpdate &&
    !hasActionableHrFollowup &&
    (fromAts || hrSender || /\b(application|role|position|candidate|applying)\b/i.test(subject))
  ) {
    return { isJobRelated: true, excluded: false, category: "application_update", hasGenuineInterviewSignal: false };
  }
  if (isDirectHrReply) {
    return { isJobRelated: true, excluded: false, category: "hr_reply", hasGenuineInterviewSignal: false };
  }
  if (fromAts && /\b(application|candidate|role|position|hiring|interview|offer|status)\b/i.test(combined)) {
    return { isJobRelated: true, excluded: false, category: "application_update", hasGenuineInterviewSignal: false };
  }
  if (
    hrSender &&
    /\b(application|candidate|resume|cv|shortlist|interview|role|position|opening|hiring|offer|ctc|availability|notice\s+period)\b/i.test(
      combined
    )
  ) {
    return { isJobRelated: true, excluded: false, category: "hr_reply", hasGenuineInterviewSignal: false };
  }

  return {
    isJobRelated: false,
    excluded: false,
    category: "application_update",
    hasGenuineInterviewSignal: false,
  };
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

export interface GmailCleanupSummary {
  removedMessages: number;
  removedApps: number;
  cleanedApps: number;
  reclassifiedMessages: number;
  changed: boolean;
}

/**
 * Self-healing cleanup for already-synced live users:
 * Purges false-positive non-HR gmail_messages (payment receipts, EdTech bootcamps,
 * job-board digests) and cleans up auto-created false-positive `applications` rows
 * created ONLY by Gmail sync — never touching manually logged or legitimate applications.
 */
export function cleanupFalsePositiveGmailData(studentId: number): GmailCleanupSummary {
  const db = getDb();
  let removedMessages = 0;
  let removedApps = 0;
  let cleanedApps = 0;
  let reclassifiedMessages = 0;

  try {
    const syncedMessages = db
      .prepare(
        `SELECT id, application_id, message_id, from_name, from_email, subject, snippet, body_text, category, source_type
         FROM gmail_messages
         WHERE student_id = ?
           AND source_type IN ('gmail_imap', 'gmail_oauth', 'gmail_web_sync')
           AND message_id NOT LIKE 'sim-gmail-%'`
      )
      .all(studentId) as Array<Record<string, unknown>>;

    const affectedAppIds = new Set<number>();

    for (const row of syncedMessages) {
      const msgDbId = Number(row.id);
      const appId = row.application_id ? Number(row.application_id) : null;
      const fromName = String(row.from_name || "");
      const fromEmail = String(row.from_email || "");
      const subject = String(row.subject || "");
      const bodyText = String(row.body_text || row.snippet || "");
      const currentCategory = String(row.category || "hr_reply");

      const classification = classifyJobEmail(subject, bodyText, fromEmail, fromName);

      if (classification.excluded || !classification.isJobRelated) {
        db.prepare("DELETE FROM gmail_messages WHERE id = ? AND student_id = ?").run(msgDbId, studentId);
        removedMessages++;
        if (appId) {
          affectedAppIds.add(appId);
        }
        continue;
      }

      // Re-classify previously over-promoted messages (e.g. generic update -> application_update)
      if (classification.category !== currentCategory) {
        db.prepare("UPDATE gmail_messages SET category = ? WHERE id = ? AND student_id = ?").run(
          classification.category,
          msgDbId,
          studentId
        );
        reclassifiedMessages++;
      }

      // If a legitimate hr_reply or application_update previously stamped "HR Screening" into interview_round, clear it
      if (
        appId &&
        (classification.category === "hr_reply" || classification.category === "application_update")
      ) {
        const res = db
          .prepare(
            `UPDATE applications
             SET interview_round = '',
                 status = CASE WHEN status = 'interview' AND meeting_link = '' THEN 'replied' ELSE status END,
                 updated_at = datetime('now')
             WHERE id = ? AND student_id = ?
               AND interview_round IN ('HR Screening', 'HR Screening Reply')
               AND meeting_link = ''
               AND status NOT IN ('offer', 'placed')`
          )
          .run(appId, studentId);
        if (Number(res.changes || 0) > 0) {
          cleanedApps++;
        }
      }
    }

    // Reconcile applications linked to purged false-positive messages
    for (const appId of affectedAppIds) {
      const remainingMsg = db
        .prepare("SELECT id FROM gmail_messages WHERE student_id = ? AND application_id = ? LIMIT 1")
        .get(studentId, appId);
      if (remainingMsg) continue;

      const appRow = db
        .prepare(
          `SELECT id, channel, delivery_note, status, interview_round
           FROM applications
           WHERE id = ? AND student_id = ?`
        )
        .get(appId, studentId) as Record<string, unknown> | undefined;
      if (!appRow) continue;

      const channel = String(appRow.channel || "");
      const deliveryNote = String(appRow.delivery_note || "");
      const status = String(appRow.status || "");

      // Auto-created purely by Gmail sync (whether local or restored from serverless overlay) -> safe to delete completely
      if (
        channel === "gmail_sync" &&
        !/logged in hr replies/i.test(deliveryNote)
      ) {
        db.prepare("DELETE FROM applications WHERE id = ? AND student_id = ?").run(appId, studentId);
        removedApps++;
      } else if (status !== "placed" && status !== "offer") {
        // Legitimate student application that was falsely tagged by a noise email -> revert false reply fields
        const res = db
          .prepare(
            `UPDATE applications
             SET hr_replied = 0,
                 status = CASE WHEN status IN ('replied', 'interview') THEN 'submitted' ELSE status END,
                 interview_round = CASE WHEN interview_round IN ('HR Screening', 'HR Screening Reply', 'Interview Scheduled', 'HR / Technical Interview') THEN '' ELSE interview_round END,
                 reply_summary = '',
                 reply_received_at = '',
                 updated_at = datetime('now')
             WHERE id = ? AND student_id = ?`
          )
          .run(appId, studentId);
        if (Number(res.changes || 0) > 0) {
          cleanedApps++;
        }
      }
    }

    // Also sweep ALL orphaned or invalid auto-synced Gmail applications (regardless of delivery_note,
    // including rows restored from serverless cookie/vault overlays where delivery_note may be empty)
    const autoApps = db
      .prepare(
        `SELECT a.id, a.company, a.role_title, a.recipient_email, a.reply_summary, a.status, a.hr_replied, a.delivery_note
         FROM applications a
         WHERE a.student_id = ?
           AND a.channel = 'gmail_sync'
           AND COALESCE(a.delivery_note, '') NOT LIKE '%Logged in HR Replies%'`
      )
      .all(studentId) as Array<Record<string, unknown>>;

    for (const app of autoApps) {
      const status = String(app.status || "").toLowerCase();
      const hrReplied = Number(app.hr_replied || 0);
      const check = classifyJobEmail(
        String(app.role_title || ""),
        String(app.reply_summary || ""),
        String(app.recipient_email || ""),
        String(app.company || "")
      );
      const isQueuedOrUnreplied = status === "queued" || (hrReplied === 0 && !["offer", "placed", "interview"].includes(status));
      if (isQueuedOrUnreplied || check.excluded || !check.isJobRelated) {
        db.prepare("DELETE FROM applications WHERE id = ? AND student_id = ?").run(
          Number(app.id),
          studentId
        );
        removedApps++;
      }
    }
  } catch {
    // Non-fatal safeguard
  }

  return {
    removedMessages,
    removedApps,
    cleanedApps,
    reclassifiedMessages,
    changed: removedMessages > 0 || removedApps > 0 || cleanedApps > 0 || reclassifiedMessages > 0,
  };
}

export function listStudentInboxMessages(studentId: number): InboxMessageRecord[] {
  cleanupFalsePositiveGmailData(studentId);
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

  // 1. Strict Negative Exclusion & HR Relevance Classification FIRST —
  // Matching a company in hr_contacts or applications MUST NEVER override payment/receipt/edtech/digest exclusions!
  const classification = classifyJobEmail(subject, bodyText, fromAddr, fromName);
  if (classification.excluded) {
    return { saved: false, newReply: false, interviewDetected: false };
  }

  // 2. Match against ALL 830+ (up to 5,000) student applications using brand-root + role overlap
  let matchApp = findBestMatchingApplication(apps, {
    fromAddr,
    fromDomain,
    fromName,
    subject,
    bodyText,
  });

  // 3. Check if sender matches an HR contact in our 182+ HR database
  const matchedHr = hrContacts.find(
    (h) =>
      (fromAddr && h.email === fromAddr) ||
      (h.domain && !GENERIC_DOMAINS.has(h.domain) && h.domain === fromDomain) ||
      (h.brandRoot.length >= 3 &&
        normalizeCompanyBrandRoot(fromName) === h.brandRoot)
  );

  // 4. Positive HR relevance gate:
  // If classifyJobEmail did not detect genuine job/HR signals, only allow if it's a direct reply
  // to an applied company or exact HR contact email with recruiting/application context.
  if (!classification.isJobRelated) {
    const isDirectReplyToTracked =
      Boolean(matchApp || (matchedHr && matchedHr.email === fromAddr)) &&
      (/^re:\s*/i.test(subject) || EXPLICIT_HR_SENDER_LOCALPART_RE.test(fromAddr)) &&
      /\b(application|role|position|resume|cv|candidate|hiring|interview|shortlist|opportunity|call|connect|team)\b/i.test(
        `${subject}\n${bodyText.slice(0, 900)}`
      );
    if (!isDirectReplyToTracked) {
      return { saved: false, newReply: false, interviewDetected: false };
    }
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

  // 5. Auto-create application row in Tracker ONLY for high-confidence offer/interview/assessment
  //    when no tracked application exists — NEVER inflate TOTAL TRACKED / APPLIED from generic or unapplied emails!
  if (!matchApp && ["offer", "interview", "assessment"].includes(category)) {
    const autoStatus =
      category === "offer"
        ? "offer"
        : "interview";
    const autoRound =
      category === "offer"
        ? "Offer / Selected"
        : category === "assessment"
          ? "Online Assessment"
          : "HR / Technical Interview";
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

    // STRICT GATE: Only stamp interview_round when genuine offer/assessment/interview is detected
    const nextRound =
      category === "offer"
        ? "Offer / Placed"
        : category === "assessment"
          ? "Online Assessment"
          : category === "interview"
            ? "Interview Scheduled"
            : "";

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

  // Always self-heal any previously synced false-positive non-HR rows first
  cleanupFalsePositiveGmailData(studentId);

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
          // Immediately reject non-HR noise (payments, receipts, EdTech bootcamps, job-board digests)
          if (isExcludedEmailEnvelope(fromAddr, fromName, subject).excluded) {
            return 0;
          }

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
            if (appDomain && !GENERIC_DOMAINS.has(appDomain) && fromDomain === appDomain) {
              score += 80;
              break;
            }
            if (app.brandRoot && app.brandRoot.length >= 3 && fullHaystack.includes(app.brandRoot)) {
              score += 60;
              break;
            }
            if (app.compactBrand && app.compactBrand.length >= 4 && fullHaystack.includes(app.compactBrand)) {
              score += 50;
              break;
            }
          }

          for (const hr of hrContacts) {
            if (hr.email && fromLower === hr.email) {
              score += 70;
              break;
            }
            if (hr.domain && !GENERIC_DOMAINS.has(hr.domain) && fromDomain === hr.domain) {
              score += 50;
              break;
            }
          }

          if (domainMatchesList(fromDomain, ATS_DOMAINS) || domainMatchesList(fromDomain, ASSESSMENT_DOMAINS)) {
            score += 45;
          } else if (
            domainMatchesList(fromDomain, JOB_BOARD_DOMAINS) &&
            /\b(interview|offer|shortlist|assessment|recruiter|replied|message|selected|hiring)\b/i.test(subjLower)
          ) {
            score += 25;
          }

          if (/\b(interview|offer letter|selected|shortlist|hiring manager)\b/i.test(fullHaystack)) {
            score += 50;
          } else if (/\b(assessment|coding challenge|test link|hackerrank|codesignal|codility)\b/i.test(fullHaystack)) {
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
