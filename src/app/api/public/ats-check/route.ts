import { NextRequest, NextResponse } from "next/server";
import { analyzeResumeTextAts } from "@/lib/ats-analyzer";

export async function POST(req: NextRequest) {
  let body: { resumeText?: unknown; targetRole?: unknown; jobDescription?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  try {
    const resumeText = String(body?.resumeText || "").trim();
    const targetRole = String(body?.targetRole || "").trim();
    const jobDescription = String(body?.jobDescription || "").trim();

    if (resumeText.length < 80) {
      return NextResponse.json(
        { ok: false, error: "Please paste at least 80 characters of your resume text." },
        { status: 400 }
      );
    }

    const analysis = analyzeResumeTextAts(resumeText, {
      targetRole: targetRole || undefined,
      jobDescription: jobDescription || undefined,
      hasExplicitJd: jobDescription.length > 0,
    });

    const matchedKeywords = Array.from(
      new Set([...analysis.matchedKeywords, ...analysis.extractedSkills])
    ).slice(0, 18);

    const missingKeywords = Array.from(
      new Set([...analysis.missingCriticalKeywords, ...analysis.missingBonusKeywords])
    ).slice(0, 14);

    return NextResponse.json(
      {
        ok: true,
        result: {
          overallScore: analysis.overallScore,
          grade: analysis.grade,
          passProbabilityPct: analysis.passProbabilityPct,
          wordCount: analysis.wordCount,
          pillars: analysis.pillars,
          matchedKeywords,
          missingKeywords,
          formatChecks: analysis.formatChecks,
          quickFixes: analysis.quickFixes,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not analyze resume text. Please try again." },
      { status: 500 }
    );
  }
}
