import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";
import * as XLSX from "xlsx";

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

function resolveDataDir(): string {
  const configured = (process.env.DATA_DIR || "").trim();
  const isDefaultRelative = !configured || configured === "./data" || configured === "data";
  // On Hostinger Node.js hosting, deployments run inside .../versions/<uuid> which is
  // replaced on each deploy. Store persistent SQLite & resumes at the domain root.
  const hostingerDomainMatch = process.cwd().match(/^(\/home\/[^/]+\/domains\/[^/]+)/);
  if (hostingerDomainMatch && isDefaultRelative) {
    const sharedDir = path.join(hostingerDomainMatch[1], "applypulse-data");
    try {
      fs.mkdirSync(sharedDir, { recursive: true });
      fs.accessSync(sharedDir, fs.constants.W_OK);
      return sharedDir;
    } catch {
      // Fall back to configured/cwd data if domain root is not writable
    }
  }
  if (configured) {
    return path.resolve(configured);
  }
  if (IS_SERVERLESS) {
    return path.join(os.tmpdir(), "applypulse-data");
  }
  return path.join(process.cwd(), "data");
}

export const DATA_DIR = resolveDataDir();
export const RESUMES_DIR = path.join(DATA_DIR, "resumes");
const DB_PATH = path.join(DATA_DIR, "portal.db");

export const SUBMITTED_STATUSES = [
  "applied",
  "replied",
  "interview",
  "offer",
  "placed",
] as const;
export const SUBMITTED_STATUSES_SET = new Set<string>(SUBMITTED_STATUSES);
export const VERIFIED_SUBMITTED_SQL =
  "status IN ('applied', 'replied', 'interview', 'offer', 'placed') AND verified_submission = 1";
export function verifiedSubmittedSql(alias?: string): string {
  const p = alias ? `${alias}.` : "";
  return `${p}status IN ('applied', 'replied', 'interview', 'offer', 'placed') AND ${p}verified_submission = 1`;
}

declare global {
  // eslint-disable-next-line no-var
  var __apcPortalDb: DatabaseSync | undefined;
  // eslint-disable-next-line no-var
  var __apcPortalDbMigratedV23: boolean | undefined;
}

function applyRealtimePragmas(db: DatabaseSync) {
  const pragmas = [
    "PRAGMA journal_mode = WAL;",
    "PRAGMA synchronous = NORMAL;",
    "PRAGMA busy_timeout = 8000;",
    "PRAGMA temp_store = MEMORY;",
    "PRAGMA cache_size = -16000;",
    "PRAGMA foreign_keys = ON;",
  ];
  for (const sql of pragmas) {
    try {
      db.exec(sql);
    } catch (err) {
      console.warn(`[DB] Non-fatal PRAGMA failure (${sql}):`, err instanceof Error ? err.message : err);
    }
  }
}

export function getDb(): DatabaseSync {
  if (globalThis.__apcPortalDb) {
    if (!globalThis.__apcPortalDbMigratedV23) {
      applyRealtimePragmas(globalThis.__apcPortalDb);
      initSchema(globalThis.__apcPortalDb);
      runMigrations(globalThis.__apcPortalDb);
      seedInitialData(globalThis.__apcPortalDb);
      globalThis.__apcPortalDbMigratedV23 = true;
    }
    return globalThis.__apcPortalDb;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(RESUMES_DIR)) {
    fs.mkdirSync(RESUMES_DIR, { recursive: true });
  }

  const shouldBootstrapDataDir =
    process.env.NODE_ENV === "production" ||
    process.env.BOOTSTRAP_DATA_DIR === "true";

  if (shouldBootstrapDataDir && !fs.existsSync(DB_PATH)) {
    const bundledDataDir = path.join(process.cwd(), "data");
    const bundledDbPath = path.join(bundledDataDir, "portal.db");
    const bundledResumesDir = path.join(bundledDataDir, "resumes");

    if (
      path.resolve(bundledDbPath) !== path.resolve(DB_PATH) &&
      fs.existsSync(bundledDbPath)
    ) {
      try {
        fs.copyFileSync(bundledDbPath, DB_PATH);
        if (
          path.resolve(bundledResumesDir) !== path.resolve(RESUMES_DIR) &&
          fs.existsSync(bundledResumesDir)
        ) {
          for (const entry of fs.readdirSync(bundledResumesDir, { withFileTypes: true })) {
            if (entry.isFile()) {
              const destFile = path.join(RESUMES_DIR, entry.name);
              if (!fs.existsSync(destFile)) {
                fs.copyFileSync(path.join(bundledResumesDir, entry.name), destFile);
              }
            }
          }
        }
      } catch (err) {
        console.error("[DB] Failed copying bundled data to DATA_DIR:", err);
      }
    }
  }

  if (IS_SERVERLESS && !fs.existsSync(DB_PATH)) {
    const candidateSeedPaths = [
      path.join(process.cwd(), "seed", "portal.seed.db"),
      path.resolve(process.cwd(), "student-job-portal", "seed", "portal.seed.db"),
    ];
    const seedDbPath = candidateSeedPaths.find((p) => {
      try {
        return fs.existsSync(p);
      } catch {
        return false;
      }
    });
    if (seedDbPath) {
      try {
        fs.copyFileSync(seedDbPath, DB_PATH);
      } catch (err) {
        console.error("[DB] Failed copying seed DB to serverless tmpdir:", err);
      }
    }
  }

  const db = new DatabaseSync(DB_PATH);
  applyRealtimePragmas(db);

  initSchema(db);
  runMigrations(db);
  seedInitialData(db);

  globalThis.__apcPortalDb = db;
  globalThis.__apcPortalDbMigratedV23 = true;
  return db;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student',
      linkedin_url TEXT DEFAULT '',
      linkedin_connected INTEGER DEFAULT 0,
      naukri_url TEXT DEFAULT '',
      naukri_connected INTEGER DEFAULT 0,
      phone TEXT DEFAULT '',
      college_branch TEXT DEFAULT '',
      graduation_year TEXT DEFAULT '2026',
      center TEXT DEFAULT 'Remote / Global',
      google_sub TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_profiles (
      user_id INTEGER PRIMARY KEY,
      headline TEXT DEFAULT '',
      resume_filename TEXT DEFAULT '',
      resume_path TEXT DEFAULT '',
      resume_text TEXT DEFAULT '',
      resume_blob BLOB,
      skills_json TEXT DEFAULT '[]',
      target_roles_json TEXT DEFAULT '[]',
      preferred_locations_json TEXT DEFAULT '[]',
      experience_level TEXT DEFAULT 'Fresher / Entry Level',
      min_salary TEXT DEFAULT '4 LPA',
      auto_apply_enabled INTEGER DEFAULT 1,
      daily_limit INTEGER DEFAULT 100,
      min_match_score INTEGER DEFAULT 45,
      onboarding_completed INTEGER DEFAULT 0,
      smtp_host TEXT DEFAULT 'smtp.gmail.com',
      smtp_port INTEGER DEFAULT 587,
      smtp_user TEXT DEFAULT '',
      smtp_pass TEXT DEFAULT '',
      smtp_verified INTEGER DEFAULT 0,
      linkedin_profile_json TEXT DEFAULT '{}',
      linkedin_synced_at TEXT DEFAULT '',
      gmail_last_uid INTEGER DEFAULT 0,
      gmail_last_scan_at TEXT DEFAULT '',
      gmail_scan_error TEXT DEFAULT '',
      gmail_auth_failures INTEGER DEFAULT 0,
      plan_tier TEXT DEFAULT 'free_trial',
      candidate_track TEXT DEFAULT 'student_passout',
      cgpa TEXT DEFAULT '',
      active_backlogs INTEGER DEFAULT 0,
      academic_projects_json TEXT DEFAULT '[]',
      internship_summary TEXT DEFAULT '',
      years_of_experience TEXT DEFAULT '',
      current_company TEXT DEFAULT '',
      current_designation TEXT DEFAULT '',
      current_ctc TEXT DEFAULT '',
      notice_period TEXT DEFAULT 'Immediate / 30 Days',
      student_verification_status TEXT DEFAULT 'unverified',
      student_verified_via TEXT DEFAULT '',
      track_locked INTEGER DEFAULT 0,
      track_locked_reason TEXT DEFAULT '',
      abuse_flag_count INTEGER DEFAULT 0,
      abuse_flags_json TEXT DEFAULT '[]',
      resume_hash TEXT DEFAULT '',
      google_access_token TEXT DEFAULT '',
      google_refresh_token TEXT DEFAULT '',
      google_token_expires_at INTEGER DEFAULT 0,
      google_gmail_connected INTEGER DEFAULT 0,
      email_subject_template TEXT DEFAULT 'Application for {{role}} — {{student_name}}',
      email_body_template TEXT DEFAULT 'Dear Hiring Team at {{company}},\n\nI am {{student_name}}, a {{experience_level}} candidate with skills in {{skills}}. I am writing to apply for {{role}} opportunities at {{company}}.\n\nI have attached my updated resume for your review and would welcome the opportunity to discuss how I can contribute to your team.\n\nLinkedIn: {{linkedin_url}}\nNaukri: {{naukri_url}}\nPhone: {{phone}}\n\nBest regards,\n{{student_name}}',
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS hr_contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company TEXT NOT NULL,
      company_type TEXT DEFAULT '',
      location TEXT DEFAULT '',
      primary_email TEXT NOT NULL,
      other_emails TEXT DEFAULT '',
      careers_url TEXT DEFAULT '',
      email_type TEXT DEFAULT 'HR / Careers',
      notes TEXT DEFAULT '',
      source TEXT DEFAULT '',
      source_file TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(company, primary_email)
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_id TEXT UNIQUE NOT NULL,
      source TEXT NOT NULL,
      title TEXT NOT NULL,
      company TEXT NOT NULL,
      location TEXT DEFAULT 'India / Remote',
      remote INTEGER DEFAULT 0,
      salary TEXT DEFAULT 'Competitive',
      description TEXT DEFAULT '',
      tags_json TEXT DEFAULT '[]',
      apply_url TEXT DEFAULT '',
      hr_email TEXT DEFAULT '',
      posted_at TEXT DEFAULT (datetime('now')),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      job_id INTEGER,
      hr_contact_id INTEGER,
      company TEXT NOT NULL,
      role_title TEXT NOT NULL,
      channel TEXT NOT NULL,
      match_score INTEGER DEFAULT 0,
      matched_skills_json TEXT DEFAULT '[]',
      cover_letter TEXT DEFAULT '',
      email_subject TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'queued',
      verified_submission INTEGER NOT NULL DEFAULT 0,
      email_message_id TEXT NOT NULL DEFAULT '',
      external_confirmed_at TEXT NOT NULL DEFAULT '',
      opened_at TEXT NOT NULL DEFAULT '',
      apply_url TEXT DEFAULT '',
      recipient_email TEXT DEFAULT '',
      delivery_note TEXT DEFAULT '',
      applied_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS scheduler_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      triggered_by TEXT DEFAULT 'manual',
      students_processed INTEGER DEFAULT 0,
      jobs_matched INTEGER DEFAULT 0,
      hr_emails_sent INTEGER DEFAULT 0,
      queue_items_added INTEGER DEFAULT 0,
      summary TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gmail_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      application_id INTEGER,
      message_id TEXT NOT NULL,
      from_name TEXT DEFAULT '',
      from_email TEXT DEFAULT '',
      subject TEXT DEFAULT '',
      snippet TEXT DEFAULT '',
      body_text TEXT DEFAULT '',
      category TEXT DEFAULT 'hr_reply',
      company TEXT DEFAULT '',
      role_title TEXT DEFAULT '',
      meeting_link TEXT DEFAULT '',
      detected_date TEXT DEFAULT '',
      source_type TEXT DEFAULT 'gmail_imap',
      is_unread INTEGER DEFAULT 1,
      received_at TEXT DEFAULT (datetime('now')),
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(student_id, message_id),
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
    );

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

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      invoice_no TEXT UNIQUE NOT NULL,
      plan_id TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      amount_inr INTEGER NOT NULL,
      currency TEXT DEFAULT 'INR',
      payment_method TEXT DEFAULT 'UPI',
      promo_code TEXT DEFAULT '',
      transaction_ref TEXT NOT NULL,
      status TEXT DEFAULT 'paid',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS followup_drips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      application_id INTEGER NOT NULL,
      stage INTEGER DEFAULT 1,
      scheduled_at TEXT NOT NULL,
      sent_at TEXT DEFAULT '',
      status TEXT DEFAULT 'scheduled',
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(application_id, stage)
    );

    CREATE TABLE IF NOT EXISTS interview_stage_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      candidate_track TEXT DEFAULT 'student_passout',
      target_role TEXT DEFAULT '',
      level INTEGER NOT NULL,
      unlocked INTEGER DEFAULT 0,
      completed INTEGER DEFAULT 0,
      best_score INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 0,
      badge_earned TEXT DEFAULT '',
      last_completed_at TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(user_id, level),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS interview_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      candidate_track TEXT DEFAULT 'student_passout',
      level INTEGER NOT NULL DEFAULT 1,
      stage_title TEXT DEFAULT '',
      target_role TEXT DEFAULT '',
      target_company TEXT DEFAULT '',
      status TEXT DEFAULT 'in_progress',
      current_question_idx INTEGER DEFAULT 0,
      total_questions INTEGER DEFAULT 4,
      overall_score INTEGER DEFAULT 0,
      passed INTEGER DEFAULT 0,
      questions_json TEXT DEFAULT '[]',
      answers_json TEXT DEFAULT '[]',
      feedback_json TEXT DEFAULT '{}',
      started_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS page_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      path TEXT NOT NULL,
      referrer TEXT DEFAULT '',
      utm_source TEXT DEFAULT '',
      utm_medium TEXT DEFAULT '',
      utm_campaign TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      user_id INTEGER DEFAULT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);
}

function runMigrations(db: DatabaseSync) {
  const safeAlter = (sql: string) => {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  };
  safeAlter("ALTER TABLE student_profiles ADD COLUMN resume_path TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN onboarding_completed INTEGER DEFAULT 0");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN smtp_host TEXT DEFAULT 'smtp.gmail.com'");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN smtp_port INTEGER DEFAULT 587");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN smtp_user TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN smtp_pass TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN smtp_verified INTEGER DEFAULT 0");
  safeAlter("ALTER TABLE applications ADD COLUMN delivery_note TEXT DEFAULT ''");
  safeAlter("ALTER TABLE users ADD COLUMN center TEXT DEFAULT 'Paderu'");
  safeAlter("ALTER TABLE applications ADD COLUMN hr_replied INTEGER DEFAULT 0");
  safeAlter("ALTER TABLE applications ADD COLUMN reply_summary TEXT DEFAULT ''");
  safeAlter("ALTER TABLE applications ADD COLUMN reply_received_at TEXT DEFAULT ''");
  safeAlter("ALTER TABLE applications ADD COLUMN interview_round TEXT DEFAULT ''");
  safeAlter("ALTER TABLE applications ADD COLUMN interview_date TEXT DEFAULT ''");
  safeAlter("ALTER TABLE applications ADD COLUMN interview_mode TEXT DEFAULT ''");
  safeAlter("ALTER TABLE applications ADD COLUMN job_category TEXT DEFAULT ''");
  safeAlter("ALTER TABLE applications ADD COLUMN placed_ctc TEXT DEFAULT ''");
  safeAlter("ALTER TABLE applications ADD COLUMN placed_at TEXT DEFAULT ''");
  safeAlter("ALTER TABLE applications ADD COLUMN meeting_link TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN linkedin_profile_json TEXT DEFAULT '{}'");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN linkedin_synced_at TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN gmail_last_uid INTEGER DEFAULT 0");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN gmail_last_scan_at TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN gmail_scan_error TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN gmail_auth_failures INTEGER DEFAULT 0");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN plan_tier TEXT DEFAULT 'free_trial'");

  // Round 8: Dual Candidate Persona (Passout Student vs Working Professional)
  safeAlter("ALTER TABLE student_profiles ADD COLUMN candidate_track TEXT DEFAULT 'student_passout'");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN cgpa TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN active_backlogs INTEGER DEFAULT 0");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN academic_projects_json TEXT DEFAULT '[]'");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN internship_summary TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN years_of_experience TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN current_company TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN current_designation TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN current_ctc TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN notice_period TEXT DEFAULT 'Immediate / 30 Days'");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN resume_blob BLOB");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN google_access_token TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN google_refresh_token TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN google_token_expires_at INTEGER DEFAULT 0");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN google_gmail_connected INTEGER DEFAULT 0");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN student_verification_status TEXT DEFAULT 'unverified'");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN student_verified_via TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN track_locked INTEGER DEFAULT 0");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN track_locked_reason TEXT DEFAULT ''");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN abuse_flag_count INTEGER DEFAULT 0");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN abuse_flags_json TEXT DEFAULT '[]'");
  safeAlter("ALTER TABLE student_profiles ADD COLUMN resume_hash TEXT DEFAULT ''");
  safeAlter("ALTER TABLE users ADD COLUMN google_sub TEXT DEFAULT ''");
  safeAlter("ALTER TABLE users ADD COLUMN avatar_url TEXT DEFAULT ''");

  // V23 Verified Submission columns on applications (added idempotently via PRAGMA table_info before index & V23 migration)
  try {
    const appCols = new Set(
      (db.prepare("PRAGMA table_info(applications)").all() as Array<{ name?: string }>).map((c) =>
        String(c.name || "")
      )
    );
    if (!appCols.has("verified_submission")) {
      db.exec("ALTER TABLE applications ADD COLUMN verified_submission INTEGER NOT NULL DEFAULT 0");
    }
    if (!appCols.has("email_message_id")) {
      db.exec("ALTER TABLE applications ADD COLUMN email_message_id TEXT NOT NULL DEFAULT ''");
    }
    if (!appCols.has("external_confirmed_at")) {
      db.exec("ALTER TABLE applications ADD COLUMN external_confirmed_at TEXT NOT NULL DEFAULT ''");
    }
    if (!appCols.has("opened_at")) {
      db.exec("ALTER TABLE applications ADD COLUMN opened_at TEXT NOT NULL DEFAULT ''");
    }
  } catch {
    // ignore if applications table not yet created
  }

  try {
    db.exec("UPDATE student_profiles SET daily_limit = 100 WHERE daily_limit <= 15;");
  } catch {
    // ignore
  }

  // Ensure realtime, SaaS, and 6-level live interview tables + composite performance indexes exist
  db.exec(`
    CREATE TABLE IF NOT EXISTS gmail_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      application_id INTEGER,
      message_id TEXT NOT NULL,
      from_name TEXT DEFAULT '',
      from_email TEXT DEFAULT '',
      subject TEXT DEFAULT '',
      snippet TEXT DEFAULT '',
      body_text TEXT DEFAULT '',
      category TEXT DEFAULT 'hr_reply',
      company TEXT DEFAULT '',
      role_title TEXT DEFAULT '',
      meeting_link TEXT DEFAULT '',
      detected_date TEXT DEFAULT '',
      source_type TEXT DEFAULT 'gmail_imap',
      is_unread INTEGER DEFAULT 1,
      received_at TEXT DEFAULT (datetime('now')),
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(student_id, message_id),
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
    );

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

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      invoice_no TEXT UNIQUE NOT NULL,
      plan_id TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      amount_inr INTEGER NOT NULL,
      currency TEXT DEFAULT 'INR',
      payment_method TEXT DEFAULT 'UPI',
      promo_code TEXT DEFAULT '',
      transaction_ref TEXT NOT NULL,
      status TEXT DEFAULT 'paid',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS followup_drips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      application_id INTEGER NOT NULL,
      stage INTEGER DEFAULT 1,
      scheduled_at TEXT NOT NULL,
      sent_at TEXT DEFAULT '',
      status TEXT DEFAULT 'scheduled',
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(application_id, stage)
    );

    CREATE TABLE IF NOT EXISTS interview_stage_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      candidate_track TEXT DEFAULT 'student_passout',
      target_role TEXT DEFAULT '',
      level INTEGER NOT NULL,
      unlocked INTEGER DEFAULT 0,
      completed INTEGER DEFAULT 0,
      best_score INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 0,
      badge_earned TEXT DEFAULT '',
      last_completed_at TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(user_id, level),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS interview_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      candidate_track TEXT DEFAULT 'student_passout',
      level INTEGER NOT NULL DEFAULT 1,
      stage_title TEXT DEFAULT '',
      target_role TEXT DEFAULT '',
      target_company TEXT DEFAULT '',
      status TEXT DEFAULT 'in_progress',
      current_question_idx INTEGER DEFAULT 0,
      total_questions INTEGER DEFAULT 4,
      overall_score INTEGER DEFAULT 0,
      passed INTEGER DEFAULT 0,
      questions_json TEXT DEFAULT '[]',
      answers_json TEXT DEFAULT '[]',
      feedback_json TEXT DEFAULT '{}',
      started_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS page_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      path TEXT NOT NULL,
      referrer TEXT DEFAULT '',
      utm_source TEXT DEFAULT '',
      utm_medium TEXT DEFAULT '',
      utm_campaign TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      user_id INTEGER DEFAULT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_users_role_center ON users(role, center);
    CREATE INDEX IF NOT EXISTS idx_apps_student ON applications(student_id);
    CREATE INDEX IF NOT EXISTS idx_apps_status ON applications(status);
    CREATE INDEX IF NOT EXISTS idx_apps_replied ON applications(hr_replied);
    CREATE INDEX IF NOT EXISTS idx_apps_applied_at ON applications(applied_at);
    CREATE INDEX IF NOT EXISTS idx_apps_student_applied_at ON applications(student_id, applied_at);
    CREATE INDEX IF NOT EXISTS idx_apps_student_status_verified ON applications(student_id, status, verified_submission);
    CREATE INDEX IF NOT EXISTS idx_gmail_student_received ON gmail_messages(student_id, received_at DESC);
    CREATE INDEX IF NOT EXISTS idx_subs_user_status ON subscriptions(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_payments_user ON payment_transactions(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_drips_student_status ON followup_drips(student_id, status);
    CREATE INDEX IF NOT EXISTS idx_iv_progress_user ON interview_stage_progress(user_id, level);
    CREATE INDEX IF NOT EXISTS idx_iv_sessions_user ON interview_sessions(user_id, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_page_views_created ON page_views(created_at);
    CREATE INDEX IF NOT EXISTS idx_page_views_path ON page_views(path, created_at);
    CREATE INDEX IF NOT EXISTS idx_page_views_visitor ON page_views(visitor_id, created_at);

    DROP TABLE IF EXISTS call_sessions;
    DROP TABLE IF EXISTS call_copilot_settings;
    DROP TABLE IF EXISTS copilot_settings;
    DROP TABLE IF EXISTS copilot_documents;
  `);

  // Smart idempotent backfill for existing profiles where years_of_experience = ''
  // and experience_level contains 'Years' or 'Senior' (e.g. rajamanu2@gmail.com -> '7+ Years'),
  // while keeping demo account student@apc.edu on candidate_track = 'student_passout'.
  try {
    const expProfiles = db
      .prepare(
        `SELECT sp.user_id, u.email, sp.experience_level
         FROM student_profiles sp
         JOIN users u ON u.id = sp.user_id
         WHERE COALESCE(sp.years_of_experience, '') = ''
           AND (sp.experience_level LIKE '%Years%' OR sp.experience_level LIKE '%Senior%')`
      )
      .all() as Array<{ user_id: number; email: string; experience_level: string }>;

    const updateProStmt = db.prepare(
      `UPDATE student_profiles
       SET candidate_track = 'working_professional',
           years_of_experience = ?
       WHERE user_id = ?`
    );
    const ensureDemoStudentTrack = db.prepare(
      `UPDATE student_profiles
       SET candidate_track = 'student_passout'
       WHERE user_id = ? AND COALESCE(candidate_track, '') = ''`
    );

    for (const row of expProfiles) {
      if (String(row.email || "").trim().toLowerCase() === "student@apc.edu") {
        ensureDemoStudentTrack.run(Number(row.user_id));
        continue;
      }
      const expStr = String(row.experience_level || "");
      const yearsMatch = expStr.match(/(\d+\+?\s*Years?)/i);
      const extractedYears = yearsMatch ? yearsMatch[1].replace(/\s+/g, " ").trim() : "7+ Years";
      updateProStmt.run(extractedYears, Number(row.user_id));
    }
  } catch {
    // ignore backfill errors on partial schemas
  }

  // Migration V22: Purge 100% of legacy bulk-seeded fake applications and simulated inbox replies
  try {
    const versionRow = db.prepare("PRAGMA user_version").get() as { user_version: number } | undefined;
    let currentVersion = versionRow?.user_version || 0;
    if (currentVersion < 22) {
      db.exec(`
        DELETE FROM gmail_messages;
        DELETE FROM applications;
        PRAGMA user_version = 22;
      `);
      currentVersion = 22;
    }

    // Migration V23: Reconcile historical applications to verified_submission = 1 only where real proof exists,
    // and purge legacy unverified / synthetic / non-canonical ('submitted') rows.
    if (currentVersion < 23) {
      db.exec(`
        UPDATE applications
        SET verified_submission = 1
        WHERE status IN ('applied', 'replied', 'interview', 'offer', 'placed')
          AND (
            delivery_note LIKE 'Delivered %'
            OR COALESCE(email_message_id, '') != ''
            OR COALESCE(external_confirmed_at, '') != ''
            OR delivery_note LIKE 'User confirmed external website submission%'
            OR channel = 'campus_drive'
          )
          AND COALESCE(delivery_note, '') NOT LIKE '%simulated%'
          AND COALESCE(delivery_note, '') NOT LIKE 'Auto-applied via%'
          AND COALESCE(delivery_note, '') NOT LIKE '%logged in ApplyPulse%'
          AND COALESCE(delivery_note, '') NOT LIKE 'Tracked via 1-click assisted apply%'
          AND COALESCE(delivery_note, '') != 'Auto-detected from Gmail Inbox'
          AND COALESCE(delivery_note, '') != 'Real-Time Gmail HR Reply Sync'
          AND COALESCE(meeting_link, '') NOT LIKE '%meet.google.com/apc-%'
          AND COALESCE(reply_summary, '') NOT LIKE '%meet.google.com/apc-%';

        DELETE FROM applications
        WHERE delivery_note LIKE 'Auto-applied via%'
           OR delivery_note LIKE '%logged in ApplyPulse%'
           OR delivery_note LIKE 'Tracked via 1-click assisted apply%'
           OR delivery_note = 'Auto-detected from Gmail Inbox'
           OR delivery_note = 'Real-Time Gmail HR Reply Sync'
           OR delivery_note LIKE '%simulated%'
           OR reply_summary LIKE '%meet.google.com/apc-%'
           OR meeting_link LIKE '%meet.google.com/apc-%'
           OR status = 'submitted'
           OR (status IN ('applied', 'replied', 'interview', 'offer', 'placed') AND verified_submission = 0);

        PRAGMA user_version = 23;
      `);
    }
  } catch (err) {
    console.error("Migration V22/V23 purge error:", err);
  }

  // Ongoing guard: delete any synthetic rows (legacy seed tags, simulated recruiter replies, non-canonical status)
  try {
    db.exec(`
      DELETE FROM jobs
      WHERE external_id GLOB 'campus-[0-9]'
         OR external_id GLOB 'campus-[0-9][0-9]'
         OR external_id LIKE 'connector-%'
         OR external_id LIKE 'plat-%'
         OR external_id LIKE 'seed-%'
         OR description LIKE '%RN Training Centre%'
         OR title LIKE '%(RN %';

      DELETE FROM gmail_messages
      WHERE message_id LIKE '%-seed-%'
         OR message_id LIKE 'manual-app-%'
         OR message_id LIKE 'smart-pipeline-%'
         OR from_email = 'hr@company.com'
         OR source_type IN ('pipeline_smart_sync', 'simulated')
         OR meeting_link LIKE '%meet.google.com/apc-%';

      DELETE FROM applications
      WHERE delivery_note LIKE 'Auto-applied via%'
         OR delivery_note LIKE '%logged in ApplyPulse%'
         OR delivery_note LIKE 'Tracked via 1-click assisted apply%'
         OR delivery_note LIKE '%simulated%'
         OR reply_summary LIKE '%meet.google.com/apc-%'
         OR meeting_link LIKE '%meet.google.com/apc-%'
         OR status = 'submitted';

      DELETE FROM applications
      WHERE job_id IS NOT NULL
        AND job_id NOT IN (SELECT id FROM jobs);
    `);
  } catch {
    // ignore cleanup errors
  }
}

function seedInitialData(db: DatabaseSync) {
  // Purge synthetic QA bot accounts so cohort & metrics reflect authentic users only
  try {
    db.exec(`
      DELETE FROM users
      WHERE email LIKE 'qa_saas_%'
         OR email LIKE 'wp_lateral_%'
         OR email LIKE 'chrome_reg_%'
         OR email LIKE 'browserqa_%';
    `);
  } catch {
    // ignore
  }

  // Purge cross-user Puvvala Likhita resume contamination from any non-Likhita profile (e.g. rajamanu2@gmail.com)
  try {
    db.exec(`
      UPDATE student_profiles
      SET resume_text = '',
          resume_filename = '',
          resume_path = '',
          resume_blob = NULL,
          linkedin_profile_json = '{}',
          linkedin_synced_at = ''
      WHERE upper(COALESCE(resume_text, '')) LIKE '%PUVVALA LIKHITA%'
        AND user_id NOT IN (
          SELECT id FROM users WHERE lower(email) IN ('puvvalalikhita049@gmail.com', 'student@apc.edu')
        );
    `);
  } catch {
    // ignore
  }

  // Ensure at least one Placement Cell Admin exists (configurable via env in production)
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@apc.edu").trim().toLowerCase();
  const configuredAdminPassword = (process.env.ADMIN_PASSWORD || "").trim();
  const adminExists = db
    .prepare("SELECT id, password_hash FROM users WHERE role = 'admin' LIMIT 1")
    .get() as { id: number; password_hash: string } | undefined;
  if (!adminExists) {
    if (process.env.NODE_ENV === "production" && !configuredAdminPassword) {
      console.warn(
        "[DB] Skipping default admin user seeding in production because ADMIN_PASSWORD is not set."
      );
    } else {
      const adminPassword = configuredAdminPassword || "admin123";
      const adminHash = bcrypt.hashSync(adminPassword, 10);
      db.prepare(
        `INSERT OR IGNORE INTO users (email, password_hash, full_name, role, college_branch, graduation_year)
         VALUES (?, ?, ?, 'admin', 'Placement Cell', '2026')`
      ).run(adminEmail, adminHash, "Placement Cell Admin");
    }
  } else if (configuredAdminPassword) {
    // Keep seeded admin password in sync when ADMIN_PASSWORD is explicitly configured
    if (!bcrypt.compareSync(configuredAdminPassword, adminExists.password_hash)) {
      const updatedHash = bcrypt.hashSync(configuredAdminPassword, 10);
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
        updatedHash,
        adminExists.id
      );
    }
  }

  // Auto-import bundled seed/ or parent workspace Excel HR Contact files if hr_contacts is empty
  const hrCount = (db.prepare("SELECT COUNT(*) as c FROM hr_contacts").get() as { c: number }).c;
  if (hrCount === 0) {
    const searchDirs = [path.join(process.cwd(), "seed"), path.resolve(process.cwd(), "..")];
    const candidateFiles = [
      "Salesforce_Admin_Companies_HR_Contacts.xlsx",
      "Salesforce_Only_Companies_HR_Contacts.xlsx",
    ];
    for (const fileName of candidateFiles) {
      const foundPath = searchDirs
        .map((dir) => path.join(dir, fileName))
        .find((p) => fs.existsSync(p));
      if (foundPath) {
        try {
          importExcelBufferToDb(db, fs.readFileSync(foundPath), fileName);
        } catch (err) {
          console.error(`Failed auto-importing ${fileName}:`, err);
        }
      }
    }
  }

  // 1. Demo Passout Student: student@apc.edu (Aarav Sharma — 2026 B.Tech CSE Full-Stack Student)
  let demoStudent = db
    .prepare("SELECT id, linkedin_url FROM users WHERE lower(email) = 'student@apc.edu' LIMIT 1")
    .get() as { id: number; linkedin_url?: string } | undefined;
  if (!demoStudent?.id) {
    const studentHash = bcrypt.hashSync("student123", 10);
    db.prepare(
      `INSERT OR IGNORE INTO users
        (email, password_hash, full_name, role, linkedin_url, linkedin_connected, phone, college_branch, graduation_year, center)
       VALUES ('student@apc.edu', ?, 'Aarav Sharma', 'student', 'https://www.linkedin.com/in/aarav-sharma-cse26', 1, '+91 98481 22410', 'B.Tech Computer Science', '2026', 'Remote / Global')`
    ).run(studentHash);
    demoStudent = db
      .prepare("SELECT id, linkedin_url FROM users WHERE lower(email) = 'student@apc.edu' LIMIT 1")
      .get() as { id: number; linkedin_url?: string } | undefined;
  }

  if (demoStudent?.id) {
    const aaravSkillsJson = JSON.stringify([
      "React",
      "Next.js",
      "TypeScript",
      "JavaScript",
      "Node.js",
      "Python",
      "SQL",
      "PostgreSQL",
      "AWS",
      "Git",
      "REST API",
      "Tailwind CSS",
    ]);
    const aaravRolesJson = JSON.stringify([
      "Full Stack Developer",
      "Software Engineer",
      "Frontend Engineer",
    ]);
    const aaravLocationsJson = JSON.stringify([
      "Hyderabad",
      "Bengaluru",
      "Visakhapatnam",
      "Remote",
    ]);
    const aaravProjectsJson = JSON.stringify([
      "Campus Cloud Portal — Built a full-stack student placement & analytics portal in Next.js, TypeScript, PostgreSQL & AWS serving 1,800+ students.",
      "Real-Time Analytics API — Engineered a Node.js, Python & SQL telemetry microservice ingesting 15,000+ events/min with sub-80ms REST query latency.",
    ]);
    const aaravResumeText = [
      "AARAV SHARMA",
      "B.Tech Computer Science (Class of May 2026) | Full-Stack React, Node.js, TypeScript & SQL",
      "Email: student@apc.edu | Phone: +91 98481 22410 | LinkedIn: linkedin.com/in/aarav-sharma-cse26 | Location: Visakhapatnam / Hyderabad",
      "",
      "SUMMARY",
      "Final-year B.Tech Computer Science Engineering student (Class of May 2026, CGPA: 8.7/10) specializing in Full-Stack Web Engineering with React, Next.js, TypeScript, Node.js, Python, PostgreSQL, and AWS.",
      "",
      "EXPERIENCE",
      "Frontend Intern | PixelCraft Labs | May 2025 – Aug 2025 | Hyderabad",
      "- Built 14 responsive React, Next.js, and TypeScript dashboard modules connected to REST APIs, improving Lighthouse performance from 72 to 96.",
      "- Collaborated with backend engineers to optimize PostgreSQL & Node.js API pagination, reducing payload latency by 38%.",
      "",
      "PROJECTS",
      "Campus Cloud Portal | Next.js, TypeScript, PostgreSQL, Tailwind CSS, AWS",
      "- Designed and deployed a multi-role campus placement & analytics web app with JWT auth, SSR dashboards, and automated SQL reporting.",
      "Real-Time Analytics API | Node.js, Python, SQL, REST API",
      "- Built an asynchronous event-ingestion pipeline and live metrics API handling 15,000+ events/min with clean schema validation.",
      "",
      "EDUCATION",
      "B.Tech in Computer Science & Engineering | APC Institute of Technology | 2022 – May 2026 | CGPA: 8.7 / 10.0",
      "",
      "CERTIFICATIONS",
      "AWS Certified Cloud Practitioner — Amazon Web Services (2025)",
      "",
      "TECHNICAL SKILLS",
      "React, Next.js, TypeScript, JavaScript, Node.js, Python, SQL, PostgreSQL, AWS, Git, REST API, Tailwind CSS",
    ].join("\n");

    const curStudentProf = db
      .prepare("SELECT resume_text, headline FROM student_profiles WHERE user_id = ? LIMIT 1")
      .get(demoStudent.id) as { resume_text?: string; headline?: string } | undefined;

    const needsAaravCleanSeed =
      !curStudentProf ||
      !curStudentProf.resume_text ||
      String(curStudentProf.resume_text).toUpperCase().includes("PUVVALA LIKHITA") ||
      String(demoStudent.linkedin_url || "").includes("aarav-sharma-salesforce");

    if (needsAaravCleanSeed) {
      db.prepare(
        `UPDATE users
         SET full_name = 'Aarav Sharma',
             linkedin_url = 'https://www.linkedin.com/in/aarav-sharma-cse26',
             linkedin_connected = 1,
             college_branch = 'B.Tech Computer Science',
             graduation_year = '2026'
         WHERE id = ?`
      ).run(demoStudent.id);

      db.prepare(
        `INSERT INTO student_profiles
          (user_id, headline, resume_filename, resume_path, resume_text, resume_blob, skills_json, target_roles_json, preferred_locations_json, experience_level, min_salary, auto_apply_enabled, onboarding_completed, linkedin_profile_json, linkedin_synced_at, plan_tier, candidate_track, cgpa, active_backlogs, academic_projects_json, internship_summary, years_of_experience, current_company, current_designation, current_ctc)
         VALUES (?, 'B.Tech Computer Science (Class of May 2026) | Full-Stack React, Node.js, TypeScript & SQL', 'Aarav_Sharma_BTech_CSE_2026.pdf', '', ?, NULL, ?, ?, ?, 'Graduating Student / Fresher', '8 LPA', 1, 1, '{}', '', 'student_full_access', 'student_passout', '8.7', 0, ?, 'Frontend Intern at PixelCraft Labs (May 2025 – Aug 2025): Built React, Next.js & TypeScript dashboards and REST API integrations.', '', '', '', '')
         ON CONFLICT(user_id) DO UPDATE SET
           headline = excluded.headline,
           resume_filename = excluded.resume_filename,
           resume_path = '',
           resume_text = excluded.resume_text,
           resume_blob = NULL,
           skills_json = excluded.skills_json,
           target_roles_json = excluded.target_roles_json,
           preferred_locations_json = excluded.preferred_locations_json,
           experience_level = 'Graduating Student / Fresher',
           min_salary = '8 LPA',
           onboarding_completed = 1,
           linkedin_profile_json = '{}',
           linkedin_synced_at = '',
           plan_tier = 'student_full_access',
           candidate_track = 'student_passout',
           cgpa = '8.7',
           active_backlogs = 0,
           academic_projects_json = excluded.academic_projects_json,
           internship_summary = excluded.internship_summary,
           years_of_experience = '',
           current_company = '',
           current_designation = '',
           current_ctc = ''`
      ).run(
        demoStudent.id,
        aaravResumeText,
        aaravSkillsJson,
        aaravRolesJson,
        aaravLocationsJson,
        aaravProjectsJson
      );

      // Realtime mode: zero synthetic pre-seeded applications
    }

    const existingSub = db
      .prepare("SELECT id FROM subscriptions WHERE user_id = ? LIMIT 1")
      .get(demoStudent.id);
    if (!existingSub) {
      db.prepare(
        `INSERT OR IGNORE INTO subscriptions
          (user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit, started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at)
         VALUES (?, 'student_full_access', 'active', 0, -1, -1, datetime('now'), datetime('now', '+365 days'), 1, 'Campus Student Full Access', 'DEMO-STUDENT-FULL-ACCESS', datetime('now'))`
      ).run(demoStudent.id);
    }
  }

  // 2. Demo Passout Student #2: priya@apc.edu (Priya Nair — 2026 Data Science & Python AI Student)
  let demoPriya = db
    .prepare("SELECT id FROM users WHERE lower(email) = 'priya@apc.edu' LIMIT 1")
    .get() as { id: number } | undefined;
  if (!demoPriya?.id) {
    const priyaHash = bcrypt.hashSync("priya123", 10);
    db.prepare(
      `INSERT OR IGNORE INTO users
        (email, password_hash, full_name, role, linkedin_url, linkedin_connected, phone, college_branch, graduation_year, center)
       VALUES ('priya@apc.edu', ?, 'Priya Nair', 'student', 'https://www.linkedin.com/in/priya-nair-data26', 1, '+91 98492 44120', 'B.Tech AI & Data Science', '2026', 'Rajahmundry')`
    ).run(priyaHash);
    demoPriya = db
      .prepare("SELECT id FROM users WHERE lower(email) = 'priya@apc.edu' LIMIT 1")
      .get() as { id: number } | undefined;
  }

  if (demoPriya?.id) {
    const curPriyaProf = db
      .prepare("SELECT resume_filename, resume_text FROM student_profiles WHERE user_id = ? LIMIT 1")
      .get(demoPriya.id) as { resume_filename?: string; resume_text?: string } | undefined;

    if (
      !curPriyaProf ||
      !curPriyaProf.resume_text ||
      curPriyaProf.resume_filename === "Priya_Nair_FullStack_Resume.pdf"
    ) {
      const priyaSkillsJson = JSON.stringify([
        "Python",
        "SQL",
        "Pandas",
        "NumPy",
        "Power BI",
        "Machine Learning",
        "FastAPI",
        "PostgreSQL",
        "Tableau",
        "Data Analysis",
        "Git",
      ]);
      const priyaRolesJson = JSON.stringify([
        "Data Analyst",
        "Python / AI Engineer",
        "Data Scientist",
        "Machine Learning Engineer",
      ]);
      const priyaProjectsJson = JSON.stringify([
        "Customer Churn ML Engine — Built a Python, Pandas, Scikit-Learn & FastAPI prediction service achieving 91.4% ROC-AUC across 120K telecom records.",
        "Executive Revenue Warehouse — Modeled SQL/PostgreSQL star schemas and interactive Power BI & Tableau KPI dashboards.",
      ]);
      const priyaResumeText = [
        "PRIYA NAIR",
        "B.Tech AI & Data Science (Class of May 2026) | Python, SQL, Pandas, Power BI, Machine Learning & FastAPI",
        "Email: priya@apc.edu | Phone: +91 98492 44120 | LinkedIn: linkedin.com/in/priya-nair-data26",
        "",
        "EXPERIENCE",
        "Data Science Intern | Mu Sigma | May 2025 – Jul 2025 | Bengaluru",
        "- Automated Python, Pandas, and SQL ETL cohorts across 2.4M retail transactions and delivered Power BI executive dashboards.",
        "",
        "PROJECTS",
        "Customer Churn ML Engine | Python, Pandas, NumPy, Machine Learning, FastAPI",
        "- Trained gradient-boosted churn models (91.4% ROC-AUC) and exposed real-time scoring endpoints via FastAPI.",
        "Executive Revenue Warehouse | SQL, PostgreSQL, Power BI, Tableau",
        "- Built dimensional SQL analytics models tracking cohort retention and regional margin trends.",
        "",
        "EDUCATION",
        "B.Tech in Artificial Intelligence & Data Science | APC Institute of Technology | 2022 – May 2026 | CGPA: 9.1 / 10.0",
        "",
        "CERTIFICATIONS",
        "Google Advanced Data Analytics Professional Certificate (2025)",
        "",
        "SKILLS",
        "Python, SQL, Pandas, NumPy, Power BI, Machine Learning, FastAPI, PostgreSQL, Tableau, Data Analysis, Git",
      ].join("\n");

      db.prepare(
        `UPDATE users
         SET linkedin_url = 'https://www.linkedin.com/in/priya-nair-data26',
             linkedin_connected = 1,
             college_branch = 'B.Tech AI & Data Science',
             graduation_year = '2026'
         WHERE id = ?`
      ).run(demoPriya.id);

      db.prepare(
        `INSERT INTO student_profiles
          (user_id, headline, resume_filename, resume_path, resume_text, resume_blob, skills_json, target_roles_json, preferred_locations_json, experience_level, min_salary, auto_apply_enabled, onboarding_completed, linkedin_profile_json, linkedin_synced_at, plan_tier, candidate_track, cgpa, active_backlogs, academic_projects_json, internship_summary, years_of_experience, current_company, current_designation, current_ctc)
         VALUES (?, 'B.Tech AI & Data Science (Class of May 2026) | Python, SQL, Pandas, Power BI, Machine Learning & FastAPI', 'Priya_Nair_Data_Science_AI_2026.pdf', '', ?, NULL, ?, ?, '["Bengaluru","Hyderabad","Chennai","Remote"]', 'Graduating Student / Fresher', '8.5 LPA', 1, 1, '{}', '', 'student_full_access', 'student_passout', '9.1', 0, ?, 'Data Science Intern at Mu Sigma (May 2025 – Jul 2025): Built Python, Pandas, SQL & Power BI analytics pipelines.', '', '', '', '')
         ON CONFLICT(user_id) DO UPDATE SET
           headline = excluded.headline,
           resume_filename = excluded.resume_filename,
           resume_path = '',
           resume_text = excluded.resume_text,
           resume_blob = NULL,
           skills_json = excluded.skills_json,
           target_roles_json = excluded.target_roles_json,
           experience_level = 'Graduating Student / Fresher',
           onboarding_completed = 1,
           linkedin_profile_json = '{}',
           linkedin_synced_at = '',
           plan_tier = 'student_full_access',
           candidate_track = 'student_passout',
           cgpa = '9.1',
           academic_projects_json = excluded.academic_projects_json,
           internship_summary = excluded.internship_summary,
           years_of_experience = ''`
      ).run(demoPriya.id, priyaResumeText, priyaSkillsJson, priyaRolesJson, priyaProjectsJson);

      // Realtime mode: zero synthetic pre-seeded applications
    }
  }

  // 3. Dedicated Working Professional: pro@apc.edu (Vikram Aditya — 7+ Years Senior Salesforce & Cloud Architect)
  let demoPro = db
    .prepare("SELECT id FROM users WHERE lower(email) = 'pro@apc.edu' LIMIT 1")
    .get() as { id: number } | undefined;
  if (!demoPro?.id) {
    const proHash = bcrypt.hashSync("pro123", 10);
    db.prepare(
      `INSERT OR IGNORE INTO users
        (email, password_hash, full_name, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone, college_branch, graduation_year, center)
       VALUES ('pro@apc.edu', ?, 'Vikram Aditya (Working Pro)', 'student', 'https://www.linkedin.com/in/vikram-aditya-sfdc', 1, 'https://www.naukri.com/mnjuser/profile', 1, '+91 98480 77210', 'B.Tech Computer Science', '2019', 'Visakhapatnam')`
    ).run(proHash);
    demoPro = db
      .prepare("SELECT id FROM users WHERE lower(email) = 'pro@apc.edu' LIMIT 1")
      .get() as { id: number } | undefined;
  }

  if (demoPro?.id) {
    const proSkillsJson = JSON.stringify([
      "Salesforce",
      "Apex",
      "LWC",
      "Flows",
      "SOQL",
      "Field Service Lightning (FSL)",
      "Sales Cloud",
      "Service Cloud",
      "REST API",
      "JavaScript",
    ]);
    const proRolesJson = JSON.stringify([
      "Senior Salesforce Developer",
      "Salesforce Technical Architect",
      "Salesforce Lead",
      "Forward Deployed Salesforce Engineer",
    ]);
    const proLocationsJson = JSON.stringify(["Hyderabad", "Bengaluru", "Pune", "Remote"]);
    const proResumeText = [
      "VIKRAM ADITYA",
      "Senior Salesforce & Cloud Architect (7+ Years Experience)",
      "Email: pro@apc.edu | Phone: +91 98480 77210 | LinkedIn: linkedin.com/in/vikram-aditya-sfdc | Hyderabad / Bengaluru",
      "",
      "EXPERIENCE",
      "Senior Salesforce & Cloud Architect | Deloitte USI | Jul 2021 – Present | Hyderabad",
      "- Architected multi-org Sales Cloud, Service Cloud, Field Service Lightning (FSL), Apex, and LWC platforms serving 45,000+ global users.",
      "- Designed bulkified Asynchronous Apex & REST API middleware integrations, reducing API sync latency by 62%.",
      "Salesforce Developer | Cognizant Technology Solutions | Jun 2019 – Jun 2021 | Bengaluru",
      "- Delivered 30+ custom Lightning Web Components (LWC), Record-Triggered Flows, and SOQL data pipelines.",
      "",
      "EDUCATION",
      "B.Tech in Computer Science & Engineering | JNTU | 2015 – 2019",
      "",
      "CERTIFICATIONS",
      "Salesforce Certified Application Architect",
      "Salesforce Certified Platform Developer II (PD-II)",
      "",
      "SKILLS",
      "Salesforce, Apex, LWC, Flows, SOQL, Field Service Lightning (FSL), Sales Cloud, Service Cloud, REST API, JavaScript",
    ].join("\n");

    const curProProf = db
      .prepare("SELECT headline, resume_text FROM student_profiles WHERE user_id = ? LIMIT 1")
      .get(demoPro.id) as { headline?: string; resume_text?: string } | undefined;

    if (
      !curProProf ||
      !curProProf.resume_text ||
      String(curProProf.headline || "").startsWith("Current Role:") ||
      String(curProProf.resume_text).toUpperCase().includes("PUVVALA LIKHITA")
    ) {
      db.prepare(
        `INSERT INTO student_profiles
          (user_id, headline, resume_filename, resume_path, resume_text, resume_blob, skills_json, target_roles_json, preferred_locations_json, experience_level, min_salary, auto_apply_enabled, onboarding_completed, linkedin_profile_json, linkedin_synced_at, plan_tier, candidate_track, years_of_experience, current_company, current_designation, current_ctc, notice_period)
         VALUES (?, 'Senior Salesforce & Cloud Architect (7+ Years) | Deloitte USI · Apex, LWC, Flows, SOQL & FSL', 'Vikram_Aditya_Senior_Salesforce_Architect_Resume.pdf', '', ?, NULL, ?, ?, ?, '7+ Years Experience', '30 LPA', 1, 1, '{}', '', 'ultimate_2500', 'working_professional', '7+ Years', 'Deloitte USI', 'Senior Salesforce & Cloud Architect', '22 LPA', '30 Days')
         ON CONFLICT(user_id) DO UPDATE SET
           headline = excluded.headline,
           resume_filename = excluded.resume_filename,
           resume_path = '',
           resume_text = excluded.resume_text,
           resume_blob = NULL,
           skills_json = excluded.skills_json,
           target_roles_json = excluded.target_roles_json,
           preferred_locations_json = excluded.preferred_locations_json,
           experience_level = '7+ Years Experience',
           min_salary = '30 LPA',
           onboarding_completed = 1,
           linkedin_profile_json = '{}',
           linkedin_synced_at = '',
           plan_tier = 'ultimate_2500',
           candidate_track = 'working_professional',
           years_of_experience = '7+ Years',
           current_company = 'Deloitte USI',
           current_designation = 'Senior Salesforce & Cloud Architect',
           current_ctc = '22 LPA',
           notice_period = '30 Days'`
      ).run(demoPro.id, proResumeText, proSkillsJson, proRolesJson, proLocationsJson);

      // Realtime mode: zero synthetic pre-seeded applications
    } else {
      // Realtime mode: zero synthetic pre-seeded applications
    }

    const existingProSub = db
      .prepare("SELECT id FROM subscriptions WHERE user_id = ? LIMIT 1")
      .get(demoPro.id);
    if (!existingProSub) {
      db.prepare(
        `INSERT OR IGNORE INTO subscriptions
          (user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit, started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at)
         VALUES (?, 'ultimate_2500', 'active', 2500, -1, -1, datetime('now'), datetime('now', '+30 days'), 1, 'Working Pro Demo Grant', 'DEMO-PRO-ULTIMATE-2500', datetime('now'))`
      ).run(demoPro.id);
    }
  }

  // Ensure personal demo/seed accounts only in non-production unless explicitly opted in
  const shouldSeedPersonalAccounts =
    process.env.SEED_PERSONAL_ACCOUNTS === "true" ||
    process.env.NODE_ENV !== "production";
  if (shouldSeedPersonalAccounts) {
    try {
    const rajaUser = db
      .prepare("SELECT id FROM users WHERE lower(email) = 'rajamanu2@gmail.com' LIMIT 1")
      .get() as { id: number } | undefined;
    if (rajaUser) {
      db.prepare(
        `INSERT INTO subscriptions
          (user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit, started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at)
         VALUES (?, 'ultimate_2500', 'active', 2500, -1, -1, datetime('now'), datetime('now', '+365 days'), 1, 'Admin Full Access Grant', 'ADMIN-GRANT-RAJA-ULTIMATE', datetime('now'))
         ON CONFLICT(user_id) DO UPDATE SET
           plan_id = 'ultimate_2500',
           status = 'active',
           price_inr = 2500,
           job_apply_limit = -1,
           hr_outreach_limit = -1,
           expires_at = datetime('now', '+365 days'),
           auto_renew = 1,
           payment_method = 'Admin Full Access Grant',
           last_transaction_ref = 'ADMIN-GRANT-RAJA-ULTIMATE',
           updated_at = datetime('now')`
      ).run(rajaUser.id);
      db.prepare(
        "UPDATE student_profiles SET plan_tier = 'ultimate_2500', updated_at = datetime('now') WHERE user_id = ?"
      ).run(rajaUser.id);
    }

    let likhitaUser = db
      .prepare("SELECT id FROM users WHERE lower(email) = 'puvvalalikhita049@gmail.com' LIMIT 1")
      .get() as { id: number } | undefined;
    if (!likhitaUser) {
      const likhitaHash = bcrypt.hashSync("Likhita@2026!", 10);
      const res = db
        .prepare(
          `INSERT OR IGNORE INTO users
            (email, password_hash, full_name, role, college_branch, graduation_year, center)
           VALUES ('puvvalalikhita049@gmail.com', ?, 'Puvvala Likhita', 'student', 'Computer Science & Engineering', '2026', 'Remote / Global')`
        )
        .run(likhitaHash);
      if (res.lastInsertRowid) {
        likhitaUser = { id: Number(res.lastInsertRowid) };
      } else {
        likhitaUser = db
          .prepare("SELECT id FROM users WHERE lower(email) = 'puvvalalikhita049@gmail.com' LIMIT 1")
          .get() as { id: number } | undefined;
      }
    }

    if (likhitaUser) {
      db.prepare(
        `INSERT OR IGNORE INTO student_profiles
          (user_id, headline, candidate_track, plan_tier, onboarding_completed)
         VALUES (?, 'Salesforce Developer | REST API · Azure DevOps · Git', 'working_professional', 'ultimate_2500', 1)`
      ).run(likhitaUser.id);
      db.prepare(
        "UPDATE student_profiles SET candidate_track = 'working_professional', plan_tier = 'ultimate_2500', updated_at = datetime('now') WHERE user_id = ?"
      ).run(likhitaUser.id);
      db.prepare(
        `INSERT INTO subscriptions
          (user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit, started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at)
         VALUES (?, 'ultimate_2500', 'active', 2500, -1, -1, datetime('now'), datetime('now', '+365 days'), 1, 'Admin Full Access Grant', 'ADMIN-GRANT-LIKHITA-ULTIMATE', datetime('now'))
         ON CONFLICT(user_id) DO UPDATE SET
           plan_id = 'ultimate_2500',
           status = 'active',
           price_inr = 2500,
           job_apply_limit = -1,
           hr_outreach_limit = -1,
           expires_at = datetime('now', '+365 days'),
           auto_renew = 1,
           payment_method = 'Admin Full Access Grant',
           last_transaction_ref = 'ADMIN-GRANT-LIKHITA-ULTIMATE',
           updated_at = datetime('now')`
      ).run(likhitaUser.id);
    }
    } catch {
      // Safe fallback during partial migrations
    }
  }
}

function seedAaravFullStackPortfolio(_db: DatabaseSync, _studentUserId: number) {
  // Purged for 100% genuine realtime mode
}

function seedPriyaDataPortfolio(_db: DatabaseSync, _priyaUserId: number) {
  // Purged for 100% genuine realtime mode
}

function seedWorkingProPortfolio(_db: DatabaseSync, _proUserId: number) {
  // Purged for 100% genuine realtime mode
}

export function importExcelBufferToDb(
  db: DatabaseSync,
  buffer: Buffer,
  sourceFile: string
): { imported: number; skipped: number; totalRows: number } {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const insertStmt = db.prepare(
    `INSERT OR IGNORE INTO hr_contacts
      (company, company_type, location, primary_email, other_emails, careers_url, email_type, notes, source, source_file)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  let imported = 0;
  let skipped = 0;
  let totalRows = 0;

  for (const sheetName of wb.SheetNames) {
    if (sheetName.toLowerCase().includes("template")) continue;
    const sheet = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

    for (const row of rows) {
      const normalized: Record<string, string> = {};
      for (const [k, v] of Object.entries(row)) {
        normalized[k.trim().toLowerCase()] = String(v ?? "").trim();
      }

      const company =
        normalized["company"] ||
        normalized["company name"] ||
        normalized["organization"] ||
        "";
      const primaryEmail =
        normalized["hr / careers email (primary)"] ||
        normalized["primary email"] ||
        normalized["hr email"] ||
        normalized["email"] ||
        "";

      if (!company || !primaryEmail || !primaryEmail.includes("@")) {
        skipped++;
        continue;
      }

      totalRows++;
      const res = insertStmt.run(
        company,
        normalized["type"] || normalized["company type"] || normalized["industry"] || "",
        normalized["location (india)"] || normalized["location"] || "India",
        primaryEmail,
        normalized["other emails"] || "",
        normalized["careers page / website"] || normalized["careers url"] || normalized["website"] || "",
        normalized["email type"] || "HR / Careers",
        normalized["notes"] || "",
        normalized["source"] || sheetName,
        sourceFile
      );

      if (res.changes > 0) imported++;
      else skipped++;
    }
  }

  return { imported, skipped, totalRows };
}
