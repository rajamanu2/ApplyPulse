import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { syncOpenJobsFromApis } from "@/lib/job-engine";

export const maxDuration = 60;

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
    if (!isAuthorizedCronWebhook(request)) {
      const user = await getCurrentUser();
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (user.role !== "admin") {
        return NextResponse.json({ error: "Admin access required" }, { status: 403 });
      }
    }

    const result = await syncOpenJobsFromApis();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[API /api/jobs/sync POST] Error:", err);
    return NextResponse.json({ ok: false, error: "Failed to sync jobs" }, { status: 500 });
  }
}
