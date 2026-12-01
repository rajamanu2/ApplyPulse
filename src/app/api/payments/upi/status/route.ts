import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import { getUserSubscription } from "@/lib/subscriptions";
import {
  getUpiOrderStatus,
  pollMerchantBankAlertsViaImap,
} from "@/lib/upi-gateway";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required" },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const orderId = (searchParams.get("orderId") || "").trim();
  const shouldPoll = searchParams.get("poll") === "1";

  if (!orderId) {
    return NextResponse.json(
      { ok: false, error: "Missing orderId query parameter" },
      { status: 400 }
    );
  }

  let status = getUpiOrderStatus(user.id, orderId);
  if (!status) {
    return NextResponse.json(
      { ok: false, error: "UPI payment order not found" },
      { status: 404 }
    );
  }

  // Real-time IMAP bank email alert check when order is pending and modal is polling
  let imapPoll: {
    configured: boolean;
    checkedCount: number;
    matchedCount: number;
  } | null = null;

  if (shouldPoll && status.status === "pending") {
    imapPoll = await pollMerchantBankAlertsViaImap();
    if (imapPoll.matchedCount > 0) {
      status = getUpiOrderStatus(user.id, orderId) || status;
      if (status.status === "verified") {
        await saveServerlessStateOverlay(user.id);
      }
    }
  }

  const subscription =
    status.status === "verified" ? getUserSubscription(user.id) : undefined;

  return NextResponse.json({
    ok: true,
    order: status,
    subscription,
    imapPoll,
  });
}
