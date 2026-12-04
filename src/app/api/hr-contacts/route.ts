import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getStudentProfileById, scoreHrContactForStudent } from "@/lib/job-engine";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();

  const db = getDb();
  const profile = user.role === "student" ? getStudentProfileById(user.id) : null;

  const sentMap = new Map<number, string>();
  if (user.role === "student") {
    const rows = db
      .prepare(
        "SELECT hr_contact_id, status FROM applications WHERE student_id = ? AND hr_contact_id IS NOT NULL"
      )
      .all(user.id);
    for (const r of rows) {
      sentMap.set(Number(r.hr_contact_id), String(r.status));
    }
  }

  const rows = db.prepare("SELECT * FROM hr_contacts ORDER BY id ASC").all();
  let contacts = rows.map((r) => {
    const contact = {
      id: Number(r.id),
      company: String(r.company),
      company_type: String(r.company_type),
      location: String(r.location),
      primary_email: String(r.primary_email),
      other_emails: String(r.other_emails),
      careers_url: String(r.careers_url),
      email_type: String(r.email_type),
      notes: String(r.notes),
      source: String(r.source),
      source_file: String(r.source_file),
      application_status: sentMap.get(Number(r.id)) || null,
    };

    const match = profile
      ? scoreHrContactForStudent(contact, profile)
      : { score: 80, matchedSkills: [], suggestedRole: "Software & Technology Role" };

    return {
      ...contact,
      match_score: match.score,
      matched_skills: match.matchedSkills,
      suggested_role: match.suggestedRole,
    };
  });

  if (q) {
    contacts = contacts.filter((c) =>
      `${c.company} ${c.company_type} ${c.location} ${c.primary_email} ${c.notes}`
        .toLowerCase()
        .includes(q)
    );
  }

  contacts.sort((a, b) => b.match_score - a.match_score || b.id - a.id);

  return NextResponse.json({ contacts, total: contacts.length });
  } catch (err) {
    console.error("[API /api/hr-contacts GET] Error:", err);
    return NextResponse.json({ error: "Failed to load HR contacts" }, { status: 500 });
  }
}
