import { NextResponse } from "next/server";
import { ImapFlow } from "imapflow";
import { getCurrentUser } from "@/lib/auth";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import {
  extractImapErrorDetails,
  getStudentGmailSyncTelemetry,
  listStudentInboxMessages,
  syncGmailRepliesForStudent,
} from "@/lib/imap-reply-sync";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ ok: false, error: "Student login required" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      gmailAddress?: string;
      email?: string;
      appPassword?: string;
      password?: string;
      smtpHost?: string;
    };

    const gmailAddress = String(body?.gmailAddress || body?.email || "")
      .trim()
      .toLowerCase();
    const db = getDb();
    let cleanAppPassword = String(body?.appPassword || body?.password || "").replace(
      /[\s-]+/g,
      ""
    );
    if (!cleanAppPassword) {
      const savedRow = db
        .prepare("SELECT smtp_pass FROM student_profiles WHERE user_id = ? LIMIT 1")
        .get(user.id) as { smtp_pass?: string } | undefined;
      if (savedRow?.smtp_pass) {
        cleanAppPassword = decryptSecret(String(savedRow.smtp_pass)).replace(/[\s-]+/g, "");
      }
    }

    if (!gmailAddress || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gmailAddress)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Please enter a valid Gmail address (for example: yourname@gmail.com).",
        },
        { status: 400 }
      );
    }

    if (gmailAddress.endsWith("@apc.edu")) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Enter your personal or custom email address (not the demo student@apc.edu login) along with your 16-character Google App Password.",
        },
        { status: 400 }
      );
    }

    const isGmailDomain =
      gmailAddress.endsWith("@gmail.com") ||
      gmailAddress.endsWith("@googlemail.com") ||
      Boolean(body?.smtpHost && body.smtpHost.includes("gmail"));

    if (!cleanAppPassword || cleanAppPassword.length < 8) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Enter your 16-character Google App Password (or mail account password). Create a Google App Password in 15 seconds at myaccount.google.com/apppasswords.",
        },
        { status: 400 }
      );
    }

    const smtpHost = body?.smtpHost?.trim() || "smtp.gmail.com";
    const imapHost =
      isGmailDomain || smtpHost.includes("gmail")
        ? "imap.gmail.com"
        : smtpHost.replace(/^smtp\./i, "imap.");

    // 1. Verify live IMAP login against imap.gmail.com:993 before saving credentials
    const testClient = new ImapFlow({
      host: imapHost,
      port: 993,
      secure: true,
      auth: {
        user: gmailAddress,
        pass: cleanAppPassword,
      },
      connectionTimeout: 12000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      tls: { servername: imapHost, minVersion: "TLSv1.2" },
      logger: false,
    });
    testClient.on("error", () => {});

    try {
      await testClient.connect();
      let lock;
      try {
        lock = await testClient.getMailboxLock("INBOX");
      } catch {
        lock = await testClient.getMailboxLock("[Gmail]/All Mail");
      }
      lock.release();
      await testClient.logout();
    } catch (imapErr) {
      try {
        await testClient.logout();
      } catch {
        // ignore
      }
      const { friendlyError } = extractImapErrorDetails(imapErr, imapHost);
      return NextResponse.json({ ok: false, verified: false, error: friendlyError }, { status: 400 });
    }

    // 2. Encrypt & persist verified Gmail credentials + reset watermark for clean [Gmail]/All Mail scan
    const encryptedPass = encryptSecret(cleanAppPassword);

    db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(user.id);

    try {
      db.prepare(
        `UPDATE student_profiles
         SET smtp_host = ?,
             smtp_port = 587,
             smtp_user = ?,
             smtp_pass = ?,
             smtp_verified = 1,
             gmail_last_uid = 0,
             gmail_auth_failures = 0,
             gmail_scan_error = '',
             updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(smtpHost, gmailAddress, encryptedPass, user.id);
    } catch {
      db.prepare(
        `UPDATE student_profiles
         SET smtp_host = ?,
             smtp_port = 587,
             smtp_user = ?,
             smtp_pass = ?,
             smtp_verified = 1,
             updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(smtpHost, gmailAddress, encryptedPass, user.id);
    }

    // 3. Immediately perform a full 60-day scan across [Gmail]/All Mail matched to all 830+ applied jobs
    const syncResult = await syncGmailRepliesForStudent(user.id, {
      forceFullScan: true,
      strictLiveImap: true,
    });
    const messages = listStudentInboxMessages(user.id);
    const telemetry = getStudentGmailSyncTelemetry(user.id);
    await saveServerlessStateOverlay(user.id);

    return NextResponse.json({
      ok: true,
      verified: true,
      gmailAddress,
      syncResult,
      telemetry,
      messages,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to verify Gmail connection",
      },
      { status: 500 }
    );
  }
}
