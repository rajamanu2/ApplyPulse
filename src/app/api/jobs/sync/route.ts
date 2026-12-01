import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { syncOpenJobsFromApis } from "@/lib/job-engine";

export const maxDuration = 60;

export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await syncOpenJobsFromApis();
  return NextResponse.json({ ok: true, ...result });
}
