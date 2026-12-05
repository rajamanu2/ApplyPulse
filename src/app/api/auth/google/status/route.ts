import { NextResponse } from "next/server";
import { isGoogleOAuthConfigured, resolveGoogleRedirectUri } from "@/lib/google-oauth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const configured = isGoogleOAuthConfigured();
  const callbackUrl = resolveGoogleRedirectUri(request.url);
  let requestOrigin = "http://localhost:3000";
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    // ignore invalid request url
  }
  const appOrigin = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    requestOrigin
  ).replace(/\/+$/, "");

  const localOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin)
    ? requestOrigin
    : "http://localhost:3000";

  return NextResponse.json({
    ok: true,
    configured,
    callbackUrl,
    callbackUrlLocal: `${localOrigin}/api/auth/google/callback`,
    callbackUrlProd: `${appOrigin}/api/auth/google/callback`,
  });
}
