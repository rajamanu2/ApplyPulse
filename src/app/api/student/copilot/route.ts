import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStudentProfileById } from "@/lib/job-engine";
import { generateCareerCopilotKit } from "@/lib/career-copilot";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = getStudentProfileById(user.id);
    if (!profile) {
      return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const jobIdParam = searchParams.get("jobId");
    const customJobTitle = searchParams.get("customJobTitle") || undefined;
    const customCompany = searchParams.get("customCompany") || undefined;

    const kit = generateCareerCopilotKit(user.id, {
      jobId: jobIdParam ? Number(jobIdParam) : undefined,
      customJobTitle,
      customCompany,
    });

    if (!kit) {
      return NextResponse.json({ error: "Unable to generate Career Copilot kit" }, { status: 500 });
    }

    return NextResponse.json(kit);
  } catch (err) {
    console.error("[API /api/student/copilot GET] Error:", err);
    return NextResponse.json({ error: "Failed to generate Career Copilot kit" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = getStudentProfileById(user.id);
    if (!profile) {
      return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
    }

    const rawBody = await request.json().catch(() => ({}));
    const body = (
      rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) ? rawBody : {}
    ) as {
      jobId?: number | string | null;
      customJobTitle?: string;
      customCompany?: string;
      customJdText?: string;
      customLocation?: string;
    };

    const parsedJobId = Number(body.jobId);
    const kit = generateCareerCopilotKit(user.id, {
      jobId: Number.isFinite(parsedJobId) && parsedJobId > 0 ? parsedJobId : undefined,
      customJobTitle: typeof body.customJobTitle === "string" ? body.customJobTitle : undefined,
      customCompany: typeof body.customCompany === "string" ? body.customCompany : undefined,
      customJdText: typeof body.customJdText === "string" ? body.customJdText : undefined,
      customLocation: typeof body.customLocation === "string" ? body.customLocation : undefined,
    });

    if (!kit) {
      return NextResponse.json({ error: "Unable to generate Career Copilot kit" }, { status: 500 });
    }

    return NextResponse.json(kit);
  } catch (err) {
    console.error("[API /api/student/copilot POST] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate Career Copilot kit" },
      { status: 500 }
    );
  }
}
