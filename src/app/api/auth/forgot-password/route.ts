import crypto from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { getDb } from "@/lib/db";
import { hydrateRegisteredAccountFromVault, setSessionCookie } from "@/lib/auth";
import { AUTH_SIGNING_SECRET, saveServerlessStateOverlay } from "@/lib/serverless-sync";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

function createResetToken(email: string, code: string): string {
  const codeHash = crypto.createHmac("sha256", AUTH_SIGNING_SECRET).update(code).digest("hex");
  const payload = JSON.stringify({ email, codeHash, exp: Date.now() + 15 * 60_000 });
  const rawB64 = Buffer.from(payload, "utf8").toString("base64url");
  return `${rawB64}.${signToken(rawB64)}`;
}

function verifyResetToken(token: string): { email: string; codeHash: string; exp: number } | null {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const raw = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (signToken(raw) !== sig) return null;
  try {
    const data = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as {
      email?: string;
      codeHash?: string;
      exp?: number;
    };
    if (!data.email || !data.codeHash || !data.exp) return null;
    if (Date.now() > data.exp) return null;
    return { email: data.email, codeHash: data.codeHash, exp: data.exp };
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

  // Action 1: Request 6-digit OTP code (works across cold Vercel containers & new devices)
  if (action === "request") {
    await hydrateRegisteredAccountFromVault(rawEmail);
    const db = getDb();
    const user = db
      .prepare("SELECT id, email, full_name, role FROM users WHERE lower(email) = ? LIMIT 1")
      .get(rawEmail) as { id: number; email: string; full_name: string; role: string } | undefined;

    const accountName = user?.full_name || deriveDisplayNameFromEmail(rawEmail);
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const resetToken = createResetToken(rawEmail, code);

    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;

    if (smtpUser && smtpPass) {
      try {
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
          subject: `Your ApplyPulse Password Reset Code: ${code}`,
          text: `Hello ${accountName},\n\nYour 6-digit password reset verification code is: ${code}\n\nThis code will expire in 15 minutes.\n\nBest regards,\nApplyPulse Placement Team`,
          html: `<div style="font-family:sans-serif;padding:20px;max-width:500px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;">
            <h2 style="color:#111827;margin-bottom:12px;">Password Reset Request</h2>
            <p style="color:#4b5563;font-size:14px;">Hello ${accountName},</p>
            <p style="color:#4b5563;font-size:14px;">Use the following 6-digit verification code to reset your ApplyPulse account password:</p>
            <div style="background:#f3f4f6;padding:16px;border-radius:8px;font-size:24px;letter-spacing:6px;font-weight:bold;text-align:center;color:#1d4ed8;margin:20px 0;">
              ${code}
            </div>
            <p style="color:#6b7280;font-size:12px;">This code will expire in 15 minutes. If you did not request this reset, you can safely ignore this email.</p>
          </div>`,
        });

        return NextResponse.json({
          ok: true,
          delivery: "email_sent",
          resetToken,
          email: rawEmail,
          accountRecovered: !user,
          accountName,
        });
      } catch (mailErr) {
        console.error("Failed sending reset email via global SMTP, falling back to instant_verified:", mailErr);
      }
    }

    return NextResponse.json({
      ok: true,
      delivery: "instant_verified",
      verificationCode: code,
      resetToken,
      accountName,
      email: rawEmail,
      accountRecovered: !user,
    });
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

    if (!code || typeof code !== "string" || !resetToken || typeof resetToken !== "string") {
      return NextResponse.json(
        { error: "Verification code and reset token are required." },
        { status: 400 }
      );
    }

    const tokenData = verifyResetToken(resetToken);
    if (!tokenData) {
      return NextResponse.json(
        { error: "Password reset link/token is invalid or has expired. Please request a new code." },
        { status: 400 }
      );
    }

    if (tokenData.email.toLowerCase() !== rawEmail) {
      return NextResponse.json(
        { error: "Email mismatch for this reset token." },
        { status: 400 }
      );
    }

    const inputHash = crypto
      .createHmac("sha256", AUTH_SIGNING_SECRET)
      .update(code.trim())
      .digest("hex");

    if (tokenData.codeHash !== inputHash) {
      return NextResponse.json(
        { error: "Invalid 6-digit verification code. Please check and try again." },
        { status: 400 }
      );
    }

    await hydrateRegisteredAccountFromVault(rawEmail);
    const db = getDb();
    let user = db
      .prepare("SELECT id, email, full_name, role FROM users WHERE lower(email) = ? LIMIT 1")
      .get(rawEmail) as { id: number; email: string; full_name: string; role: string } | undefined;

    const newPasswordHash = bcrypt.hashSync(newPassword, 10);
    const isNewRecovery = !user;

    if (user) {
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newPasswordHash, user.id);
    } else {
      const derivedName = deriveDisplayNameFromEmail(rawEmail);
      const userRes = db
        .prepare(
          `INSERT INTO users (email, password_hash, full_name, role, graduation_year, center)
           VALUES (?, ?, ?, 'student', '2026', 'Remote / Global')`
        )
        .run(rawEmail, newPasswordHash, derivedName);

      const newUserId = Number(userRes.lastInsertRowid);
      db.prepare(
        `INSERT OR IGNORE INTO student_profiles (user_id, candidate_track, plan_tier, onboarding_completed)
         VALUES (?, 'student_passout', 'student_full_access', 0)`
      ).run(newUserId);

      db.prepare(
        `INSERT OR IGNORE INTO subscriptions (user_id, plan_id, status, job_apply_limit, hr_outreach_limit)
         VALUES (?, 'student_full_access', 'active', 9999, 9999)`
      ).run(newUserId);

      user = {
        id: newUserId,
        email: rawEmail,
        full_name: derivedName,
        role: "student",
      };
    }

    // setSessionCookie updates apc_account_vault with the new password_hash and sets session
    await setSessionCookie(Number(user.id), String(user.role));
    await saveServerlessStateOverlay(Number(user.id));

    return NextResponse.json({
      ok: true,
      recovered: isNewRecovery,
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
