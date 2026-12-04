import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      company?: string;
      location?: string;
      salary?: string;
      description?: string;
      tags?: string[];
      apply_url?: string;
      hr_email?: string;
      remote?: boolean;
    };

    const title = (body.title || "").trim();
    const company = (body.company || "").trim();
    if (!title || !company) {
      return NextResponse.json({ error: "Job title and company are required." }, { status: 400 });
    }

    const db = getDb();
    const externalId = `admin-campus-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const res = db
      .prepare(
        `INSERT INTO jobs (external_id, source, title, company, location, remote, salary, description, tags_json, apply_url, hr_email)
         VALUES (?, 'campus_drive', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        externalId,
        title,
        company,
        (body.location || "On-Campus / India").trim(),
        body.remote ? 1 : 0,
        (body.salary || "Competitive").trim(),
        (body.description || "").trim(),
        JSON.stringify(Array.isArray(body.tags) ? body.tags : []),
        (body.apply_url || "").trim(),
        (body.hr_email || "").trim()
      );

    return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create job posting" },
      { status: 500 }
    );
  }
}
