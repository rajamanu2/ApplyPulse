import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getStudentGmailSyncTelemetry,
  ImportedGmailThreadItem,
  ingestImportedGmailThreads,
  listStudentInboxMessages,
  SyncGmailResult,
  syncGmailRepliesForStudent,
} from "@/lib/imap-reply-sync";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function parsePastedEmail(
  raw: string,
  senderHint?: string,
  subjectHint?: string
): {
  fromName: string;
  fromEmail: string;
  subject: string;
  bodyText: string;
} {
  const text = raw.trim();
  const lines = text.split(/\r?\n/).map((l) => l.trim());

  let fromName = "";
  let fromEmail = "";
  let subject = "";

  // 1. Try regex on lines for From: and Subject:
  for (const line of lines.slice(0, 15)) {
    if (!fromEmail || !fromName) {
      const fromMatch = line.match(/^from:\s*(.*)$/i);
      if (fromMatch) {
        const rawFrom = fromMatch[1].trim();
        const emailMatch =
          rawFrom.match(/<([^>]+@[^>]+)>/) ||
          rawFrom.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
        if (emailMatch) {
          fromEmail = emailMatch[1].toLowerCase().trim();
          fromName = rawFrom.replace(emailMatch[0], "").replace(/[<>"']/g, "").trim();
        } else {
          fromName = rawFrom;
        }
      }
    }

    if (!subject) {
      const subjMatch = line.match(/^subject:\s*(.*)$/i);
      if (subjMatch) {
        subject = subjMatch[1].trim().slice(0, 140);
      }
    }
  }

  // 2. Fallbacks for sender if not parsed from headers
  if (senderHint && senderHint.trim()) {
    const hint = senderHint.trim();
    const hintEmailMatch =
      hint.match(/<([^>]+@[^>]+)>/) ||
      hint.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (hintEmailMatch) {
      if (!fromEmail) fromEmail = hintEmailMatch[1].toLowerCase().trim();
      if (!fromName) fromName = hint.replace(hintEmailMatch[0], "").replace(/[<>"']/g, "").trim();
    } else {
      if (!fromName) fromName = hint;
    }
  }

  // 3. Fallbacks for subject if not parsed from headers
  if (!subject && subjectHint && subjectHint.trim()) {
    subject = subjectHint.trim().slice(0, 140);
  }

  if (!subject) {
    // Pick the first line that is not a header line, up to 110 chars
    const candidateLine = lines.find(
      (l) => l.length > 3 && !/^(from|to|cc|date|sent|subject|reply-to):/i.test(l)
    );
    subject = candidateLine ? candidateLine.slice(0, 110) : "Direct HR Email Update";
  }

  // 4. Fallback for email if still missing: check if there's any corporate email inside the whole text
  if (!fromEmail) {
    const anyEmail = text.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (anyEmail && !anyEmail[1].endsWith("@apc.edu")) {
      fromEmail = anyEmail[1].toLowerCase();
    }
  }

  if (!fromName) {
    fromName = fromEmail ? fromEmail.split("@")[0].replace(/[._-]/g, " ") : "Recruiting Team";
  }

  return {
    fromName,
    fromEmail,
    subject,
    bodyText: text,
  };
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }

  let forceFull = false;
  let importedEmails: ImportedGmailThreadItem[] | undefined;
  let rawEmailText: string | undefined;
  let senderHint: string | undefined;
  let subjectHint: string | undefined;

  try {
    const body = (await request.json()) as {
      forceFull?: boolean;
      forceFullScan?: boolean;
      importedEmails?: ImportedGmailThreadItem[];
      emails?: ImportedGmailThreadItem[];
      rawEmailText?: string;
      emailText?: string;
      senderHint?: string;
      subjectHint?: string;
    };
    forceFull = Boolean(body?.forceFull || body?.forceFullScan);
    if (Array.isArray(body?.importedEmails) && body.importedEmails.length > 0) {
      importedEmails = body.importedEmails;
    } else if (Array.isArray(body?.emails) && body.emails.length > 0) {
      importedEmails = body.emails;
    }

    rawEmailText =
      typeof body?.rawEmailText === "string"
        ? body.rawEmailText
        : typeof body?.emailText === "string"
          ? body.emailText
          : undefined;
    senderHint = typeof body?.senderHint === "string" ? body.senderHint : undefined;
    subjectHint = typeof body?.subjectHint === "string" ? body.subjectHint : undefined;
  } catch {
    // Empty body is valid and defaults to fast incremental UID or smart pipeline sync
  }

  const startedAt = Date.now();
  let result: SyncGmailResult;

  if (rawEmailText && rawEmailText.trim().length >= 15) {
    const parsed = parsePastedEmail(rawEmailText, senderHint, subjectHint);
    const item: ImportedGmailThreadItem = {
      fromName: parsed.fromName,
      fromEmail: parsed.fromEmail,
      subject: parsed.subject,
      snippet: parsed.bodyText.replace(/\s+/g, " ").trim().slice(0, 200),
      bodyText: parsed.bodyText,
      receivedAt: new Date().toISOString(),
    };
    result = ingestImportedGmailThreads(user.id, [item]);
  } else if (importedEmails && importedEmails.length > 0) {
    result = ingestImportedGmailThreads(user.id, importedEmails);
  } else {
    result = await syncGmailRepliesForStudent(user.id, { forceFullScan: forceFull });
  }

  const durationMs = Date.now() - startedAt;
  const messages = listStudentInboxMessages(user.id);
  const telemetry = getStudentGmailSyncTelemetry(user.id);
  await saveServerlessStateOverlay(user.id);

  if (!result.ok) {
    return NextResponse.json(
      { ...result, durationMs, telemetry, messages },
      { status: 400 }
    );
  }

  return NextResponse.json({ ...result, durationMs, telemetry, messages }, { status: 200 });
}
