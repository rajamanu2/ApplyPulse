import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { analyzeAtsForStudent } from "@/lib/ats-analyzer";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "student") {
      return NextResponse.json({ error: "Student account required" }, { status: 403 });
    }

    const url = new URL(request.url);
    const jobIdParam = url.searchParams.get("jobId");
    const parsedJobId =
      jobIdParam && /^\d+$/.test(jobIdParam.trim()) ? Number(jobIdParam.trim()) : undefined;

    const analysis = analyzeAtsForStudent(user.id, {
      jobId: parsedJobId,
    });

    return NextResponse.json(
      { ok: true, ...analysis },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[API /api/student/ats-analyze GET] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to analyze ATS score" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "student") {
      return NextResponse.json({ error: "Student account required" }, { status: 403 });
    }

    const rawBody = await request.json().catch(() => ({}));
    const body = (
      rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) ? rawBody : {}
    ) as {
      jobId?: number | string | null;
      customJobTitle?: string;
      customCompany?: string;
      customJdText?: string;
      customResumeText?: string;
    };

    const numericJobId =
      typeof body.jobId === "number" && Number.isFinite(body.jobId) && body.jobId > 0
        ? body.jobId
        : typeof body.jobId === "string" && /^\d+$/.test(body.jobId.trim())
          ? Number(body.jobId.trim())
          : undefined;

    const analysis = analyzeAtsForStudent(user.id, {
      jobId: numericJobId,
      customJobTitle: typeof body.customJobTitle === "string" ? body.customJobTitle : undefined,
      customCompany: typeof body.customCompany === "string" ? body.customCompany : undefined,
      customJdText: typeof body.customJdText === "string" ? body.customJdText : undefined,
      customResumeText:
        typeof body.customResumeText === "string" ? body.customResumeText : undefined,
    });

    return NextResponse.json(
      { ok: true, ...analysis },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[API /api/student/ats-analyze POST] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to analyze ATS score" },
      { status: 500 }
    );
  }
}
