import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStudentProfileById } from "@/lib/job-engine";
import { resolveCandidateResumeAttachment } from "@/lib/pdf-resume-builder";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ userId: string }> }
) {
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
}
