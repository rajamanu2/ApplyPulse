import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { runAutoApplyWorkflow, syncOpenJobsFromApis } from "@/lib/job-engine";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";

export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let sourceFilter = "all";
  let categoryFilter = "all";
  let syncFirst = false;

  try {
    const body = (await request.json()) as {
      source?: string;
      category?: string;
      syncFirst?: boolean;
    };
    if (typeof body?.source === "string" && body.source.trim()) {
      sourceFilter = body.source.trim();
    }
    if (typeof body?.category === "string" && body.category.trim()) {
      categoryFilter = body.category.trim();
    }
    if (body?.syncFirst === true) {
      syncFirst = true;
    }
  } catch {
    // Empty body is fine
  }

  if (syncFirst) {
    await syncOpenJobsFromApis();
  }

  const result = await runAutoApplyWorkflow(
    user.role === "admin" ? `admin:${user.email}` : `student:${user.email}`,
    user.role === "student" ? user.id : undefined,
    sourceFilter,
    categoryFilter
  );

  if (user.role === "student") {
    await saveServerlessStateOverlay(user.id);
  }

  return NextResponse.json({ ok: true, ...result });
}
