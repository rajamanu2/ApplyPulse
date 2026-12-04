import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import {
  activateSubscription,
  isEligibleForStudentPassoutTrack,
  isValidCandidateTrack,
  isValidPlanTier,
  setUserCandidateTrack,
  SUBSCRIPTION_PLANS,
} from "@/lib/subscriptions";

export async function POST(request: Request) {
  try {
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

    if (requestedTrack === "student_passout" && !isEligibleForStudentPassoutTrack(user.id)) {
      return NextResponse.json(
        {
          error:
            "Campus Student Mode (₹0 Full Access) requires a verified .edu / campus email or an Admin Cohort Grant.",
        },
        { status: 403 }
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

  if (body.planId === "student_full_access" && !isEligibleForStudentPassoutTrack(user.id)) {
    return NextResponse.json(
      {
        error:
          "Campus Student Mode (₹0 Full Access) requires a verified .edu / campus email or an Admin Cohort Grant.",
      },
      { status: 403 }
    );
  }

  const normalizedPromo = (body.promoCode || "").trim().toUpperCase();
  const freePromoCode = (process.env.PROMO_FREE_CODE || "").trim().toUpperCase();
  const isValidFreePromo = Boolean(freePromoCode && normalizedPromo === freePromoCode);
  const isValidDiscountPromo = normalizedPromo === "LAUNCH20";

  if (
    normalizedPromo &&
    !isValidFreePromo &&
    !isValidDiscountPromo &&
    normalizedPromo !== "STUDENT_FULL_ACCESS"
  ) {
    return NextResponse.json(
      {
        error: "Invalid or expired promo code.",
      },
      { status: 400 }
    );
  }

  const plan = SUBSCRIPTION_PLANS[body.planId];
  const expectedPayableInr =
    body.planId === "student_full_access" || body.planId === "free_trial" || isValidFreePromo
      ? 0
      : isValidDiscountPromo
        ? Math.max(0, plan.priceInr - Math.round(plan.priceInr * 0.2))
        : plan.priceInr;

  if (expectedPayableInr > 0) {
    return NextResponse.json(
      {
        error:
          "Unverified direct checkout is disabled for paid plans. Please complete payment using Verified UPI QR (/api/payments/upi/create-order).",
      },
      { status: 402 }
    );
  }

  const result = activateSubscription(user.id, body.planId, {
    paymentMethod: body.paymentMethod || "upi",
    upiId: body.upiId,
    promoCode: normalizedPromo,
    transactionRef: body.transactionRef,
  });

  await saveServerlessStateOverlay(user.id);

  const promoNote =
    isValidFreePromo && result.promoApplied === freePromoCode
      ? " (100% Scholarship waiver applied)"
      : result.promoApplied === "LAUNCH20"
      ? " (20% discount applied)"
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
  } catch (err) {
    console.error("[API /api/subscription/checkout POST] Error:", err);
    return NextResponse.json(
      { error: "Failed to process subscription checkout" },
      { status: 500 }
    );
  }
}
