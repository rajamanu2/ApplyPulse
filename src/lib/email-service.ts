import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromName?: string;
}

export interface SendHrEmailInput {
  to: string;
  subject: string;
  body: string;
  replyTo?: string;
  studentName: string;
  resumePath?: string;
  resumeFilename?: string;
  resumeBuffer?: Buffer;
  resumeContentType?: string;
  studentSmtp?: Partial<SmtpConfig>;
  googleOAuthUserId?: number;
  requireAttachment?: boolean;
  allowGlobalFallback?: boolean;
}

export interface SendHrEmailResult {
  success: boolean;
  mode: "student_smtp" | "global_smtp" | "live_gmail_oauth" | "queued_no_smtp" | "attachment_missing";
  messageId: string;
  info: string;
  smtpAuthFailed?: boolean;
}

export function resolveSmtpConfig(
  studentSmtp?: Partial<SmtpConfig>,
  allowGlobalFallback = false
): {
  config: SmtpConfig | null;
  source: "student_smtp" | "global_smtp" | "none";
} {
  if (studentSmtp?.host && studentSmtp?.user && studentSmtp?.pass) {
    const isGmail =
      studentSmtp.host.toLowerCase().includes("gmail") ||
      studentSmtp.user.toLowerCase().endsWith("@gmail.com") ||
      studentSmtp.user.toLowerCase().endsWith("@googlemail.com");
    const rawPass = String(studentSmtp.pass);
    const normalizedPass = /^[•*\s]+$/.test(rawPass)
      ? ""
      : isGmail
        ? rawPass.replace(/[\s-]+/g, "")
        : rawPass.trim();
    if (normalizedPass) {
      return {
        source: "student_smtp",
        config: {
          host: studentSmtp.host,
          port: Number(studentSmtp.port || 587),
          user: studentSmtp.user.trim(),
          pass: normalizedPass,
          fromName: studentSmtp.fromName,
        },
      };
    }
  }

  if (
    allowGlobalFallback &&
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  ) {
    return {
      source: "global_smtp",
      config: {
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
        fromName: process.env.SMTP_FROM_NAME,
      },
    };
  }

  return { source: "none", config: null };
}

export function isGlobalSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

const SINGLE_EMAIL_RE = /^[^\s@,;:"'<>\\]+@[^\s@,;:"'<>\\]+\.[^\s@,;:"'<>\\]+$/;

export function sanitizeSingleEmail(raw?: string): string {
  if (!raw || /[\r\n]/.test(raw)) return "";
  const cleaned = raw.trim().replace(/^<+|>+$/g, "").trim();
  return SINGLE_EMAIL_RE.test(cleaned) ? cleaned : "";
}

export function sanitizeHeaderText(raw: string, fallback = ""): string {
  return (
    String(raw || "")
      .replace(/[\r\n]+/g, " ")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/g, "")
      .trim() || fallback
  );
}

export function sanitizeDisplayName(raw: string, fallback = "Student Applicant"): string {
  return (
    String(raw || "")
      .replace(/[\x00-\x1F\x7F"<>\\]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || fallback
  );
}

function sanitizeAttachmentFilename(raw: string): string {
  const base = path.basename(String(raw || ""));
  const cleaned = base.replace(/[\x00-\x1F\x7F"\\;/<>]+/g, "_").trim();
  return cleaned || "Candidate_Resume.pdf";
}

function sanitizeAttachmentContentType(raw?: string): string {
  const cleaned = String(raw || "")
    .split(/[\r\n]/)[0]
    .replace(/[\x00-\x1F\x7F"]+/g, "")
    .trim();
  if (/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+(?:\s*;\s*charset=[a-z0-9._-]+)?$/i.test(cleaned)) {
    return cleaned;
  }
  return "application/pdf";
}

export async function sendHrEmail(input: SendHrEmailInput): Promise<SendHrEmailResult> {
  // 1. Resolve & validate non-empty resume attachment BEFORE any transport attempt
  let resolvedAttachment:
    | { filename: string; content: Buffer; contentType: string }
    | undefined;

  if (
    input.resumeBuffer &&
    Buffer.isBuffer(input.resumeBuffer) &&
    input.resumeBuffer.byteLength > 0
  ) {
    resolvedAttachment = {
      filename: sanitizeAttachmentFilename(input.resumeFilename || "Candidate_Resume.pdf"),
      content: input.resumeBuffer,
      contentType: sanitizeAttachmentContentType(input.resumeContentType),
    };
  } else if (input.resumePath) {
    try {
      if (fs.existsSync(input.resumePath)) {
        const stat = fs.statSync(input.resumePath);
        if (stat.isFile() && stat.size > 0) {
          const fileBytes = fs.readFileSync(input.resumePath);
          if (fileBytes.byteLength > 0) {
            resolvedAttachment = {
              filename: sanitizeAttachmentFilename(
                input.resumeFilename || path.basename(input.resumePath)
              ),
              content: fileBytes,
              contentType: sanitizeAttachmentContentType(input.resumeContentType),
            };
          }
        }
      }
    } catch {
      // Unreadable path -> handled by attachment check below
    }
  }

  if (
    input.requireAttachment !== false &&
    (!resolvedAttachment || resolvedAttachment.content.byteLength === 0)
  ) {
    return {
      success: false,
      mode: "attachment_missing",
      messageId: `att-missing-${Date.now()}`,
      info: "Resume attachment is missing or unreadable. Upload your resume (PDF/DOCX) before sending.",
    };
  }

  const safeTo = sanitizeSingleEmail(input.to);
  if (!safeTo) {
    return {
      success: false,
      mode: "queued_no_smtp",
      messageId: `invalid-to-${Date.now()}`,
      info: "Invalid recipient email address.",
    };
  }

  const safeSubject = sanitizeHeaderText(input.subject || "");
  const safeReplyTo = input.replyTo ? sanitizeSingleEmail(input.replyTo) || undefined : undefined;
  const safeStudentName = sanitizeDisplayName(input.studentName || "");

  async function tryGoogleOAuthFallback(): Promise<SendHrEmailResult> {
    try {
      const { sendEmailViaGmailRestApi } = await import("./google-oauth");
      const res = await sendEmailViaGmailRestApi(input.googleOAuthUserId!, {
        to: safeTo,
        subject: safeSubject,
        body: input.body,
        replyTo: safeReplyTo,
        fromName: safeStudentName,
        attachment: resolvedAttachment,
        requireAttachment: input.requireAttachment,
      });
      if (res && res.ok) {
        return {
          success: true,
          mode: "live_gmail_oauth",
          messageId: res.messageId || `gmail-rest-${Date.now()}`,
          info: `Delivered directly to ${safeTo} via connected Google Gmail OAuth API.`,
        };
      }
      return {
        success: false,
        mode: "queued_no_smtp",
        messageId: `err-oauth-${Date.now()}`,
        info: res?.error || "Failed to send email via connected Google Gmail OAuth API.",
      };
    } catch (err) {
      return {
        success: false,
        mode: "queued_no_smtp",
        messageId: `err-oauth-${Date.now()}`,
        info:
          err instanceof Error
            ? err.message
            : "Failed to send email via connected Google Gmail OAuth API.",
      };
    }
  }

  // 2. Transport priority: valid studentSmtp -> googleOAuthUserId -> optional global_smtp
  const { config, source } = resolveSmtpConfig(
    input.studentSmtp,
    input.allowGlobalFallback === true
  );

  if (source !== "student_smtp" && input.googleOAuthUserId) {
    return tryGoogleOAuthFallback();
  }

  if (!config || source === "none") {
    return {
      success: false,
      mode: "queued_no_smtp",
      messageId: `draft-${Date.now()}`,
      info: "No email account connected yet. Connect your Gmail App Password or 1-Click Google OAuth to send real emails with your resume attached.",
    };
  }

  const safeFromUser = sanitizeSingleEmail(config.user);
  if (/[\r\n]/.test(config.user || "") || !safeFromUser) {
    return {
      success: false,
      mode: "queued_no_smtp",
      messageId: `invalid-from-${Date.now()}`,
      info: "Invalid sender SMTP email address.",
    };
  }

  const normalizedPass = config.host.includes("gmail")
    ? config.pass.replace(/[\s-]+/g, "")
    : config.pass.trim();

  const attachments: {
    filename: string;
    content: Buffer;
    contentType: string;
  }[] = resolvedAttachment ? [resolvedAttachment] : [];

  const safeFromName = sanitizeDisplayName(
    input.studentName || config.fromName || "Student Applicant"
  );
  const smtpReplyTo = input.replyTo ? safeReplyTo : safeFromUser;

  async function attemptSend(port: number) {
    const transporter = nodemailer.createTransport({
      host: config!.host.trim(),
      port,
      secure: port === 465,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
      auth: {
        user: safeFromUser,
        pass: normalizedPass,
      },
    });

    return transporter.sendMail({
      from: `"${safeFromName}" <${safeFromUser}>`,
      to: safeTo,
      replyTo: smtpReplyTo,
      subject: safeSubject,
      text: input.body,
      attachments,
    });
  }

  try {
    let sent;
    try {
      sent = await attemptSend(config.port);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : "";
      // Auto-fallback to port 465 (SSL) if ISP/college Wi-Fi blocks port 587
      if (config.port === 587 && /ETIMEDOUT|ECONNREFUSED|timeout/i.test(msg)) {
        sent = await attemptSend(465);
      } else {
        throw firstErr;
      }
    }

    return {
      success: true,
      mode: source,
      messageId: sent.messageId || `smtp-${Date.now()}`,
      info:
        attachments.length > 0
          ? `Delivered via ${safeFromUser} with resume attached (${attachments[0].filename})`
          : `Delivered via ${safeFromUser}`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "SMTP authentication error";
    const isSmtpAuthError =
      /535|5\.7\.8|BadCredentials|Invalid login|Username and Password not accepted|EAUTH/i.test(
        msg
      );
    if (source === "student_smtp" && isSmtpAuthError && input.googleOAuthUserId) {
      const oauthRes = await tryGoogleOAuthFallback();
      return { ...oauthRes, smtpAuthFailed: true };
    }
    const hint = /ETIMEDOUT|ECONNREFUSED/i.test(msg)
      ? "Your current Wi-Fi/ISP is blocking SMTP ports 587 & 465. Try switching Wi-Fi/mobile hotspot or deploying to Render/VPS."
      : "Check your Gmail App Password in Resume & Email settings.";
    return {
      success: false,
      mode: "queued_no_smtp",
      messageId: `err-${Date.now()}`,
      info: `Email delivery failed: ${msg}. ${hint}`,
      smtpAuthFailed: source === "student_smtp" && isSmtpAuthError,
    };
  }
}
