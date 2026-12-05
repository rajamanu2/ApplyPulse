import crypto from "node:crypto";
import zlib from "node:zlib";
import type { DatabaseSync } from "node:sqlite";
import { cookies } from "next/headers";
import { getDb, SUBMITTED_STATUSES_SET, VERIFIED_SUBMITTED_SQL } from "./db";
import { isCorruptedFieldValue } from "./resume-parser";
import { classifyJobEmail } from "./imap-reply-sync";
import { pushUserSnapshotToRemote } from "./remote-vault";

export const OVERLAY_COOKIE_NAME = "apc_state_overlay";
const DEV_FALLBACK_SECRET = "apc-student-job-portal-dev-secret-change-me";

export function getAuthSigningSecret(): string {
  const secret = (process.env.AUTH_SECRET || "").trim();
  if (secret) return secret;
  if (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    throw new Error("[Auth] AUTH_SECRET environment variable must be set in production.");
  }
  return DEV_FALLBACK_SECRET;
}

export const AUTH_SIGNING_SECRET = getAuthSigningSecret();

export function getOverlayCookieNameForEmail(email?: string): string {
  const clean = (email || "").trim().toLowerCase();
  if (!clean) return OVERLAY_COOKIE_NAME;
  const hash = crypto.createHash("sha256").update(clean).digest("hex").slice(0, 8);
  return `apc_ov_${hash}`;
}

export interface CompactProfileDelta {
  candidate_track: string;
  headline: string;
  experience_level: string;
  min_salary: string;
  skills_json: string;
  target_roles_json: string;
  preferred_locations_json: string;
  cgpa: string;
  active_backlogs: number;
  academic_projects_json?: string;
  internship_summary: string;
  years_of_experience: string;
  current_company: string;
  current_designation: string;
  current_ctc: string;
  notice_period: string;
  onboarding_completed: number;
  resume_filename: string;
  resume_excerpt: string;
  smtp_host?: string;
  smtp_port?: number;
  smtp_user: string;
  smtp_pass?: string;
  smtp_verified: number;
  plan_tier: string;
  linkedin_url?: string;
  linkedin_connected?: number;
  naukri_url?: string;
  naukri_connected?: number;
  phone?: string;
  full_name?: string;
  college_branch?: string;
  graduation_year?: string;
  center?: string;
  linkedin_synced_at?: string;
  linkedin_profile_json?: string;
  google_refresh_token?: string;
  google_gmail_connected?: number;
}

export interface CompactSubscriptionDelta {
  plan_id: string;
  status: string;
  price_inr: number;
  job_apply_limit: number;
  hr_outreach_limit: number;
  started_at: string;
  expires_at: string;
  payment_method: string;
  last_transaction_ref: string;
}

export interface CompactPaymentDelta {
  invoice_no: string;
  plan_id: string;
  plan_name: string;
  amount_inr: number;
  currency: string;
  payment_method: string;
  promo_code: string;
  transaction_ref: string;
  status: string;
  created_at: string;
}

export interface CompactInterviewProgressDelta {
  candidate_track: string;
  target_role: string;
  level: number;
  unlocked: number;
  completed: number;
  best_score: number;
  attempts: number;
  badge_earned: string;
  last_completed_at: string;
}

export interface CompactAppDelta {
  job_id: number | null;
  hr_contact_id: number | null;
  company: string;
  role_title: string;
  channel: string;
  match_score: number;
  status: string;
  verified_submission?: number;
  email_message_id?: string;
  external_confirmed_at?: string;
  opened_at?: string;
  delivery_note?: string;
  hr_replied: number;
  reply_summary: string;
  interview_round: string;
  interview_date: string;
  interview_mode: string;
  meeting_link: string;
  applied_at: string;
}

export interface CompactInboxDelta {
  message_id: string;
  from_name: string;
  from_email: string;
  subject: string;
  snippet: string;
  category: string;
  company: string;
  role_title: string;
  meeting_link: string;
  detected_date: string;
  is_unread: number;
  received_at: string;
}

export interface ServerlessOverlayPayload {
  uid: number;
  email?: string;
  ver: number;
  profile?: CompactProfileDelta | null;
  subscription?: CompactSubscriptionDelta | null;
  payments?: CompactPaymentDelta[];
  interviewProgress?: CompactInterviewProgressDelta[];
  realtimeCleanV22?: boolean;
  verifiedSubmissionsV23?: boolean;
  appliedJobIds?: number[];
  appliedHrIds?: number[];
  externalOpenedJobIds?: number[];
  recentApps?: CompactAppDelta[];
  recentInbox?: CompactInboxDelta[];
}

export function queryVerifiedSyncAppState(
  db: DatabaseSync,
  userId: number,
  recentLimit: number
): {
  appliedJobIds: number[];
  appliedHrIds: number[];
  externalOpenedJobIds: number[];
  recentApps: Array<Record<string, unknown>>;
} {
  const appliedJobRows = db
    .prepare(
      `SELECT DISTINCT job_id
       FROM applications
       WHERE student_id = ? AND job_id IS NOT NULL AND ${VERIFIED_SUBMITTED_SQL}
       LIMIT 400`
    )
    .all(userId) as Array<{ job_id: number }>;

  const appliedHrRows = db
    .prepare(
      `SELECT DISTINCT hr_contact_id
       FROM applications
       WHERE student_id = ? AND hr_contact_id IS NOT NULL AND ${VERIFIED_SUBMITTED_SQL}
       LIMIT 200`
    )
    .all(userId) as Array<{ hr_contact_id: number }>;

  const externalOpenedRows = db
    .prepare(
      `SELECT DISTINCT job_id
       FROM applications
       WHERE student_id = ? AND job_id IS NOT NULL AND status = 'external_opened'
       LIMIT 200`
    )
    .all(userId) as Array<{ job_id: number }>;

  const recentApps = db
    .prepare(
      `SELECT job_id, hr_contact_id, company, role_title, channel, match_score, status,
              verified_submission, email_message_id, external_confirmed_at, opened_at, delivery_note,
              hr_replied, reply_summary, interview_round, interview_date, interview_mode,
              meeting_link, applied_at
       FROM applications
       WHERE student_id = ? AND ${VERIFIED_SUBMITTED_SQL}
       ORDER BY hr_replied DESC, updated_at DESC, id DESC
       LIMIT ?`
    )
    .all(userId, recentLimit) as Array<Record<string, unknown>>;

  return {
    appliedJobIds: appliedJobRows
      .map((r) => Number(r.job_id))
      .filter((id) => Number.isFinite(id) && id > 0),
    appliedHrIds: appliedHrRows
      .map((r) => Number(r.hr_contact_id))
      .filter((id) => Number.isFinite(id) && id > 0),
    externalOpenedJobIds: externalOpenedRows
      .map((r) => Number(r.job_id))
      .filter((id) => Number.isFinite(id) && id > 0),
    recentApps,
  };
}

export function restoreVerifiedSyncAppState(
  db: DatabaseSync,
  userId: number,
  primaryRole: string,
  data: {
    appliedJobIds?: number[];
    appliedHrIds?: number[];
    externalOpenedJobIds?: number[];
    recentApps?: CompactAppDelta[];
  }
): void {
  if (Array.isArray(data.appliedJobIds) && data.appliedJobIds.length > 0) {
    const updAppJob = db.prepare(
      `UPDATE applications
       SET status = 'applied',
           verified_submission = 1,
           delivery_note = CASE
             WHEN delivery_note = '' OR delivery_note LIKE 'Opened external%' OR delivery_note = 'Saved to 1-Click Queue'
             THEN 'Verified submission restored from session sync'
             ELSE delivery_note
           END,
           updated_at = datetime('now')
       WHERE student_id = ? AND job_id = ? AND verified_submission = 0`
    );
    const insAppJob = db.prepare(
      `INSERT INTO applications
        (student_id, job_id, company, role_title, channel, match_score, status, verified_submission, apply_url, recipient_email, delivery_note, applied_at, updated_at)
       SELECT ?, j.id, j.company, j.title, j.source, 84, 'applied', 1, j.apply_url, j.hr_email,
              'Verified submission restored from session sync', datetime('now'), datetime('now')
       FROM jobs j
       WHERE j.id = ?
         AND NOT EXISTS (
           SELECT 1 FROM applications a WHERE a.student_id = ? AND a.job_id = j.id
         )`
    );
    for (const jid of data.appliedJobIds) {
      if (jid > 0) {
        updAppJob.run(userId, jid);
        insAppJob.run(userId, jid, userId);
      }
    }
  }

  if (Array.isArray(data.appliedHrIds) && data.appliedHrIds.length > 0) {
    const updAppHr = db.prepare(
      `UPDATE applications
       SET status = 'applied',
           verified_submission = 1,
           delivery_note = CASE
             WHEN delivery_note = '' OR delivery_note LIKE 'Opened external%' OR delivery_note = 'Saved to 1-Click Queue'
             THEN 'Verified submission restored from session sync'
             ELSE delivery_note
           END,
           updated_at = datetime('now')
       WHERE student_id = ? AND hr_contact_id = ? AND verified_submission = 0`
    );
    const insAppHr = db.prepare(
      `INSERT INTO applications
        (student_id, hr_contact_id, company, role_title, channel, match_score, status, verified_submission, apply_url, recipient_email, delivery_note, applied_at, updated_at)
       SELECT ?, h.id, h.company, ?, 'hr_email', 86, 'applied', 1, h.careers_url, h.primary_email,
              'Verified submission restored from session sync', datetime('now'), datetime('now')
       FROM hr_contacts h
       WHERE h.id = ?
         AND NOT EXISTS (
           SELECT 1 FROM applications a WHERE a.student_id = ? AND a.hr_contact_id = h.id
         )`
    );
    for (const hrid of data.appliedHrIds) {
      if (hrid > 0) {
        updAppHr.run(userId, hrid);
        insAppHr.run(userId, primaryRole, hrid, userId);
      }
    }
  }

  if (Array.isArray(data.externalOpenedJobIds) && data.externalOpenedJobIds.length > 0) {
    const insOpenedJob = db.prepare(
      `INSERT INTO applications
        (student_id, job_id, company, role_title, channel, match_score, status, verified_submission, apply_url, recipient_email, delivery_note, opened_at, applied_at, updated_at)
       SELECT ?, j.id, j.company, j.title, j.source, 84, 'external_opened', 0, j.apply_url, j.hr_email,
              'Opened external application link (awaiting submission confirmation)', datetime('now'), datetime('now'), datetime('now')
       FROM jobs j
       WHERE j.id = ?
         AND NOT EXISTS (
           SELECT 1 FROM applications a WHERE a.student_id = ? AND a.job_id = j.id
         )`
    );
    for (const jid of data.externalOpenedJobIds) {
      if (jid > 0) insOpenedJob.run(userId, jid, userId);
    }
  }

  if (Array.isArray(data.recentApps)) {
    const findByJob = db.prepare(
      "SELECT id, status, verified_submission FROM applications WHERE student_id = ? AND job_id = ? LIMIT 1"
    );
    const findByHr = db.prepare(
      "SELECT id, status, verified_submission FROM applications WHERE student_id = ? AND hr_contact_id = ? LIMIT 1"
    );
    const findByComp = db.prepare(
      "SELECT id, status, verified_submission FROM applications WHERE student_id = ? AND lower(company) = lower(?) AND lower(role_title) = lower(?) LIMIT 1"
    );
    const updateApp = db.prepare(
      `UPDATE applications
       SET status = ?,
           verified_submission = MAX(verified_submission, ?),
           email_message_id = CASE WHEN ? != '' THEN ? ELSE email_message_id END,
           external_confirmed_at = CASE WHEN ? != '' THEN ? ELSE external_confirmed_at END,
           opened_at = CASE WHEN ? != '' THEN ? ELSE opened_at END,
           delivery_note = CASE WHEN ? != '' THEN ? ELSE delivery_note END,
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
        (student_id, job_id, hr_contact_id, company, role_title, channel, match_score, status, verified_submission, email_message_id, external_confirmed_at, opened_at, delivery_note, hr_replied, reply_summary, interview_round, interview_date, interview_mode, meeting_link, applied_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    );

    for (const a of data.recentApps) {
      const status = String(a.status || "");
      const isExternalOpened = status === "external_opened";
      const deliveryNote = String(a.delivery_note || "");
      const hasVerifiedProof =
        SUBMITTED_STATUSES_SET.has(status) &&
        (Number(a.verified_submission) === 1 ||
          Boolean(a.email_message_id) ||
          Boolean(a.external_confirmed_at) ||
          deliveryNote.startsWith("Delivered ") ||
          deliveryNote.startsWith("User confirmed external website submission") ||
          deliveryNote.startsWith("Verified submission restored"));

      if (!isExternalOpened && !hasVerifiedProof) {
        continue;
      }

      if (a.channel === "gmail_sync") {
        const check = classifyJobEmail(
          a.role_title || "",
          a.reply_summary || "",
          "",
          a.company || ""
        );
        const isQueuedOrUnreplied =
          status === "queued" ||
          (!a.hr_replied && !["offer", "placed", "interview"].includes(status));
        if (isQueuedOrUnreplied || check.excluded || !check.isJobRelated) {
          continue;
        }
      }

      const verifiedVal = isExternalOpened ? 0 : 1;
      const existing =
        (a.job_id ? findByJob.get(userId, a.job_id) : undefined) ||
        (a.hr_contact_id ? findByHr.get(userId, a.hr_contact_id) : undefined) ||
        findByComp.get(userId, a.company, a.role_title);

      if (existing && (existing as { id?: number }).id) {
        const exRow = existing as { id: number; status?: string; verified_submission?: number };
        if (
          isExternalOpened &&
          Number(exRow.verified_submission) === 1 &&
          SUBMITTED_STATUSES_SET.has(String(exRow.status || ""))
        ) {
          continue;
        }
        updateApp.run(
          status,
          verifiedVal,
          a.email_message_id || "",
          a.email_message_id || "",
          a.external_confirmed_at || "",
          a.external_confirmed_at || "",
          a.opened_at || "",
          a.opened_at || "",
          deliveryNote,
          deliveryNote,
          a.hr_replied || 0,
          a.reply_summary || "",
          a.reply_summary || "",
          a.interview_round || "",
          a.interview_round || "",
          a.interview_date || "",
          a.interview_date || "",
          a.interview_mode || "",
          a.interview_mode || "",
          a.meeting_link || "",
          a.meeting_link || "",
          Number(exRow.id)
        );
      } else if (a.company) {
        insertApp.run(
          userId,
          a.job_id,
          a.hr_contact_id,
          a.company,
          a.role_title || "Software Engineer",
          a.channel || "portal",
          a.match_score || 84,
          status,
          verifiedVal,
          a.email_message_id || "",
          a.external_confirmed_at || "",
          a.opened_at || (isExternalOpened ? a.applied_at || new Date().toISOString() : ""),
          deliveryNote ||
            (isExternalOpened
              ? "Opened external application link (awaiting submission confirmation)"
              : "Verified submission restored from session sync"),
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
}

declare global {
  // eslint-disable-next-line no-var
  var __apcAppliedOverlayVer: Record<number, number> | undefined;
}

function getAppliedOverlayMap(): Record<number, number> {
  if (!globalThis.__apcAppliedOverlayVer) {
    globalThis.__apcAppliedOverlayVer = {};
  }
  return globalThis.__apcAppliedOverlayVer;
}

export function signOverlay(compressedB64: string): string {
  return crypto
    .createHmac("sha256", AUTH_SIGNING_SECRET)
    .update(compressedB64)
    .digest("base64url");
}

export function encodeOverlayPayload(payload: ServerlessOverlayPayload): string {
  const rawJson = Buffer.from(JSON.stringify(payload), "utf8");
  const compressed = zlib.deflateRawSync(rawJson, { level: 9 }).toString("base64url");
  return `${compressed}.${signOverlay(compressed)}`;
}

export function decodeOverlayPayload(token: string): ServerlessOverlayPayload | null {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const compressed = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = signOverlay(compressed);
  const bufA = Buffer.from(expectedSig, "utf8");
  const bufB = Buffer.from(sig, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return null;

  try {
    const inflated = zlib.inflateRawSync(Buffer.from(compressed, "base64url")).toString("utf8");
    const parsed = JSON.parse(inflated) as ServerlessOverlayPayload;
    if (!parsed || typeof parsed.uid !== "number" || typeof parsed.ver !== "number") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function compactLinkedInProfileJson(raw: unknown, maxChars: number): string {
  if (maxChars <= 0 || typeof raw !== "string" || !raw.trim() || raw.trim() === "{}") {
    return "{}";
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "{}";
    const full = JSON.stringify(parsed);
    if (full.length <= maxChars) return full;

    // Build a strictly valid compact JSON subset so we NEVER truncate mid-JSON
    const compact: Record<string, unknown> = {
      synced: Boolean(parsed.synced),
      handle: String(parsed.handle || ""),
      publicUrl: String(parsed.publicUrl || ""),
      fullName: String(parsed.fullName || ""),
      headline: String(parsed.headline || "").slice(0, 160),
      totalExperience: String(parsed.totalExperience || ""),
      location: String(parsed.location || "").slice(0, 80),
      about: String(parsed.about || "").slice(0, 200),
      openToWork: Boolean(parsed.openToWork ?? true),
      openToRoles: Array.isArray(parsed.openToRoles) ? parsed.openToRoles.slice(0, 4) : [],
      topSkills: Array.isArray(parsed.topSkills) ? parsed.topSkills.slice(0, 18) : [],
      experience: Array.isArray(parsed.experience) ? parsed.experience.slice(0, 2) : [],
      education: Array.isArray(parsed.education) ? parsed.education.slice(0, 2) : [],
      certifications: Array.isArray(parsed.certifications) ? parsed.certifications.slice(0, 3) : [],
      trailheadOrPortfolioUrl: String(parsed.trailheadOrPortfolioUrl || ""),
      syncMethod: String(parsed.syncMethod || ""),
      syncedAt: String(parsed.syncedAt || ""),
    };
    const serialized = JSON.stringify(compact);
    if (serialized.length <= maxChars) return serialized;

    // Minimal valid JSON fallback (no experience/about prose)
    const minimal = JSON.stringify({
      synced: compact.synced,
      handle: compact.handle,
      publicUrl: compact.publicUrl,
      fullName: compact.fullName,
      headline: compact.headline,
      totalExperience: compact.totalExperience,
      location: compact.location,
      openToWork: compact.openToWork,
      openToRoles: compact.openToRoles,
      topSkills: compact.topSkills,
      syncedAt: compact.syncedAt,
    });
    return minimal.length <= maxChars ? minimal : "{}";
  } catch {
    return "{}";
  }
}

function isValidJsonObjectString(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const t = raw.trim();
  if (!t || t === "{}") return false;
  try {
    const parsed = JSON.parse(t);
    return Boolean(parsed && typeof parsed === "object" && !Array.isArray(parsed));
  } catch {
    return false;
  }
}

export async function saveServerlessStateOverlay(userId: number): Promise<void> {
  try {
    const isServerlessRuntime = Boolean(
      process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
    );
    if (process.env.NODE_ENV === "production" && !isServerlessRuntime) {
      // Persistent-disk production servers (Hostinger/VPS/Docker) keep full state in SQLite;
      // skip emitting large overlay cookies that can exceed reverse-proxy (LiteSpeed) 8KB header limits.
      await pushUserSnapshotToRemote(userId);
      return;
    }

    const db = getDb();
    const userRow = db
      .prepare(
        `SELECT email, full_name, college_branch, graduation_year, center,
                linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone
         FROM users WHERE id = ? LIMIT 1`
      )
      .get(userId) as Record<string, unknown> | undefined;

    const pRow = db
      .prepare(
        `SELECT candidate_track, headline, experience_level, min_salary, skills_json,
                target_roles_json, preferred_locations_json, cgpa, active_backlogs,
                academic_projects_json, internship_summary, years_of_experience,
                current_company, current_designation, current_ctc, notice_period,
                onboarding_completed, resume_filename, resume_text, smtp_host, smtp_port,
                smtp_user, smtp_pass, smtp_verified, plan_tier, linkedin_synced_at,
                linkedin_profile_json, google_refresh_token, google_gmail_connected
         FROM student_profiles WHERE user_id = ? LIMIT 1`
      )
      .get(userId) as Record<string, unknown> | undefined;

    const subRow = db
      .prepare(
        `SELECT plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
                started_at, expires_at, payment_method, last_transaction_ref
         FROM subscriptions WHERE user_id = ? LIMIT 1`
      )
      .get(userId) as Record<string, unknown> | undefined;

    const paymentRows = db
      .prepare(
        `SELECT invoice_no, plan_id, plan_name, amount_inr, currency, payment_method,
                promo_code, transaction_ref, status, created_at
         FROM payment_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 3`
      )
      .all(userId) as Array<Record<string, unknown>>;

    const ivRows = db
      .prepare(
        `SELECT candidate_track, target_role, level, unlocked, completed,
                best_score, attempts, badge_earned, last_completed_at
         FROM interview_stage_progress WHERE user_id = ? ORDER BY level ASC`
      )
      .all(userId) as Array<Record<string, unknown>>;

    const {
      appliedJobIds,
      appliedHrIds,
      externalOpenedJobIds,
      recentApps: recentAppRows,
    } = queryVerifiedSyncAppState(db, userId, 25);

    const recentInboxRows = db
      .prepare(
        `SELECT message_id, from_name, from_email, subject, snippet, category,
                company, role_title, meeting_link, detected_date, is_unread, received_at
         FROM gmail_messages
         WHERE student_id = ?
         ORDER BY received_at DESC, id DESC
         LIMIT 8`
      )
      .all(userId) as Array<Record<string, unknown>>;

    const appliedMap = getAppliedOverlayMap();
    const ver = Math.max(Date.now(), (appliedMap[userId] || 0) + 1);
    appliedMap[userId] = ver;

    const fullResumeText = String(pRow?.resume_text || "");
    const buildPayload = (
      resumeLimit: number,
      appsLimit: number,
      inboxLimit: number,
      snippetLimit: number
    ): ServerlessOverlayPayload => ({
      uid: userId,
      email: userRow?.email ? String(userRow.email).toLowerCase() : undefined,
      ver,
      profile: pRow
        ? {
            candidate_track: String(pRow.candidate_track || "student_passout"),
            headline: String(pRow.headline || "").slice(0, 180),
            experience_level: String(pRow.experience_level || "Fresher / Entry Level"),
            min_salary: String(pRow.min_salary || "4 LPA"),
            skills_json: String(pRow.skills_json || "[]"),
            target_roles_json: String(pRow.target_roles_json || "[]"),
            preferred_locations_json: String(pRow.preferred_locations_json || "[]"),
            cgpa: String(pRow.cgpa || ""),
            active_backlogs: Number(pRow.active_backlogs || 0),
            academic_projects_json:
              resumeLimit >= 400 ? String(pRow.academic_projects_json || "[]").slice(0, 1000) : "[]",
            internship_summary: String(pRow.internship_summary || "").slice(0, 220),
            years_of_experience: String(pRow.years_of_experience || ""),
            current_company: String(pRow.current_company || ""),
            current_designation: String(pRow.current_designation || ""),
            current_ctc: String(pRow.current_ctc || ""),
            notice_period: String(pRow.notice_period || "Immediate / 30 Days"),
            onboarding_completed: Number(pRow.onboarding_completed || 0),
            resume_filename: String(pRow.resume_filename || ""),
            resume_excerpt: fullResumeText.slice(0, resumeLimit),
            smtp_host: String(pRow.smtp_host || ""),
            smtp_port:
              typeof pRow.smtp_port === "number"
                ? pRow.smtp_port
                : pRow.smtp_port
                  ? Number(pRow.smtp_port)
                  : undefined,
            smtp_user: String(pRow.smtp_user || ""),
            smtp_pass: "",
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
            linkedin_profile_json: compactLinkedInProfileJson(
              pRow.linkedin_profile_json,
              resumeLimit >= 400 ? 1100 : 0
            ),
            google_refresh_token: "",
            google_gmail_connected: Number(pRow.google_gmail_connected || 0),
          }
        : null,
      subscription: subRow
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
        : null,
      payments: paymentRows.map((pt) => ({
        invoice_no: String(pt.invoice_no || ""),
        plan_id: String(pt.plan_id || ""),
        plan_name: String(pt.plan_name || ""),
        amount_inr: Number(pt.amount_inr || 0),
        currency: String(pt.currency || "INR"),
        payment_method: String(pt.payment_method || "UPI"),
        promo_code: String(pt.promo_code || ""),
        transaction_ref: String(pt.transaction_ref || ""),
        status: String(pt.status || "paid"),
        created_at: String(pt.created_at || ""),
      })),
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
      verifiedSubmissionsV23: true,
      appliedJobIds: appliedJobIds.length > 0 ? appliedJobIds : undefined,
      appliedHrIds: appliedHrIds.length > 0 ? appliedHrIds : undefined,
      externalOpenedJobIds: externalOpenedJobIds.length > 0 ? externalOpenedJobIds : undefined,
      recentApps: recentAppRows.slice(0, appsLimit).map((a) => ({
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
        verified_submission: Number(a.verified_submission || 0),
        email_message_id: String(a.email_message_id || "").slice(0, 120),
        external_confirmed_at: String(a.external_confirmed_at || ""),
        opened_at: String(a.opened_at || ""),
        delivery_note: snippetLimit >= 75 ? String(a.delivery_note || "").slice(0, 100) : undefined,
        hr_replied: Number(a.hr_replied || 0),
        reply_summary: String(a.reply_summary || "").slice(0, snippetLimit),
        interview_round: String(a.interview_round || ""),
        interview_date: String(a.interview_date || ""),
        interview_mode: String(a.interview_mode || ""),
        meeting_link: String(a.meeting_link || ""),
        applied_at: String(a.applied_at || ""),
      })),
      recentInbox: recentInboxRows.slice(0, inboxLimit).map((m) => ({
        message_id: String(m.message_id || ""),
        from_name: String(m.from_name || "").slice(0, 60),
        from_email: String(m.from_email || ""),
        subject: String(m.subject || "").slice(0, 100),
        snippet: String(m.snippet || "").slice(0, snippetLimit),
        category: String(m.category || "hr_reply"),
        company: String(m.company || "").slice(0, 60),
        role_title: String(m.role_title || "").slice(0, 80),
        meeting_link: String(m.meeting_link || ""),
        detected_date: String(m.detected_date || ""),
        is_unread: Number(m.is_unread ?? 1),
        received_at: String(m.received_at || ""),
      })),
    });

    const budgets: Array<[number, number, number, number]> = [
      [1400, 25, 8, 130],
      [900, 20, 6, 110],
      [400, 14, 5, 100],
      [150, 6, 3, 75],
      [0, 2, 2, 50],
    ];

    let token = "";
    for (const [rLim, aLim, iLim, sLim] of budgets) {
      token = encodeOverlayPayload(buildPayload(rLim, aLim, iLim, sLim));
      if (token.length <= 3500) break;
    }

    if (token.length > 3650) {
      // Final ultra-minimal guard so Set-Cookie never exceeds browser 4KB cap
      token = encodeOverlayPayload({
        uid: userId,
        email: userRow?.email ? String(userRow.email).toLowerCase() : undefined,
        ver,
        profile: buildPayload(0, 0, 0, 0).profile,
        subscription: buildPayload(0, 0, 0, 0).subscription,
        interviewProgress: buildPayload(0, 0, 0, 0).interviewProgress,
        verifiedSubmissionsV23: true,
        appliedJobIds: appliedJobIds.slice(0, 100),
        appliedHrIds: appliedHrIds.slice(0, 50),
        externalOpenedJobIds: externalOpenedJobIds.slice(0, 50),
      });
    }

    const store = await cookies();
    const userEmail = userRow?.email ? String(userRow.email) : undefined;
    const emailCookieName = getOverlayCookieNameForEmail(userEmail);
    const cookieMaxAge = 60 * 60 * 24 * 30; // 30 days
    const isSecure = Boolean(process.env.VERCEL || process.env.COOKIE_SECURE === "true");

    // Write email-scoped cookie for multi-user isolation on shared lab browsers
    store.set(emailCookieName, token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: "lax",
      path: "/",
      maxAge: cookieMaxAge,
    });

    // Also write generic OVERLAY_COOKIE_NAME for backwards compatibility
    store.set(OVERLAY_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: "lax",
      path: "/",
      maxAge: cookieMaxAge,
    });

    // Prune stale overlay cookies if more than 2 distinct apc_ov_* cookies exist on browser
    try {
      const allCookies = store.getAll();
      const ovCookies = allCookies.filter(
        (c) => c.name.startsWith("apc_ov_") && c.name !== emailCookieName
      );
      if (ovCookies.length >= 2) {
        for (let i = 1; i < ovCookies.length; i++) {
          store.delete(ovCookies[i].name);
        }
      }
    } catch {
      // Ignore prune errors
    }
    // Also persist full snapshot to remote cloud backend (Upstash Redis / Turso) if configured
    await pushUserSnapshotToRemote(userId);
  } catch {
    // Ignore when called outside mutable Route Handler / Server Action response headers
  }
}

export function applyServerlessStateOverlay(
  rawOverlayCookie: string | undefined,
  userId: number,
  expectedEmail?: string
): void {
  if (!rawOverlayCookie) return;
  const payload = decodeOverlayPayload(rawOverlayCookie);
  if (!payload) return;

  // Verify overlay belongs to the same authenticated user
  if (expectedEmail && payload.email) {
    if (payload.email.toLowerCase() !== expectedEmail.toLowerCase()) return;
  } else if (payload.uid !== userId) {
    return;
  }

  const appliedMap = getAppliedOverlayMap();
  if ((appliedMap[userId] || 0) >= payload.ver) {
    return; // Already applied on this warm container
  }

  const db = getDb();
  try {
    db.exec("BEGIN IMMEDIATE;");

    // 1. Upsert student_profiles delta
    if (payload.profile) {
      const p = payload.profile;
      const safeLinkedInProfileJson = isValidJsonObjectString(p.linkedin_profile_json)
        ? String(p.linkedin_profile_json)
        : "{}";
      db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(userId);
      db.prepare(
        `UPDATE student_profiles
         SET candidate_track = ?,
             headline = CASE WHEN ? != '' THEN ? ELSE headline END,
             experience_level = ?,
             min_salary = ?,
             skills_json = CASE WHEN ? != '[]' THEN ? ELSE skills_json END,
             target_roles_json = CASE WHEN ? != '[]' THEN ? ELSE target_roles_json END,
             preferred_locations_json = CASE WHEN ? != '[]' THEN ? ELSE preferred_locations_json END,
             cgpa = ?,
             active_backlogs = ?,
             academic_projects_json = CASE WHEN ? != '[]' AND ? != '' THEN ? ELSE academic_projects_json END,
             internship_summary = ?,
             years_of_experience = ?,
             current_company = ?,
             current_designation = ?,
             current_ctc = ?,
             notice_period = ?,
             onboarding_completed = MAX(onboarding_completed, ?),
             resume_filename = CASE WHEN ? != '' THEN ? ELSE resume_filename END,
             resume_text = CASE
               WHEN ? != '' AND (resume_text = '' OR resume_filename != ? OR length(resume_text) < length(?)) THEN ?
               ELSE resume_text
             END,
             smtp_host = CASE WHEN smtp_host = '' AND ? != '' THEN ? ELSE smtp_host END,
             smtp_port = CASE WHEN smtp_port = 0 AND ? > 0 THEN ? ELSE smtp_port END,
             smtp_user = CASE WHEN smtp_user = '' AND ? != '' THEN ? ELSE smtp_user END,
             smtp_pass = CASE WHEN smtp_pass = '' AND ? != '' THEN ? ELSE smtp_pass END,
             smtp_verified = MAX(smtp_verified, ?),
             plan_tier = ?,
             linkedin_synced_at = CASE WHEN ? != '' THEN ? ELSE linkedin_synced_at END,
             linkedin_profile_json = CASE WHEN ? != '{}' AND ? != '' THEN ? ELSE linkedin_profile_json END,
             google_refresh_token = CASE WHEN ? != '' THEN ? ELSE google_refresh_token END,
             google_gmail_connected = MAX(google_gmail_connected, ?),
             updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(
        p.candidate_track,
        p.headline,
        p.headline,
        p.experience_level,
        p.min_salary,
        p.skills_json,
        p.skills_json,
        p.target_roles_json,
        p.target_roles_json,
        p.preferred_locations_json,
        p.preferred_locations_json,
        p.cgpa,
        p.active_backlogs,
        p.academic_projects_json || "[]",
        p.academic_projects_json || "[]",
        p.academic_projects_json || "[]",
        p.internship_summary,
        p.years_of_experience,
        p.current_company,
        p.current_designation,
        p.current_ctc,
        p.notice_period,
        p.onboarding_completed,
        p.resume_filename,
        p.resume_filename,
        p.resume_excerpt,
        p.resume_filename,
        p.resume_excerpt,
        p.resume_excerpt,
        p.smtp_host || "",
        p.smtp_host || "",
        p.smtp_port || 0,
        p.smtp_port || 0,
        p.smtp_user,
        p.smtp_user,
        p.smtp_pass || "",
        p.smtp_pass || "",
        p.smtp_verified,
        p.plan_tier,
        p.linkedin_synced_at || "",
        p.linkedin_synced_at || "",
        safeLinkedInProfileJson,
        safeLinkedInProfileJson,
        safeLinkedInProfileJson,
        p.google_refresh_token || "",
        p.google_refresh_token || "",
        p.google_gmail_connected || 0,
        userId
      );

      const safeOverlayBranch =
        p.college_branch && !isCorruptedFieldValue(p.college_branch) ? p.college_branch : "";

      if (
        p.linkedin_url ||
        p.naukri_url ||
        p.phone ||
        p.full_name ||
        safeOverlayBranch ||
        p.graduation_year ||
        p.center
      ) {
        db.prepare(
          `UPDATE users
           SET linkedin_url = CASE WHEN ? != '' THEN ? ELSE linkedin_url END,
               linkedin_connected = MAX(linkedin_connected, ?),
               naukri_url = CASE WHEN ? != '' THEN ? ELSE naukri_url END,
               naukri_connected = MAX(naukri_connected, ?),
               phone = CASE WHEN ? != '' THEN ? ELSE phone END,
               full_name = CASE WHEN ? != '' THEN ? ELSE full_name END,
               college_branch = CASE WHEN ? != '' THEN ? ELSE college_branch END,
               graduation_year = CASE WHEN ? != '' THEN ? ELSE graduation_year END,
               center = CASE WHEN ? != '' THEN ? ELSE center END
           WHERE id = ?`
        ).run(
          p.linkedin_url || "",
          p.linkedin_url || "",
          p.linkedin_connected || 0,
          p.naukri_url || "",
          p.naukri_url || "",
          p.naukri_connected || 0,
          p.phone || "",
          p.phone || "",
          p.full_name || "",
          p.full_name || "",
          safeOverlayBranch,
          safeOverlayBranch,
          p.graduation_year || "",
          p.graduation_year || "",
          p.center || "",
          p.center || "",
          userId
        );
      }
    }

    // 2. Upsert subscription & payment invoices (never downgrade Admin Full Access Grant to free_trial)
    if (payload.subscription) {
      const s = payload.subscription;
      const existingAdminSub = db
        .prepare(
          "SELECT plan_id, payment_method FROM subscriptions WHERE user_id = ? LIMIT 1"
        )
        .get(userId) as { plan_id?: string; payment_method?: string } | undefined;
      const isAdminGranted =
        existingAdminSub?.payment_method === "Admin Full Access Grant" &&
        (existingAdminSub?.plan_id === "ultimate_2500" ||
          existingAdminSub?.plan_id === "student_full_access");
      if (!isAdminGranted || s.plan_id === existingAdminSub?.plan_id) {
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
          userId,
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
    }

    if (Array.isArray(payload.payments)) {
      const insPay = db.prepare(
        `INSERT OR IGNORE INTO payment_transactions
          (user_id, invoice_no, plan_id, plan_name, amount_inr, currency, payment_method, promo_code, transaction_ref, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const pt of payload.payments) {
        if (!pt.invoice_no) continue;
        insPay.run(
          userId,
          pt.invoice_no,
          pt.plan_id,
          pt.plan_name,
          pt.amount_inr,
          pt.currency || "INR",
          pt.payment_method || "UPI",
          pt.promo_code || "",
          pt.transaction_ref || "SYNC",
          pt.status || "paid",
          pt.created_at || new Date().toISOString()
        );
      }
    }

    // 3. Upsert 6-Level Live AI Interview stage progress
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
          userId,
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

    // 4. If user ran 1-Click Auto-Apply All on another container, hydrate full batch on cold container
    const primaryRole = (() => {
      try {
        const arr = JSON.parse(payload.profile?.target_roles_json || "[]");
        return Array.isArray(arr) && arr[0] ? String(arr[0]) : "Software Engineer";
      } catch {
        return "Software Engineer";
      }
    })();

    // 5, 6, 7. ONLY restore applications & inbox if payload has verifiedSubmissionsV23 flag
    // (Prevents stale V22 cookies from re-injecting legacy unverified apps and inflated counts)
    if (payload.verifiedSubmissionsV23 === true) {
      restoreVerifiedSyncAppState(db, userId, primaryRole, {
        appliedJobIds: payload.appliedJobIds,
        appliedHrIds: payload.appliedHrIds,
        externalOpenedJobIds: payload.externalOpenedJobIds,
        recentApps: payload.recentApps,
      });

      // Upsert recent Gmail messages
      if (Array.isArray(payload.recentInbox)) {
        const findCompanyApp = db.prepare(
          `SELECT id FROM applications WHERE student_id = ? AND lower(company) LIKE ? AND ${VERIFIED_SUBMITTED_SQL} ORDER BY hr_replied DESC, id DESC LIMIT 1`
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
            ? (findCompanyApp.get(userId, `%${m.company.toLowerCase().slice(0, 18)}%`) as
                | { id: number }
                | undefined)
            : undefined;
          upsertMsg.run(
            userId,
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
    }

    db.exec("COMMIT;");
    appliedMap[userId] = payload.ver;
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // ignore rollback errors
    }
    console.error("[ServerlessSync] Failed applying state overlay:", err);
  }
}
