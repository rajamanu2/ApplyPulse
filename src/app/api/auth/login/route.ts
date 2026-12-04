import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/db";
import { hydrateRegisteredAccountFromVault, setSessionCookie } from "@/lib/auth";
import {
  applyServerlessStateOverlay,
  getOverlayCookieNameForEmail,
  OVERLAY_COOKIE_NAME,
  saveServerlessStateOverlay,
} from "@/lib/serverless-sync";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`login:${ip}`, 20, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Try again in ${limit.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
    }

    const body = rawBody as { email?: unknown; password?: unknown };
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }

    await hydrateRegisteredAccountFromVault(email);

    const db = getDb();
    const user = db
      .prepare("SELECT id, email, password_hash, full_name, role FROM users WHERE lower(email) = ?")
      .get(email);

    if (!user) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const storedHash = String(user.password_hash || "");
    if (!storedHash) {
      return NextResponse.json(
        { error: "This account uses Google Sign-In. Please sign in with Google or reset your password." },
        { status: 401 }
      );
    }

    let passwordMatches = false;
    try {
      passwordMatches = bcrypt.compareSync(password, storedHash);
    } catch {
      passwordMatches = false;
    }

    if (!passwordMatches) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const userId = Number(user.id);
    const role = String(user.role);

    await setSessionCookie(userId, role);

    if (role !== "admin") {
      try {
        const store = await cookies();
        const emailStr = String(user.email);
        const emailScopedCookieName = getOverlayCookieNameForEmail(emailStr);
        const rawOverlay =
          store.get(emailScopedCookieName)?.value || store.get(OVERLAY_COOKIE_NAME)?.value;
        applyServerlessStateOverlay(rawOverlay, userId, emailStr);
        await saveServerlessStateOverlay(userId);
      } catch {
        // Non-blocking overlay sync
      }
    }

    return NextResponse.json({
      user: {
        id: userId,
        email: String(user.email),
        full_name: String(user.full_name),
        role,
      },
    });
  } catch (err) {
    console.error("[Auth Login] Unhandled error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed" },
      { status: 500 }
    );
  }
}
