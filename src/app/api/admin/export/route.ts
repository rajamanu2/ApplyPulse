import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { inferJobCategory } from "@/lib/rn-centers";

function csvEscape(val: unknown): string {
  let s = String(val ?? "");
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const centerFilter = (searchParams.get("center") || "all").trim();

  const db = getDb();
  const baseQuery = `SELECT u.full_name, u.email, u.center, u.college_branch, u.graduation_year,
              a.company, a.role_title, a.job_category, a.channel, a.match_score, a.status,
              a.hr_replied, a.reply_summary, a.reply_received_at,
              a.interview_round, a.interview_date, a.interview_mode,
              a.placed_ctc, a.placed_at, a.recipient_email, a.applied_at
       FROM applications a
       JOIN users u ON u.id = a.student_id`;
  const rows =
    centerFilter === "all"
      ? db.prepare(`${baseQuery} ORDER BY a.id DESC`).all()
      : db
          .prepare(
            `${baseQuery}
             WHERE LOWER(TRIM(COALESCE(NULLIF(u.center, ''), 'Remote / Global'))) = LOWER(TRIM(?))
             ORDER BY a.id DESC`
          )
          .all(centerFilter);

  const header = [
    "Student Name",
    "Student Email",
    "RN Center",
    "Branch",
    "Batch",
    "Company",
    "Role",
    "Job Category",
    "Channel",
    "Match Score (%)",
    "Status",
    "HR Replied",
    "HR Reply Summary",
    "Reply Received At",
    "Interview Round",
    "Interview Date",
    "Interview Mode",
    "Placed CTC",
    "Placed At",
    "HR Email",
    "Applied At",
  ];

  const lines = [
    header.map(csvEscape).join(","),
    ...rows.map((r) =>
      [
        r.full_name,
        r.email,
        r.center || "Remote / Global",
        r.college_branch,
        r.graduation_year,
        r.company,
        r.role_title,
        r.job_category || inferJobCategory(String(r.role_title), String(r.company)),
        r.channel,
        r.match_score,
        r.status,
        r.hr_replied ? "Yes" : "No",
        r.reply_summary || "",
        r.reply_received_at || "",
        r.interview_round || "",
        r.interview_date || "",
        r.interview_mode || "",
        r.placed_ctc || "",
        r.placed_at || "",
        r.recipient_email,
        r.applied_at,
      ]
        .map(csvEscape)
        .join(",")
    ),
  ];

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rn_placement_report_${new Date()
        .toISOString()
        .slice(0, 10)}.csv"`,
    },
  });
  } catch (err) {
    console.error("[API /api/admin/export GET] Error:", err);
    return NextResponse.json(
      { error: "Failed to export placement report" },
      { status: 500 }
    );
  }
}
