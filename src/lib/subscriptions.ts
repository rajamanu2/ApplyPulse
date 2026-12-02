import type { DatabaseSync } from "node:sqlite";
import { getDb, VERIFIED_SUBMITTED_SQL, verifiedSubmittedSql } from "./db";
import { publishRealtimeEvent } from "./realtime-bus";
import { RN_CENTERS } from "./rn-centers";

export type CandidateTrack = "student_passout" | "working_professional";

export type PlanTierId =
  | "student_full_access"
  | "free_trial"
  | "starter_899"
  | "pro_1500"
  | "ultimate_2500";

export interface SubscriptionPlan {
  id: PlanTierId;
  name: string;
  badge: string;
  subtitle: string;
  highlightPill: string;
  priceInr: number;
  billingDays: number;
  jobApplyLimit: number; // -1 means Unlimited
  hrOutreachLimit: number; // -1 means Unlimited
  realtimeGmailScan: boolean;
  gmailScanIntervalMin: number;
  aiCopilotUnlimited: boolean;
  autofillBookmarklet: boolean;
  highlighted?: boolean;
  forTrack?: CandidateTrack | "both";
  features: string[];
}

export const SUBSCRIPTION_PLANS: Record<PlanTierId, SubscriptionPlan> = {
  student_full_access: {
    id: "student_full_access",
    name: "Campus Student Full Access",
    badge: "🎓 Student Mode · Full Access",
    subtitle: "100% Sponsored Full Access for About-to-Passout & Graduating Students",
    highlightPill: "EVERYTHING UNLIMITED · ₹0 STUDENT ACCESS",
    priceInr: 0,
    billingDays: 365,
    jobApplyLimit: -1,
    hrOutreachLimit: -1,
    realtimeGmailScan: true,
    gmailScanIntervalMin: 5,
    aiCopilotUnlimited: true,
    autofillBookmarklet: true,
    highlighted: true,
    forTrack: "student_passout",
    features: [
      "100% Full Access for About-to-Passout Students (₹0)",
      "Unlimited 1-Click Auto-Apply across all 125+ Portals",
      "Unlimited Direct HR Cold Outreach & Campus Drives",
      "Full 6-Level Live AI Interview Prep (Levels 1 → 6 PRO)",
      "5-Minute Realtime Gmail HR Reply Scanner & ATS PDF Builder",
    ],
  },
  free_trial: {
    id: "free_trial",
    name: "Free Starter Trial",
    badge: "Trial",
    subtitle: "Explore ApplyPulse career workflows for Working Professionals",
    highlightPill: "25 Job Applications Trial",
    priceInr: 0,
    billingDays: 30,
    jobApplyLimit: 25,
    hrOutreachLimit: 5,
    realtimeGmailScan: false,
    gmailScanIntervalMin: 0,
    aiCopilotUnlimited: false,
    autofillBookmarklet: false,
    highlighted: false,
    forTrack: "working_professional",
    features: [
      "Apply up to 25 Jobs during trial",
      "Browse all 125 India & Global Job Websites",
      "Core ATS Resume Readiness Check",
      "Up to 5 Direct HR Cold Emails",
      "Application & Interview Pipeline Tracker",
    ],
  },
  starter_899: {
    id: "starter_899",
    name: "Starter 500",
    badge: "₹899 / Month",
    subtitle: "Best for targeted job seekers starting automated applications",
    highlightPill: "500 Job Applications / Month",
    priceInr: 899,
    billingDays: 30,
    jobApplyLimit: 500,
    hrOutreachLimit: 25,
    realtimeGmailScan: false,
    gmailScanIntervalMin: 0,
    aiCopilotUnlimited: false,
    autofillBookmarklet: true,
    highlighted: false,
    forTrack: "working_professional",
    features: [
      "Apply up to 500 Jobs / month",
      "Access all 125 India & Global Job Websites",
      "Core 5-Pillar ATS Resume Score",
      "1-Click External ATS Auto-Fill Bookmarklet",
      "Manual Gmail HR Reply Sync",
      "Application & Interview Pipeline Tracker",
    ],
  },
  pro_1500: {
    id: "pro_1500",
    name: "Pro Unlimited Jobs",
    badge: "₹1,500 / Month",
    subtitle: "Need more than 500? Apply to unlimited jobs globally",
    highlightPill: "UNLIMITED Job Applications",
    priceInr: 1500,
    billingDays: 30,
    jobApplyLimit: -1,
    hrOutreachLimit: 100,
    realtimeGmailScan: true,
    gmailScanIntervalMin: 60,
    aiCopilotUnlimited: true,
    autofillBookmarklet: true,
    highlighted: false,
    forTrack: "working_professional",
    features: [
      "UNLIMITED 1-Click Job Applications (All 125 Sites)",
      "Priority Auto-Apply Queue & Smart Sync",
      "Full ATS JD Scanner + Printable Harvard PDF Resume",
      "Hourly Automated Gmail HR Reply Sync",
      "Up to 100 Direct HR Cold Emails / month",
      "AI Mock Interview Flashcards",
    ],
  },
  ultimate_2500: {
    id: "ultimate_2500",
    name: "Ultimate Everything Unlimited",
    badge: "₹2,500 / Month · Most Popular",
    subtitle: "Maximum placement velocity — zero limits on every AI & outreach workflow",
    highlightPill: "EVERYTHING UNLIMITED + 5m Realtime",
    priceInr: 2500,
    billingDays: 30,
    jobApplyLimit: -1,
    hrOutreachLimit: -1,
    realtimeGmailScan: true,
    gmailScanIntervalMin: 5,
    aiCopilotUnlimited: true,
    autofillBookmarklet: true,
    highlighted: true,
    forTrack: "working_professional",
    features: [
      "EVERYTHING UNLIMITED — Zero Caps on Jobs & HR Emails",
      "Unlimited 1-Click Auto-Apply across 125 Global Portals",
      "Unlimited Direct HR Cold Outreach (182+ HRs & Custom Imports)",
      "Real-Time 5-Minute Gmail Inbox HR Reply & Interview Scanner",
      "AI Smart Reply Drafter + 1-Click .ics Calendar Invites",
      "Unlimited AI Career Copilot, Salary Playbook & Drip Follow-Ups",
      "Priority Real-Time Execution & Dedicated Placement Support",
    ],
  },
};

export const WORKING_PRO_PLANS: SubscriptionPlan[] = [
  SUBSCRIPTION_PLANS.starter_899,
  SUBSCRIPTION_PLANS.pro_1500,
  SUBSCRIPTION_PLANS.ultimate_2500,
];

export function isValidPlanTier(value: unknown): value is PlanTierId {
  return (
    value === "student_full_access" ||
    value === "free_trial" ||
    value === "starter_899" ||
    value === "pro_1500" ||
    value === "ultimate_2500"
  );
}

export function isValidCandidateTrack(value: unknown): value is CandidateTrack {
  return value === "student_passout" || value === "working_professional";
}

export function ensureSubscriptionTables(db: DatabaseSync): void {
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

    CREATE INDEX IF NOT EXISTS idx_subs_user_status ON subscriptions(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_payments_user ON payment_transactions(user_id, created_at DESC);
  `);
}

function hasStudentProfileColumn(db: DatabaseSync, colName: string): boolean {
  try {
    const cols = db.prepare("PRAGMA table_info(student_profiles)").all() as { name: string }[];
    return cols.some((c) => c.name === colName);
  } catch {
    return false;
  }
}

export function getUserCandidateTrack(userId: number): CandidateTrack {
  const db = getDb();
  try {
    if (hasStudentProfileColumn(db, "candidate_track")) {
      const row = db
        .prepare("SELECT candidate_track, experience_level FROM student_profiles WHERE user_id = ?")
        .get(userId) as { candidate_track?: string; experience_level?: string } | undefined;
      if (row?.candidate_track === "working_professional") {
        return "working_professional";
      }
      if (row?.candidate_track === "student_passout") {
        return "student_passout";
      }
      if (row?.experience_level && /years|senior|lead|architect/i.test(row.experience_level)) {
        return "working_professional";
      }
      return "student_passout";
    }

    const fallbackRow = db
      .prepare("SELECT experience_level FROM student_profiles WHERE user_id = ?")
      .get(userId) as { experience_level?: string } | undefined;
    if (
      fallbackRow?.experience_level &&
      /years|senior|lead|architect/i.test(fallbackRow.experience_level)
    ) {
      return "working_professional";
    }
  } catch {
    // Default safely to student_passout
  }
  return "student_passout";
}

export function isEligibleForStudentPassoutTrack(userId: number): boolean {
  const db = getDb();
  const userRow = db
    .prepare("SELECT email, role FROM users WHERE id = ? LIMIT 1")
    .get(userId) as { email?: string; role?: string } | undefined;

  if (!userRow) return false;
  if (userRow.role === "admin") return true;

  const email = String(userRow.email || "").trim().toLowerCase();
  if (
    email.endsWith(".edu") ||
    email.endsWith(".edu.in") ||
    email.endsWith(".ac.in") ||
    email.endsWith("@apc.edu")
  ) {
    return true;
  }

  // Allow users who already hold an admin-granted or existing active student_full_access subscription
  try {
    const subRow = db
      .prepare(
        "SELECT plan_id, status, payment_method FROM subscriptions WHERE user_id = ? LIMIT 1"
      )
      .get(userId) as
      | { plan_id?: string; status?: string; payment_method?: string }
      | undefined;
    if (
      subRow?.status === "active" &&
      (subRow.plan_id === "student_full_access" ||
        String(subRow.payment_method || "").toLowerCase().includes("admin"))
    ) {
      return true;
    }
  } catch {
    // ignore
  }

  return false;
}

export function setUserCandidateTrack(
  userId: number,
  candidateTrack: CandidateTrack
): UserSubscriptionStatus {
  const db = getDb();
  ensureSubscriptionTables(db);

  try {
    if (!hasStudentProfileColumn(db, "candidate_track")) {
      db.exec(
        "ALTER TABLE student_profiles ADD COLUMN candidate_track TEXT DEFAULT 'student_passout'"
      );
    }
    db.prepare(
      "INSERT OR IGNORE INTO student_profiles (user_id, candidate_track) VALUES (?, ?)"
    ).run(userId, candidateTrack);
    db.prepare(
      "UPDATE student_profiles SET candidate_track = ?, updated_at = datetime('now') WHERE user_id = ?"
    ).run(candidateTrack, userId);

    if (candidateTrack === "student_passout" && hasStudentProfileColumn(db, "plan_tier")) {
      db.prepare(
        "UPDATE student_profiles SET plan_tier = 'student_full_access', updated_at = datetime('now') WHERE user_id = ?"
      ).run(userId);
    }
  } catch {
    // Ignore schema contention
  }

  // Ensure a subscriptions row exists forstudent_passout if none existed yet
  if (candidateTrack === "student_passout") {
    const subPlan = SUBSCRIPTION_PLANS.student_full_access;
    db.prepare(
      `INSERT OR IGNORE INTO subscriptions (
         user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
         started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at
       ) VALUES (
         ?, 'student_full_access', 'active', 0, -1, -1,
         datetime('now'), datetime('now', '+365 days'), 1, 'Campus Student Mode', '', datetime('now')
       )`
    ).run(userId);
    void subPlan;
  }

  const subscription = getUserSubscription(userId);

  try {
    publishRealtimeEvent({
      type: "persona_updated",
      userId,
      data: {
        candidateTrack,
        planId: subscription.planId,
        planName: subscription.planName,
      },
    });
    publishRealtimeEvent({
      type: "subscription_updated",
      userId,
      data: {
        candidateTrack,
        planId: subscription.planId,
        planName: subscription.planName,
        priceInr: subscription.priceInr,
        jobApplyLimit: subscription.jobApplyLimit,
        hrOutreachLimit: subscription.hrOutreachLimit,
      },
    });
  } catch {
    // Ignore SSE error
  }

  return subscription;
}

export interface SubscriptionUsageSummary {
  jobsAppliedInCycle: number;
  hrSentInCycle: number;
  jobsRemaining: number; // -1 if unlimited
  hrRemaining: number; // -1 if unlimited
  jobApplyLimit: number; // -1 if unlimited
  hrOutreachLimit: number; // -1 if unlimited
  jobQuotaReached: boolean;
  hrQuotaReached: boolean;
}

export interface UserSubscriptionStatus {
  userId: number;
  candidateTrack: CandidateTrack;
  candidate_track: CandidateTrack;
  planId: PlanTierId;
  plan_id: PlanTierId;
  plan: SubscriptionPlan;
  planName: string;
  badge: string;
  status: "active" | "expired";
  priceInr: number;
  jobApplyLimit: number;
  hrOutreachLimit: number;
  startedAt: string;
  expiresAt: string;
  daysRemaining: number;
  autoRenew: boolean;
  paymentMethod: string;
  lastTransactionRef: string;
  jobsAppliedInCycle: number;
  hrSentInCycle: number;
  jobsRemaining: number;
  hrRemaining: number;
  jobQuotaReached: boolean;
  hrQuotaReached: boolean;
  isJobUnlimited: boolean;
  isHrUnlimited: boolean;
  realtimeGmailScan: boolean;
  gmailScanIntervalMin: number;
  usage: SubscriptionUsageSummary;
}

export function getUserSubscription(userId: number): UserSubscriptionStatus {
  const db = getDb();
  ensureSubscriptionTables(db);

  const candidateTrack = getUserCandidateTrack(userId);

  let row = db
    .prepare(
      `SELECT user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
              started_at, expires_at, auto_renew, payment_method, last_transaction_ref,
              CASE WHEN datetime(expires_at) < datetime('now') THEN 1 ELSE 0 END as is_expired,
              (julianday(expires_at) - julianday('now')) as days_left_raw
       FROM subscriptions
       WHERE user_id = ?`
    )
    .get(userId) as
    | {
        user_id: number;
        plan_id: string;
        status: string;
        price_inr: number;
        job_apply_limit: number;
        hr_outreach_limit: number;
        started_at: string;
        expires_at: string;
        auto_renew: number;
        payment_method: string;
        last_transaction_ref: string;
        is_expired: number;
        days_left_raw: number | null;
      }
    | undefined;

  // CRITICAL RULE: About-to-Passout Students (candidate_track === "student_passout")
  // automatically receive 100% Full Access (Everything Unlimited · ₹0 Sponsored)
  if (candidateTrack === "student_passout") {
    if (!row) {
      db.prepare(
        `INSERT OR IGNORE INTO subscriptions (
           user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
           started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at
         ) VALUES (
           ?, 'student_full_access', 'active', 0, -1, -1,
           datetime('now'), datetime('now', '+365 days'), 1, 'Campus Student Mode', '', datetime('now')
         )`
      ).run(userId);

      row = db
        .prepare(
          `SELECT user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
                  started_at, expires_at, auto_renew, payment_method, last_transaction_ref,
                  0 as is_expired,
                  365.0 as days_left_raw
           FROM subscriptions
           WHERE user_id = ?`
        )
        .get(userId) as typeof row;
    }

    const plan = SUBSCRIPTION_PLANS.student_full_access;
    const startedAt =
      row?.started_at ||
      ((db.prepare("SELECT datetime('now', '-30 days') as ts").get() as { ts: string }).ts);
    const expiresAt =
      ((db.prepare("SELECT datetime('now', '+365 days') as exp_ts").get() as { exp_ts: string })
        .exp_ts);

    const jobsRow = db
      .prepare(
        `SELECT COUNT(*) as c
         FROM applications
         WHERE student_id = ?
           AND hr_contact_id IS NULL
           AND ${VERIFIED_SUBMITTED_SQL}
           AND (
             datetime(?) IS NULL
             OR datetime(applied_at) >= datetime(?)
           )`
      )
      .get(userId, startedAt, startedAt) as { c: number } | undefined;

    const hrRow = db
      .prepare(
        `SELECT COUNT(*) as c
         FROM applications
         WHERE student_id = ?
           AND hr_contact_id IS NOT NULL
           AND ${VERIFIED_SUBMITTED_SQL}
           AND (
             datetime(?) IS NULL
             OR datetime(applied_at) >= datetime(?)
           )`
      )
      .get(userId, startedAt, startedAt) as { c: number } | undefined;

    const jobsAppliedInCycle = Number(jobsRow?.c || 0);
    const hrSentInCycle = Number(hrRow?.c || 0);

    const usage: SubscriptionUsageSummary = {
      jobsAppliedInCycle,
      hrSentInCycle,
      jobsRemaining: -1,
      hrRemaining: -1,
      jobApplyLimit: -1,
      hrOutreachLimit: -1,
      jobQuotaReached: false,
      hrQuotaReached: false,
    };

    return {
      userId,
      candidateTrack: "student_passout",
      candidate_track: "student_passout",
      planId: "student_full_access",
      plan_id: "student_full_access",
      plan,
      planName: plan.name,
      badge: plan.badge,
      status: "active",
      priceInr: 0,
      jobApplyLimit: -1,
      hrOutreachLimit: -1,
      startedAt,
      expiresAt,
      daysRemaining: 365,
      autoRenew: true,
      paymentMethod: "Campus Student Full Access (₹0)",
      lastTransactionRef: String(row?.last_transaction_ref || ""),
      jobsAppliedInCycle,
      hrSentInCycle,
      jobsRemaining: -1,
      hrRemaining: -1,
      jobQuotaReached: false,
      hrQuotaReached: false,
      isJobUnlimited: true,
      isHrUnlimited: true,
      realtimeGmailScan: true,
      gmailScanIntervalMin: 5,
      usage,
    };
  }

  // Working Professional Mode ("working_professional")
  if (!row) {
    const defaultPlan = SUBSCRIPTION_PLANS.free_trial;
    db.prepare(
      `INSERT OR IGNORE INTO subscriptions (
         user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
         started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at
       ) VALUES (
         ?, 'free_trial', 'active', 0, ?, ?,
         COALESCE((SELECT created_at FROM users WHERE id = ?), datetime('now')),
         datetime('now', '+30 days'), 1, 'Trial', '', datetime('now')
       )`
    ).run(userId, defaultPlan.jobApplyLimit, defaultPlan.hrOutreachLimit, userId);

    row = db
      .prepare(
        `SELECT user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
                started_at, expires_at, auto_renew, payment_method, last_transaction_ref,
                CASE WHEN datetime(expires_at) < datetime('now') THEN 1 ELSE 0 END as is_expired,
                (julianday(expires_at) - julianday('now')) as days_left_raw
         FROM subscriptions
         WHERE user_id = ?`
      )
      .get(userId) as typeof row;
  }

  const isExpired = Boolean(row && row.is_expired === 1);
  if (isExpired && row && row.status !== "expired") {
    try {
      db.prepare(
        "UPDATE subscriptions SET status = 'expired', updated_at = datetime('now') WHERE user_id = ?"
      ).run(userId);
    } catch {
      // Ignore write contention
    }
  }

  // If subscriptions.plan_id was student_full_access, fall back cleanly to free_trial
  // when in Working Professional mode until they select ₹899 / ₹1,500 / ₹2,500!
  let storedPlanId: PlanTierId =
    row && isValidPlanTier(row.plan_id) ? row.plan_id : "free_trial";
  if (storedPlanId === "student_full_access") {
    storedPlanId = "free_trial";
  }

  const effectivePlanId: PlanTierId = isExpired ? "free_trial" : storedPlanId;
  const plan = SUBSCRIPTION_PLANS[effectivePlanId];

  const cycleStartedAt = row?.started_at?.trim() || null;
  const startedAt =
    cycleStartedAt ||
    ((db.prepare("SELECT datetime('now') as now_ts").get() as { now_ts: string }).now_ts);
  const expiresAt =
    row?.expires_at ||
    ((db.prepare("SELECT datetime('now', '+30 days') as exp_ts").get() as { exp_ts: string })
      .exp_ts);

  const daysLeftRaw = typeof row?.days_left_raw === "number" ? row.days_left_raw : 30;
  const daysRemaining = isExpired ? 0 : Math.max(0, Math.min(365, Math.ceil(daysLeftRaw)));

  const jobsRow = db
    .prepare(
      `SELECT COUNT(*) as c
       FROM applications
       WHERE student_id = ?
         AND hr_contact_id IS NULL
         AND ${VERIFIED_SUBMITTED_SQL}
         AND (
           datetime(?) IS NULL
           OR datetime(applied_at) >= datetime(?)
         )`
    )
    .get(userId, cycleStartedAt, cycleStartedAt) as { c: number } | undefined;

  const hrRow = db
    .prepare(
      `SELECT COUNT(*) as c
       FROM applications
       WHERE student_id = ?
         AND hr_contact_id IS NOT NULL
         AND ${VERIFIED_SUBMITTED_SQL}
         AND (
           datetime(?) IS NULL
           OR datetime(applied_at) >= datetime(?)
         )`
    )
    .get(userId, cycleStartedAt, cycleStartedAt) as { c: number } | undefined;

  const jobsAppliedInCycle = Number(jobsRow?.c || 0);
  const hrSentInCycle = Number(hrRow?.c || 0);

  const jobLimit = plan.jobApplyLimit;
  const hrLimit = plan.hrOutreachLimit;
  const isJobUnlimited = jobLimit === -1;
  const isHrUnlimited = hrLimit === -1;

  const jobsRemaining = isJobUnlimited ? -1 : Math.max(0, jobLimit - jobsAppliedInCycle);
  const hrRemaining = isHrUnlimited ? -1 : Math.max(0, hrLimit - hrSentInCycle);

  const jobQuotaReached = !isJobUnlimited && jobsRemaining <= 0;
  const hrQuotaReached = !isHrUnlimited && hrRemaining <= 0;

  const usage: SubscriptionUsageSummary = {
    jobsAppliedInCycle,
    hrSentInCycle,
    jobsRemaining,
    hrRemaining,
    jobApplyLimit: jobLimit,
    hrOutreachLimit: hrLimit,
    jobQuotaReached,
    hrQuotaReached,
  };

  return {
    userId,
    candidateTrack: "working_professional",
    candidate_track: "working_professional",
    planId: effectivePlanId,
    plan_id: effectivePlanId,
    plan,
    planName: plan.name,
    badge: plan.badge,
    status: isExpired ? "expired" : "active",
    priceInr: plan.priceInr,
    jobApplyLimit: jobLimit,
    hrOutreachLimit: hrLimit,
    startedAt,
    expiresAt,
    daysRemaining,
    autoRenew: Boolean(row?.auto_renew ?? 1),
    paymentMethod: String(
      effectivePlanId === "free_trial" ? "Working Pro Free Trial" : row?.payment_method || ""
    ),
    lastTransactionRef: String(row?.last_transaction_ref || ""),
    jobsAppliedInCycle,
    hrSentInCycle,
    jobsRemaining,
    hrRemaining,
    jobQuotaReached,
    hrQuotaReached,
    isJobUnlimited,
    isHrUnlimited,
    realtimeGmailScan: plan.realtimeGmailScan,
    gmailScanIntervalMin: plan.gmailScanIntervalMin,
    usage,
  };
}

export interface QuotaCheckResult {
  allowedCount: number;
  isUnlimited: boolean;
  quotaReached: boolean;
  candidateTrack: CandidateTrack;
  planId: PlanTierId;
  planName: string;
  limit: number;
  used: number;
  remaining: number;
  suggestedUpgrade: PlanTierId | null;
  upgradeMessage: string;
}

export function checkQuotaForStudent(
  userId: number,
  channel: "job" | "hr",
  requestedCount?: number
): QuotaCheckResult {
  const sub = getUserSubscription(userId);
  const planId = sub.planId;
  const planName = sub.plan.name;
  const candidateTrack = sub.candidateTrack;

  if (channel === "job") {
    const limit = sub.jobApplyLimit;
    const used = sub.jobsAppliedInCycle;
    const isUnlimited = limit === -1;

    if (isUnlimited) {
      return {
        allowedCount:
          requestedCount !== undefined ? Math.max(0, requestedCount) : Number.MAX_SAFE_INTEGER,
        isUnlimited: true,
        quotaReached: false,
        candidateTrack,
        planId,
        planName,
        limit: -1,
        used,
        remaining: -1,
        suggestedUpgrade: null,
        upgradeMessage: "",
      };
    }

    const remaining = Math.max(0, limit - used);
    const allowedCount =
      requestedCount !== undefined
        ? Math.max(0, Math.min(requestedCount, remaining))
        : remaining;
    const quotaReached = remaining <= 0;

    let suggestedUpgrade: PlanTierId = "pro_1500";
    let upgradeMessage =
      "You've used all 500 job applications in your ₹899 Starter plan this month. Upgrade to ₹1,500/mo for Unlimited Job Applications or ₹2,500/mo for Everything Unlimited!";

    if (planId === "free_trial") {
      suggestedUpgrade = "starter_899";
      upgradeMessage =
        "You've reached the 25 job application limit on your Working Pro Free Trial. Upgrade to Starter 500 (₹899/mo) for 500 Job Applications, Pro (₹1,500/mo) for Unlimited Jobs, or Ultimate (₹2,500/mo) for Everything Unlimited!";
    }

    return {
      allowedCount,
      isUnlimited: false,
      quotaReached,
      candidateTrack,
      planId,
      planName,
      limit,
      used,
      remaining,
      suggestedUpgrade,
      upgradeMessage,
    };
  }

  // channel === "hr"
  const limit = sub.hrOutreachLimit;
  const used = sub.hrSentInCycle;
  const isUnlimited = limit === -1;

  if (isUnlimited) {
    return {
      allowedCount:
        requestedCount !== undefined ? Math.max(0, requestedCount) : Number.MAX_SAFE_INTEGER,
      isUnlimited: true,
      quotaReached: false,
      candidateTrack,
      planId,
      planName,
      limit: -1,
      used,
      remaining: -1,
      suggestedUpgrade: null,
      upgradeMessage: "",
    };
  }

  const remaining = Math.max(0, limit - used);
  const allowedCount =
    requestedCount !== undefined
      ? Math.max(0, Math.min(requestedCount, remaining))
      : remaining;
  const quotaReached = remaining <= 0;

  let suggestedUpgrade: PlanTierId = "ultimate_2500";
  let upgradeMessage =
    "You've used all 100 direct HR cold emails in your ₹1,500 Pro plan this month. Upgrade to Ultimate (₹2,500/mo) for Unlimited HR Outreach & 5-Minute Real-Time Gmail Sync!";

  if (planId === "free_trial") {
    suggestedUpgrade = "starter_899";
    upgradeMessage =
      "You've reached the 5 direct HR outreach limit on your Working Pro Free Trial. Upgrade to ₹899/mo (25 HRs), ₹1,500/mo (100 HRs), or ₹2,500/mo for Unlimited Everything!";
  } else if (planId === "starter_899") {
    suggestedUpgrade = "pro_1500";
    upgradeMessage =
      "You've used all 25 direct HR cold emails in your ₹899 Starter plan this month. Upgrade to ₹1,500/mo (100 HRs + Unlimited Jobs) or ₹2,500/mo for Unlimited Everything!";
  }

  return {
    allowedCount,
    isUnlimited: false,
    quotaReached,
    candidateTrack,
    planId,
    planName,
    limit,
    used,
    remaining,
    suggestedUpgrade,
    upgradeMessage,
  };
}

export interface ActivateSubscriptionMeta {
  paymentMethod?: string;
  upiId?: string;
  promoCode?: string;
  transactionRef?: string;
  grantedByAdmin?: boolean;
  preserveCandidateTrack?: boolean;
}

export interface InvoiceRecord {
  id: number;
  userId: number;
  invoiceNo: string;
  invoice_no: string;
  planId: PlanTierId;
  plan_id: PlanTierId;
  planName: string;
  plan_name: string;
  amountInr: number;
  amount_inr: number;
  subtotalInr: number;
  gstInr: number;
  gstRatePercent: number;
  currency: string;
  paymentMethod: string;
  payment_method: string;
  promoCode: string;
  promo_code: string;
  transactionRef: string;
  transaction_ref: string;
  status: string;
  createdAt: string;
  created_at: string;
  studentName?: string;
  studentEmail?: string;
  center?: string;
}

function mapInvoiceRow(row: Record<string, unknown>): InvoiceRecord {
  const amountInr = Number(row.amount_inr || 0);
  const subtotalInr = amountInr > 0 ? Math.round(amountInr / 1.18) : 0;
  const gstInr = Math.max(0, amountInr - subtotalInr);
  const rawPlanId = String(row.plan_id || "free_trial");
  const planId: PlanTierId = isValidPlanTier(rawPlanId) ? rawPlanId : "free_trial";
  const invoiceNo = String(row.invoice_no || "");
  const planName = String(row.plan_name || SUBSCRIPTION_PLANS[planId].name);
  const paymentMethod = String(row.payment_method || "UPI");
  const promoCode = String(row.promo_code || "");
  const transactionRef = String(row.transaction_ref || "");
  const createdAt = String(row.created_at || "");

  return {
    id: Number(row.id || 0),
    userId: Number(row.user_id || 0),
    invoiceNo,
    invoice_no: invoiceNo,
    planId,
    plan_id: planId,
    planName,
    plan_name: planName,
    amountInr,
    amount_inr: amountInr,
    subtotalInr,
    gstInr,
    gstRatePercent: 18,
    currency: String(row.currency || "INR"),
    paymentMethod,
    payment_method: paymentMethod,
    promoCode,
    promo_code: promoCode,
    transactionRef,
    transaction_ref: transactionRef,
    status: String(row.status || "paid"),
    createdAt,
    created_at: createdAt,
    studentName: row.full_name ? String(row.full_name) : undefined,
    studentEmail: row.email ? String(row.email) : undefined,
    center: row.center ? String(row.center) : undefined,
  };
}

function generateUniqueInvoiceNo(db: DatabaseSync): string {
  const maxRow = db
    .prepare("SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM payment_transactions")
    .get() as { next_id: number } | undefined;
  const baseSeq = Number(maxRow?.next_id || 1);

  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = `INV-AP-2026-${String(1000 + baseSeq + attempt).padStart(4, "0")}`;
    const existing = db
      .prepare("SELECT id FROM payment_transactions WHERE invoice_no = ?")
      .get(candidate);
    if (!existing) {
      return candidate;
    }
  }
  return `INV-AP-2026-${Date.now().toString().slice(-6)}`;
}

export interface ActivateSubscriptionResult {
  subscription: UserSubscriptionStatus;
  invoiceNo: string;
  invoice: InvoiceRecord | null;
  amountPaidInr: number;
  basePriceInr: number;
  discountInr: number;
  promoApplied: string;
  transactionRef: string;
}

export function activateSubscription(
  userId: number,
  planId: PlanTierId,
  paymentMeta: ActivateSubscriptionMeta = {}
): ActivateSubscriptionResult {
  if (!isValidPlanTier(planId)) {
    throw new Error(`Invalid subscription planId: ${String(planId)}`);
  }

  const db = getDb();
  ensureSubscriptionTables(db);

  const plan = SUBSCRIPTION_PLANS[planId];
  const rawPromo = (paymentMeta.promoCode || "").trim().toUpperCase();

  let amountPaidInr = plan.priceInr;
  let discountInr = 0;
  let promoApplied = "";

  const freePromoCode = (process.env.PROMO_FREE_CODE || "").trim().toUpperCase();

  if (planId === "student_full_access") {
    discountInr = 0;
    amountPaidInr = 0;
    promoApplied = "STUDENT_FULL_ACCESS";
  } else if (paymentMeta.grantedByAdmin) {
    discountInr = plan.priceInr;
    amountPaidInr = 0;
    promoApplied = rawPromo || "ADMIN_GRANT";
  } else if (freePromoCode && rawPromo === freePromoCode) {
    discountInr = plan.priceInr;
    amountPaidInr = 0;
    promoApplied = freePromoCode;
  } else if (rawPromo === "LAUNCH20") {
    discountInr = Math.round(plan.priceInr * 0.2);
    amountPaidInr = Math.max(0, plan.priceInr - discountInr);
    promoApplied = "LAUNCH20";
  }

  const rawMethod = (paymentMeta.paymentMethod || "").trim().toLowerCase();
  let formattedPaymentMethod = "UPI";
  if (planId === "student_full_access") {
    formattedPaymentMethod = "Campus Student Full Access";
  } else if (paymentMeta.grantedByAdmin) {
    formattedPaymentMethod = "Admin Cohort Grant";
  } else if (freePromoCode && promoApplied === freePromoCode && amountPaidInr === 0 && !rawMethod) {
    formattedPaymentMethod = "Campus Scholarship";
  } else if (rawMethod === "upi") {
    formattedPaymentMethod = paymentMeta.upiId?.trim()
      ? `UPI (${paymentMeta.upiId.trim()})`
      : "UPI";
  } else if (rawMethod === "card") {
    formattedPaymentMethod = "Card";
  } else if (rawMethod === "netbanking") {
    formattedPaymentMethod = "NetBanking";
  } else if (rawMethod === "razorpay") {
    formattedPaymentMethod = "Razorpay";
  } else if (paymentMeta.paymentMethod?.trim()) {
    formattedPaymentMethod = paymentMeta.paymentMethod.trim();
  }

  const transactionRef =
    (paymentMeta.transactionRef || "").trim() ||
    (paymentMeta.grantedByAdmin
      ? `ADM-${Date.now().toString(36).toUpperCase()}-${userId}`
      : `UTR${Date.now()}${Math.floor(100 + Math.random() * 900)}`);

  const durationExpr = planId === "student_full_access" ? "+365 days" : "+30 days";

  // Reset billing cycle cleanly when activating or switching plans
  db.prepare(
    `INSERT INTO subscriptions (
       user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit,
       started_at, expires_at, auto_renew, payment_method, last_transaction_ref, updated_at
     ) VALUES (
       ?, ?, 'active', ?, ?, ?,
       datetime('now'), datetime('now', ?), 1, ?, ?, datetime('now')
     )
     ON CONFLICT(user_id) DO UPDATE SET
       plan_id = excluded.plan_id,
       status = 'active',
       price_inr = excluded.price_inr,
       job_apply_limit = excluded.job_apply_limit,
       hr_outreach_limit = excluded.hr_outreach_limit,
       started_at = datetime('now'),
       expires_at = datetime('now', ?),
       auto_renew = 1,
       payment_method = excluded.payment_method,
       last_transaction_ref = excluded.last_transaction_ref,
       updated_at = datetime('now')`
  ).run(
    userId,
    plan.id,
    plan.priceInr,
    plan.jobApplyLimit,
    plan.hrOutreachLimit,
    durationExpr,
    formattedPaymentMethod,
    transactionRef,
    durationExpr
  );

  // Sync student_profiles.plan_tier and candidate_track cleanly
  try {
    if (hasStudentProfileColumn(db, "plan_tier")) {
      db.prepare(
        "UPDATE student_profiles SET plan_tier = ?, updated_at = datetime('now') WHERE user_id = ?"
      ).run(plan.id, userId);
    }

    if (!paymentMeta.preserveCandidateTrack) {
      const targetTrack: CandidateTrack =
        planId === "student_full_access" ? "student_passout" : "working_professional";
      if (!hasStudentProfileColumn(db, "candidate_track")) {
        db.exec(
          "ALTER TABLE student_profiles ADD COLUMN candidate_track TEXT DEFAULT 'student_passout'"
        );
      }
      db.prepare(
        "INSERT OR IGNORE INTO student_profiles (user_id, candidate_track) VALUES (?, ?)"
      ).run(userId, targetTrack);
      db.prepare(
        "UPDATE student_profiles SET candidate_track = ?, updated_at = datetime('now') WHERE user_id = ?"
      ).run(targetTrack, userId);
    }
  } catch {
    // Safe fallback if columns are still migrating
  }

  const invoiceNo = generateUniqueInvoiceNo(db);
  db.prepare(
    `INSERT INTO payment_transactions (
       user_id, invoice_no, plan_id, plan_name, amount_inr, currency,
       payment_method, promo_code, transaction_ref, status, created_at
     ) VALUES (
       ?, ?, ?, ?, ?, 'INR',
       ?, ?, ?, 'paid', datetime('now')
     )`
  ).run(
    userId,
    invoiceNo,
    plan.id,
    plan.name,
    amountPaidInr,
    formattedPaymentMethod,
    promoApplied,
    transactionRef
  );

  const insertedInvoiceRow = db
    .prepare("SELECT * FROM payment_transactions WHERE invoice_no = ?")
    .get(invoiceNo) as Record<string, unknown> | undefined;

  const subscription = getUserSubscription(userId);

  try {
    publishRealtimeEvent({
      type: "subscription_updated",
      userId,
      data: {
        candidateTrack: subscription.candidateTrack,
        planId: subscription.planId,
        planName: subscription.plan.name,
        priceInr: subscription.priceInr,
        amountPaidInr,
        invoiceNo,
        jobApplyLimit: subscription.jobApplyLimit,
        hrOutreachLimit: subscription.hrOutreachLimit,
        expiresAt: subscription.expiresAt,
      },
    });
  } catch {
    // Never fail checkout if SSE bus throws
  }

  return {
    subscription,
    invoiceNo,
    invoice: insertedInvoiceRow ? mapInvoiceRow(insertedInvoiceRow) : null,
    amountPaidInr,
    basePriceInr: plan.priceInr,
    discountInr,
    promoApplied,
    transactionRef,
  };
}

export function listUserInvoices(userId: number): InvoiceRecord[] {
  const db = getDb();
  ensureSubscriptionTables(db);

  const rows = db
    .prepare(
      `SELECT pt.*, u.full_name, u.email, u.center
       FROM payment_transactions pt
       LEFT JOIN users u ON u.id = pt.user_id
       WHERE pt.user_id = ?
       ORDER BY pt.id DESC
       LIMIT 50`
    )
    .all(userId) as Record<string, unknown>[];

  return rows.map(mapInvoiceRow);
}

export interface AdminSubscriberSummary {
  userId: number;
  fullName: string;
  email: string;
  center: string;
  candidateTrack: CandidateTrack;
  planId: PlanTierId;
  planName: string;
  badge: string;
  priceInr: number;
  status: "active" | "expired";
  startedAt: string;
  expiresAt: string;
  jobApplyLimit: number;
  hrOutreachLimit: number;
  jobsAppliedInCycle: number;
  hrSentInCycle: number;
  paymentMethod: string;
}

export interface CenterSubscriptionBreakdown {
  center: string;
  totalStudents: number;
  passoutStudentsFullAccess: number;
  workingProfessionalsCount: number;
  paidSubscribers: number;
  mrrInr: number;
  studentFullAccessCount: number;
  starterCount: number;
  proCount: number;
  ultimateCount: number;
  trialCount: number;
}

export interface AdminSubscriptionMetrics {
  ok: true;
  mrrInr: number;
  arrInr: number;
  totalCollectedRevenueInr: number;
  totalStudents: number;
  passoutStudentsFullAccess: number;
  passoutStudentsCount: number;
  workingProfessionalsCount: number;
  activeSubscriptions: number;
  paidSubscribers: number;
  trialSubscribers: number;
  realtimeTierSubscribers: number;
  tierBreakdown: Record<PlanTierId, number>;
  centerBreakdown: CenterSubscriptionBreakdown[];
  subscribers: AdminSubscriberSummary[];
  recentTransactions: InvoiceRecord[];
  plans: SubscriptionPlan[];
  workingProPlans: SubscriptionPlan[];
  studentPlan: SubscriptionPlan;
}

export function getAdminSubscriptionMetrics(): AdminSubscriptionMetrics {
  const db = getDb();
  ensureSubscriptionTables(db);

  const hasTrackCol = hasStudentProfileColumn(db, "candidate_track");
  const trackSelectSql = hasTrackCol
    ? "COALESCE(p.candidate_track, '') as candidate_track"
    : "'' as candidate_track";

  const studentRows = db
    .prepare(
      `SELECT u.id, u.full_name, u.email, COALESCE(NULLIF(TRIM(u.center), ''), 'Paderu') as center,
              ${trackSelectSql},
              COALESCE(p.experience_level, '') as experience_level,
              s.plan_id, s.status, s.price_inr, s.started_at, s.expires_at, s.payment_method,
              CASE WHEN s.expires_at IS NOT NULL AND TRIM(s.expires_at) != '' AND datetime(s.expires_at) < datetime('now') THEN 1 ELSE 0 END as is_expired,
              (SELECT COUNT(*) FROM applications a
               WHERE a.student_id = u.id AND a.hr_contact_id IS NULL
                 AND ${verifiedSubmittedSql("a")}
                 AND (
                   s.started_at IS NULL
                   OR TRIM(s.started_at) = ''
                   OR datetime(s.started_at) IS NULL
                   OR datetime(a.applied_at) >= datetime(s.started_at)
                 )) as jobs_in_cycle,
              (SELECT COUNT(*) FROM applications a
               WHERE a.student_id = u.id AND a.hr_contact_id IS NOT NULL
                 AND ${verifiedSubmittedSql("a")}
                 AND (
                   s.started_at IS NULL
                   OR TRIM(s.started_at) = ''
                   OR datetime(s.started_at) IS NULL
                   OR datetime(a.applied_at) >= datetime(s.started_at)
                 )) as hr_in_cycle
       FROM users u
       LEFT JOIN student_profiles p ON p.user_id = u.id
       LEFT JOIN subscriptions s ON s.user_id = u.id
       WHERE u.role = 'student'
       ORDER BY u.id ASC`
    )
    .all() as Record<string, unknown>[];

  const tierBreakdown: Record<PlanTierId, number> = {
    student_full_access: 0,
    free_trial: 0,
    starter_899: 0,
    pro_1500: 0,
    ultimate_2500: 0,
  };

  const centerMap = new Map<string, CenterSubscriptionBreakdown>();
  for (const c of RN_CENTERS) {
    centerMap.set(c, {
      center: c,
      totalStudents: 0,
      passoutStudentsFullAccess: 0,
      workingProfessionalsCount: 0,
      paidSubscribers: 0,
      mrrInr: 0,
      studentFullAccessCount: 0,
      starterCount: 0,
      proCount: 0,
      ultimateCount: 0,
      trialCount: 0,
    });
  }

  let mrrInr = 0;
  let activeSubscriptions = 0;
  let paidSubscribers = 0;
  let realtimeTierSubscribers = 0;
  let passoutStudentsFullAccess = 0;
  let workingProfessionalsCount = 0;

  const subscribers: AdminSubscriberSummary[] = studentRows.map((row) => {
    const rawTrack = String(row.candidate_track || "").trim();
    const expLevel = String(row.experience_level || "");
    const candidateTrack: CandidateTrack =
      rawTrack === "working_professional"
        ? "working_professional"
        : rawTrack === "student_passout"
        ? "student_passout"
        : /years|senior|lead|architect/i.test(expLevel)
        ? "working_professional"
        : "student_passout";

    const isExpired = candidateTrack === "student_passout" ? false : Number(row.is_expired || 0) === 1;

    let planId: PlanTierId = "free_trial";
    if (candidateTrack === "student_passout") {
      planId = "student_full_access";
      passoutStudentsFullAccess += 1;
    } else {
      workingProfessionalsCount += 1;
      if (!isExpired && isValidPlanTier(row.plan_id) && row.plan_id !== "student_full_access") {
        planId = row.plan_id;
      } else {
        planId = "free_trial";
      }
    }

    const plan = SUBSCRIPTION_PLANS[planId];
    tierBreakdown[planId] += 1;

    if (!isExpired) {
      activeSubscriptions += 1;
    }
    const isPaid =
      planId !== "free_trial" && planId !== "student_full_access" && !isExpired;
    if (isPaid) {
      paidSubscribers += 1;
      mrrInr += plan.priceInr;
    }
    if (
      (planId === "student_full_access" ||
        planId === "pro_1500" ||
        planId === "ultimate_2500") &&
      !isExpired
    ) {
      realtimeTierSubscribers += 1;
    }

    const centerName = String(row.center || "Paderu");
    if (!centerMap.has(centerName)) {
      centerMap.set(centerName, {
        center: centerName,
        totalStudents: 0,
        passoutStudentsFullAccess: 0,
        workingProfessionalsCount: 0,
        paidSubscribers: 0,
        mrrInr: 0,
        studentFullAccessCount: 0,
        starterCount: 0,
        proCount: 0,
        ultimateCount: 0,
        trialCount: 0,
      });
    }
    const cEntry = centerMap.get(centerName)!;
    cEntry.totalStudents += 1;
    if (candidateTrack === "student_passout") {
      cEntry.passoutStudentsFullAccess += 1;
    } else {
      cEntry.workingProfessionalsCount += 1;
    }
    if (isPaid) {
      cEntry.paidSubscribers += 1;
      cEntry.mrrInr += plan.priceInr;
    }
    if (planId === "student_full_access") cEntry.studentFullAccessCount += 1;
    else if (planId === "starter_899") cEntry.starterCount += 1;
    else if (planId === "pro_1500") cEntry.proCount += 1;
    else if (planId === "ultimate_2500") cEntry.ultimateCount += 1;
    else cEntry.trialCount += 1;

    return {
      userId: Number(row.id),
      fullName: String(row.full_name || ""),
      email: String(row.email || ""),
      center: centerName,
      candidateTrack,
      planId,
      planName: plan.name,
      badge: plan.badge,
      priceInr: plan.priceInr,
      status: isExpired ? "expired" : "active",
      startedAt: String(row.started_at || ""),
      expiresAt: String(row.expires_at || ""),
      jobApplyLimit: plan.jobApplyLimit,
      hrOutreachLimit: plan.hrOutreachLimit,
      jobsAppliedInCycle: Number(row.jobs_in_cycle || 0),
      hrSentInCycle: Number(row.hr_in_cycle || 0),
      paymentMethod:
        planId === "student_full_access"
          ? "Campus Student Full Access (₹0)"
          : String(row.payment_method || (planId === "free_trial" ? "Trial" : "Active")),
    };
  });

  const revRow = db
    .prepare(
      "SELECT COALESCE(SUM(amount_inr), 0) as total_rev FROM payment_transactions WHERE status = 'paid'"
    )
    .get() as { total_rev: number } | undefined;

  const txRows = db
    .prepare(
      `SELECT pt.*, u.full_name, u.email, u.center
       FROM payment_transactions pt
       LEFT JOIN users u ON u.id = pt.user_id
       ORDER BY pt.id DESC
       LIMIT 50`
    )
    .all() as Record<string, unknown>[];

  return {
    ok: true,
    mrrInr,
    arrInr: mrrInr * 12,
    totalCollectedRevenueInr: Number(revRow?.total_rev || 0),
    totalStudents: studentRows.length,
    passoutStudentsFullAccess,
    passoutStudentsCount: passoutStudentsFullAccess,
    workingProfessionalsCount,
    activeSubscriptions,
    paidSubscribers,
    trialSubscribers: tierBreakdown.free_trial,
    realtimeTierSubscribers,
    tierBreakdown,
    centerBreakdown: Array.from(centerMap.values()),
    subscribers,
    recentTransactions: txRows.map(mapInvoiceRow),
    plans: [
      SUBSCRIPTION_PLANS.free_trial,
      SUBSCRIPTION_PLANS.starter_899,
      SUBSCRIPTION_PLANS.pro_1500,
      SUBSCRIPTION_PLANS.ultimate_2500,
    ],
    workingProPlans: WORKING_PRO_PLANS,
    studentPlan: SUBSCRIPTION_PLANS.student_full_access,
  };
}
