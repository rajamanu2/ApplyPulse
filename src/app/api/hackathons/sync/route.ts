import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  listHackathonsForUser,
  syncGlobalHackathonsFromApis,
} from "@/lib/hackathons-engine";

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const syncResult = await syncGlobalHackathonsFromApis();
    const hackathons = await listHackathonsForUser(user.id, { autoSyncIfEmpty: false });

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
