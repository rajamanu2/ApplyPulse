import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { getDb, RESUMES_DIR } from "./db";
import { isCorruptedFieldValue, isCorruptedResumeText } from "./resume-parser";

export interface RemoteUserSnapshot {
  ver: number;
  email: string;
  user: {
    id?: number;
    email: string;
    password_hash: string;
    full_name: string;
    role: string;
    linkedin_url: string;
    linkedin_connected: number;
    naukri_url: string;
    naukri_connected: number;
    phone: string;
    college_branch: string;
    graduation_year: string;
    center: string;
    google_sub: string;
    avatar_url: string;
  };
  profile: Record<string, unknown> | null;
  resume_blob_b64?: string;
  subscription: Record<string, unknown> | null;
  payments: Array<Record<string, unknown>>;
  interviewProgress: Array<Record<string, unknown>>;
  recentApps: Array<Record<string, unknown>>;
  recentInbox: Array<Record<string, unknown>>;
}

declare global {
  // eslint-disable-next-line no-var
  var __apcRemoteHydratedEmails: Record<string, number> | undefined;
}

function getHydratedMap(): Record<string, number> {
  if (!globalThis.__apcRemoteHydratedEmails) {
    globalThis.__apcRemoteHydratedEmails = {};
  }
  return globalThis.__apcRemoteHydratedEmails;
}

export type RemoteBackendKind = "upstash" | "turso" | "none";

export function getRemoteBackendConfig(): {
  kind: RemoteBackendKind;
  url: string;
  token: string;
} {
  const upstashUrl = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const upstashToken = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ""
  ).trim();
  if (upstashUrl && upstashToken) {
    return { kind: "upstash", url: upstashUrl, token: upstashToken };
  }

  const tursoUrlRaw = (process.env.TURSO_DATABASE_URL || process.env.LIBSQL_URL || "").trim();
  const tursoToken = (process.env.TURSO_AUTH_TOKEN || process.env.LIBSQL_AUTH_TOKEN || "").trim();
  if (tursoUrlRaw && tursoToken) {
    const tursoHttp = tursoUrlRaw
      .replace(/^libsql:\/\//i, "https://")
      .replace(/\/+$/, "");
    return { kind: "turso", url: tursoHttp, token: tursoToken };
  }

  return { kind: "none", url: "", token: "" };
}

export function isRemoteBackendConfigured(): boolean {
  return getRemoteBackendConfig().kind !== "none";
}

function snapshotKeyForEmail(email: string): string {
  const clean = email.trim().toLowerCase();
  const hash = crypto.createHash("sha256").update(clean).digest("hex").slice(0, 32);
  return `apc:user:v1:${hash}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 4500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

async function tursoPipeline(
  baseUrl: string,
  token: string,
  statements: Array<{ sql: string; args?: Array<{ type: "text"; value: string }> }>
): Promise<unknown[]> {
  const res = await fetchWithTimeout(`${baseUrl}/v2/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      requests: [
        ...statements.map((stmt) => ({ type: "execute", stmt })),
        { type: "close" },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`Turso HTTP ${res.status}`);
  }
  const data = (await res.json()) as { results?: unknown[] };
  return data.results || [];
}

async function writeSnapshotToRemote(email: string, snapshot: RemoteUserSnapshot): Promise<void> {
  const cfg = getRemoteBackendConfig();
  if (cfg.kind === "none") return;
  const key = snapshotKeyForEmail(email);
  const serialized = JSON.stringify(snapshot);

  if (cfg.kind === "upstash") {
    const res = await fetchWithTimeout(`${cfg.url}/set/${encodeURIComponent(key)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "text/plain; charset=utf-8",
      },
      body: serialized,
    });
    if (!res.ok) {
      throw new Error(`Upstash SET failed: HTTP ${res.status}`);
    }
    return;
  }

  if (cfg.kind === "turso") {
    await tursoPipeline(cfg.url, cfg.token, [
      {
        sql: `CREATE TABLE IF NOT EXISTS apc_user_snapshots (
                email_key TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                updated_at TEXT NOT NULL
              )`,
      },
      {
        sql: `INSERT INTO apc_user_snapshots (email_key, payload, updated_at)
              VALUES (?, ?, ?)
              ON CONFLICT(email_key) DO UPDATE SET
                payload = excluded.payload,
                updated_at = excluded.updated_at`,
        args: [
          { type: "text", value: key },
          { type: "text", value: serialized },
          { type: "text", value: new Date().toISOString() },
        ],
      },
    ]);
  }
}

async function readSnapshotFromRemote(email: string): Promise<RemoteUserSnapshot | null> {
  const cfg = getRemoteBackendConfig();
  if (cfg.kind === "none") return null;
  const key = snapshotKeyForEmail(email);

  if (cfg.kind === "upstash") {
    const res = await fetchWithTimeout(`${cfg.url}/get/${encodeURIComponent(key)}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${cfg.token}` },
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { result?: string | null } | null;
    if (!data?.result) return null;
    try {
      const parsed = JSON.parse(data.result) as RemoteUserSnapshot;
      return parsed?.email ? parsed : null;
    } catch {
      return null;
    }
  }

  if (cfg.kind === "turso") {
    const results = await tursoPipeline(cfg.url, cfg.token, [
      {
        sql: `CREATE TABLE IF NOT EXISTS apc_user_snapshots (
                email_key TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                updated_at TEXT NOT NULL
              )`,
      },
      {
        sql: `SELECT payload FROM apc_user_snapshots WHERE email_key = ? LIMIT 1`,
        args: [{ type: "text", value: key }],
      },
    ]);
    const second = results[1] as {
      response?: { result?: { rows?: Array<Array<{ value?: string }>> } };
    };
    const raw = second?.response?.result?.rows?.[0]?.[0]?.value;
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as RemoteUserSnapshot;
      return parsed?.email ? parsed : null;
    } catch {
      return null;
    }
  }

  return null;
}

export function buildRemoteUserSnapshot(db: DatabaseSync, userId: number): RemoteUserSnapshot | null {
  const userRow = db
    .prepare(
      `SELECT id, email, password_hash, full_name, role, linkedin_url, linkedin_connected,
              naukri_url, naukri_connected, phone, college_branch, graduation_year, center,
              google_sub, avatar_url
       FROM users WHERE id = ? LIMIT 1`
    )
    .get(userId) as Record<string, unknown> | undefined;

  if (!userRow?.email) return null;
  const email = String(userRow.email).trim().toLowerCase();

  const pRow = db
    .prepare(
      `SELECT headline, resume_filename, resume_path, resume_text, resume_blob,
              skills_json, target_roles_json, preferred_locations_json,
              experience_level, min_salary, auto_apply_enabled, daily_limit,
              min_match_score, onboarding_completed, smtp_host, smtp_port,
              smtp_user, smtp_pass, smtp_verified, linkedin_profile_json,
              linkedin_synced_at, gmail_last_uid, gmail_last_scan_at,
              gmail_scan_error, gmail_auth_failures, plan_tier, candidate_track,
              cgpa, active_backlogs, academic_projects_json, internship_summary,
              years_of_experience, current_company, current_designation,
              current_ctc, notice_period, google_access_token, google_refresh_token,
              google_token_expires_at, google_gmail_connected,
              email_subject_template, email_body_template
       FROM student_profiles WHERE user_id = ? LIMIT 1`
    )
    .get(userId) as Record<string, unknown> | undefined;

  let resumeBlobB64 = "";
  if (pRow?.resume_blob instanceof Uint8Array && pRow.resume_blob.byteLength > 0 && pRow.resume_blob.byteLength <= 1_500_000) {
    resumeBlobB64 = Buffer.from(pRow.resume_blob).toString("base64");
  }

  const profileCopy = pRow ? { ...pRow } : null;
  if (profileCopy) {
    delete profileCopy.resume_blob;
  }

  const subRow = db
    .prepare(
      `SELECT plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
              started_at, expires_at, payment_method, last_transaction_ref
       FROM subscriptions WHERE user_id = ? LIMIT 1`
    )
    .get(userId) as Record<string, unknown> | undefined;

  const payments = db
    .prepare(
      `SELECT invoice_no, plan_id, plan_name, amount_inr, currency, payment_method,
              promo_code, transaction_ref, status, created_at
       FROM payment_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 10`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const interviewProgress = db
    .prepare(
      `SELECT candidate_track, target_role, level, unlocked, completed,
              best_score, attempts, badge_earned, last_completed_at
       FROM interview_stage_progress WHERE user_id = ? ORDER BY level ASC`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const recentApps = db
    .prepare(
      `SELECT job_id, hr_contact_id, company, role_title, channel, match_score,
              status, verified_submission, email_message_id, external_confirmed_at,
              opened_at, delivery_note, hr_replied, reply_summary, interview_round,
              interview_date, interview_mode, meeting_link, applied_at
       FROM applications WHERE student_id = ? ORDER BY id DESC LIMIT 120`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const recentInbox = db
    .prepare(
      `SELECT message_id, from_name, from_email, subject, snippet, category,
              company, role_title, meeting_link, detected_date, is_unread, received_at
       FROM gmail_messages WHERE student_id = ? ORDER BY received_at DESC, id DESC LIMIT 40`
    )
    .all(userId) as Array<Record<string, unknown>>;

  return {
    ver: Date.now(),
    email,
    user: {
      id: Number(userRow.id),
      email,
      password_hash: String(userRow.password_hash || ""),
      full_name: String(userRow.full_name || ""),
      role: String(userRow.role || "student"),
      linkedin_url: String(userRow.linkedin_url || ""),
      linkedin_connected: Number(Boolean(userRow.linkedin_connected)),
      naukri_url: String(userRow.naukri_url || ""),
      naukri_connected: Number(Boolean(userRow.naukri_connected)),
      phone: String(userRow.phone || ""),
      college_branch: isCorruptedFieldValue(String(userRow.college_branch || ""))
        ? ""
        : String(userRow.college_branch || ""),
      graduation_year: String(userRow.graduation_year || "2026"),
      center: String(userRow.center || ""),
      google_sub: String(userRow.google_sub || ""),
      avatar_url: String(userRow.avatar_url || ""),
    },
    profile: profileCopy,
    resume_blob_b64: resumeBlobB64 || undefined,
    subscription: subRow || null,
    payments,
    interviewProgress,
    recentApps,
    recentInbox,
  };
}

export async function pushUserSnapshotToRemote(userId: number): Promise<void> {
  if (!isRemoteBackendConfigured()) return;
  try {
    const db = getDb();
    const snapshot = buildRemoteUserSnapshot(db, userId);
    if (!snapshot) return;
    await writeSnapshotToRemote(snapshot.email, snapshot);
    getHydratedMap()[snapshot.email] = snapshot.ver;
  } catch (err) {
    console.warn("[RemoteVault] Non-fatal push error:", err instanceof Error ? err.message : err);
  }
}

export function restoreRemoteSnapshotToLocalDb(
  db: DatabaseSync,
  snapshot: RemoteUserSnapshot
): number | null {
  const email = snapshot.email.trim().toLowerCase();
  if (!email) return null;

  let userRow = db
    .prepare("SELECT id FROM users WHERE lower(email) = ? LIMIT 1")
    .get(email) as { id: number } | undefined;

  if (!userRow) {
    const u = snapshot.user;
    db.prepare(
      `INSERT OR IGNORE INTO users
       (email, password_hash, full_name, role, linkedin_url, linkedin_connected,
        naukri_url, naukri_connected, phone, college_branch, graduation_year, center,
        google_sub, avatar_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      email,
      u.password_hash || "remote-hydrated",
      u.full_name || email.split("@")[0],
      u.role === "admin" ? "admin" : "student",
      u.linkedin_url || "",
      u.linkedin_connected || 0,
      u.naukri_url || "",
      u.naukri_connected || 0,
      u.phone || "",
      u.college_branch || "",
      u.graduation_year || "2026",
      u.center || "",
      u.google_sub || "",
      u.avatar_url || ""
    );
    userRow = db
      .prepare("SELECT id FROM users WHERE lower(email) = ? LIMIT 1")
      .get(email) as { id: number } | undefined;
  } else {
    const u = snapshot.user;
    db.prepare(
      `UPDATE users
       SET full_name = CASE WHEN full_name = '' AND ? != '' THEN ? ELSE full_name END,
           linkedin_url = CASE WHEN linkedin_url = '' AND ? != '' THEN ? ELSE linkedin_url END,
           linkedin_connected = MAX(linkedin_connected, ?),
           naukri_url = CASE WHEN naukri_url = '' AND ? != '' THEN ? ELSE naukri_url END,
           naukri_connected = MAX(naukri_connected, ?),
           phone = CASE WHEN phone = '' AND ? != '' THEN ? ELSE phone END,
           college_branch = CASE WHEN college_branch = '' AND ? != '' THEN ? ELSE college_branch END,
           graduation_year = CASE WHEN graduation_year = '' AND ? != '' THEN ? ELSE graduation_year END,
           center = CASE WHEN center = '' AND ? != '' THEN ? ELSE center END,
           google_sub = CASE WHEN google_sub = '' AND ? != '' THEN ? ELSE google_sub END,
           avatar_url = CASE WHEN avatar_url = '' AND ? != '' THEN ? ELSE avatar_url END
       WHERE id = ?`
    ).run(
      u.full_name || "",
      u.full_name || "",
      u.linkedin_url || "",
      u.linkedin_url || "",
      u.linkedin_connected || 0,
      u.naukri_url || "",
      u.naukri_url || "",
      u.naukri_connected || 0,
      u.phone || "",
      u.phone || "",
      u.college_branch || "",
      u.college_branch || "",
      u.graduation_year || "",
      u.graduation_year || "",
      u.center || "",
      u.center || "",
      u.google_sub || "",
      u.google_sub || "",
      u.avatar_url || "",
      u.avatar_url || "",
      userRow.id
    );
  }

  if (!userRow) return null;
  const userId = Number(userRow.id);

  if (snapshot.profile && snapshot.user.role !== "admin") {
    const p = snapshot.profile;
    db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(userId);

    const existing = db
      .prepare(
        `SELECT smtp_user, smtp_pass, smtp_verified, google_refresh_token, google_gmail_connected,
                resume_filename, resume_text, onboarding_completed, skills_json, target_roles_json,
                preferred_locations_json, headline
         FROM student_profiles WHERE user_id = ? LIMIT 1`
      )
      .get(userId) as Record<string, unknown> | undefined;

    const remoteResumeText = String(p.resume_text || "");
    const localResumeText = String(existing?.resume_text || "");
    const useRemoteResume =
      remoteResumeText.length > localResumeText.length && !isCorruptedResumeText(remoteResumeText);

    let resumeBlobBuf: Uint8Array | null = null;
    let restoredResumePath = "";
    if (snapshot.resume_blob_b64) {
      try {
        resumeBlobBuf = Buffer.from(snapshot.resume_blob_b64, "base64");
        if (resumeBlobBuf.byteLength > 0 && p.resume_filename) {
          if (!fs.existsSync(RESUMES_DIR)) fs.mkdirSync(RESUMES_DIR, { recursive: true });
          const safeName = path.basename(String(p.resume_filename)).replace(/[^a-zA-Z0-9._-]/g, "_");
          const targetPath = path.join(RESUMES_DIR, `student-${userId}-${safeName}`);
          fs.writeFileSync(targetPath, resumeBlobBuf);
          restoredResumePath = targetPath;
        }
      } catch {
        resumeBlobBuf = null;
      }
    }

    db.prepare(
      `UPDATE student_profiles
       SET headline = CASE WHEN headline = '' AND ? != '' THEN ? ELSE headline END,
           resume_filename = CASE WHEN resume_filename = '' AND ? != '' THEN ? ELSE resume_filename END,
           resume_path = CASE WHEN ? != '' THEN ? ELSE resume_path END,
           resume_text = CASE WHEN ? = 1 THEN ? ELSE resume_text END,
           resume_blob = COALESCE(resume_blob, ?),
           skills_json = CASE WHEN (skills_json = '[]' OR skills_json = '') AND ? != '[]' THEN ? ELSE skills_json END,
           target_roles_json = CASE WHEN (target_roles_json = '[]' OR target_roles_json = '') AND ? != '[]' THEN ? ELSE target_roles_json END,
           preferred_locations_json = CASE WHEN (preferred_locations_json = '[]' OR preferred_locations_json = '') AND ? != '[]' THEN ? ELSE preferred_locations_json END,
           experience_level = CASE WHEN (experience_level = '' OR experience_level = 'Fresher / Entry Level') AND ? != '' THEN ? ELSE experience_level END,
           min_salary = CASE WHEN min_salary = '' AND ? != '' THEN ? ELSE min_salary END,
           auto_apply_enabled = COALESCE(?, auto_apply_enabled),
           daily_limit = COALESCE(?, daily_limit),
           min_match_score = COALESCE(?, min_match_score),
           onboarding_completed = MAX(onboarding_completed, ?),
           smtp_host = CASE WHEN smtp_host = '' AND ? != '' THEN ? ELSE smtp_host END,
           smtp_port = CASE WHEN smtp_port = 0 AND ? > 0 THEN ? ELSE smtp_port END,
           smtp_user = CASE WHEN smtp_user = '' AND ? != '' THEN ? ELSE smtp_user END,
           smtp_pass = CASE WHEN smtp_pass = '' AND ? != '' THEN ? ELSE smtp_pass END,
           smtp_verified = MAX(smtp_verified, ?),
           google_access_token = CASE WHEN google_access_token = '' AND ? != '' THEN ? ELSE google_access_token END,
           google_refresh_token = CASE WHEN google_refresh_token = '' AND ? != '' THEN ? ELSE google_refresh_token END,
           google_token_expires_at = MAX(google_token_expires_at, ?),
           google_gmail_connected = MAX(google_gmail_connected, ?),
           candidate_track = CASE WHEN ? != '' THEN ? ELSE candidate_track END,
           cgpa = CASE WHEN cgpa = '' AND ? != '' THEN ? ELSE cgpa END,
           active_backlogs = MAX(active_backlogs, ?),
           academic_projects_json = CASE WHEN (academic_projects_json = '[]' OR academic_projects_json = '') AND ? != '[]' THEN ? ELSE academic_projects_json END,
           internship_summary = CASE WHEN internship_summary = '' AND ? != '' THEN ? ELSE internship_summary END,
           years_of_experience = CASE WHEN years_of_experience = '' AND ? != '' THEN ? ELSE years_of_experience END,
           current_company = CASE WHEN current_company = '' AND ? != '' THEN ? ELSE current_company END,
           current_designation = CASE WHEN current_designation = '' AND ? != '' THEN ? ELSE current_designation END,
           current_ctc = CASE WHEN current_ctc = '' AND ? != '' THEN ? ELSE current_ctc END,
           notice_period = CASE WHEN notice_period = '' AND ? != '' THEN ? ELSE notice_period END,
           plan_tier = CASE WHEN plan_tier = 'free_trial' AND ? != '' THEN ? ELSE plan_tier END,
           linkedin_synced_at = CASE WHEN linkedin_synced_at = '' AND ? != '' THEN ? ELSE linkedin_synced_at END,
           linkedin_profile_json = CASE WHEN (linkedin_profile_json = '{}' OR linkedin_profile_json = '') AND ? != '{}' THEN ? ELSE linkedin_profile_json END,
           email_subject_template = CASE WHEN email_subject_template = '' AND ? != '' THEN ? ELSE email_subject_template END,
           email_body_template = CASE WHEN email_body_template = '' AND ? != '' THEN ? ELSE email_body_template END,
           updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(
      String(p.headline || ""),
      String(p.headline || ""),
      String(p.resume_filename || ""),
      String(p.resume_filename || ""),
      restoredResumePath,
      restoredResumePath,
      useRemoteResume ? 1 : 0,
      remoteResumeText,
      resumeBlobBuf,
      String(p.skills_json || "[]"),
      String(p.skills_json || "[]"),
      String(p.target_roles_json || "[]"),
      String(p.target_roles_json || "[]"),
      String(p.preferred_locations_json || "[]"),
      String(p.preferred_locations_json || "[]"),
      String(p.experience_level || ""),
      String(p.experience_level || ""),
      String(p.min_salary || ""),
      String(p.min_salary || ""),
      typeof p.auto_apply_enabled === "number" ? p.auto_apply_enabled : null,
      typeof p.daily_limit === "number" ? p.daily_limit : null,
      typeof p.min_match_score === "number" ? p.min_match_score : null,
      Number(p.onboarding_completed || 0),
      String(p.smtp_host || ""),
      String(p.smtp_host || ""),
      Number(p.smtp_port || 0),
      Number(p.smtp_port || 0),
      String(p.smtp_user || ""),
      String(p.smtp_user || ""),
      String(p.smtp_pass || ""),
      String(p.smtp_pass || ""),
      Number(p.smtp_verified || 0),
      String(p.google_access_token || ""),
      String(p.google_access_token || ""),
      String(p.google_refresh_token || ""),
      String(p.google_refresh_token || ""),
      Number(p.google_token_expires_at || 0),
      Number(p.google_gmail_connected || 0),
      String(p.candidate_track || ""),
      String(p.candidate_track || ""),
      String(p.cgpa || ""),
      String(p.cgpa || ""),
      Number(p.active_backlogs || 0),
      String(p.academic_projects_json || "[]"),
      String(p.academic_projects_json || "[]"),
      String(p.internship_summary || ""),
      String(p.internship_summary || ""),
      String(p.years_of_experience || ""),
      String(p.years_of_experience || ""),
      String(p.current_company || ""),
      String(p.current_company || ""),
      String(p.current_designation || ""),
      String(p.current_designation || ""),
      String(p.current_ctc || ""),
      String(p.current_ctc || ""),
      String(p.notice_period || ""),
      String(p.notice_period || ""),
      String(p.plan_tier || ""),
      String(p.plan_tier || ""),
      String(p.linkedin_synced_at || ""),
      String(p.linkedin_synced_at || ""),
      String(p.linkedin_profile_json || "{}"),
      String(p.linkedin_profile_json || "{}"),
      String(p.email_subject_template || ""),
      String(p.email_subject_template || ""),
      String(p.email_body_template || ""),
      String(p.email_body_template || ""),
      userId
    );
  }

  // 3. Restore subscription (only if local user has no active paid/higher subscription)
  if (snapshot.subscription && typeof snapshot.subscription === "object") {
    const sub = snapshot.subscription;
    const localActiveSub = db
      .prepare("SELECT id, status, plan_id FROM subscriptions WHERE user_id = ? AND status = 'active' LIMIT 1")
      .get(userId) as { id: number; status: string; plan_id: string } | undefined;
    if (!localActiveSub || (localActiveSub.plan_id === "free_trial" && String(sub.plan_id || "") !== "free_trial")) {
      db.prepare(
        `INSERT INTO subscriptions
          (user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
           started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(user_id) DO UPDATE SET
           plan_id = excluded.plan_id,
           status = excluded.status,
           price_inr = excluded.price_inr,
           job_apply_limit = excluded.job_apply_limit,
           hr_outreach_limit = excluded.hr_outreach_limit,
           started_at = excluded.started_at,
           expires_at = excluded.expires_at,
           auto_renew = excluded.auto_renew,
           payment_method = excluded.payment_method,
           last_transaction_ref = excluded.last_transaction_ref,
           updated_at = datetime('now')`
      ).run(
        userId,
        String(sub.plan_id || "free_trial"),
        String(sub.status || "active"),
        Number(sub.price_inr || 0),
        Number(sub.job_apply_limit || 25),
        Number(sub.hr_outreach_limit || 5),
        String(sub.started_at || new Date().toISOString()),
        String(sub.expires_at || ""),
        Number(sub.auto_renew ?? 1),
        String(sub.payment_method || "free"),
        String(sub.last_transaction_ref || "")
      );
    }
  }

  // 4. Restore payment_transactions
  if (Array.isArray(snapshot.payments)) {
    const insertPay = db.prepare(
      `INSERT OR IGNORE INTO payment_transactions
        (user_id, invoice_no, plan_id, plan_name, amount_inr, currency, payment_method, promo_code, transaction_ref, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const pay of snapshot.payments) {
      const invoiceNo = String(pay.invoice_no || "").trim();
      if (!invoiceNo) continue;
      insertPay.run(
        userId,
        invoiceNo,
        String(pay.plan_id || ""),
        String(pay.plan_name || pay.plan_id || "Plan"),
        Number(pay.amount_inr || 0),
        String(pay.currency || "INR"),
        String(pay.payment_method || "UPI"),
        String(pay.promo_code || ""),
        String(pay.transaction_ref || ""),
        String(pay.status || "paid"),
        String(pay.created_at || new Date().toISOString())
      );
    }
  }

  // 5. Restore interview_stage_progress monotonically
  if (Array.isArray(snapshot.interviewProgress)) {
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
    for (const iv of snapshot.interviewProgress) {
      upsertIv.run(
        userId,
        String(iv.candidate_track || "student_passout"),
        String(iv.target_role || ""),
        Number(iv.level || 1),
        Number(iv.unlocked || 0),
        Number(iv.completed || 0),
        Number(iv.best_score || 0),
        Number(iv.attempts || 0),
        String(iv.badge_earned || ""),
        String(iv.last_completed_at || "")
      );
    }
  }

  // 6. Restore applications (deduped by company + role_title)
  if (Array.isArray(snapshot.recentApps)) {
    const insertApp = db.prepare(
      `INSERT INTO applications
        (student_id, job_id, company, role_title, channel, match_score, status, verified_submission, opened_at,
         external_confirmed_at, cover_letter, email_subject, hr_replied, reply_summary, interview_round,
         interview_date, interview_mode, meeting_link, placed_ctc, applied_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const app of snapshot.recentApps) {
      const company = String(app.company || "").trim();
      const roleTitle = String(app.role_title || "").trim();
      if (!company || !roleTitle) continue;
      const existing = db
        .prepare("SELECT id FROM applications WHERE student_id = ? AND lower(company) = lower(?) AND lower(role_title) = lower(?) LIMIT 1")
        .get(userId, company, roleTitle);
      if (existing) continue;
      insertApp.run(
        userId,
        company,
        roleTitle,
        String(app.channel || "portal"),
        Number(app.match_score || 75),
        String(app.status || "applied"),
        Number(app.verified_submission || 0),
        String(app.opened_at || ""),
        String(app.external_confirmed_at || ""),
        String(app.cover_letter || ""),
        String(app.email_subject || ""),
        Number(app.hr_replied || 0),
        String(app.reply_summary || ""),
        String(app.interview_round || ""),
        String(app.interview_date || ""),
        String(app.interview_mode || ""),
        String(app.meeting_link || ""),
        String(app.placed_ctc || ""),
        String(app.applied_at || new Date().toISOString())
      );
    }
  }

  // 7. Restore gmail_messages (deduped by message_id or from_email+subject+received_at)
  if (Array.isArray(snapshot.recentInbox)) {
    const insertMsg = db.prepare(
      `INSERT OR IGNORE INTO gmail_messages
        (student_id, message_id, from_name, from_email, subject, snippet, body_text, category,
         company, role_title, meeting_link, detected_date, source_type, is_unread, received_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const msg of snapshot.recentInbox) {
      const messageId = String(msg.message_id || msg.gmail_uid || "").trim();
      const subject = String(msg.subject || "");
      const fromEmail = String(msg.from_email || msg.sender_email || "");
      const receivedAt = String(msg.received_at || "");
      if (messageId) {
        const existing = db
          .prepare("SELECT id FROM gmail_messages WHERE student_id = ? AND message_id = ? LIMIT 1")
          .get(userId, messageId);
        if (existing) continue;
      } else {
        const existing = db
          .prepare("SELECT id FROM gmail_messages WHERE student_id = ? AND subject = ? AND from_email = ? AND received_at = ? LIMIT 1")
          .get(userId, subject, fromEmail, receivedAt);
        if (existing) continue;
      }
      insertMsg.run(
        userId,
        messageId || `remote-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        String(msg.from_name || msg.sender_name || ""),
        fromEmail,
        subject,
        String(msg.snippet || ""),
        String(msg.body_text || ""),
        String(msg.category || "hr_reply"),
        String(msg.company || ""),
        String(msg.role_title || ""),
        String(msg.meeting_link || ""),
        String(msg.detected_date || ""),
        String(msg.source_type || "remote_vault"),
        Number(msg.is_unread ?? 1),
        receivedAt || new Date().toISOString()
      );
    }
  }

  return userId;
}

const HYDRATED_TTL_MS = 15_000;

export async function pullUserSnapshotFromRemote(email: string): Promise<boolean> {
  if (!isRemoteBackendConfigured()) return false;
  const clean = email.trim().toLowerCase();
  if (!clean) return false;

  const now = Date.now();
  const hydratedMap = getHydratedMap();
  const lastHydratedAt = hydratedMap[clean] || 0;
  if (lastHydratedAt > 0 && now - lastHydratedAt < HYDRATED_TTL_MS) return false;

  // Prune stale entries so map stays bounded
  const keys = Object.keys(hydratedMap);
  if (keys.length > 500) {
    for (const k of keys) {
      if (now - hydratedMap[k] >= HYDRATED_TTL_MS) {
        delete hydratedMap[k];
      }
    }
  }

  try {
    const snapshot = await readSnapshotFromRemote(clean);
    hydratedMap[clean] = Date.now();
    if (!snapshot) return false;
    const db = getDb();
    const restoredId = restoreRemoteSnapshotToLocalDb(db, snapshot);
    return Boolean(restoredId);
  } catch (err) {
    console.warn("[RemoteVault] Non-fatal pull error:", err instanceof Error ? err.message : err);
    return false;
  }
}
