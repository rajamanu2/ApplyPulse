import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStudentProfileById } from "@/lib/job-engine";
import { isGlobalSmtpConfigured } from "@/lib/email-service";
import { ensureBackgroundScheduler } from "@/lib/cron";

export async function GET() {
  const scheduler = ensureBackgroundScheduler();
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
}
