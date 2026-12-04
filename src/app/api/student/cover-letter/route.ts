import fs from "node:fs";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ensureLinkedInProfileSync, parseStoredLinkedInProfile } from "@/lib/linkedin-profile";
import { extractTextFromBuffer } from "@/lib/resume-parser";
import {
  backfillStudentApplicationCoverLetters,
  generateTailoredCoverLetter,
  type CoverLetterCandidateInput,
  type CoverLetterStyle,
  type CoverLetterTargetContext,
} from "@/lib/cover-letter-engine";

function safeParseArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

function normalizeStyle(raw?: string | null): CoverLetterStyle {
  if (raw === "technical" || raw === "concise" || raw === "executive") {
    return raw;
  }
  return "executive";
}

function loadCandidateProfileForCoverLetter(userId: number): CoverLetterCandidateInput | null {
  const linkedinProfile = ensureLinkedInProfileSync(userId);
  const db = getDb();
  const row = db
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
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) return null;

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

  const storedLinkedIn = parseStoredLinkedInProfile(row.linkedin_profile_json);
  const effectiveLinkedIn =
    linkedinProfile.synced || linkedinProfile.experience.length > 0
      ? linkedinProfile
      : storedLinkedIn;

  return {
    user_id: Number(row.user_id),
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
    skills: safeParseArray(row.skills_json),
    target_roles: safeParseArray(row.target_roles_json),
    preferred_locations: safeParseArray(row.preferred_locations_json),
    experience_level: String(row.experience_level || "Fresher / Entry Level"),
    email_subject_template: String(row.email_subject_template || ""),
    email_body_template: String(row.email_body_template || ""),
    linkedin_profile: effectiveLinkedIn,
  };
}

function resolveTargetFromParams(params: {
  profile: CoverLetterCandidateInput;
  userId: number;
  isAdmin: boolean;
  applicationId?: number | null;
  jobId?: number | null;
  hrContactId?: number | null;
  customRole?: string;
  customCompany?: string;
  customJd?: string;
  customTags?: string[];
  customLocation?: string;
}): { target: CoverLetterTargetContext; linkedAppId: number | null } {
  const db = getDb();
  let effectiveJobId = params.jobId || null;
  let effectiveHrId = params.hrContactId || null;
  let appCompany = "";
  let appRole = "";
  let appChannel = "";
  let linkedAppId: number | null = null;

  if (params.applicationId) {
    const appRow = (
      params.isAdmin
        ? db.prepare("SELECT * FROM applications WHERE id = ?").get(params.applicationId)
        : db
            .prepare("SELECT * FROM applications WHERE id = ? AND student_id = ?")
            .get(params.applicationId, params.userId)
    ) as Record<string, unknown> | undefined;

    if (appRow) {
      linkedAppId = Number(appRow.id);
      if (!effectiveJobId && appRow.job_id) effectiveJobId = Number(appRow.job_id);
      if (!effectiveHrId && appRow.hr_contact_id) effectiveHrId = Number(appRow.hr_contact_id);
      appCompany = String(appRow.company || "");
      appRole = String(appRow.role_title || "");
      appChannel = String(appRow.channel || "");
    }
  }

  if (effectiveJobId) {
    const jobRow = db.prepare("SELECT * FROM jobs WHERE id = ?").get(effectiveJobId) as
      | Record<string, unknown>
      | undefined;
    if (jobRow) {
      return {
        linkedAppId,
        target: {
          company: params.customCompany?.trim() || String(jobRow.company || appCompany),
          roleTitle: params.customRole?.trim() || String(jobRow.title || appRole),
          jobDescription: params.customJd?.trim() || String(jobRow.description || ""),
          jobTags:
            params.customTags && params.customTags.length > 0
              ? params.customTags
              : safeParseArray(jobRow.tags_json),
          location: params.customLocation?.trim() || String(jobRow.location || ""),
          channel: appChannel || String(jobRow.source || "external_ats"),
        },
      };
    }
  }

  if (effectiveHrId) {
    const hrRow = db.prepare("SELECT * FROM hr_contacts WHERE id = ?").get(effectiveHrId) as
      | Record<string, unknown>
      | undefined;
    if (hrRow) {
      const hrNotesText = `${String(hrRow.notes || "")} ${String(hrRow.source_file || "")}`.trim();
      const inferredRole =
        params.customRole?.trim() ||
        appRole ||
        params.profile.target_roles?.[0] ||
        (/salesforce/i.test(`${String(hrRow.company_type || "")} ${hrNotesText}`)
          ? "Salesforce Developer / Administrator"
          : "Software Engineer");

      return {
        linkedAppId,
        target: {
          company: params.customCompany?.trim() || String(hrRow.company || appCompany),
          roleTitle: inferredRole,
          jobDescription: params.customJd?.trim() || "",
          jobTags: params.customTags || [],
          location: params.customLocation?.trim() || String(hrRow.location || "India"),
          companyType: String(hrRow.company_type || ""),
          hrNotes: hrNotesText,
          channel: appChannel || "hr_email",
        },
      };
    }
  }

  return {
    linkedAppId,
    target: {
      company: params.customCompany?.trim() || appCompany || "Hiring Organization",
      roleTitle:
        params.customRole?.trim() ||
        appRole ||
        params.profile.target_roles?.[0] ||
        "Software Engineer",
      jobDescription: params.customJd?.trim() || "",
      jobTags: params.customTags || [],
      location: params.customLocation?.trim() || "India / Remote",
      channel: appChannel || "external_ats",
    },
  };
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const jobIdParam = searchParams.get("jobId");
    const hrContactIdParam = searchParams.get("hrContactId");
    const applicationIdParam = searchParams.get("applicationId");
    const studentIdParam = searchParams.get("studentId");
    const style = normalizeStyle(searchParams.get("style"));

    const targetUserId =
      user.role === "admin" && studentIdParam ? Number(studentIdParam) : user.id;

    let profile = loadCandidateProfileForCoverLetter(targetUserId);
    if (!profile && user.role === "admin") {
      const db = getDb();
      const firstStudent = db
        .prepare("SELECT id FROM users WHERE role = 'student' ORDER BY id ASC LIMIT 1")
        .get() as { id?: number } | undefined;
      if (firstStudent?.id) {
        profile = loadCandidateProfileForCoverLetter(firstStudent.id);
      }
    }

    if (!profile) {
      return NextResponse.json({ error: "Candidate profile not found" }, { status: 404 });
    }

    const { target } = resolveTargetFromParams({
      profile,
      userId: targetUserId,
      isAdmin: user.role === "admin",
      applicationId: applicationIdParam ? Number(applicationIdParam) : null,
      jobId: jobIdParam ? Number(jobIdParam) : null,
      hrContactId: hrContactIdParam ? Number(hrContactIdParam) : null,
      customRole: searchParams.get("customRole") || undefined,
      customCompany: searchParams.get("customCompany") || undefined,
      customJd: searchParams.get("customJd") || undefined,
    });

    const result = generateTailoredCoverLetter(profile, target, style);
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate cover letter" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const rawBody = await request.json().catch(() => ({}));
    const body = (
      rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) ? rawBody : {}
    ) as {
      action?: "generate" | "regenerate_all_applications";
      studentId?: number;
      applicationId?: number;
      jobId?: number;
      hrContactId?: number;
      customRole?: string;
      customCompany?: string;
      customJd?: string;
      customTags?: string[] | string;
      customLocation?: string;
      style?: CoverLetterStyle;
      saveToApplication?: boolean;
    };

    if (body.action === "regenerate_all_applications") {
      const targetStudentId =
        user.role === "admin"
          ? body.studentId
            ? Number(body.studentId)
            : undefined
          : user.id;
      const stats = backfillStudentApplicationCoverLetters(targetStudentId);
      return NextResponse.json({ ok: true, ...stats });
    }

    const targetUserId =
      user.role === "admin" && body.studentId ? Number(body.studentId) : user.id;
    const profile = loadCandidateProfileForCoverLetter(targetUserId);
    if (!profile) {
      return NextResponse.json({ error: "Candidate profile not found" }, { status: 404 });
    }

    const parsedCustomTags = Array.isArray(body.customTags)
      ? body.customTags.map(String).filter(Boolean)
      : typeof body.customTags === "string"
        ? safeParseArray(body.customTags)
        : undefined;

    const style = normalizeStyle(body.style);
    const { target, linkedAppId } = resolveTargetFromParams({
      profile,
      userId: targetUserId,
      isAdmin: user.role === "admin",
      applicationId: body.applicationId ? Number(body.applicationId) : null,
      jobId: body.jobId ? Number(body.jobId) : null,
      hrContactId: body.hrContactId ? Number(body.hrContactId) : null,
      customRole: body.customRole,
      customCompany: body.customCompany,
      customJd: body.customJd,
      customTags: parsedCustomTags,
      customLocation: body.customLocation,
    });

    const result = generateTailoredCoverLetter(profile, target, style);

    let applicationUpdated = false;
    if (linkedAppId && body.saveToApplication !== false) {
      const db = getDb();
      db.prepare(
        `UPDATE applications
         SET cover_letter = ?,
             email_subject = ?,
             matched_skills_json = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        result.body,
        result.subject,
        JSON.stringify(result.relevantTech),
        linkedAppId
      );
      applicationUpdated = true;
    }

    return NextResponse.json({ ok: true, result, applicationUpdated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate cover letter" },
      { status: 500 }
    );
  }
}
