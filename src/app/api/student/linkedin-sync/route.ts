import { NextResponse } from "next/server";
import { getCurrentUser, setSessionCookie } from "@/lib/auth";
import {
  ensureLinkedInProfileSync,
  LinkedInProfileRecord,
  syncLinkedInProfileForStudent,
} from "@/lib/linkedin-profile";
import { getStudentProfileById } from "@/lib/job-engine";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import { getDb } from "@/lib/db";
import { detectWorkingProfessionalSignals } from "@/lib/track-regulation";
import {
  downgradeToWorkingProfessional,
  findExistingWorkProIdentityMatch,
} from "@/lib/track-enforcement";

function enforceLinkedInTrackGuard(
  userId: number,
  linkedinProfile: LinkedInProfileRecord
) {
  const db = getDb();
  const row = db
    .prepare("SELECT candidate_track FROM student_profiles WHERE user_id = ? LIMIT 1")
    .get(userId) as { candidate_track?: string } | undefined;
  if (row?.candidate_track === "working_professional") return;

  const experiences = Array.isArray(linkedinProfile.experience)
    ? linkedinProfile.experience.map((exp) => ({
        title: exp.title,
        company: exp.company,
        duration: exp.duration,
        is_current: /present|current/i.test(String(exp.duration || "")),
      }))
    : [];

  const signalResult = detectWorkingProfessionalSignals({
    headline: linkedinProfile.headline,
    linkedin_experiences: experiences,
  });
  const identityMatch = findExistingWorkProIdentityMatch(db, {
    linkedinUrl: linkedinProfile.publicUrl,
    excludeUserId: userId,
  });

  if (signalResult.isWorkingPro || identityMatch.matched) {
    const reason = identityMatch.matched
      ? `LinkedIn profile matched existing working professional (${identityMatch.reason})`
      : `LinkedIn experience signals detected: ${signalResult.reasons.join(", ")}`;
    downgradeToWorkingProfessional(db, userId, reason, {
      type: "linkedin_sync_downgrade",
      reason,
    });
  }
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "student") {
      return NextResponse.json({ error: "Student login required" }, { status: 401 });
    }

    const linkedinProfile = ensureLinkedInProfileSync(user.id);
    return NextResponse.json({ linkedinProfile });
  } catch (err) {
    console.error("[API /api/student/linkedin-sync GET] Error:", err);
    return NextResponse.json({ error: "Failed to load LinkedIn profile" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student login required" }, { status: 401 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const linkedinUrl = String(formData.get("linkedinUrl") || "").trim();
      const file = formData.get("file");

      let pdfBuffer: Buffer | undefined;
      let pdfFilename: string | undefined;
      if (file && file instanceof File && file.size > 0) {
        const MAX_LINKEDIN_PDF_BYTES = 10 * 1024 * 1024;
        if (file.size > MAX_LINKEDIN_PDF_BYTES) {
          return NextResponse.json(
            { error: "Uploaded LinkedIn PDF must be under 10 MB." },
            { status: 400 }
          );
        }
        const isPdfMime = !file.type || file.type === "application/pdf";
        const isPdfExt = /\.pdf$/i.test(file.name || "");
        if (!isPdfMime || !isPdfExt) {
          return NextResponse.json(
            { error: "Only PDF files (.pdf) are accepted for LinkedIn profile import." },
            { status: 400 }
          );
        }
        pdfBuffer = Buffer.from(await file.arrayBuffer());
        pdfFilename = file.name;
      }

      const linkedinProfile = await syncLinkedInProfileForStudent(user.id, {
        linkedinUrl: linkedinUrl || undefined,
        pdfBuffer,
        pdfFilename,
      });
      enforceLinkedInTrackGuard(user.id, linkedinProfile);
      const profile = getStudentProfileById(user.id);
      await setSessionCookie(user.id, user.role);
      await saveServerlessStateOverlay(user.id);
      return NextResponse.json({ ok: true, linkedinProfile, profile });
    }

    const body = (await request.json()) as {
      linkedinUrl?: string;
      pastedText?: string;
      livePayload?: Partial<LinkedInProfileRecord>;
    };

    const linkedinProfile = await syncLinkedInProfileForStudent(user.id, {
      linkedinUrl: body.linkedinUrl,
      pastedText: body.pastedText,
      livePayload: body.livePayload,
    });
    enforceLinkedInTrackGuard(user.id, linkedinProfile);
    const profile = getStudentProfileById(user.id);
    await setSessionCookie(user.id, user.role);
    await saveServerlessStateOverlay(user.id);
    return NextResponse.json({ ok: true, linkedinProfile, profile });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to sync LinkedIn profile";
    const status = /could not extract readable text/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
