import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser, setSessionCookie } from "@/lib/auth";
import { getDb, RESUMES_DIR } from "@/lib/db";
import {
  extractSkillsFromText,
  extractStructuredFieldsFromResume,
  extractTextFromBuffer,
  inferRolesFromSkills,
  isCorruptedFieldValue,
  normalizeAndDedupeSkills,
} from "@/lib/resume-parser";
import { getStudentProfileById } from "@/lib/job-engine";
import { syncLinkedInProfileForStudent } from "@/lib/linkedin-profile";
import { saveServerlessStateOverlay } from "@/lib/serverless-sync";
import {
  computeResumeHash,
  detectWorkingProfessionalSignals,
} from "@/lib/track-regulation";
import {
  downgradeToWorkingProfessional,
  findExistingWorkProIdentityMatch,
} from "@/lib/track-enforcement";

export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a resume file (.pdf, .txt, .docx)." },
        { status: 400 }
      );
    }

    if (file.size <= 0) {
      return NextResponse.json(
        { error: "Uploaded resume file is empty (0 bytes). Please upload a valid PDF, DOCX, or TXT file." },
        { status: 400 }
      );
    }

    const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Resume file is too large (max 5 MB)." },
        { status: 400 }
      );
    }

    const lowerName = file.name.toLowerCase();
    if (![".pdf", ".docx", ".txt", ".md"].some((ext) => lowerName.endsWith(ext))) {
      return NextResponse.json(
        { error: "Unsupported file type. Please upload PDF, DOCX, or TXT." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.byteLength <= 0) {
      return NextResponse.json(
        { error: "Uploaded resume file is empty (0 bytes). Please upload a valid PDF, DOCX, or TXT file." },
        { status: 400 }
      );
    }

    // Persist actual resume file to disk so it can be attached to real HR emails & downloaded by Admin
    if (!fs.existsSync(RESUMES_DIR)) {
      fs.mkdirSync(RESUMES_DIR, { recursive: true });
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const savedPath = path.join(RESUMES_DIR, `student_${user.id}_${safeName}`);
    fs.writeFileSync(savedPath, buffer);

    const extractedText = extractTextFromBuffer(buffer, file.name);
    const structured = extractStructuredFieldsFromResume(extractedText);
    const detectedSkills = normalizeAndDedupeSkills(extractSkillsFromText(extractedText));
    const roleHint = [structured.headline, structured.currentDesignation].filter(Boolean).join(" | ");
    const suggestedRoles = inferRolesFromSkills(detectedSkills, roleHint);

    const db = getDb();
    db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(user.id);

    // Self-heal any previously corrupted college_branch (e.g. bEe$2mfY from legacy .docx parsing)
    const curUserRow = db
      .prepare("SELECT college_branch FROM users WHERE id = ? LIMIT 1")
      .get(user.id) as { college_branch?: string } | undefined;
    const prevBranchCorrupted = isCorruptedFieldValue(String(curUserRow?.college_branch || ""));

    // Update phone, LinkedIn URL, degree/branch, and graduation year on users record from the newly uploaded resume
    if (
      structured.phone ||
      structured.linkedinUrl ||
      structured.education ||
      structured.graduationYear ||
      prevBranchCorrupted
    ) {
      db.prepare(
        `UPDATE users
         SET phone = CASE WHEN ? != '' THEN ? ELSE phone END,
             linkedin_url = CASE WHEN ? != '' THEN ? ELSE linkedin_url END,
             linkedin_connected = CASE WHEN ? != '' THEN 1 ELSE linkedin_connected END,
             college_branch = CASE
               WHEN ? != '' THEN ?
               WHEN ? = 1 THEN ''
               ELSE college_branch
             END,
             graduation_year = CASE WHEN ? != '' THEN ? ELSE graduation_year END
         WHERE id = ?`
      ).run(
        structured.phone,
        structured.phone,
        structured.linkedinUrl,
        structured.linkedinUrl,
        structured.linkedinUrl,
        structured.education,
        structured.education,
        prevBranchCorrupted ? 1 : 0,
        structured.graduationYear,
        structured.graduationYear,
        user.id
      );
    }

    const existing = getStudentProfileById(user.id);
    // Strictly REPLACE skills & target roles with the newly uploaded resume's actual skills & inferred roles!
    const nextSkills =
      detectedSkills.length > 0
        ? detectedSkills
        : normalizeAndDedupeSkills(existing?.skills || []);
    const nextRoles = suggestedRoles;

    const yearsNumeric = structured.totalYearsExperience
      ? parseFloat(structured.totalYearsExperience) || 0
      : 0;
    const resumeHash = computeResumeHash(extractedText);
    const signalResult = detectWorkingProfessionalSignals({
      years_of_experience: structured.totalYearsExperience,
      current_company: structured.currentCompany,
      current_designation: structured.currentDesignation,
      headline: structured.headline,
      resume_text: extractedText,
      graduation_year: existing?.graduation_year,
    });
    const identityMatch = findExistingWorkProIdentityMatch(db, {
      resumeHash,
      excludeUserId: user.id,
    });
    const isExperiencedResume =
      yearsNumeric >= 2 || signalResult.isWorkingPro || identityMatch.matched;
    const nextTrack: "student_passout" | "working_professional" =
      existing?.candidate_track === "working_professional" || isExperiencedResume
        ? "working_professional"
        : yearsNumeric === 0 && (structured.cgpa || structured.projects.length > 0)
          ? "student_passout"
          : existing?.candidate_track || "student_passout";

    const nextHeadline =
      structured.headline ||
      `${nextRoles[0] || "Software Engineer"}${
        nextSkills.length > 0 ? ` | ${nextSkills.slice(0, 4).join(" · ")}` : ""
      }`;

    const nextExpLevel = structured.totalYearsExperience
      ? `${structured.totalYearsExperience} Experience`
      : nextTrack === "student_passout"
        ? "Graduating Student / Fresher"
        : existing?.experience_level || "Entry Level";

    const nextYearsOfExp = structured.totalYearsExperience || "";
    const nextCurrentCompany = structured.currentCompany || "";
    const nextCurrentDesignation =
      structured.currentDesignation || (isExperiencedResume ? nextRoles[0] || "" : "");
    const nextCgpa = structured.cgpa || existing?.cgpa || "";
    const nextProjectsJson =
      structured.projects.length > 0
        ? JSON.stringify(structured.projects)
        : JSON.stringify(existing?.academic_projects || []);

    db.prepare(
      `UPDATE student_profiles
       SET candidate_track = ?,
           headline = ?,
           experience_level = ?,
           years_of_experience = ?,
           current_company = ?,
           current_designation = ?,
           cgpa = ?,
           academic_projects_json = ?,
           resume_filename = ?,
           resume_path = ?,
           resume_text = ?,
           resume_hash = ?,
           skills_json = ?,
           target_roles_json = ?,
           linkedin_profile_json = '{}',
           linkedin_synced_at = '',
           updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(
      nextTrack,
      nextHeadline,
      nextExpLevel,
      nextYearsOfExp,
      nextCurrentCompany,
      nextCurrentDesignation,
      nextCgpa,
      nextProjectsJson,
      file.name,
      savedPath,
      extractedText.slice(0, 20000),
      resumeHash,
      JSON.stringify(nextSkills),
      JSON.stringify(nextRoles),
      user.id
    );

    if (
      existing?.candidate_track !== "working_professional" &&
      nextTrack === "working_professional"
    ) {
      const reason = identityMatch.matched
        ? `Resume matched existing working professional (${identityMatch.reason})`
        : `Resume experience signals detected: ${signalResult.reasons.join(", ") || "2+ yrs experience"}`;
      downgradeToWorkingProfessional(db, user.id, reason, {
        type: "resume_upload_downgrade",
        reason,
      });
    }

    // Persist binary resume_blob in SQLite so serverless/container environments serve exact uploaded bytes
    try {
      try {
        db.exec("ALTER TABLE student_profiles ADD COLUMN resume_blob BLOB");
      } catch {
        // Column already exists
      }
      db.prepare("UPDATE student_profiles SET resume_blob = ? WHERE user_id = ?").run(
        buffer,
        user.id
      );
    } catch {
      // Safe fallback if resume_blob column is not yet migrated
    }

    await syncLinkedInProfileForStudent(user.id, {
      linkedinUrl: structured.linkedinUrl || undefined,
      pdfBuffer: buffer,
      pdfFilename: file.name,
    });

    await setSessionCookie(user.id, user.role);
    await saveServerlessStateOverlay(user.id);

    return NextResponse.json({
      ok: true,
      filename: file.name,
      detectedSkills: nextSkills,
      suggestedRoles: nextRoles,
      structured,
      profile: getStudentProfileById(user.id),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Resume parsing failed" },
      { status: 500 }
    );
  }
}
