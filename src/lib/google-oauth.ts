import crypto from "node:crypto";
import path from "node:path";
import { getDb } from "./db";
import { encryptSecret, decryptSecret } from "./crypto";
import { AUTH_SIGNING_SECRET } from "./serverless-sync";

export const GOOGLE_STATE_COOKIE_NAME = "apc_google_oauth_state";

export function signOAuthState(rawB64: string): string {
  return crypto.createHmac("sha256", AUTH_SIGNING_SECRET).update(rawB64).digest("base64url");
}

export function encodeOAuthState(data: Record<string, unknown>): string {
  const raw = Buffer.from(JSON.stringify(data), "utf8").toString("base64url");
  return `${raw}.${signOAuthState(raw)}`;
}

export function decodeOAuthState<T>(token: string | undefined): T | null {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const raw = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = signOAuthState(raw);
  const bufA = Buffer.from(expectedSig, "utf8");
  const bufB = Buffer.from(sig, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return null;

  try {
    const jsonStr = Buffer.from(raw, "base64url").toString("utf8");
    return JSON.parse(jsonStr) as T;
  } catch {
    return null;
  }
}

export interface GoogleTokens {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  id_token?: string;
  scope?: string;
  token_type?: string;
}

export interface GoogleUserInfo {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
  email_verified?: boolean;
}

export interface NormalizedGmailRestMessage {
  fromAddr: string;
  fromName: string;
  subject: string;
  bodyText: string;
  msgDate: string;
  messageId: string;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function resolveGoogleRedirectUri(requestUrl: string): string {
  if (process.env.GOOGLE_REDIRECT_URI) {
    return process.env.GOOGLE_REDIRECT_URI;
  }
  try {
    const origin = new URL(requestUrl).origin;
    return `${origin}/api/auth/google/callback`;
  } catch {
    return "http://localhost:3000/api/auth/google/callback";
  }
}

export function buildGoogleAuthUrl({
  redirectUri,
  state,
  includeGmailScopes,
}: {
  redirectUri: string;
  state: string;
  includeGmailScopes?: boolean;
}): string {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const baseScopes = [
    "openid",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile",
  ];

  if (includeGmailScopes) {
    baseScopes.push(
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/gmail.send"
    );
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: baseScopes.join(" "),
    access_type: "offline",
    prompt: includeGmailScopes ? "consent" : "select_account",
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCodeForTokens(
  code: string,
  redirectUri: string
): Promise<GoogleTokens> {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Google token exchange failed (${response.status}): ${errorText}`);
  }

  return (await response.json()) as GoogleTokens;
}

export async function refreshGoogleAccessToken(
  refreshToken: string
): Promise<{ access_token: string; expires_in: number } | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";

  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) return null;
    const data = (await response.json()) as { access_token: string; expires_in: number };
    return {
      access_token: data.access_token,
      expires_in: data.expires_in || 3600,
    };
  } catch {
    return null;
  }
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo | null> {
  try {
    const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) return null;
    return (await response.json()) as GoogleUserInfo;
  } catch {
    return null;
  }
}

async function getValidUserGoogleAccessToken(userId: number): Promise<string | null> {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT google_access_token, google_refresh_token, google_token_expires_at FROM student_profiles WHERE user_id = ? LIMIT 1"
    )
    .get(userId) as
    | {
        google_access_token?: string;
        google_refresh_token?: string;
        google_token_expires_at?: number;
      }
    | undefined;

  if (!row) return null;

  const decryptedAccess = decryptSecret(String(row.google_access_token || ""));
  const decryptedRefresh = decryptSecret(String(row.google_refresh_token || ""));
  const expiresAt = Number(row.google_token_expires_at || 0);

  // If token is still valid for > 90 seconds, use it
  if (decryptedAccess && expiresAt > Date.now() + 90_000) {
    return decryptedAccess;
  }

  // If we have a refresh token, refresh it
  if (decryptedRefresh) {
    const refreshed = await refreshGoogleAccessToken(decryptedRefresh);
    if (refreshed?.access_token) {
      const newEncryptedAccess = encryptSecret(refreshed.access_token);
      const newExpiresAt = Date.now() + (refreshed.expires_in || 3600) * 1000;
      db.prepare(
        "UPDATE student_profiles SET google_access_token = ?, google_token_expires_at = ?, updated_at = datetime('now') WHERE user_id = ?"
      ).run(newEncryptedAccess, newExpiresAt, userId);
      return refreshed.access_token;
    }
  }

  if (decryptedAccess && expiresAt > Date.now()) {
    return decryptedAccess;
  }
  return null;
}

function parseMimeHeaders(headers: Array<{ name: string; value: string }>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const h of headers) {
    result[h.name.toLowerCase()] = h.value;
  }
  return result;
}

function extractFromAddress(fromHeader: string): { name: string; email: string } {
  if (!fromHeader) return { name: "", email: "" };
  const match = fromHeader.match(/^(?:"?([^"<]*)"?\s*)?(?:<([^>]+)>)?$/);
  if (match) {
    const name = (match[1] || "").trim();
    const email = (match[2] || match[1] || fromHeader).trim().toLowerCase();
    return { name, email };
  }
  return { name: "", email: fromHeader.trim().toLowerCase() };
}

export async function fetchRecentGmailViaRestApi(
  userId: number,
  maxResults = 60
): Promise<NormalizedGmailRestMessage[]> {
  const accessToken = await getValidUserGoogleAccessToken(userId);
  if (!accessToken) return [];

  try {
    // 1. List latest messages (under 60 days, primary inbox/all mail)
    const listRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${Math.min(
        100,
        maxResults
      )}&q=${encodeURIComponent("newer_than:60d")}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!listRes.ok) return [];
    const listData = (await listRes.json()) as { messages?: Array<{ id: string; threadId: string }> };
    const rawList = listData.messages || [];
    if (rawList.length === 0) return [];

    // 2. Fetch metadata + snippet in bounded parallel batches (< 4s total ceiling)
    const targetMessages = rawList.slice(0, 45);
    const detailPromises = targetMessages.map(async (msg) => {
      try {
        const detailRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=Message-ID`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: AbortSignal.timeout(5000),
          }
        );
        if (!detailRes.ok) return null;
        const data = (await detailRes.json()) as {
          id: string;
          snippet?: string;
          internalDate?: string;
          payload?: {
            headers?: Array<{ name: string; value: string }>;
          };
        };

        const headers = parseMimeHeaders(data.payload?.headers || []);
        const fromRaw = headers["from"] || "";
        const subject = headers["subject"] || "(No Subject)";
        const dateRaw = headers["date"] || "";
        const messageId = headers["message-id"] || data.id;
        const { name: fromName, email: fromAddr } = extractFromAddress(fromRaw);

        let msgDate = "";
        try {
          msgDate = dateRaw
            ? new Date(dateRaw).toISOString()
            : data.internalDate
              ? new Date(Number(data.internalDate)).toISOString()
              : new Date().toISOString();
        } catch {
          msgDate = new Date().toISOString();
        }

        const bodyText = (data.snippet || "").trim();

        return {
          fromAddr,
          fromName: fromName || fromAddr.split("@")[0] || "Recruiter",
          subject,
          bodyText,
          msgDate,
          messageId,
        };
      } catch {
        return null;
      }
    });

    const results = await Promise.allSettled(detailPromises);
    const normalized: NormalizedGmailRestMessage[] = [];
    for (const r of results) {
      if (r.status === "fulfilled" && r.value) {
        normalized.push(r.value);
      }
    }

    return normalized;
  } catch (err) {
    console.error("[GoogleOAuth] fetchRecentGmailViaRestApi error:", err);
    return [];
  }
}

function wrapBase64Lines(b64: string): string {
  const chunks = b64.match(/.{1,76}/g);
  return chunks ? chunks.join("\r\n") : "";
}

export async function sendEmailViaGmailRestApi(
  userId: number,
  input: {
    to: string;
    subject: string;
    body: string;
    replyTo?: string;
    fromName?: string;
    attachment?: { filename: string; content: Buffer; contentType: string };
    requireAttachment?: boolean;
  }
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  if (
    input.requireAttachment !== false &&
    (!input.attachment ||
      !Buffer.isBuffer(input.attachment.content) ||
      input.attachment.content.byteLength === 0)
  ) {
    return { ok: false, error: "Resume attachment is required and cannot be empty." };
  }

  const singleEmailRe = /^[^\s@,;:"'<>\\]+@[^\s@,;:"'<>\\]+\.[^\s@,;:"'<>\\]+$/;
  const rawTo = String(input.to || "");
  if (/[\r\n]/.test(rawTo)) {
    return { ok: false, error: "Invalid recipient email address." };
  }
  const cleanTo = rawTo.trim().replace(/^<+|>+$/g, "").trim();
  if (!cleanTo || !singleEmailRe.test(cleanTo)) {
    return { ok: false, error: "Invalid recipient email address." };
  }

  const accessToken = await getValidUserGoogleAccessToken(userId);
  if (!accessToken) {
    return { ok: false, error: "Google OAuth access token unavailable or expired" };
  }

  const db = getDb();
  const userRow = db.prepare("SELECT email, full_name FROM users WHERE id = ? LIMIT 1").get(userId) as
    | { email?: string; full_name?: string }
    | undefined;

  const senderEmail = userRow?.email || "me";
  const senderName = input.fromName || userRow?.full_name || "Applicant";

  try {
    let rawMime = "";
    const cleanSubject = String(input.subject || "").replace(/[\x00-\x1F\x7F\r\n]+/g, " ");
    const cleanSenderName =
      String(senderName || "")
        .replace(/[\x00-\x1F\x7F"<>\\]+/g, " ")
        .replace(/\s+/g, " ")
        .trim() || "Applicant";
    const rawSenderEmail = String(senderEmail || "");
    const candidateSenderEmail =
      rawSenderEmail && !/[\r\n]/.test(rawSenderEmail)
        ? rawSenderEmail.trim().replace(/^<+|>+$/g, "").trim()
        : "";
    const cleanSenderEmail =
      candidateSenderEmail && (candidateSenderEmail === "me" || singleEmailRe.test(candidateSenderEmail))
        ? candidateSenderEmail
        : "me";
    const rawReplyTo = input.replyTo ? String(input.replyTo) : "";
    const cleanReplyTo =
      rawReplyTo && !/[\r\n]/.test(rawReplyTo)
        ? rawReplyTo.trim().replace(/^<+|>+$/g, "").trim()
        : "";
    const replyToHeader =
      cleanReplyTo && singleEmailRe.test(cleanReplyTo)
        ? [`Reply-To: <${cleanReplyTo}>`]
        : [];
    const encodedFromName = /[^\x20-\x7E]/.test(cleanSenderName)
      ? `=?UTF-8?B?${Buffer.from(cleanSenderName, "utf8").toString("base64")}?=`
      : `"${cleanSenderName}"`;
    const bodyB64 = wrapBase64Lines(Buffer.from(input.body, "utf8").toString("base64"));

    if (input.attachment && Buffer.isBuffer(input.attachment.content) && input.attachment.content.byteLength > 0) {
      const boundary = `boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const attachmentB64 = wrapBase64Lines(input.attachment.content.toString("base64"));
      const baseFilename = path.basename(
        String(input.attachment.filename || "resume.pdf").replace(/\\/g, "/")
      );
      const safeFilename =
        baseFilename.replace(/[^a-zA-Z0-9._-]/g, "_") || "resume.pdf";
      const rawContentType = String(input.attachment.contentType || "application/pdf")
        .split(/[\r\n;]/)[0]
        .replace(/[\x00-\x1F\x7F"]+/g, "")
        .trim();
      const safeContentType = /^[a-zA-Z0-9!#$&^_.+-]+\/[a-zA-Z0-9!#$&^_.+-]+$/.test(
        rawContentType
      )
        ? rawContentType
        : "application/pdf";

      rawMime = [
        `From: ${encodedFromName} <${cleanSenderEmail}>`,
        `To: <${cleanTo}>`,
        ...replyToHeader,
        `Subject: =?UTF-8?B?${Buffer.from(cleanSubject, "utf8").toString("base64")}?=`,
        "MIME-Version: 1.0",
        `Content-Type: multipart/mixed; boundary="${boundary}"`,
        "",
        `--${boundary}`,
        'Content-Type: text/plain; charset="UTF-8"',
        "Content-Transfer-Encoding: base64",
        "",
        bodyB64,
        `--${boundary}`,
        `Content-Type: ${safeContentType}; name="${safeFilename}"`,
        `Content-Disposition: attachment; filename="${safeFilename}"`,
        "Content-Transfer-Encoding: base64",
        "",
        attachmentB64,
        `--${boundary}--`,
      ].join("\r\n");
    } else {
      rawMime = [
        `From: ${encodedFromName} <${cleanSenderEmail}>`,
        `To: <${cleanTo}>`,
        ...replyToHeader,
        `Subject: =?UTF-8?B?${Buffer.from(cleanSubject, "utf8").toString("base64")}?=`,
        "MIME-Version: 1.0",
        'Content-Type: text/plain; charset="UTF-8"',
        "Content-Transfer-Encoding: base64",
        "",
        bodyB64,
      ].join("\r\n");
    }

    const base64UrlRaw = Buffer.from(rawMime, "utf8").toString("base64url");

    const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: base64UrlRaw }),
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      const errText = await response.text();
      return { ok: false, error: `Gmail REST API error (${response.status}): ${errText}` };
    }

    const data = (await response.json()) as { id?: string };
    return { ok: true, messageId: data.id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to send email via Gmail REST API",
    };
  }
}
