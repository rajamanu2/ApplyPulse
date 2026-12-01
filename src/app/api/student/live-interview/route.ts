import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  abandonInterviewSession,
  encodeInterviewSessionToken,
  getInterviewDashboardState,
  restoreInterviewSessionFromToken,
  skipInterviewQuestion,
  startInterviewStageSession,
  submitInterviewAnswer,
  unlockStageForUser,
} from "@/lib/live-interview-engine";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const jobIdParam = searchParams.get("jobId");
    const customRole = searchParams.get("customRole") || undefined;
    const customCompany = searchParams.get("customCompany") || undefined;

    const state = getInterviewDashboardState(user.id, {
      jobId: jobIdParam ? Number(jobIdParam) : undefined,
      customRole,
      customCompany,
    });

    if (!state) {
      return NextResponse.json(
        { ok: false, error: "Candidate profile not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(state);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to load live interview studio",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      level?: number;
      jobId?: number | null;
      customRole?: string;
      customCompany?: string;
      unlockForPractice?: boolean;
      sessionId?: number;
      sessionToken?: string;
      answerText?: string;
      durationSec?: number;
      usedVoice?: boolean;
    };

    const action = String(body.action || "").trim();

    if (action === "start_stage") {
      const level = Number(body.level || 1);
      const started = startInterviewStageSession(user.id, {
        level,
        jobId: body.jobId ? Number(body.jobId) : undefined,
        customRole: body.customRole,
        customCompany: body.customCompany,
        unlockForPractice: Boolean(body.unlockForPractice),
      });
      const sessionToken =
        started.sessionToken || encodeInterviewSessionToken(started.session.id, user.id);
      if (body.unlockForPractice) {
        await saveServerlessStateOverlay(user.id);
      }
      return NextResponse.json({ ...started, sessionToken });
    }

    if (action === "submit_answer") {
      const restoredSessionId = restoreInterviewSessionFromToken(body.sessionToken, user.id);
      const effectiveSessionId = restoredSessionId ?? (body.sessionId ? Number(body.sessionId) : 0);
      if (!effectiveSessionId) {
        return NextResponse.json(
          { ok: false, error: "Missing sessionId for submit_answer" },
          { status: 400 }
        );
      }
      const submitted = submitInterviewAnswer(user.id, {
        sessionId: effectiveSessionId,
        answerText: String(body.answerText || ""),
        durationSec: body.durationSec ? Number(body.durationSec) : undefined,
        usedVoice: Boolean(body.usedVoice),
      });
      if (submitted.sessionCompleted) {
        await saveServerlessStateOverlay(user.id);
      }
      return NextResponse.json(submitted);
    }

    if (action === "skip_question") {
      const restoredSessionId = restoreInterviewSessionFromToken(body.sessionToken, user.id);
      const effectiveSessionId = restoredSessionId ?? (body.sessionId ? Number(body.sessionId) : 0);
      if (!effectiveSessionId) {
        return NextResponse.json(
          { ok: false, error: "Missing sessionId for skip_question" },
          { status: 400 }
        );
      }
      const skipped = skipInterviewQuestion(user.id, effectiveSessionId);
      if (skipped.sessionCompleted) {
        await saveServerlessStateOverlay(user.id);
      }
      return NextResponse.json(skipped);
    }

    if (action === "abandon_session" || action === "exit_session") {
      const restoredSessionId = restoreInterviewSessionFromToken(body.sessionToken, user.id);
      const effectiveSessionId =
        restoredSessionId ?? (body.sessionId ? Number(body.sessionId) : undefined);
      const abandoned = abandonInterviewSession(user.id, effectiveSessionId);
      return NextResponse.json(abandoned);
    }

    if (action === "unlock_stage") {
      const unlocked = unlockStageForUser(user.id, Number(body.level || 1));
      await saveServerlessStateOverlay(user.id);
      return NextResponse.json(unlocked);
    }

    return NextResponse.json(
      {
        ok: false,
        error: `Unsupported live-interview action: "${action}". Expected start_stage, submit_answer, skip_question, abandon_session, or unlock_stage.`,
      },
      { status: 400 }
    );
  } catch (err) {
    const statusCode =
      err && typeof err === "object" && "statusCode" in err && typeof err.statusCode === "number"
        ? err.statusCode
        : 500;
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Live interview engine error",
      },
      { status: statusCode }
    );
  }
}
