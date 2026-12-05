import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import { extractSkillsFromText } from "@/lib/resume-parser";
import { detectWorkingProfessionalSignals } from "@/lib/track-regulation";
import {
  findExistingWorkProIdentityMatch,
  isEducationalEmail,
} from "@/lib/track-enforcement";

function formatGradLabelForHeadline(raw: string): string {
  const trimmed = (raw || "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!iso) return trimmed || "2026";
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
  const mIdx = Math.max(0, Math.min(11, Number(iso[2]) - 1));
  return `${months[mIdx]} ${iso[1]}`;
}

function inferStudentRolesFromBranch(branchRaw: string): string[] {
  const b = (branchRaw || "").toLowerCase();
  if (/\b(data|ai\b|ml\b|machine\s*learning|artificial\s*intelligence|analytics|statistics)\b/i.test(b)) {
    return ["Data Analyst", "AI / ML Engineer"];
  }
  if (/\b(ece|eee|electronics|electrical|vlsi|instrumentation|telecom|embedded)\b/i.test(b)) {
    return ["Embedded / Software Engineer", "Associate Engineer"];
  }
  if (/\b(civil|mech|mechanical|automobile|chemical|aerospace|production|metallurgy)\b/i.test(b)) {
    return ["Graduate Engineer Trainee"];
  }
  if (/\b(b\.?\s*com|m\.?\s*com|mba|bba|finance|commerce|management|marketing|economics)\b/i.test(b)) {
    return ["Business Analyst", "Operations Associate"];
  }
  if (/\b(salesforce|crm)\b/i.test(b)) {
    return ["Salesforce Developer", "Salesforce Administrator"];
  }
  return ["Software Engineer", "Full Stack Developer"];
}

function ensurePersonaColumnsForRegister(db: ReturnType<typeof getDb>) {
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
    "ALTER TABLE student_profiles ADD COLUMN plan_tier TEXT DEFAULT 'student_full_access'",
    "ALTER TABLE student_profiles ADD COLUMN student_verification_status TEXT DEFAULT 'unverified'",
    "ALTER TABLE student_profiles ADD COLUMN student_verified_via TEXT DEFAULT ''",
    "ALTER TABLE student_profiles ADD COLUMN track_locked INTEGER DEFAULT 0",
    "ALTER TABLE student_profiles ADD COLUMN track_locked_reason TEXT DEFAULT ''",
    "ALTER TABLE student_profiles ADD COLUMN abuse_flag_count INTEGER DEFAULT 0",
    "ALTER TABLE student_profiles ADD COLUMN abuse_flags_json TEXT DEFAULT '[]'",
    "ALTER TABLE student_profiles ADD COLUMN resume_hash TEXT DEFAULT ''",
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`register:${ip}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many signup attempts. Try again in ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }

  try {
    const body = rawBody as {
      email?: string;
      password?: string;
      full_name?: string;
      phone?: string;
      college_branch?: string;
      graduation_year?: string;
      center?: string;
      linkedin_url?: string;
      naukri_url?: string;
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
    };

    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const email = (body.email || "").trim().toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const fullName = (body.full_name || "").trim();

    if (!email || !password || !fullName) {
      return NextResponse.json(
        { error: "Full name, email, and password are required." },
        { status: 400 }
      );
    }

    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const db = getDb();
    ensurePersonaColumnsForRegister(db);

    const existing = db.prepare("SELECT id FROM users WHERE lower(email) = ?").get(email);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const signalResult = detectWorkingProfessionalSignals({
      years_of_experience: body.years_of_experience,
      current_company: body.current_company,
      current_designation: body.current_designation,
      current_ctc: body.current_ctc,
      graduation_year: body.graduation_year,
    });
    const identityMatch = findExistingWorkProIdentityMatch(db, {
      phone: body.phone,
      linkedinUrl: body.linkedin_url,
    });
    const forcedWorkPro =
      body.candidate_track !== "working_professional" &&
      (signalResult.isWorkingPro || identityMatch.matched);
    const forcedReason = signalResult.isWorkingPro
      ? `Signup signals detected: ${signalResult.reasons.join(", ")}`
      : identityMatch.matched
        ? `Identity matched existing working professional (${identityMatch.reason})`
        : "";

    const candidateTrack: "student_passout" | "working_professional" =
      body.candidate_track === "working_professional" || forcedWorkPro
        ? "working_professional"
        : "student_passout";

    const eduVerified = candidateTrack === "student_passout" && isEducationalEmail(email);
    const studentVerificationStatus = forcedWorkPro
      ? "flagged_experienced"
      : eduVerified
        ? "verified"
        : "unverified";
    const studentVerifiedVia = eduVerified ? "edu_email" : "";
    const trackLocked = forcedWorkPro ? 1 : 0;

    const hash = bcrypt.hashSync(password, 10);
    const linkedinUrl = (body.linkedin_url || "").trim();
    const naukriUrl = (body.naukri_url || "").trim();
    const collegeBranch = (body.college_branch || (candidateTrack === "working_professional" ? (body.current_designation || "Engineering") : "")).trim();
    const graduationYear = (body.graduation_year || "2026").trim();
    const center = (body.center || "").trim() || "Remote / Global";
    const phone = (body.phone || "").trim();

    const cgpa = (body.cgpa || "").trim();
    const activeBacklogs =
      typeof body.active_backlogs === "number" ? Math.max(0, body.active_backlogs) : 0;
    const academicProjectsJson = JSON.stringify(
      Array.isArray(body.academic_projects) ? body.academic_projects : []
    );
    const internshipSummary = (body.internship_summary || "").trim();
    const yearsOfExperience = (body.years_of_experience || "").trim();
    const currentCompany = (body.current_company || "").trim();
    const currentDesignation = (body.current_designation || "").trim();
    const currentCtc = (body.current_ctc || "").trim();
    const noticePeriod = (body.notice_period || "Immediate / 30 Days").trim();

    const experienceLevel =
      candidateTrack === "student_passout"
        ? "Graduating Student / Fresher"
        : yearsOfExperience && currentDesignation
          ? `${yearsOfExperience} (${currentDesignation})`
          : yearsOfExperience || currentDesignation || "Working Professional";

    const gradLabel = formatGradLabelForHeadline(graduationYear);
    const generatedHeadline =
      candidateTrack === "student_passout"
        ? `${fullName} — ${collegeBranch || "Graduating Student"} (Class of ${gradLabel})`
        : `${currentDesignation || "Software Engineer"}${
            currentCompany ? ` at ${currentCompany}` : ""
          }${yearsOfExperience ? ` (${yearsOfExperience})` : ""}`;

    const defaultTargetRoles =
      candidateTrack === "working_professional"
        ? currentDesignation
          ? [currentDesignation]
          : ["Software Engineer"]
        : inferStudentRolesFromBranch(collegeBranch);

    const initialSkills =
      candidateTrack === "working_professional"
        ? extractSkillsFromText([currentDesignation, currentCompany].filter(Boolean).join(" "))
        : extractSkillsFromText(
            [
              collegeBranch,
              internshipSummary,
              ...(Array.isArray(body.academic_projects) ? body.academic_projects : []),
            ]
              .filter(Boolean)
              .join(" ")
          );

    let userId = 0;
    db.exec("BEGIN");
    try {
      const res = db
        .prepare(
          `INSERT INTO users (email, password_hash, full_name, phone, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, college_branch, graduation_year, center)
           VALUES (?, ?, ?, ?, 'student', ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          email,
          hash,
          fullName,
          phone,
          linkedinUrl,
          linkedinUrl ? 1 : 0,
          naukriUrl,
          naukriUrl ? 1 : 0,
          collegeBranch,
          graduationYear,
          center
        );

      userId = Number(res.lastInsertRowid);
      const planTier =
        candidateTrack === "student_passout" ? "student_full_access" : "free_trial";

      db.prepare(
        `INSERT INTO student_profiles (
           user_id, headline, skills_json, target_roles_json, preferred_locations_json,
           experience_level, candidate_track, cgpa, active_backlogs, academic_projects_json,
           internship_summary, years_of_experience, current_company, current_designation,
           current_ctc, notice_period, plan_tier,
           student_verification_status, student_verified_via, track_locked, track_locked_reason
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        userId,
        generatedHeadline,
        JSON.stringify(initialSkills),
        JSON.stringify(defaultTargetRoles),
        JSON.stringify(["Bengaluru", "Hyderabad", "Pune", "Remote"]),
        experienceLevel,
        candidateTrack,
        cgpa,
        activeBacklogs,
        academicProjectsJson,
        internshipSummary,
        yearsOfExperience,
        currentCompany,
        currentDesignation,
        currentCtc,
        noticePeriod,
        planTier,
        studentVerificationStatus,
        studentVerifiedVia,
        trackLocked,
        forcedReason
      );
      db.exec("COMMIT");
    } catch (txErr) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // ignore rollback error
      }
      throw txErr;
    }

    if (candidateTrack === "student_passout") {
      try {
        db.exec(`
          CREATE TABLE IF NOT EXISTS subscriptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER UNIQUE NOT NULL,
            plan_id TEXT NOT NULL DEFAULT 'free_trial',
            status TEXT NOT NULL DEFAULT 'active',
            price_inr INTEGER DEFAULT 0,
            job_apply_limit INTEGER DEFAULT 25,
            hr_outreach_limit INTEGER DEFAULT 5,
            started_at TEXT DEFAULT (datetime('now')),
            expires_at TEXT DEFAULT (datetime('now', '+30 days')),
            auto_renew INTEGER DEFAULT 1,
            payment_method TEXT DEFAULT '',
            last_transaction_ref TEXT DEFAULT '',
            updated_at TEXT DEFAULT (datetime('now'))
          );
        `);
        db.prepare(
          `INSERT INTO subscriptions (
             user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
             started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at
           )
           VALUES (?, 'student_full_access', 'active', 0, -1, -1, datetime('now'), datetime('now', '+365 days'), 1, 'campus_sponsored', 'STUDENT-FULL-ACCESS', datetime('now'))
           ON CONFLICT(user_id) DO UPDATE SET
             plan_id = 'student_full_access',
             status = 'active',
             price_inr = 0,
             job_apply_limit = -1,
             hr_outreach_limit = -1,
             expires_at = datetime('now', '+365 days'),
             updated_at = datetime('now')`
        ).run(userId);
      } catch {
        // Subscription engine will also auto-grant student_full_access for student_passout
      }
    }

    await setSessionCookie(userId, "student");
    await saveServerlessStateOverlay(userId);

    return NextResponse.json(
      {
        user: {
          id: userId,
          email,
          full_name: fullName,
          role: "student",
          candidate_track: candidateTrack,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[Auth Register] Unhandled error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Registration failed" },
      { status: 500 }
    );
  }
}
