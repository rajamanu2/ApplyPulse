import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isValidPlanTier } from "@/lib/subscriptions";
import { createUpiPaymentOrder } from "@/lib/upi-gateway";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required" },
      { status: 401 }
    );
  }

  let body: { planId?: unknown; promoCode?: string } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body" },
      { status: 400 }
    );
  }

  if (!isValidPlanTier(body.planId)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Invalid planId. Choose one of: starter_899, pro_1500, ultimate_2500.",
      },
      { status: 400 }
    );
  }

  try {
    const order = await createUpiPaymentOrder(
      user.id,
      body.planId,
      body.promoCode
    );
    return NextResponse.json({
      ok: true,
      order,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate UPI QR payment order.",
      },
      { status: 400 }
    );
  }
}
