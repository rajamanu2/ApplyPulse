import crypto from "node:crypto";
import zlib from "node:zlib";
import { NextResponse } from "next/server";
import { getCurrentUser, setSessionCookie } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isCorruptedFieldValue, isCorruptedResumeText } from "@/lib/resume-parser";
import { classifyJobEmail } from "@/lib/imap-reply-sync";
import {
  AUTH_SIGNING_SECRET,
  saveServerlessStateOverlay,
  type CompactAppDelta,
  type CompactInboxDelta,
  type CompactInterviewProgressDelta,
  type CompactProfileDelta,
  type CompactSubscriptionDelta,
} from "@/lib/serverless-sync";

export const dynamic = "force-dynamic";

interface ClientVaultPayload {
  uid: number;
  email: string;
  ver: number;
  fullResumeText: string;
  linkedinProfileJson: string;
  profileDelta?: CompactProfileDelta | null;
  subscriptionDelta?: CompactSubscriptionDelta | null;
  interviewProgress?: CompactInterviewProgressDelta[];
  appliedJobIds?: number[];
  appliedHrIds?: number[];
  recentApps?: CompactAppDelta[];
  recentInbox?: CompactInboxDelta[];
}

function signVaultToken(compressedB64: string): string {
  return crypto
    .createHmac("sha256", AUTH_SIGNING_SECRET)
    .update(compressedB64)
    .digest("base64url");
}

function encodeVaultToken(payload: ClientVaultPayload): string {
  const rawJson = Buffer.from(JSON.stringify(payload), "utf8");
  const compressed = zlib.deflateRawSync(rawJson, { level: 9 }).toString("base64url");
  return `${compressed}.${signVaultToken(compressed)}`;
}

function decodeVaultToken(token: string): ClientVaultPayload | null {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const compressed = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (signVaultToken(compressed) !== sig) return null;

  try {
    const inflated = zlib.inflateRawSync(Buffer.from(compressed, "base64url")).toString("utf8");
    const parsed = JSON.parse(inflated) as ClientVaultPayload;
    if (!parsed || !parsed.email || typeof parsed.ver !== "number") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const userRow = db
      .prepare(
        `SELECT email, full_name, college_branch, graduation_year, center,
                linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone
         FROM users WHERE id = ? LIMIT 1`
      )
      .get(user.id) as Record<string, unknown> | undefined;

    const pRow = db
      .prepare(
        `SELECT candidate_track, headline, experience_level, min_salary, skills_json,
                target_roles_json, preferred_locations_json, cgpa, active_backlogs,
                academic_projects_json, internship_summary, years_of_experience,
                current_company, current_designation, current_ctc, notice_period,
                onboarding_completed, resume_filename, resume_text, smtp_host, smtp_port,
                smtp_user, smtp_pass, smtp_verified, plan_tier, linkedin_synced_at,
                linkedin_profile_json
         FROM student_profiles WHERE user_id = ? LIMIT 1`
      )
      .get(user.id) as Record<string, unknown> | undefined;

    const subRow = db
      .prepare(
        `SELECT plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
                started_at, expires_at, payment_method, last_transaction_ref
         FROM subscriptions WHERE user_id = ? LIMIT 1`
      )
      .get(user.id) as Record<string, unknown> | undefined;

    const ivRows = db
      .prepare(
        `SELECT candidate_track, target_role, level, unlocked, completed,
                best_score, attempts, badge_earned, last_completed_at
         FROM interview_stage_progress WHERE user_id = ? ORDER BY level ASC`
      )
      .all(user.id) as Array<Record<string, unknown>>;

    const appliedJobRows = db
      .prepare(
        "SELECT DISTINCT job_id FROM applications WHERE student_id = ? AND job_id IS NOT NULL LIMIT 400"
      )
      .all(user.id) as Array<{ job_id: number }>;

    const appliedHrRows = db
      .prepare(
        "SELECT DISTINCT hr_contact_id FROM applications WHERE student_id = ? AND hr_contact_id IS NOT NULL LIMIT 200"
      )
      .all(user.id) as Array<{ hr_contact_id: number }>;

    const recentAppRows = db
      .prepare(
        `SELECT job_id, hr_contact_id, company, role_title, channel, match_score, status,
                hr_replied, reply_summary, interview_round, interview_date, interview_mode,
                meeting_link, applied_at
         FROM applications
         WHERE student_id = ?
         ORDER BY hr_replied DESC, updated_at DESC, id DESC
         LIMIT 80`
      )
      .all(user.id) as Array<Record<string, unknown>>;

    const recentInboxRows = db
      .prepare(
        `SELECT message_id, from_name, from_email, subject, snippet, category,
                company, role_title, meeting_link, detected_date, is_unread, received_at
         FROM gmail_messages
         WHERE student_id = ?
         ORDER BY received_at DESC, id DESC
         LIMIT 30`
      )
      .all(user.id) as Array<Record<string, unknown>>;

    const fullResume = String(pRow?.resume_text || "").slice(0, 16000);
    const ver = Date.now();

    const profileDelta: CompactProfileDelta | null = pRow
      ? {
          candidate_track: String(pRow.candidate_track || "student_passout"),
          headline: String(pRow.headline || "").slice(0, 200),
          experience_level: String(pRow.experience_level || "Fresher / Entry Level"),
          min_salary: String(pRow.min_salary || "4 LPA"),
          skills_json: String(pRow.skills_json || "[]"),
          target_roles_json: String(pRow.target_roles_json || "[]"),
          preferred_locations_json: String(pRow.preferred_locations_json || "[]"),
          cgpa: String(pRow.cgpa || ""),
          active_backlogs: Number(pRow.active_backlogs || 0),
          academic_projects_json: String(pRow.academic_projects_json || "[]"),
          internship_summary: String(pRow.internship_summary || ""),
          years_of_experience: String(pRow.years_of_experience || ""),
          current_company: String(pRow.current_company || ""),
          current_designation: String(pRow.current_designation || ""),
          current_ctc: String(pRow.current_ctc || ""),
          notice_period: String(pRow.notice_period || "Immediate / 30 Days"),
          onboarding_completed: Number(pRow.onboarding_completed || 0),
          resume_filename: String(pRow.resume_filename || ""),
          resume_excerpt: fullResume.slice(0, 1400),
          smtp_host: String(pRow.smtp_host || ""),
          smtp_port:
            typeof pRow.smtp_port === "number"
              ? pRow.smtp_port
              : pRow.smtp_port
                ? Number(pRow.smtp_port)
                : undefined,
          smtp_user: String(pRow.smtp_user || ""),
          smtp_pass: String(pRow.smtp_pass || ""),
          smtp_verified: Number(pRow.smtp_verified || 0),
          plan_tier: String(pRow.plan_tier || "free_trial"),
          linkedin_url: String(userRow?.linkedin_url || ""),
          linkedin_connected: Number(Boolean(userRow?.linkedin_connected)),
          naukri_url: String(userRow?.naukri_url || ""),
          naukri_connected: Number(Boolean(userRow?.naukri_connected)),
          phone: String(userRow?.phone || ""),
          full_name: String(userRow?.full_name || ""),
          college_branch: isCorruptedFieldValue(String(userRow?.college_branch || ""))
            ? ""
            : String(userRow?.college_branch || ""),
          graduation_year: String(userRow?.graduation_year || ""),
          center: String(userRow?.center || ""),
          linkedin_synced_at: String(pRow.linkedin_synced_at || ""),
          linkedin_profile_json: String(pRow.linkedin_profile_json || "{}"),
        }
      : null;

    const subscriptionDelta: CompactSubscriptionDelta | null = subRow
      ? {
          plan_id: String(subRow.plan_id || "free_trial"),
          status: String(subRow.status || "active"),
          price_inr: Number(subRow.price_inr || 0),
          job_apply_limit: Number(subRow.job_apply_limit ?? 25),
          hr_outreach_limit: Number(subRow.hr_outreach_limit ?? 5),
          started_at: String(subRow.started_at || ""),
          expires_at: String(subRow.expires_at || ""),
          payment_method: String(subRow.payment_method || ""),
          last_transaction_ref: String(subRow.last_transaction_ref || ""),
        }
      : null;

    const payload: ClientVaultPayload = {
      uid: user.id,
      email: user.email.toLowerCase(),
      ver,
      fullResumeText: fullResume,
      linkedinProfileJson: String(pRow?.linkedin_profile_json || "{}"),
      profileDelta,
      subscriptionDelta,
      interviewProgress: ivRows.map((iv) => ({
        candidate_track: String(iv.candidate_track || "student_passout"),
        target_role: String(iv.target_role || "").slice(0, 80),
        level: Number(iv.level || 1),
        unlocked: Number(iv.unlocked || 0),
        completed: Number(iv.completed || 0),
        best_score: Number(iv.best_score || 0),
        attempts: Number(iv.attempts || 0),
        badge_earned: String(iv.badge_earned || ""),
        last_completed_at: String(iv.last_completed_at || ""),
      })),
      appliedJobIds: appliedJobRows
        .map((r) => Number(r.job_id))
        .filter((id) => Number.isFinite(id) && id > 0),
      appliedHrIds: appliedHrRows
        .map((r) => Number(r.hr_contact_id))
        .filter((id) => Number.isFinite(id) && id > 0),
      recentApps: recentAppRows.map((a) => ({
        job_id: a.job_id !== null && a.job_id !== undefined ? Number(a.job_id) : null,
        hr_contact_id:
          a.hr_contact_id !== null && a.hr_contact_id !== undefined
            ? Number(a.hr_contact_id)
            : null,
        company: String(a.company || "").slice(0, 80),
        role_title: String(a.role_title || "").slice(0, 90),
        channel: String(a.channel || "portal"),
        match_score: Number(a.match_score || 80),
        status: String(a.status || "applied"),
        hr_replied: Number(a.hr_replied || 0),
        reply_summary: String(a.reply_summary || "").slice(0, 300),
        interview_round: String(a.interview_round || ""),
        interview_date: String(a.interview_date || ""),
        interview_mode: String(a.interview_mode || ""),
        meeting_link: String(a.meeting_link || ""),
        applied_at: String(a.applied_at || ""),
      })),
      recentInbox: recentInboxRows.map((m) => ({
        message_id: String(m.message_id || ""),
        from_name: String(m.from_name || "").slice(0, 60),
        from_email: String(m.from_email || ""),
        subject: String(m.subject || "").slice(0, 100),
        snippet: String(m.snippet || "").slice(0, 300),
        category: String(m.category || "hr_reply"),
        company: String(m.company || "").slice(0, 60),
        role_title: String(m.role_title || "").slice(0, 80),
        meeting_link: String(m.meeting_link || ""),
        detected_date: String(m.detected_date || ""),
        is_unread: Number(m.is_unread ?? 1),
        received_at: String(m.received_at || ""),
      })),
    };

    const vaultToken = encodeVaultToken(payload);
    const resumeFilename = String(pRow?.resume_filename || "");

    return NextResponse.json({
      ok: true,
      email: user.email.toLowerCase(),
      ver,
      vaultToken,
      hasResume: Boolean(resumeFilename || fullResume.length > 40),
      resumeFilename,
      resumeLength: fullResume.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create vault token" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { vaultToken?: string };
    if (!body || typeof body.vaultToken !== "string" || !body.vaultToken) {
      return NextResponse.json({ error: "Missing vaultToken" }, { status: 400 });
    }

    const payload = decodeVaultToken(body.vaultToken);
    if (!payload) {
      return NextResponse.json({ error: "Invalid or tampered vault token" }, { status: 403 });
    }

    if (payload.email.toLowerCase() !== user.email.toLowerCase()) {
      return NextResponse.json({ error: "Vault token email mismatch" }, { status: 403 });
    }

    const db = getDb();
    db.exec("BEGIN IMMEDIATE;");
    try {
      db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(user.id);

      const p = payload.profileDelta;
      const rawFullResume = payload.fullResumeText || p?.resume_excerpt || "";
      const fullResume = isCorruptedResumeText(rawFullResume) ? "" : rawFullResume;

      // 1. Restore complete resume text, projects, and profile delta
      db.prepare(
        `UPDATE student_profiles
         SET candidate_track = CASE WHEN ? != '' THEN ? ELSE candidate_track END,
             headline = CASE WHEN ? != '' THEN ? ELSE headline END,
             experience_level = CASE WHEN ? != '' THEN ? ELSE experience_level END,
             min_salary = CASE WHEN ? != '' THEN ? ELSE min_salary END,
             skills_json = CASE WHEN ? != '[]' AND ? != '' THEN ? ELSE skills_json END,
             target_roles_json = CASE WHEN ? != '[]' AND ? != '' THEN ? ELSE target_roles_json END,
             preferred_locations_json = CASE WHEN ? != '[]' AND ? != '' THEN ? ELSE preferred_locations_json END,
             cgpa = CASE WHEN ? != '' THEN ? ELSE cgpa END,
             active_backlogs = COALESCE(?, active_backlogs),
             academic_projects_json = CASE WHEN ? != '[]' AND ? != '' THEN ? ELSE academic_projects_json END,
             internship_summary = CASE WHEN ? != '' THEN ? ELSE internship_summary END,
             years_of_experience = CASE WHEN ? != '' THEN ? ELSE years_of_experience END,
             current_company = CASE WHEN ? != '' THEN ? ELSE current_company END,
             current_designation = CASE WHEN ? != '' THEN ? ELSE current_designation END,
             current_ctc = CASE WHEN ? != '' THEN ? ELSE current_ctc END,
             notice_period = CASE WHEN ? != '' THEN ? ELSE notice_period END,
             onboarding_completed = MAX(onboarding_completed, ?),
             resume_filename = CASE WHEN ? != '' THEN ? ELSE resume_filename END,
             resume_text = CASE
               WHEN ? != '' AND (resume_text = '' OR resume_filename != ? OR length(resume_text) < length(?)) THEN ?
               ELSE resume_text
             END,
             smtp_host = CASE WHEN ? != '' THEN ? ELSE smtp_host END,
             smtp_port = CASE WHEN ? > 0 THEN ? ELSE smtp_port END,
             smtp_user = CASE WHEN ? != '' THEN ? ELSE smtp_user END,
             smtp_pass = CASE WHEN ? != '' THEN ? ELSE smtp_pass END,
             smtp_verified = MAX(smtp_verified, ?),
             plan_tier = CASE WHEN ? != '' THEN ? ELSE plan_tier END,
             linkedin_profile_json = CASE WHEN ? != '{}' AND ? != '' THEN ? ELSE linkedin_profile_json END,
             linkedin_synced_at = CASE WHEN ? != '' THEN ? ELSE linkedin_synced_at END,
             updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(
        p?.candidate_track || "",
        p?.candidate_track || "",
        p?.headline || "",
        p?.headline || "",
        p?.experience_level || "",
        p?.experience_level || "",
        p?.min_salary || "",
        p?.min_salary || "",
        p?.skills_json || "[]",
        p?.skills_json || "[]",
        p?.skills_json || "[]",
        p?.target_roles_json || "[]",
        p?.target_roles_json || "[]",
        p?.target_roles_json || "[]",
        p?.preferred_locations_json || "[]",
        p?.preferred_locations_json || "[]",
        p?.preferred_locations_json || "[]",
        p?.cgpa || "",
        p?.cgpa || "",
        p?.active_backlogs ?? null,
        p?.academic_projects_json || "[]",
        p?.academic_projects_json || "[]",
        p?.academic_projects_json || "[]",
        p?.internship_summary || "",
        p?.internship_summary || "",
        p?.years_of_experience || "",
        p?.years_of_experience || "",
        p?.current_company || "",
        p?.current_company || "",
        p?.current_designation || "",
        p?.current_designation || "",
        p?.current_ctc || "",
        p?.current_ctc || "",
        p?.notice_period || "",
        p?.notice_period || "",
        p?.onboarding_completed || 0,
        p?.resume_filename || "",
        p?.resume_filename || "",
        fullResume,
        p?.resume_filename || "",
        fullResume,
        fullResume,
        p?.smtp_host || "",
        p?.smtp_host || "",
        p?.smtp_port || 0,
        p?.smtp_port || 0,
        p?.smtp_user || "",
        p?.smtp_user || "",
        p?.smtp_pass || "",
        p?.smtp_pass || "",
        p?.smtp_verified || 0,
        p?.plan_tier || "",
        p?.plan_tier || "",
        payload.linkedinProfileJson || p?.linkedin_profile_json || "{}",
        payload.linkedinProfileJson || p?.linkedin_profile_json || "{}",
        payload.linkedinProfileJson || p?.linkedin_profile_json || "{}",
        p?.linkedin_synced_at || "",
        p?.linkedin_synced_at || "",
        user.id
      );

      // 2. Restore user phone, identity fields, and linkedin/naukri
      const safeVaultBranch =
        p?.college_branch && !isCorruptedFieldValue(p.college_branch) ? p.college_branch : "";
      if (
        p &&
        (p.phone ||
          p.linkedin_url ||
          p.naukri_url ||
          p.full_name ||
          safeVaultBranch ||
          p.graduation_year ||
          p.center)
      ) {
        db.prepare(
          `UPDATE users
           SET phone = CASE WHEN ? != '' THEN ? ELSE phone END,
               linkedin_url = CASE WHEN ? != '' THEN ? ELSE linkedin_url END,
               linkedin_connected = MAX(linkedin_connected, ?),
               naukri_url = CASE WHEN ? != '' THEN ? ELSE naukri_url END,
               naukri_connected = MAX(naukri_connected, ?),
               full_name = CASE WHEN ? != '' THEN ? ELSE full_name END,
               college_branch = CASE WHEN ? != '' THEN ? ELSE college_branch END,
               graduation_year = CASE WHEN ? != '' THEN ? ELSE graduation_year END,
               center = CASE WHEN ? != '' THEN ? ELSE center END
           WHERE id = ?`
        ).run(
          p.phone || "",
          p.phone || "",
          p.linkedin_url || "",
          p.linkedin_url || "",
          p.linkedin_connected || 0,
          p.naukri_url || "",
          p.naukri_url || "",
          p.naukri_connected || 0,
          p.full_name || "",
          p.full_name || "",
          safeVaultBranch,
          safeVaultBranch,
          p.graduation_year || "",
          p.graduation_year || "",
          p.center || "",
          p.center || "",
          user.id
        );
      }

      // 3. Restore subscriptions
      if (payload.subscriptionDelta) {
        const s = payload.subscriptionDelta;
        db.prepare(
          `INSERT INTO subscriptions
            (user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit, started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, datetime('now'))
           ON CONFLICT(user_id) DO UPDATE SET
             plan_id = excluded.plan_id,
             status = excluded.status,
             price_inr = excluded.price_inr,
             job_apply_limit = excluded.job_apply_limit,
             hr_outreach_limit = excluded.hr_outreach_limit,
             started_at = CASE WHEN excluded.started_at != '' THEN excluded.started_at ELSE subscriptions.started_at END,
             expires_at = CASE WHEN excluded.expires_at != '' THEN excluded.expires_at ELSE subscriptions.expires_at END,
             payment_method = excluded.payment_method,
             last_transaction_ref = excluded.last_transaction_ref,
             updated_at = datetime('now')`
        ).run(
          user.id,
          s.plan_id,
          s.status,
          s.price_inr,
          s.job_apply_limit,
          s.hr_outreach_limit,
          s.started_at || new Date().toISOString(),
          s.expires_at || new Date(Date.now() + 30 * 86400_000).toISOString(),
          s.payment_method,
          s.last_transaction_ref
        );
      }

      // 4. Restore interview stages
      if (Array.isArray(payload.interviewProgress)) {
        const upsertIv = db.prepare(
          `INSERT INTO interview_stage_progress
            (user_id, candidate_track, target_role, level, unlocked, completed, best_score, attempts, badge_earned, last_completed_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(user_id, level) DO UPDATE SET
             candidate_track = excluded.candidate_track,
             target_role = CASE WHEN excluded.target_role != '' THEN excluded.target_role ELSE interview_stage_progress.target_role END,
             unlocked = MAX(interview_stage_progress.unlocked, excluded.unlocked),
             completed = MAX(interview_stage_progress.completed, excluded.completed),
             best_score = MAX(interview_stage_progress.best_score, excluded.best_score),
             attempts = MAX(interview_stage_progress.attempts, excluded.attempts),
             badge_earned = CASE WHEN excluded.badge_earned != '' THEN excluded.badge_earned ELSE interview_stage_progress.badge_earned END,
             last_completed_at = CASE WHEN excluded.last_completed_at != '' THEN excluded.last_completed_at ELSE interview_stage_progress.last_completed_at END,
             updated_at = datetime('now')`
        );
        for (const iv of payload.interviewProgress) {
          upsertIv.run(
            user.id,
            iv.candidate_track || "student_passout",
            iv.target_role || "",
            iv.level,
            iv.unlocked,
            iv.completed,
            iv.best_score,
            iv.attempts,
            iv.badge_earned || "",
            iv.last_completed_at || ""
          );
        }
      }

      // 5. Restore applied job IDs
      if (Array.isArray(payload.appliedJobIds) && payload.appliedJobIds.length > 0) {
        const insAppJob = db.prepare(
          `INSERT OR IGNORE INTO applications
            (student_id, job_id, company, role_title, channel, match_score, status, apply_url, recipient_email, delivery_note, applied_at, updated_at)
           SELECT ?, j.id, j.company, j.title, j.source, 84, 'applied', j.apply_url, j.hr_email,
                  'Auto-applied via 1-Click Autopilot', datetime('now'), datetime('now')
           FROM jobs j WHERE j.id = ?`
        );
        for (const jid of payload.appliedJobIds) {
          if (jid > 0) insAppJob.run(user.id, jid);
        }
      }

      // 6. Restore applied HR contact IDs
      const primaryRole = (() => {
        try {
          const arr = JSON.parse(p?.target_roles_json || "[]");
          return Array.isArray(arr) && arr[0] ? String(arr[0]) : "Software Engineer";
        } catch {
          return "Software Engineer";
        }
      })();

      if (Array.isArray(payload.appliedHrIds) && payload.appliedHrIds.length > 0) {
        const insAppHr = db.prepare(
          `INSERT OR IGNORE INTO applications
            (student_id, hr_contact_id, company, role_title, channel, match_score, status, apply_url, recipient_email, delivery_note, applied_at, updated_at)
           SELECT ?, h.id, h.company, ?, 'hr_email', 86, 'applied', h.careers_url, h.primary_email,
                  'Auto-applied via 1-Click Autopilot with tailored cover letter & resume profile', datetime('now'), datetime('now')
           FROM hr_contacts h WHERE h.id = ?`
        );
        for (const hrid of payload.appliedHrIds) {
          if (hrid > 0) insAppHr.run(user.id, primaryRole, hrid);
        }
      }

      // 7. Restore recent applications
      if (Array.isArray(payload.recentApps)) {
        const findByJob = db.prepare(
          "SELECT id FROM applications WHERE student_id = ? AND job_id = ? LIMIT 1"
        );
        const findByHr = db.prepare(
          "SELECT id FROM applications WHERE student_id = ? AND hr_contact_id = ? LIMIT 1"
        );
        const findByComp = db.prepare(
          "SELECT id FROM applications WHERE student_id = ? AND lower(company) = lower(?) AND lower(role_title) = lower(?) LIMIT 1"
        );
        const updateApp = db.prepare(
          `UPDATE applications
           SET status = ?,
               hr_replied = MAX(hr_replied, ?),
               reply_summary = CASE WHEN ? != '' THEN ? ELSE reply_summary END,
               interview_round = CASE WHEN ? != '' THEN ? ELSE interview_round END,
               interview_date = CASE WHEN ? != '' THEN ? ELSE interview_date END,
               interview_mode = CASE WHEN ? != '' THEN ? ELSE interview_mode END,
               meeting_link = CASE WHEN ? != '' THEN ? ELSE meeting_link END,
               updated_at = datetime('now')
           WHERE id = ?`
        );
        const insertApp = db.prepare(
          `INSERT INTO applications
            (student_id, job_id, hr_contact_id, company, role_title, channel, match_score, status, hr_replied, reply_summary, interview_round, interview_date, interview_mode, meeting_link, applied_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        );

        for (const a of payload.recentApps) {
          if (a.channel === "gmail_sync") {
            const check = classifyJobEmail(
              a.role_title || "",
              a.reply_summary || "",
              "",
              a.company || ""
            );
            const isQueuedOrUnreplied =
              a.status === "queued" ||
              (!a.hr_replied && !["offer", "placed", "interview"].includes(a.status));
            if (isQueuedOrUnreplied || check.excluded || !check.isJobRelated) {
              continue;
            }
          }
          const existing =
            (a.job_id ? findByJob.get(user.id, a.job_id) : undefined) ||
            (a.hr_contact_id ? findByHr.get(user.id, a.hr_contact_id) : undefined) ||
            findByComp.get(user.id, a.company, a.role_title);
          if (existing && (existing as { id?: number }).id) {
            updateApp.run(
              a.status,
              a.hr_replied,
              a.reply_summary,
              a.reply_summary,
              a.interview_round,
              a.interview_round,
              a.interview_date,
              a.interview_date,
              a.interview_mode,
              a.interview_mode,
              a.meeting_link,
              a.meeting_link,
              Number((existing as { id: number }).id)
            );
          } else if (a.company) {
            insertApp.run(
              user.id,
              a.job_id,
              a.hr_contact_id,
              a.company,
              a.role_title || "Software Engineer",
              a.channel || "portal",
              a.match_score || 84,
              a.status || "applied",
              a.hr_replied || 0,
              a.reply_summary || "",
              a.interview_round || "",
              a.interview_date || "",
              a.interview_mode || "",
              a.meeting_link || "",
              a.applied_at || new Date().toISOString()
            );
          }
        }
      }

      // 8. Restore recent inbox messages
      if (Array.isArray(payload.recentInbox)) {
        const findCompanyApp = db.prepare(
          "SELECT id FROM applications WHERE student_id = ? AND lower(company) LIKE ? ORDER BY hr_replied DESC, id DESC LIMIT 1"
        );
        const upsertMsg = db.prepare(
          `INSERT INTO gmail_messages
            (student_id, application_id, message_id, from_name, from_email, subject, snippet, body_text, category, company, role_title, meeting_link, detected_date, source_type, is_unread, received_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'gmail_imap', ?, ?)
           ON CONFLICT(student_id, message_id) DO UPDATE SET
             application_id = COALESCE(excluded.application_id, gmail_messages.application_id),
             category = excluded.category,
             meeting_link = CASE WHEN excluded.meeting_link != '' THEN excluded.meeting_link ELSE gmail_messages.meeting_link END,
             detected_date = CASE WHEN excluded.detected_date != '' THEN excluded.detected_date ELSE gmail_messages.detected_date END`
        );
        for (const m of payload.recentInbox) {
          if (!m.message_id) continue;
          const check = classifyJobEmail(
            m.subject || "",
            m.snippet || "",
            m.from_email || "",
            m.from_name || ""
          );
          if (check.excluded || !check.isJobRelated) continue;
          const matchedApp = m.company
            ? (findCompanyApp.get(user.id, `%${m.company.toLowerCase().slice(0, 18)}%`) as
                | { id: number }
                | undefined)
            : undefined;
          upsertMsg.run(
            user.id,
            matchedApp?.id ?? null,
            m.message_id,
            m.from_name,
            m.from_email,
            m.subject,
            m.snippet,
            m.snippet,
            m.category || "hr_reply",
            m.company,
            m.role_title,
            m.meeting_link || "",
            m.detected_date || "",
            m.is_unread ?? 1,
            m.received_at || new Date().toISOString()
          );
        }
      }

      db.exec("COMMIT;");
    } catch (dbErr) {
      try {
        db.exec("ROLLBACK;");
      } catch {
        // ignore rollback error
      }
      throw dbErr;
    }

    await setSessionCookie(user.id, user.role);
    await saveServerlessStateOverlay(user.id);

    return NextResponse.json({
      ok: true,
      restored: true,
      ver: payload.ver,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to restore vault" },
      { status: 500 }
    );
  }
}
