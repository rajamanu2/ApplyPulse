import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getStudentProfileById } from "@/lib/job-engine";
import { sendHrEmail } from "@/lib/email-service";
import { resolveCandidateResumeAttachment } from "@/lib/pdf-resume-builder";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";

export const maxDuration = 60;

export async function POST() {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }

  const profile = getStudentProfileById(user.id, true);
  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const resumeAttachment = resolveCandidateResumeAttachment(user.id, profile, user);

  try {
    const res = await sendHrEmail({
      to: profile.smtp_user || profile.email,
      subject: `Verified! Your ApplyPulse Auto-Apply Email is Ready (${profile.full_name})`,
      body: `Hi ${profile.full_name},\n\nThis is a real test email from your ApplyPulse Student Job Portal.\nYour email delivery is verified and ready to send real Direct HR applications with your resume attached.\n\nBest,\nApplyPulse`,
      replyTo: profile.email,
      studentName: profile.full_name,
      resumePath: profile.resume_path,
      resumeFilename: resumeAttachment.filename || profile.resume_filename,
      resumeBuffer: resumeAttachment.bytes,
      resumeContentType: resumeAttachment.contentType,
      studentSmtp: {
        host: profile.smtp_host,
        port: profile.smtp_port,
        user: profile.smtp_user,
        pass: profile.smtp_pass,
      },
      googleOAuthUserId: profile.google_gmail_connected ? user.id : undefined,
      requireAttachment: false,
    });

    if (!res.success) {
      return NextResponse.json({ error: res.info }, { status: 400 });
    }

    const db = getDb();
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
