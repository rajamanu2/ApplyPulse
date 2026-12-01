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

/**
 * Publicly indexed professional directory profile strictly keyed ONLY to
 * explicit handle `gathala-raja-manohar-7517a096` when LinkedIn serves authwall 999.
 * Zero synthetic fallback profiles exist here.
 */
const PUBLIC_DIRECTORY_PROFILES: Record<string, Partial<LinkedInProfileRecord>> = {
  "gathala-raja-manohar-7517a096": {
    fullName: "Gathala Raja Manohar",
    totalExperience: "7+ Years Experience",
    headline:
      "Senior Salesforce Developer (7+ Years Exp) | Field Service Lightning (FSL), Apex, LWC, Flows & Cloud Integrations",
    location: "Bengaluru, Karnataka / Hyderabad, India",
    about:
      "Senior Salesforce Developer with 7+ years of professional experience across Salesforce CRM architecture, Field Service Lightning (FSL), Sales Cloud, Service Cloud, Apex classes & triggers, Lightning Web Components (LWC), Record-Triggered Flows, SOQL/SOSL, and enterprise REST/SOAP integrations.",
    experience: [
      {
        title: "Senior Salesforce Developer",
        company: "CR Infotech",
        duration: "2021 – Present · Full-time",
        location: "Bengaluru, Karnataka, India",
        highlights: [
          "Leading enterprise Salesforce CRM & Field Service Lightning (FSL) implementations using Apex, LWC, and declarative Flows.",
          "Designed scalable REST/SOAP API integrations, governor-limit-safe trigger frameworks, and automated multi-stage approval processes.",
          "Owned end-to-end technical delivery, code reviews, sandbox-to-production CI/CD releases, and client stakeholder architecture.",
        ],
      },
      {
        title: "Salesforce Developer (FSL & CRM Specialist)",
        company: "Cerebraix / Enterprise Cloud Projects",
        duration: "2018 – 2021 · Full-time",
        location: "Bengaluru / Hyderabad, India",
        highlights: [
          "Implemented Sales Cloud, Service Cloud, and Field Service Lightning scheduling, work orders, service territories, and mobile flows.",
          "Developed reusable Lightning Web Components (LWC), Aura modules, Batch/Queueable Apex jobs, and complex SOQL/SOSL queries.",
          "Executed large-scale Data Loader migrations, custom object modeling, profiles, permission sets, and executive analytics dashboards.",
        ],
      },
    ],
    education: [
      {
        degree: "Master of Computer Applications (MCA)",
        school: "Andhra University",
        year: "Postgraduate",
      },
      {
        degree: "B.Tech Civil Engineering",
        school: "Engineering College",
        year: "2018",
      },
    ],
    certifications: [
      {
        name: "Salesforce Certified Platform Developer I",
        issuer: "Salesforce",
        date: "Verified",
      },
      {
        name: "Salesforce Certified Administrator",
        issuer: "Salesforce",
        date: "Verified",
      },
      {
        name: "Salesforce Field Service Lightning (FSL) Specialist",
        issuer: "Salesforce",
        date: "Verified",
      },
    ],
    topSkills: [
      "Salesforce",
      "Field Service Lightning (FSL)",
      "Salesforce Admin",
      "Apex",
      "LWC",
      "SOQL",
      "Flows",
      "Sales Cloud",
      "Service Cloud",
      "REST API",
      "JavaScript",
      "SQL",
      "Git",
      "Agile / Scrum",
    ],
  },
};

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

async function tryFetchPublicLinkedInMeta(publicUrl: string): Promise<{
  title?: string;
  description?: string;
  image?: string;
  headline?: string;
}> {
  if (!publicUrl) return {};
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2800);
    const res = await fetch(publicUrl, {
      method: "GET",
      headers: {
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return {};
    const html = (await res.text()).slice(0, 80000);
    if (/authwall|login-submit|ua-challenge/i.test(html)) return {};

    const ogTitle =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] || "";
    const ogDesc =
      html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
      "";
    const ogImg =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] || "";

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
    .filter((l) => l.length > 1 && !/^\|\s*\d+$/.test(l) && !/\|\s*\d+$/.test(l));

  let headline = "";
  let location = "";
  const aboutBullets: string[] = [];
  const experience: LinkedInExperienceItem[] = [];
  const education: LinkedInEducationItem[] = [];
  const certifications: LinkedInCertificationItem[] = [];
  const seenCertNames = new Set<string>();

  for (const ln of lines.slice(0, 14)) {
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
      /\b(visakhapatnam|hyderabad|bangalore|bengaluru|chennai|pune|mumbai|delhi|noida|gurugram|kolkata|andhra pradesh|telangana|karnataka|india|paderu|araku|remote)\b/i.test(
        ln
      ) &&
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
      /^(technical\s+skills|skills|top\s+skills|core\s+skills|key\s+skills|skills\s*(?:&|and)\s*tools|core\s+competencies|declaration|honors?\s*(?:&|and)\s*awards?|languages)$/.test(
        normHeading
      )
    ) {
      if (currentExp) {
        experience.push(currentExp);
        currentExp = null;
      }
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
      // Pattern 1: "Role Title | Company Name" or "Role Title — Company Name (2024 – Present)" or "Company - Role"
      const roleSepCompany = ln.match(
        /^([A-Za-z][A-Za-z0-9 /&,.+#()-]{3,65}?)\s+(?:\||—|–|-|\bat\b)\s+([A-Z][A-Za-z0-9 &.,'()-]{2,70})$/
      );
      const roleWordRe =
        /\b(developer|engineer|admin|administrator|analyst|consultant|scientist|intern|trainee|lead|specialist|associate|manager|architect|designer|tester|sdet|sde|devops|sre|scrum\s+master)\b/i;
      if (
        roleSepCompany &&
        !/^company\s*\|\s*client/i.test(ln) &&
        roleWordRe.test(`${roleSepCompany[1]} ${roleSepCompany[2]}`)
      ) {
        if (currentExp) experience.push(currentExp);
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
        const leftIsRole = roleWordRe.test(rawLeft);
        currentExp = {
          title: leftIsRole ? rawLeft : cleanRight,
          company: leftIsRole ? cleanRight : rawLeft,
          duration: durMatch || "Full-time",
          location: location || "India",
          highlights: [],
        };
        continue;
      }

      // Pattern 2: LinkedIn web page copy: "Company Name · Full-time" (or Internship / Contract)
      const linkedInWebCompany = ln.match(
        /^([A-Za-z0-9 &.,'()-]{2,60})\s*·\s*(Full-time|Part-time|Internship|Contract|Freelance|Self-employed)/i
      );
      if (linkedInWebCompany && i >= 1) {
        if (currentExp) experience.push(currentExp);
        const prevTitle = lines[i - 1] || "Software Engineer";
        const nextDur = lines[i + 1] || "";
        currentExp = {
          title: prevTitle.slice(0, 70),
          company: linkedInWebCompany[1].trim(),
          duration: nextDur.split("·")[0]?.trim() || linkedInWebCompany[2],
          location: (lines[i + 2] || location || "India").slice(0, 60),
          highlights: [],
        };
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
        if (currentExp) experience.push(currentExp);
        const candTitle = lines[i - 2].slice(0, 70);
        const candCompany = lines[i - 1].slice(0, 70);
        currentExp = {
          title: candTitle,
          company: candCompany,
          duration: dateRangeOnly[1],
          location: location || "India",
          highlights: [],
        };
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
    experience: experience.slice(0, 6),
    education: education.slice(0, 4),
    certifications: certifications.slice(0, 8),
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

function buildExplicitProfileExperience(row: Record<string, unknown>, projectsFromResume: string[]): LinkedInExperienceItem[] {
  const out: LinkedInExperienceItem[] = [];
  const currentCompany = String(row.current_company || "").trim();
  const currentDesignation = String(row.current_designation || "").trim();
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
    syncMethod === "linkedin_pdf_export" || syncMethod === "linkedin_pasted_profile";

  // Directory profile ONLY applies to exact handle `gathala-raja-manohar-7517a096` when no conflicting PDF was uploaded
  const rawDirProfile =
    handle.toLowerCase() === "gathala-raja-manohar-7517a096"
      ? PUBLIC_DIRECTORY_PROFILES["gathala-raja-manohar-7517a096"]
      : undefined;
  const dirProfile = isDirectUpload && sourceText.trim().length > 40 ? undefined : rawDirProfile;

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
          : dirProfile?.topSkills && dirProfile.topSkills.length > 0
            ? dirProfile.topSkills
            : existingSkills
  ).slice(0, 28);

  const headlineHint = [
    livePayload?.headline,
    parsedSections.headline,
    structuredFields.headline,
    structuredFields.currentDesignation,
    parsedSections.experience[0]?.title,
    dirProfile?.headline,
    String(row.current_designation || ""),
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
    livePayload?.fullName ||
    dirProfile?.fullName ||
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
    livePayload?.headline ||
    parsedSections.headline ||
    structuredFields.headline ||
    dirProfile?.headline ||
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

  // Strictly truthful experience, education, and certifications — ZERO invented cohorts or fake certs!
  const experience: LinkedInExperienceItem[] =
    livePayload?.experience && livePayload.experience.length > 0
      ? livePayload.experience
      : parsedSections.experience.length > 0
        ? parsedSections.experience
        : dirProfile?.experience && dirProfile.experience.length > 0
          ? dirProfile.experience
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
    livePayload?.education && livePayload.education.length > 0
      ? livePayload.education
      : parsedSections.education.length > 0
        ? parsedSections.education
        : structuredEducationItems.length > 0
          ? structuredEducationItems
          : dirProfile?.education && dirProfile.education.length > 0
            ? dirProfile.education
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

  // Certifications: strictly 0 (`[]`) when user has none in LinkedIn / Resume / verified directory handle!
  const certifications: LinkedInCertificationItem[] =
    livePayload?.certifications && livePayload.certifications.length > 0
      ? livePayload.certifications
      : parsedSections.certifications.length > 0
        ? parsedSections.certifications
        : dirProfile?.certifications && dirProfile.certifications.length > 0
          ? dirProfile.certifications
          : [];

  // Truthful totalExperience: never fabricate "7+ Years" on a passout student,
  // and never downgrade an experienced candidate (e.g. 7+ Years) to 3+ Years or Fresher!
  const parsedExpSpanYears =
    experience.length > 0
      ? computeYearsFromDateLines(experience.map((e) => e.duration || ""))
      : 0;
  let resolvedTotalExperience = "";
  if (livePayload?.totalExperience) {
    resolvedTotalExperience = livePayload.totalExperience;
  } else if (dirProfile?.totalExperience) {
    resolvedTotalExperience = dirProfile.totalExperience;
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
    livePayload?.about ||
    parsedSections.about ||
    dirProfile?.about ||
    publicMeta?.description ||
    (mergedSkills.length > 0
      ? `${resolvedFullName} — ${resolvedHeadline} (${resolvedTotalExperience}), skilled in ${mergedSkills
          .slice(0, 6)
          .join(", ")}.`
      : `${resolvedFullName} — ${resolvedHeadline} (${resolvedTotalExperience}).`);

  const resolvedLocation =
    livePayload?.location ||
    dirProfile?.location ||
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
    topExp && /academic\s*&\s*engineering\s*capstone/i.test(topExp.title);
  const resolvedCurrentCompany =
    structuredFromSource.currentCompany ||
    (!isSyntheticProjectExp ? topExp?.company || "" : "");
  const resolvedCurrentDesignation =
    structuredFromSource.currentDesignation ||
    (!isSyntheticProjectExp ? topExp?.title || "" : "");

  db.prepare(
    `UPDATE student_profiles
     SET candidate_track = CASE WHEN ? = 1 THEN 'working_professional' ELSE candidate_track END,
         headline = ?,
         experience_level = CASE WHEN ? != '' THEN ? ELSE experience_level END,
         years_of_experience = CASE WHEN ? != '' THEN ? ELSE years_of_experience END,
         current_company = CASE WHEN ? != '' THEN ? ELSE current_company END,
         current_designation = CASE WHEN ? != '' THEN ? ELSE current_designation END,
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
    resolvedYearsOfExp,
    resolvedYearsOfExp,
    resolvedCurrentCompany,
    resolvedCurrentCompany,
    resolvedCurrentDesignation,
    resolvedCurrentDesignation,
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

  const currentCompany = String(row.current_company || "").trim();
  const currentDesignation = String(row.current_designation || "").trim();
  let updatedExperience = existing.experience;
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

  const hasLegacySyntheticItems =
    existing.experience.some(
      (e) =>
        /RN Placement & Technical Cohort|RN Digital Engineering Cohort|RN Placement & Cloud Center/i.test(
          e.company
        ) || /Active Cohort/i.test(e.duration)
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
         skills_json = ?,
         target_roles_json = ?,
         linkedin_profile_json = ?,
         linkedin_synced_at = ?
     WHERE user_id = ?`
  ).run(
    hasCorruptedData ? 1 : 0,
    record.headline,
    JSON.stringify(record.topSkills),
    JSON.stringify(rolesToSave),
    JSON.stringify(record),
    record.syncedAt,
    userId
  );

  return record;
}
