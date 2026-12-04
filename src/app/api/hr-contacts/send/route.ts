import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  getStudentProfileById,
  scoreHrContactForStudent,
} from "@/lib/job-engine";
import { generateTailoredCoverLetter } from "@/lib/cover-letter-engine";
import { sendHrEmail } from "@/lib/email-service";
import { resolveRequiredResumeAttachment } from "@/lib/pdf-resume-builder";
import { checkQuotaForStudent, getUserSubscription } from "@/lib/subscriptions";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";

export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }
  if (user.role !== "student") {
    return NextResponse.json({ error: "Student access required" }, { status: 403 });
  }

  let body: {
    contactId?: number;
    contactIds?: number[];
    customSubject?: string;
    customBody?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  try {

    let contactIds: number[] = [];
    if (Array.isArray(body.contactIds) && body.contactIds.length > 0) {
      contactIds = Array.from(
        new Set(body.contactIds.map(Number).filter((id) => Number.isFinite(id) && id > 0))
      );
      if (contactIds.length === 0) {
        return NextResponse.json(
          { ok: false, error: "Valid contactId is required." },
          { status: 400 }
        );
      }
    } else if (body.contactId !== undefined && body.contactId !== null) {
      const numericId = Number(body.contactId);
      if (!Number.isFinite(numericId) || numericId <= 0) {
        return NextResponse.json(
          { ok: false, error: "Valid contactId is required." },
          { status: 400 }
        );
      }
      contactIds = [numericId];
    }

    if (contactIds.length === 0) {
      return NextResponse.json({ error: "contactId is required" }, { status: 400 });
    }

    const profile = getStudentProfileById(user.id, true);
    if (!profile) {
      return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
    }

    const resumeRes = resolveRequiredResumeAttachment(user.id, profile, user);
    if (!resumeRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          code: "RESUME_REQUIRED",
          error: resumeRes.error,
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const smtpReady = Boolean(profile.smtp_verified && profile.smtp_user && profile.smtp_pass);
    const oauthReady = Boolean(profile.google_gmail_connected);
    if (!smtpReady && !oauthReady) {
      if (profile.has_smtp_pass && !profile.smtp_pass) {
        db.prepare("UPDATE student_profiles SET smtp_verified = 0 WHERE user_id = ?").run(user.id);
        return NextResponse.json(
          {
            ok: false,
            code: "EMAIL_NOT_CONNECTED",
            requiresGmailConnect: true,
            error:
              "Your saved Gmail App Password could not be decrypted. Please re-enter and verify your 16-char Gmail App Password in Settings.",
          },
          { status: 400 }
        );
      }
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_NOT_CONNECTED",
          requiresGmailConnect: true,
          error:
            "No email account connected. Connect your Gmail via 1-Click Google OAuth or App Password before sending.",
        },
        { status: 400 }
      );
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

    const resolvedName = profile.linkedin_profile?.fullName?.trim() || profile.full_name;

    let sentCount = 0;
    let notFoundCount = 0;
    let lastMode = "";
    let lastInfo = "";
    const failures: Array<{
      contactId: number;
      company: string;
      email: string;
      error: string;
    }> = [];

    for (let idx = 0; idx < permittedIds.length; idx++) {
      if (idx > 0 && (smtpReady || oauthReady)) {
        // Polite 150ms pacing between real live sends so Gmail never flags rapid bursts
        await new Promise((resolve) => setTimeout(resolve, 150));
      }

      const cid = permittedIds[idx];
      const row = db.prepare("SELECT * FROM hr_contacts WHERE id = ?").get(cid);
      if (!row) {
        notFoundCount++;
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
        resumePath: resumeRes.source === "disk" ? resumeRes.path : undefined,
        resumeFilename: resumeRes.filename,
        resumeBuffer: resumeRes.bytes,
        resumeContentType: resumeRes.contentType,
        studentSmtp: smtpReady
          ? {
              host: profile.smtp_host,
              port: profile.smtp_port,
              user: profile.smtp_user,
              pass: profile.smtp_pass,
            }
          : undefined,
        googleOAuthUserId: oauthReady ? profile.user_id : undefined,
        requireAttachment: true,
      });

      if (!mailRes.success) {
        failures.push({
          contactId: contact.id,
          company: contact.company,
          email: contact.primary_email,
          error: mailRes.info,
        });
        continue;
      }

      const deliveryNote = mailRes.info;
      const emailMessageId = mailRes.messageId || "";

      const existingRow = db
        .prepare(
          "SELECT id, status, verified_submission FROM applications WHERE student_id = ? AND hr_contact_id = ? ORDER BY id DESC LIMIT 1"
        )
        .get(user.id, contact.id) as
        | { id?: number; status?: string; verified_submission?: number }
        | undefined;

      if (existingRow?.id) {
        const progressedStatuses = new Set(["replied", "interview", "offer", "placed"]);
        const isProgressedVerified =
          Number(existingRow.verified_submission || 0) === 1 &&
          typeof existingRow.status === "string" &&
          progressedStatuses.has(existingRow.status);
        const nextStatus = isProgressedVerified ? existingRow.status! : "applied";

        db.prepare(
          `UPDATE applications
           SET status = ?,
               verified_submission = 1,
               email_message_id = ?,
               cover_letter = ?,
               email_subject = ?,
               matched_skills_json = ?,
               delivery_note = ?,
               applied_at = CASE WHEN ? = 1 THEN applied_at ELSE datetime('now') END,
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          nextStatus,
          emailMessageId,
          emailBody,
          subject,
          JSON.stringify(alignedSkills),
          deliveryNote,
          isProgressedVerified ? 1 : 0,
          Number(existingRow.id)
        );
      } else {
        db.prepare(
          `INSERT INTO applications
            (student_id, job_id, hr_contact_id, company, role_title, channel, match_score, matched_skills_json, cover_letter, email_subject, status, verified_submission, email_message_id, apply_url, recipient_email, delivery_note)
           VALUES (?, NULL, ?, ?, ?, 'hr_email', ?, ?, ?, ?, 'applied', 1, ?, ?, ?, ?)`
        ).run(
          user.id,
          contact.id,
          contact.company,
          match.suggestedRole,
          match.score,
          JSON.stringify(alignedSkills),
          emailBody,
          subject,
          emailMessageId,
          contact.careers_url,
          contact.primary_email,
          deliveryNote
        );
      }

      sentCount++;
      lastMode = mailRes.mode;
      lastInfo = mailRes.info;
    }

    if (sentCount === 0) {
      if (failures.length === 0 && notFoundCount > 0) {
        return NextResponse.json(
          {
            ok: false,
            code: "NOT_FOUND",
            error: "No matching HR contacts found.",
            sentCount: 0,
            failures,
          },
          { status: 404 }
        );
      }
      const primaryError = failures[0]?.error || "Failed to send HR email.";
      return NextResponse.json(
        {
          ok: false,
          code: "SEND_FAILED",
          error: primaryError,
          sentCount: 0,
          failures,
        },
        { status: 502 }
      );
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
      failures,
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
