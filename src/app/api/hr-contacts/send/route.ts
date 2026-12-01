import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  getStudentProfileById,
  scoreHrContactForStudent,
} from "@/lib/job-engine";
import { generateTailoredCoverLetter } from "@/lib/cover-letter-engine";
import { sendHrEmail } from "@/lib/email-service";
import { resolveCandidateResumeAttachment } from "@/lib/pdf-resume-builder";
import { checkQuotaForStudent, getUserSubscription } from "@/lib/subscriptions";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";

export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      contactId?: number;
      contactIds?: number[];
      customSubject?: string;
      customBody?: string;
    };

    const contactIds =
      Array.isArray(body.contactIds) && body.contactIds.length > 0
        ? body.contactIds.map(Number).filter((id) => Number.isFinite(id) && id > 0)
        : body.contactId
          ? [Number(body.contactId)]
          : [];

    if (contactIds.length === 0) {
      return NextResponse.json({ error: "contactId is required" }, { status: 400 });
    }

    const quota = checkQuotaForStudent(user.id, "hr", contactIds.length);
    if (!quota.isUnlimited && (quota.quotaReached || Number(quota.allowedCount || 0) <= 0)) {
      const fallbackMsg =
        quota.upgradeMessage ||
        "You've used all Direct HR outreach emails in your current monthly cycle. Upgrade to Pro (₹1,500/mo) or Ultimate (₹2,500/mo) for Unlimited HR Cold Outreach!";
      if (Number(quota.allowedCount || 0) <= 0) {
        return NextResponse.json(
          {
            error: fallbackMsg,
            quotaReached: true,
            suggestedUpgrade: quota.suggestedUpgrade ? String(quota.suggestedUpgrade) : "ultimate_2500",
            planId: quota.planId,
          },
          { status: 402 }
        );
      }
    }

    const permittedIds = quota.isUnlimited
      ? contactIds
      : contactIds.slice(0, Math.max(0, Number(quota.allowedCount || 0)));

    const profile = getStudentProfileById(user.id, true);
    if (!profile) {
      return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
    }

    const resumeAttachment = resolveCandidateResumeAttachment(user.id, profile, user);

    const db = getDb();
    const resolvedName = profile.linkedin_profile?.fullName?.trim() || profile.full_name;

    let sentCount = 0;
    let lastMode = "smtp";
    let lastInfo = "";
    const smtpReady = Boolean(profile.smtp_verified && profile.smtp_user && profile.smtp_pass);

    for (let idx = 0; idx < permittedIds.length; idx++) {
      if (idx > 0 && smtpReady && lastMode !== "portal_tracked") {
        // Polite 150ms pacing between real live SMTP sends so Gmail never flags rapid bursts
        await new Promise((resolve) => setTimeout(resolve, 150));
      }

      const cid = permittedIds[idx];
      const row = db.prepare("SELECT * FROM hr_contacts WHERE id = ?").get(cid);
      if (!row) {
        if (permittedIds.length === 1) {
          return NextResponse.json({ error: "HR contact not found" }, { status: 404 });
        }
        continue;
      }

      const contact = {
        id: Number(row.id),
        company: String(row.company),
        company_type: String(row.company_type),
        location: String(row.location),
        primary_email: String(row.primary_email),
        other_emails: String(row.other_emails),
        careers_url: String(row.careers_url),
        email_type: String(row.email_type),
        notes: String(row.notes),
        source: String(row.source),
        source_file: String(row.source_file),
      };

      const match = scoreHrContactForStudent(contact, profile);
      const generated = generateTailoredCoverLetter(profile, {
        company: contact.company,
        roleTitle: match.suggestedRole,
        companyType: contact.company_type,
        hrNotes: contact.notes,
        location: contact.location,
        channel: "hr_email",
      });

      const subject =
        body.customSubject && body.customSubject.trim()
          ? body.customSubject.trim()
          : generated.subject;
      const emailBody =
        body.customBody && body.customBody.trim() ? body.customBody.trim() : generated.body;
      const alignedSkills =
        generated.relevantTech.length > 0 ? generated.relevantTech : match.matchedSkills;

      const mailRes = await sendHrEmail({
        to: contact.primary_email,
        subject,
        body: emailBody,
        replyTo: profile.email,
        studentName: resolvedName,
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
      });

      const deliveryNote = mailRes.success
        ? mailRes.info
        : "Application & tailored Resume+LinkedIn cover letter logged in ApplyPulse (add 16-char Gmail App Password in HR Replies & Gmail anytime for live SMTP delivery)";
      const effectiveMode = mailRes.success ? mailRes.mode : "portal_tracked";
      const effectiveInfo = mailRes.success
        ? mailRes.info
        : "Tailored HR outreach logged & tracked in ApplyPulse (connect Gmail App Password anytime for live SMTP dispatch)";

      const existingRow = db
        .prepare("SELECT id FROM applications WHERE student_id = ? AND hr_contact_id = ?")
        .get(user.id, contact.id) as { id?: number } | undefined;

      if (existingRow?.id) {
        db.prepare(
          `UPDATE applications
           SET status = 'applied',
               cover_letter = ?,
               email_subject = ?,
               matched_skills_json = ?,
               delivery_note = ?,
               applied_at = datetime('now'),
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          emailBody,
          subject,
          JSON.stringify(alignedSkills),
          deliveryNote,
          Number(existingRow.id)
        );
      } else {
        db.prepare(
          `INSERT INTO applications
            (student_id, job_id, hr_contact_id, company, role_title, channel, match_score, matched_skills_json, cover_letter, email_subject, status, apply_url, recipient_email, delivery_note)
           VALUES (?, NULL, ?, ?, ?, 'hr_email', ?, ?, ?, ?, 'applied', ?, ?, ?)`
        ).run(
          user.id,
          contact.id,
          contact.company,
          match.suggestedRole,
          match.score,
          JSON.stringify(alignedSkills),
          emailBody,
          subject,
          contact.careers_url,
          contact.primary_email,
          deliveryNote
        );
      }

      sentCount++;
      lastMode = effectiveMode;
      lastInfo = effectiveInfo;
    }

    const partialQuotaReached = permittedIds.length < contactIds.length;
    const updatedSubscription = getUserSubscription(user.id);

    publishRealtimeEvent({
      type: "auto_apply_done",
      userId: user.id,
      data: {
        channel: "hr_email",
        sentCount,
        quotaReached: partialQuotaReached,
        planId: quota.planId,
      },
    });

    await saveServerlessStateOverlay(user.id);

    return NextResponse.json({
      ok: true,
      mode: lastMode,
      info: lastInfo,
      status: "applied",
      sentCount,
      quotaReached: partialQuotaReached,
      suggestedUpgrade: partialQuotaReached
        ? quota.suggestedUpgrade
          ? String(quota.suggestedUpgrade)
          : "ultimate_2500"
        : null,
      subscription: updatedSubscription,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send HR email" },
      { status: 500 }
    );
  }
}
