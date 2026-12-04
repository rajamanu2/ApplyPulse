import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStudentProfileById } from "@/lib/job-engine";
import { isGlobalSmtpConfigured } from "@/lib/email-service";
import { ensureBackgroundScheduler } from "@/lib/cron";

export async function GET() {
  try {
    let scheduler: ReturnType<typeof ensureBackgroundScheduler> | null = null;
    try {
      scheduler = ensureBackgroundScheduler();
    } catch {
      scheduler = null;
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({
        user: null,
        profile: null,
        globalSmtpConfigured: isGlobalSmtpConfigured(),
        scheduler,
      });
    }

    const profile = user.role === "student" ? getStudentProfileById(user.id) : null;
    return NextResponse.json({
      user,
      profile,
      globalSmtpConfigured: isGlobalSmtpConfigured(),
      scheduler,
    });
  } catch (err) {
    console.error("[Auth Me] Unhandled error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load session" },
      { status: 500 }
    );
  }
}
