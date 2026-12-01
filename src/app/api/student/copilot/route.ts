import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStudentProfileById } from "@/lib/job-engine";
import { generateCareerCopilotKit } from "@/lib/career-copilot";

export async function GET(request: Request) {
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
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = getStudentProfileById(user.id);
  if (!profile) {
    return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      jobId?: number | null;
      customJobTitle?: string;
      customCompany?: string;
      customJdText?: string;
      customLocation?: string;
    };

    const kit = generateCareerCopilotKit(user.id, {
      jobId: body.jobId ? Number(body.jobId) : undefined,
      customJobTitle: body.customJobTitle,
      customCompany: body.customCompany,
      customJdText: body.customJdText,
      customLocation: body.customLocation,
    });

    if (!kit) {
      return NextResponse.json({ error: "Unable to generate Career Copilot kit" }, { status: 500 });
    }

    return NextResponse.json(kit);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate Career Copilot kit" },
      { status: 500 }
    );
  }
}
