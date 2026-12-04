import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  ensureHackathonsTables,
  syncGlobalHackathonsFromApis,
} from "@/lib/hackathons-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    ensureHackathonsTables();
    const db = getDb();

    let liveJobs = 0;
    try {
      const row = db.prepare("SELECT COUNT(*) as c FROM jobs").get() as { c: number } | undefined;
      liveJobs = row?.c || 0;
    } catch {
      liveJobs = 0;
    }

    let verifiedHrContacts = 0;
    try {
      const row = db.prepare("SELECT COUNT(*) as c FROM hr_contacts").get() as { c: number } | undefined;
      verifiedHrContacts = row?.c || 0;
    } catch {
      verifiedHrContacts = 0;
    }

    let activeJobSources = 0;
    try {
      const row = db.prepare("SELECT COUNT(DISTINCT source) as c FROM jobs").get() as { c: number } | undefined;
      activeJobSources = row?.c || 0;
    } catch {
      activeJobSources = 0;
    }

    let liveHackathons = 0;
    try {
      const row = db
        .prepare("SELECT COUNT(*) as c FROM hackathons WHERE status != 'ended'")
        .get() as { c: number } | undefined;
      liveHackathons = row?.c || 0;
    } catch {
      liveHackathons = 0;
    }

    // If hackathons count is 0 on cold boot, safely trigger syncGlobalHackathonsFromApis()
    if (liveHackathons === 0) {
      try {
        const syncResult = await syncGlobalHackathonsFromApis();
        liveHackathons = syncResult.totalActive || syncResult.syncedCount || 0;
      } catch {
        // graceful fallback
      }
    }

    return NextResponse.json({
      ok: true,
      liveJobs,
      liveHackathons,
      verifiedHrContacts,
      activeJobSources: Math.max(activeJobSources, 6),
    });
  } catch (error: any) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Failed to fetch public stats" },
      { status: 500 }
    );
  }
}
