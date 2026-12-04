import fs from "node:fs";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { DATA_DIR, getDb } from "@/lib/db";
import { getRealtimeStats } from "@/lib/realtime-bus";
import { getSchedulerTelemetry } from "@/lib/cron";
import { getRemoteBackendConfig } from "@/lib/remote-vault";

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

    let isAdmin = false;
    try {
      const user = await getCurrentUser();
      isAdmin = user?.role === "admin";
    } catch {
      isAdmin = false;
    }

    if (!isAdmin) {
      return NextResponse.json({
        status: "ok",
        timestamp: new Date().toISOString(),
      });
    }

    let diskWritable = false;
    try {
      fs.accessSync(DATA_DIR, fs.constants.W_OK);
      diskWritable = true;
    } catch {
      diskWritable = false;
    }

    return NextResponse.json({
      status: "ok",
      mode: "realtime-wal",
      timestamp: new Date().toISOString(),
      authSecretConfigured: Boolean((process.env.AUTH_SECRET || "").trim()),
      diskWritable,
      remoteDbBackend: getRemoteBackendConfig().kind,
      users,
      totalJobs,
      totalApplications,
      activeSubscriptions,
      realtime: getRealtimeStats(),
      scheduler: getSchedulerTelemetry(),
    });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Health check failed" },
      { status: 500 }
    );
  }
}
