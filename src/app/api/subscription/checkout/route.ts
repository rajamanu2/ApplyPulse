import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import {
  activateSubscription,
  isValidCandidateTrack,
  isValidPlanTier,
  setUserCandidateTrack,
  SUBSCRIPTION_PLANS,
} from "@/lib/subscriptions";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: {
    action?: string;
    candidateTrack?: unknown;
    candidate_track?: unknown;
    planId?: unknown;
    paymentMethod?: "upi" | "card" | "netbanking" | "razorpay" | string;
    upiId?: string;
    promoCode?: string;
    transactionRef?: string;
  } = {};

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  // Support 1-click Persona Track switching directly via POST /api/subscription/checkout
  const requestedTrack = body.candidateTrack ?? body.candidate_track;
  if (body.action === "switch_track" || (requestedTrack !== undefined && !body.planId)) {
    if (!isValidCandidateTrack(requestedTrack)) {
      return NextResponse.json(
        {
          error:
            "Invalid candidateTrack. Expected 'student_passout' or 'working_professional'.",
        },
        { status: 400 }
      );
    }

    const subscription = setUserCandidateTrack(user.id, requestedTrack);
    await saveServerlessStateOverlay(user.id);

    return NextResponse.json({
      ok: true,
      candidateTrack: subscription.candidateTrack,
      subscription,
      amountPaidInr: 0,
      message:
        requestedTrack === "student_passout"
          ? "Campus & Passout Student Mode activated — 100% Full Access (₹0) unlocked!"
          : `Switched to Working Professional Mode (${subscription.plan.name}).`,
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

  const normalizedPromo = (body.promoCode || "").trim().toUpperCase();
  if (
    normalizedPromo &&
    normalizedPromo !== "APC350" &&
    normalizedPromo !== "LAUNCH20" &&
    normalizedPromo !== "STUDENT_FULL_ACCESS"
  ) {
    return NextResponse.json(
      {
        error: `Invalid promo code "${normalizedPromo}". Valid codes: APC350 (Campus Scholarship) or LAUNCH20 (20% Off).`,
      },
      { status: 400 }
    );
  }

  const result = activateSubscription(user.id, body.planId, {
    paymentMethod: body.paymentMethod || "upi",
    upiId: body.upiId,
    promoCode: normalizedPromo,
    transactionRef: body.transactionRef,
  });

  await saveServerlessStateOverlay(user.id);

  const plan = SUBSCRIPTION_PLANS[body.planId];
  const promoNote =
    result.promoApplied === "APC350"
      ? " (100% Campus Cohort Scholarship applied)"
      : result.promoApplied === "LAUNCH20"
      ? " (20% LAUNCH20 discount applied)"
      : "";

  const validityLabel = body.planId === "student_full_access" ? "Full Academic Year" : "30 days";

  return NextResponse.json({
    ok: true,
    candidateTrack: result.subscription.candidateTrack,
    subscription: result.subscription,
    invoiceId: result.invoiceNo,
    invoiceNo: result.invoiceNo,
    invoice: result.invoice,
    amountPaidInr: result.amountPaidInr,
    discountInr: result.discountInr,
    promoApplied: result.promoApplied,
    transactionRef: result.transactionRef,
    message: `${plan.name} activated for ${validityLabel}${promoNote}! Invoice ${result.invoiceNo} generated.`,
  });
}
