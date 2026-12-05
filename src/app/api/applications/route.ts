import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getDb,
  RESUMES_DIR,
  SUBMITTED_STATUSES_SET,
  VERIFIED_SUBMITTED_SQL,
} from "@/lib/db";
import {
  getStudentProfileById,
  safeJsonArray,
  scoreJobForStudent,
} from "@/lib/job-engine";
import {
  backfillStudentApplicationCoverLetters,
  generateTailoredCoverLetter,
} from "@/lib/cover-letter-engine";
import { inferJobCategory } from "@/lib/rn-centers";
import { cleanupFalsePositiveGmailData } from "@/lib/imap-reply-sync";
import { sendHrEmail } from "@/lib/email-service";
import { resolveRequiredResumeAttachment } from "@/lib/pdf-resume-builder";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import { checkQuotaForStudent } from "@/lib/subscriptions";
import { classifyJobExperienceTier } from "@/lib/track-regulation";
import { recordExperiencedRoleAttempt } from "@/lib/track-enforcement";

function hasUploadedResumeForUser(db: ReturnType<typeof getDb>, userId: number): boolean {
  const row = db
    .prepare(
      `SELECT resume_filename, resume_path, resume_text, LENGTH(resume_blob) as blob_len
       FROM student_profiles WHERE user_id = ? LIMIT 1`
    )
    .get(userId) as
    | {
        resume_filename?: string;
        resume_path?: string;
        resume_text?: string;
        blob_len?: number | null;
      }
    | undefined;
  if (!row) return false;
  const resumePath = String(row.resume_path || "").trim();
  if (resumePath) {
    const candidates = path.isAbsolute(resumePath)
      ? [resumePath, path.join(RESUMES_DIR, path.basename(resumePath))]
      : [path.join(RESUMES_DIR, resumePath), path.join(process.cwd(), resumePath)];
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).size > 0) {
          return true;
        }
      } catch {
        // ignore fs error
      }
    }
  }
  if (Number(row.blob_len || 0) > 0) return true;
  const filename = String(row.resume_filename || "").trim();
  const text = String(row.resume_text || "").trim();
  return filename !== "" && text.length >= 50;
}

declare global {
  // eslint-disable-next-line no-var
  var __apcCoverLettersUpgradedV7: boolean | undefined;
}

export async function GET() {
  try {
    const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();

  if (user.role === "student") {
    try {
      cleanupFalsePositiveGmailData(user.id);
    } catch {
      // Non-fatal cleanup
    }
  }

  if (!globalThis.__apcCoverLettersUpgradedV7) {
    globalThis.__apcCoverLettersUpgradedV7 = true;
    try {
      const legacyCheck =
        user.role === "student"
          ? (db
              .prepare(
                "SELECT id FROM applications WHERE student_id = ? AND cover_letter LIKE '%candidate with skills in%' LIMIT 1"
              )
              .get(user.id) as { id?: number } | undefined)
          : (db
              .prepare(
                "SELECT id FROM applications WHERE cover_letter LIKE '%candidate with skills in%' LIMIT 1"
              )
              .get() as { id?: number } | undefined);
      if (legacyCheck?.id) {
        backfillStudentApplicationCoverLetters(user.role === "student" ? user.id : undefined);
      }
    } catch (err) {
      console.error("Cover letter V7 lazy upgrade warning:", err);
    }
  }
  const rows =
    user.role === "admin"
      ? db
          .prepare(
            `SELECT a.*, u.full_name as student_name, u.email as student_email, u.center as student_center,
                    p.resume_filename, p.resume_path
             FROM applications a
             JOIN users u ON u.id = a.student_id
             LEFT JOIN student_profiles p ON p.user_id = a.student_id
             ORDER BY a.id DESC LIMIT 3000`
          )
          .all()
      : db
          .prepare("SELECT * FROM applications WHERE student_id = ? ORDER BY id DESC LIMIT 3000")
          .all(user.id);

  const countRow = (
    user.role === "admin"
      ? db
          .prepare(
            `SELECT
               COUNT(*) as total,
               COALESCE(SUM(CASE WHEN ${VERIFIED_SUBMITTED_SQL} THEN 1 ELSE 0 END), 0) as submitted,
               COALESCE(SUM(CASE WHEN status = 'external_opened' THEN 1 ELSE 0 END), 0) as external_opened,
               COALESCE(SUM(CASE WHEN (hr_replied = 1 OR status IN ('replied', 'interview', 'offer', 'placed')) AND verified_submission = 1 THEN 1 ELSE 0 END), 0) as replied,
               COALESCE(SUM(CASE WHEN (status IN ('interview', 'offer', 'placed') OR interview_round != '') AND verified_submission = 1 THEN 1 ELSE 0 END), 0) as interviews,
               COALESCE(SUM(CASE WHEN status IN ('offer', 'placed') AND verified_submission = 1 THEN 1 ELSE 0 END), 0) as offers,
               COALESCE(SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END), 0) as queued
             FROM applications`
          )
          .get()
      : db
          .prepare(
            `SELECT
               COUNT(*) as total,
               COALESCE(SUM(CASE WHEN ${VERIFIED_SUBMITTED_SQL} THEN 1 ELSE 0 END), 0) as submitted,
               COALESCE(SUM(CASE WHEN status = 'external_opened' THEN 1 ELSE 0 END), 0) as external_opened,
               COALESCE(SUM(CASE WHEN (hr_replied = 1 OR status IN ('replied', 'interview', 'offer', 'placed')) AND verified_submission = 1 THEN 1 ELSE 0 END), 0) as replied,
               COALESCE(SUM(CASE WHEN (status IN ('interview', 'offer', 'placed') OR interview_round != '') AND verified_submission = 1 THEN 1 ELSE 0 END), 0) as interviews,
               COALESCE(SUM(CASE WHEN status IN ('offer', 'placed') AND verified_submission = 1 THEN 1 ELSE 0 END), 0) as offers,
               COALESCE(SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END), 0) as queued
             FROM applications
             WHERE student_id = ?`
          )
          .get(user.id)
  ) as Record<string, unknown> | undefined;

  const counts = {
    total: Number(countRow?.total || 0),
    submitted: Number(countRow?.submitted || 0),
    externalOpened: Number(countRow?.external_opened || 0),
    replied: Number(countRow?.replied || 0),
    interviews: Number(countRow?.interviews || 0),
    offers: Number(countRow?.offers || 0),
    queued: Number(countRow?.queued || 0),
  };

  const applications = rows.map((r) => ({
    id: Number(r.id),
    student_id: Number(r.student_id),
    student_name: r.student_name ? String(r.student_name) : undefined,
    student_email: r.student_email ? String(r.student_email) : undefined,
    student_center: r.student_center ? String(r.student_center) : undefined,
    resume_filename: r.resume_filename ? String(r.resume_filename) : undefined,
    has_resume: Boolean(r.resume_path),
    job_id: r.job_id ? Number(r.job_id) : null,
    hr_contact_id: r.hr_contact_id ? Number(r.hr_contact_id) : null,
    company: String(r.company),
    role_title: String(r.role_title),
    channel: String(r.channel),
    match_score: Number(r.match_score || 0),
    matched_skills: safeJsonArray(r.matched_skills_json),
    cover_letter: String(r.cover_letter || ""),
    email_subject: String(r.email_subject || ""),
    status: String(r.status),
    verified_submission: Boolean(r.verified_submission),
    email_message_id: String(r.email_message_id || ""),
    external_confirmed_at: String(r.external_confirmed_at || ""),
    opened_at: String(r.opened_at || ""),
    apply_url: String(r.apply_url || ""),
    recipient_email: String(r.recipient_email || ""),
    delivery_note: String(r.delivery_note || ""),
    hr_replied: Boolean(r.hr_replied),
    reply_summary: String(r.reply_summary || ""),
    reply_received_at: String(r.reply_received_at || ""),
    interview_round: String(r.interview_round || ""),
    interview_date: String(r.interview_date || ""),
    interview_mode: String(r.interview_mode || ""),
    meeting_link: String(r.meeting_link || ""),
    job_category:
      String(r.job_category || "") || inferJobCategory(String(r.role_title), String(r.company)),
    placed_ctc: String(r.placed_ctc || ""),
    placed_at: String(r.placed_at || ""),
    applied_at: String(r.applied_at),
    updated_at: String(r.updated_at),
  }));

  return NextResponse.json({ applications, counts });
  } catch (err) {
    console.error("[API /api/applications GET] Error:", err);
    return NextResponse.json({ error: "Failed to load applications" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }

  let body: {
    jobId?: number;
    status?: string;
    confirmExternalSubmission?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  try {
    if (!body.jobId) {
      return NextResponse.json({ error: "jobId is required" }, { status: 400 });
    }

    const db = getDb();

  if (user.role === "student") {
    try {
      cleanupFalsePositiveGmailData(user.id);
    } catch {
      // Non-fatal cleanup
    }
  }
    const jobRow = db.prepare("SELECT * FROM jobs WHERE id = ?").get(body.jobId);
    if (!jobRow) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    const profile = getStudentProfileById(user.id, true);
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const job = {
      id: Number(jobRow.id),
      source: String(jobRow.source),
      title: String(jobRow.title),
      company: String(jobRow.company),
      location: String(jobRow.location),
      remote: Boolean(jobRow.remote),
      description: String(jobRow.description),
      tags: safeJsonArray(jobRow.tags_json),
      apply_url: String(jobRow.apply_url),
      hr_email: String(jobRow.hr_email || ""),
    };

    const match = scoreJobForStudent(job, profile);
    if (profile.candidate_track === "student_passout") {
      const tierInfo = classifyJobExperienceTier(job);
      if (tierInfo.tier === "experienced_lateral") {
        const { abuseFlagCount, downgraded } = recordExperiencedRoleAttempt(db, user.id, {
          id: job.id,
          title: job.title,
          company: job.company,
          reason: tierInfo.reason,
        });
        return NextResponse.json(
          {
            error: downgraded
              ? "Repeated attempts to apply for experienced roles detected. Your account has been switched to the Working Professional track."
              : `Student track is restricted to entry-level, intern, and fresher roles. "${job.title}" (${tierInfo.reason}) requires the Working Professional track.`,
            code: "EXPERIENCED_ROLE_BLOCKED_FOR_STUDENT",
            experienceTier: tierInfo.tier,
            abuseFlagCount,
            downgraded,
          },
          { status: 403 }
        );
      }
    }
    const channel =
      job.source === "campus_drive"
        ? "campus_drive"
        : job.source === "linkedin_queue"
          ? "linkedin_assisted"
          : job.source === "naukri_queue"
            ? "naukri_assisted"
            : "external_ats";

    const generated = generateTailoredCoverLetter(profile, {
      company: job.company,
      roleTitle: job.title,
      jobDescription: job.description,
      jobTags: job.tags,
      location: job.location,
      channel,
    });

    const subject = generated.subject;
    const coverLetter = generated.body;
    const alignedSkills =
      generated.relevantTech.length > 0 ? generated.relevantTech : match.matchedSkills;
    const allowedPostStatuses = new Set(["queued", "external_opened", "applied"]);
    if (
      body.status !== undefined &&
      (typeof body.status !== "string" || body.status.trim() === "")
    ) {
      return NextResponse.json(
        { error: "Invalid application status: status cannot be empty" },
        { status: 400 }
      );
    }
    const status =
      typeof body.status === "string"
        ? body.status.trim()
        : channel === "campus_drive"
          ? "applied"
          : "external_opened";
    if (!allowedPostStatuses.has(status)) {
      return NextResponse.json(
        { error: "Invalid initial application status" },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    let verifiedSubmission = 0;
    let openedAt = "";
    let externalConfirmedAt = "";
    let deliveryNote = "";

    if (channel === "campus_drive") {
      if (status === "applied") {
        if (!hasUploadedResumeForUser(db, user.id)) {
          return NextResponse.json(
            {
              error:
                "Please upload your resume (PDF/DOCX) before applying to Campus Drives.",
              code: "RESUME_REQUIRED",
            },
            { status: 400 }
          );
        }
        verifiedSubmission = 1;
        externalConfirmedAt = nowIso;
        deliveryNote = profile.resume_filename
          ? `Applied directly to Campus Drive with resume (${profile.resume_filename})`
          : "Applied directly to Campus Drive with uploaded resume";
      } else if (status === "external_opened") {
        openedAt = nowIso;
        deliveryNote = "Opened external application link (awaiting submission confirmation)";
      } else {
        deliveryNote = "Saved to 1-Click Queue";
      }
    } else {
      if (status === "applied") {
        if (body.confirmExternalSubmission !== true) {
          return NextResponse.json(
            {
              error:
                "External applications require opening the job link and confirming submission (confirmExternalSubmission: true).",
              code: "CONFIRMATION_REQUIRED",
            },
            { status: 400 }
          );
        }
        verifiedSubmission = 1;
        openedAt = nowIso;
        externalConfirmedAt = nowIso;
        deliveryNote = `User confirmed external website submission (${nowIso})`;
      } else if (status === "external_opened") {
        openedAt = nowIso;
        deliveryNote = "Opened external application link (awaiting submission confirmation)";
      } else {
        deliveryNote = "Saved to 1-Click Queue";
      }
    }

    const category = inferJobCategory(job.title, job.company);

    // If applying directly and a recruiter email is available + email is connected, send the original resume to HR
    let resolvedRecipientEmail = job.hr_email;
    if (status === "applied" && verifiedSubmission === 1) {
      let hrEmail =
        job.hr_email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(job.hr_email.trim())
          ? job.hr_email.trim()
          : "";
      if (!hrEmail) {
        const companyKey = job.company.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (companyKey) {
          const hrContacts = db
            .prepare("SELECT company, primary_email FROM hr_contacts WHERE primary_email != ''")
            .all() as Array<{ company?: string; primary_email?: string }>;
          const matchedHr = hrContacts.find(
            (c) =>
              String(c.company || "")
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "") === companyKey &&
              /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.primary_email || "").trim())
          );
          if (matchedHr?.primary_email) {
            hrEmail = matchedHr.primary_email.trim();
          }
        }
      }

      const emailConnected = Boolean(
        (profile.smtp_verified && profile.smtp_user && profile.smtp_pass) ||
          profile.google_gmail_connected
      );
      if (hrEmail && emailConnected) {
        const resumeRes = resolveRequiredResumeAttachment(user.id, profile, user);
        if (resumeRes.ok) {
          const mailRes = await sendHrEmail({
            to: hrEmail,
            subject,
            body: coverLetter,
            replyTo: profile.email,
            studentName: profile.linkedin_profile?.fullName?.trim() || profile.full_name,
            resumePath: resumeRes.source === "disk" ? resumeRes.path : undefined,
            resumeFilename: resumeRes.filename,
            resumeBuffer: resumeRes.bytes,
            resumeContentType: resumeRes.contentType,
            studentSmtp:
              profile.smtp_verified && profile.smtp_user && profile.smtp_pass
                ? {
                    host: profile.smtp_host,
                    port: profile.smtp_port,
                    user: profile.smtp_user,
                    pass: profile.smtp_pass,
                  }
                : undefined,
            googleOAuthUserId: profile.google_gmail_connected ? user.id : undefined,
            requireAttachment: true,
          });
          if (mailRes.success) {
            resolvedRecipientEmail = hrEmail;
            deliveryNote = mailRes.info;
          }
        }
      }
    }

    const existing = db
      .prepare(
        "SELECT id, status, verified_submission, opened_at FROM applications WHERE student_id = ? AND job_id = ?"
      )
      .get(user.id, job.id) as
      | { id: number; status?: string; verified_submission?: number; opened_at?: string }
      | undefined;

    if (existing) {
      const existingIsVerified =
        Number(existing.verified_submission) === 1 &&
        SUBMITTED_STATUSES_SET.has(String(existing.status || ""));
      if (existingIsVerified) {
        return NextResponse.json({
          ok: true,
          id: Number(existing.id),
          status: String(existing.status),
          verified_submission: true,
          alreadySubmitted: true,
          cover_letter: coverLetter,
          email_subject: subject,
          matched_skills: alignedSkills,
        });
      }

      if (verifiedSubmission === 1) {
        const quota = checkQuotaForStudent(user.id, "job", 1);
        if (!quota.isUnlimited && (quota.quotaReached || Number(quota.allowedCount || 0) <= 0)) {
          return NextResponse.json(
            {
              error:
                quota.upgradeMessage ||
                "Job application limit reached for your current plan. Please upgrade to continue.",
              quotaReached: true,
              suggestedUpgrade: quota.suggestedUpgrade ? String(quota.suggestedUpgrade) : "starter_899",
              planId: quota.planId,
            },
            { status: 402 }
          );
        }
      }

      const nextOpenedAt =
        status === "queued"
          ? ""
          : String(existing.opened_at || "") || openedAt;

      db.prepare(
        `UPDATE applications
         SET status = ?,
             verified_submission = ?,
             opened_at = ?,
             external_confirmed_at = ?,
             cover_letter = ?,
             email_subject = ?,
             matched_skills_json = ?,
             delivery_note = ?,
             job_category = ?,
             applied_at = CASE WHEN ? = 1 THEN datetime('now') ELSE applied_at END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        status,
        verifiedSubmission,
        nextOpenedAt,
        externalConfirmedAt,
        coverLetter,
        subject,
        JSON.stringify(alignedSkills),
        deliveryNote,
        category,
        verifiedSubmission,
        Number(existing.id)
      );
      await saveServerlessStateOverlay(user.id);
      try {
        publishRealtimeEvent({
          type: "application_updated",
          userId: user.id,
          data: {
            applicationId: Number(existing.id),
            jobId: job.id,
            status,
            verified_submission: Boolean(verifiedSubmission),
          },
        });
      } catch {
        // non-fatal SSE publish
      }
      return NextResponse.json({
        ok: true,
        id: Number(existing.id),
        status,
        verified_submission: Boolean(verifiedSubmission),
        opened_at: nextOpenedAt,
        external_confirmed_at: externalConfirmedAt,
        cover_letter: coverLetter,
        email_subject: subject,
        matched_skills: alignedSkills,
      });
    }

    if (verifiedSubmission === 1) {
      const quota = checkQuotaForStudent(user.id, "job", 1);
      if (!quota.isUnlimited && (quota.quotaReached || Number(quota.allowedCount || 0) <= 0)) {
        return NextResponse.json(
          {
            error:
              quota.upgradeMessage ||
              "Job application limit reached for your current plan. Please upgrade to continue.",
            quotaReached: true,
            suggestedUpgrade: quota.suggestedUpgrade ? String(quota.suggestedUpgrade) : "starter_899",
            planId: quota.planId,
          },
          { status: 402 }
        );
      }
    }

    const res = db
      .prepare(
        `INSERT INTO applications
          (student_id, job_id, hr_contact_id, company, role_title, channel, match_score, matched_skills_json, cover_letter, email_subject, status, verified_submission, external_confirmed_at, opened_at, apply_url, recipient_email, delivery_note, job_category)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        user.id,
        job.id,
        job.company,
        job.title,
        channel,
        match.score,
        JSON.stringify(alignedSkills),
        coverLetter,
        subject,
        status,
        verifiedSubmission,
        externalConfirmedAt,
        openedAt,
        job.apply_url,
        resolvedRecipientEmail,
        deliveryNote,
        category
      );

    await saveServerlessStateOverlay(user.id);
    try {
      publishRealtimeEvent({
        type: "application_created",
        userId: user.id,
        data: {
          applicationId: Number(res.lastInsertRowid),
          jobId: job.id,
          status,
          verified_submission: Boolean(verifiedSubmission),
        },
      });
    } catch {
      // non-fatal SSE publish
    }
    return NextResponse.json({
      ok: true,
      id: Number(res.lastInsertRowid),
      status,
      verified_submission: Boolean(verifiedSubmission),
      opened_at: openedAt,
      external_confirmed_at: externalConfirmedAt,
      cover_letter: coverLetter,
      email_subject: subject,
      matched_skills: alignedSkills,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save application" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    id?: number;
    jobId?: number;
    company?: string;
    roleTitle?: string;
    applyUrl?: string;
    status?: string;
    confirmExternalSubmission?: boolean;
    hr_replied?: boolean;
    reply_summary?: string;
    interview_round?: string;
    interview_date?: string;
    interview_mode?: string;
    meeting_link?: string;
    placed_ctc?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  try {

    const allowed = new Set([
      "queued",
      "external_opened",
      "applied",
      "replied",
      "interview",
      "offer",
      "placed",
      "rejected",
      "skipped",
      "failed",
    ]);

    if (!body.id && !body.jobId && !(body.company && body.roleTitle)) {
      return NextResponse.json({ error: "Application id or jobId is required" }, { status: 400 });
    }
    if (
      body.status !== undefined &&
      (typeof body.status !== "string" || !allowed.has(body.status.trim()))
    ) {
      return NextResponse.json({ error: "Invalid application status" }, { status: 400 });
    }
    const requestedStatus =
      typeof body.status === "string" ? body.status.trim() : undefined;

    const db = getDb();

  if (user.role === "student") {
    try {
      cleanupFalsePositiveGmailData(user.id);
    } catch {
      // Non-fatal cleanup
    }
  }
    let existing =
      body.id && body.id > 0
        ? user.role === "admin"
          ? db.prepare("SELECT * FROM applications WHERE id = ?").get(body.id)
          : db
              .prepare("SELECT * FROM applications WHERE id = ? AND student_id = ?")
              .get(body.id, user.id)
        : undefined;

    if (!existing && body.jobId && body.jobId > 0) {
      existing =
        user.role === "admin"
          ? db.prepare("SELECT * FROM applications WHERE job_id = ? ORDER BY id DESC LIMIT 1").get(body.jobId)
          : db
              .prepare("SELECT * FROM applications WHERE job_id = ? AND student_id = ? ORDER BY id DESC LIMIT 1")
              .get(body.jobId, user.id);
    }

    if (!existing && body.company && body.roleTitle) {
      existing =
        user.role === "admin"
          ? db
              .prepare(
                "SELECT * FROM applications WHERE LOWER(company) = LOWER(?) AND LOWER(role_title) = LOWER(?) ORDER BY id DESC LIMIT 1"
              )
              .get(body.company.trim(), body.roleTitle.trim())
          : db
              .prepare(
                "SELECT * FROM applications WHERE LOWER(company) = LOWER(?) AND LOWER(role_title) = LOWER(?) AND student_id = ? ORDER BY id DESC LIMIT 1"
              )
              .get(body.company.trim(), body.roleTitle.trim(), user.id);
    }

    if (!existing && user.role === "student" && (Number(body.jobId || 0) > 0 || (body.company && body.roleTitle))) {
      const canCreateExternal =
        requestedStatus === "external_opened" ||
        (Boolean(requestedStatus && SUBMITTED_STATUSES_SET.has(requestedStatus)) &&
          body.confirmExternalSubmission === true);
      if (canCreateExternal) {
        const dbJob =
          body.jobId && body.jobId > 0
            ? (db
                .prepare("SELECT id, company, title, apply_url, hr_email FROM jobs WHERE id = ?")
                .get(body.jobId) as
                | {
                    id: number;
                    company: string;
                    title: string;
                    apply_url: string | null;
                    hr_email: string | null;
                  }
                | undefined)
            : undefined;
        const job =
          dbJob
            ? {
                ...dbJob,
                category: "",
              }
            : body.company && body.roleTitle
              ? {
                  id: Number(body.jobId || 0) || null,
                  company: body.company.trim(),
                  title: body.roleTitle.trim(),
                  apply_url: body.applyUrl || "",
                  hr_email: "",
                  category: "",
                }
              : undefined;
        if (job) {
          const nowIsoCreate = new Date().toISOString();
          const isConfirmedCreate =
            Boolean(requestedStatus && SUBMITTED_STATUSES_SET.has(requestedStatus)) &&
            body.confirmExternalSubmission === true;
          if (isConfirmedCreate) {
            const quota = checkQuotaForStudent(user.id, "job", 1);
            if (!quota.isUnlimited && (quota.quotaReached || Number(quota.allowedCount || 0) <= 0)) {
              return NextResponse.json(
                {
                  error:
                    quota.upgradeMessage ||
                    "Application limit reached for your current plan. Please upgrade to continue.",
                  quotaReached: true,
                  suggestedUpgrade: quota.suggestedUpgrade ? String(quota.suggestedUpgrade) : "starter_899",
                  planId: quota.planId,
                },
                { status: 402 }
              );
            }
          }
          const createStatus = requestedStatus || "external_opened";
          const createVerified = isConfirmedCreate ? 1 : 0;
          const createExternalConfirmedAt = isConfirmedCreate ? nowIsoCreate : "";
          const createDeliveryNote = isConfirmedCreate
            ? "User confirmed external application submission via ApplyPulse Cockpit"
            : "External application site opened via ApplyPulse Cockpit — awaiting user confirmation";
          const insertRes = db
            .prepare(
              `INSERT INTO applications
                (student_id, job_id, hr_contact_id, company, role_title, channel, match_score, matched_skills_json, cover_letter, email_subject, status, verified_submission, external_confirmed_at, opened_at, apply_url, recipient_email, delivery_note, job_category, applied_at)
               VALUES (?, ?, NULL, ?, ?, 'external_site', 0, '[]', '', '', ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END)`
            )
            .run(
              user.id,
              job.id,
              job.company,
              job.title,
              createStatus,
              createVerified,
              createExternalConfirmedAt,
              nowIsoCreate,
              job.apply_url || "",
              job.hr_email || "",
              createDeliveryNote,
              job.category || "",
              createVerified
            );
          const createdId = Number(insertRes.lastInsertRowid);
          await saveServerlessStateOverlay(user.id);
          try {
            publishRealtimeEvent({
              type: "application_created",
              userId: user.id,
              data: {
                applicationId: createdId,
                jobId: Number(job.id || 0),
                status: createStatus,
                verified_submission: Boolean(createVerified),
              },
            });
          } catch {
            // non-fatal SSE publish
          }
          return NextResponse.json({
            ok: true,
            id: createdId,
            status: createStatus,
            verified_submission: Boolean(createVerified),
            opened_at: nowIsoCreate,
            external_confirmed_at: createExternalConfirmedAt,
          });
        }
      }
    }

    if (!existing) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }
    const targetAppId = Number(existing.id);

    const existingVerified = Number(existing.verified_submission || 0);
    const existingStatus = String(existing.status || "");

    if (
      requestedStatus &&
      SUBMITTED_STATUSES_SET.has(requestedStatus) &&
      existingVerified !== 1 &&
      body.confirmExternalSubmission !== true
    ) {
      return NextResponse.json(
        {
          error:
            "External submission confirmation (confirmExternalSubmission: true) is required before marking as submitted.",
          code: "CONFIRMATION_REQUIRED",
        },
        { status: 400 }
      );
    }

    const DOWNGRADE_STATUSES = new Set(["queued", "failed", "skipped", "external_opened"]);
    if (
      requestedStatus &&
      DOWNGRADE_STATUSES.has(requestedStatus) &&
      existingVerified === 1 &&
      SUBMITTED_STATUSES_SET.has(existingStatus)
    ) {
      return NextResponse.json(
        {
          error: `Cannot downgrade an already verified submitted application to ${requestedStatus}`,
          code: "ALREADY_SUBMITTED",
        },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const nextStatus = requestedStatus ?? existingStatus;
    const willBeVerifiedSubmitted =
      (existingVerified === 1 && SUBMITTED_STATUSES_SET.has(nextStatus)) ||
      (SUBMITTED_STATUSES_SET.has(nextStatus) && body.confirmExternalSubmission === true);
    if (body.hr_replied === true && !willBeVerifiedSubmitted) {
      return NextResponse.json(
        {
          error:
            "Cannot log HR reply on an unverified application before submission is confirmed.",
          code: "CONFIRMATION_REQUIRED",
        },
        { status: 400 }
      );
    }

    if (
      existingVerified !== 1 &&
      SUBMITTED_STATUSES_SET.has(nextStatus) &&
      body.confirmExternalSubmission === true
    ) {
      const quotaChannel = existing.hr_contact_id ? "hr" : "job";
      const quota = checkQuotaForStudent(Number(existing.student_id), quotaChannel, 1);
      if (!quota.isUnlimited && (quota.quotaReached || Number(quota.allowedCount || 0) <= 0)) {
        return NextResponse.json(
          {
            error:
              quota.upgradeMessage ||
              "Application limit reached for your current plan. Please upgrade to continue.",
            quotaReached: true,
            suggestedUpgrade: quota.suggestedUpgrade ? String(quota.suggestedUpgrade) : "starter_899",
            planId: quota.planId,
          },
          { status: 402 }
        );
      }
    }

    let nextVerified = existingVerified;
    let nextOpenedAt = String(existing.opened_at || "");
    let nextExternalConfirmedAt = String(existing.external_confirmed_at || "");
    let nextDeliveryNote = String(existing.delivery_note || "");
    let stampAppliedAt = false;

    if (nextStatus === "queued") {
      nextVerified = 0;
      nextOpenedAt = "";
      nextExternalConfirmedAt = "";
      nextDeliveryNote = "Saved to 1-Click Queue";
    } else if (nextStatus === "external_opened") {
      nextVerified = 0;
      nextOpenedAt = nextOpenedAt || nowIso;
      nextExternalConfirmedAt = "";
      nextDeliveryNote = "Opened external application link (awaiting submission confirmation)";
    } else if (nextStatus === "failed" || nextStatus === "skipped") {
      nextVerified = 0;
      nextExternalConfirmedAt = "";
    } else if (
      SUBMITTED_STATUSES_SET.has(nextStatus) &&
      body.confirmExternalSubmission === true &&
      existingVerified !== 1
    ) {
      nextVerified = 1;
      nextOpenedAt = nextOpenedAt || nowIso;
      nextExternalConfirmedAt = nextExternalConfirmedAt || nowIso;
      nextDeliveryNote = `User confirmed external website submission (${nowIso})`;
      stampAppliedAt = true;
    }

    const nextReplied =
      typeof body.hr_replied === "boolean"
        ? body.hr_replied
          ? 1
          : 0
        : ["replied", "interview", "offer", "placed"].includes(nextStatus)
          ? 1
          : Number(existing.hr_replied || 0);

    const nextReplyAt =
      nextReplied === 1 && !existing.reply_received_at
        ? nowIso
        : String(existing.reply_received_at || "");

    const nextPlacedAt =
      (nextStatus === "placed" || nextStatus === "offer") && !existing.placed_at
        ? nowIso
        : String(existing.placed_at || "");

    db.prepare(
      `UPDATE applications
       SET status = ?,
           verified_submission = ?,
           opened_at = ?,
           external_confirmed_at = ?,
           delivery_note = ?,
           applied_at = CASE WHEN ? = 1 THEN datetime('now') ELSE applied_at END,
           hr_replied = ?,
           reply_summary = COALESCE(?, reply_summary),
           reply_received_at = ?,
           interview_round = COALESCE(?, interview_round),
           interview_date = COALESCE(?, interview_date),
           interview_mode = COALESCE(?, interview_mode),
           meeting_link = COALESCE(?, meeting_link),
           placed_ctc = COALESCE(?, placed_ctc),
           placed_at = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      nextStatus,
      nextVerified,
      nextOpenedAt,
      nextExternalConfirmedAt,
      nextDeliveryNote,
      stampAppliedAt ? 1 : 0,
      nextReplied,
      body.reply_summary ?? null,
      nextReplyAt,
      body.interview_round ?? null,
      body.interview_date ?? null,
      body.interview_mode ?? null,
      body.meeting_link ?? null,
      body.placed_ctc ?? null,
      nextPlacedAt,
      targetAppId
    );

    // Keep in-app HR Replies & Gmail Inbox synchronized when HR replies or interviews are logged
    if (nextReplied === 1 || ["replied", "interview", "offer", "placed"].includes(nextStatus)) {
      const updated = db.prepare("SELECT * FROM applications WHERE id = ?").get(targetAppId);
      if (updated) {
        const sid = Number(updated.student_id);
        const category =
          nextStatus === "offer" || nextStatus === "placed"
            ? "offer"
            : nextStatus === "interview" || String(updated.interview_round || "")
              ? "interview"
              : "hr_reply";
        const summaryText =
          String(updated.reply_summary || "").trim() ||
          `Status updated to ${nextStatus.toUpperCase()}${
            updated.interview_round ? ` (${String(updated.interview_round)})` : ""
          }`;
        db.prepare(
          `INSERT INTO gmail_messages
            (student_id, application_id, message_id, from_name, from_email, subject, snippet, body_text, category, company, role_title, meeting_link, detected_date, source_type, is_unread, received_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'portal_logged', 0, ?)
           ON CONFLICT(student_id, message_id) DO UPDATE SET
             subject = excluded.subject,
             snippet = excluded.snippet,
             body_text = excluded.body_text,
             category = excluded.category,
             meeting_link = excluded.meeting_link,
             detected_date = excluded.detected_date,
             received_at = excluded.received_at`
        ).run(
          sid,
          Number(updated.id),
          `manual-app-${Number(updated.id)}`,
          `${String(updated.company)} HR`,
          String(updated.recipient_email || "hr@company.com"),
          `${category === "interview" ? "Interview Scheduled" : category === "offer" ? "Offer / Placement" : "HR Reply"} — ${String(updated.role_title)} at ${String(updated.company)}`,
          summaryText.slice(0, 190),
          summaryText,
          category,
          String(updated.company),
          String(updated.role_title),
          String(updated.meeting_link || ""),
          String(updated.interview_date || ""),
          nextReplyAt || new Date().toISOString()
        );
      }
    }

    if (user.role === "student") {
      await saveServerlessStateOverlay(user.id);
    }

    try {
      publishRealtimeEvent({
        type: "application_updated",
        userId: Number(existing.student_id),
        data: {
          applicationId: targetAppId,
          status: nextStatus,
          verified_submission: Boolean(nextVerified),
        },
      });
    } catch {
      // non-fatal SSE publish
    }

    return NextResponse.json({
      ok: true,
      id: targetAppId,
      status: nextStatus,
      verified_submission: Boolean(nextVerified),
      opened_at: nextOpenedAt,
      external_confirmed_at: nextExternalConfirmedAt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update application" },
      { status: 500 }
    );
  }
}
