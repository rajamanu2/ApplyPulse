import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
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
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";

declare global {
  // eslint-disable-next-line no-var
  var __apcCoverLettersUpgradedV7: boolean | undefined;
}

export async function GET() {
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
               COALESCE(SUM(CASE WHEN status != 'queued' THEN 1 ELSE 0 END), 0) as submitted,
               COALESCE(SUM(CASE WHEN hr_replied = 1 OR status IN ('replied', 'interview', 'offer', 'placed') THEN 1 ELSE 0 END), 0) as replied,
               COALESCE(SUM(CASE WHEN status IN ('interview', 'offer', 'placed') OR interview_round != '' THEN 1 ELSE 0 END), 0) as interviews,
               COALESCE(SUM(CASE WHEN status IN ('offer', 'placed') THEN 1 ELSE 0 END), 0) as offers,
               COALESCE(SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END), 0) as queued
             FROM applications`
          )
          .get()
      : db
          .prepare(
            `SELECT
               COUNT(*) as total,
               COALESCE(SUM(CASE WHEN status != 'queued' THEN 1 ELSE 0 END), 0) as submitted,
               COALESCE(SUM(CASE WHEN hr_replied = 1 OR status IN ('replied', 'interview', 'offer', 'placed') THEN 1 ELSE 0 END), 0) as replied,
               COALESCE(SUM(CASE WHEN status IN ('interview', 'offer', 'placed') OR interview_round != '' THEN 1 ELSE 0 END), 0) as interviews,
               COALESCE(SUM(CASE WHEN status IN ('offer', 'placed') THEN 1 ELSE 0 END), 0) as offers,
               COALESCE(SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END), 0) as queued
             FROM applications
             WHERE student_id = ?`
          )
          .get(user.id)
  ) as Record<string, unknown> | undefined;

  const counts = {
    total: Number(countRow?.total || 0),
    submitted: Number(countRow?.submitted || 0),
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
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { jobId?: number; status?: string };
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

    const profile = getStudentProfileById(user.id);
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
    const status = body.status || "applied";
    const category = inferJobCategory(job.title, job.company);
    const deliveryNote =
      channel === "campus_drive"
        ? profile.resume_filename
          ? `Applied directly to Campus Drive with resume (${profile.resume_filename})`
          : "Applied directly to Campus Drive"
        : "Tracked via 1-click assisted apply (Resume + LinkedIn tailored cover letter)";

    const existing = db
      .prepare("SELECT id FROM applications WHERE student_id = ? AND job_id = ?")
      .get(user.id, job.id);

    if (existing) {
      db.prepare(
        `UPDATE applications
         SET status = ?,
             cover_letter = ?,
             email_subject = ?,
             matched_skills_json = ?,
             delivery_note = ?,
             job_category = ?,
             applied_at = datetime('now'),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        status,
        coverLetter,
        subject,
        JSON.stringify(alignedSkills),
        deliveryNote,
        category,
        Number(existing.id)
      );
      await saveServerlessStateOverlay(user.id);
      return NextResponse.json({
        ok: true,
        id: Number(existing.id),
        status,
        cover_letter: coverLetter,
        email_subject: subject,
        matched_skills: alignedSkills,
      });
    }

    const res = db
      .prepare(
        `INSERT INTO applications
          (student_id, job_id, hr_contact_id, company, role_title, channel, match_score, matched_skills_json, cover_letter, email_subject, status, apply_url, recipient_email, delivery_note, job_category)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
        job.apply_url,
        job.hr_email,
        deliveryNote,
        category
      );

    await saveServerlessStateOverlay(user.id);
    return NextResponse.json({
      ok: true,
      id: Number(res.lastInsertRowid),
      status,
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

  try {
    const body = (await request.json()) as {
      id?: number;
      status?: string;
      hr_replied?: boolean;
      reply_summary?: string;
      interview_round?: string;
      interview_date?: string;
      interview_mode?: string;
      meeting_link?: string;
      placed_ctc?: string;
    };

    const allowed = new Set([
      "queued",
      "applied",
      "replied",
      "interview",
      "offer",
      "placed",
      "rejected",
      "skipped",
    ]);

    if (!body.id) {
      return NextResponse.json({ error: "Application id is required" }, { status: 400 });
    }
    if (body.status && !allowed.has(body.status)) {
      return NextResponse.json({ error: "Invalid application status" }, { status: 400 });
    }

    const db = getDb();

  if (user.role === "student") {
    try {
      cleanupFalsePositiveGmailData(user.id);
    } catch {
      // Non-fatal cleanup
    }
  }
    const existing =
      user.role === "admin"
        ? db.prepare("SELECT * FROM applications WHERE id = ?").get(body.id)
        : db
            .prepare("SELECT * FROM applications WHERE id = ? AND student_id = ?")
            .get(body.id, user.id);

    if (!existing) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }

    const nextStatus = body.status ?? String(existing.status);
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
        ? new Date().toISOString()
        : String(existing.reply_received_at || "");

    const nextPlacedAt =
      (nextStatus === "placed" || nextStatus === "offer") && !existing.placed_at
        ? new Date().toISOString()
        : String(existing.placed_at || "");

    db.prepare(
      `UPDATE applications
       SET status = ?,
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
      nextReplied,
      body.reply_summary ?? null,
      nextReplyAt,
      body.interview_round ?? null,
      body.interview_date ?? null,
      body.interview_mode ?? null,
      body.meeting_link ?? null,
      body.placed_ctc ?? null,
      nextPlacedAt,
      body.id
    );

    // Keep in-app HR Replies & Gmail Inbox synchronized when HR replies or interviews are logged
    if (nextReplied === 1 || ["replied", "interview", "offer", "placed"].includes(nextStatus)) {
      const updated = db.prepare("SELECT * FROM applications WHERE id = ?").get(body.id);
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

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update application" },
      { status: 500 }
    );
  }
}
