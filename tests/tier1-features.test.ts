import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, describe } from "node:test";
import type * as TestRuntimeMod from "./helpers/test-runtime";

const require = createRequire(import.meta.url);
const { createJiti } = require("jiti") as typeof import("jiti");
const helperJiti = createJiti(import.meta.url, { interopDefault: true });
const {
  assertNoRealNetworkCalls,
  buildMinimalDocxBuffer,
  buildMinimalPdfBuffer,
  PortalTestRuntime,
} = helperJiti("./helpers/test-runtime") as typeof TestRuntimeMod;

function hasColumn(db: DatabaseSync, table: string, col: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === col);
}

describe("Tier 1 — Feature Coverage (EF1–EF4, 25 tests)", () => {
  // ---------------------------------------------------------------------------
  // EF1: Verified Application Counts & Historical Reconciliation (6 tests)
  // ---------------------------------------------------------------------------

  test("T1-EF1-01: Fresh student starts with submitted === 0, externalOpened === 0, queued === 0 across bootstrap, applications, and admin/overview", async () => {
    const rt = new PortalTestRuntime({ useSeedDb: true });
    try {
      const studentJar = rt.createJar();
      const reg = await rt.registerStudent(studentJar, {
        email: "t1.ef1.fresh@test.local",
        password: "Password123!",
        full_name: "Fresh Student",
      });
      assert.equal(reg.status, 200);

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootRes = await rt.withJar(studentJar, () => bootMod.GET());
      assert.equal(bootRes.status, 200);
      const bootData = (await bootRes.json()) as {
        appCounts: Record<string, number>;
      };
      assert.equal(bootData.appCounts.submitted, 0);
      assert.equal(bootData.appCounts.externalOpened, 0);
      assert.equal(bootData.appCounts.queued, 0);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsRes = await rt.withJar(studentJar, () => appsMod.GET());
      assert.equal(appsRes.status, 200);
      const appsData = (await appsRes.json()) as {
        counts: Record<string, number>;
      };
      assert.equal(appsData.counts.submitted, 0);
      assert.equal(appsData.counts.externalOpened, 0);
      assert.equal(appsData.counts.queued, 0);

      const adminJar = rt.createJar();
      const adminLogin = await rt.login(adminJar, "admin@apc.edu", "admin123");
      assert.equal(adminLogin.status, 200);
      const adminMod = await rt.importMod<typeof import("@/app/api/admin/overview/route")>(
        "@/app/api/admin/overview/route"
      );
      const adminRes = await rt.withJar(adminJar, () =>
        adminMod.GET(rt.jsonRequest("/api/admin/overview", "GET"))
      );
      assert.equal(adminRes.status, 200);
      const adminData = (await adminRes.json()) as {
        metrics: { submittedApps: number };
        students: Array<{ email: string; submitted_apps: number }>;
      };
      const row = adminData.students.find((s) => s.email === "t1.ef1.fresh@test.local");
      assert.ok(row, "Newly registered student should appear in admin/overview");
      assert.equal(row.submitted_apps, 0);
      assert.equal(adminData.metrics.submittedApps, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF1-02: Only canonical submitted statuses with verified_submission = 1 count toward submitted across all endpoints", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const studentJar = rt.createJar();
      const reg = await rt.registerStudent(studentJar, {
        email: "t1.ef1.verified@test.local",
        password: "Password123!",
        full_name: "Verified Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const db = await rt.getDb();

      assert.equal(
        hasColumn(db, "applications", "verified_submission"),
        true,
        "applications table must have verified_submission column (V23)"
      );

      const verifiedStatuses = ["applied", "replied", "interview", "offer", "placed"];
      verifiedStatuses.forEach((st, idx) => {
        db.prepare(
          `INSERT INTO applications
            (student_id, job_id, company, role_title, channel, status, verified_submission, email_message_id, delivery_note)
           VALUES (?, ?, ?, ?, 'hr_email', ?, 1, ?, 'Delivered via test@gmail.com')`
        ).run(userId, jobIds[idx], `VerifiedCo ${idx}`, "Software Engineer", st, `<msg-v-${idx}@test>`);
      });

      // Unverified 'applied' row MUST NOT count
      db.prepare(
        `INSERT INTO applications
          (student_id, job_id, company, role_title, channel, status, verified_submission, delivery_note)
         VALUES (?, ?, 'UnverifiedCo', 'Software Engineer', 'portal', 'applied', 0, 'Unverified row')`
      ).run(userId, jobIds[10]);

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootData = (await (await rt.withJar(studentJar, () => bootMod.GET())).json()) as {
        appCounts: { submitted: number };
      };
      assert.equal(bootData.appCounts.submitted, 5);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsData = (await (await rt.withJar(studentJar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 5);

      const adminJar = rt.createJar();
      await rt.login(adminJar, "admin@apc.edu", "admin123");
      const adminMod = await rt.importMod<typeof import("@/app/api/admin/overview/route")>(
        "@/app/api/admin/overview/route"
      );
      const adminData = (await (
        await rt.withJar(adminJar, () => adminMod.GET(rt.jsonRequest("/api/admin/overview", "GET")))
      ).json()) as {
        metrics: { submittedApps: number };
        students: Array<{ email: string; submitted_apps: number }>;
      };
      const stRow = adminData.students.find((s) => s.email === "t1.ef1.verified@test.local");
      assert.equal(stRow?.submitted_apps, 5);
      assert.equal(adminData.metrics.submittedApps, 5);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF1-03: Non-submitted statuses (queued, external_opened, rejected, skipped, failed) never increment submitted counts", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const studentJar = rt.createJar();
      const reg = await rt.registerStudent(studentJar, {
        email: "t1.ef1.nonsub@test.local",
        password: "Password123!",
        full_name: "NonSub Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const db = await rt.getDb();

      assert.equal(
        hasColumn(db, "applications", "verified_submission"),
        true,
        "applications table must have verified_submission column (V23)"
      );

      const nonSubmitted = ["queued", "external_opened", "rejected", "skipped", "failed"];
      nonSubmitted.forEach((st, idx) => {
        db.prepare(
          `INSERT INTO applications
            (student_id, job_id, company, role_title, channel, status, verified_submission, delivery_note)
           VALUES (?, ?, ?, ?, 'external_ats', ?, 0, 'Non-submitted status')`
        ).run(userId, jobIds[idx], `NonSubCo ${idx}`, "Software Engineer", st);
      });

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootData = (await (await rt.withJar(studentJar, () => bootMod.GET())).json()) as {
        appCounts: { submitted: number; externalOpened: number; queued: number };
      };
      assert.equal(bootData.appCounts.submitted, 0);
      assert.equal(bootData.appCounts.externalOpened, 1);
      assert.equal(bootData.appCounts.queued, 1);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsData = (await (await rt.withJar(studentJar, () => appsMod.GET())).json()) as {
        counts: { submitted: number; externalOpened: number; queued: number };
      };
      assert.equal(appsData.counts.submitted, 0);
      assert.equal(appsData.counts.externalOpened, 1);
      assert.equal(appsData.counts.queued, 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF1-04: Migration V23 reconciles historical unverified applications so inflated counts drop to zero", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const studentJar = rt.createJar();
      const reg = await rt.registerStudent(studentJar, {
        email: "t1.ef1.legacy@test.local",
        password: "Password123!",
        full_name: "Legacy Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.getDb();

      // Drop back to pre-V23 state on disk and insert legacy inflated rows
      rt.reloadRuntimeKeepingDb();
      const rawDb = new DatabaseSync(path.join(rt.dataDir, "portal.db"));
      const legacyNotes = [
        { status: "applied", note: "Auto-applied via 1-Click Autopilot", link: "" },
        {
          status: "applied",
          note: "Application & tailored Resume+LinkedIn cover letter logged in ApplyPulse",
          link: "",
        },
        {
          status: "applied",
          note: "Tracked via 1-click assisted apply (Resume + LinkedIn tailored cover letter)",
          link: "",
        },
        { status: "interview", note: "Auto-detected from Gmail Inbox", link: "" },
        { status: "interview", note: "Scheduled round", link: "https://meet.google.com/apc-xyz-999" },
        { status: "submitted", note: "Legacy submitted status", link: "" },
      ];
      legacyNotes.forEach((item, idx) => {
        rawDb
          .prepare(
            `INSERT INTO applications
              (student_id, job_id, company, role_title, channel, status, delivery_note, meeting_link)
             VALUES (?, ?, ?, 'Developer', 'portal', ?, ?, ?)`
          )
          .run(userId, jobIds[idx], `LegacyCo ${idx}`, item.status, item.note, item.link);
      });
      rawDb.exec("PRAGMA user_version = 22;");
      rawDb.close();

      // Re-open through app getDb() -> triggers Migration V23
      const migratedDb = await rt.getDb();
      assert.equal(
        hasColumn(migratedDb, "applications", "verified_submission"),
        true,
        "V23 migration must add verified_submission column"
      );

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootData = (await (await rt.withJar(studentJar, () => bootMod.GET())).json()) as {
        appCounts: { submitted: number };
      };
      assert.equal(bootData.appCounts.submitted, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF1-05: Migration V23 preserves legitimate historical rows with real delivery proof and sets verified_submission = 1", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const studentJar = rt.createJar();
      const reg = await rt.registerStudent(studentJar, {
        email: "t1.ef1.legit@test.local",
        password: "Password123!",
        full_name: "Legit Historical Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.getDb();

      rt.reloadRuntimeKeepingDb();
      const rawDb = new DatabaseSync(path.join(rt.dataDir, "portal.db"));
      rawDb
        .prepare(
          `INSERT INTO applications
            (student_id, job_id, company, role_title, channel, status, delivery_note)
           VALUES (?, ?, 'RealDeliveredCo', 'Software Engineer', 'hr_email', 'applied', 'Delivered via student@gmail.com with resume attached (cv.pdf)')`
        )
        .run(userId, jobIds[0]);
      rawDb
        .prepare(
          `INSERT INTO applications
            (student_id, job_id, company, role_title, channel, status, email_message_id, delivery_note)
           VALUES (?, ?, 'RealMsgIdCo', 'Software Engineer', 'hr_email', 'applied', '<hist-msg-001@gmail.com>', '')`
        )
        .run(userId, jobIds[1]);
      rawDb
        .prepare(
          `INSERT INTO applications
            (student_id, job_id, company, role_title, channel, status, external_confirmed_at, delivery_note)
           VALUES (?, ?, 'RealExtConfirmedCo', 'Software Engineer', 'external_ats', 'applied', '2026-02-01T10:00:00.000Z', '')`
        )
        .run(userId, jobIds[2]);
      rawDb
        .prepare(
          `INSERT INTO applications
            (student_id, job_id, company, role_title, channel, status, delivery_note)
           VALUES (?, ?, 'FakeLegacyCo', 'Software Engineer', 'portal', 'applied', 'Auto-applied via 1-Click Autopilot')`
        )
        .run(userId, jobIds[3]);
      rawDb.exec("PRAGMA user_version = 22;");
      rawDb.close();

      const migratedDb = await rt.getDb();
      assert.equal(hasColumn(migratedDb, "applications", "verified_submission"), true);

      for (const company of ["RealDeliveredCo", "RealMsgIdCo", "RealExtConfirmedCo"]) {
        const legitRow = migratedDb
          .prepare("SELECT status, verified_submission FROM applications WHERE student_id = ? AND company = ?")
          .get(userId, company) as { status: string; verified_submission: number } | undefined;
        assert.ok(legitRow, `Legitimate historical row (${company}) must be preserved`);
        assert.equal(legitRow.status, "applied");
        assert.equal(legitRow.verified_submission, 1);
      }
      const fakeRow = migratedDb
        .prepare("SELECT id FROM applications WHERE student_id = ? AND company = 'FakeLegacyCo'")
        .get(userId);
      assert.equal(fakeRow, undefined, "Fake legacy row must be purged by V23");

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootData = (await (await rt.withJar(studentJar, () => bootMod.GET())).json()) as {
        appCounts: { submitted: number };
      };
      assert.equal(bootData.appCounts.submitted, 3);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF1-06: admin/overview submitted_apps and metrics.submittedApps equal exact sum of verified submissions only", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const s1Jar = rt.createJar();
      const r1 = await rt.registerStudent(s1Jar, {
        email: "t1.ef1.admin1@test.local",
        password: "Password123!",
        full_name: "Cohort One",
        center: "Paderu",
      });
      const id1 = Number((r1.data.user as { id: number }).id);

      const s2Jar = rt.createJar();
      const r2 = await rt.registerStudent(s2Jar, {
        email: "t1.ef1.admin2@test.local",
        password: "Password123!",
        full_name: "Cohort Two",
        center: "Bengaluru",
      });
      const id2 = Number((r2.data.user as { id: number }).id);

      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);

      // Student 1: 2 verified + 1 queued + 1 external_opened
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission, delivery_note)
         VALUES (?, ?, 'C1', 'Dev', 'hr_email', 'applied', 1, 'Delivered via OAuth')`
      ).run(id1, jobIds[0]);
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission, delivery_note)
         VALUES (?, ?, 'C2', 'Dev', 'hr_email', 'interview', 1, 'Delivered via OAuth')`
      ).run(id1, jobIds[1]);
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission)
         VALUES (?, ?, 'C3', 'Dev', 'external_ats', 'queued', 0)`
      ).run(id1, jobIds[2]);
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission)
         VALUES (?, ?, 'C4', 'Dev', 'external_ats', 'external_opened', 0)`
      ).run(id1, jobIds[3]);

      // Student 2: 1 verified + 1 unverified applied
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission, delivery_note)
         VALUES (?, ?, 'C5', 'Dev', 'external_ats', 'applied', 1, 'User confirmed external website submission')`
      ).run(id2, jobIds[4]);
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission)
         VALUES (?, ?, 'C6', 'Dev', 'portal', 'applied', 0)`
      ).run(id2, jobIds[5]);

      const adminJar = rt.createJar();
      await rt.login(adminJar, "admin@apc.edu", "admin123");
      const adminMod = await rt.importMod<typeof import("@/app/api/admin/overview/route")>(
        "@/app/api/admin/overview/route"
      );
      const adminData = (await (
        await rt.withJar(adminJar, () => adminMod.GET(rt.jsonRequest("/api/admin/overview", "GET")))
      ).json()) as {
        metrics: { submittedApps: number; allCentersSubmittedApps: number };
        students: Array<{ email: string; submitted_apps: number }>;
      };

      const st1 = adminData.students.find((s) => s.email === "t1.ef1.admin1@test.local");
      const st2 = adminData.students.find((s) => s.email === "t1.ef1.admin2@test.local");
      assert.equal(st1?.submitted_apps, 2);
      assert.equal(st2?.submitted_apps, 1);
      assert.equal(adminData.metrics.submittedApps, 3);
      assert.equal(adminData.metrics.allCentersSubmittedApps, 3);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  // ---------------------------------------------------------------------------
  // EF2: Real Gmail/SMTP Sending & Mandatory Resume Attachment (8 tests)
  // ---------------------------------------------------------------------------

  test("T1-EF2-01: Direct HR send via verified SMTP attaches exact uploaded PDF and DOCX bytes and records verified_submission = 1", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef2.smtp@test.local",
        password: "Password123!",
        full_name: "SMTP Sender",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const pdfBytes = buildMinimalPdfBuffer([
        "SMTP Sender - Full Stack Engineer",
        "Skills: TypeScript, React, Node.js, PostgreSQL, AWS",
        "Experience: 2 years building web applications.",
      ]);
      const upRes = await rt.uploadResume(jar, "SMTP_Sender_CV.pdf", pdfBytes);
      assert.equal(upRes.status, 200);
      await rt.connectMockSmtp(userId);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const sendRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const sendData = (await sendRes.json()) as Record<string, unknown>;
      assert.equal(sendRes.status, 200);
      assert.equal(sendData.ok, true);
      assert.equal(sendData.status, "applied");
      assert.equal(sendData.sentCount, 1);

      assert.equal(rt.smtp.sentEmails.length, 1);
      const sent = rt.smtp.sentEmails[0];
      assert.equal(sent.to, "hr@acme-cloud.test");
      assert.equal(sent.attachments.length, 1);
      assert.equal(sent.attachments[0].filename, "SMTP_Sender_CV.pdf");
      assert.ok(sent.attachments[0].contentBuffer.equals(pdfBytes), "Attached PDF bytes must match uploaded PDF");

      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);
      const appRow = db
        .prepare("SELECT status, verified_submission, email_message_id, delivery_note FROM applications WHERE student_id = ?")
        .get(userId) as Record<string, unknown>;
      assert.equal(appRow.status, "applied");
      assert.equal(appRow.verified_submission, 1);
      assert.ok(String(appRow.email_message_id || "").length > 0);
      assert.match(String(appRow.delivery_note || ""), /^Delivered /);

      // Also verify .docx resume upload resolves and attaches exact DOCX bytes
      const docxBytes = buildMinimalDocxBuffer([
        "SMTP Sender - Full Stack Engineer",
        "Skills: TypeScript, React, Next.js, Node.js, PostgreSQL, AWS",
        "Experience: Built cloud-native platforms and microservices.",
      ]);
      const upDocxRes = await rt.uploadResume(
        jar,
        "SMTP_Sender_CV.docx",
        docxBytes,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      assert.equal(upDocxRes.status, 200);

      const sendDocxRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[1] }))
      );
      assert.equal(sendDocxRes.status, 200);
      assert.equal(rt.smtp.sentEmails.length, 2);
      const sentDocx = rt.smtp.sentEmails[1];
      assert.equal(sentDocx.to, "talent@beta-fintech.test");
      assert.equal(sentDocx.attachments.length, 1);
      assert.equal(sentDocx.attachments[0].filename, "SMTP_Sender_CV.docx");
      assert.ok(sentDocx.attachments[0].contentBuffer.equals(docxBytes), "Attached DOCX bytes must match uploaded DOCX");

      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF2-02: Direct HR send via Google OAuth dispatches multipart/mixed MIME with base64 PDF attachment", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef2.oauth@test.local",
        password: "Password123!",
        full_name: "OAuth Sender",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const pdfBytes = buildMinimalPdfBuffer([
        "OAuth Sender - Backend Engineer",
        "Skills: TypeScript, Node.js, PostgreSQL, Docker, Kubernetes",
        "Experience: Designed microservices and REST APIs.",
      ]);
      const upRes = await rt.uploadResume(jar, "OAuth_Resume.pdf", pdfBytes);
      assert.equal(upRes.status, 200);
      await rt.connectMockGoogleOAuth(userId);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const sendRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const sendData = (await sendRes.json()) as Record<string, unknown>;
      assert.equal(sendRes.status, 200);
      assert.equal(sendData.ok, true);
      assert.equal(sendData.mode, "live_gmail_oauth");
      assert.equal(rt.smtp.sentEmails.length, 0);
      assert.equal(rt.fetchState.gmailSentRequests.length, 1);

      const gmailReq = rt.fetchState.gmailSentRequests[0];
      assert.ok(
        gmailReq.authorization.startsWith("Bearer "),
        "Gmail REST send request must include Bearer authorization header"
      );
      assert.match(gmailReq.headers["content-type"] || "", /multipart\/mixed/i);
      assert.equal(gmailReq.attachments.length, 1);
      assert.equal(gmailReq.attachments[0].filename, "OAuth_Resume.pdf");
      assert.equal(
        gmailReq.attachments[0].transferEncoding.toLowerCase(),
        "base64",
        "Gmail attachment part must declare Content-Transfer-Encoding: base64"
      );
      assert.ok(
        gmailReq.attachments[0].rawBase64Lines.length > 0 &&
          gmailReq.attachments[0].rawBase64Lines.every((l) => /^[A-Za-z0-9+/=]+$/.test(l)) &&
          /^[A-Za-z0-9+/]+={0,2}$/.test(gmailReq.attachments[0].rawBase64Lines.join("")),
        "Gmail attachment payload must contain valid base64 data"
      );
      assert.ok(gmailReq.attachments[0].content.equals(pdfBytes), "Gmail MIME attachment bytes must match uploaded PDF");

      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);
      const appRow = db
        .prepare("SELECT status, verified_submission, email_message_id FROM applications WHERE student_id = ?")
        .get(userId) as { status: string; verified_submission: number; email_message_id: string };
      assert.equal(appRow.status, "applied");
      assert.equal(appRow.verified_submission, 1);
      assert.equal(appRow.email_message_id, gmailReq.messageId);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF2-03: Direct HR send with NO uploaded resume fails closed with HTTP 400 RESUME_REQUIRED and 0 sends/writes", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef2.noresume@test.local",
        password: "Password123!",
        full_name: "No Resume Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockSmtp(userId);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const sendRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const sendData = (await sendRes.json()) as Record<string, unknown>;
      assert.equal(sendRes.status, 400);
      assert.equal(sendData.ok, false);
      assert.equal(sendData.code, "RESUME_REQUIRED");
      assert.equal(rt.smtp.sentEmails.length, 0);
      assert.equal(rt.fetchState.gmailSentRequests.length, 0);

      const db = await rt.getDb();
      const count = (
        db.prepare("SELECT COUNT(*) as c FROM applications WHERE student_id = ?").get(userId) as { c: number }
      ).c;
      assert.equal(count, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF2-04: Direct HR send with uploaded resume but NO email transport fails closed with HTTP 400 EMAIL_NOT_CONNECTED", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef2.noemail@test.local",
        password: "Password123!",
        full_name: "No Email Connected",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Resume.pdf", buildMinimalPdfBuffer());

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const sendRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const sendData = (await sendRes.json()) as Record<string, unknown>;
      assert.equal(sendRes.status, 400);
      assert.equal(sendData.ok, false);
      assert.equal(sendData.code, "EMAIL_NOT_CONNECTED");

      const db = await rt.getDb();
      const count = (
        db.prepare("SELECT COUNT(*) as c FROM applications WHERE student_id = ?").get(userId) as { c: number }
      ).c;
      assert.equal(count, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF2-05: Transport error (SMTP 535 or Gmail REST 500) returns failure without marking application applied", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef2.senderr@test.local",
        password: "Password123!",
        full_name: "Send Error Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Resume.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId);
      rt.smtp.mode = "auth_error";

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const smtpErrRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const smtpErrData = (await smtpErrRes.json()) as Record<string, unknown>;
      assert.ok(smtpErrRes.status === 502 || smtpErrRes.status === 400, `Expected 502/400, got ${smtpErrRes.status}`);
      assert.equal(smtpErrData.ok, false);
      assert.equal(smtpErrData.code, "SEND_FAILED");

      // Also test Gmail REST 500 error propagation
      const db = await rt.getDb();
      db.prepare("UPDATE student_profiles SET smtp_verified = 0, smtp_user = '', smtp_pass = '' WHERE user_id = ?").run(userId);
      await rt.connectMockGoogleOAuth(userId);
      rt.fetchState.gmailSendMode = "fail_500";
      rt.fetchState.gmailSendErrorText = "Backend Gmail 500 outage";

      const gmailErrRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const gmailErrData = (await gmailErrRes.json()) as Record<string, unknown>;
      assert.ok(gmailErrRes.status === 502 || gmailErrRes.status === 400, `Expected 502/400, got ${gmailErrRes.status}`);
      assert.equal(gmailErrData.ok, false);
      assert.equal(gmailErrData.code, "SEND_FAILED");
      assert.match(String(gmailErrData.error || ""), /500|Gmail|Backend/i);

      const appliedCount = (
        db.prepare("SELECT COUNT(*) as c FROM applications WHERE student_id = ? AND status = 'applied'").get(userId) as { c: number }
      ).c;
      assert.equal(appliedCount, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF2-06: Auto-Apply (POST /api/scheduler/run) with NO uploaded resume aborts email dispatch and writes 0 applied rows", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef2.autonores@test.local",
        password: "Password123!",
        full_name: "Auto No Resume",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockSmtp(userId);

      const schedMod = await rt.importMod<typeof import("@/app/api/scheduler/run/route")>(
        "@/app/api/scheduler/run/route"
      );
      const res = await rt.withJar(jar, () =>
        schedMod.POST(rt.jsonRequest("/api/scheduler/run", "POST", { mode: "auto_apply" }))
      );
      assert.ok(res.status === 200 || res.status === 400, `Expected HTTP 200 or 400, got ${res.status}`);
      const data = (await res.json()) as Record<string, unknown>;

      assert.equal(Number(data.hrEmailsSent || 0), 0);
      assert.equal(rt.smtp.sentEmails.length, 0);
      assert.equal(data.resumeMissing, true);
      assert.ok(
        /resume/i.test(String(data.error || data.summary || "")),
        "Scheduler response must surface missing resume error"
      );

      const db = await rt.getDb();
      const appliedCount = (
        db.prepare("SELECT COUNT(*) as c FROM applications WHERE student_id = ? AND status = 'applied'").get(userId) as { c: number }
      ).c;
      assert.equal(appliedCount, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF2-07: Auto-Apply with uploaded resume sends real emails with attachment and marks applied ONLY for succeeded contacts", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({
        hrContacts: [
          { company: "PassCorp", primary_email: "pass@hr-pass.test" },
          { company: "FailCorp", primary_email: "fail@hr-fail.test" },
        ],
      });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef2.autopartial@test.local",
        password: "Password123!",
        full_name: "Auto Partial",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const pdfBytes = buildMinimalPdfBuffer();
      await rt.uploadResume(jar, "Auto_CV.pdf", pdfBytes);
      await rt.connectMockSmtp(userId);
      rt.smtp.mode = "partial_fail";
      rt.smtp.failingRecipients = new Set(["fail@hr-fail.test"]);

      const schedMod = await rt.importMod<typeof import("@/app/api/scheduler/run/route")>(
        "@/app/api/scheduler/run/route"
      );
      const res = await rt.withJar(jar, () =>
        schedMod.POST(rt.jsonRequest("/api/scheduler/run", "POST", { mode: "auto_apply", source: "hr_email" }))
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as { hrEmailsSent: number };
      assert.equal(data.hrEmailsSent, 1);
      assert.equal(rt.smtp.sentEmails.length, 1);
      assert.equal(rt.smtp.sentEmails[0].to, "pass@hr-pass.test");
      assert.equal(rt.smtp.sentEmails[0].attachments.length, 1);
      assert.ok(rt.smtp.sentEmails[0].attachments[0].contentBuffer.equals(pdfBytes));

      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);
      const rows = db
        .prepare("SELECT company, status, verified_submission FROM applications WHERE student_id = ?")
        .all(userId) as Array<{ company: string; status: string; verified_submission: number }>;
      const passRow = rows.find((r) => r.company === "PassCorp");
      const failRow = rows.find((r) => r.company === "FailCorp");
      assert.equal(passRow?.status, "applied");
      assert.equal(passRow?.verified_submission, 1);
      assert.ok(!failRow || failRow.status !== "applied", "Failed HR contact must never be marked applied");
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF2-08: Global SMTP env vars do NOT silently hijack student without personal SMTP or Google OAuth (returns 400 EMAIL_NOT_CONNECTED)", async () => {
    const rt = new PortalTestRuntime({
      preserveEnv: {
        SMTP_HOST: "smtp.global-env.test",
        SMTP_USER: "global-noreply@applypulse.test",
        SMTP_PASS: "global-pass",
        SMTP_PORT: "587",
      },
    });
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef2.noglobalhijack@test.local",
        password: "Password123!",
        full_name: "No Personal Email Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Resume.pdf", buildMinimalPdfBuffer());

      const db = await rt.getDb();
      const prof = db
        .prepare("SELECT smtp_verified, google_gmail_connected FROM student_profiles WHERE user_id = ?")
        .get(userId) as { smtp_verified: number; google_gmail_connected: number };
      assert.equal(prof.smtp_verified, 0);
      assert.equal(prof.google_gmail_connected, 0);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const sendRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const sendData = (await sendRes.json()) as Record<string, unknown>;
      assert.equal(sendRes.status, 400);
      assert.equal(sendData.ok, false);
      assert.equal(sendData.code, "EMAIL_NOT_CONNECTED");
      assert.equal(rt.smtp.sentEmails.length, 0);
      assert.equal(rt.fetchState.gmailSentRequests.length, 0);

      const appCount = (
        db.prepare("SELECT COUNT(*) as c FROM applications WHERE student_id = ?").get(userId) as { c: number }
      ).c;
      assert.equal(appCount, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  // ---------------------------------------------------------------------------
  // EF3: External Website Application Flow (5 tests)
  // ---------------------------------------------------------------------------

  test("T1-EF3-01: POST /api/applications with external_opened records non-submitted opened state with opened_at", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef3.open@test.local",
        password: "Password123!",
        full_name: "External Opener",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const postRes = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: jobIds[0],
            status: "external_opened",
          })
        )
      );
      assert.equal(postRes.status, 200);
      const postData = (await postRes.json()) as { ok: boolean; status: string };
      assert.equal(postData.ok, true);
      assert.equal(postData.status, "external_opened");

      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);
      assert.equal(hasColumn(db, "applications", "opened_at"), true);
      const row = db
        .prepare("SELECT status, verified_submission, opened_at FROM applications WHERE student_id = ? AND job_id = ?")
        .get(userId, jobIds[0]) as { status: string; verified_submission: number; opened_at: string };
      assert.equal(row.status, "external_opened");
      assert.equal(row.verified_submission, 0);
      assert.ok(String(row.opened_at || "").length > 0);

      const getData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number; externalOpened: number };
      };
      assert.equal(getData.counts.submitted, 0);
      assert.equal(getData.counts.externalOpened, 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF3-02: PATCH /api/applications with confirmExternalSubmission: true promotes external_opened -> applied and increments submitted", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef3.confirm@test.local",
        password: "Password123!",
        full_name: "External Confirmer",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const postRes = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: jobIds[0],
            status: "external_opened",
          })
        )
      );
      const { id } = (await postRes.json()) as { id: number };

      const patchRes = await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(patchRes.status, 200);

      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "external_confirmed_at"), true);
      const row = db
        .prepare(
          "SELECT status, verified_submission, external_confirmed_at, delivery_note FROM applications WHERE id = ? AND student_id = ?"
        )
        .get(id, userId) as {
        status: string;
        verified_submission: number;
        external_confirmed_at: string;
        delivery_note: string;
      };
      assert.equal(row.status, "applied");
      assert.equal(row.verified_submission, 1);
      assert.ok(String(row.external_confirmed_at || "").length > 0);
      assert.match(row.delivery_note, /confirm/i);

      const getData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number; externalOpened: number };
      };
      assert.equal(getData.counts.submitted, 1);
      assert.equal(getData.counts.externalOpened, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF3-03: POST or PATCH with status applied on external job WITHOUT confirmExternalSubmission is blocked or remains non-submitted", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t1.ef3.unconfirmed@test.local",
        password: "Password123!",
        full_name: "Unconfirmed Attempt",
      });

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );

      // 1. Direct POST status: "applied" without confirmExternalSubmission
      const postRes = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: jobIds[0],
            status: "applied",
          })
        )
      );
      assert.ok(
        postRes.status === 400 || postRes.status === 200,
        `Unexpected HTTP status ${postRes.status}`
      );
      if (postRes.status === 200) {
        const postData = (await postRes.json()) as { status: string };
        assert.notEqual(postData.status, "applied");
      }

      // 2. Open external job then attempt unconfirmed PATCH -> "applied"
      const openRes = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: jobIds[1],
            status: "external_opened",
          })
        )
      );
      const openData = (await openRes.json()) as { id: number };
      const badPatchRes = await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: openData.id,
            status: "applied",
          })
        )
      );
      assert.equal(badPatchRes.status, 400);

      const countsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(countsData.counts.submitted, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF3-04: Cancelling external_opened back to queued resets counts to submitted === 0 and externalOpened === 0", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef3.cancel@test.local",
        password: "Password123!",
        full_name: "Cancel External",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const openRes = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: jobIds[0],
            status: "external_opened",
          })
        )
      );
      const { id } = (await openRes.json()) as { id: number };

      const cancelRes = await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id, status: "queued" }))
      );
      assert.equal(cancelRes.status, 200);

      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);
      const row = db
        .prepare("SELECT status, verified_submission FROM applications WHERE id = ? AND student_id = ?")
        .get(id, userId) as { status: string; verified_submission: number };
      assert.equal(row.status, "queued");
      assert.equal(row.verified_submission, 0);

      const getData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number; externalOpened: number; queued: number };
      };
      assert.equal(getData.counts.submitted, 0);
      assert.equal(getData.counts.externalOpened, 0);
      assert.equal(getData.counts.queued, 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF3-05: Campus drive POST /api/applications requires uploaded resume and marks verified_submission = 1 when resume exists", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { campusJobId } = await rt.seedControlledCatalog({ includeCampusDrive: true });
      assert.ok(campusJobId, "Campus job must exist");
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef3.campus@test.local",
        password: "Password123!",
        full_name: "Campus Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const blockedRes = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: campusJobId,
            status: "applied",
          })
        )
      );
      assert.equal(blockedRes.status, 400);

      await rt.uploadResume(jar, "Campus_Resume.pdf", buildMinimalPdfBuffer());
      const okRes = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: campusJobId,
            status: "applied",
          })
        )
      );
      assert.equal(okRes.status, 200);
      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);
      const row = db
        .prepare("SELECT status, verified_submission FROM applications WHERE student_id = ? AND job_id = ?")
        .get(userId, campusJobId) as { status: string; verified_submission: number };
      assert.equal(row.status, "applied");
      assert.equal(row.verified_submission, 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  // ---------------------------------------------------------------------------
  // EF4: Safety, Auth, Inbox Non-Inflation & Serverless Sync (6 tests)
  // ---------------------------------------------------------------------------

  test("T1-EF4-01: Unauthenticated requests return 401 and student access to admin/overview returns 403", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const anonJar = rt.createJar();

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const schedMod = await rt.importMod<typeof import("@/app/api/scheduler/run/route")>(
        "@/app/api/scheduler/run/route"
      );
      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const vaultMod = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const inboxMod = await rt.importMod<typeof import("@/app/api/student/inbox/route")>(
        "@/app/api/student/inbox/route"
      );
      const adminMod = await rt.importMod<typeof import("@/app/api/admin/overview/route")>(
        "@/app/api/admin/overview/route"
      );

      assert.equal(
        (await rt.withJar(anonJar, () => sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: 1 })))).status,
        401
      );
      assert.equal((await rt.withJar(anonJar, () => appsMod.GET())).status, 401);
      assert.equal(
        (await rt.withJar(anonJar, () => schedMod.POST(rt.jsonRequest("/api/scheduler/run", "POST", {})))).status,
        401
      );
      assert.equal((await rt.withJar(anonJar, () => bootMod.GET())).status, 401);
      assert.equal((await rt.withJar(anonJar, () => vaultMod.GET())).status, 401);
      assert.equal((await rt.withJar(anonJar, () => inboxMod.GET())).status, 401);

      const studentJar = rt.createJar();
      await rt.registerStudent(studentJar, {
        email: "t1.ef4.nonadmin@test.local",
        password: "Password123!",
        full_name: "Non Admin",
      });
      const adminRes = await rt.withJar(studentJar, () =>
        adminMod.GET(rt.jsonRequest("/api/admin/overview", "GET"))
      );
      assert.equal(adminRes.status, 403);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF4-02: Student isolation blocks cross-tenant PATCH /api/applications (404) and foreign vaultToken restore (403)", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jarA = rt.createJar();
      await rt.registerStudent(jarA, {
        email: "t1.ef4.usera@test.local",
        password: "Password123!",
        full_name: "Student A",
      });
      const jarB = rt.createJar();
      await rt.registerStudent(jarB, {
        email: "t1.ef4.userb@test.local",
        password: "Password123!",
        full_name: "Student B",
      });

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const openA = await rt.withJar(jarA, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: jobIds[0],
            status: "external_opened",
          })
        )
      );
      const { id: appIdA } = (await openA.json()) as { id: number };

      const patchAsB = await rt.withJar(jarB, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: appIdA,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(patchAsB.status, 404);

      const vaultMod = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const vaultA = (await (await rt.withJar(jarA, () => vaultMod.GET())).json()) as {
        vaultToken: string;
      };
      const restoreAsB = await rt.withJar(jarB, () =>
        vaultMod.POST(
          rt.jsonRequest("/api/student/vault-sync", "POST", { vaultToken: vaultA.vaultToken })
        )
      );
      assert.equal(restoreAsB.status, 403);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF4-03: Inbox reply sync (IMAP + Gmail REST) never creates unverified applied/submitted rows for unapplied companies", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef4.sync@test.local",
        password: "Password123!",
        full_name: "Inbox Sync Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockSmtp(userId, { user: "sync.student@gmail.com" });

      rt.imap.messages = [
        {
          uid: 101,
          envelope: {
            from: [{ address: "recruiter@unapplied-zeta.test", name: "Zeta HR" }],
            subject: "Technical Interview Invitation - Zeta Corp",
            date: new Date(),
            messageId: "<zeta-iv-101@unapplied-zeta.test>",
          },
          source:
            "From: Zeta HR <recruiter@unapplied-zeta.test>\r\nSubject: Technical Interview Invitation - Zeta Corp\r\n\r\nPlease join the technical interview tomorrow at 10 AM.",
        },
        {
          uid: 102,
          envelope: {
            from: [{ address: "no-reply@razorpay.com", name: "Razorpay" }],
            subject: "Payment Receipt INR 1500",
            date: new Date(),
            messageId: "<rzp-102@razorpay.com>",
          },
          source: "From: Razorpay <no-reply@razorpay.com>\r\nSubject: Payment Receipt\r\n\r\nReceipt attached.",
        },
      ];

      const syncMod = await rt.importMod<typeof import("@/app/api/student/sync-replies/route")>(
        "@/app/api/student/sync-replies/route"
      );
      const syncRes = await rt.withJar(jar, () =>
        syncMod.POST(rt.jsonRequest("/api/student/sync-replies", "POST", { forceFull: true }))
      );
      assert.equal(syncRes.status, 200);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF4-04: simulate_reply and manual log_email never inflate verified submitted counts when no verified application exists", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t1.ef4.sim@test.local",
        password: "Password123!",
        full_name: "Simulate Reply Student",
      });

      const inboxMod = await rt.importMod<typeof import("@/app/api/student/inbox/route")>(
        "@/app/api/student/inbox/route"
      );
      const simRes = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "simulate_reply",
            scenario: "interview",
          })
        )
      );
      assert.equal(simRes.status, 200);

      const logRes = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "log_email",
            company: "ManualCorp",
            role_title: "Backend Engineer",
            subject: "Interview Invitation",
            body_text: "We would like to interview you.",
            category: "interview",
          })
        )
      );
      assert.equal(logRes.status, 200);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF4-05: send_reply uses mocked nodemailer for real HR thread and skips SMTP for sim-gmail-* without explicit to", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef4.reply@test.local",
        password: "Password123!",
        full_name: "Reply Sender",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockSmtp(userId, { user: "reply.sender@gmail.com" });

      const db = await rt.getDb();
      db.prepare(
        `INSERT INTO gmail_messages
          (student_id, message_id, from_name, from_email, subject, snippet, body_text, category, company, role_title, source_type)
         VALUES (?, '<real-hr-thread@acme.test>', 'Acme HR', 'hr@acme.test', 'Interview Slot', 'Pick a slot', 'Pick a slot', 'interview', 'Acme', 'Engineer', 'gmail_imap')`
      ).run(userId);
      db.prepare(
        `INSERT INTO gmail_messages
          (student_id, message_id, from_name, from_email, subject, snippet, body_text, category, company, role_title, source_type)
         VALUES (?, 'sim-gmail-interview-1', 'Sim HR', 'sim@synthetic.test', 'Simulated Interview', 'Sim', 'Sim', 'interview', 'SimCo', 'Engineer', 'gmail_imap')`
      ).run(userId);

      const inboxMod = await rt.importMod<typeof import("@/app/api/student/inbox/route")>(
        "@/app/api/student/inbox/route"
      );
      const realReplyRes = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "send_reply",
            messageId: "<real-hr-thread@acme.test>",
            body: "Thank you! I am available tomorrow at 10 AM IST.",
          })
        )
      );
      const realReplyData = (await realReplyRes.json()) as { ok: boolean; sentLive: boolean };
      assert.equal(realReplyRes.status, 200);
      assert.equal(realReplyData.sentLive, true);
      assert.equal(rt.smtp.sentEmails.length, 1);
      assert.equal(rt.smtp.sentEmails[0].inReplyTo, "<real-hr-thread@acme.test>");

      const simReplyRes = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "send_reply",
            messageId: "sim-gmail-interview-1",
            body: "Sounds great!",
          })
        )
      );
      const simReplyData = (await simReplyRes.json()) as { ok: boolean; sentLive: boolean };
      assert.equal(simReplyRes.status, 200);
      assert.equal(simReplyData.sentLive, false);
      assert.equal(rt.smtp.sentEmails.length, 1, "Simulated thread must not trigger real SMTP");
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T1-EF4-06: serverless-sync and vault-sync export verifiedSubmissionsV23: true and exclude queued/external_opened from appliedJobIds", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds, hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t1.ef4.vault@test.local",
        password: "Password123!",
        full_name: "Vault Export Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Vault_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId);

      // 1 verified HR email send
      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );

      // 1 external_opened (unconfirmed) + 1 queued
      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[0], status: "external_opened" })
        )
      );
      const db = await rt.getDb();
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status)
         VALUES (?, ?, 'QueuedCo', 'Dev', 'external_ats', 'queued')`
      ).run(userId, jobIds[1]);

      // Export overlay + vaultToken
      const syncMod = await rt.importMod<typeof import("@/lib/serverless-sync")>(
        "@/lib/serverless-sync"
      );
      await rt.withJar(jar, () => syncMod.saveServerlessStateOverlay(userId));
      const cookieName = syncMod.getOverlayCookieNameForEmail("t1.ef4.vault@test.local");
      const rawCookie = jar.get(cookieName);
      assert.ok(rawCookie, "Email-scoped overlay cookie must be set");
      const decodedOverlay = syncMod.decodeOverlayPayload(rawCookie) as unknown as Record<string, unknown>;
      assert.equal(decodedOverlay.verifiedSubmissionsV23, true);
      assert.deepEqual(decodedOverlay.appliedHrIds, [hrContactIds[0]]);
      assert.deepEqual(decodedOverlay.appliedJobIds ?? [], []);

      const vaultMod = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const vaultGet = (await (await rt.withJar(jar, () => vaultMod.GET())).json()) as {
        vaultToken: string;
      };
      // Wipe & restore on cold DB
      rt.wipeForColdRestart();
      const jar2 = rt.createJar();
      await rt.registerStudent(jar2, {
        email: "t1.ef4.vault@test.local",
        password: "Password123!",
        full_name: "Vault Export Student",
      });
      await rt.seedControlledCatalog();
      const vaultMod2 = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const restoreRes = await rt.withJar(jar2, () =>
        vaultMod2.POST(
          rt.jsonRequest("/api/student/vault-sync", "POST", { vaultToken: vaultGet.vaultToken })
        )
      );
      assert.equal(restoreRes.status, 200);

      const appsMod2 = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const afterRestore = (await (await rt.withJar(jar2, () => appsMod2.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(afterRestore.counts.submitted, 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });
});
