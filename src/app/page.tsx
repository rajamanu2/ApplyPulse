import React from "react";
import { getCurrentUser } from "@/lib/auth";
import { getStudentProfileById } from "@/lib/job-engine";
import { isGlobalSmtpConfigured } from "@/lib/email-service";
import { ensureBackgroundScheduler } from "@/lib/cron";
import { HomeAppShell } from "@/components/HomeAppShell";
import type {
  SchedulerStatus,
  StudentProfile,
  UserInfo,
} from "@/components/StudentPortal";
import { buildFaqJsonLd, HOMEPAGE_FAQS } from "@/lib/seo-config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let user: UserInfo | null = null;
  let profile: StudentProfile | null = null;
  let globalSmtpConfigured = false;
  let scheduler: SchedulerStatus | null = null;

  try {
    scheduler = ensureBackgroundScheduler() as unknown as SchedulerStatus;
    globalSmtpConfigured = isGlobalSmtpConfigured();
    const sessionUser = await getCurrentUser();
    if (sessionUser) {
      user = sessionUser;
      if (sessionUser.role === "student") {
        profile = getStudentProfileById(sessionUser.id) as unknown as StudentProfile;
      }
    }
  } catch (err) {
    console.error("[HomePage SSR] Failed hydrating session:", err);
  }

  const faqJsonLd = buildFaqJsonLd(HOMEPAGE_FAQS);

  return (
    <>
      {!user && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}
      <HomeAppShell
        initialUser={user}
        initialProfile={profile}
        initialGlobalSmtpConfigured={globalSmtpConfigured}
        initialScheduler={scheduler}
      />
    </>
  );
}
