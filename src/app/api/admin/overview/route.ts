import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, SUBMITTED_STATUSES_SET, verifiedSubmittedSql } from "@/lib/db";
import { safeJsonArray } from "@/lib/job-engine";
import { inferJobCategory, RN_CENTERS } from "@/lib/rn-centers";
import {
  ensureLinkedInProfileSync,
  parseStoredLinkedInProfile,
  type LinkedInProfileRecord,
} from "@/lib/linkedin-profile";

function daysBetween(startIso: string, endIso: string): number | null {
  if (!startIso || !endIso) return null;
  const a = new Date(startIso.includes("T") ? startIso : `${startIso}Z`).getTime();
  const b = new Date(endIso.includes("T") ? endIso : `${endIso}Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return Math.max(0.1, (b - a) / (1000 * 60 * 60 * 24));
}

function computeStudentAtsDiagnostics(input: {
  hasResume: boolean;
  skills: string[];
  linkedinConnected: boolean;
  linkedinUrl: string;
  headline: string;
  linkedinProfile: LinkedInProfileRecord;
  email: string;
  phone: string;
  autoApplyEnabled: boolean;
  targetRoles: string[];
}): { ats_score: number; ats_gaps: string[] } {
  let score = 0;
  const gaps: string[] = [];

  // 1. Uploaded Resume PDF (+22)
  if (input.hasResume) {
    score += 22;
  } else {
    gaps.push("Upload PDF");
  }

  // 2. 8+ Verified Skills (+22, scaled for fewer)
  const skillCount = input.skills.length;
  if (skillCount >= 8) {
    score += 22;
  } else {
    score += Math.round((skillCount / 8) * 22);
    gaps.push("Add Skills");
  }

  // 3. LinkedIn Connected & Headline (+16)
  const hasLinkedIn = Boolean(input.linkedinConnected || input.linkedinUrl.trim());
  const hasHeadline = input.headline.trim().length >= 8;
  if (hasLinkedIn) {
    score += 10;
  } else {
    gaps.push("Link LinkedIn");
  }
  if (hasHeadline) {
    score += 6;
  } else {
    gaps.push("Add Headline");
  }

  // 4. Work Experience entries in linkedin_profile (+15)
  const expEntries = Array.isArray(input.linkedinProfile.experience)
    ? input.linkedinProfile.experience
    : [];
  const hasRealExp = expEntries.some(
    (e) => e.duration && e.duration.toLowerCase() !== "active cohort"
  );
  if (hasRealExp || expEntries.length >= 2) {
    score += 15;
  } else if (expEntries.length === 1) {
    score += 9;
    gaps.push("Add Experience");
  } else {
    gaps.push("Add Experience");
  }

  // 5. Verified Certifications in linkedin_profile (+10)
  const certEntries = Array.isArray(input.linkedinProfile.certifications)
    ? input.linkedinProfile.certifications
    : [];
  const hasExternalCert = certEntries.some(
    (c) => !/Training Centre|Verified Skill Credential/i.test(c.issuer || "")
  );
  if (certEntries.length >= 2 || (certEntries.length === 1 && hasExternalCert)) {
    score += 10;
  } else if (certEntries.length === 1) {
    score += 6;
    gaps.push("Add Certifications");
  } else {
    gaps.push("Add Certifications");
  }

  // 6. Phone + Email present (+10)
  const hasEmail = Boolean(input.email && input.email.includes("@"));
  const hasPhone = Boolean(input.phone && input.phone.replace(/\D/g, "").length >= 8);
  if (hasEmail) {
    score += 5;
  } else {
    gaps.push("Add Email");
  }
  if (hasPhone) {
    score += 5;
  } else {
    gaps.push("Add Phone");
  }

  // 7. Auto-Apply / Target Roles configured (+5)
  const hasTargetRoles = input.targetRoles.length > 0;
  if (input.autoApplyEnabled && hasTargetRoles) {
    score += 5;
  } else if (input.autoApplyEnabled || hasTargetRoles) {
    score += 3;
    if (!hasTargetRoles) gaps.push("Set Target Roles");
  } else {
    gaps.push("Set Target Roles");
  }

  return {
    ats_score: Math.max(0, Math.min(100, Math.round(score))),
    ats_gaps: gaps,
  };
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const centerFilter = (searchParams.get("center") || "all").trim();

  const db = getDb();

  const subByUser = new Map<
    number,
    { plan_id: string; status: string; price_inr: number; expires_at: string }
  >();
  let collectedRevenueInr = 0;
  let totalInvoices = 0;
  try {
    const subRows = db
      .prepare(
        `SELECT user_id, plan_id, status, price_inr, expires_at
         FROM subscriptions
         WHERE status = 'active' AND (expires_at IS NULL OR TRIM(expires_at) = '' OR datetime(expires_at) >= datetime('now'))`
      )
      .all() as {
      user_id: number;
      plan_id: string;
      status: string;
      price_inr: number;
      expires_at: string;
    }[];
    for (const sr of subRows) {
      subByUser.set(Number(sr.user_id), {
        plan_id: String(sr.plan_id || "free_trial"),
        status: String(sr.status || "active"),
        price_inr: Number(sr.price_inr || 0),
        expires_at: String(sr.expires_at || ""),
      });
    }
    const txSummary =
      centerFilter === "all"
        ? (db
            .prepare(
              `SELECT COALESCE(SUM(amount_inr), 0) as rev, COUNT(*) as txCount
               FROM payment_transactions
               WHERE status = 'paid'`
            )
            .get() as { rev: number; txCount: number } | undefined)
        : (db
            .prepare(
              `SELECT COALESCE(SUM(pt.amount_inr), 0) as rev, COUNT(*) as txCount
               FROM payment_transactions pt
               JOIN users u ON u.id = pt.user_id
               WHERE pt.status = 'paid'
                 AND LOWER(TRIM(COALESCE(NULLIF(u.center, ''), 'Remote / Global'))) = LOWER(TRIM(?))`
            )
            .get(centerFilter) as { rev: number; txCount: number } | undefined);
    collectedRevenueInr = Number(txSummary?.rev || 0);
    totalInvoices = Number(txSummary?.txCount || 0);
  } catch {
    // Graceful fallback before subscriptions migration runs
  }

  const personaByUser = new Map<
    number,
    {
      candidate_track: "student_passout" | "working_professional";
      years_of_experience: string;
      current_company: string;
      current_designation: string;
      cgpa: string;
      student_verification_status: string;
      track_locked: boolean;
      track_locked_reason: string;
      abuse_flag_count: number;
      abuse_flags_json: string;
    }
  >();
  try {
    const profRows = db
      .prepare(
        `SELECT user_id, candidate_track, experience_level, years_of_experience, current_company, current_designation, cgpa,
                student_verification_status, track_locked, track_locked_reason, abuse_flag_count, abuse_flags_json
         FROM student_profiles`
      )
      .all() as Record<string, unknown>[];
    for (const pr of profRows) {
      const uid = Number(pr.user_id);
      const rawTrack = String(pr.candidate_track || "").trim();
      const expLvl = String(pr.experience_level || "");
      const yrs = String(pr.years_of_experience || "");
      const resolvedTrack: "student_passout" | "working_professional" =
        rawTrack === "working_professional"
          ? "working_professional"
          : rawTrack === "student_passout"
            ? "student_passout"
            : /years?|senior|lead|principal|manager/i.test(`${expLvl} ${yrs}`)
              ? "working_professional"
              : "student_passout";
      personaByUser.set(uid, {
        candidate_track: resolvedTrack,
        years_of_experience: yrs,
        current_company: String(pr.current_company || ""),
        current_designation: String(pr.current_designation || ""),
        cgpa: String(pr.cgpa || ""),
        student_verification_status: String(pr.student_verification_status || "unverified"),
        track_locked: Boolean(pr.track_locked),
        track_locked_reason: String(pr.track_locked_reason || ""),
        abuse_flag_count: Number(pr.abuse_flag_count || 0),
        abuse_flags_json: String(pr.abuse_flags_json || "[]"),
      });
    }
  } catch {
    // Fallback before candidate_track migration runs
  }

  const interviewProgressByUser = new Map<
    number,
    { highest_unlocked_level: number; stages_cleared: number; best_score: number; pro_certified: boolean }
  >();
  try {
    const ivProgRows = db
      .prepare(
        `SELECT user_id,
                MAX(CASE WHEN unlocked = 1 THEN level ELSE 1 END) as highest_unlocked_level,
                SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) as stages_cleared,
                MAX(COALESCE(best_score, 0)) as best_score,
                MAX(CASE WHEN level = 6 AND completed = 1 THEN 1 ELSE 0 END) as pro_certified
         FROM interview_stage_progress
         GROUP BY user_id`
      )
      .all() as Record<string, unknown>[];
    for (const row of ivProgRows) {
      interviewProgressByUser.set(Number(row.user_id), {
        highest_unlocked_level: Math.max(1, Number(row.highest_unlocked_level || 1)),
        stages_cleared: Number(row.stages_cleared || 0),
        best_score: Number(row.best_score || 0),
        pro_certified: Number(row.pro_certified || 0) >= 1,
      });
    }
  } catch {
    // Fallback before interview_stage_progress table exists
  }

  const interviewSessionsByUser = new Map<
    number,
    { session_count: number; scored_count: number; score_sum: number }
  >();
  try {
    const ivSessRows = db
      .prepare(
        `SELECT user_id,
                COUNT(*) as session_count,
                SUM(CASE WHEN COALESCE(overall_score, 0) > 0 THEN 1 ELSE 0 END) as scored_count,
                SUM(CASE WHEN COALESCE(overall_score, 0) > 0 THEN overall_score ELSE 0 END) as score_sum
         FROM interview_sessions
         GROUP BY user_id`
      )
      .all() as Record<string, unknown>[];
    for (const row of ivSessRows) {
      interviewSessionsByUser.set(Number(row.user_id), {
        session_count: Number(row.session_count || 0),
        scored_count: Number(row.scored_count || 0),
        score_sum: Number(row.score_sum || 0),
      });
    }
  } catch {
    // Fallback before interview_sessions table exists
  }

  const allStudents = db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.phone, u.college_branch, u.graduation_year, u.center,
              u.linkedin_url, u.linkedin_connected, u.naukri_connected,
              p.headline, p.resume_filename, p.resume_path, p.skills_json, p.target_roles_json,
              p.auto_apply_enabled, p.daily_limit, p.smtp_verified, p.linkedin_profile_json,
              (SELECT COUNT(*) FROM applications a WHERE a.student_id = u.id) as total_apps,
              (SELECT COUNT(*) FROM applications a WHERE a.student_id = u.id AND ${verifiedSubmittedSql("a")}) as submitted_apps,
              (SELECT COUNT(*) FROM applications a WHERE a.student_id = u.id AND (a.hr_replied = 1 OR a.status IN ('replied', 'interview', 'offer', 'placed')) AND ${verifiedSubmittedSql("a")}) as replies,
              (SELECT COUNT(*) FROM applications a WHERE a.student_id = u.id AND (a.status IN ('interview', 'offer', 'placed') OR a.interview_round != '') AND ${verifiedSubmittedSql("a")}) as interviews,
              (SELECT COUNT(*) FROM applications a WHERE a.student_id = u.id AND a.status IN ('offer', 'placed') AND ${verifiedSubmittedSql("a")}) as offers
       FROM users u
       LEFT JOIN student_profiles p ON p.user_id = u.id
       WHERE u.role = 'student'
       ORDER BY u.id DESC`
    )
    .all()
    .map((r) => {
      const sid = Number(r.id);
      const parsedLi = parseStoredLinkedInProfile(r.linkedin_profile_json);
      const liProfile = parsedLi.synced ? parsedLi : ensureLinkedInProfileSync(sid);
      const email = String(r.email);
      const phone = String(r.phone || "");
      const linkedinUrl = liProfile.publicUrl || String(r.linkedin_url || "");
      const linkedinConnected = Boolean(r.linkedin_connected || liProfile.publicUrl);
      const headline = liProfile.headline || String(r.headline || "");
      const hasResume = Boolean(r.resume_path);
      const skills = liProfile.topSkills.length > 0 ? liProfile.topSkills : safeJsonArray(r.skills_json);
      const targetRoles = safeJsonArray(r.target_roles_json);
      const autoApplyEnabled = Boolean(r.auto_apply_enabled);

      const { ats_score, ats_gaps } = computeStudentAtsDiagnostics({
        hasResume,
        skills,
        linkedinConnected,
        linkedinUrl,
        headline,
        linkedinProfile: liProfile,
        email,
        phone,
        autoApplyEnabled,
        targetRoles,
      });

      const personaMeta = personaByUser.get(sid);
      const inferredWorkingPro =
        /years?|senior|lead/i.test(liProfile.totalExperience || "") &&
        email.trim().toLowerCase() !== "student@apc.edu";
      const candidateTrack: "student_passout" | "working_professional" =
        personaMeta?.candidate_track || (inferredWorkingPro ? "working_professional" : "student_passout");

      const storedSubPlan = subByUser.get(sid)?.plan_id || "";
      const resolvedPlanId =
        candidateTrack === "student_passout"
          ? "student_full_access"
          : storedSubPlan && storedSubPlan !== "student_full_access"
            ? storedSubPlan
            : "free_trial";

      const ivProg = interviewProgressByUser.get(sid);
      const ivSess = interviewSessionsByUser.get(sid);
      const ivAvg =
        ivSess && ivSess.scored_count > 0
          ? Math.round(ivSess.score_sum / ivSess.scored_count)
          : ivProg && ivProg.best_score > 0
            ? Math.round(ivProg.best_score)
            : null;

      return {
        id: sid,
        full_name: String(r.full_name),
        email,
        phone,
        college_branch: String(r.college_branch || ""),
        graduation_year: String(r.graduation_year || "2026"),
        center: String(r.center || "Remote / Global"),
        linkedin_url: linkedinUrl,
        linkedin_connected: linkedinConnected,
        naukri_connected: Boolean(r.naukri_connected),
        headline,
        resume_filename: String(r.resume_filename || ""),
        has_resume: hasResume,
        skills,
        target_roles: targetRoles,
        linkedin_profile: liProfile,
        auto_apply_enabled: autoApplyEnabled,
        daily_limit: Number(r.daily_limit || 100),
        smtp_verified: Boolean(r.smtp_verified),
        total_apps: Number(r.total_apps || 0),
        submitted_apps: Number(r.submitted_apps || 0),
        replies: Number(r.replies || 0),
        interviews: Number(r.interviews || 0),
        offers: Number(r.offers || 0),
        ats_score,
        ats_gaps,
        candidate_track: candidateTrack,
        years_of_experience: personaMeta?.years_of_experience || liProfile.totalExperience || "",
        current_company: personaMeta?.current_company || "",
        current_designation: personaMeta?.current_designation || "",
        cgpa: personaMeta?.cgpa || "",
        student_verification_status: personaMeta?.student_verification_status || "unverified",
        track_locked: Boolean(personaMeta?.track_locked),
        track_locked_reason: personaMeta?.track_locked_reason || "",
        abuse_flag_count: personaMeta?.abuse_flag_count || 0,
        abuse_flags_json: personaMeta?.abuse_flags_json || "[]",
        plan_id: resolvedPlanId,
        plan_expires_at: subByUser.get(sid)?.expires_at || "",
        interview_highest_level: ivProg?.highest_unlocked_level || 1,
        interview_stages_cleared: ivProg?.stages_cleared || 0,
        interview_sessions_count: ivSess?.session_count || 0,
        interview_avg_score: ivAvg,
        interview_pro_certified: Boolean(ivProg?.pro_certified),
      };
    });

  const allApps = db
    .prepare(
      `SELECT a.*, u.full_name as student_name, u.center as student_center, u.college_branch,
              p.resume_filename, p.resume_path
       FROM applications a
       JOIN users u ON u.id = a.student_id
       LEFT JOIN student_profiles p ON p.user_id = a.student_id
       ORDER BY a.id DESC`
    )
    .all()
    .map((r) => ({
      id: Number(r.id),
      student_id: Number(r.student_id),
      student_name: String(r.student_name),
      student_center: String(r.student_center || "Remote / Global"),
      college_branch: String(r.college_branch || ""),
      company: String(r.company),
      role_title: String(r.role_title),
      channel: String(r.channel),
      match_score: Number(r.match_score || 0),
      status: String(r.status),
      verified_submission: Boolean(r.verified_submission),
      email_message_id: String(r.email_message_id || ""),
      external_confirmed_at: String(r.external_confirmed_at || ""),
      opened_at: String(r.opened_at || ""),
      delivery_note: String(r.delivery_note || ""),
      hr_replied:
        Boolean(r.verified_submission) &&
        SUBMITTED_STATUSES_SET.has(String(r.status)) &&
        (Boolean(r.hr_replied) ||
          ["replied", "interview", "offer", "placed"].includes(String(r.status))),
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
      resume_filename: String(r.resume_filename || ""),
      has_resume: Boolean(r.resume_path),
    }));

  // Center-wise aggregation built dynamically from actual student and application centers
  const centerMap = new Map<
    string,
    {
      center: string;
      students: number;
      applications: number;
      replies: number;
      interviews: number;
      placed: number;
      placeDaysSum: number;
      placeDaysCount: number;
      atsScoreSum: number;
      atsReadyStudents: number;
    }
  >();

  const getOrCreateCenterEntry = (rawCenter: string) => {
    const c = (rawCenter || "").trim() || "Remote / Global";
    if (!centerMap.has(c)) {
      centerMap.set(c, {
        center: c,
        students: 0,
        applications: 0,
        replies: 0,
        interviews: 0,
        placed: 0,
        placeDaysSum: 0,
        placeDaysCount: 0,
        atsScoreSum: 0,
        atsReadyStudents: 0,
      });
    }
    return centerMap.get(c)!;
  };

  for (const s of allStudents) {
    const entry = getOrCreateCenterEntry(s.center);
    entry.students += 1;
    entry.atsScoreSum += s.ats_score;
    if (s.ats_score >= 80) {
      entry.atsReadyStudents += 1;
    }
  }

  const isVerifiedSubmittedApp = (a: (typeof allApps)[number]) =>
    a.verified_submission && SUBMITTED_STATUSES_SET.has(a.status);

  for (const a of allApps) {
    const entry = getOrCreateCenterEntry(a.student_center);
    if (isVerifiedSubmittedApp(a)) {
      entry.applications += 1;
      if (a.hr_replied) entry.replies += 1;
      if (["interview", "offer", "placed"].includes(a.status) || a.interview_round) {
        entry.interviews += 1;
      }
      if (a.status === "placed" || a.status === "offer") {
        entry.placed += 1;
        const d = daysBetween(a.applied_at, a.placed_at);
        if (d !== null) {
          entry.placeDaysSum += d;
          entry.placeDaysCount += 1;
        }
      }
    }
  }

  const centerStats = Array.from(centerMap.values())
    .map((c) => ({
      center: c.center,
      students: c.students,
      applications: c.applications,
      replies: c.replies,
      interviews: c.interviews,
      placed: c.placed,
      avgDaysToPlace:
        c.placeDaysCount > 0 ? Number((c.placeDaysSum / c.placeDaysCount).toFixed(1)) : null,
      avgAtsScore: c.students > 0 ? Math.round(c.atsScoreSum / c.students) : 0,
      atsReadyStudents: c.atsReadyStudents,
    }))
    .sort((a, b) => b.students - a.students);

  // Filtered view if a specific RN center is selected
  const students =
    centerFilter === "all"
      ? allStudents
      : allStudents.filter((s) => s.center.toLowerCase() === centerFilter.toLowerCase());

  const filteredApps =
    centerFilter === "all"
      ? allApps
      : allApps.filter((a) => a.student_center.toLowerCase() === centerFilter.toLowerCase());

  // Job Category / Type Breakdown
  const catMap = new Map<
    string,
    { category: string; applications: number; replies: number; interviews: number; placed: number }
  >();
  for (const a of filteredApps) {
    const cat = a.job_category;
    if (!catMap.has(cat)) {
      catMap.set(cat, { category: cat, applications: 0, replies: 0, interviews: 0, placed: 0 });
    }
    const entry = catMap.get(cat)!;
    if (isVerifiedSubmittedApp(a)) {
      entry.applications += 1;
      if (a.hr_replied) entry.replies += 1;
      if (["interview", "offer", "placed"].includes(a.status) || a.interview_round) {
        entry.interviews += 1;
      }
      if (a.status === "placed" || a.status === "offer") entry.placed += 1;
    }
  }
  const jobCategoryStats = Array.from(catMap.values()).sort(
    (a, b) => b.applications - a.applications
  );

  // Reply & Placement timing metrics
  const repliedApplications = filteredApps.filter(
    (a) => isVerifiedSubmittedApp(a) && a.hr_replied
  );
  const interviewApps = filteredApps.filter(
    (a) =>
      isVerifiedSubmittedApp(a) &&
      (["interview", "offer", "placed"].includes(a.status) || Boolean(a.interview_round))
  );
  const placedApps = filteredApps.filter(
    (a) => isVerifiedSubmittedApp(a) && (a.status === "placed" || a.status === "offer")
  );
  const placedStudentIds = new Set(placedApps.map((a) => a.student_id));

  const replyDays = repliedApplications
    .map((a) => daysBetween(a.applied_at, a.reply_received_at))
    .filter((d): d is number => d !== null);
  const placeDays = placedApps
    .map((a) => daysBetween(a.applied_at, a.placed_at))
    .filter((d): d is number => d !== null);

  const avgDaysToReply =
    replyDays.length > 0
      ? Number((replyDays.reduce((x, y) => x + y, 0) / replyDays.length).toFixed(1))
      : null;
  const avgDaysToPlacement =
    placeDays.length > 0
      ? Number((placeDays.reduce((x, y) => x + y, 0) / placeDays.length).toFixed(1))
      : null;

  const totalJobs = (db.prepare("SELECT COUNT(*) as c FROM jobs").get() as { c: number }).c;
  const campusJobsCount = (
    db.prepare("SELECT COUNT(*) as c FROM jobs WHERE source = 'campus_drive'").get() as { c: number }
  ).c;
  const totalHrContacts = (db.prepare("SELECT COUNT(*) as c FROM hr_contacts").get() as { c: number }).c;
  const recentRuns = db.prepare("SELECT * FROM scheduler_runs ORDER BY id DESC LIMIT 10").all();
  const recentInboxMessages =
    centerFilter === "all"
      ? db
          .prepare(
            `SELECT gm.id, gm.student_id, gm.from_name, gm.from_email, gm.subject, gm.snippet, gm.body_text,
                    gm.category, gm.company, gm.role_title, gm.meeting_link, gm.detected_date, gm.received_at,
                    u.full_name as student_name,
                    COALESCE(NULLIF(TRIM(u.center), ''), 'Remote / Global') as student_center
             FROM gmail_messages gm
             JOIN users u ON u.id = gm.student_id
             ORDER BY gm.received_at DESC, gm.id DESC
             LIMIT 40`
          )
          .all()
      : db
          .prepare(
            `SELECT gm.id, gm.student_id, gm.from_name, gm.from_email, gm.subject, gm.snippet, gm.body_text,
                    gm.category, gm.company, gm.role_title, gm.meeting_link, gm.detected_date, gm.received_at,
                    u.full_name as student_name,
                    COALESCE(NULLIF(TRIM(u.center), ''), 'Remote / Global') as student_center
             FROM gmail_messages gm
             JOIN users u ON u.id = gm.student_id
             WHERE LOWER(TRIM(COALESCE(NULLIF(u.center, ''), 'Remote / Global'))) = LOWER(TRIM(?))
             ORDER BY gm.received_at DESC, gm.id DESC
             LIMIT 40`
          )
          .all(centerFilter);

  const avgAtsScore =
    students.length > 0
      ? Math.round(students.reduce((sum, s) => sum + s.ats_score, 0) / students.length)
      : 0;
  const atsReadyStudents = students.filter((s) => s.ats_score >= 80).length;
  const submittedAppsCount = filteredApps.filter(
    (a) => a.verified_submission && SUBMITTED_STATUSES_SET.has(a.status)
  ).length;
  const allCentersSubmittedApps = allApps.filter(
    (a) => a.verified_submission && SUBMITTED_STATUSES_SET.has(a.status)
  ).length;
  const externalOpenedApps = filteredApps.filter(
    (a) => a.status === "external_opened"
  ).length;

  const PLAN_PRICES_INR: Record<string, number> = {
    student_full_access: 0,
    free_trial: 0,
    starter_899: 899,
    pro_1500: 1500,
    ultimate_2500: 2500,
  };
  const tierCounts = {
    student_full_access: 0,
    starter_899: 0,
    pro_1500: 0,
    ultimate_2500: 0,
    free_trial: 0,
  };
  let mrrInr = 0;
  for (const s of students) {
    const pid = s.plan_id;
    if (pid === "student_full_access") {
      tierCounts.student_full_access += 1;
    } else if (pid === "starter_899") {
      tierCounts.starter_899 += 1;
      mrrInr += PLAN_PRICES_INR.starter_899;
    } else if (pid === "pro_1500") {
      tierCounts.pro_1500 += 1;
      mrrInr += PLAN_PRICES_INR.pro_1500;
    } else if (pid === "ultimate_2500") {
      tierCounts.ultimate_2500 += 1;
      mrrInr += PLAN_PRICES_INR.ultimate_2500;
    } else {
      tierCounts.free_trial += 1;
    }
  }
  const paidSubscribers =
    tierCounts.starter_899 + tierCounts.pro_1500 + tierCounts.ultimate_2500;

  const passoutStudentsCount = students.filter(
    (s) => s.candidate_track === "student_passout"
  ).length;
  const workingProfessionalsCount = students.filter(
    (s) => s.candidate_track === "working_professional"
  ).length;

  const totalLiveInterviews = students.reduce(
    (sum, s) => sum + s.interview_sessions_count,
    0
  );
  const scoredInterviewStudents = students.filter((s) => s.interview_avg_score !== null);
  const avgInterviewScore =
    scoredInterviewStudents.length > 0
      ? Math.round(
          scoredInterviewStudents.reduce((sum, s) => sum + (s.interview_avg_score || 0), 0) /
            scoredInterviewStudents.length
        )
      : 0;
  const activeStageLearnersCount = students.filter(
    (s) =>
      s.interview_sessions_count > 0 ||
      s.interview_stages_cleared > 0 ||
      s.interview_highest_level > 1
  ).length;
  const totalStagesCleared = students.reduce(
    (sum, s) => sum + s.interview_stages_cleared,
    0
  );
  const level6ProCertifiedCount = students.filter((s) => s.interview_pro_certified).length;

  return NextResponse.json({
    metrics: {
      totalStudents: students.length,
      passoutStudentsCount,
      workingProfessionalsCount,
      activeCenters: centerStats.length,
      activeAutoApplyStudents: students.filter((s) => s.auto_apply_enabled).length,
      totalJobs,
      campusJobsCount,
      totalHrContacts,
      totalApps: filteredApps.length,
      submittedApps: submittedAppsCount,
      externalOpenedApps,
      allCentersTotalApps: allApps.length,
      allCentersSubmittedApps,
      totalReplies: repliedApplications.length,
      totalInterviews: interviewApps.length,
      totalPlacedStudents: placedStudentIds.size,
      replyRatePct:
        filteredApps.length > 0
          ? Math.round((repliedApplications.length / filteredApps.length) * 100)
          : 0,
      placementRatePct:
        students.length > 0 ? Math.round((placedStudentIds.size / students.length) * 100) : 0,
      avgDaysToReply,
      avgDaysToPlacement,
      avgAtsScore,
      atsReadyStudents,
      totalLiveInterviews,
      avgInterviewScore,
      activeStageLearnersCount,
      totalStagesCleared,
      level6ProCertifiedCount,
    },
    subscriptionSummary: {
      mrrInr,
      collectedRevenueInr,
      totalInvoices,
      paidSubscribers,
      passoutStudentsFullAccess: passoutStudentsCount,
      workingProfessionalsCount,
      trialUsers: tierCounts.free_trial,
      tierCounts,
    },
    centerStats,
    jobCategoryStats,
    repliedApplications: repliedApplications.slice(0, 100),
    recentInboxMessages,
    students,
    recentRuns,
    recentApplications: filteredApps.slice(0, 200),
  });
  } catch (err) {
    console.error("[API /api/admin/overview GET] Error:", err);
    return NextResponse.json(
      { error: "Failed to load admin overview" },
      { status: 500 }
    );
  }
}
