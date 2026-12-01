import { NextResponse } from "next/server";
import { isGoogleOAuthConfigured, resolveGoogleRedirectUri } from "@/lib/google-oauth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const configured = isGoogleOAuthConfigured();
  const callbackUrl = resolveGoogleRedirectUri(request.url);

  return NextResponse.json({
    ok: true,
    configured,
    callbackUrl,
    callbackUrlLocal: "http://localhost:3000/api/auth/google/callback",
    callbackUrlProd: "https://student-job-portal-kappa.vercel.app/api/auth/google/callback",
  });
}
