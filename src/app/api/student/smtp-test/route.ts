import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getStudentProfileById } from "@/lib/job-engine";
import { generateTailoredCoverLetter } from "@/lib/cover-letter-engine";
import { sendHrEmail } from "@/lib/email-service";
import { resolveRequiredResumeAttachment } from "@/lib/pdf-resume-builder";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";

export const maxDuration = 60;

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "student") {
      return NextResponse.json({ error: "Student login required" }, { status: 401 });
    }

    const profile = getStudentProfileById(user.id, true);
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    if (!profile.smtp_user || !profile.smtp_pass) {
      return NextResponse.json(
        { error: "Please enter your Gmail address and 16-character Google App Password before testing SMTP." },
        { status: 400 }
      );
    }

    const resumeRes = resolveRequiredResumeAttachment(user.id, profile, user);

    const sampleRole = profile.target_roles?.[0] || profile.current_designation || "Software Engineer";
    const generated = generateTailoredCoverLetter(profile, {
      company: "ApplyPulse Partner Hiring Team",
      roleTitle: sampleRole,
      location: "India / Remote",
      channel: "hr_email",
    });

    const isGmailSmtp =
      (profile.smtp_host || "").toLowerCase().includes("gmail") ||
      profile.smtp_user.toLowerCase().endsWith("@gmail.com") ||
      profile.smtp_user.toLowerCase().endsWith("@googlemail.com");
    const cleanSmtpPass = isGmailSmtp
      ? profile.smtp_pass.replace(/[\s-]+/g, "")
      : profile.smtp_pass.trim();

    const res = await sendHrEmail({
      to: profile.smtp_user || profile.email,
      subject: `[Test Preview] ${generated.subject}`,
      body: generated.body,
      replyTo: profile.email,
      studentName: profile.linkedin_profile?.fullName?.trim() || profile.full_name,
      resumePath: resumeRes.ok && resumeRes.source === "disk" ? resumeRes.path : undefined,
      resumeFilename: resumeRes.ok ? resumeRes.filename : undefined,
      resumeBuffer: resumeRes.ok ? resumeRes.bytes : undefined,
      resumeContentType: resumeRes.ok ? resumeRes.contentType : undefined,
      studentSmtp: {
        host: profile.smtp_host,
        port: profile.smtp_port,
        user: profile.smtp_user,
        pass: cleanSmtpPass,
      },
      requireAttachment: false,
    });

    const db = getDb();
    if (!res.success) {
      if (res.smtpAuthFailed) {
        db.prepare("UPDATE student_profiles SET smtp_verified = 0 WHERE user_id = ?").run(user.id);
      }
      return NextResponse.json({ error: res.info }, { status: 400 });
    }

    db.prepare("UPDATE student_profiles SET smtp_verified = 1 WHERE user_id = ?").run(user.id);
    await saveServerlessStateOverlay(user.id);

    return NextResponse.json({ ok: true, info: res.info });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `SMTP Error: ${err.message}`
            : "Failed to connect to SMTP server. Check your email & App Password.",
      },
      { status: 400 }
    );
  }
}
