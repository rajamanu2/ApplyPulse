import fs from "node:fs";
import path from "node:path";
import { type SessionUser } from "@/lib/auth";
import { getDb, RESUMES_DIR } from "@/lib/db";
import { type StudentProfileData } from "@/lib/job-engine";

export function sanitizePdfText(raw: string): string {
  return String(raw || "")
    .replace(/₹/g, "INR ")
    .replace(/[•●▪▸]/g, "-")
    .replace(/[—–]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function escapePdfLiteral(text: string): string {
  return sanitizePdfText(text)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

export function wrapTextLines(rawText: string, maxChars: number): string[] {
  const cleaned = sanitizePdfText(rawText);
  if (!cleaned) return [];
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function synthesizeCandidateResumePdf(
  profile: StudentProfileData | null,
  fallbackUser?: Partial<SessionUser> | null
): Buffer {
  const fullName =
    sanitizePdfText(profile?.full_name || fallbackUser?.full_name || "ApplyPulse Candidate") ||
    "ApplyPulse Candidate";
  const email = sanitizePdfText(profile?.email || fallbackUser?.email || "");
  const phone = sanitizePdfText(profile?.phone || fallbackUser?.phone || "");
  const linkedinUrl = sanitizePdfText(
    profile?.linkedin_url ||
      profile?.linkedin_profile?.publicUrl ||
      fallbackUser?.linkedin_url ||
      ""
  );
  const headline = sanitizePdfText(
    profile?.headline ||
      profile?.linkedin_profile?.headline ||
      (profile?.target_roles?.length ? profile.target_roles.join(" | ") : "") ||
      "Software & Cloud Engineering Professional"
  );
  const expSummaryParts: string[] = [];
  if (profile?.years_of_experience) expSummaryParts.push(profile.years_of_experience);
  else if (profile?.experience_level) expSummaryParts.push(profile.experience_level);
  if (profile?.current_designation && profile?.current_company) {
    expSummaryParts.push(`${profile.current_designation} at ${profile.current_company}`);
  } else if (profile?.current_company) {
    expSummaryParts.push(profile.current_company);
  }
  if (profile?.notice_period) {
    expSummaryParts.push(`Notice: ${profile.notice_period}`);
  }
  const experienceHeader = sanitizePdfText(expSummaryParts.join("  |  "));

  const pages: string[][] = [[]];
  const PAGE_TOP_Y = 748;
  const PAGE_BOTTOM_Y = 54;
  const MARGIN_X = 48;
  const CONTENT_RIGHT_X = 564;
  let cursorY = PAGE_TOP_Y;

  const currentOps = () => pages[pages.length - 1];

  const ensureVerticalSpace = (neededPt: number) => {
    if (cursorY - neededPt < PAGE_BOTTOM_Y) {
      pages.push([]);
      cursorY = PAGE_TOP_Y;
    }
  };

  const drawTextLine = (
    text: string,
    fontRef: "/F1" | "/F2" | "/F3",
    fontSize: number,
    colorRgb: [number, number, number],
    x = MARGIN_X,
    leadingPt = fontSize + 4
  ) => {
    const escaped = escapePdfLiteral(text);
    if (!escaped) return;
    ensureVerticalSpace(leadingPt);
    const [r, g, b] = colorRgb;
    currentOps().push(
      `BT ${fontRef} ${fontSize} Tf ${r.toFixed(2)} ${g.toFixed(2)} ${b.toFixed(
        2
      )} rg 1 0 0 1 ${x} ${cursorY.toFixed(1)} Tm (${escaped}) Tj ET`
    );
    cursorY -= leadingPt;
  };

  const drawDivider = (gapBefore = 4, gapAfter = 10) => {
    cursorY -= gapBefore;
    ensureVerticalSpace(gapAfter + 4);
    currentOps().push(
      `0.82 0.84 0.88 RG 0.7 w ${MARGIN_X} ${cursorY.toFixed(1)} m ${CONTENT_RIGHT_X} ${cursorY.toFixed(
        1
      )} l S`
    );
    cursorY -= gapAfter;
  };

  const drawSectionHeader = (title: string) => {
    cursorY -= 6;
    ensureVerticalSpace(28);
    drawTextLine(title.toUpperCase(), "/F2", 10, [0.11, 0.14, 0.24], MARGIN_X, 12);
    drawDivider(1, 8);
  };

  // Header Block
  drawTextLine(fullName.toUpperCase(), "/F2", 18, [0.09, 0.09, 0.11], MARGIN_X, 21);
  if (headline) {
    for (const line of wrapTextLines(headline, 86)) {
      drawTextLine(line, "/F2", 10.5, [0.18, 0.29, 0.68], MARGIN_X, 14);
    }
  }
  if (experienceHeader) {
    drawTextLine(experienceHeader, "/F1", 9.5, [0.28, 0.30, 0.35], MARGIN_X, 13);
  }

  const contactBits = [email, phone, linkedinUrl].filter(Boolean).join("   |   ");
  if (contactBits) {
    for (const line of wrapTextLines(contactBits, 96)) {
      drawTextLine(line, "/F1", 9, [0.34, 0.36, 0.40], MARGIN_X, 12.5);
    }
  }
  drawDivider(4, 10);

  // Professional Summary
  const summarySource =
    profile?.linkedin_profile?.about ||
    profile?.internship_summary ||
    (profile?.target_roles?.length
      ? `Results-driven ${
          profile.experience_level || "candidate"
        } targeting ${profile.target_roles.join(", ")} roles with verified expertise in ${(
          profile.skills || []
        )
          .slice(0, 8)
          .join(", ")}.`
      : "");
  if (summarySource) {
    drawSectionHeader("Professional Summary");
    for (const line of wrapTextLines(summarySource, 92).slice(0, 8)) {
      drawTextLine(line, "/F1", 9.5, [0.15, 0.16, 0.18], MARGIN_X, 13);
    }
  }

  // Technical Skills
  const combinedSkills = Array.from(
    new Set([
      ...(profile?.skills || []),
      ...(profile?.linkedin_profile?.topSkills || []),
    ])
  ).filter(Boolean);
  if (combinedSkills.length > 0) {
    drawSectionHeader("Technical Skills & Core Competencies");
    for (const line of wrapTextLines(combinedSkills.join("  |  "), 92)) {
      drawTextLine(line, "/F1", 9.5, [0.13, 0.15, 0.20], MARGIN_X, 13);
    }
  }

  // Work Experience (from LinkedIn synced profile)
  const experiences = profile?.linkedin_profile?.experience || [];
  if (experiences.length > 0) {
    drawSectionHeader("Work Experience");
    for (const exp of experiences.slice(0, 6)) {
      ensureVerticalSpace(32);
      const roleCompany = [exp.title, exp.company].filter(Boolean).join("  -  ");
      const metaLine = [exp.duration, exp.location].filter(Boolean).join("  |  ");
      drawTextLine(roleCompany, "/F2", 10, [0.09, 0.10, 0.13], MARGIN_X, 13);
      if (metaLine) {
        drawTextLine(metaLine, "/F3", 9, [0.36, 0.38, 0.43], MARGIN_X, 12.5);
      }
      for (const highlight of (exp.highlights || []).slice(0, 5)) {
        const wrapped = wrapTextLines(highlight, 86);
        wrapped.forEach((line, idx) => {
          drawTextLine(
            idx === 0 ? `- ${line}` : `  ${line}`,
            "/F1",
            9.2,
            [0.18, 0.19, 0.22],
            MARGIN_X + 6,
            12.5
          );
        });
      }
      cursorY -= 4;
    }
  }

  // Academic Projects (if any)
  const projects = profile?.academic_projects || [];
  if (projects.length > 0) {
    drawSectionHeader("Key Projects");
    for (const proj of projects.slice(0, 5)) {
      const wrapped = wrapTextLines(proj, 88);
      wrapped.forEach((line, idx) => {
        drawTextLine(
          idx === 0 ? `- ${line}` : `  ${line}`,
          "/F1",
          9.3,
          [0.16, 0.17, 0.20],
          MARGIN_X + 4,
          12.5
        );
      });
    }
  }

  // Certifications
  const certs = profile?.linkedin_profile?.certifications || [];
  if (certs.length > 0) {
    drawSectionHeader("Certifications & Credentials");
    for (const cert of certs.slice(0, 8)) {
      const certLine = [
        cert.name,
        cert.issuer ? `(${cert.issuer})` : "",
        cert.date ? `- ${cert.date}` : "",
      ]
        .filter(Boolean)
        .join(" ");
      for (const line of wrapTextLines(`- ${certLine}`, 90)) {
        drawTextLine(line, "/F1", 9.3, [0.16, 0.17, 0.20], MARGIN_X + 4, 12.5);
      }
    }
  }

  // Education
  const eduList = profile?.linkedin_profile?.education || [];
  const fallbackBranch = profile?.college_branch || fallbackUser?.college_branch || "";
  const fallbackYear = profile?.graduation_year || fallbackUser?.graduation_year || "";
  if (eduList.length > 0 || fallbackBranch) {
    drawSectionHeader("Education");
    if (eduList.length > 0) {
      for (const edu of eduList.slice(0, 4)) {
        const eduLine = [edu.degree, edu.school, edu.year ? `(${edu.year})` : ""]
          .filter(Boolean)
          .join("  -  ");
        for (const line of wrapTextLines(eduLine, 90)) {
          drawTextLine(line, "/F2", 9.5, [0.12, 0.13, 0.16], MARGIN_X, 13);
        }
      }
    } else {
      const branchLine = [
        fallbackBranch,
        fallbackYear ? `Class of ${fallbackYear}` : "",
        profile?.cgpa ? `CGPA: ${profile.cgpa}` : "",
      ]
        .filter(Boolean)
        .join("  |  ");
      drawTextLine(branchLine, "/F2", 9.5, [0.12, 0.13, 0.16], MARGIN_X, 13);
    }
  }

  // Resume Text Excerpt (if stored in resume_text)
  const rawResumeText = String(profile?.resume_text || "").trim();
  if (rawResumeText) {
    drawSectionHeader("Resume Profile Details");
    const rawParagraphs = rawResumeText
      .split(/\r?\n+/)
      .map((p) => sanitizePdfText(p))
      .filter((p) => p.length > 2)
      .slice(0, 28);
    for (const para of rawParagraphs) {
      for (const line of wrapTextLines(para, 92).slice(0, 4)) {
        drawTextLine(line, "/F1", 9, [0.20, 0.21, 0.24], MARGIN_X, 12);
      }
    }
  }

  // Assemble spec-compliant PDF 1.4 binary with exact byte-level xref table
  const totalObjects = 5 + pages.length * 2;
  const offsets: number[] = new Array(totalObjects + 1).fill(0);
  const chunks: Buffer[] = [];
  let bytePos = 0;

  const pushBuffer = (buf: Buffer) => {
    chunks.push(buf);
    bytePos += buf.byteLength;
  };

  const pushAscii = (str: string) => {
    pushBuffer(Buffer.from(str, "latin1"));
  };

  const addObject = (objNum: number, body: string) => {
    offsets[objNum] = bytePos;
    pushAscii(`${objNum} 0 obj\n${body}\nendobj\n`);
  };

  // Binary PDF header
  pushBuffer(Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "binary"));

  const kidsRefs = pages.map((_, idx) => `${6 + idx * 2} 0 R`).join(" ");

  addObject(1, "<< /Type /Catalog /Pages 2 0 R >>");
  addObject(2, `<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${pages.length} >>`);
  addObject(
    3,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
  );
  addObject(
    4,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
  );
  addObject(
    5,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>"
  );

  pages.forEach((ops, idx) => {
    const pageObjId = 6 + idx * 2;
    const contentObjId = 7 + idx * 2;
    const streamData = Buffer.from(ops.join("\n") + "\n", "latin1");

    addObject(
      pageObjId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 612 792 ] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );

    offsets[contentObjId] = bytePos;
    pushAscii(`${contentObjId} 0 obj\n<< /Length ${streamData.byteLength} >>\nstream\n`);
    pushBuffer(streamData);
    pushAscii("endstream\nendobj\n");
  });

  const xrefOffset = bytePos;
  pushAscii(`xref\n0 ${totalObjects + 1}\n`);
  // Each xref entry MUST be 20 bytes per PDF 1.4 specification
  pushAscii("0000000000 65535 f \n");
  for (let i = 1; i <= totalObjects; i++) {
    const paddedOffset = String(offsets[i]).padStart(10, "0");
    pushAscii(`${paddedOffset} 00000 n \n`);
  }

  pushAscii(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return Buffer.concat(chunks);
}

export function getMimeTypeForFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    return "text/plain; charset=utf-8";
  }
  return "application/pdf";
}

export function normalizePdfFilename(rawFilename: string | undefined, fullName: string): string {
  const cleanedRaw = String(rawFilename || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_");
  if (cleanedRaw && cleanedRaw.toLowerCase().endsWith(".pdf")) {
    return cleanedRaw;
  }
  if (cleanedRaw) {
    const withoutExt = cleanedRaw.replace(/\.[^.]+$/, "");
    if (withoutExt) return `${withoutExt}.pdf`;
  }
  const safeName =
    String(fullName || "Candidate")
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "Candidate";
  return `${safeName}_Resume.pdf`;
}

export interface CandidateResumeAttachment {
  bytes: Buffer;
  filename: string;
  contentType: string;
  source: "disk" | "blob" | "synthesized";
}

export type RequiredResumeResult =
  | {
      ok: true;
      bytes: Buffer;
      content: Buffer;
      filename: string;
      contentType: string;
      path?: string;
      source: "disk" | "blob" | "vault_text";
    }
  | {
      ok: false;
      error: string;
    };

function tryResolveDiskResume(
  targetId: number,
  profile: StudentProfileData | null
): { bytes: Buffer; filename: string; contentType: string; path: string } | null {
  const candidateDiskPaths: string[] = [];
  if (profile?.resume_path) {
    candidateDiskPaths.push(profile.resume_path);
    if (!path.isAbsolute(profile.resume_path)) {
      candidateDiskPaths.push(path.join(process.cwd(), profile.resume_path));
    }
    const base = path.basename(profile.resume_path.replace(/\\/g, "/"));
    if (base) {
      candidateDiskPaths.push(path.join(RESUMES_DIR, base));
    }
  }
  if (profile?.resume_filename && profile.resume_filename.trim()) {
    const safeName = profile.resume_filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    if (safeName) {
      candidateDiskPaths.push(path.join(RESUMES_DIR, `student_${targetId}_${safeName}`));
    }
  }

  for (const diskPath of candidateDiskPaths) {
    try {
      if (diskPath && fs.existsSync(diskPath)) {
        const stat = fs.statSync(diskPath);
        if (stat.isFile() && stat.size > 0) {
          const bytes = fs.readFileSync(diskPath);
          if (bytes.byteLength > 0) {
            const filename =
              (profile?.resume_filename || path.basename(diskPath)).replace(
                /[^a-zA-Z0-9._-]/g,
                "_"
              ) || "resume.pdf";
            return {
              bytes,
              filename,
              contentType: getMimeTypeForFilename(filename),
              path: diskPath,
            };
          }
        }
      }
    } catch {
      // Continue to next resolution tier
    }
  }
  return null;
}

function tryResolveBlobResume(
  targetId: number,
  profile: StudentProfileData | null
): { bytes: Buffer; filename: string; contentType: string } | null {
  try {
    const db = getDb();
    const blobRow = db
      .prepare("SELECT resume_blob, resume_filename FROM student_profiles WHERE user_id = ?")
      .get(targetId) as
      | { resume_blob?: Uint8Array | Buffer | null; resume_filename?: string }
      | undefined;

    if (blobRow?.resume_blob && blobRow.resume_blob.byteLength > 0) {
      const bytes = Buffer.from(blobRow.resume_blob);
      if (bytes.byteLength > 0) {
        const rawFilename =
          blobRow.resume_filename || profile?.resume_filename || "resume.pdf";
        const safeFilename =
          rawFilename.replace(/[^a-zA-Z0-9._-]/g, "_") || "resume.pdf";

        return {
          bytes,
          filename: safeFilename,
          contentType: getMimeTypeForFilename(safeFilename),
        };
      }
    }
  } catch {
    // Column might not exist yet — fall through
  }
  return null;
}

/**
 * Strict fail-closed resume resolver for email sending & application submission:
 * 1. Non-empty readable disk file (`stat.size > 0` & `byteLength > 0`)
 * 2. Non-empty SQLite `student_profiles.resume_blob` (`byteLength > 0`)
 * 3. Cold serverless fallback ONLY when user genuinely uploaded a resume earlier:
 *    `profile.resume_filename.trim().length > 0 && profile.resume_text.trim().length >= 50`
 * 4. Otherwise FAILS CLOSED (never synthesizes a stub PDF for missing/empty resumes).
 */
export function resolveRequiredResumeAttachment(
  targetId: number,
  profile: StudentProfileData | null,
  fallbackUser?: Partial<SessionUser> | null
): RequiredResumeResult {
  const disk = tryResolveDiskResume(targetId, profile);
  if (disk) {
    return {
      ok: true,
      bytes: disk.bytes,
      content: disk.bytes,
      filename: disk.filename,
      contentType: disk.contentType,
      path: disk.path,
      source: "disk",
    };
  }

  const blob = tryResolveBlobResume(targetId, profile);
  if (blob) {
    return {
      ok: true,
      bytes: blob.bytes,
      content: blob.bytes,
      filename: blob.filename,
      contentType: blob.contentType,
      source: "blob",
    };
  }

  const hasFilename = Boolean(profile?.resume_filename && profile.resume_filename.trim().length > 0);
  const hasResumeText = Boolean(profile?.resume_text && profile.resume_text.trim().length >= 50);
  if (hasFilename && hasResumeText) {
    const bytes = synthesizeCandidateResumePdf(profile, fallbackUser);
    if (bytes.byteLength > 0) {
      const filename = normalizePdfFilename(
        profile?.resume_filename,
        profile?.full_name || fallbackUser?.full_name || "Candidate"
      );
      return {
        ok: true,
        bytes,
        content: bytes,
        filename,
        contentType: "application/pdf",
        source: "vault_text",
      };
    }
  }

  return {
    ok: false,
    error: "No uploaded resume found. Please upload your resume (PDF/DOCX) before sending applications.",
  };
}

/**
 * 3-tier resolver (legacy permissive version for preview/test routes):
 * 1. Checks disk `RESUMES_DIR` or `profile.resume_path`
 * 2. Checks SQLite `student_profiles.resume_blob`
 * 3. Synthesizes a valid, clean, multi-line downloadable `%PDF-1.4` binary document
 */
export function resolveCandidateResumeAttachment(
  targetId: number,
  profile: StudentProfileData | null,
  fallbackUser?: Partial<SessionUser> | null
): CandidateResumeAttachment {
  const disk = tryResolveDiskResume(targetId, profile);
  if (disk) {
    return {
      bytes: disk.bytes,
      filename: disk.filename,
      contentType: disk.contentType,
      source: "disk",
    };
  }

  const blob = tryResolveBlobResume(targetId, profile);
  if (blob) {
    return {
      bytes: blob.bytes,
      filename: blob.filename,
      contentType: blob.contentType,
      source: "blob",
    };
  }

  // 3. Synthesize spec-compliant PDF 1.4 binary
  const bytes = synthesizeCandidateResumePdf(profile, fallbackUser);
  const filename = normalizePdfFilename(
    profile?.resume_filename,
    profile?.full_name || fallbackUser?.full_name || "Candidate"
  );

  return {
    bytes,
    filename,
    contentType: "application/pdf",
    source: "synthesized",
  };
}
