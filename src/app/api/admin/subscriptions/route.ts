import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  activateSubscription,
  getAdminSubscriptionMetrics,
  isValidCandidateTrack,
  isValidPlanTier,
  setUserCandidateTrack,
  SUBSCRIPTION_PLANS,
  type CandidateTrack,
  type PlanTierId,
} from "@/lib/subscriptions";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "admin") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const metrics = getAdminSubscriptionMetrics();
    return NextResponse.json(metrics);
  } catch (err) {
    console.error("[API /api/admin/subscriptions GET] Error:", err);
    return NextResponse.json(
      { error: "Failed to load subscription metrics" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  let body: {
    userId?: number;
    center?: string;
    planId?: PlanTierId | string;
    candidateTrack?: CandidateTrack | string;
    promoCode?: string;
  } = {};

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  // Optional direct track switch by Admin for a single user
  if (body.userId && isValidCandidateTrack(body.candidateTrack) && !body.planId) {
    const targetUserId = Number(body.userId);
    const db = getDb();
    const targetUser = db
      .prepare("SELECT id FROM users WHERE id = ?")
      .get(targetUserId) as { id: number } | undefined;
    if (!targetUser) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }
    const subscription = setUserCandidateTrack(targetUserId, body.candidateTrack);
    return NextResponse.json({
      ok: true,
      updatedCount: 1,
      userId: targetUserId,
      candidateTrack: subscription.candidateTrack,
      planId: subscription.planId,
      subscription,
      metrics: getAdminSubscriptionMetrics(),
      message: `Updated candidate track to ${body.candidateTrack} for user #${targetUserId}.`,
    });
  }

  if (!isValidPlanTier(body.planId)) {
    return NextResponse.json(
      {
        error:
          "Invalid planId. Choose one of: student_full_access, free_trial, starter_899, pro_1500, ultimate_2500.",
      },
      { status: 400 }
    );
  }

  const planId = body.planId;
  const plan = SUBSCRIPTION_PLANS[planId];
  const db = getDb();

  // Mode 1: Single candidate grant/upgrade
  if (typeof body.userId === "number" || (body.userId && Number(body.userId) > 0)) {
    const targetUserId = Number(body.userId);
    const student = db
      .prepare("SELECT id, full_name, email FROM users WHERE id = ?")
      .get(targetUserId) as { id: number; full_name: string; email: string } | undefined;

    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    const result = activateSubscription(targetUserId, planId, {
      paymentMethod: "Admin Cohort Grant",
      promoCode: body.promoCode || "APC350",
      grantedByAdmin: true,
    });

    return NextResponse.json({
      ok: true,
      updatedCount: 1,
      userId: targetUserId,
      planId,
      planName: plan.name,
      subscription: result.subscription,
      invoiceId: result.invoiceNo,
      metrics: getAdminSubscriptionMetrics(),
      message: `Activated ${plan.name} (${plan.badge}) for ${student.full_name} (${student.email}).`,
    });
  }

  // Mode 2: Entire RN Training Centre cohort (or all centres) 1-click grant/upgrade
  const center = (body.center || "").trim();
  if (!center) {
    return NextResponse.json(
      { error: "Provide either userId or center (e.g. 'Paderu' or 'all')." },
      { status: 400 }
    );
  }

  const targetStudents =
    center.toLowerCase() === "all"
      ? (db
          .prepare("SELECT id FROM users WHERE role = 'student' ORDER BY id ASC")
          .all() as { id: number }[])
      : (db
          .prepare(
            `SELECT id FROM users
             WHERE role = 'student'
               AND LOWER(TRIM(COALESCE(NULLIF(center, ''), 'Remote / Global'))) = LOWER(TRIM(?))
             ORDER BY id ASC`
          )
          .all(center) as { id: number }[]);

  let updatedCount = 0;
  for (const s of targetStudents) {
    activateSubscription(Number(s.id), planId, {
      paymentMethod: "Admin Cohort Grant",
      promoCode: body.promoCode || "APC350",
      grantedByAdmin: true,
      // Keep graduating students on student_passout when granting Working Pro cohort tiers unless explicitly granting student_full_access
      preserveCandidateTrack: planId !== "student_full_access",
    });
    updatedCount += 1;
  }

  const cohortLabel = center.toLowerCase() === "all" ? "all RN Centres" : `${center} Centre`;

  return NextResponse.json({
    ok: true,
    updatedCount,
    center,
    planId,
    planName: plan.name,
    metrics: getAdminSubscriptionMetrics(),
    message: `Activated ${plan.name} (${plan.badge}) for ${updatedCount} candidate(s) in ${cohortLabel}.`,
  });
  } catch (err) {
    console.error("[API /api/admin/subscriptions POST] Error:", err);
    return NextResponse.json(
      { error: "Failed to update subscription" },
      { status: 500 }
    );
  }
}
