import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import {
  buildGoogleAuthUrl,
  isGoogleOAuthConfigured,
  resolveGoogleRedirectUri,
  GOOGLE_STATE_COOKIE_NAME,
  encodeOAuthState,
} from "@/lib/google-oauth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const intent = url.searchParams.get("intent") || "login";
  const track = url.searchParams.get("track") || "student_passout";
  const gmailParam = url.searchParams.get("gmail") || "0";

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(new URL("/?google_error=not_configured", request.url));
  }

  const currentUser = await getCurrentUser();
  if (intent === "connect_gmail" && !currentUser) {
    return NextResponse.redirect(new URL("/?google_error=unauthorized", request.url));
  }

  const includeGmailScopes = intent === "connect_gmail" || gmailParam === "1";
  const nonce = crypto.randomBytes(16).toString("hex");

  const statePayload = {
    nonce,
    intent,
    track,
    uid: currentUser ? currentUser.id : null,
    includeGmailScopes,
    ts: Date.now(),
  };

  const signedState = encodeOAuthState(statePayload);
  const redirectUri = resolveGoogleRedirectUri(request.url);
  const authUrl = buildGoogleAuthUrl({
    redirectUri,
    state: signedState,
    includeGmailScopes,
  });

  const store = await cookies();
  const isSecure = Boolean(process.env.VERCEL || process.env.COOKIE_SECURE === "true");

  store.set(GOOGLE_STATE_COOKIE_NAME, signedState, {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 15, // 15 minutes TTL
  });

  return NextResponse.redirect(authUrl);
}
