import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import {
  getUserSubscription,
  isEligibleForStudentPassoutTrack,
  isValidCandidateTrack,
  listUserInvoices,
  setUserCandidateTrack,
  SUBSCRIPTION_PLANS,
  WORKING_PRO_PLANS,
} from "@/lib/subscriptions";
import { getUpiMerchantConfig } from "@/lib/upi-gateway";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const subscription = getUserSubscription(user.id);
    const invoices = listUserInvoices(user.id);

    const upiConfig = getUpiMerchantConfig();

    return NextResponse.json({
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
        upiQrGateway: true,
        merchantVpa: upiConfig.vpa,
        merchantName: upiConfig.merchantName,
        cardReady: true,
        razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID),
      },
    });
  } catch (err) {
    console.error("[API /api/subscription GET] Error:", err);
    return NextResponse.json({ error: "Failed to load subscription" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: { candidateTrack?: unknown; candidate_track?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  const rawTrack = body.candidateTrack ?? body.candidate_track;
  if (!isValidCandidateTrack(rawTrack)) {
    return NextResponse.json(
      { error: "Invalid candidateTrack. Expected 'student_passout' or 'working_professional'." },
      { status: 400 }
    );
  }

  if (rawTrack === "student_passout" && !isEligibleForStudentPassoutTrack(user.id)) {
    return NextResponse.json(
      {
        error:
          "Campus Student Mode (₹0 Full Access) requires a verified .edu / campus email or an Admin Cohort Grant.",
      },
      { status: 403 }
    );
  }

  const subscription = setUserCandidateTrack(user.id, rawTrack);
  await saveServerlessStateOverlay(user.id);

  return NextResponse.json({
    ok: true,
    candidateTrack: subscription.candidateTrack,
    subscription,
    message:
      rawTrack === "student_passout"
        ? "Switched to Graduating / Passout Student Mode — 100% Full Access (₹0) active!"
        : `Switched to Working Professional Mode (${subscription.plan.name}).`,
  });
  } catch (err) {
    console.error("[API /api/subscription PATCH] Error:", err);
    return NextResponse.json({ error: "Failed to update subscription track" }, { status: 500 });
  }
}
