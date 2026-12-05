import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, test } from "node:test";
import type * as TestRuntimeMod from "./helpers/test-runtime";

const require = createRequire(import.meta.url);
const { createJiti } = require("jiti") as typeof import("jiti");
const helperJiti = createJiti(import.meta.url, { interopDefault: true });
const {
  buildMinimalPdfBuffer,
  PortalTestRuntime,
} = helperJiti("./helpers/test-runtime") as typeof TestRuntimeMod;

describe("Student Track Anti-Abuse & Verification Workflow", () => {
  test("ABUSE-01: Past graduation year (<= currentYear - 2) on student signup forces working_professional", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "pastgrad@gmail.com",
        password: "Password123!",
        full_name: "Past Grad User",
        graduation_year: "2019",
        candidate_track: "student_passout",
      });
      assert.equal(reg.status, 201, JSON.stringify(reg.data));

      const db = await rt.getDb();
      const prof = db
        .prepare(
          `SELECT candidate_track, plan_tier, track_locked, student_verification_status
           FROM student_profiles p
           JOIN users u ON u.id = p.user_id
           WHERE u.email = ?`
        )
        .get("pastgrad@gmail.com") as Record<string, unknown>;

      assert.equal(prof.candidate_track, "working_professional");
      assert.equal(prof.plan_tier, "free_trial");
      assert.equal(Number(prof.track_locked), 1);
      assert.equal(prof.student_verification_status, "flagged_experienced");
    } finally {
      rt.cleanup();
    }
  });

  test("ABUSE-02: Resume upload with employment date range (2021 - Present) auto-downgrades student to working_professional", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "sneakydev@gmail.com",
        password: "Password123!",
        full_name: "Sneaky Dev",
        graduation_year: "2026",
        candidate_track: "student_passout",
      });

      const resumeMod = await rt.importMod<
        typeof import("@/app/api/student/resume/route")
      >("@/app/api/student/resume/route");

      const pdfBuf = buildMinimalPdfBuffer([
        "Sneaky Dev",
        "Backend Software Engineer",
        "Work Experience",
        "Acme Cloud Technologies | Software Engineer",
        "Jan 2021 - Present",
        "Built distributed Node.js and PostgreSQL microservices in production.",
      ]);
      const form = new FormData();
      form.append(
        "file",
        new File([new Uint8Array(pdfBuf)], "sneaky-resume.pdf", {
          type: "application/pdf",
        })
      );

      const res = await rt.withJar(jar, () =>
        resumeMod.POST(
          new Request("http://127.0.0.1/api/student/resume", {
            method: "POST",
            body: form,
          })
        )
      );
      assert.equal(res.status, 200);

      const db = await rt.getDb();
      const prof = db
        .prepare(
          `SELECT candidate_track, plan_tier, track_locked, resume_hash
           FROM student_profiles p
           JOIN users u ON u.id = p.user_id
           WHERE u.email = ?`
        )
        .get("sneakydev@gmail.com") as Record<string, unknown>;

      assert.equal(prof.candidate_track, "working_professional");
      assert.equal(prof.plan_tier, "free_trial");
      assert.equal(Number(prof.track_locked), 1);
      assert.ok(String(prof.resume_hash || "").length >= 32);
    } finally {
      rt.cleanup();
    }
  });

  test("ABUSE-03: LinkedIn sync with current senior role auto-downgrades student to working_professional", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "sneakyli@gmail.com",
        password: "Password123!",
        full_name: "Sneaky LinkedIn",
        graduation_year: "2026",
        candidate_track: "student_passout",
      });

      const liMod = await rt.importMod<
        typeof import("@/app/api/student/linkedin-sync/route")
      >("@/app/api/student/linkedin-sync/route");

      const res = await rt.withJar(jar, () =>
        liMod.POST(
          rt.jsonRequest("/api/student/linkedin-sync", "POST", {
            linkedinUrl: "https://www.linkedin.com/in/sneaky-senior-dev",
            livePayload: {
              fullName: "Sneaky LinkedIn",
              headline: "Senior Software Engineer at MegaCorp",
              experiences: [
                {
                  title: "Senior Software Engineer",
                  company: "MegaCorp",
                  duration: "Jan 2022 - Present",
                },
              ],
            },
          })
        )
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        profile?: { candidate_track?: string };
      };
      assert.equal(data.profile?.candidate_track, "working_professional");
    } finally {
      rt.cleanup();
    }
  });

  test("ABUSE-04: Student applying to experienced roles is blocked (403) and auto-downgraded after 3 attempts; entry roles allowed", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "realstudent@gmail.com",
        password: "Password123!",
        full_name: "Student Tester",
        graduation_year: "2026",
        candidate_track: "student_passout",
      });

      const db = await rt.getDb();
      const insJob = db.prepare(
        `INSERT INTO jobs (external_id, source, title, company, location, remote, salary, description, tags_json, apply_url, hr_email)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const seniorJobId = Number(
        insJob.run(
          "exp-senior-1",
          "arbeitnow",
          "Senior Backend Engineer",
          "BigTech",
          "Bengaluru",
          0,
          "30 LPA",
          "Requires 4+ years of backend engineering experience.",
          JSON.stringify(["Node.js", "Go"]),
          "https://boards.greenhouse.io/bigtech/jobs/1",
          ""
        ).lastInsertRowid
      );
      const internJobId = Number(
        insJob.run(
          "entry-intern-1",
          "arbeitnow",
          "Software Engineer Intern",
          "StartupHub",
          "Remote",
          1,
          "25k/mo",
          "Open to 2026 graduating students and freshers.",
          JSON.stringify(["TypeScript", "React"]),
          "https://boards.greenhouse.io/startuphub/jobs/2",
          ""
        ).lastInsertRowid
      );

      const appsMod = await rt.importMod<
        typeof import("@/app/api/applications/route")
      >("@/app/api/applications/route");
      const extMod = await rt.importMod<
        typeof import("@/app/api/student/external-prepare/route")
      >("@/app/api/student/external-prepare/route");

      // Entry-level role succeeds
      const okRes = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: internJobId,
            status: "external_opened",
          })
        )
      );
      assert.equal(okRes.status, 200);

      // Attempt 1 & 2 on experienced role -> 403 blocked, not yet downgraded
      const b1 = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", { jobId: seniorJobId })
        )
      );
      assert.equal(b1.status, 403);
      const d1 = (await b1.json()) as { code?: string; downgraded?: boolean };
      assert.equal(d1.code, "EXPERIENCED_ROLE_BLOCKED_FOR_STUDENT");
      assert.equal(d1.downgraded, false);

      const b2 = await rt.withJar(jar, () =>
        extMod.POST(
          rt.jsonRequest("/api/student/external-prepare", "POST", {
            jobId: seniorJobId,
          })
        )
      );
      assert.equal(b2.status, 403);
      const d2 = (await b2.json()) as { downgraded?: boolean };
      assert.equal(d2.downgraded, false);

      // Attempt 3 -> blocked AND auto-downgraded to working_professional
      const b3 = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", { jobId: seniorJobId })
        )
      );
      assert.equal(b3.status, 403);
      const d3 = (await b3.json()) as {
        downgraded?: boolean;
        abuseFlagCount?: number;
      };
      assert.equal(d3.abuseFlagCount, 3);
      assert.equal(d3.downgraded, true);

      const prof = db
        .prepare(
          `SELECT candidate_track, plan_tier, track_locked
           FROM student_profiles p
           JOIN users u ON u.id = p.user_id
           WHERE u.email = ?`
        )
        .get("realstudent@gmail.com") as Record<string, unknown>;
      assert.equal(prof.candidate_track, "working_professional");
      assert.equal(prof.plan_tier, "free_trial");
      assert.equal(Number(prof.track_locked), 1);
    } finally {
      rt.cleanup();
    }
  });

  test("ABUSE-05: Duplicate phone/LinkedIn inherits working_professional & Admin track-review can whitelist or lock", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar1 = rt.createJar();
      await rt.registerStudent(jar1, {
        email: "workpro1@gmail.com",
        password: "Password123!",
        full_name: "Work Pro One",
        phone: "+91 98765-43210",
        linkedin_url: "https://www.linkedin.com/in/shared-pro-handle",
        candidate_track: "working_professional",
        years_of_experience: "4 years",
      });

      // Second account tries to sneak in as student_passout with same phone
      const jar2 = rt.createJar();
      await rt.registerStudent(jar2, {
        email: "altstudent@gmail.com",
        password: "Password123!",
        full_name: "Alt Account",
        phone: "9876543210",
        graduation_year: "2026",
        candidate_track: "student_passout",
      });

      const db = await rt.getDb();
      const altRow = db
        .prepare(
          `SELECT u.id, p.candidate_track, p.track_locked
           FROM users u JOIN student_profiles p ON p.user_id = u.id
           WHERE u.email = ?`
        )
        .get("altstudent@gmail.com") as {
        id: number;
        candidate_track: string;
        track_locked: number;
      };
      assert.equal(altRow.candidate_track, "working_professional");
      assert.equal(Number(altRow.track_locked), 1);

      // Admin can whitelist if it was a legitimate false positive
      const adminJar = rt.createJar();
      const adminLogin = await rt.login(adminJar, "admin@apc.edu", "admin123");
      assert.equal(adminLogin.status, 200);
      const reviewMod = await rt.importMod<
        typeof import("@/app/api/admin/track-review/route")
      >("@/app/api/admin/track-review/route");

      const wlRes = await rt.withJar(adminJar, () =>
        reviewMod.POST(
          rt.jsonRequest("/api/admin/track-review", "POST", {
            userId: altRow.id,
            action: "whitelist_student",
          })
        )
      );
      assert.equal(wlRes.status, 200);
      const wlData = (await wlRes.json()) as {
        candidate_track?: string;
        student_verification_status?: string;
      };
      assert.equal(wlData.candidate_track, "student_passout");
      assert.equal(wlData.student_verification_status, "verified");
    } finally {
      rt.cleanup();
    }
  });
});
