import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { getDb } from "@/lib/db";
import {
  hydrateRegisteredAccountFromVault,
  setSessionCookie,
  shouldUseSecureCookie,
} from "@/lib/auth";
import { AUTH_SIGNING_SECRET, saveServerlessStateOverlay } from "@/lib/serverless-sync";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESET_COOKIE_NAME = "apc_pwd_reset";
const MAX_RESET_ATTEMPTS = 5;
const RESET_TTL_MS = 15 * 60_000;

interface ResetChallenge {
  jti: string;
  email: string;
  codeHash: string;
  exp: number;
  attempts: number;
  used: boolean;
}

const resetChallenges = new Map<string, ResetChallenge>();

function pruneResetChallenges(now = Date.now()) {
  if (resetChallenges.size < 200) return;
  for (const [k, v] of resetChallenges.entries()) {
    if (v.used || now > v.exp) {
      resetChallenges.delete(k);
    }
  }
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function deriveDisplayNameFromEmail(email: string): string {
  const prefix = email.split("@")[0] || "Student";
  const cleaned = prefix
    .replace(/[._\-+]/g, " ")
    .replace(/\d+/g, "")
    .trim();
  if (cleaned.length >= 2) {
    return cleaned
      .split(" ")
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");
  }
  return prefix.charAt(0).toUpperCase() + prefix.slice(1);
}

function signToken(dataStr: string): string {
  return crypto.createHmac("sha256", AUTH_SIGNING_SECRET).update(dataStr).digest("base64url");
}

function createResetToken(email: string, code: string): { token: string; jti: string; codeHash: string; exp: number } {
  const jti = crypto.randomBytes(16).toString("hex");
  const codeHash = crypto.createHmac("sha256", AUTH_SIGNING_SECRET).update(code).digest("hex");
  const exp = Date.now() + RESET_TTL_MS;
  const payload = JSON.stringify({ jti, email, codeHash, exp });
  const rawB64 = Buffer.from(payload, "utf8").toString("base64url");
  return { token: `${rawB64}.${signToken(rawB64)}`, jti, codeHash, exp };
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function verifyResetToken(token: string): { jti: string; email: string; codeHash: string; exp: number } | null {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const raw = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!timingSafeEqualStr(signToken(raw), sig)) return null;
  try {
    const data = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as {
      jti?: string;
      email?: string;
      codeHash?: string;
      exp?: number;
    };
    if (!data.jti || !data.email || !data.codeHash || !data.exp) return null;
    if (Date.now() > data.exp) return null;
    return { jti: data.jti, email: data.email, codeHash: data.codeHash, exp: data.exp };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`forgot-password:${ip}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again shortly." },
      { status: 429 }
    );
  }

  let body: {
    action?: string;
    email?: string;
    resetToken?: string;
    code?: string;
    newPassword?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const action = body.action || "request";
  const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
    return NextResponse.json(
      { error: "A valid registered email address is required." },
      { status: 400 }
    );
  }

  const emailLimit = checkRateLimit(`forgot-password:email:${rawEmail}`, 8, 15 * 60_000);
  if (!emailLimit.allowed) {
    return NextResponse.json(
      { error: "Too many password reset attempts for this account. Please try again later." },
      { status: 429 }
    );
  }

  // Action 1: Request 6-digit OTP code (Hostinger Mail API or configured SMTP)
  if (action === "request") {
    const mailApiToken = process.env.HOSTINGER_MAIL_API_TOKEN;
    const mailBoxId = process.env.HOSTINGER_MAIL_BOX_ID;
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;

    const hasHostingerMail = Boolean(mailApiToken && mailBoxId);
    const hasSmtp = Boolean(smtpUser && smtpPass);

    if (!hasHostingerMail && !hasSmtp) {
      return NextResponse.json(
        {
          error:
            "Password reset email service is not configured on this server. Please contact support or your administrator.",
        },
        { status: 503 }
      );
    }

    await hydrateRegisteredAccountFromVault(rawEmail);
    const db = getDb();
    const user = db
      .prepare("SELECT id, email, full_name, role FROM users WHERE lower(email) = ? LIMIT 1")
      .get(rawEmail) as { id: number; email: string; full_name: string; role: string } | undefined;

    if (!user) {
      return NextResponse.json(
        { error: "No account found with this email address." },
        { status: 404 }
      );
    }

    const accountName = user.full_name || deriveDisplayNameFromEmail(rawEmail);
    const safeAccountName = escapeHtml(accountName);
    const code = crypto.randomInt(100000, 1000000).toString();
    const { token: resetToken, jti, codeHash, exp } = createResetToken(rawEmail, code);

    const subject = `Your ApplyPulse Password Reset Code: ${code}`;
    const textBody = `Hello ${accountName},\n\nYour 6-digit password reset verification code is: ${code}\n\nThis code will expire in 15 minutes.\n\nBest regards,\nApplyPulse Placement Team`;
    const htmlBody = `<div style="font-family:sans-serif;padding:20px;max-width:500px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;">
          <h2 style="color:#111827;margin-bottom:12px;">Password Reset Request</h2>
          <p style="color:#4b5563;font-size:14px;">Hello ${safeAccountName},</p>
          <p style="color:#4b5563;font-size:14px;">Use the following 6-digit verification code to reset your ApplyPulse account password:</p>
          <div style="background:#f3f4f6;padding:16px;border-radius:8px;font-size:24px;letter-spacing:6px;font-weight:bold;text-align:center;color:#1d4ed8;margin:20px 0;">
            ${code}
          </div>
          <p style="color:#6b7280;font-size:12px;">This code will expire in 15 minutes. If you did not request this reset, you can safely ignore this email.</p>
        </div>`;

    try {
      if (hasHostingerMail) {
        const res = await fetch(
          `https://api.mail.hostinger.com/api/v1/mailboxes/${encodeURIComponent(mailBoxId!)}/send`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${mailApiToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              to: [rawEmail],
              displayName: "ApplyPulse Security",
              subject,
              text: textBody,
              html: htmlBody,
            }),
            signal: AbortSignal.timeout(10000),
          }
        );

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          throw new Error(`Hostinger Mail API ${res.status}: ${errText}`);
        }
      } else {
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST || "smtp.gmail.com",
          port: Number(process.env.SMTP_PORT || 587),
          secure: Number(process.env.SMTP_PORT || 587) === 465,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
          connectionTimeout: 8000,
          greetingTimeout: 5000,
        });

        await transporter.sendMail({
          from: `"ApplyPulse Security" <${smtpUser}>`,
          to: rawEmail,
          subject,
          text: textBody,
          html: htmlBody,
        });
      }

      pruneResetChallenges();
      resetChallenges.set(rawEmail, {
        jti,
        email: rawEmail,
        codeHash,
        exp,
        attempts: 0,
        used: false,
      });

      const store = await cookies();
      store.set(RESET_COOKIE_NAME, resetToken, {
        httpOnly: true,
        secure: shouldUseSecureCookie(),
        sameSite: "lax",
        path: "/",
        maxAge: Math.floor(RESET_TTL_MS / 1000),
      });

      return NextResponse.json({
        ok: true,
        delivery: "email_sent",
        email: rawEmail,
      });
    } catch (mailErr) {
      console.error("Failed sending reset email:", mailErr);
      return NextResponse.json(
        { error: "Unable to send password reset email right now. Please try again later." },
        { status: 503 }
      );
    }
  }

  // Action 2: Reset password & authenticate
  if (action === "reset") {
    const { resetToken, code, newPassword } = body;
    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    let store: Awaited<ReturnType<typeof cookies>> | null = null;
    try {
      store = await cookies();
    } catch {
      store = null;
    }
    const cookieToken = store?.get(RESET_COOKIE_NAME)?.value || "";
    const effectiveToken =
      typeof resetToken === "string" && resetToken.trim() ? resetToken.trim() : cookieToken;
    const serverChallenge = resetChallenges.get(rawEmail);

    if (!code || typeof code !== "string" || (!effectiveToken && !serverChallenge)) {
      return NextResponse.json(
        { error: "Verification code and active reset session are required." },
        { status: 400 }
      );
    }

    const tokenData = effectiveToken ? verifyResetToken(effectiveToken) : null;
    const challenge =
      tokenData && serverChallenge && serverChallenge.jti === tokenData.jti
        ? serverChallenge
        : serverChallenge && !effectiveToken
          ? serverChallenge
          : null;

    if (!tokenData && !challenge) {
      return NextResponse.json(
        { error: "Password reset link/token is invalid or has expired. Please request a new code." },
        { status: 400 }
      );
    }

    const resolvedEmail = (tokenData?.email || challenge?.email || "").toLowerCase();
    const resolvedExp = tokenData?.exp || challenge?.exp || 0;
    const resolvedCodeHash = tokenData?.codeHash || challenge?.codeHash || "";

    if (Date.now() > resolvedExp) {
      resetChallenges.delete(rawEmail);
      store?.delete(RESET_COOKIE_NAME);
      return NextResponse.json(
        { error: "Password reset code has expired. Please request a new code." },
        { status: 400 }
      );
    }

    if (resolvedEmail !== rawEmail) {
      return NextResponse.json(
        { error: "Email mismatch for this reset token." },
        { status: 400 }
      );
    }

    if (challenge?.used) {
      return NextResponse.json(
        { error: "This reset code has already been used. Please request a new code." },
        { status: 400 }
      );
    }

    if (challenge && challenge.attempts >= MAX_RESET_ATTEMPTS) {
      challenge.used = true;
      resetChallenges.delete(rawEmail);
      store?.delete(RESET_COOKIE_NAME);
      return NextResponse.json(
        { error: "Maximum verification attempts exceeded. Please request a new reset code." },
        { status: 429 }
      );
    }

    const inputHash = crypto
      .createHmac("sha256", AUTH_SIGNING_SECRET)
      .update(code.trim())
      .digest("hex");

    if (!timingSafeEqualStr(resolvedCodeHash, inputHash)) {
      if (challenge) {
        challenge.attempts += 1;
        if (challenge.attempts >= MAX_RESET_ATTEMPTS) {
          challenge.used = true;
          resetChallenges.delete(rawEmail);
          store?.delete(RESET_COOKIE_NAME);
        }
      }
      return NextResponse.json(
        { error: "Invalid 6-digit verification code. Please check and try again." },
        { status: 400 }
      );
    }

    if (challenge) {
      challenge.used = true;
      resetChallenges.delete(rawEmail);
    }
    store?.delete(RESET_COOKIE_NAME);

    await hydrateRegisteredAccountFromVault(rawEmail);
    const db = getDb();
    const user = db
      .prepare("SELECT id, email, full_name, role FROM users WHERE lower(email) = ? LIMIT 1")
      .get(rawEmail) as { id: number; email: string; full_name: string; role: string } | undefined;

    if (!user) {
      return NextResponse.json(
        { error: "No account found with this email address." },
        { status: 404 }
      );
    }

    const newPasswordHash = bcrypt.hashSync(newPassword, 10);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newPasswordHash, user.id);

    // setSessionCookie updates apc_account_vault with the new password_hash and sets session
    await setSessionCookie(Number(user.id), String(user.role));
    await saveServerlessStateOverlay(Number(user.id));

    return NextResponse.json({
      ok: true,
      recovered: false,
      user: {
        id: Number(user.id),
        email: String(user.email),
        full_name: String(user.full_name),
        role: String(user.role),
      },
    });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
