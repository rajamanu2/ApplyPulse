import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  GLOBAL_HACKATHON_PLATFORMS,
  listHackathonsForUser,
  updateHackathonParticipationStatus,
} from "@/lib/hackathons-engine";

export async function GET() {
  try {
    const user = await getCurrentUser();
    const hackathons = await listHackathonsForUser(user ? user.id : null, {
      autoSyncIfEmpty: true,
    });

    return NextResponse.json({
      ok: true,
      hackathons,
      platforms: GLOBAL_HACKATHON_PLATFORMS,
      total: hackathons.length,
    });
  } catch (error: any) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Failed to fetch hackathons" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { hackathonId, participationStatus } = body;

    if (!hackathonId || !["saved", "registered", "none"].includes(participationStatus)) {
      return NextResponse.json(
        { ok: false, error: "Invalid hackathonId or participationStatus" },
        { status: 400 }
      );
    }

    const result = updateHackathonParticipationStatus(
      user.id,
      Number(hackathonId),
      participationStatus
    );

    return NextResponse.json({
      ok: true,
      hackathonId: Number(hackathonId),
      participationStatus: result.status,
    });
  } catch (error: any) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Failed to update hackathon status" },
      { status: 500 }
    );
  }
}
