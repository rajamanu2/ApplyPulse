import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, VERIFIED_SUBMITTED_SQL } from "@/lib/db";
import {
  getStudentProfileById,
  safeJsonArray,
  scoreHrContactForStudent,
  scoreJobForStudent,
  syncOpenJobsFromApis,
} from "@/lib/job-engine";
import { analyzeAtsForStudent } from "@/lib/ats-analyzer";
import {
  backfillStudentApplicationCoverLetters,
  generateTailoredCoverLetter,
} from "@/lib/cover-letter-engine";
import {
  cleanupFalsePositiveGmailData,
  getStudentGmailSyncTelemetry,
  listStudentInboxMessages,
} from "@/lib/imap-reply-sync";
import { inferJobCategory } from "@/lib/rn-centers";
import {
  getUserSubscription,
  listUserInvoices,
  SUBSCRIPTION_PLANS,
  WORKING_PRO_PLANS,
} from "@/lib/subscriptions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

declare global {
  // eslint-disable-next-line no-var
  var __apcInitialJobsSynced: boolean | undefined;
  // eslint-disable-next-line no-var
  var __apcCoverLettersUpgradedV7: boolean | undefined;
}

function readExtraPersonaFields(db: ReturnType<typeof getDb>, userId: number) {
  let row: Record<string, unknown> | undefined;
  try {
    row = db
      .prepare(
        `SELECT resume_text, candidate_track, cgpa, active_backlogs, academic_projects_json,
                internship_summary, years_of_experience, current_company, current_designation,
                current_ctc, notice_period
         FROM student_profiles
         WHERE user_id = ?`
      )
      .get(userId) as Record<string, unknown> | undefined;
  } catch {
    row = undefined;
  }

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

  // Ensure live jobs exist on cold local DB without blocking initial login/bootstrap render
  const totalLiveJobs = Number(
    (db.prepare("SELECT COUNT(*) as c FROM jobs").get() as { c: number } | undefined)?.c || 0
  );
  if (totalLiveJobs < 25 && !globalThis.__apcInitialJobsSynced) {
    globalThis.__apcInitialJobsSynced = true;
    syncOpenJobsFromApis().catch((err) =>
      console.warn("[Bootstrap] Background initial job sync failed:", err)
    );
  }

  if (!globalThis.__apcCoverLettersUpgradedV7) {
    globalThis.__apcCoverLettersUpgradedV7 = true;
    try {
      backfillStudentApplicationCoverLetters();
    } catch {
      // Non-fatal lazy backfill
    }
  }

  const profile = user.role === "student" ? getStudentProfileById(user.id) : null;

  // Purge any previously synced non-HR Gmail noise before loading Tracker & Inbox
  if (user.role === "student") {
    try {
      cleanupFalsePositiveGmailData(user.id);
    } catch {
      // Non-fatal cleanup
    }
  }

  // 1. Applications + Applied Lookup Maps + Counts
  const appRows =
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

  const appliedJobMap = new Map<number, string>();
  const sentHrMap = new Map<number, string>();
  if (user.role === "student") {
    for (const r of appRows) {
      if (r.job_id && !appliedJobMap.has(Number(r.job_id))) {
        appliedJobMap.set(Number(r.job_id), String(r.status));
      }
      if (r.hr_contact_id && !sentHrMap.has(Number(r.hr_contact_id))) {
        sentHrMap.set(Number(r.hr_contact_id), String(r.status));
      }
    }
  }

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

  const appCounts = {
    total: Number(countRow?.total || 0),
    submitted: Number(countRow?.submitted || 0),
    externalOpened: Number(countRow?.external_opened || 0),
    replied: Number(countRow?.replied || 0),
    interviews: Number(countRow?.interviews || 0),
    offers: Number(countRow?.offers || 0),
    queued: Number(countRow?.queued || 0),
  };

  const applications = appRows.map((r) => ({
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

  // 2. Jobs (scored & sorted identically to /api/jobs)
  const jobRows = db.prepare("SELECT * FROM jobs ORDER BY id DESC LIMIT 3000").all();
  const jobs = jobRows
    .map((r) => {
      const jobObj = {
        id: Number(r.id),
        external_id: String(r.external_id),
        source: String(r.source),
        title: String(r.title),
        company: String(r.company),
        location: String(r.location),
        remote: Boolean(r.remote),
        salary: String(r.salary),
        description: String(r.description),
        tags: safeJsonArray(r.tags_json),
        apply_url: String(r.apply_url),
        hr_email: String(r.hr_email || ""),
        posted_at: String(r.posted_at),
        application_status: appliedJobMap.get(Number(r.id)) || null,
      };
      const match = profile
        ? scoreJobForStudent(jobObj, profile)
        : { score: 75, matchedSkills: jobObj.tags.slice(0, 3), reasons: [] };
      return {
        ...jobObj,
        match_score: match.score,
        matched_skills: match.matchedSkills,
        match_reasons: match.reasons,
      };
    })
    .sort((a, b) => b.match_score - a.match_score || b.id - a.id);

  // 3. HR Contacts (scored & sorted identically to /api/hr-contacts)
  const hrRows = db.prepare("SELECT * FROM hr_contacts ORDER BY id ASC").all();
  const contacts = hrRows
    .map((r) => {
      const contact = {
        id: Number(r.id),
        company: String(r.company),
        company_type: String(r.company_type),
        location: String(r.location),
        primary_email: String(r.primary_email),
        other_emails: String(r.other_emails),
        careers_url: String(r.careers_url),
        email_type: String(r.email_type),
        notes: String(r.notes),
        source: String(r.source),
        source_file: String(r.source_file),
        application_status: sentHrMap.get(Number(r.id)) || null,
      };
      const match = profile
        ? scoreHrContactForStudent(contact, profile)
        : { score: 80, matchedSkills: [], suggestedRole: "Software Engineer" };
      return {
        ...contact,
        match_score: match.score,
        matched_skills: match.matchedSkills,
        suggested_role: match.suggestedRole,
      };
    })
    .sort((a, b) => b.match_score - a.match_score || a.id - b.id);

  // 4. Inbox Messages & Gmail Sync Telemetry
  const inboxMessages =
    user.role === "student" ? listStudentInboxMessages(user.id) : [];
  const gmailTelemetry =
    user.role === "student" ? getStudentGmailSyncTelemetry(user.id) : null;

  // 5. ATS Overview
  let atsOverview: Record<string, unknown> | null = null;
  if (user.role === "student") {
    try {
      const analysis = analyzeAtsForStudent(user.id);
      atsOverview = { ok: true, ...analysis };
    } catch {
      atsOverview = null;
    }
  }

  // 6. Subscription Payload (matching /api/subscription)
  const subscription = getUserSubscription(user.id);
  const invoices = listUserInvoices(user.id);
  const subscriptionPayload = {
    ok: true,
    candidateTrack: subscription.candidateTrack,
    subscription,
    plans: WORKING_PRO_PLANS,
    workingProPlans: WORKING_PRO_PLANS,
    studentPlan: SUBSCRIPTION_PLANS.student_full_access,
    allPlans: Object.values(SUBSCRIPTION_PLANS),
    invoices,
    paymentGateways: {
      upiReady: true,
      cardReady: true,
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID),
    },
  };

  // 7. Profile Payload (matching /api/student/profile)
  let profilePayload: Record<string, unknown> | null = null;
  if (profile) {
    const extra = readExtraPersonaFields(db, user.id);
    const enrichedProfile = {
      ...profile,
      ...extra,
    };
    const defaultRole =
      profile.target_roles[0] ||
      profile.linkedin_profile?.openToRoles?.[0] ||
      "Software Engineer";
    const generated = generateTailoredCoverLetter(
      enrichedProfile,
      {
        company: "Hiring Team",
        roleTitle: defaultRole,
        channel: "portal",
      },
      "executive"
    );
    profilePayload = {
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
    };
  }

  // 8. Worldwide Hackathons Hub Payload (dynamic import or direct table query)
  let hackathons: unknown[] = [];
  try {
    const { listHackathonsForUser } = await import("@/lib/hackathons-engine");
    hackathons = await listHackathonsForUser(user.id, { autoSyncIfEmpty: false });
  } catch {
    try {
      hackathons = db
        .prepare(
          "SELECT * FROM hackathons WHERE status != 'ended' ORDER BY featured DESC, registrations_count DESC LIMIT 120"
        )
        .all()
        .map((h: Record<string, unknown>) => ({
          ...h,
          themes: safeJsonArray(String(h.themes_json || "[]")),
          featured: Boolean(h.featured),
        }));
    } catch {
      hackathons = [];
    }
  }

  return NextResponse.json({
    ok: true,
    jobs,
    contacts,
    applications,
    appCounts,
    inboxMessages,
    gmailTelemetry,
    atsOverview,
    subscriptionPayload,
    profilePayload,
    hackathons,
  });
  } catch (err) {
    console.error("[API /api/student/bootstrap GET] Error:", err);
    return NextResponse.json({ error: "Failed to load portal bootstrap" }, { status: 500 });
  }
}
