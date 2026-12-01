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
}

export interface SendHrEmailResult {
  success: boolean;
  mode: "student_smtp" | "global_smtp" | "live_gmail_oauth" | "queued_no_smtp";
  messageId: string;
  info: string;
}

export function resolveSmtpConfig(studentSmtp?: Partial<SmtpConfig>): {
  config: SmtpConfig | null;
  source: "student_smtp" | "global_smtp" | "none";
} {
  if (studentSmtp?.host && studentSmtp?.user && studentSmtp?.pass) {
    return {
      source: "student_smtp",
      config: {
        host: studentSmtp.host,
        port: Number(studentSmtp.port || 587),
        user: studentSmtp.user,
        pass: studentSmtp.pass,
        fromName: studentSmtp.fromName,
      },
    };
  }

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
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

export async function sendHrEmail(input: SendHrEmailInput): Promise<SendHrEmailResult> {
  const { config, source } = resolveSmtpConfig(input.studentSmtp);

  if (!config || source === "none") {
    if (input.googleOAuthUserId) {
      try {
        const { sendEmailViaGmailRestApi } = await import("./google-oauth");
        const res = await sendEmailViaGmailRestApi(input.googleOAuthUserId, {
          to: input.to,
          subject: input.subject,
          body: input.body,
          replyTo: input.replyTo,
          fromName: input.studentName,
          attachment: input.resumeBuffer
            ? {
                filename: input.resumeFilename || "Candidate_Resume.pdf",
                content: input.resumeBuffer,
                contentType: input.resumeContentType || "application/pdf",
              }
            : undefined,
        });
        if (res && res.ok) {
          return {
            success: true,
            mode: "live_gmail_oauth",
            messageId: res.messageId || `gmail-rest-${Date.now()}`,
            info: `Delivered directly to ${input.to} via connected Google Gmail OAuth API.`,
          };
        }
      } catch {
        // Fall back to queued message
      }
    }

    return {
      success: false,
      mode: "queued_no_smtp",
      messageId: `draft-${Date.now()}`,
      info: "No email account connected yet. Connect your Gmail App Password or 1-Click Google OAuth to send real emails with your resume attached.",
    };
  }

  const normalizedPass = config.host.includes("gmail")
    ? config.pass.replace(/\s+/g, "")
    : config.pass.trim();

  const attachments: {
    filename: string;
    path?: string;
    content?: Buffer;
    contentType?: string;
  }[] = [];
  if (input.resumePath && fs.existsSync(input.resumePath)) {
    attachments.push({
      filename: input.resumeFilename || path.basename(input.resumePath),
      path: input.resumePath,
    });
  } else if (input.resumeBuffer && input.resumeBuffer.byteLength > 0) {
    attachments.push({
      filename: input.resumeFilename || "Candidate_Resume.pdf",
      content: input.resumeBuffer,
      contentType: input.resumeContentType || "application/pdf",
    });
  }

  const fromName = input.studentName || config.fromName || "Student Applicant";

  async function attemptSend(port: number) {
    const transporter = nodemailer.createTransport({
      host: config!.host.trim(),
      port,
      secure: port === 465,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
      auth: {
        user: config!.user.trim(),
        pass: normalizedPass,
      },
    });

    return transporter.sendMail({
      from: `"${fromName}" <${config!.user.trim()}>`,
      to: input.to,
      replyTo: input.replyTo || config!.user.trim(),
      subject: input.subject,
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
          ? `Delivered via ${config.user.trim()} with resume attached (${attachments[0].filename})`
          : `Delivered via ${config.user.trim()}`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "SMTP authentication error";
    const hint = /ETIMEDOUT|ECONNREFUSED/i.test(msg)
      ? "Your current Wi-Fi/ISP is blocking SMTP ports 587 & 465. Try switching Wi-Fi/mobile hotspot or deploying to Render/VPS."
      : "Check your Gmail App Password in Resume & Email settings.";
    return {
      success: false,
      mode: "queued_no_smtp",
      messageId: `err-${Date.now()}`,
      info: `Email delivery failed: ${msg}. ${hint}`,
    };
  }
}
