import { NextResponse } from "next/server";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import {
  getUpiWebhookSecret,
  processIncomingBankAlert,
} from "@/lib/upi-gateway";

export const dynamic = "force-dynamic";

/**
 * Real-Time Bank SMS / PhonePe Notification Webhook (AuraPay / UPILerify Architecture)
 * Point MacroDroid, Tasker, or any Android SMS/Notification Forwarder to:
 *   POST /api/payments/upi/webhook
 *   Header: x-upi-webhook-secret: <UPI_WEBHOOK_SECRET>
 *   Body: { "text": "Rs.899.01 credited to HDFC Bank A/c **3078 via UPI Ref 432819402815" }
 */
export async function POST(request: Request) {
  const expectedSecret = getUpiWebhookSecret();
  const { searchParams } = new URL(request.url);

  let body: {
    text?: string;
    message?: string;
    body?: string;
    notification?: string;
    amount?: number | string;
    utr?: string;
    payerUpiId?: string;
    source?: "sms_webhook" | "phonepe_notification" | string;
    secret?: string;
  } = {};

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const headerSecret =
    request.headers.get("x-upi-webhook-secret") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    "";
  const providedSecret = (
    headerSecret ||
    searchParams.get("secret") ||
    body.secret ||
    ""
  ).trim();

  if (!providedSecret || providedSecret !== expectedSecret) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized webhook secret" },
      { status: 401 }
    );
  }

  const rawText = String(
    body.text || body.message || body.body || body.notification || ""
  ).trim();
  const explicitAmount =
    body.amount !== undefined && body.amount !== ""
      ? Number(String(body.amount).replace(/,/g, ""))
      : undefined;

  if (!rawText && (!explicitAmount || !Number.isFinite(explicitAmount))) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Provide bank alert text (e.g. 'Rs.899.01 credited to HDFC Bank A/c **3078 via UPI Ref ...') or explicit amount.",
      },
      { status: 400 }
    );
  }

  const source =
    body.source === "phonepe_notification"
      ? "phonepe_notification"
      : "sms_webhook";

  const result = processIncomingBankAlert({
    rawText,
    source,
    explicitAmountInr:
      explicitAmount && Number.isFinite(explicitAmount)
        ? explicitAmount
        : undefined,
    explicitUtrNumber: body.utr ? String(body.utr) : undefined,
    explicitPayerUpiId: body.payerUpiId ? String(body.payerUpiId) : undefined,
  });

  if (result.matched && result.userId) {
    try {
      await saveServerlessStateOverlay(result.userId);
    } catch {
      // Non-fatal overlay sync
    }
  }

  return NextResponse.json({
    ok: true,
    ...result,
  });
}
