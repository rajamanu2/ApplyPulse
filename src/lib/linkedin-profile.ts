import fs from "node:fs";
import { getDb } from "./db";
import {
  computeYearsFromDateLines,
  extractEducationItemsFromLines,
  extractSkillsFromText,
  extractStructuredFieldsFromResume,
  extractTextFromBuffer,
  inferRolesFromSkills,
  isCorruptedFieldValue,
  isCorruptedResumeText,
  isSectionHeadingLike,
  isValidCompanyName,
  isValidJobTitle,
  normalizeAndDedupeSkills,
} from "./resume-parser";

export interface LinkedInExperienceItem {
  title: string;
  company: string;
  duration: string;
  location: string;
  highlights: string[];
}

export interface LinkedInEducationItem {
  degree: string;
  school: string;
  year: string;
}

export interface LinkedInCertificationItem {
  name: string;
  issuer: string;
  credentialId?: string;
  date?: string;
}

export interface LinkedInProfileRecord {
  synced: boolean;
  handle: string;
  publicUrl: string;
  fullName: string;
  headline: string;
  totalExperience: string;
  location: string;
  about: string;
  avatarUrl: string;
  openToWork: boolean;
  openToRoles: string[];
  connectionsBadge: string;
  experience: LinkedInExperienceItem[];
  education: LinkedInEducationItem[];
  certifications: LinkedInCertificationItem[];
  topSkills: string[];
  trailheadOrPortfolioUrl: string;
  syncMethod: string;
  syncedAt: string;
}

export const EMPTY_LINKEDIN_PROFILE: LinkedInProfileRecord = {
  synced: false,
  handle: "",
  publicUrl: "",
  fullName: "",
  headline: "",
  totalExperience: "",
  location: "",
  about: "",
  avatarUrl: "",
  openToWork: true,
  openToRoles: [],
  connectionsBadge: "Open to Placement & Recruiter Outreach",
  experience: [],
  education: [],
  certifications: [],
  topSkills: [],
  trailheadOrPortfolioUrl: "",
  syncMethod: "",
  syncedAt: "",
};

const LEGACY_SYNTHETIC_COMPANY_RE =
  /CR Infotech|Cerebraix|RN Placement & Technical Cohort|RN Digital Engineering Cohort|RN Placement & Cloud Center/i;

function isLegacySyntheticCompany(company: string): boolean {
  return Boolean(company && LEGACY_SYNTHETIC_COMPANY_RE.test(company));
}

export function sanitizeLinkedInUrl(rawUrl: string): { publicUrl: string; handle: string } {
  let cleaned = (rawUrl || "").trim();
  if (!cleaned) return { publicUrl: "", handle: "" };

  cleaned = cleaned.replace(/https?:\/\/(?:www\.)?naukri\.com\/mnjuser\/profile/gi, "");
  cleaned = cleaned.replace(/https?:\/\/(?:www\.)?(?:naukri|indeed|github)\.com\/[^\s/?#]*/gi, "");

  const slugMatch = cleaned.match(/linkedin\.com\/in\/([A-Za-z0-9_-]+)/i);
  if (slugMatch?.[1]) {
    const handle = slugMatch[1].replace(/\/+$/, "");
    return {
      publicUrl: `https://www.linkedin.com/in/${handle}`,
      handle,
    };
  }

  if (/^[A-Za-z0-9][A-Za-z0-9_-]{2,60}$/.test(cleaned) && !cleaned.includes(".")) {
    return {
      publicUrl: `https://www.linkedin.com/in/${cleaned}`,
      handle: cleaned,
    };
  }

  const normalized = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  return { publicUrl: normalized, handle: "" };
}

export function humanizeLinkedInHandle(handle: string): string {
  if (!handle) return "";
  const withoutTrailingHash = handle.replace(/-[0-9a-f]{6,12}$/i, "").replace(/-\d{3,10}$/, "");
  return withoutTrailingHash
    .split(/[-_]+/)
    .filter((w) => w.length > 0 && !/^\d+$/.test(w))
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

const IDENTITY_STOPWORDS = new Set([
  "student",
  "user",
  "profile",
  "india",
  "resume",
  "curriculum",
  "vitae",
  "engineer",
  "developer",
  "admin",
  "salesforce",
  "software",
  "working",
  "passout",
]);

function extractIdentityNameTokens(nameStr: string): string[] {
  return (nameStr || "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((t) => t.length >= 3 && !IDENTITY_STOPWORDS.has(t));
}

/**
 * Strict identity guard preventing cross-user resume contamination (e.g. `PUVVALA LIKHITA`
 * resume text leaking onto `Aarav Sharma` or `Gathala Raja Manohar`).
 */
export function doesResumeMatchStudentIdentity(
  resumeText: string,
  studentName: string,
  studentEmail: string,
  linkedinHandle = ""
): boolean {
  if (!resumeText || resumeText.trim().length < 30) return false;

  const headerSlice = resumeText.slice(0, 1000).toLowerCase();
  const emailMatch = headerSlice.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  const cleanStudentEmail = (studentEmail || "").trim().toLowerCase();

  // Exact email match confirms identity
  if (emailMatch && cleanStudentEmail && emailMatch[0].toLowerCase() === cleanStudentEmail) {
    return true;
  }

  // Mismatched explicit email in resume header rejects foreign resume immediately
  if (emailMatch && cleanStudentEmail && emailMatch[0].toLowerCase() !== cleanStudentEmail) {
    return false;
  }

  const studentTokens = extractIdentityNameTokens(
    `${studentName} ${humanizeLinkedInHandle(linkedinHandle)}`
  );

  const structured = extractStructuredFieldsFromResume(resumeText);
  const resumeHeaderTokens = extractIdentityNameTokens(structured.fullName);

  // If the resume starts with an explicit person name header (e.g. "PUVVALA LIKHITA")
  // that shares ZERO name tokens (>=3 chars) with studentName, reject it!
  if (resumeHeaderTokens.length > 0 && studentTokens.length > 0) {
    const shared = resumeHeaderTokens.some((rt) =>
      studentTokens.some((st) => rt === st || (rt.length >= 4 && st.length >= 4 && (rt.includes(st) || st.includes(rt))))
    );
    if (!shared) {
      return false;
    }
    return true;
  }

  if (studentTokens.length > 0) {
    return studentTokens.some((tk) => headerSlice.includes(tk));
  }

  return true;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#x2F;/gi, "/")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaContent(html: string, attr: string, name: string): string {
  const re1 = new RegExp(
    `<meta[^>]+${attr}=["']${name}["'][^>]+content=["']([^"']+)["']`,
    "i"
  );
  const re2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${name}["']`,
    "i"
  );
  return decodeHtmlEntities(html.match(re1)?.[1] || html.match(re2)?.[1] || "");
}

async function tryFetchPublicLinkedInMeta(publicUrl: string): Promise<{
  title?: string;
  description?: string;
  image?: string;
  headline?: string;
}> {
  if (!publicUrl) return {};
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(publicUrl, {
      method: "GET",
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return {};
    const html = (await res.text()).slice(0, 120000);
    if (/authwall|login-submit|ua-challenge|checkpoint\/challenge/i.test(html)) return {};

    const ogTitle =
      extractMetaContent(html, "property", "og:title") ||
      decodeHtmlEntities(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || "");
    const ogDesc =
      extractMetaContent(html, "property", "og:description") ||
      extractMetaContent(html, "name", "description");
    const ogImg = extractMetaContent(html, "property", "og:image");

    let headline = "";
    if (ogTitle.includes(" - ")) {
      headline = ogTitle
        .replace(/\s*\|\s*LinkedIn.*$/i, "")
        .split(" - ")
        .slice(1)
        .join(" · ")
        .trim();
    }

    return {
      title: ogTitle.replace(/\s*\|\s*LinkedIn.*$/i, "").split(" - ")[0]?.trim(),
      description: ogDesc.trim(),
      image: ogImg && !ogImg.includes("static.licdn.com/scds") ? ogImg.trim() : "",
      headline,
    };
  } catch {
    return {};
  }
}

function formatGradYearClean(rawGrad: string): string {
  const trimmed = (rawGrad || "").trim();
  const isoMatch = trimmed.match(/^((?:19|20)\d{2})-(0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?$/);
  if (isoMatch) {
    const months = [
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
    const mIdx = parseInt(isoMatch[2], 10) - 1;
    return `${months[mIdx] || isoMatch[2]} ${isoMatch[1]}`;
  }
  return trimmed;
}

function inferCertIssuer(certName: string): string {
  if (/salesforce|agentforce|trailhead/i.test(certName)) return "Salesforce";
  if (/aws|amazon/i.test(certName)) return "Amazon Web Services";
  if (/microsoft|azure|power\s*bi/i.test(certName)) return "Microsoft";
  if (/google|gcp|tensorflow/i.test(certName)) return "Google";
  if (/oracle|java/i.test(certName)) return "Oracle";
  if (/meta|react/i.test(certName)) return "Meta";
  if (/cisco|ccna/i.test(certName)) return "Cisco";
  if (/scrum|csm|pmp/i.test(certName)) return "Scrum Alliance / PMI";
  return "Certification Authority";
}

const LOCATION_LINE_RE =
  /\b(visakhapatnam|hyderabad|bangalore|bengaluru|chennai|pune|mumbai|delhi|noida|gurugram|kolkata|ahmedabad|jaipur|kochi|trivandrum|coimbatore|indore|bhubaneswar|andhra pradesh|telangana|karnataka|tamil nadu|maharashtra|india|paderu|araku|remote|hybrid|on-site|united states|usa|uk|canada|singapore|dubai|uae)\b/i;

function isLikelyLocationLine(ln: string): boolean {
  if (!ln || ln.length < 2 || ln.length > 65) return false;
  if (/[.!?]$/.test(ln) || /@|https?:\/\//i.test(ln)) return false;
  if (
    /^(developed|built|designed|implemented|led|managed|created|worked|responsible|architected|collaborated|automated|owned|executed|show all|skills:)/i.test(
      ln
    )
  ) {
    return false;
  }
  return LOCATION_LINE_RE.test(ln) || /^[A-Z][A-Za-z\s.-]+,\s*[A-Z][A-Za-z\s.-]+/.test(ln);
}

const ORG_SUFFIX_OR_PROGRAM_RE =
  /\b(solutions|technologies|systems|services|infotech|softech|labs|inc|ltd|pvt|llc|corp|experts|group|ventures|consulting|studios|digital|global|networks|google\s+developer\s+experts)\b/i;

function isLikelyCompanyOrgName(ln: string): boolean {
  return Boolean(ln && ORG_SUFFIX_OR_PROGRAM_RE.test(ln));
}

function isNonCompanyOrTitleLine(ln: string): boolean {
  if (!ln || ln.length < 2) return true;
  if (isSectionHeadingLike(ln) || !isValidCompanyName(ln)) return true;
  if (
    /^(full-time|part-time|internship|contract|freelance|self-employed)\s*·/i.test(ln) ||
    /^\d+\s+(?:yrs?|years?)(?:\s+\d+\s+(?:mos?|months?))?$/i.test(ln) ||
    /^(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\s*(?:[-–—]|\bto\b)/i.test(
      ln
    ) ||
    isLikelyLocationLine(ln) ||
    /^(developed|built|designed|implemented|led|managed|created|worked|responsible|architected|collaborated|automated|owned|executed|show all|skills:|client:)/i.test(
      ln
    ) ||
    /[.!?]$/.test(ln)
  ) {
    return true;
  }
  return false;
}

function parseRichSectionsFromProfileText(
  text: string,
  fallbackGradYear: string
): {
  headline: string;
  location: string;
  about: string;
  experience: LinkedInExperienceItem[];
  education: LinkedInEducationItem[];
  certifications: LinkedInCertificationItem[];
} {
  if (!text || !text.trim()) {
    return {
      headline: "",
      location: "",
      about: "",
      experience: [],
      education: [],
      certifications: [],
    };
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[•▪◦\-*]\s*/, "").replace(/\s+/g, " ").trim())
    .filter(
      (l) =>
        l.length > 1 &&
        !/^\|\s*\d+$/.test(l) &&
        !/\|\s*\d+$/.test(l) &&
        !/^Page\s+\d+\s+of\s+\d+$/i.test(l)
    );

  let headline = "";
  let location = "";
  const aboutBullets: string[] = [];
  const experience: LinkedInExperienceItem[] = [];
  const education: LinkedInEducationItem[] = [];
  const certifications: LinkedInCertificationItem[] = [];
  const seenCertNames = new Set<string>();

  const roleWordRe =
    /\b(developer|engineer|admin|administrator|analyst|consultant|scientist|intern|trainee|lead|specialist|associate|manager|architect|designer|tester|sdet|sde|devops|sre|scrum\s+master|expert|mentor)\b/i;

  // Scan top header (skipping LinkedIn PDF sidebar sections like Contact, Top Skills, Certifications)
  let inSidebar = false;
  for (const ln of lines.slice(0, 45)) {
    const normTop = ln
      .replace(/\([^)]*\)/g, "")
      .replace(/[:\-–—|]+$/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

    if (
      /^(contact|top\s+skills|skills|technical\s+skills|certifications?|licenses?\s*(?:&|and)\s*certifications?|languages|honors?\s*(?:&|and|-)\s*awards?|publications?)$/.test(
        normTop
      )
    ) {
      inSidebar = true;
      continue;
    }
    if (
      /^(professional\s+summary|summary|about|experience|work\s+experience|professional\s+experience|education)$/.test(
        normTop
      )
    ) {
      if (normTop === "experience" || normTop === "education") break;
      inSidebar = false;
      continue;
    }

    if (inSidebar) {
      // Main column in LinkedIn PDF often starts with Name + Headline ("Role | Certs...")
      if (
        !headline &&
        ln.includes("|") &&
        ln.length >= 16 &&
        ln.length <= 150 &&
        !/gmail\.com|@|https?:\/\/|^\+?\d/i.test(ln) &&
        roleWordRe.test(ln)
      ) {
        headline = ln;
        inSidebar = false;
      }
      continue;
    }

    if (
      !headline &&
      ln.length >= 16 &&
      ln.length <= 150 &&
      !/\|\s*\d*$/.test(ln) &&
      !/gmail\.com|@|https?:\/\/|^\+?\d|^(?:professional\s+)?summary$|^experience$|^education$/i.test(ln) &&
      /\b(developer|engineer|administrator|admin|analyst|architect|specialist|consultant|scientist|graduate|trainee|intern|manager|lead|associate|b\.?tech)\b/i.test(
        ln
      )
    ) {
      headline = ln;
      continue;
    }
    if (
      !location &&
      LOCATION_LINE_RE.test(ln) &&
      ln.length <= 85 &&
      !ln.includes("@")
    ) {
      location = ln;
    }
  }

  let section:
    | "top"
    | "summary"
    | "experience"
    | "projects"
    | "education"
    | "certifications"
    | "skills" = "top";
  let currentExp: LinkedInExperienceItem | null = null;
  let groupedCompany = "";
  const eduSectionLines: string[] = [];

  const pushCert = (rawName: string, credentialId?: string, dateStr?: string) => {
    const clean = rawName
      .split(/\s*-\s*Credential ID|\s*-\s*Issued|\s*-\s*sforce|\s*\|\s*Issued/i)[0]
      .replace(/\s+/g, " ")
      .trim();
    if (clean.length < 6 || clean.length > 130) return;
    const key = clean.toLowerCase();
    if (seenCertNames.has(key) || certifications.length >= 10) return;
    seenCertNames.add(key);
    certifications.push({
      name: clean,
      issuer: inferCertIssuer(clean),
      credentialId,
      date: dateStr,
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const normHeading = ln
      .replace(/\([^)]*\)/g, "")
      .replace(/[:\-–—|]+$/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

    if (
      ln.length <= 65 &&
      /^(professional\s+summary|summary|about|profile\s+summary|career\s+objective|objective)$/.test(
        normHeading
      )
    ) {
      if (currentExp) {
        experience.push(currentExp);
        currentExp = null;
      }
      section = "summary";
      continue;
    }
    if (
      ln.length <= 65 &&
      /^(professional\s+experience|work\s+experience|relevant\s+experience|experience\s+summary|experience|employment\s+history|work\s+history|career\s+history|employment|internship\s+experience|internships?)$/.test(
        normHeading
      )
    ) {
      if (currentExp) {
        experience.push(currentExp);
        currentExp = null;
      }
      section = "experience";
      continue;
    }
    if (
      ln.length <= 65 &&
      /^(projects?|academic\s+projects?|key\s+projects?|capstone\s+projects?|selected\s+projects?)$/.test(
        normHeading
      )
    ) {
      if (currentExp) {
        experience.push(currentExp);
        currentExp = null;
      }
      section = "projects";
      continue;
    }
    if (
      ln.length <= 65 &&
      /^(education|academic\s+background|academics|educational\s+qualifications?|academic\s+qualifications?|education\s*(?:&|and)\s*qualifications?|qualifications|academic\s+profile|scholastic\s+record)$/.test(
        normHeading
      )
    ) {
      if (currentExp) {
        experience.push(currentExp);
        currentExp = null;
      }
      section = "education";
      continue;
    }
    if (
      ln.length <= 65 &&
      /^(certifications?|licenses?\s*(?:&|and)\s*certifications?|credentials?)$/.test(normHeading)
    ) {
      if (currentExp) {
        experience.push(currentExp);
        currentExp = null;
      }
      section = "certifications";
      continue;
    }
    if (
      ln.length <= 65 &&
      /^(technical\s+skills|skills|top\s+skills|core\s+skills|key\s+skills|skills\s*(?:&|and)\s*tools|core\s+competencies|declaration|honors?\s*(?:&|and|-)\s*awards?|publications?|volunteering|languages|contact)$/.test(
        normHeading
      )
    ) {
      if (currentExp) {
        experience.push(currentExp);
        currentExp = null;
      }
      groupedCompany = "";
      section = "skills";
      continue;
    }

    if (section === "summary") {
      if (ln.length > 25 && aboutBullets.length < 5 && !/^show all/i.test(ln)) {
        aboutBullets.push(ln);
      }
      continue;
    }

    if (section === "education") {
      eduSectionLines.push(ln);
      continue;
    }

    if (section === "certifications") {
      if (
        ln.length >= 6 &&
        ln.length <= 180 &&
        !/^(i declare|place & date|credential id:|issued\s|sforce\.co|https?:\/\/|show credential|show all)/i.test(
          ln
        ) &&
        /\b(certified|certification|specialist|associate|administrator|developer|architect|certificate|practitioner|ranger|professional|aws|azure|google|salesforce|oracle|cisco|scrum|meta|coursera|udemy|nptel)\b/i.test(
          ln
        )
      ) {
        const credMatch = ln.match(/Credential ID[:\s]+([A-Za-z0-9_-]+)/i);
        const issuedMatch = ln.match(/Issued\s+([A-Za-z]+\s+\d{1,2},?\s+\d{4}|[A-Za-z]+\s+\d{4}|\d{4})/i);
        const nextLine = lines[i + 1] || "";
        const nextIssued = nextLine.match(/Issued\s+([A-Za-z]+\s+\d{4}|\d{4})/i);
        pushCert(ln, credMatch?.[1], issuedMatch?.[1] || nextIssued?.[1]);
      }
      continue;
    }

    if (section === "experience") {
      // Track grouped multi-role company header (e.g. "ATBOD" followed by "Full-time · 2 yrs 3 mos" or "2 yrs 3 mos")
      const nextLine = lines[i + 1] || "";
      if (
        !isNonCompanyOrTitleLine(ln) &&
        ln.length <= 65 &&
        (/^(full-time|part-time|internship|contract|freelance|self-employed)\s*·\s*\d+/i.test(nextLine) ||
          /^\d+\s+(?:yrs?|years?)(?:\s+\d+\s+(?:mos?|months?))?$/i.test(nextLine))
      ) {
        groupedCompany = ln;
        continue;
      }

      // Pattern 1: "Role Title | Company Name" or "Role Title — Company Name (2024 – Present)" or "Company - Role"
      const roleSepCompany = ln.match(
        /^([A-Za-z][A-Za-z0-9 /&,.+#()-]{3,65}?)\s+(?:\||—|–|-|\bat\b)\s+([A-Z][A-Za-z0-9 &.,'()-]{2,70})$/
      );
      if (
        roleSepCompany &&
        !/^company\s*\|\s*client/i.test(ln) &&
        roleWordRe.test(`${roleSepCompany[1]} ${roleSepCompany[2]}`)
      ) {
        if (currentExp) experience.push(currentExp);
        groupedCompany = "";
        const rawLeft = roleSepCompany[1].trim();
        const rawRight = roleSepCompany[2].trim();
        const inlineDur = rawRight.match(/\(([^)]*(?:19|20)\d{2}[^)]*)\)$/);
        const cleanRight = rawRight.replace(/\s*\([^)]*(?:19|20)\d{2}[^)]*\)\s*$/, "").trim();
        const nextLn = lines[i + 1] || "";
        const durMatch =
          inlineDur?.[1] ||
          nextLn.match(
            /\b(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\s*(?:[-–—]|\bto\b)\s*(?:Present|Current|Now|Ongoing|Till\s*Date|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19|20)\d{2})/i
          )?.[0];
        const leftIsRole = roleWordRe.test(rawLeft) && !isLikelyCompanyOrgName(rawLeft);
        const candTitle = leftIsRole ? rawLeft : cleanRight;
        const candCompany = leftIsRole ? cleanRight : rawLeft;
        if (isValidJobTitle(candTitle) && isValidCompanyName(candCompany)) {
          currentExp = {
            title: candTitle,
            company: candCompany,
            duration: durMatch || "Full-time",
            location: location || "India",
            highlights: [],
          };
        }
        continue;
      }

      // Pattern 2: LinkedIn web page copy: "Company Name · Full-time" (or Internship / Contract)
      const linkedInWebCompany = ln.match(
        /^([A-Za-z0-9 &.,'()-]{2,60})\s*·\s*(Full-time|Part-time|Internship|Contract|Freelance|Self-employed)/i
      );
      if (linkedInWebCompany && i >= 1) {
        const compCand = linkedInWebCompany[1].trim();
        const titleCand = (lines[i - 1] || "Software Engineer").slice(0, 70);
        if (isValidCompanyName(compCand) && isValidJobTitle(titleCand)) {
          if (currentExp) experience.push(currentExp);
          groupedCompany = "";
          const nextDur = lines[i + 1] || "";
          const locCand = lines[i + 2] || "";
          currentExp = {
            title: titleCand,
            company: compCand,
            duration: nextDur.split("·")[0]?.trim() || linkedInWebCompany[2],
            location: isLikelyLocationLine(locCand) ? locCand.slice(0, 60) : location || "India",
            highlights: [],
          };
        }
        continue;
      }

      // Pattern 3: LinkedIn PDF / multi-line style date range line (handles 1st, 2nd, 3rd... jobs!)
      const dateRangeOnly = ln.match(
        /^((?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\s*(?:[-–—]|\bto\b)\s*(?:Present|Current|Now|Ongoing|Till\s*Date|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19|20)\d{2}))/i
      );
      if (dateRangeOnly && i >= 2) {
        // Avoid duplicating if the previous line already set this duration on currentExp
        if (currentExp && currentExp.duration === dateRangeOnly[1]) {
          continue;
        }
        const cand1 = lines[i - 2].slice(0, 70);
        const cand2 = lines[i - 1].slice(0, 70);
        let resolvedTitle = cand1;
        let resolvedCompany = cand2;

        const cand1IsOrg = isLikelyCompanyOrgName(cand1);
        const cand2IsOrg = isLikelyCompanyOrgName(cand2);
        const cand1IsRole = roleWordRe.test(cand1) && !cand1IsOrg;
        const cand2IsRole = roleWordRe.test(cand2) && !cand2IsOrg;

        if (groupedCompany && isNonCompanyOrTitleLine(cand1)) {
          resolvedCompany = groupedCompany;
          resolvedTitle = cand2;
        } else if (cand1IsOrg && !cand2IsOrg && !isNonCompanyOrTitleLine(cand1)) {
          // Org name (e.g. "Google Developer Experts") on lines[i - 2], role (e.g. "Community Mentor") on lines[i - 1]
          resolvedCompany = cand1;
          resolvedTitle = cand2;
        } else if (cand2IsRole && !cand1IsRole && !isNonCompanyOrTitleLine(cand1)) {
          // LinkedIn PDF order: Company on lines[i - 2], Title on lines[i - 1], Date on lines[i]
          resolvedCompany = cand1;
          resolvedTitle = cand2;
        } else if (cand1IsRole && !cand2IsRole && !isNonCompanyOrTitleLine(cand2)) {
          // Resume order: Title on lines[i - 2], Company on lines[i - 1], Date on lines[i]
          resolvedTitle = cand1;
          resolvedCompany = cand2;
        } else if (isNonCompanyOrTitleLine(cand1) && !isNonCompanyOrTitleLine(cand2)) {
          // Only one valid line above date (e.g. "Google Developer Experts")
          resolvedCompany = cand2;
          resolvedTitle = cand2;
        }

        if (isValidJobTitle(resolvedTitle) && isValidCompanyName(resolvedCompany)) {
          if (currentExp) experience.push(currentExp);
          const locCand = lines[i + 1] || "";
          currentExp = {
            title: resolvedTitle,
            company: resolvedCompany,
            duration: dateRangeOnly[1],
            location: isLikelyLocationLine(locCand) ? locCand.slice(0, 60) : location || "India",
            highlights: [],
          };
        }
        continue;
      }

      if (
        currentExp &&
        ln.length > 28 &&
        currentExp.highlights.length < 4 &&
        !/^(client:|show all|skills:)/i.test(ln)
      ) {
        currentExp.highlights.push(ln);
      }
    }
  }

  if (currentExp) {
    experience.push(currentExp);
  }

  const parsedEduItems = extractEducationItemsFromLines(lines, eduSectionLines);
  for (const item of parsedEduItems) {
    education.push({
      degree: item.degree,
      school: item.school || "University / Institute",
      year: item.year || formatGradYearClean(fallbackGradYear) || "",
    });
  }

  // Scan whole text for explicit industry certifications (e.g. "AWS Certified Cloud Practitioner")
  // if the resume listed them inline without a separate "Certifications" heading
  if (certifications.length === 0) {
    for (const ln of lines) {
      if (
        ln.length >= 10 &&
        ln.length <= 115 &&
        /\b(aws\s+certified|microsoft\s+certified|google\s+cloud\s+certified|salesforce\s+certified|oracle\s+certified|cisco\s+certified)\b/i.test(
          ln
        ) &&
        !/^(summary|about|i\s+am|working|experienced|developed|built)/i.test(ln)
      ) {
        pushCert(ln);
      }
    }
  }

  return {
    headline,
    location,
    about: aboutBullets.join(" "),
    experience: experience.slice(0, 12),
    education: education.slice(0, 6),
    certifications: certifications.slice(0, 10),
  };
}

export function parseStoredLinkedInProfile(raw: unknown): LinkedInProfileRecord {
  if (typeof raw !== "string" || !raw.trim() || raw.trim() === "{}") {
    return { ...EMPTY_LINKEDIN_PROFILE };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<LinkedInProfileRecord>;
    return {
      ...EMPTY_LINKEDIN_PROFILE,
      ...parsed,
      experience: Array.isArray(parsed.experience) ? parsed.experience : [],
      education: Array.isArray(parsed.education) ? parsed.education : [],
      certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
      topSkills: Array.isArray(parsed.topSkills) ? parsed.topSkills : [],
      openToRoles: Array.isArray(parsed.openToRoles) ? parsed.openToRoles : [],
    };
  } catch {
    return { ...EMPTY_LINKEDIN_PROFILE };
  }
}

function parseSafeJsonArray(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function isInvalidStoredCompany(company: string): boolean {
  const clean = (company || "").trim();
  if (!clean) return false;
  return isLegacySyntheticCompany(clean) || !isValidCompanyName(clean);
}

function isInvalidStoredTitle(title: string): boolean {
  const clean = (title || "").trim();
  if (!clean) return false;
  return !isValidJobTitle(clean);
}

function buildExplicitProfileExperience(row: Record<string, unknown>, projectsFromResume: string[]): LinkedInExperienceItem[] {
  const out: LinkedInExperienceItem[] = [];
  const rawCompany = String(row.current_company || "").trim();
  const rawDesignation = String(row.current_designation || "").trim();
  const currentCompany = isInvalidStoredCompany(rawCompany) ? "" : rawCompany;
  const currentDesignation =
    isInvalidStoredCompany(rawCompany) || isInvalidStoredTitle(rawDesignation)
      ? ""
      : rawDesignation;
  const yearsOfExp = String(row.years_of_experience || "").trim();
  const internshipSummary = String(row.internship_summary || "").trim();
  const storedProjects = parseSafeJsonArray(row.academic_projects_json);
  const allProjects = projectsFromResume.length > 0 ? projectsFromResume : storedProjects;

  if (currentCompany || currentDesignation) {
    out.push({
      title: currentDesignation || "Software Engineer",
      company: currentCompany || "Enterprise Engineering",
      duration: yearsOfExp ? `${yearsOfExp} · Full-time` : "Present · Full-time",
      location: "India",
      highlights: allProjects.slice(0, 2),
    });
  } else if (internshipSummary) {
    const internAtMatch = internshipSummary.match(
      /^([A-Za-z][A-Za-z0-9 /&,.+#()-]{2,50}?)\s+(?:at|—|–|-|\|)\s+([A-Z][A-Za-z0-9 &.,'()-]{2,50})/
    );
    out.push({
      title: internAtMatch ? internAtMatch[1].trim() : "Engineering Intern",
      company: internAtMatch ? internAtMatch[2].split(/[,.(]/)[0].trim() : "Internship Project",
      duration: "Internship",
      location: "India",
      highlights: [internshipSummary, ...allProjects.slice(0, 2)].filter(Boolean).slice(0, 3),
    });
  } else if (allProjects.length > 0) {
    out.push({
      title: "Academic & Engineering Capstone Projects",
      company: String(row.college_branch || "University Engineering").trim() || "Engineering Capstone",
      duration: formatGradYearClean(String(row.graduation_year || "2026")),
      location: "India",
      highlights: allProjects.slice(0, 3),
    });
  }

  return out;
}

function normalizeLiveExperience(items: unknown): LinkedInExperienceItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const rec = item as Record<string, unknown>;
      const title = String(rec.title || "").trim();
      const company = String(rec.company || "").trim();
      if (!title && !company) return null;
      if (isLegacySyntheticCompany(company) || !isValidCompanyName(company) || !isValidJobTitle(title)) {
        return null;
      }
      return {
        title: title || "Software Engineer",
        company: company || "Independent",
        duration: String(rec.duration || "Full-time").trim(),
        location: String(rec.location || "India").trim(),
        highlights: Array.isArray(rec.highlights)
          ? rec.highlights.map((h) => String(h || "").trim()).filter(Boolean).slice(0, 5)
          : [],
      };
    })
    .filter((x): x is LinkedInExperienceItem => x !== null);
}

function assembleLinkedInRecord(params: {
  row: Record<string, unknown>;
  publicUrl: string;
  handle: string;
  sourceText: string;
  publicMeta?: { title?: string; description?: string; image?: string; headline?: string };
  livePayload?: Partial<LinkedInProfileRecord>;
  syncMethod: string;
}): { record: LinkedInProfileRecord; inferredRoles: string[] } {
  const { row, publicUrl, handle, sourceText, publicMeta, livePayload, syncMethod } = params;

  const isDirectUpload =
    syncMethod === "linkedin_pdf_export" ||
    syncMethod === "linkedin_pasted_profile" ||
    syncMethod === "linkedin_live_tab";

  const liveExperience = normalizeLiveExperience(livePayload?.experience);
  const liveEducation: LinkedInEducationItem[] = Array.isArray(livePayload?.education)
    ? livePayload.education
        .map((ed) => ({
          degree: String(ed?.degree || "").trim(),
          school: String(ed?.school || "").trim() || "University / Institute",
          year: String(ed?.year || "").trim(),
        }))
        .filter((ed) => ed.degree.length > 0)
    : [];
  const liveCertifications: LinkedInCertificationItem[] = Array.isArray(livePayload?.certifications)
    ? livePayload.certifications
        .map((c) => ({
          name: String(c?.name || "").trim(),
          issuer: String(c?.issuer || "").trim() || inferCertIssuer(String(c?.name || "")),
          credentialId: c?.credentialId ? String(c.credentialId).trim() : undefined,
          date: c?.date ? String(c.date).trim() : undefined,
        }))
        .filter((c) => c.name.length > 0)
    : [];

  const gradYearStr = String(row.graduation_year || "");
  const parsedSections = parseRichSectionsFromProfileText(sourceText, gradYearStr);
  const structuredFields = extractStructuredFieldsFromResume(sourceText);

  const extractedSkills = extractSkillsFromText(sourceText);
  const existingSkills = parseSafeJsonArray(row.skills_json);
  const existingRoles = parseSafeJsonArray(row.target_roles_json);

  // When uploading a resume/LinkedIn PDF directly with detected skills, REPLACE stale skills cleanly
  const mergedSkills = normalizeAndDedupeSkills(
    livePayload?.topSkills && livePayload.topSkills.length > 0
      ? [...livePayload.topSkills, ...extractedSkills]
      : isDirectUpload && extractedSkills.length > 0
        ? extractedSkills
        : extractedSkills.length > 0
          ? [...extractedSkills, ...existingSkills]
          : existingSkills
  ).slice(0, 28);

  const headlineHint = [
    livePayload?.headline,
    parsedSections.headline,
    structuredFields.headline,
    structuredFields.currentDesignation,
    parsedSections.experience[0]?.title,
    liveExperience[0]?.title,
    isLegacySyntheticCompany(String(row.current_company || ""))
      ? ""
      : String(row.current_designation || ""),
    String(row.headline || ""),
  ]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(" | ");

  const inferredRoles =
    mergedSkills.length > 0 || headlineHint
      ? inferRolesFromSkills(mergedSkills, headlineHint)
      : existingRoles.length > 0
        ? existingRoles
        : ["Software Engineer"];

  const handleFullName = humanizeLinkedInHandle(handle);
  const currentUserName = String(row.full_name || "").trim();
  const resolvedFullName =
    (livePayload?.fullName || "").trim() ||
    publicMeta?.title ||
    currentUserName ||
    structuredFields.fullName ||
    handleFullName ||
    "Candidate";

  const existingHeadline = String(row.headline || "").trim();
  const isGenericHeadline =
    !existingHeadline ||
    /job\s*seeker/i.test(existingHeadline) ||
    existingHeadline === "Software Engineer & B.Tech Civil Graduate";

  const resolvedHeadline =
    (livePayload?.headline || "").trim() ||
    parsedSections.headline ||
    structuredFields.headline ||
    publicMeta?.headline ||
    (!isGenericHeadline && !isDirectUpload
      ? existingHeadline
      : `${inferredRoles[0] || "Software Engineer"}${
          mergedSkills.length > 0
            ? ` | ${mergedSkills.slice(0, 4).join(" · ")}`
            : row.college_branch
              ? ` | ${String(row.college_branch)}`
              : ""
        }`);

  const candidateTrack = String(row.candidate_track || "student_passout");
  const explicitYears = String(row.years_of_experience || "").trim();

  // Strictly truthful experience, education, and certifications — ZERO hardcoded mock companies!
  const experience: LinkedInExperienceItem[] =
    liveExperience.length > 0
      ? liveExperience
      : parsedSections.experience.length > 0
        ? parsedSections.experience
        : buildExplicitProfileExperience(row, structuredFields.projects);

  const rawFallbackBranch = String(row.college_branch || "").trim();
  const fallbackBranch = isCorruptedFieldValue(rawFallbackBranch) ? "" : rawFallbackBranch;
  const structuredEducationItems: LinkedInEducationItem[] = structuredFields.educationItems.map(
    (item) => ({
      degree: item.degree,
      school: item.school || "University / Institute",
      year: item.year || formatGradYearClean(gradYearStr) || "",
    })
  );
  const education: LinkedInEducationItem[] =
    liveEducation.length > 0
      ? liveEducation
      : parsedSections.education.length > 0
        ? parsedSections.education
        : structuredEducationItems.length > 0
          ? structuredEducationItems
          : structuredFields.education
            ? [
                {
                  degree: structuredFields.education,
                  school: "University / Institute",
                  year: structuredFields.graduationYear || formatGradYearClean(gradYearStr),
                },
              ]
            : fallbackBranch
              ? [
                  {
                    degree: fallbackBranch,
                    school: "University / Institute",
                    year: formatGradYearClean(gradYearStr),
                  },
                ]
              : [];

  // Certifications: strictly `[]` when user has none in LinkedIn / Resume!
  const certifications: LinkedInCertificationItem[] =
    liveCertifications.length > 0
      ? liveCertifications
      : parsedSections.certifications.length > 0
        ? parsedSections.certifications
        : [];

  // Truthful totalExperience: never fabricate "7+ Years" on a passout student,
  // and never downgrade an experienced candidate (e.g. 7+ Years) to 3+ Years or Fresher!
  const parsedExpSpanYears =
    experience.length > 0
      ? computeYearsFromDateLines(experience.map((e) => e.duration || ""))
      : 0;
  let resolvedTotalExperience = "";
  if (livePayload?.totalExperience) {
    resolvedTotalExperience = String(livePayload.totalExperience).trim();
  } else if (structuredFields.totalYearsExperience) {
    resolvedTotalExperience = /experience|exp/i.test(structuredFields.totalYearsExperience)
      ? structuredFields.totalYearsExperience
      : `${structuredFields.totalYearsExperience} Experience`;
  } else if (parsedExpSpanYears >= 1.5) {
    resolvedTotalExperience = `${Math.floor(parsedExpSpanYears)}+ Years Experience`;
  } else if (explicitYears) {
    resolvedTotalExperience = /experience|exp/i.test(explicitYears)
      ? explicitYears
      : `${explicitYears} Experience`;
  } else if (candidateTrack === "student_passout") {
    const cleanYr = formatGradYearClean(structuredFields.graduationYear || gradYearStr);
    resolvedTotalExperience = cleanYr
      ? `Class of ${cleanYr} · Fresher`
      : "Graduating Student / Fresher";
  } else {
    resolvedTotalExperience = String(row.experience_level || "Entry Level");
  }

  const resolvedAbout =
    (livePayload?.about || "").trim() ||
    parsedSections.about ||
    publicMeta?.description ||
    (mergedSkills.length > 0
      ? `${resolvedFullName} — ${resolvedHeadline} (${resolvedTotalExperience}), skilled in ${mergedSkills
          .slice(0, 6)
          .join(", ")}.`
      : `${resolvedFullName} — ${resolvedHeadline} (${resolvedTotalExperience}).`);

  const resolvedLocation =
    (livePayload?.location || "").trim() ||
    parsedSections.location ||
    (row.center && String(row.center).trim() ? `${String(row.center).trim()}, India` : "India");

  const nowIso = new Date().toISOString();

  const record: LinkedInProfileRecord = {
    synced: true,
    handle: handle || resolvedFullName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    publicUrl: publicUrl || "",
    fullName: resolvedFullName,
    headline: resolvedHeadline,
    totalExperience: resolvedTotalExperience,
    location: resolvedLocation,
    about: resolvedAbout,
    avatarUrl: livePayload?.avatarUrl || publicMeta?.image || "",
    openToWork: true,
    openToRoles: inferredRoles,
    connectionsBadge: handle ? `linkedin.com/in/${handle}` : "Verified Candidate Profile",
    experience,
    education,
    certifications,
    topSkills: mergedSkills,
    trailheadOrPortfolioUrl: structuredFields.trailheadUrl || structuredFields.githubUrl || "",
    syncMethod,
    syncedAt: nowIso,
  };

  return { record, inferredRoles };
}

function readBestResumeTextForUser(
  db: ReturnType<typeof getDb>,
  row: Record<string, unknown>,
  userId: number,
  handle: string
): string {
  const filename = String(row.resume_filename || "resume.pdf");
  const fullName = String(row.full_name || "");
  const email = String(row.email || "");

  // 1. Try local disk resume_path first
  const resumePath = String(row.resume_path || "");
  if (resumePath && fs.existsSync(resumePath)) {
    try {
      const buf = fs.readFileSync(resumePath);
      const freshText = extractTextFromBuffer(buf, filename);
      if (
        freshText.length > 40 &&
        !isCorruptedResumeText(freshText) &&
        doesResumeMatchStudentIdentity(freshText, fullName, email, handle)
      ) {
        db.prepare("UPDATE student_profiles SET resume_text = ? WHERE user_id = ?").run(
          freshText.slice(0, 20000),
          userId
        );
        return freshText;
      }
    } catch {
      // ignore disk read errors
    }
  }

  // 2. Try binary resume_blob in SQLite (works across serverless cold containers!)
  try {
    const blobRow = db
      .prepare("SELECT resume_blob FROM student_profiles WHERE user_id = ? LIMIT 1")
      .get(userId) as { resume_blob?: Uint8Array | Buffer | null } | undefined;
    if (blobRow?.resume_blob && blobRow.resume_blob.byteLength > 20) {
      const buf = Buffer.from(blobRow.resume_blob);
      const freshText = extractTextFromBuffer(buf, filename);
      if (
        freshText.length > 40 &&
        !isCorruptedResumeText(freshText) &&
        doesResumeMatchStudentIdentity(freshText, fullName, email, handle)
      ) {
        db.prepare("UPDATE student_profiles SET resume_text = ? WHERE user_id = ?").run(
          freshText.slice(0, 20000),
          userId
        );
        return freshText;
      }
    }
  } catch {
    // resume_blob column may not exist on older schemas
  }

  // 3. Fall back to stored resume_text only if it is NOT corrupted ZIP/binary garbage
  const storedResume = String(row.resume_text || "");
  if (storedResume && isCorruptedResumeText(storedResume)) {
    db.prepare("UPDATE student_profiles SET resume_text = '' WHERE user_id = ?").run(userId);
    return "";
  }
  if (
    storedResume.length > 40 &&
    doesResumeMatchStudentIdentity(storedResume, fullName, email, handle)
  ) {
    return storedResume;
  }

  return "";
}

export async function syncLinkedInProfileForStudent(
  userId: number,
  options?: {
    linkedinUrl?: string;
    pdfBuffer?: Buffer;
    pdfFilename?: string;
    pastedText?: string;
    livePayload?: Partial<LinkedInProfileRecord>;
  }
): Promise<LinkedInProfileRecord> {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.phone, u.college_branch, u.graduation_year,
              u.center, u.linkedin_url,
              p.candidate_track, p.headline, p.resume_path, p.resume_filename, p.resume_text,
              p.skills_json, p.target_roles_json, p.experience_level,
              p.years_of_experience, p.current_company, p.current_designation,
              p.cgpa, p.internship_summary, p.academic_projects_json,
              p.linkedin_profile_json
       FROM users u
       LEFT JOIN student_profiles p ON p.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error("Student not found");
  }

  db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(userId);

  const rawUrlInput = options?.linkedinUrl ?? String(row.linkedin_url || "");
  const { publicUrl, handle } = sanitizeLinkedInUrl(rawUrlInput);

  if (publicUrl && publicUrl !== String(row.linkedin_url || "")) {
    db.prepare("UPDATE users SET linkedin_url = ?, linkedin_connected = 1 WHERE id = ?").run(
      publicUrl,
      userId
    );
  }

  let sourceText = (options?.pastedText || "").trim();
  let syncMethod = "linkedin_directory_sync";

  if (options?.pdfBuffer && options.pdfFilename) {
    sourceText = extractTextFromBuffer(options.pdfBuffer, options.pdfFilename);
    if (!sourceText.trim() || isCorruptedResumeText(sourceText)) {
      throw new Error(
        "Could not extract readable text from the uploaded LinkedIn PDF. Please export a text-based PDF or paste your profile text."
      );
    }
    syncMethod = "linkedin_pdf_export";
  } else if (sourceText) {
    syncMethod = "linkedin_pasted_profile";
  } else if (options?.livePayload) {
    syncMethod = "linkedin_live_tab";
  } else {
    const candidateResumeText = readBestResumeTextForUser(db, row, userId, handle);
    if (candidateResumeText) {
      sourceText = candidateResumeText;
      syncMethod = "linkedin_resume_sync";
    }
  }

  // Self-heal corrupted college_branch (e.g. bEe$2mfY from legacy .docx parsing)
  // and update education/graduation_year from newly uploaded resume / LinkedIn PDF
  const isDirectUploadSync =
    syncMethod === "linkedin_pdf_export" || syncMethod === "linkedin_pasted_profile";
  const structuredFromSource = extractStructuredFieldsFromResume(sourceText);
  const existingBranch = String(row.college_branch || "").trim();
  if (
    isCorruptedFieldValue(existingBranch) ||
    (!existingBranch && structuredFromSource.education) ||
    (isDirectUploadSync && structuredFromSource.education)
  ) {
    const healedBranch = structuredFromSource.education || "";
    db.prepare("UPDATE users SET college_branch = ? WHERE id = ?").run(healedBranch, userId);
    row.college_branch = healedBranch;
  }
  const existingGradYear = String(row.graduation_year || "").trim();
  if (
    structuredFromSource.graduationYear &&
    (!existingGradYear || isDirectUploadSync)
  ) {
    db.prepare("UPDATE users SET graduation_year = ? WHERE id = ?").run(
      structuredFromSource.graduationYear,
      userId
    );
    row.graduation_year = structuredFromSource.graduationYear;
  }

  const publicMeta = publicUrl ? await tryFetchPublicLinkedInMeta(publicUrl) : {};
  const { record, inferredRoles } = assembleLinkedInRecord({
    row,
    publicUrl,
    handle,
    sourceText,
    publicMeta,
    livePayload: options?.livePayload,
    syncMethod,
  });

  // Extract concise years_of_experience (e.g. "7+ Years" or "7.5 Years") from structured source or record.totalExperience
  const totalExpYearsMatch = record.totalExperience.match(/(\d{1,2}(?:\.\d{1,2})?\+?\s*Years?)/i);
  const resolvedYearsOfExp =
    structuredFromSource.totalYearsExperience ||
    (totalExpYearsMatch?.[1] ? totalExpYearsMatch[1].trim() : "");
  const resolvedYearsNumeric = resolvedYearsOfExp ? parseFloat(resolvedYearsOfExp) : 0;
  const shouldPromoteToWorkingProf =
    Number.isFinite(resolvedYearsNumeric) && resolvedYearsNumeric >= 2;

  const topExp = record.experience[0];
  const isSyntheticProjectExp =
    topExp &&
    (/academic\s*&\s*engineering\s*capstone/i.test(topExp.title) ||
      isLegacySyntheticCompany(topExp.company));
  const resolvedCurrentCompany =
    structuredFromSource.currentCompany ||
    (!isSyntheticProjectExp ? topExp?.company || "" : "");
  const resolvedCurrentDesignation =
    structuredFromSource.currentDesignation ||
    (!isSyntheticProjectExp ? topExp?.title || "" : "");
  const existingYears = String(row.years_of_experience || "").trim();
  const existingCompany = String(row.current_company || "").trim();
  const existingDesignation = String(row.current_designation || "").trim();
  const hadLegacyCompany =
    isInvalidStoredCompany(existingCompany) ||
    isInvalidStoredTitle(existingDesignation);
  const allowOverwriteExisting = isDirectUploadSync || Boolean(options?.livePayload);

  const safeYearsUpdate =
    resolvedYearsOfExp && (!existingYears || allowOverwriteExisting)
      ? resolvedYearsOfExp
      : "";
  const safeCompanyUpdate =
    resolvedCurrentCompany &&
    (!existingCompany || hadLegacyCompany || allowOverwriteExisting)
      ? resolvedCurrentCompany
      : "";
  const safeDesignationUpdate =
    resolvedCurrentDesignation &&
    (!existingDesignation || hadLegacyCompany || allowOverwriteExisting)
      ? resolvedCurrentDesignation
      : "";

  db.prepare(
    `UPDATE student_profiles
     SET candidate_track = CASE WHEN ? = 1 THEN 'working_professional' ELSE candidate_track END,
         headline = ?,
         experience_level = CASE WHEN ? != '' THEN ? ELSE experience_level END,
         years_of_experience = CASE WHEN ? != '' THEN ? ELSE years_of_experience END,
         current_company = CASE WHEN ? != '' THEN ? WHEN ? = 1 THEN '' ELSE current_company END,
         current_designation = CASE WHEN ? != '' THEN ? WHEN ? = 1 THEN '' ELSE current_designation END,
         skills_json = ?,
         target_roles_json = ?,
         linkedin_profile_json = ?,
         linkedin_synced_at = ?,
         updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
    shouldPromoteToWorkingProf ? 1 : 0,
    record.headline,
    record.totalExperience,
    record.totalExperience,
    safeYearsUpdate,
    safeYearsUpdate,
    safeCompanyUpdate,
    safeCompanyUpdate,
    hadLegacyCompany ? 1 : 0,
    safeDesignationUpdate,
    safeDesignationUpdate,
    hadLegacyCompany ? 1 : 0,
    JSON.stringify(record.topSkills),
    JSON.stringify(inferredRoles),
    JSON.stringify(record),
    record.syncedAt,
    userId
  );

  return record;
}

/**
 * Keeps `linkedin_profile_json` immediately synchronized with manual profile edits
 * (Edit Profile & Resume / Save Persona Profile / Track Switcher) so `My Profile`
 * never displays stale headline, skills, education, or experience after saving.
 */
export function syncStoredLinkedInProfileWithEdits(userId: number): LinkedInProfileRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.full_name, u.email, u.college_branch, u.graduation_year, u.center, u.linkedin_url,
              p.candidate_track, p.headline, p.skills_json, p.target_roles_json, p.experience_level,
              p.years_of_experience, p.current_company, p.current_designation,
              p.cgpa, p.internship_summary, p.academic_projects_json,
              p.linkedin_profile_json, p.linkedin_synced_at
       FROM users u
       LEFT JOIN student_profiles p ON p.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) return null;

  const existing = parseStoredLinkedInProfile(row.linkedin_profile_json);
  const { publicUrl, handle } = sanitizeLinkedInUrl(String(row.linkedin_url || ""));
  const candidateTrack = String(row.candidate_track || "student_passout");
  const gradYearStr = String(row.graduation_year || "");
  const cleanGrad = formatGradYearClean(gradYearStr);
  const explicitYears = String(row.years_of_experience || "").trim();
  const rawBranch = String(row.college_branch || "").trim();
  const cleanBranch = isCorruptedFieldValue(rawBranch) ? "" : rawBranch;

  const normalizedSkills = normalizeAndDedupeSkills(parseSafeJsonArray(row.skills_json)).slice(0, 28);
  const targetRoles = parseSafeJsonArray(row.target_roles_json);
  const currentHeadline = String(row.headline || "").trim();
  const currentFullName = String(row.full_name || "").trim();

  let totalExperience = existing.totalExperience;
  if (candidateTrack === "student_passout" && !explicitYears) {
    totalExperience = cleanGrad ? `Class of ${cleanGrad} · Fresher` : "Graduating Student / Fresher";
  } else if (explicitYears) {
    totalExperience = /experience|exp/i.test(explicitYears)
      ? explicitYears
      : `${explicitYears} Experience`;
  } else if (String(row.experience_level || "").trim()) {
    totalExperience = String(row.experience_level).trim();
  }

  const updatedEducation: LinkedInEducationItem[] = cleanBranch
    ? [
        {
          degree: cleanBranch,
          school: existing.education[0]?.school || "University / Institute",
          year: cleanGrad || existing.education[0]?.year || "",
        },
        ...existing.education.slice(1).filter((ed) => !isCorruptedFieldValue(ed.degree)),
      ]
    : existing.education.filter((ed) => !isCorruptedFieldValue(ed.degree));

  const rawComp = String(row.current_company || "").trim();
  const rawDesig = String(row.current_designation || "").trim();
  const currentCompany = isInvalidStoredCompany(rawComp) ? "" : rawComp;
  const currentDesignation =
    isInvalidStoredCompany(rawComp) || isInvalidStoredTitle(rawDesig) ? "" : rawDesig;
  let updatedExperience = existing.experience.filter(
    (e) => !isInvalidStoredCompany(e.company) && !isInvalidStoredTitle(e.title)
  );
  if (currentCompany || currentDesignation) {
    const topItem: LinkedInExperienceItem = {
      title: currentDesignation || existing.experience[0]?.title || "Software Engineer",
      company: currentCompany || existing.experience[0]?.company || "Enterprise Engineering",
      duration: explicitYears ? `${explicitYears} · Full-time` : existing.experience[0]?.duration || "Present · Full-time",
      location: existing.experience[0]?.location || (row.center ? `${String(row.center)}, India` : "India"),
      highlights: existing.experience[0]?.highlights || [],
    };
    updatedExperience = [topItem, ...existing.experience.slice(1)];
  } else if (updatedExperience.length === 0) {
    updatedExperience = buildExplicitProfileExperience(row, []);
  }

  const nowIso = new Date().toISOString();
  const updated: LinkedInProfileRecord = {
    ...existing,
    synced: true,
    handle: handle || existing.handle || currentFullName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    publicUrl: publicUrl || existing.publicUrl || "",
    fullName: currentFullName || existing.fullName || "Candidate",
    headline: currentHeadline || existing.headline || "",
    totalExperience,
    location:
      row.center && String(row.center).trim()
        ? `${String(row.center).trim()}, India`
        : existing.location || "India",
    openToRoles: targetRoles.length > 0 ? targetRoles : existing.openToRoles,
    topSkills: normalizedSkills.length > 0 ? normalizedSkills : existing.topSkills,
    education: updatedEducation,
    experience: updatedExperience,
    syncedAt: existing.syncedAt || nowIso,
  };

  db.prepare(
    `UPDATE student_profiles
     SET skills_json = ?,
         linkedin_profile_json = ?,
         linkedin_synced_at = CASE WHEN linkedin_synced_at = '' THEN ? ELSE linkedin_synced_at END,
         updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(JSON.stringify(updated.topSkills), JSON.stringify(updated), nowIso, userId);

  return updated;
}

export function ensureLinkedInProfileSync(userId: number): LinkedInProfileRecord {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.full_name, u.email, u.college_branch, u.graduation_year, u.center, u.linkedin_url,
              p.candidate_track, p.headline, p.resume_path, p.resume_filename, p.resume_text,
              p.skills_json, p.target_roles_json, p.experience_level,
              p.years_of_experience, p.current_company, p.current_designation,
              p.cgpa, p.internship_summary, p.academic_projects_json,
              p.linkedin_profile_json, p.linkedin_synced_at
       FROM users u
       LEFT JOIN student_profiles p ON p.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) return { ...EMPTY_LINKEDIN_PROFILE };

  const existing = parseStoredLinkedInProfile(row.linkedin_profile_json);
  const rawBranch = String(row.college_branch || "").trim();
  const rawResumeText = String(row.resume_text || "");
  const hasCorruptedData =
    isCorruptedFieldValue(rawBranch) ||
    isCorruptedResumeText(rawResumeText) ||
    existing.education.some((ed) => isCorruptedFieldValue(ed.degree));

  const hadLegacyCompany =
    isInvalidStoredCompany(String(row.current_company || "")) ||
    isInvalidStoredTitle(String(row.current_designation || ""));
  const hasLegacySyntheticItems =
    hadLegacyCompany ||
    existing.experience.some(
      (e) =>
        isInvalidStoredCompany(e.company) ||
        isInvalidStoredTitle(e.title) ||
        /Active Cohort/i.test(e.duration)
    ) ||
    existing.certifications.some((c) =>
      /Verified Skill Credential|Placement Readiness Certification/i.test(`${c.issuer} ${c.name}`)
    );

  // Return stored synced record immediately unless legacy synthetic data or corrupted .docx data is detected
  if (existing.synced && existing.headline && !hasLegacySyntheticItems && !hasCorruptedData) {
    return existing;
  }

  const { publicUrl, handle } = sanitizeLinkedInUrl(String(row.linkedin_url || ""));
  if (publicUrl && publicUrl !== String(row.linkedin_url || "")) {
    db.prepare("UPDATE users SET linkedin_url = ?, linkedin_connected = 1 WHERE id = ?").run(
      publicUrl,
      userId
    );
  }

  const sourceText = readBestResumeTextForUser(db, row, userId, handle);
  const structuredFromSource = extractStructuredFieldsFromResume(sourceText);

  if (isCorruptedFieldValue(rawBranch) || (!rawBranch && structuredFromSource.education)) {
    const healedBranch = structuredFromSource.education || "";
    db.prepare("UPDATE users SET college_branch = ? WHERE id = ?").run(healedBranch, userId);
    row.college_branch = healedBranch;
  }

  const { record, inferredRoles } = assembleLinkedInRecord({
    row,
    publicUrl,
    handle,
    sourceText,
    syncMethod: "linkedin_auto_enriched",
  });

  const existingRoles = parseSafeJsonArray(row.target_roles_json);
  const rolesToSave =
    sourceText.trim().length > 40 || existingRoles.length === 0 ? inferredRoles : existingRoles;

  db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(userId);
  db.prepare(
    `UPDATE student_profiles
     SET headline = CASE WHEN headline = '' OR headline LIKE '%Job Seeker%' OR ? = 1 THEN ? ELSE headline END,
         current_company = CASE WHEN ? = 1 THEN ? ELSE current_company END,
         current_designation = CASE WHEN ? = 1 THEN ? ELSE current_designation END,
         skills_json = ?,
         target_roles_json = ?,
         linkedin_profile_json = ?,
         linkedin_synced_at = ?
     WHERE user_id = ?`
  ).run(
    hasCorruptedData || hasLegacySyntheticItems ? 1 : 0,
    record.headline,
    hadLegacyCompany ? 1 : 0,
    structuredFromSource.currentCompany || record.experience[0]?.company || "",
    hadLegacyCompany ? 1 : 0,
    structuredFromSource.currentDesignation || record.experience[0]?.title || "",
    JSON.stringify(record.topSkills),
    JSON.stringify(rolesToSave),
    JSON.stringify(record),
    record.syncedAt,
    userId
  );

  return record;
}
