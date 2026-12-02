import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { runAutoApplyWorkflow } from "@/lib/job-engine";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import {
  getSchedulerTelemetry,
  runScheduledHackathonSync,
  runScheduledJobSync,
  runScheduledMaintenanceCycle,
} from "@/lib/cron";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

declare global {
  // eslint-disable-next-line no-var
  var __apcSchedulerRunLocks: Set<string> | undefined;
}

function getRunLocks(): Set<string> {
  if (!globalThis.__apcSchedulerRunLocks) {
    globalThis.__apcSchedulerRunLocks = new Set<string>();
  }
  return globalThis.__apcSchedulerRunLocks;
}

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

  if (configuredSecret) {
    return Boolean(providedSecret && safeSecretEqual(providedSecret, configuredSecret));
  }

  // When CRON_SECRET is not configured, allow Vercel's internal cron header
  const vercelCronHeader = request.headers.get("x-vercel-cron");
  const userAgent = request.headers.get("user-agent") || "";
  return vercelCronHeader === "1" || userAgent.toLowerCase().includes("vercel-cron");
}

function parseBoolParam(value: string | null, defaultValue: boolean): boolean {
  if (value === null) return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (normalized === "0" || normalized === "false" || normalized === "no") return false;
  if (normalized === "1" || normalized === "true" || normalized === "yes") return true;
  return defaultValue;
}

/**
 * GET /api/scheduler/run
 * Scheduled webhook endpoint (Vercel Cron / external cron with CRON_SECRET, or authenticated admin).
 * Runs live job sync, hackathon sync, and Gmail reply sync with concurrency protection.
 */
export async function GET(request: Request) {
  try {
    const isWebhook = isAuthorizedCronWebhook(request);
    const user = isWebhook ? null : await getCurrentUser();

    if (!isWebhook && (!user || user.role !== "admin")) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const jobs = parseBoolParam(url.searchParams.get("jobs"), true);
    const hackathons = parseBoolParam(url.searchParams.get("hackathons"), true);
    const gmail = parseBoolParam(url.searchParams.get("gmail"), true);
    const onlyRealtimeTier = parseBoolParam(url.searchParams.get("onlyRealtimeTier"), false);

    const cycle = await runScheduledMaintenanceCycle({
      jobs,
      hackathons,
      gmail,
      onlyRealtimeTier,
      trigger: isWebhook ? "cron_webhook_get" : `admin_manual_get:${user?.email || "admin"}`,
    });

    return NextResponse.json({
      ...cycle,
      mode: "scheduled_sync",
      telemetry: getSchedulerTelemetry(),
    });
  } catch (err) {
    console.error("[API /api/scheduler/run GET] Error:", err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Scheduled sync failed",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/scheduler/run
 * Supports both:
 * 1) Scheduled webhook trigger (Authorization: Bearer <CRON_SECRET>) -> runs live jobs + hackathons + Gmail sync.
 * 2) Manual authenticated trigger (Student / Admin) -> runs auto-apply workflow (and optional syncs) with
 *    per-actor concurrency locking so overlapping requests never collide.
 */
export async function POST(request: Request) {
  let body: {
    mode?: "sync" | "auto_apply";
    source?: string;
    category?: string;
    syncFirst?: boolean;
    syncJobs?: boolean;
    syncHackathons?: boolean;
    syncGmail?: boolean;
    onlyRealtimeTier?: boolean;
  } = {};

  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object") {
      body = parsed as typeof body;
    }
  } catch {
    // Empty body is fine
  }

  // Path 1: Scheduled webhook trigger via CRON_SECRET / Vercel Cron
  if (isAuthorizedCronWebhook(request)) {
    try {
      const cycle = await runScheduledMaintenanceCycle({
        jobs: body.syncJobs ?? true,
        hackathons: body.syncHackathons ?? true,
        gmail: body.syncGmail ?? true,
        onlyRealtimeTier: body.onlyRealtimeTier ?? false,
        trigger: "cron_webhook_post",
      });
      return NextResponse.json({
        ...cycle,
        mode: "scheduled_sync",
        telemetry: getSchedulerTelemetry(),
      });
    } catch (err) {
      console.error("[API /api/scheduler/run POST webhook] Error:", err);
      return NextResponse.json(
        {
          ok: false,
          error: err instanceof Error ? err.message : "Scheduled sync failed",
        },
        { status: 500 }
      );
    }
  }

  // Path 2: Authenticated user (Student or Admin)
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  // Optional admin live sync mode via POST { mode: "sync" }
  if (body.mode === "sync") {
    if (user.role !== "admin") {
      return NextResponse.json({ ok: false, error: "Admin access required for full sync" }, { status: 403 });
    }
    try {
      const cycle = await runScheduledMaintenanceCycle({
        jobs: body.syncJobs ?? true,
        hackathons: body.syncHackathons ?? true,
        gmail: body.syncGmail ?? true,
        onlyRealtimeTier: body.onlyRealtimeTier ?? false,
        trigger: `admin_manual_post:${user.email}`,
      });
      return NextResponse.json({
        ...cycle,
        mode: "scheduled_sync",
        telemetry: getSchedulerTelemetry(),
      });
    } catch (err) {
      console.error("[API /api/scheduler/run POST sync] Error:", err);
      return NextResponse.json(
        {
          ok: false,
          error: err instanceof Error ? err.message : "Live sync failed",
        },
        { status: 500 }
      );
    }
  }

  // Prevent overlapping concurrent auto-apply runs for the same actor
  const lockKey = user.role === "admin" ? "auto_apply:admin" : `auto_apply:student:${user.id}`;
  const locks = getRunLocks();
  if (locks.has(lockKey)) {
    return NextResponse.json(
      {
        ok: false,
        inProgress: true,
        error: "An auto-apply run is already in progress. Please wait for it to finish.",
      },
      { status: 409 }
    );
  }

  locks.add(lockKey);
  try {
    const sourceFilter =
      typeof body.source === "string" && body.source.trim() ? body.source.trim() : "all";
    const categoryFilter =
      typeof body.category === "string" && body.category.trim() ? body.category.trim() : "all";
    const syncFirst = body.syncFirst === true;

    if (syncFirst) {
      await runScheduledJobSync();
    }
    if (body.syncHackathons === true) {
      await runScheduledHackathonSync();
    }

    const result = await runAutoApplyWorkflow(
      user.role === "admin" ? `admin:${user.email}` : `student:${user.email}`,
      user.role === "student" ? user.id : undefined,
      sourceFilter,
      categoryFilter
    );

    if (result.resumeMissing && result.hrEmailsSent === 0 && result.queueItemsAdded === 0) {
      return NextResponse.json(
        {
          ok: false,
          code: "RESUME_REQUIRED",
          ...result,
        },
        { status: 400 }
      );
    }

    if (user.role === "student") {
      await saveServerlessStateOverlay(user.id);
    }

    if (
      result.hrEmailsSent === 0 &&
      result.queueItemsAdded === 0 &&
      result.deliveryError &&
      !result.quotaReached &&
      !result.requiresGmailConnect
    ) {
      const status =
        /(?:Gmail REST API error|status|HTTP)\s*\(?(?:401|403)\b|(?:^|:\s+)535(?:[- ]\d|\s+(?:5\.\d\.\d\s+)?(?:auth|login|password|credentials))|\bEAUTH\b|Invalid login|Username and Password not accepted|No email account connected|EMAIL_NOT_CONNECTED|invalid_grant|OAuth.*expired|access token unavailable/i.test(
          result.deliveryError
        )
          ? 400
          : 502;
      return NextResponse.json(
        {
          ok: false,
          code: "SEND_FAILED",
          error: result.deliveryError,
          ...result,
        },
        { status }
      );
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[API /api/scheduler/run POST] Error:", err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Scheduler run failed",
      },
      { status: 500 }
    );
  } finally {
    locks.delete(lockKey);
  }
}
