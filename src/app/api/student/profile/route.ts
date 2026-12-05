import { NextResponse } from "next/server";
import { getCurrentUser, setSessionCookie } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getStudentProfileById, safeJsonArray } from "@/lib/job-engine";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import {
  sanitizeLinkedInUrl,
  syncLinkedInProfileForStudent,
  syncStoredLinkedInProfileWithEdits,
} from "@/lib/linkedin-profile";
import { isCorruptedFieldValue, normalizeAndDedupeSkills } from "@/lib/resume-parser";
import { generateTailoredCoverLetter } from "@/lib/cover-letter-engine";
import { publishRealtimeEvent, type RealtimeEventType } from "@/lib/realtime-bus";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import { hasWorkingProfessionalSignals } from "@/lib/track-regulation";

export const dynamic = "force-dynamic";

function asOptionalString(val: unknown): string | null {
  if (typeof val === "string") return val;
  if (typeof val === "number" && Number.isFinite(val)) return String(val);
  return null;
}

function asOptionalStringArray(val: unknown): string[] | null {
  if (!Array.isArray(val)) return null;
  return val
    .map((item) => (typeof item === "string" || typeof item === "number" ? String(item).trim() : ""))
    .filter(Boolean);
}

function asOptionalFiniteInt(val: unknown): number | null {
  if (typeof val === "number") {
    return Number.isFinite(val) ? Math.trunc(val) : null;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
  }
  return null;
}

function ensureDualPersonaColumns(db: ReturnType<typeof getDb>) {
  const migrations = [
    "ALTER TABLE student_profiles ADD COLUMN candidate_track TEXT DEFAULT 'student_passout'",
    "ALTER TABLE student_profiles ADD COLUMN cgpa TEXT DEFAULT ''",
    "ALTER TABLE student_profiles ADD COLUMN active_backlogs INTEGER DEFAULT 0",
    "ALTER TABLE student_profiles ADD COLUMN academic_projects_json TEXT DEFAULT '[]'",
    "ALTER TABLE student_profiles ADD COLUMN internship_summary TEXT DEFAULT ''",
    "ALTER TABLE student_profiles ADD COLUMN years_of_experience TEXT DEFAULT ''",
    "ALTER TABLE student_profiles ADD COLUMN current_company TEXT DEFAULT ''",
    "ALTER TABLE student_profiles ADD COLUMN current_designation TEXT DEFAULT ''",
    "ALTER TABLE student_profiles ADD COLUMN current_ctc TEXT DEFAULT ''",
    "ALTER TABLE student_profiles ADD COLUMN notice_period TEXT DEFAULT 'Immediate / 30 Days'",
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }
}

function readPersonaFieldsFromDb(db: ReturnType<typeof getDb>, userId: number) {
  ensureDualPersonaColumns(db);
  const row = db
    .prepare(
      `SELECT resume_text, candidate_track, cgpa, active_backlogs, academic_projects_json,
              internship_summary, years_of_experience, current_company, current_designation,
              current_ctc, notice_period
       FROM student_profiles
       WHERE user_id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;

  const rawTrack = String(row?.candidate_track || "student_passout");
  const candidate_track: "student_passout" | "working_professional" =
    rawTrack === "working_professional" ? "working_professional" : "student_passout";

  return {
    resume_text: String(row?.resume_text || "").slice(0, 6000),
    candidate_track,
    cgpa: String(row?.cgpa || ""),
    active_backlogs: Number(row?.active_backlogs || 0),
    academic_projects: safeJsonArray(row?.academic_projects_json),
    internship_summary: String(row?.internship_summary || ""),
    years_of_experience: String(row?.years_of_experience || ""),
    current_company: String(row?.current_company || ""),
    current_designation: String(row?.current_designation || ""),
    current_ctc: String(row?.current_ctc || ""),
    notice_period: String(row?.notice_period || "Immediate / 30 Days"),
  };
}

export async function GET() {
  try {
    const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  let profile = getStudentProfileById(user.id);
  if (!profile) {
    db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(user.id);
    profile = getStudentProfileById(user.id);
  }
  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }
  const extra = readPersonaFieldsFromDb(db, user.id);

  const defaultRole =
    profile.target_roles[0] ||
    profile.linkedin_profile?.openToRoles?.[0] ||
    "Software Engineer";

  const enrichedProfile = {
    ...profile,
    ...extra,
  };

  const generated = generateTailoredCoverLetter(
    enrichedProfile,
    {
      company: "Hiring Team",
      roleTitle: defaultRole,
      channel: "portal",
    },
    "executive"
  );

  return NextResponse.json({
    ok: true,
    profile: enrichedProfile,
    resume_text: extra.resume_text,
    candidate_track: extra.candidate_track,
    default_cover_letter: generated.body,
    default_subject: generated.subject,
    relevant_tech: generated.relevantTech,
    experience_highlights: generated.experienceHighlights,
    linkedin_companies: generated.linkedinCompanies,
    certifications: generated.certifications,
    sources_used: generated.sourcesUsed,
  });
  } catch (err) {
    console.error("[API /api/student/profile GET] Error:", err);
    return NextResponse.json({ error: "Failed to load student profile" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json({ error: "Request body must be a JSON object" }, { status: 400 });
  }

  try {
    const body = rawBody as {
      full_name?: string;
      phone?: string;
      college_branch?: string;
      graduation_year?: string;
      center?: string;
      linkedin_url?: string;
      linkedin_connected?: boolean;
      naukri_url?: string;
      naukri_connected?: boolean;
      headline?: string;
      skills?: string[];
      target_roles?: string[];
      preferred_locations?: string[];
      experience_level?: string;
      min_salary?: string;
      auto_apply_enabled?: boolean;
      daily_limit?: number;
      min_match_score?: number;
      onboarding_completed?: boolean;
      smtp_host?: string;
      smtp_port?: number;
      smtp_user?: string;
      smtp_pass?: string;
      email_subject_template?: string;
      email_body_template?: string;
      candidate_track?: "student_passout" | "working_professional";
      cgpa?: string;
      active_backlogs?: number;
      academic_projects?: string[] | string;
      internship_summary?: string;
      years_of_experience?: string;
      current_company?: string;
      current_designation?: string;
      current_ctc?: string;
      notice_period?: string;
    };

    let normalizedSmtpPort: number | null = null;
    if (body.smtp_port !== undefined && body.smtp_port !== null && String(body.smtp_port).trim() !== "") {
      const parsedPort = asOptionalFiniteInt(body.smtp_port);
      if (parsedPort === null || parsedPort < 0 || parsedPort > 65535) {
        return NextResponse.json(
          { error: "Invalid SMTP port. Must be a number between 1 and 65535." },
          { status: 400 }
        );
      }
      normalizedSmtpPort = parsedPort > 0 ? parsedPort : null;
    }

    const db = getDb();
    ensureDualPersonaColumns(db);

    const prevUserRow = db
      .prepare("SELECT linkedin_url FROM users WHERE id = ? LIMIT 1")
      .get(user.id) as { linkedin_url?: string } | undefined;
    const prevLinkedInUrl = sanitizeLinkedInUrl(String(prevUserRow?.linkedin_url || "")).publicUrl;

    const rawLinkedIn = asOptionalString(body.linkedin_url);
    const cleanedLinkedIn =
      rawLinkedIn !== null ? sanitizeLinkedInUrl(rawLinkedIn).publicUrl : null;

    const rawCollegeBranch = asOptionalString(body.college_branch);
    const sanitizedCollegeBranch =
      rawCollegeBranch !== null
        ? isCorruptedFieldValue(rawCollegeBranch)
          ? ""
          : rawCollegeBranch.trim()
        : null;

    db.prepare(
      `UPDATE users
       SET full_name = COALESCE(?, full_name),
           phone = COALESCE(?, phone),
           college_branch = COALESCE(?, college_branch),
           graduation_year = COALESCE(?, graduation_year),
           center = COALESCE(?, center),
           linkedin_url = COALESCE(?, linkedin_url),
           linkedin_connected = COALESCE(?, linkedin_connected),
           naukri_url = COALESCE(?, naukri_url),
           naukri_connected = COALESCE(?, naukri_connected)
       WHERE id = ?`
    ).run(
      asOptionalString(body.full_name),
      asOptionalString(body.phone),
      sanitizedCollegeBranch,
      asOptionalString(body.graduation_year),
      asOptionalString(body.center),
      cleanedLinkedIn,
      typeof body.linkedin_connected === "boolean" ? (body.linkedin_connected ? 1 : 0) : null,
      asOptionalString(body.naukri_url),
      typeof body.naukri_connected === "boolean" ? (body.naukri_connected ? 1 : 0) : null,
      user.id
    );

    let normalizedTrack: "student_passout" | "working_professional" | null =
      body.candidate_track === "student_passout" || body.candidate_track === "working_professional"
        ? body.candidate_track
        : null;

    const normalizedProjectsJson =
      body.academic_projects !== undefined
        ? JSON.stringify(
            Array.isArray(body.academic_projects)
              ? body.academic_projects.map((p) => String(p).trim()).filter(Boolean)
              : String(body.academic_projects)
                  .split(/\r?\n|,/)
                  .map((p) => p.trim())
                  .filter(Boolean)
          )
        : null;

    if (user.role === "student") {
      db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(user.id);
      const prevSmtpRow = db
        .prepare(
          `SELECT smtp_host, smtp_port, smtp_user, smtp_pass, smtp_verified,
                  candidate_track, years_of_experience, current_company,
                  current_designation, current_ctc, experience_level, headline, resume_text
           FROM student_profiles WHERE user_id = ? LIMIT 1`
        )
        .get(user.id) as
        | {
            smtp_host?: string;
            smtp_port?: number;
            smtp_user?: string;
            smtp_pass?: string;
            smtp_verified?: number;
            candidate_track?: string;
            years_of_experience?: string;
            current_company?: string;
            current_designation?: string;
            current_ctc?: string;
            experience_level?: string;
            headline?: string;
            resume_text?: string;
          }
        | undefined;

      const prevTrack = String(prevSmtpRow?.candidate_track || "").trim();
      const incomingHasWorkProSignals = hasWorkingProfessionalSignals({
        years_of_experience: body.years_of_experience,
        experience_level: body.experience_level,
        current_company: body.current_company,
        current_designation: body.current_designation,
        current_ctc: body.current_ctc,
        headline: body.headline,
      });
      const existingHasWorkProSignals = prevSmtpRow
        ? hasWorkingProfessionalSignals(prevSmtpRow)
        : false;

      if (
        normalizedTrack === "student_passout" &&
        (prevTrack === "working_professional" ||
          existingHasWorkProSignals ||
          incomingHasWorkProSignals)
      ) {
        return NextResponse.json(
          {
            error:
              "Working professional or experienced profiles (2+ yrs / current company) cannot switch to the ₹0 Student track.",
            code: "STUDENT_TRACK_RESTRICTED",
          },
          { status: 403 }
        );
      }

      if (
        normalizedTrack !== "working_professional" &&
        prevTrack !== "working_professional" &&
        incomingHasWorkProSignals
      ) {
        normalizedTrack = "working_professional";
      }

      const prevHost = String(prevSmtpRow?.smtp_host || "smtp.gmail.com").trim();
      const prevPort = Number(prevSmtpRow?.smtp_port || 587);
      const prevUser = String(prevSmtpRow?.smtp_user || "").trim();
      const prevPass = prevSmtpRow?.smtp_pass
        ? decryptSecret(String(prevSmtpRow.smtp_pass))
        : "";

      const rawSmtpHost = asOptionalString(body.smtp_host);
      const normalizedSmtpHost = rawSmtpHost !== null ? rawSmtpHost.trim() || prevHost : null;
      const rawSmtpUser = asOptionalString(body.smtp_user);
      const normalizedSmtpUser = rawSmtpUser !== null ? rawSmtpUser.trim() : null;
      const rawSmtpPass = asOptionalString(body.smtp_pass);
      const isMaskedSmtpPlaceholder =
        rawSmtpPass !== null && /^[•*\s]+$/.test(rawSmtpPass);
      const effectiveHostForPass = (normalizedSmtpHost ?? prevHost).toLowerCase();
      const effectiveUserForPass = (normalizedSmtpUser ?? prevUser).toLowerCase();
      const isGmailSmtp =
        effectiveHostForPass.includes("gmail") ||
        effectiveUserForPass.endsWith("@gmail.com") ||
        effectiveUserForPass.endsWith("@googlemail.com");
      const normalizedSmtpPass =
        rawSmtpPass !== null && !isMaskedSmtpPlaceholder
          ? isGmailSmtp
            ? rawSmtpPass.replace(/[\s-]+/g, "")
            : rawSmtpPass.trim()
          : null;
      const normalizedPrevPass = isGmailSmtp ? prevPass.replace(/[\s-]+/g, "") : prevPass.trim();

      const smtpHostChanged =
        normalizedSmtpHost !== null && normalizedSmtpHost.toLowerCase() !== prevHost.toLowerCase();
      const smtpPortChanged =
        normalizedSmtpPort !== null && normalizedSmtpPort !== prevPort;
      const smtpUserChanged =
        normalizedSmtpUser !== null && normalizedSmtpUser.toLowerCase() !== prevUser.toLowerCase();
      const smtpPassChanged =
        normalizedSmtpPass !== null &&
        normalizedSmtpPass !== "" &&
        normalizedSmtpPass !== normalizedPrevPass;
      const smtpCredsChanged =
        smtpHostChanged || smtpPortChanged || smtpUserChanged || smtpPassChanged;

      const normalizedSkills = asOptionalStringArray(body.skills);
      const normalizedTargetRoles = asOptionalStringArray(body.target_roles);
      const normalizedPreferredLocations = asOptionalStringArray(body.preferred_locations);
      const normalizedDailyLimit = asOptionalFiniteInt(body.daily_limit);
      const normalizedMinMatchScore = asOptionalFiniteInt(body.min_match_score);
      const normalizedActiveBacklogs = asOptionalFiniteInt(body.active_backlogs);

      db.prepare(
        `UPDATE student_profiles
         SET headline = COALESCE(?, headline),
             skills_json = COALESCE(?, skills_json),
             target_roles_json = COALESCE(?, target_roles_json),
             preferred_locations_json = COALESCE(?, preferred_locations_json),
             experience_level = COALESCE(?, experience_level),
             min_salary = COALESCE(?, min_salary),
             auto_apply_enabled = COALESCE(?, auto_apply_enabled),
             daily_limit = COALESCE(?, daily_limit),
             min_match_score = COALESCE(?, min_match_score),
             onboarding_completed = COALESCE(?, onboarding_completed),
             smtp_host = COALESCE(?, smtp_host),
             smtp_port = COALESCE(?, smtp_port),
             smtp_user = COALESCE(?, smtp_user),
             smtp_pass = CASE WHEN ? IS NOT NULL AND ? != '' THEN ? ELSE smtp_pass END,
             smtp_verified = CASE WHEN ? = 1 THEN 0 ELSE smtp_verified END,
             email_subject_template = COALESCE(?, email_subject_template),
             email_body_template = COALESCE(?, email_body_template),
             candidate_track = COALESCE(?, candidate_track),
             cgpa = COALESCE(?, cgpa),
             active_backlogs = COALESCE(?, active_backlogs),
             academic_projects_json = COALESCE(?, academic_projects_json),
             internship_summary = COALESCE(?, internship_summary),
             years_of_experience = COALESCE(?, years_of_experience),
             current_company = COALESCE(?, current_company),
             current_designation = COALESCE(?, current_designation),
             current_ctc = COALESCE(?, current_ctc),
             notice_period = COALESCE(?, notice_period),
             updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(
        asOptionalString(body.headline),
        normalizedSkills !== null ? JSON.stringify(normalizeAndDedupeSkills(normalizedSkills)) : null,
        normalizedTargetRoles !== null ? JSON.stringify(normalizedTargetRoles) : null,
        normalizedPreferredLocations !== null ? JSON.stringify(normalizedPreferredLocations) : null,
        asOptionalString(body.experience_level),
        asOptionalString(body.min_salary),
        typeof body.auto_apply_enabled === "boolean" ? (body.auto_apply_enabled ? 1 : 0) : null,
        normalizedDailyLimit !== null ? Math.max(1, Math.min(100, normalizedDailyLimit)) : null,
        normalizedMinMatchScore !== null
          ? Math.max(10, Math.min(95, normalizedMinMatchScore))
          : null,
        typeof body.onboarding_completed === "boolean"
          ? body.onboarding_completed
            ? 1
            : 0
          : null,
        normalizedSmtpHost,
        normalizedSmtpPort,
        normalizedSmtpUser,
        normalizedSmtpPass,
        normalizedSmtpPass,
        normalizedSmtpPass ? encryptSecret(normalizedSmtpPass) : null,
        smtpCredsChanged ? 1 : 0,
        asOptionalString(body.email_subject_template),
        asOptionalString(body.email_body_template),
        normalizedTrack,
        asOptionalString(body.cgpa),
        normalizedActiveBacklogs !== null ? Math.max(0, normalizedActiveBacklogs) : null,
        normalizedProjectsJson,
        asOptionalString(body.internship_summary),
        asOptionalString(body.years_of_experience),
        asOptionalString(body.current_company),
        asOptionalString(body.current_designation),
        asOptionalString(body.current_ctc),
        asOptionalString(body.notice_period),
        user.id
      );
    }

    if (user.role === "student") {
      try {
        if (cleanedLinkedIn && cleanedLinkedIn !== prevLinkedInUrl) {
          await syncLinkedInProfileForStudent(user.id, { linkedinUrl: cleanedLinkedIn });
        }
        // Always keep linkedin_profile_json synchronized with manual profile & persona edits
        syncStoredLinkedInProfileWithEdits(user.id);
      } catch {
        // Non-blocking LinkedIn enrichment
      }
    }

    if (normalizedTrack) {
      try {
        publishRealtimeEvent({
          type: "persona_updated" as RealtimeEventType,
          userId: user.id,
          data: { candidateTrack: normalizedTrack },
        });
        publishRealtimeEvent({
          type: "subscription_updated",
          userId: user.id,
          data: {
            candidateTrack: normalizedTrack,
            planId: normalizedTrack === "student_passout" ? "student_full_access" : undefined,
          },
        });
      } catch {
        // Non-blocking SSE broadcast
      }
    }

    const updatedProfile = getStudentProfileById(user.id);
    const extra = readPersonaFieldsFromDb(db, user.id);

    try {
      await setSessionCookie(user.id, user.role);
    } catch {
      // Non-blocking session cookie refresh
    }
    await saveServerlessStateOverlay(user.id);

    return NextResponse.json({
      ok: true,
      profile: updatedProfile ? { ...updatedProfile, ...extra } : null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update profile" },
      { status: 500 }
    );
  }
}
