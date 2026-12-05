import type { DatabaseSync } from "node:sqlite";
import { publishRealtimeEvent } from "./realtime-bus";
import {
  normalizeLinkedInForDedup,
  normalizePhoneForDedup,
} from "./track-regulation";

export interface AbuseFlagEntry {
  type: string;
  reason: string;
  jobId?: number;
  title?: string;
  company?: string;
  at: string;
}

export function safeParseAbuseFlags(raw?: string | null): AbuseFlagEntry[] {
  try {
    const parsed = JSON.parse(String(raw || "[]"));
    return Array.isArray(parsed) ? (parsed as AbuseFlagEntry[]) : [];
  } catch {
    return [];
  }
}

export function isEducationalEmail(email?: string | null): boolean {
  const lower = String(email || "").trim().toLowerCase();
  const domain = lower.split("@")[1] || "";
  if (!domain) return false;
  return (
    domain.endsWith(".edu") ||
    domain.endsWith(".edu.in") ||
    domain.endsWith(".ac.in") ||
    domain.endsWith(".edu.au") ||
    domain.endsWith(".ac.uk")
  );
}

export function findExistingWorkProIdentityMatch(
  db: DatabaseSync,
  params: {
    phone?: string | null;
    linkedinUrl?: string | null;
    resumeHash?: string | null;
    excludeUserId?: number;
  }
): { matched: boolean; reason: string } {
  const normPhone = normalizePhoneForDedup(params.phone);
  const normLinkedIn = normalizeLinkedInForDedup(params.linkedinUrl);
  const resumeHash = String(params.resumeHash || "").trim();
  const excludeId = params.excludeUserId ?? -1;

  if (!normPhone && !normLinkedIn && !resumeHash) {
    return { matched: false, reason: "" };
  }

  const rows = db
    .prepare(
      `SELECT u.id, u.phone, u.linkedin_url, p.resume_hash
       FROM users u
       JOIN student_profiles p ON p.user_id = u.id
       WHERE u.id != ?
         AND (p.candidate_track = 'working_professional' OR COALESCE(p.track_locked, 0) = 1)
       LIMIT 500`
    )
    .all(excludeId) as Array<{
    id: number;
    phone?: string;
    linkedin_url?: string;
    resume_hash?: string;
  }>;

  for (const r of rows) {
    if (normPhone && normalizePhoneForDedup(r.phone) === normPhone) {
      return { matched: true, reason: "phone_matches_working_professional" };
    }
    if (normLinkedIn && normalizeLinkedInForDedup(r.linkedin_url) === normLinkedIn) {
      return { matched: true, reason: "linkedin_matches_working_professional" };
    }
    if (resumeHash && String(r.resume_hash || "").trim() === resumeHash) {
      return { matched: true, reason: "resume_hash_matches_working_professional" };
    }
  }

  return { matched: false, reason: "" };
}

export function downgradeToWorkingProfessional(
  db: DatabaseSync,
  userId: number,
  reason: string,
  flagEntry?: Omit<AbuseFlagEntry, "at">
): void {
  const row = db
    .prepare(
      `SELECT plan_tier, abuse_flags_json
       FROM student_profiles WHERE user_id = ? LIMIT 1`
    )
    .get(userId) as { plan_tier?: string; abuse_flags_json?: string } | undefined;

  const existingFlags = safeParseAbuseFlags(row?.abuse_flags_json);
  const nextFlags: AbuseFlagEntry[] = [
    ...existingFlags.slice(-19),
    {
      type: flagEntry?.type || "auto_downgrade",
      reason: flagEntry?.reason || reason,
      jobId: flagEntry?.jobId,
      title: flagEntry?.title,
      company: flagEntry?.company,
      at: new Date().toISOString(),
    },
  ];

  const currentPlan = String(row?.plan_tier || "").trim();
  const nextPlan =
    !currentPlan || currentPlan === "student_full_access" ? "free_trial" : currentPlan;

  db.prepare(
    `UPDATE student_profiles
     SET candidate_track = 'working_professional',
         plan_tier = ?,
         student_verification_status = 'flagged_experienced',
         track_locked = 1,
         track_locked_reason = ?,
         abuse_flags_json = ?,
         updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(nextPlan, reason, JSON.stringify(nextFlags), userId);

  // Revoke ₹0 student_full_access subscription if active and ensure free_trial exists
  db.prepare(
    `UPDATE subscriptions
     SET status = 'revoked', auto_renew = 0, updated_at = datetime('now')
     WHERE user_id = ? AND plan_id = 'student_full_access' AND status = 'active'`
  ).run(userId);

  const hasOtherActive = db
    .prepare(
      `SELECT id FROM subscriptions
       WHERE user_id = ? AND status = 'active' AND plan_id != 'student_full_access'
       LIMIT 1`
    )
    .get(userId);

  if (!hasOtherActive) {
    db.prepare(
      `INSERT INTO subscriptions
        (user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit, started_at, expires_at, auto_renew, payment_method, last_transaction_ref)
       VALUES (?, 'free_trial', 'active', 0, 25, 5, datetime('now'), datetime('now', '+30 days'), 0, 'Track Auto-Downgrade', 'AUTO-WORK-PRO-TRIAL')
       ON CONFLICT(user_id) DO UPDATE SET
         plan_id = 'free_trial',
         status = 'active',
         price_inr = 0,
         job_apply_limit = 25,
         hr_outreach_limit = 5,
         started_at = datetime('now'),
         expires_at = datetime('now', '+30 days'),
         auto_renew = 0,
         payment_method = 'Track Auto-Downgrade',
         last_transaction_ref = 'AUTO-WORK-PRO-TRIAL',
         updated_at = datetime('now')`
    ).run(userId);
  }

  try {
    publishRealtimeEvent({
      type: "track_downgraded",
      userId,
      data: {
        candidateTrack: "working_professional",
        planTier: nextPlan,
        reason,
      },
    });
  } catch {
    // Non-fatal in test/headless contexts
  }
}

export function recordExperiencedRoleAttempt(
  db: DatabaseSync,
  userId: number,
  job: { id: number; title: string; company: string; reason: string }
): { abuseFlagCount: number; downgraded: boolean } {
  const row = db
    .prepare(
      `SELECT abuse_flag_count, abuse_flags_json
       FROM student_profiles WHERE user_id = ? LIMIT 1`
    )
    .get(userId) as { abuse_flag_count?: number; abuse_flags_json?: string } | undefined;

  const nextCount = Number(row?.abuse_flag_count || 0) + 1;
  const existingFlags = safeParseAbuseFlags(row?.abuse_flags_json);
  const nextFlags: AbuseFlagEntry[] = [
    ...existingFlags.slice(-19),
    {
      type: "experienced_role_apply",
      reason: job.reason,
      jobId: job.id,
      title: job.title,
      company: job.company,
      at: new Date().toISOString(),
    },
  ];

  db.prepare(
    `UPDATE student_profiles
     SET abuse_flag_count = ?,
         abuse_flags_json = ?,
         updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(nextCount, JSON.stringify(nextFlags), userId);

  const downgraded = nextCount >= 3;
  if (downgraded) {
    downgradeToWorkingProfessional(
      db,
      userId,
      `Blocked after ${nextCount} attempts to apply for experienced roles (${job.title}) on the Student track`,
      {
        type: "auto_downgrade_repeated_experienced_apply",
        reason: job.reason,
        jobId: job.id,
        title: job.title,
        company: job.company,
      }
    );
  }

  return { abuseFlagCount: nextCount, downgraded };
}
