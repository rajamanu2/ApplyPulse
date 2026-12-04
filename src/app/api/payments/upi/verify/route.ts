import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import { SUBSCRIPTION_PLANS } from "@/lib/subscriptions";
import { verifyUpiPaymentOrder } from "@/lib/upi-gateway";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required" },
      { status: 401 }
    );
  }

  let body: {
    orderId?: string;
    utrNumber?: string;
    payerUpiId?: string;
  } = {};

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body" },
      { status: 400 }
    );
  }

  const orderId = String(body.orderId || "").trim();
  const utrNumber = String(body.utrNumber || "").trim();
  if (!orderId || !utrNumber) {
    return NextResponse.json(
      { ok: false, error: "orderId and 12-digit utrNumber are required." },
      { status: 400 }
    );
  }

  try {
    const verified = verifyUpiPaymentOrder({
      userId: user.id,
      orderId,
      utrNumber,
      payerUpiId: body.payerUpiId ? String(body.payerUpiId) : undefined,
    });

    await saveServerlessStateOverlay(user.id);

    const { activation } = verified;
    const plan = SUBSCRIPTION_PLANS[activation.subscription.planId];

    return NextResponse.json({
      ok: true,
      orderId: verified.orderId,
      utrNumber: verified.utrNumber,
      merchantVpa: verified.merchantVpa,
      candidateTrack: activation.subscription.candidateTrack,
      subscription: activation.subscription,
      invoiceId: activation.invoiceNo,
      invoiceNo: activation.invoiceNo,
      invoice: activation.invoice,
      amountPaidInr: activation.amountPaidInr,
      discountInr: activation.discountInr,
      promoApplied: activation.promoApplied,
      transactionRef: activation.transactionRef,
      message: `${plan.name} activated via UPI QR (UTR ${verified.utrNumber})! GST Invoice ${activation.invoiceNo} generated.`,
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Unable to verify UPI UTR. Please check your 12-digit UTR number.";
    const status = /not found/i.test(msg)
      ? 404
      : /already verified|already activated|already used/i.test(msg)
        ? 409
        : 400;
    return NextResponse.json(
      {
        ok: false,
        error: msg,
      },
      { status }
    );
  }
}
