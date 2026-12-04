import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import {
  applyServerlessStateOverlay,
  getOverlayCookieNameForEmail,
  OVERLAY_COOKIE_NAME,
} from "./serverless-sync";
import { pullUserSnapshotFromRemote } from "./remote-vault";

const COOKIE_NAME = "apc_portal_session";
const ACCOUNT_VAULT_COOKIE = "apc_account_vault";
const DEV_FALLBACK_SECRET = "apc-student-job-portal-dev-secret-change-me";

function getAuthSecret(): string {
  const secret = (process.env.AUTH_SECRET || "").trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("[Auth] AUTH_SECRET environment variable must be set in production.");
  }
  return DEV_FALLBACK_SECRET;
}

export interface SessionUser {
  id: number;
  email: string;
  full_name: string;
  role: "student" | "admin";
  linkedin_url: string;
  linkedin_connected: boolean;
  naukri_url: string;
  naukri_connected: boolean;
  phone: string;
  college_branch: string;
  graduation_year: string;
  center: string;
}

interface AccountVaultEntry {
  uid: number;
  email: string;
  full_name: string;
  role: string;
  phone: string;
  college_branch: string;
  graduation_year: string;
  center: string;
  linkedin_url: string;
  linkedin_connected?: number;
  naukri_url: string;
  naukri_connected?: number;
}

interface SessionTokenClaims {
  uid: number;
  role: string;
  exp: number;
  email?: string;
  full_name?: string;
  phone?: string;
  college_branch?: string;
  graduation_year?: string;
  center?: string;
  linkedin_url?: string;
  linkedin_connected?: number;
  naukri_url?: string;
  naukri_connected?: number;
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", getAuthSecret()).update(payload).digest("base64url");
}

function encodeSignedJson(data: unknown): string {
  const payload = Buffer.from(JSON.stringify(data), "utf8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export function shouldUseSecureCookie(): boolean {
  return (
    process.env.COOKIE_SECURE !== "false" &&
    (process.env.NODE_ENV === "production" ||
      Boolean(process.env.VERCEL) ||
      process.env.COOKIE_SECURE === "true")
  );
}

function decodeSignedJson<T>(token: string | undefined): T | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!timingSafeEqualStr(sign(payload), sig)) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

function insertHydratedUserRecord(entry: {
  uid: number;
  email: string;
  password_hash?: string;
  full_name?: string;
  role?: string;
  linkedin_url?: string;
  linkedin_connected?: number;
  naukri_url?: string;
  naukri_connected?: number;
  phone?: string;
  college_branch?: string;
  graduation_year?: string;
  center?: string;
}): Record<string, unknown> | undefined {
  const db = getDb();
  const normalizedEmail = entry.email.trim().toLowerCase();
  let existing = db
    .prepare(
      `SELECT id, email, full_name, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone, college_branch, graduation_year, center
       FROM users WHERE lower(email) = ? LIMIT 1`
    )
    .get(normalizedEmail) as Record<string, unknown> | undefined;

  if (existing) return existing;

  const idTaken = db.prepare("SELECT id FROM users WHERE id = ? LIMIT 1").get(entry.uid);
  if (!idTaken && entry.uid > 0) {
    db.prepare(
      `INSERT OR IGNORE INTO users
        (id, email, password_hash, full_name, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone, college_branch, graduation_year, center)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      entry.uid,
      normalizedEmail,
      entry.password_hash || "serverless-session",
      entry.full_name || normalizedEmail.split("@")[0],
      entry.role === "admin" ? "admin" : "student",
      entry.linkedin_url || "",
      entry.linkedin_connected || 0,
      entry.naukri_url || "",
      entry.naukri_connected || 0,
      entry.phone || "",
      entry.college_branch || "",
      entry.graduation_year || "2026",
      entry.center || ""
    );
  } else {
    db.prepare(
      `INSERT OR IGNORE INTO users
        (email, password_hash, full_name, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone, college_branch, graduation_year, center)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      normalizedEmail,
      entry.password_hash || "serverless-session",
      entry.full_name || normalizedEmail.split("@")[0],
      entry.role === "admin" ? "admin" : "student",
      entry.linkedin_url || "",
      entry.linkedin_connected || 0,
      entry.naukri_url || "",
      entry.naukri_connected || 0,
      entry.phone || "",
      entry.college_branch || "",
      entry.graduation_year || "2026",
      entry.center || ""
    );
  }

  existing = db
    .prepare(
      `SELECT id, email, full_name, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone, college_branch, graduation_year, center
       FROM users WHERE lower(email) = ? LIMIT 1`
    )
    .get(normalizedEmail) as Record<string, unknown> | undefined;

  if (existing && existing.role !== "admin") {
    db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(
      Number(existing.id)
    );
  }

  return existing;
}

export function createSessionToken(
  userId: number,
  role: string,
  userSnapshot?: Record<string, unknown>
): string {
  const claims: SessionTokenClaims = {
    uid: userId,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 30, // 30-day session
  };

  if (userSnapshot) {
    if (userSnapshot.email) claims.email = String(userSnapshot.email);
    if (userSnapshot.full_name) claims.full_name = String(userSnapshot.full_name);
    if (userSnapshot.phone !== undefined) claims.phone = String(userSnapshot.phone || "");
    if (userSnapshot.college_branch !== undefined) {
      claims.college_branch = String(userSnapshot.college_branch || "");
    }
    if (userSnapshot.graduation_year !== undefined) {
      claims.graduation_year = String(userSnapshot.graduation_year || "2026");
    }
    if (userSnapshot.center !== undefined) {
      claims.center = String(userSnapshot.center || "");
    }
    if (userSnapshot.linkedin_url !== undefined) {
      claims.linkedin_url = String(userSnapshot.linkedin_url || "");
    }
    if (userSnapshot.linkedin_connected !== undefined) {
      claims.linkedin_connected = Number(Boolean(userSnapshot.linkedin_connected));
    }
    if (userSnapshot.naukri_url !== undefined) {
      claims.naukri_url = String(userSnapshot.naukri_url || "");
    }
    if (userSnapshot.naukri_connected !== undefined) {
      claims.naukri_connected = Number(Boolean(userSnapshot.naukri_connected));
    }
  }

  return encodeSignedJson(claims);
}

export function verifySessionToken(token: string): SessionTokenClaims | null {
  const decoded = decodeSignedJson<SessionTokenClaims>(token);
  if (!decoded || !decoded.uid || decoded.exp < Date.now()) return null;
  return {
    ...decoded,
    uid: Number(decoded.uid),
    role: String(decoded.role || "student"),
  };
}

export async function setSessionCookie(
  userId: number,
  role: string,
  userSnapshot?: Record<string, unknown>
) {
  let snapshot = userSnapshot;
  if (!snapshot) {
    try {
      const db = getDb();
      const dbUser = db
        .prepare(
          `SELECT id, email, password_hash, full_name, role, linkedin_url, linkedin_connected,
                  naukri_url, naukri_connected, phone, college_branch, graduation_year, center
           FROM users WHERE id = ? LIMIT 1`
        )
        .get(userId) as Record<string, unknown> | undefined;
      if (dbUser) snapshot = dbUser;
    } catch {
      // Proceed with basic uid/role if DB lookup fails
    }
  }

  const isSecure = shouldUseSecureCookie();
  const token = createSessionToken(userId, role, snapshot);
  const store = await cookies();

  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30-day session TTL
  });

  // Also persist 30-day signed account vault cookie (NOT cleared on logout)
  // so newly registered accounts can sign out and sign back in across cold Vercel containers.
  // Skip on persistent-disk production servers (Hostinger/VPS/Docker) to keep Set-Cookie headers compact.
  const isServerlessRuntime = Boolean(
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
  );
  const shouldWriteAccountVault = !(
    process.env.NODE_ENV === "production" && !isServerlessRuntime
  );
  if (shouldWriteAccountVault && snapshot?.email) {
    try {
      const existingVault =
        decodeSignedJson<AccountVaultEntry[] | AccountVaultEntry>(
          store.get(ACCOUNT_VAULT_COOKIE)?.value
        ) || [];
      const list: AccountVaultEntry[] = Array.isArray(existingVault)
        ? existingVault
        : [existingVault];

      const newEntry: AccountVaultEntry = {
        uid: userId,
        email: String(snapshot.email).trim().toLowerCase(),
        full_name: String(snapshot.full_name || ""),
        role: String(snapshot.role || role || "student"),
        phone: String(snapshot.phone || ""),
        college_branch: String(snapshot.college_branch || ""),
        graduation_year: String(snapshot.graduation_year || "2026"),
        center: String(snapshot.center || ""),
        linkedin_url: String(snapshot.linkedin_url || ""),
        linkedin_connected: Number(Boolean(snapshot.linkedin_connected)),
        naukri_url: String(snapshot.naukri_url || ""),
        naukri_connected: Number(Boolean(snapshot.naukri_connected)),
      };

      const deduped = [
        newEntry,
        ...list.filter((item) => item?.email && item.email.toLowerCase() !== newEntry.email),
      ].slice(0, 8); // Capacity for up to 8 user accounts in shared browsers

      store.set(ACCOUNT_VAULT_COOKIE, encodeSignedJson(deduped), {
        httpOnly: true,
        secure: isSecure,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30, // 30-day vault TTL
      });
    } catch {
      // Ignore vault write errors
    }
  }
}

export async function hydrateRegisteredAccountFromVault(email: string): Promise<void> {
  try {
    const normalized = (email || "").trim().toLowerCase();
    if (!normalized) return;

    // Pull full user snapshot from remote cloud backend (Upstash/Turso) if configured
    await pullUserSnapshotFromRemote(normalized);

    const db = getDb();
    const exists = db
      .prepare("SELECT id FROM users WHERE lower(email) = ? LIMIT 1")
      .get(normalized);
    if (exists) return;

    const store = await cookies();
    const rawVault = store.get(ACCOUNT_VAULT_COOKIE)?.value;
    const parsed = decodeSignedJson<AccountVaultEntry[] | AccountVaultEntry>(rawVault);
    if (!parsed) return;

    const list = Array.isArray(parsed) ? parsed : [parsed];
    const match = list.find((item) => item?.email?.toLowerCase() === normalized);
    if (!match) return;

    const inserted = insertHydratedUserRecord(match);
    if (inserted && inserted.role !== "admin") {
      const emailScopedCookieName = getOverlayCookieNameForEmail(normalized);
      const rawOverlay =
        store.get(emailScopedCookieName)?.value || store.get(OVERLAY_COOKIE_NAME)?.value;
      applyServerlessStateOverlay(rawOverlay, Number(inserted.id), normalized);
    }
  } catch {
    // Never block login flow on vault parse errors
  }
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
  // Deliberately preserve ACCOUNT_VAULT_COOKIE and OVERLAY_COOKIE_NAME (email-scoped)
  // so signing out and signing back in on a cold Vercel container restores both credentials & state!
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const verified = verifySessionToken(token);
  if (!verified) return null;

  if (verified.email) {
    await pullUserSnapshotFromRemote(verified.email);
  }

  const db = getDb();
  let row = verified.email
    ? (db
        .prepare(
          `SELECT id, email, full_name, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone, college_branch, graduation_year, center
           FROM users WHERE lower(email) = lower(?) LIMIT 1`
        )
        .get(verified.email) as Record<string, unknown> | undefined)
    : (db
        .prepare(
          `SELECT id, email, full_name, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone, college_branch, graduation_year, center
           FROM users WHERE id = ? LIMIT 1`
        )
        .get(verified.uid) as Record<string, unknown> | undefined);

  // Cold-start Vercel container auto-hydration for newly registered users
  if (!row && verified.email) {
    try {
      row = insertHydratedUserRecord({
        uid: verified.uid,
        email: verified.email,
        full_name: verified.full_name,
        role: verified.role,
        linkedin_url: verified.linkedin_url,
        linkedin_connected: verified.linkedin_connected,
        naukri_url: verified.naukri_url,
        naukri_connected: verified.naukri_connected,
        phone: verified.phone,
        college_branch: verified.college_branch,
        graduation_year: verified.graduation_year,
        center: verified.center,
      });
    } catch (err) {
      console.error("[Auth] Failed hydrating newly registered user on cold container:", err);
    }
  }

  if (!row) return null;

  const resolvedUserId = Number(row.id);

  // Apply signed serverless state overlay cookie onto this container before serving request
  if (row.role !== "admin") {
    const emailStr = String(row.email);
    const emailScopedCookieName = getOverlayCookieNameForEmail(emailStr);
    const rawOverlay =
      store.get(emailScopedCookieName)?.value || store.get(OVERLAY_COOKIE_NAME)?.value;
    applyServerlessStateOverlay(rawOverlay, resolvedUserId, emailStr);

    // Re-read users row in case overlay updated linkedin_url / naukri_url / phone
    const refreshedRow = db
      .prepare(
        `SELECT id, email, full_name, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone, college_branch, graduation_year, center
         FROM users WHERE id = ? LIMIT 1`
      )
      .get(resolvedUserId) as Record<string, unknown> | undefined;
    if (refreshedRow) row = refreshedRow;
  }

  return {
    id: resolvedUserId,
    email: String(row.email),
    full_name: String(row.full_name),
    role: row.role === "admin" ? "admin" : "student",
    linkedin_url: String(row.linkedin_url || ""),
    linkedin_connected: Boolean(row.linkedin_connected),
    naukri_url: String(row.naukri_url || ""),
    naukri_connected: Boolean(row.naukri_connected),
    phone: String(row.phone || ""),
    college_branch: String(row.college_branch || ""),
    graduation_year: String(row.graduation_year || "2026"),
    center: String(row.center || ""),
  };
}
