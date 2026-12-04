import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import * as XLSX from "xlsx";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  const sampleCsv = [
    "Full Name,Email,RN Center,Branch,Batch,Phone,Skills,Target Roles,Password",
    '"Ananya Reddy","ananya.rn@gmail.com","Paderu","B.Tech CSE","2026","+91 9876543210","Salesforce, SQL, JavaScript","Salesforce Administrator, CRM Analyst","RNStudent@2026"',
    '"Kiran Kumar","kiran.rn@gmail.com","Koyyuru","B.Tech ECE","2026","+91 9876543211","React, Node.js, SQL","Full Stack Developer, Software Engineer","RNStudent@2026"',
    '"Divya Sri","divya.rn@gmail.com","Chintapalli","B.Tech IT","2026","+91 9876543212","Python, SQL, Power BI","Data Analyst, Cloud Associate","RNStudent@2026"',
    '"Suresh Babu","suresh.rn@gmail.com","Araku","B.Tech CSE","2026","+91 9876543213","Salesforce, Apex, LWC","Salesforce Developer","RNStudent@2026"',
    '"Lakshmi Devi","lakshmi.rn@gmail.com","Pedabayalu","B.Sc CS","2026","+91 9876543214","Java, SQL, Testing","Software Engineer Trainee","RNStudent@2026"',
  ].join("\n");

  return new NextResponse(sampleCsv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="RN_300_Students_Onboarding_Template.csv"',
    },
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload an Excel (.xlsx) or CSV (.csv) student roster." },
        { status: 400 }
      );
    }

    const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
    const lowerName = (file.name || "").toLowerCase();
    if (!/\.(xlsx|xls|csv)$/i.test(lowerName)) {
      return NextResponse.json(
        { error: "Unsupported file type. Please upload a .xlsx, .xls, or .csv file." },
        { status: 400 }
      );
    }
    if (file.size <= 0 || file.size > MAX_IMPORT_BYTES) {
      return NextResponse.json(
        { error: "File must be non-empty and under 10 MB." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const wb = XLSX.read(buffer, { type: "buffer" });
    if (!wb.SheetNames || wb.SheetNames.length === 0) {
      return NextResponse.json(
        { error: "Uploaded spreadsheet contains no worksheets." },
        { status: 400 }
      );
    }
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: "" });

    const db = getDb();
    const defaultHash = bcrypt.hashSync("RNStudent@2026", 8);

    const insertUser = db.prepare(
      `INSERT OR IGNORE INTO users
        (email, password_hash, full_name, role, phone, college_branch, graduation_year, center)
       VALUES (?, ?, ?, 'student', ?, ?, ?, ?)`
    );
    const insertProfile = db.prepare(
      `INSERT OR IGNORE INTO student_profiles
        (user_id, headline, skills_json, target_roles_json, preferred_locations_json, auto_apply_enabled, onboarding_completed)
       VALUES (?, ?, ?, ?, ?, 1, 0)`
    );

    let created = 0;
    let skipped = 0;

    db.exec("BEGIN");
    try {
      for (const row of rows) {
        const norm: Record<string, string> = {};
        for (const [k, v] of Object.entries(row)) {
          norm[k.trim().toLowerCase()] = String(v ?? "").trim();
        }

        const fullName = norm["full name"] || norm["name"] || norm["student name"] || "";
        const email = (norm["email"] || norm["email address"] || "").toLowerCase();
        if (!fullName || !email || !email.includes("@")) {
          skipped++;
          continue;
        }

        const center = norm["rn center"] || norm["center"] || norm["campus"] || "Paderu";
        const branch = norm["branch"] || norm["degree"] || norm["college branch"] || "B.Tech";
        const batch = norm["batch"] || norm["graduation year"] || norm["year"] || "2026";
        const phone = norm["phone"] || norm["mobile"] || "";
        const rawPass = norm["password"] || "";
        const passHash =
          rawPass && rawPass !== "RNStudent@2026" ? bcrypt.hashSync(rawPass, 8) : defaultHash;

        const skills = (norm["skills"] || "JavaScript, SQL")
          .split(/[,;|]/)
          .map((s) => s.trim())
          .filter(Boolean);
        const roles = (norm["target roles"] || norm["roles"] || "Software Engineer, Salesforce Administrator")
          .split(/[,;|]/)
          .map((s) => s.trim())
          .filter(Boolean);

        const res = insertUser.run(email, passHash, fullName, phone, branch, batch, center);
        if (res.changes > 0) {
          const uid = Number(res.lastInsertRowid);
          insertProfile.run(
            uid,
            `${fullName} — ${center} RN Center`,
            JSON.stringify(skills),
            JSON.stringify(roles),
            JSON.stringify(["Bengaluru", "Hyderabad", "Pune", "Remote"])
          );
          created++;
        } else {
          skipped++;
        }
      }
      db.exec("COMMIT");
    } catch (txErr) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // ignore rollback error
      }
      throw txErr;
    }

    return NextResponse.json({
      ok: true,
      filename: file.name,
      created,
      skipped,
      totalRows: rows.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bulk student import failed" },
      { status: 500 }
    );
  }
}
