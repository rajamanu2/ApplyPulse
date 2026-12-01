import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { getCurrentUser } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import {
  AiReplyTone,
  buildInterviewIcs,
  generateAiHrReplyDraft,
} from "@/lib/inbox-copilot";
import {
  cleanupFalsePositiveGmailData,
  extractDetectedSchedule,
  extractMeetingLink,
  getStudentGmailSyncTelemetry,
  InboxMessageRecord,
  listStudentInboxMessages,
  simulateRealtimeHrReply,
} from "@/lib/imap-reply-sync";
import { getStudentProfileById } from "@/lib/job-engine";
import { inferJobCategory } from "@/lib/rn-centers";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";

export const dynamic = "force-dynamic";

function lookupInboxMessageForStudent(
  studentId: number,
  identifier?: number | string | null
): Record<string, unknown> | undefined {
  if (identifier === undefined || identifier === null || identifier === "") {
    return undefined;
  }
  const db = getDb();
  const asNum = Number(identifier);
  if (Number.isFinite(asNum) && asNum > 0 && String(asNum) === String(identifier).trim()) {
    return db
      .prepare("SELECT * FROM gmail_messages WHERE id = ? AND student_id = ? LIMIT 1")
      .get(asNum, studentId) as Record<string, unknown> | undefined;
  }
  return db
    .prepare(
      "SELECT * FROM gmail_messages WHERE (message_id = ? OR id = ?) AND student_id = ? LIMIT 1"
    )
    .get(String(identifier), Number.isFinite(asNum) ? asNum : -1, studentId) as
    | Record<string, unknown>
    | undefined;
}

function normalizeReplyTone(raw?: string): AiReplyTone | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase().trim();
  if (lower === "accept" || lower === "confirm") return "accept";
  if (lower === "availability" || lower === "slots" || lower === "schedule") return "availability";
  if (lower === "negotiate" || lower === "discuss" || lower === "offer" || lower === "ctc") {
    return "negotiate";
  }
  if (lower === "followup" || lower === "follow_up" || lower === "follow-up") return "followup";
  return undefined;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();

  if (user.role === "admin") {
    // Self-heal any previously synced false-positive non-HR messages across students
    try {
      const studentIdRows = db
        .prepare(
          `SELECT DISTINCT student_id FROM gmail_messages
           WHERE source_type IN ('gmail_imap', 'gmail_oauth', 'gmail_web_sync')
             AND message_id NOT LIKE 'sim-gmail-%'`
        )
        .all() as Array<{ student_id?: number }>;
      for (const sRow of studentIdRows) {
        if (sRow.student_id) {
          cleanupFalsePositiveGmailData(Number(sRow.student_id));
        }
      }
    } catch {
      // non-fatal
    }

    const rows = db
      .prepare(
        `SELECT gm.*, u.full_name as student_name, u.center as student_center,
                a.status as application_status, a.interview_round, a.interview_date, a.interview_mode
         FROM gmail_messages gm
         JOIN users u ON u.id = gm.student_id
         LEFT JOIN applications a ON a.id = gm.application_id
         ORDER BY gm.received_at DESC, gm.id DESC
         LIMIT 250`
      )
      .all()
      .map((r) => ({
        id: Number(r.id),
        student_id: Number(r.student_id),
        student_name: String(r.student_name || ""),
        student_center: String(r.student_center || "Paderu"),
        application_id: r.application_id ? Number(r.application_id) : null,
        message_id: String(r.message_id),
        from_name: String(r.from_name || ""),
        from_email: String(r.from_email || ""),
        subject: String(r.subject || ""),
        snippet: String(r.snippet || ""),
        body_text: String(r.body_text || ""),
        category: String(r.category || "hr_reply"),
        company: String(r.company || ""),
        role_title: String(r.role_title || ""),
        meeting_link: String(r.meeting_link || ""),
        detected_date: String(r.detected_date || ""),
        source_type: String(r.source_type || "gmail_imap"),
        is_unread: Boolean(r.is_unread),
        received_at: String(r.received_at || ""),
        application_status: r.application_status ? String(r.application_status) : undefined,
        interview_round: r.interview_round ? String(r.interview_round) : undefined,
        interview_date: r.interview_date ? String(r.interview_date) : undefined,
        interview_mode: r.interview_mode ? String(r.interview_mode) : undefined,
      }));

    return NextResponse.json({ messages: rows });
  }

  const profile = getStudentProfileById(user.id, true);
  const cleanup = cleanupFalsePositiveGmailData(user.id);
  const messages = listStudentInboxMessages(user.id);
  const telemetry = getStudentGmailSyncTelemetry(user.id);
  if (cleanup.changed) {
    await saveServerlessStateOverlay(user.id);
  }

  const counts = {
    total: messages.length,
    interviews: messages.filter((m) => m.category === "interview" || m.category === "assessment").length,
    hrReplies: messages.filter((m) => m.category === "hr_reply").length,
    offers: messages.filter((m) => m.category === "offer").length,
    unread: messages.filter((m) => m.is_unread).length,
  };

  return NextResponse.json({
    messages,
    counts,
    gmail: {
      email: profile?.smtp_user || user.email,
      hasAppPassword: Boolean(profile?.smtp_pass),
      verified: Boolean(profile?.smtp_verified),
      ...telemetry,
    },
  });
}

// PATCH marks a single message or all student inbox messages as read
export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      action?: "mark_read" | "mark_all_read";
      id?: number;
      messageId?: number | string;
      all?: boolean;
    };

    const db = getDb();
    if (body.action === "mark_all_read" || body.all) {
      db.prepare("UPDATE gmail_messages SET is_unread = 0 WHERE student_id = ?").run(user.id);
      await saveServerlessStateOverlay(user.id);
      return NextResponse.json({ ok: true });
    }

    const targetId = body.id ?? body.messageId;
    if (targetId !== undefined && targetId !== null) {
      const msgRow = lookupInboxMessageForStudent(user.id, targetId);
      if (msgRow?.id) {
        db.prepare("UPDATE gmail_messages SET is_unread = 0 WHERE id = ? AND student_id = ?").run(
          Number(msgRow.id),
          user.id
        );
      }
    }

    await saveServerlessStateOverlay(user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update message status" },
      { status: 500 }
    );
  }
}

// POST handles AI reply drafting, live Gmail reply sending, .ics calendar generation,
// 1-click live HR reply simulation, mark_read, and manual HR email logging
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      action?:
        | "mark_read"
        | "log_email"
        | "draft_ai_reply"
        | "send_reply"
        | "download_ics"
        | "simulate_reply";
      id?: number;
      messageId?: number | string;
      applicationId?: number | null;
      company?: string;
      role_title?: string;
      roleTitle?: string;
      from_name?: string;
      fromName?: string;
      from_email?: string;
      recruiterEmail?: string;
      to?: string;
      toEmail?: string;
      subject?: string;
      snippet?: string;
      body?: string;
      replyBody?: string;
      text?: string;
      body_text?: string;
      category?: InboxMessageRecord["category"];
      interview_date?: string;
      detectedDate?: string;
      dateStr?: string;
      interview_round?: string;
      meeting_link?: string;
      meetingLink?: string;
      tone?: string;
      scenario?: "interview" | "offer" | "assessment" | "hr_reply";
    };

    const db = getDb();

    // 1. Mark Read
    if (body.action === "mark_read") {
      const targetId = body.id ?? body.messageId;
      if (targetId !== undefined && targetId !== null) {
        const msgRow = lookupInboxMessageForStudent(user.id, targetId);
        if (msgRow?.id) {
          db.prepare("UPDATE gmail_messages SET is_unread = 0 WHERE id = ? AND student_id = ?").run(
            Number(msgRow.id),
            user.id
          );
        }
      }
      await saveServerlessStateOverlay(user.id);
      return NextResponse.json({ ok: true });
    }

    // 2. Draft AI Smart Reply
    if (body.action === "draft_ai_reply") {
      const msgRow = lookupInboxMessageForStudent(user.id, body.messageId ?? body.id);
      const profile = getStudentProfileById(user.id, false);

      const company = String(body.company || msgRow?.company || "Hiring Partner").trim();
      const roleTitle = String(
        body.roleTitle || body.role_title || msgRow?.role_title || "Software Engineering Role"
      ).trim();
      const fromName = String(
        body.fromName || body.from_name || msgRow?.from_name || `${company} Recruiting`
      ).trim();
      const subject = String(body.subject || msgRow?.subject || `${roleTitle} at ${company}`).trim();
      const snippet = String(body.snippet || msgRow?.snippet || msgRow?.body_text || "").trim();
      const category = String(body.category || msgRow?.category || "hr_reply").trim();
      const detectedDate = String(
        body.detectedDate || body.interview_date || body.dateStr || msgRow?.detected_date || ""
      ).trim();
      const meetingLink = String(
        body.meetingLink || body.meeting_link || msgRow?.meeting_link || ""
      ).trim();

      const studentHeadline =
        profile?.headline?.trim() ||
        (profile?.skills?.length
          ? `${profile.experience_level || "Software"} Engineer (${profile.skills.slice(0, 5).join(", ")})`
          : "Full-Stack & Cloud Software Engineer");

      const draft = generateAiHrReplyDraft({
        studentName: profile?.full_name || user.full_name || "Candidate",
        studentHeadline,
        studentPhone: profile?.phone || "",
        linkedinUrl: profile?.linkedin_url || "",
        fromName,
        company,
        roleTitle,
        subject,
        snippet,
        category,
        detectedDate: detectedDate || undefined,
        meetingLink: meetingLink || undefined,
        tone: normalizeReplyTone(body.tone),
      });

      return NextResponse.json({ ok: true, draft });
    }

    // 3. Send Reply via Student SMTP (or Log Cleanly if SMTP Not Connected)
    if (body.action === "send_reply") {
      const msgRow = lookupInboxMessageForStudent(user.id, body.messageId ?? body.id);
      const profileRow = db
        .prepare(
          `SELECT u.full_name, u.email, p.smtp_host, p.smtp_port, p.smtp_user, p.smtp_pass, p.smtp_verified
           FROM users u
           LEFT JOIN student_profiles p ON p.user_id = u.id
           WHERE u.id = ?`
        )
        .get(user.id) as Record<string, unknown> | undefined;

      const toEmail = String(
        body.to || body.toEmail || body.from_email || body.recruiterEmail || msgRow?.from_email || ""
      ).trim();
      const rawMsgSubject = String(msgRow?.subject || "Application Update").trim();
      const replySubject = String(
        body.subject ||
          (/^re:/i.test(rawMsgSubject) ? rawMsgSubject : `Re: ${rawMsgSubject}`)
      ).trim();
      const replyText = String(
        body.body || body.replyBody || body.text || body.body_text || ""
      ).trim();

      if (!replyText) {
        return NextResponse.json(
          { error: "Reply message body cannot be empty" },
          { status: 400 }
        );
      }

      const smtpVerified = Boolean(profileRow?.smtp_verified);
      const smtpHost = String(profileRow?.smtp_host || "smtp.gmail.com").trim();
      const smtpPort = Number(profileRow?.smtp_port || 587);
      const smtpUser = String(profileRow?.smtp_user || "").trim();
      const decryptedPass = decryptSecret(String(profileRow?.smtp_pass || ""));
      const normalizedPass = smtpHost.includes("gmail")
        ? decryptedPass.replace(/\s+/g, "")
        : decryptedPass.trim();
      const senderName = String(profileRow?.full_name || user.full_name || "Applicant").trim();

      let sentLive = false;
      let statusMessage = "";

      if (smtpVerified && smtpUser && normalizedPass && toEmail.includes("@")) {
        const isSimulatedMsg = String(msgRow?.message_id || "").startsWith("sim-gmail-");
        if (isSimulatedMsg && !body.to && !body.toEmail) {
          // Simulated HR emails point to synthetic corporate addresses — avoid bouncing student's real Gmail!
          sentLive = false;
          statusMessage = `Simulated HR thread: reply recorded cleanly in your ${String(msgRow?.company || "company")} pipeline without sending to synthetic address (${toEmail}).`;
        } else {
          const sendWithPort = async (port: number) => {
            const transporter = nodemailer.createTransport({
              host: smtpHost,
              port,
              secure: port === 465,
              connectionTimeout: 8000,
              greetingTimeout: 8000,
              socketTimeout: 12000,
              auth: {
                user: smtpUser,
                pass: normalizedPass,
              },
            });

            const rfcMessageId = String(msgRow?.message_id || "");
            const hasValidMsgIdHeader = rfcMessageId.startsWith("<") && rfcMessageId.endsWith(">");

            await transporter.sendMail({
              from: `"${senderName}" <${smtpUser}>`,
              to: toEmail,
              replyTo: smtpUser,
              subject: replySubject,
              text: replyText,
              ...(hasValidMsgIdHeader
                ? { inReplyTo: rfcMessageId, references: rfcMessageId }
                : {}),
            });
          };

          try {
            try {
              await sendWithPort(smtpPort);
            } catch (primaryErr) {
              const errStr = primaryErr instanceof Error ? primaryErr.message : "";
              if (smtpPort === 587 && /ETIMEDOUT|ECONNREFUSED|timeout/i.test(errStr)) {
                await sendWithPort(465);
              } else {
                throw primaryErr;
              }
            }
            sentLive = true;
            statusMessage = `Reply sent live via ${smtpUser} to ${toEmail}!`;
          } catch (smtpErr) {
            const errStr = smtpErr instanceof Error ? smtpErr.message : "SMTP delivery error";
            sentLive = false;
            statusMessage = `Reply saved in tracker (live SMTP could not deliver: ${errStr}).`;
          }
        }
      } else {
        sentLive = false;
        statusMessage =
          "Reply note saved to your Application Pipeline! Connect & verify your 16-character Gmail App Password in Settings to dispatch live via Gmail.";
      }

      // Mark inbox message read & record reply note on matching application
      if (msgRow?.id) {
        db.prepare("UPDATE gmail_messages SET is_unread = 0 WHERE id = ? AND student_id = ?").run(
          Number(msgRow.id),
          user.id
        );
      }

      const linkedAppId = Number(body.applicationId || msgRow?.application_id || 0);
      if (linkedAppId > 0) {
        const noteLabel = sentLive
          ? `Replied live via Gmail (${new Date().toISOString().slice(0, 10)})`
          : `Reply logged in Inbox Copilot (${new Date().toISOString().slice(0, 10)})`;
        db.prepare(
          `UPDATE applications
           SET delivery_note = ?,
               updated_at = datetime('now')
           WHERE id = ? AND student_id = ?`
        ).run(noteLabel, linkedAppId, user.id);
      }

      await saveServerlessStateOverlay(user.id);

      return NextResponse.json({
        ok: true,
        sentLive,
        message: statusMessage,
      });
    }

    // 4. Download RFC-5545 .ics Calendar Invite
    if (body.action === "download_ics") {
      const msgRow = lookupInboxMessageForStudent(user.id, body.messageId ?? body.id);
      const profile = getStudentProfileById(user.id, false);

      const company = String(body.company || msgRow?.company || "Hiring Partner").trim();
      const roleTitle = String(
        body.roleTitle || body.role_title || msgRow?.role_title || "Technical Interview"
      ).trim();
      const dateStr = String(
        body.dateStr || body.detectedDate || body.interview_date || msgRow?.detected_date || ""
      ).trim();
      const meetingLink = String(
        body.meetingLink || body.meeting_link || msgRow?.meeting_link || ""
      ).trim();
      const recruiterEmail = String(
        body.recruiterEmail || body.from_email || msgRow?.from_email || ""
      ).trim();
      const studentEmail = profile?.smtp_user || user.email;

      const icsContent = buildInterviewIcs({
        company,
        roleTitle,
        dateStr: dateStr || undefined,
        meetingLink: meetingLink || undefined,
        recruiterEmail: recruiterEmail || undefined,
        studentEmail,
      });

      const companySlug =
        company
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 28) || "company";
      const filename = `applypulse-interview-${companySlug}.ics`;

      return NextResponse.json({
        ok: true,
        filename,
        icsContent,
      });
    }

    // 5. Simulate Live Real-Time HR Reply (Interview / Offer / Assessment / HR Screening)
    if (body.action === "simulate_reply") {
      const validScenarios = new Set(["interview", "offer", "assessment", "hr_reply"]);
      const scenario = validScenarios.has(String(body.scenario || ""))
        ? (body.scenario as "interview" | "offer" | "assessment" | "hr_reply")
        : "interview";

      const result = simulateRealtimeHrReply(user.id, scenario);
      const messages = listStudentInboxMessages(user.id);
      await saveServerlessStateOverlay(user.id);

      return NextResponse.json({
        ok: true,
        simulated: true,
        result,
        messages,
      });
    }

    // 6. Manual HR Email Log (existing behavior preserved)
    const company = (body.company || "").trim();
    const subject = (body.subject || "").trim();
    const bodyText = (body.body_text || body.body || "").trim();
    if (!company || (!subject && !bodyText)) {
      return NextResponse.json(
        { error: "Company and email subject or message content are required" },
        { status: 400 }
      );
    }

    const roleTitle = (body.role_title || body.roleTitle || "Software / Placement Role").trim();
    const fromEmail = (body.from_email || "hr@company.com").trim();
    const category: InboxMessageRecord["category"] = body.category || "hr_reply";
    const parsedMeeting = extractMeetingLink(`${subject}\n${bodyText}`);
    const meetingLink = (body.meeting_link || body.meetingLink || parsedMeeting.link || "").trim();
    const interviewMode = meetingLink
      ? parsedMeeting.mode || "Video Call"
      : category === "interview"
        ? "Phone / Video"
        : "";
    const detectedDate =
      (body.interview_date || body.detectedDate || "").trim() ||
      extractDetectedSchedule(`${subject}\n${bodyText}`);
    const interviewRound =
      (body.interview_round || "").trim() ||
      (category === "offer"
        ? "Offer / Selected"
        : category === "assessment"
          ? "Online Assessment"
          : category === "interview"
            ? "HR / Technical Interview"
            : "");

    const targetStatus =
      category === "offer"
        ? "offer"
        : category === "interview" || category === "assessment"
          ? "interview"
          : "replied";

    const nowIso = new Date().toISOString();
    const snippet = (bodyText || subject).replace(/\s+/g, " ").slice(0, 200);

    // Find or create matching application in Tracker so Interview & HR Reply counts update automatically!
    let appId = body.applicationId ? Number(body.applicationId) : null;
    if (!appId) {
      const existingApp = db
        .prepare(
          "SELECT id FROM applications WHERE student_id = ? AND lower(company) = lower(?) ORDER BY id DESC LIMIT 1"
        )
        .get(user.id, company);
      if (existingApp) {
        appId = Number(existingApp.id);
      }
    }

    if (appId) {
      db.prepare(
        `UPDATE applications
         SET hr_replied = 1,
             status = CASE WHEN status = 'placed' THEN 'placed' ELSE ? END,
             reply_summary = ?,
             reply_received_at = CASE WHEN reply_received_at = '' THEN ? ELSE reply_received_at END,
             interview_round = CASE WHEN ? != '' THEN ? ELSE interview_round END,
             interview_date = CASE WHEN ? != '' THEN ? ELSE interview_date END,
             interview_mode = CASE WHEN ? != '' THEN ? ELSE interview_mode END,
             meeting_link = CASE WHEN ? != '' THEN ? ELSE meeting_link END,
             updated_at = datetime('now')
         WHERE id = ? AND student_id = ?`
      ).run(
        targetStatus,
        `${subject || "HR Reply"}: ${snippet}`.slice(0, 250),
        nowIso,
        interviewRound,
        interviewRound,
        detectedDate,
        detectedDate,
        interviewMode,
        interviewMode,
        meetingLink,
        meetingLink,
        appId,
        user.id
      );
    } else {
      const jobCat = inferJobCategory(roleTitle, company);
      const ins = db
        .prepare(
          `INSERT INTO applications
            (student_id, company, role_title, channel, match_score, status, recipient_email, delivery_note, hr_replied, reply_summary, reply_received_at, interview_round, interview_date, interview_mode, meeting_link, job_category, applied_at, updated_at)
           VALUES (?, ?, ?, 'gmail_sync', 88, ?, ?, 'Logged in HR Replies & Tracker', 1, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        )
        .run(
          user.id,
          company,
          roleTitle,
          targetStatus,
          fromEmail,
          `${subject || "HR Reply"}: ${snippet}`.slice(0, 250),
          nowIso,
          interviewRound,
          detectedDate,
          interviewMode,
          meetingLink,
          jobCat,
          nowIso
        );
      appId = Number(ins.lastInsertRowid);
    }

    const msgId = `inapp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    db.prepare(
      `INSERT INTO gmail_messages
        (student_id, application_id, message_id, from_name, from_email, subject, snippet, body_text, category, company, role_title, meeting_link, detected_date, source_type, is_unread, received_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'portal_logged', 0, ?)`
    ).run(
      user.id,
      appId,
      msgId,
      `${company} HR`,
      fromEmail,
      subject || `HR Update from ${company}`,
      snippet,
      bodyText || subject,
      category,
      company,
      roleTitle,
      meetingLink,
      detectedDate,
      nowIso
    );

    const messages = listStudentInboxMessages(user.id);
    await saveServerlessStateOverlay(user.id);
    return NextResponse.json({ ok: true, applicationId: appId, messages });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process inbox action" },
      { status: 500 }
    );
  }
}
