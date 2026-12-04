import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  listHackathonsForUser,
  syncGlobalHackathonsFromApis,
} from "@/lib/hackathons-engine";

function safeSecretEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function isAuthorizedCronWebhook(request: Request): boolean {
  const configuredSecret = (process.env.CRON_SECRET || process.env.SCHEDULER_SECRET || "").trim();
  const authHeader = request.headers.get("authorization")?.trim() || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerSecret = request.headers.get("x-cron-secret")?.trim() || "";
  const providedSecret = bearerToken || headerSecret;

  if (!configuredSecret) {
    return false;
  }

  return Boolean(providedSecret && safeSecretEqual(providedSecret, configuredSecret));
}

export async function POST(request: Request) {
  try {
    const isWebhook = isAuthorizedCronWebhook(request);
    const user = isWebhook ? null : await getCurrentUser();
    if (!isWebhook) {
      if (!user) {
        return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
      }
      if (user.role !== "admin") {
        const limit = checkRateLimit(`hackathons-sync:${user.id}`, 3, 60_000);
        if (!limit.allowed) {
          return NextResponse.json(
            { ok: false, error: "Rate limit exceeded. Please wait a minute before syncing again." },
            { status: 429 }
          );
        }
      }
    }

    const syncResult = await syncGlobalHackathonsFromApis();
    const hackathons = await listHackathonsForUser(user?.id ?? null, { autoSyncIfEmpty: false });

    return NextResponse.json({
      ...syncResult,
      hackathons,
    });
  } catch (error: any) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Failed to sync global hackathons" },
      { status: 500 }
    );
  }
}
