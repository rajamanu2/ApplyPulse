import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getRealtimeStats } from "@/lib/realtime-bus";
import { getSchedulerTelemetry } from "@/lib/cron";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();

    const users = (
      db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number } | undefined
    )?.c ?? 0;

    const totalJobs = (
      db.prepare("SELECT COUNT(*) as c FROM jobs").get() as { c: number } | undefined
    )?.c ?? 0;

    const totalApplications = (
      db.prepare("SELECT COUNT(*) as c FROM applications").get() as { c: number } | undefined
    )?.c ?? 0;

    let activeSubscriptions = 0;
    try {
      activeSubscriptions =
        (
          db
            .prepare(
              `SELECT COUNT(*) as c
               FROM subscriptions
               WHERE status = 'active'
                 AND (expires_at IS NULL OR expires_at = '' OR expires_at >= datetime('now'))`
            )
            .get() as { c: number } | undefined
        )?.c ?? 0;
    } catch {
      activeSubscriptions = 0;
    }

    return NextResponse.json({
      status: "ok",
      mode: "realtime-wal",
      timestamp: new Date().toISOString(),
      users,
      totalJobs,
      totalApplications,
      activeSubscriptions,
      realtime: getRealtimeStats(),
      scheduler: getSchedulerTelemetry(),
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", message: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}
