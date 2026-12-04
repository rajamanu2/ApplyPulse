import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStudentProfileById } from "@/lib/job-engine";
import { resolveCandidateResumeAttachment } from "@/lib/pdf-resume-builder";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { userId } = await context.params;
    const targetId = Number(userId);
    if (!Number.isFinite(targetId) || targetId <= 0) {
      return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
    }

    if (user.role !== "admin" && user.id !== targetId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const profile = getStudentProfileById(targetId);
    if (!profile && user.role === "admin") {
      return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
    }
    const attachment = resolveCandidateResumeAttachment(targetId, profile, user);

    return new NextResponse(new Uint8Array(attachment.bytes), {
      status: 200,
      headers: {
        "Content-Type": attachment.contentType,
        "Content-Length": String(attachment.bytes.byteLength),
        "Content-Disposition": `attachment; filename="${attachment.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[API /api/student/resume/[userId] GET] Error:", error);
    return NextResponse.json({ error: "Failed to load student resume" }, { status: 500 });
  }
}
