import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getStudentProfileById, safeJsonArray } from "@/lib/job-engine";
import { generateTailoredCoverLetter } from "@/lib/cover-letter-engine";
import { isSafeHttpUrlSync, validateSafeExternalUrl } from "@/lib/ssrf-guard";
import { classifyJobExperienceTier } from "@/lib/track-regulation";
import { recordExperiencedRoleAttempt } from "@/lib/track-enforcement";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface PreparedQuestion {
  id: string;
  label: string;
  required: boolean;
  answer: string;
}

function detectAtsPlatform(url: string): string {
  const lower = (url || "").toLowerCase();
  if (lower.includes("greenhouse.io")) return "Greenhouse";
  if (lower.includes("lever.co")) return "Lever";
  if (lower.includes("ashbyhq.com")) return "Ashby";
  if (lower.includes("myworkday")) return "Workday";
  if (lower.includes("smartrecruiters.com")) return "SmartRecruiters";
  if (lower.includes("linkedin.com")) return "LinkedIn";
  if (lower.includes("naukri.com")) return "Naukri";
  if (lower.includes("indeed.")) return "Indeed";
  if (lower.includes("arbeitnow.com")) return "Arbeitnow";
  if (lower.includes("remoteok.com")) return "RemoteOK";
  if (lower.includes("remotive.com")) return "Remotive";
  return "External Career Site";
}

function draftAnswerForQuestion(
  questionLabel: string,
  ctx: {
    fullName: string;
    email: string;
    phone: string;
    linkedin: string;
    experience: string;
    currentCompany: string;
    currentDesignation: string;
    noticePeriod: string;
    currentCtc: string;
    minSalary: string;
    education: string;
    skills: string[];
    company: string;
    roleTitle: string;
    location: string;
  }
): string {
  const q = questionLabel.toLowerCase();
  if (/full\s*name|your\s*name/.test(q)) return ctx.fullName;
  if (/email/.test(q)) return ctx.email;
  if (/phone|mobile|contact\s*number/.test(q)) return ctx.phone;
  if (/linkedin/.test(q)) return ctx.linkedin;
  if (/notice\s*period|how\s*soon|availability|start\s*date|join/.test(q)) {
    return ctx.noticePeriod || "Immediate / 30 Days";
  }
  if (/current\s*(ctc|salary|compensation)/.test(q)) {
    return ctx.currentCtc || "As per current industry standards";
  }
  if (/expected\s*(ctc|salary|compensation)|salary\s*expectation/.test(q)) {
    return ctx.minSalary || "Negotiable / Open to company standards";
  }
  if (/years?\s*of\s*(total\s*)?experience|how\s*many\s*years/.test(q)) {
    return ctx.experience || "Fresher / 0-1 Years";
  }
  if (/current\s*company|employer/.test(q)) {
    return ctx.currentCompany || "N/A";
  }
  if (/current\s*(role|title|designation)/.test(q)) {
    return ctx.currentDesignation || ctx.roleTitle;
  }
  if (/education|degree|college|university/.test(q)) {
    return ctx.education || "Engineering Graduate";
  }
  if (/location|city|relocate|remote|hybrid/.test(q)) {
    return ctx.location ? `${ctx.location} (Open to remote/hybrid relocation)` : "Open to Remote / Hybrid";
  }
  if (/authorized|sponsorship|visa|work\s*permit/.test(q)) {
    return "Yes, authorized to work without sponsorship restrictions.";
  }
  if (/why\s*(do\s*you\s*want|are\s*you\s*interested|this\s*role|company)|cover\s*letter|about\s*yourself/.test(q)) {
    return `I'm excited about the ${ctx.roleTitle} role at ${ctx.company}. With ${
      ctx.experience || "hands-on"
    } experience across ${ctx.skills.slice(0, 5).join(", ")}, I've built and shipped production workflows that align closely with your team's goals.`;
  }
  return `With ${ctx.experience || "hands-on"} experience in ${ctx.skills
    .slice(0, 5)
    .join(", ")}, I can contribute directly to ${ctx.company}'s ${ctx.roleTitle} team.`;
}

function pickBestRoleMatch<T extends { title?: string }>(items: T[], roleTitle: string): T | undefined {
  if (!items.length) return undefined;
  const targetTokens = (roleTitle || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);
  if (targetTokens.length === 0) return items[0];
  let best = items[0];
  let bestScore = -1;
  for (const item of items) {
    const titleLower = (item.title || "").toLowerCase();
    let score = 0;
    for (const tok of targetTokens) {
      if (titleLower.includes(tok)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

async function resolveDirectApplyUrl(
  rawUrl: string,
  roleTitle: string,
  company: string
): Promise<string> {
  const url = (rawUrl || "").trim();
  if (!url) return url;

  try {
    // Ashby job overview -> /application
    const ashbyJobMatch = url.match(/^https?:\/\/jobs\.ashbyhq\.com\/([^/?#]+)\/([0-9a-f-]{12,})\/?$/i);
    if (ashbyJobMatch) {
      return `https://jobs.ashbyhq.com/${ashbyJobMatch[1]}/${ashbyJobMatch[2]}/application`;
    }

    // Ashby board root -> resolve matching role's direct /application URL
    const ashbyBoardMatch = url.match(/^https?:\/\/jobs\.ashbyhq\.com\/([^/?#]+)\/?$/i);
    if (ashbyBoardMatch) {
      const board = ashbyBoardMatch[1];
      const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${board}`, {
        signal: AbortSignal.timeout(3500),
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const json = (await res.json()) as {
          jobs?: Array<{ id?: string; title?: string; applyUrl?: string; jobUrl?: string }>;
        };
        const match = pickBestRoleMatch(json.jobs || [], roleTitle);
        if (match?.applyUrl) return match.applyUrl;
        if (match?.id) return `https://jobs.ashbyhq.com/${board}/${match.id}/application`;
        if (match?.jobUrl) return `${match.jobUrl.replace(/\/+$/, "")}/application`;
      }
    }

    // Lever job overview -> /apply
    const leverJobMatch = url.match(/^https?:\/\/jobs\.lever\.co\/([^/?#]+)\/([0-9a-f-]{12,})\/?$/i);
    if (leverJobMatch) {
      return `https://jobs.lever.co/${leverJobMatch[1]}/${leverJobMatch[2]}/apply`;
    }

    // Greenhouse board root or GitLab all-jobs -> resolve direct Greenhouse job URL
    const ghBoardMatch = url.match(
      /^https?:\/\/(?:boards|job-boards)\.greenhouse\.io\/([^/?#]+)\/?$/i
    );
    const isGitLabAllJobs =
      /about\.gitlab\.com\/jobs/i.test(url) || /\bgitlab\b/i.test(company);
    const ghBoard = ghBoardMatch?.[1] || (isGitLabAllJobs && !/greenhouse\.io/i.test(url) ? "gitlab" : "");
    if (ghBoard) {
      const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${ghBoard}/jobs`, {
        signal: AbortSignal.timeout(3500),
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const json = (await res.json()) as {
          jobs?: Array<{ title?: string; absolute_url?: string }>;
        };
        const match = pickBestRoleMatch(json.jobs || [], roleTitle);
        if (match?.absolute_url) return match.absolute_url;
      }
    }
  } catch {
    // non-fatal URL resolution
  }

  return url;
}

async function extractLiveQuestions(
  applyUrl: string,
  ctx: Parameters<typeof draftAnswerForQuestion>[1]
): Promise<PreparedQuestion[]> {
  if (!applyUrl || !/^https?:\/\//i.test(applyUrl)) return [];
  const questions: PreparedQuestion[] = [];
  const seen = new Set<string>();

  const pushQ = (label: string, required = false) => {
    const clean = label.replace(/\s+/g, " ").replace(/\*+$/, "").trim();
    if (clean.length < 4 || clean.length > 180) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    // Skip redundant basic identity fields already shown in Core Fields
    if (/^(first name|last name|full name|email|phone|resume|cv|attach|submit)$/i.test(clean)) {
      return;
    }
    seen.add(key);
    questions.push({
      id: `q-${questions.length + 1}`,
      label: clean,
      required,
      answer: draftAnswerForQuestion(clean, ctx),
    });
  };

  try {
    // 1. Greenhouse public Job Board API
    const ghMatch = applyUrl.match(/(?:boards|job-boards)\.greenhouse\.io\/([^/]+)\/jobs\/(\d+)/i);
    if (ghMatch) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2800);
      const res = await fetch(
        `https://boards-api.greenhouse.io/v1/boards/${ghMatch[1]}/jobs/${ghMatch[2]}?questions=true`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as {
          questions?: Array<{ label?: string; required?: boolean }>;
        };
        if (Array.isArray(data.questions)) {
          for (const q of data.questions.slice(0, 12)) {
            if (q.label) pushQ(q.label, Boolean(q.required));
          }
          if (questions.length > 0) return questions;
        }
      }
    }

    // 2. Lever public Postings API
    const leverMatch = applyUrl.match(/jobs\.lever\.co\/([^/]+)\/([a-z0-9-]+)/i);
    if (leverMatch) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2800);
      const res = await fetch(
        `https://api.lever.co/v0/postings/${leverMatch[1]}/${leverMatch[2]}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as {
          lists?: Array<{ text?: string }>;
        };
        if (Array.isArray(data.lists)) {
          for (const l of data.lists.slice(0, 4)) {
            if (l.text) pushQ(`How does your experience align with: ${l.text}?`, false);
          }
        }
      }
    }

    // 3. Generic HTML label extraction (2.5s cap) with SSRF guard
    const ssrfCheck = await validateSafeExternalUrl(applyUrl);
    if (ssrfCheck.ok) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      let currentUrl = ssrfCheck.url.toString();
      let res: Response | null = null;
      for (let hop = 0; hop < 3; hop++) {
        res = await fetch(currentUrl, {
          method: "GET",
          headers: { Accept: "text/html,application/xhtml+xml" },
          redirect: "manual",
          signal: controller.signal,
        });
        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get("location");
          if (!location) break;
          const nextUrl = new URL(location, currentUrl).toString();
          const nextCheck = await validateSafeExternalUrl(nextUrl);
          if (!nextCheck.ok) {
            res = null;
            break;
          }
          currentUrl = nextCheck.url.toString();
          continue;
        }
        break;
      }
      clearTimeout(timer);
      if (res && res.ok) {
        const html = (await res.text()).slice(0, 80000);
        const labelMatches = html.matchAll(/<label[^>]*>([\s\S]{4,160}?)<\/label>/gi);
        for (const m of labelMatches) {
          const text = m[1].replace(/<[^>]+>/g, " ").trim();
          if (text && /\?|experience|notice|salary|ctc|linkedin|github|portfolio|why|relocat|authoriz/i.test(text)) {
            pushQ(text, m[0].includes("*"));
          }
          if (questions.length >= 8) break;
        }
      }
    }
  } catch {
    // Non-fatal: fall back to standard screening questions below
  }

  if (questions.length === 0) {
    pushQ("Total years of relevant experience", true);
    pushQ("Notice period / earliest availability to join", true);
    pushQ("Why are you a strong fit for this role?", false);
    pushQ("Work authorization & location / remote availability", false);
  }

  return questions;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      jobId?: number;
      applicationId?: number;
      applyUrl?: string;
      company?: string;
      roleTitle?: string;
    };

    const db = getDb();
    const profile = getStudentProfileById(user.id);
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    let applyUrl = String(body.applyUrl || "").trim();
    if (applyUrl) {
      const urlCheck = isSafeHttpUrlSync(applyUrl);
      if (!urlCheck.ok) {
        return NextResponse.json(
          { error: `Invalid or disallowed applyUrl: ${urlCheck.reason}` },
          { status: 400 }
        );
      }
    }
    let company = String(body.company || "").trim();
    let roleTitle = String(body.roleTitle || "").trim();
    let jobDescription = "";
    let jobTags: string[] = [];
    let location = "";

    if (body.jobId && body.jobId > 0) {
      const jobRow = db.prepare("SELECT * FROM jobs WHERE id = ?").get(body.jobId) as
        | Record<string, unknown>
        | undefined;
      if (jobRow) {
        applyUrl = applyUrl || String(jobRow.apply_url || "");
        company = company || String(jobRow.company || "");
        roleTitle = roleTitle || String(jobRow.title || "");
        jobDescription = String(jobRow.description || "");
        jobTags = safeJsonArray(jobRow.tags_json);
        location = String(jobRow.location || "");
      }
    }

    if (profile.candidate_track === "student_passout" && roleTitle) {
      const tierInfo = classifyJobExperienceTier({
        title: roleTitle,
        description: jobDescription,
        tags: jobTags,
      });
      if (tierInfo.tier === "experienced_lateral") {
        const { abuseFlagCount, downgraded } = recordExperiencedRoleAttempt(db, user.id, {
          id: Number(body.jobId || 0),
          title: roleTitle,
          company: company || "External Company",
          reason: tierInfo.reason,
        });
        return NextResponse.json(
          {
            error: downgraded
              ? "Repeated attempts to apply for experienced roles detected. Your account has been switched to the Working Professional track."
              : `Student track is restricted to entry-level, intern, and fresher roles. "${roleTitle}" (${tierInfo.reason}) requires the Working Professional track.`,
            code: "EXPERIENCED_ROLE_BLOCKED_FOR_STUDENT",
            experienceTier: tierInfo.tier,
            abuseFlagCount,
            downgraded,
          },
          { status: 403 }
        );
      }
    }

    if (body.applicationId && body.applicationId > 0 && (!applyUrl || !company)) {
      const appRow = db
        .prepare("SELECT * FROM applications WHERE id = ? AND student_id = ?")
        .get(body.applicationId, user.id) as Record<string, unknown> | undefined;
      if (appRow) {
        applyUrl = applyUrl || String(appRow.apply_url || "");
        company = company || String(appRow.company || "");
        roleTitle = roleTitle || String(appRow.role_title || "");
        jobTags = jobTags.length > 0 ? jobTags : safeJsonArray(appRow.matched_skills_json);
      }
    }

    applyUrl = await resolveDirectApplyUrl(applyUrl, roleTitle, company);
    const atsPlatform = detectAtsPlatform(applyUrl);
    const li = profile.linkedin_profile;
    const fullName = li?.fullName || profile.full_name || user.full_name || "";
    const linkedin = li?.publicUrl || profile.linkedin_url || user.linkedin_url || "";
    const education =
      (li?.education && li.education[0]?.degree) ||
      profile.college_branch ||
      user.college_branch ||
      "";
    const experience =
      profile.years_of_experience ||
      li?.totalExperience ||
      profile.experience_level ||
      "";

    const generated = generateTailoredCoverLetter(profile, {
      company: company || "Hiring Team",
      roleTitle: roleTitle || "Software Engineer",
      jobDescription,
      jobTags,
      location,
      channel: atsPlatform,
    });

    const questions = await extractLiveQuestions(applyUrl, {
      fullName,
      email: profile.email || user.email || "",
      phone: profile.phone || user.phone || "",
      linkedin,
      experience,
      currentCompany: profile.current_company || "",
      currentDesignation: profile.current_designation || "",
      noticePeriod: profile.notice_period || "Immediate / 30 Days",
      currentCtc: profile.current_ctc || "",
      minSalary: profile.min_salary || "",
      education,
      skills: profile.skills || [],
      company: company || "your team",
      roleTitle: roleTitle || "this role",
      location:
        (profile.preferred_locations && profile.preferred_locations[0]) ||
        li?.location ||
        user.center ||
        "",
    });

    const coreFields = [
      { key: "fullName", label: "Full Name", value: fullName },
      { key: "email", label: "Email Address", value: profile.email || user.email || "" },
      { key: "phone", label: "Phone Number", value: profile.phone || user.phone || "" },
      { key: "linkedin", label: "LinkedIn Profile", value: linkedin },
      { key: "experience", label: "Total Experience", value: experience },
      { key: "currentRole", label: "Current Role & Company", value: [profile.current_designation, profile.current_company].filter(Boolean).join(" at ") },
      { key: "noticePeriod", label: "Notice Period", value: profile.notice_period || "Immediate / 30 Days" },
      { key: "education", label: "Education", value: education },
      { key: "skills", label: "Top Matched Skills", value: (generated.relevantTech.length > 0 ? generated.relevantTech : profile.skills).slice(0, 10).join(", ") },
    ].filter((f) => Boolean(f.value && f.value.trim()));

    return NextResponse.json({
      ok: true,
      atsPlatform,
      applyUrl,
      company: company || "Hiring Team",
      roleTitle: roleTitle || "Software Engineer",
      resumeFilename: profile.resume_filename || "",
      resumeDownloadUrl: `/api/student/resume/${user.id}`,
      coreFields,
      questions,
      coverLetter: generated.body,
      subject: generated.subject,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to prepare external form" },
      { status: 500 }
    );
  }
}
