import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  getStudentProfileById,
  safeJsonArray,
  scoreJobForStudent,
  syncOpenJobsFromApis,
} from "@/lib/job-engine";
import { classifyJobExperienceTier } from "@/lib/track-regulation";

export const dynamic = "force-dynamic";

declare global {
  // eslint-disable-next-line no-var
  var __apcInitialJobsSynced: boolean | undefined;
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();

  // Ensure all 125 platforms are populated automatically without needing a manual sync click first
  const distinctSources = (
    db.prepare("SELECT COUNT(DISTINCT source) as c FROM jobs").get() as { c: number }
  ).c;
  if (distinctSources < 115 && !globalThis.__apcInitialJobsSynced) {
    globalThis.__apcInitialJobsSynced = true;
    await syncOpenJobsFromApis();
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const source = (searchParams.get("source") || "all").trim();

  const profile = user.role === "student" ? getStudentProfileById(user.id) : null;

  const appliedMap = new Map<number, string>();
  if (user.role === "student") {
    const appRows = db
      .prepare("SELECT job_id, status FROM applications WHERE student_id = ? AND job_id IS NOT NULL")
      .all(user.id);
    for (const r of appRows) {
      appliedMap.set(Number(r.job_id), String(r.status));
    }
  }

  const rows = db.prepare("SELECT * FROM jobs ORDER BY id DESC LIMIT 3000").all();
  let jobs = rows.map((r) => {
    const jobObj = {
      id: Number(r.id),
      external_id: String(r.external_id),
      source: String(r.source),
      title: String(r.title),
      company: String(r.company),
      location: String(r.location),
      remote: Boolean(r.remote),
      salary: String(r.salary),
      description: String(r.description),
      tags: safeJsonArray(r.tags_json),
      apply_url: String(r.apply_url),
      hr_email: String(r.hr_email || ""),
      posted_at: String(r.posted_at),
      application_status: appliedMap.get(Number(r.id)) || null,
    };

    const match = profile
      ? scoreJobForStudent(jobObj, profile)
      : { score: 75, matchedSkills: jobObj.tags.slice(0, 3), reasons: [] };
    const tierInfo = classifyJobExperienceTier(jobObj);

    return {
      ...jobObj,
      match_score: match.score,
      matched_skills: match.matchedSkills,
      match_reasons: match.reasons,
      experience_tier: tierInfo.tier,
      experience_tier_reason: tierInfo.reason,
      student_eligible:
        profile?.candidate_track === "student_passout"
          ? tierInfo.tier === "entry_student"
          : true,
    };
  });

  if (source !== "all") {
    jobs = jobs.filter((j) => j.source === source);
  }
  if (q) {
    jobs = jobs.filter((j) =>
      `${j.title} ${j.company} ${j.location} ${j.tags.join(" ")}`.toLowerCase().includes(q)
    );
  }

  jobs.sort((a, b) => b.match_score - a.match_score || b.id - a.id);

  return NextResponse.json({ jobs, total: jobs.length });
  } catch (err) {
    console.error("[API /api/jobs GET] Error:", err);
    return NextResponse.json({ error: "Failed to load jobs" }, { status: 500 });
  }
}
