import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`track:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const rawPath = cleanStr(body.path, 200);
  if (!rawPath || !rawPath.startsWith("/") || rawPath.startsWith("/api")) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const visitorId = cleanStr(body.visitorId, 80) || `anon_${ip.slice(0, 32)}`;
  const referrer = cleanStr(body.referrer, 300);
  const utmSource = cleanStr(body.utmSource, 100);
  const utmMedium = cleanStr(body.utmMedium, 100);
  const utmCampaign = cleanStr(body.utmCampaign, 100);
  const userAgent = cleanStr(request.headers.get("user-agent"), 240);

  let userId: number | null = null;
  try {
    const user = await getCurrentUser();
    if (user?.role === "admin") {
      // Do not inflate public website traffic with admin dashboard views
      return NextResponse.json({ ok: true, skipped: "admin" });
    }
    if (user?.id) {
      userId = user.id;
    }
  } catch {
    // Anonymous visit
  }

  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO page_views (visitor_id, path, referrer, utm_source, utm_medium, utm_campaign, user_agent, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(visitorId, rawPath, referrer, utmSource, utmMedium, utmCampaign, userAgent, userId);
  } catch (err) {
    console.error("[track] Failed inserting page_view:", err);
  }

  return NextResponse.json({ ok: true });
}
