import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { getDb } from "@/lib/db";
import { setSessionCookie, getCurrentUser } from "@/lib/auth";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import { encryptSecret } from "@/lib/crypto";
import { isEducationalEmail } from "@/lib/track-enforcement";
import {
  exchangeGoogleCodeForTokens,
  fetchGoogleUserInfo,
  resolveGoogleRedirectUri,
  decodeOAuthState,
  GOOGLE_STATE_COOKIE_NAME,
} from "@/lib/google-oauth";

export const dynamic = "force-dynamic";

interface OAuthStateData {
  nonce: string;
  intent: string;
  track: string;
  uid: number | null;
  includeGmailScopes?: boolean;
  ts: number;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const errorParam = url.searchParams.get("error");

  if (errorParam) {
    return NextResponse.redirect(new URL(`/?google_error=${encodeURIComponent(errorParam)}`, request.url));
  }

  if (!code || !stateParam) {
    return NextResponse.redirect(new URL("/?google_error=missing_code", request.url));
  }

  const store = await cookies();
  const rawCookieState = store.get(GOOGLE_STATE_COOKIE_NAME)?.value;
  store.delete(GOOGLE_STATE_COOKIE_NAME);

  const decodedCookieState = decodeOAuthState<OAuthStateData>(rawCookieState);
  const decodedParamState = decodeOAuthState<OAuthStateData>(stateParam);

  if (!decodedCookieState || !decodedParamState || decodedCookieState.nonce !== decodedParamState.nonce) {
    return NextResponse.redirect(new URL("/?google_error=invalid_state", request.url));
  }

  // Verify state expiration (15 minutes)
  if (Date.now() - decodedCookieState.ts > 15 * 60 * 1000) {
    return NextResponse.redirect(new URL("/?google_error=state_expired", request.url));
  }

  try {
    const redirectUri = resolveGoogleRedirectUri(request.url);
    const tokens = await exchangeGoogleCodeForTokens(code, redirectUri);
    const userinfo = await fetchGoogleUserInfo(tokens.access_token);

    if (!userinfo || !userinfo.email) {
      return NextResponse.redirect(new URL("/?google_error=failed_userinfo", request.url));
    }

    const normalizedEmail = userinfo.email.trim().toLowerCase();
    const db = getDb();
    const encAccessToken = encryptSecret(tokens.access_token);
    const encRefreshToken = tokens.refresh_token ? encryptSecret(tokens.refresh_token) : "";
    const tokenExpiresAt = Date.now() + (tokens.expires_in || 3600) * 1000;
    const hasGmailScope = Boolean(tokens.scope && tokens.scope.includes("gmail"));

    // Scenario A: Connect Gmail on existing logged-in account
    if (decodedCookieState.intent === "connect_gmail") {
      const loggedInUser = await getCurrentUser();
      const targetUserId = loggedInUser?.id || decodedCookieState.uid;

      if (!targetUserId) {
        return NextResponse.redirect(new URL("/?google_error=unauthorized", request.url));
      }

      db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(targetUserId);
      db.prepare(
        `UPDATE student_profiles
         SET google_access_token = ?,
             google_refresh_token = CASE WHEN ? != '' THEN ? ELSE google_refresh_token END,
             google_token_expires_at = ?,
             google_gmail_connected = 1,
             smtp_user = CASE WHEN smtp_user = '' THEN ? ELSE smtp_user END,
             updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(
        encAccessToken,
        encRefreshToken,
        encRefreshToken,
        tokenExpiresAt,
        normalizedEmail,
        targetUserId
      );

      await saveServerlessStateOverlay(targetUserId);
      return NextResponse.redirect(new URL("/?tab=inbox&gmail_oauth=connected", request.url));
    }

    // Scenario B: Sign In or Register with Google
    let existingUser = db
      .prepare(
        "SELECT id, email, full_name, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone, college_branch, graduation_year, center FROM users WHERE lower(email) = ? LIMIT 1"
      )
      .get(normalizedEmail) as Record<string, unknown> | undefined;

    let userId: number;
    let userRole = "student";
    const track = decodedCookieState.track === "working_professional" ? "working_professional" : "student_passout";

    if (userinfo.email_verified !== true) {
      return NextResponse.redirect(new URL("/?google_error=email_not_verified", request.url));
    }

    if (existingUser) {
      userId = Number(existingUser.id);
      userRole = String(existingUser.role || "student");

      db.prepare(
        `UPDATE users
         SET google_sub = CASE WHEN google_sub = '' THEN ? ELSE google_sub END,
             avatar_url = CASE WHEN avatar_url = '' THEN ? ELSE avatar_url END
         WHERE id = ?`
      ).run(userinfo.sub || "", userinfo.picture || "", userId);

      if (hasGmailScope) {
        db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(userId);
        db.prepare(
          `UPDATE student_profiles
           SET google_access_token = ?,
               google_refresh_token = CASE WHEN ? != '' THEN ? ELSE google_refresh_token END,
               google_token_expires_at = ?,
               google_gmail_connected = 1,
               smtp_user = CASE WHEN smtp_user = '' THEN ? ELSE smtp_user END,
               updated_at = datetime('now')
           WHERE user_id = ?`
        ).run(
          encAccessToken,
          encRefreshToken,
          encRefreshToken,
          tokenExpiresAt,
          normalizedEmail,
          userId
        );
      }
    } else {
      // Create new authentic student account
      const randomPass = crypto.randomBytes(16).toString("hex");
      const passHash = bcrypt.hashSync(randomPass, 10);
      const fullName = (userinfo.name || normalizedEmail.split("@")[0]).trim();
      const defaultBranch =
        track === "working_professional" ? "Engineering" : "Computer Science & Engineering";

      const insertRes = db
        .prepare(
          `INSERT INTO users
            (email, password_hash, full_name, role, google_sub, avatar_url, college_branch, graduation_year, center)
           VALUES (?, ?, ?, 'student', ?, ?, ?, '2026', 'Remote / Global')`
        )
        .run(
          normalizedEmail,
          passHash,
          fullName,
          userinfo.sub || "",
          userinfo.picture || "",
          defaultBranch
        );

      userId = Number(insertRes.lastInsertRowid);
      userRole = "student";

      const headline =
        track === "working_professional"
          ? "Working Professional · Software & Cloud Engineer"
          : `${fullName} — ${defaultBranch} (Class of 2026)`;
      const planTier = track === "student_passout" ? "student_full_access" : "free_trial";

      const eduVerified = track === "student_passout" && isEducationalEmail(normalizedEmail);
      const studentVerificationStatus = eduVerified ? "verified" : "unverified";
      const studentVerifiedVia = eduVerified ? "edu_email" : "";

      db.prepare(
        `INSERT INTO student_profiles
          (user_id, headline, candidate_track, plan_tier, onboarding_completed,
           student_verification_status, student_verified_via,
           google_access_token, google_refresh_token, google_token_expires_at, google_gmail_connected,
           smtp_user, smtp_verified)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        userId,
        headline,
        track,
        planTier,
        studentVerificationStatus,
        studentVerifiedVia,
        encAccessToken,
        encRefreshToken,
        tokenExpiresAt,
        hasGmailScope ? 1 : 0,
        hasGmailScope ? normalizedEmail : "",
        0
      );

      if (track === "student_passout") {
        db.prepare(
          `INSERT OR IGNORE INTO subscriptions
            (user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit, started_at, expires_at, auto_renew, payment_method, last_transaction_ref)
           VALUES (?, 'student_full_access', 'active', 0, -1, -1, datetime('now'), datetime('now', '+365 days'), 1, 'Google OAuth Student Pass', 'OAUTH-STUDENT-ACCESS')`
        ).run(userId);
      }
    }

    // Refresh updated user snapshot
    existingUser = db
      .prepare(
        "SELECT id, email, password_hash, full_name, role, linkedin_url, linkedin_connected, naukri_url, naukri_connected, phone, college_branch, graduation_year, center FROM users WHERE id = ? LIMIT 1"
      )
      .get(userId) as Record<string, unknown> | undefined;

    await setSessionCookie(userId, userRole, existingUser);
    await saveServerlessStateOverlay(userId);

    if (hasGmailScope) {
      return NextResponse.redirect(new URL("/?tab=inbox&gmail_oauth=connected", request.url));
    }
    return NextResponse.redirect(new URL("/", request.url));
  } catch (err) {
    console.error("[GoogleOAuth Callback Error]:", err);
    return NextResponse.redirect(
      new URL(`/?google_error=${encodeURIComponent(err instanceof Error ? err.message : "oauth_failed")}`, request.url)
    );
  }
}
