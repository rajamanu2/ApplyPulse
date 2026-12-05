import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { downgradeToWorkingProfessional } from "@/lib/track-enforcement";

export async function POST(request: Request) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Admin login required" }, { status: 403 });
  }

  let body: {
    userId?: number;
    action?: "lock_working_pro" | "whitelist_student";
    reason?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const userId = Number(body.userId || 0);
  if (!Number.isInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Valid userId is required" }, { status: 400 });
  }

  const db = getDb();
  const userRow = db
    .prepare("SELECT id, role FROM users WHERE id = ? LIMIT 1")
    .get(userId) as { id: number; role: string } | undefined;
  if (!userRow) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (body.action === "lock_working_pro") {
    const reason =
      String(body.reason || "").trim() ||
      `Confirmed working professional by admin (${admin.email})`;
    downgradeToWorkingProfessional(db, userId, reason, {
      type: "admin_confirmed_work_pro",
      reason,
    });
    return NextResponse.json({
      ok: true,
      userId,
      candidate_track: "working_professional",
      track_locked: true,
    });
  }

  if (body.action === "whitelist_student") {
    db.prepare(
      `UPDATE student_profiles
       SET candidate_track = 'student_passout',
           plan_tier = 'student_full_access',
           student_verification_status = 'verified',
           student_verified_via = 'admin_center',
           track_locked = 0,
           track_locked_reason = '',
           abuse_flag_count = 0,
           updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(userId);

    db.prepare(
      `INSERT INTO subscriptions
        (user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit, started_at, expires_at, auto_renew, payment_method, last_transaction_ref)
       VALUES (?, 'student_full_access', 'active', 0, -1, -1, datetime('now'), datetime('now', '+365 days'), 1, 'Admin Student Whitelist', 'ADMIN-VERIFIED-STUDENT')
       ON CONFLICT(user_id) DO UPDATE SET
         plan_id = 'student_full_access',
         status = 'active',
         price_inr = 0,
         job_apply_limit = -1,
         hr_outreach_limit = -1,
         updated_at = datetime('now')`
    ).run(userId);

    return NextResponse.json({
      ok: true,
      userId,
      candidate_track: "student_passout",
      student_verification_status: "verified",
      track_locked: false,
    });
  }

  return NextResponse.json(
    { error: "action must be 'lock_working_pro' or 'whitelist_student'" },
    { status: 400 }
  );
}
