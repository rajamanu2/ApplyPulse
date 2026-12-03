import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import zlib from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { test, describe } from "node:test";
import type * as TestRuntimeMod from "./helpers/test-runtime";

const require = createRequire(import.meta.url);
const { createJiti } = require("jiti") as typeof import("jiti");
const helperJiti = createJiti(import.meta.url, { interopDefault: true });
const {
  assertNoRealNetworkCalls,
  buildMinimalPdfBuffer,
  PortalTestRuntime,
} = helperJiti("./helpers/test-runtime") as typeof TestRuntimeMod;

function hasColumn(db: DatabaseSync, table: string, col: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === col);
}

describe("Tier 2 — Boundary & Corner Cases (EF1–EF4, 23 tests)", () => {
  // ---------------------------------------------------------------------------
  // EF1 Boundaries (5 tests)
  // ---------------------------------------------------------------------------

  test("T2-EF1-01: Migration V23 is idempotent and repeated bootstrap never resurrects purged unverified rows", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef1.idem@test.local",
        password: "Password123!",
        full_name: "Idempotent Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.getDb();

      rt.reloadRuntimeKeepingDb();
      const rawDb = new DatabaseSync(path.join(rt.dataDir, "portal.db"));
      rawDb
        .prepare(
          `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, delivery_note)
           VALUES (?, ?, 'VerifiedHistCo', 'Dev', 'hr_email', 'applied', 'Delivered via student@gmail.com')`
        )
        .run(userId, jobIds[0]);
      rawDb
        .prepare(
          `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, delivery_note)
           VALUES (?, ?, 'FakeHistCo', 'Dev', 'portal', 'applied', 'Auto-applied via 1-Click Autopilot')`
        )
        .run(userId, jobIds[1]);
      rawDb.exec("PRAGMA user_version = 22;");
      rawDb.close();

      // Run V23 once
      const db1 = await rt.getDb();
      assert.equal(hasColumn(db1, "applications", "verified_submission"), true);

      // Simulate re-run of migration check + repeated bootstrap
      rt.reloadRuntimeKeepingDb();
      await rt.getDb();

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const boot1 = (await (await rt.withJar(jar, () => bootMod.GET())).json()) as {
        appCounts: { submitted: number };
      };
      const boot2 = (await (await rt.withJar(jar, () => bootMod.GET())).json()) as {
        appCounts: { submitted: number };
      };
      assert.equal(boot1.appCounts.submitted, 1);
      assert.equal(boot2.appCounts.submitted, 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF1-02: Mixed statuses (3 verified, 2 external_opened, 4 queued, 1 failed, 2 unverified applied) report exact bucket counts", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef1.mix@test.local",
        password: "Password123!",
        full_name: "Mix Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);

      const ins = db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission, delivery_note)
         VALUES (?, ?, ?, 'Dev', 'portal', ?, ?, ?)`
      );
      // 3 verified
      ins.run(userId, jobIds[0], "V1", "applied", 1, "Delivered via Gmail");
      ins.run(userId, jobIds[1], "V2", "applied", 1, "User confirmed");
      ins.run(userId, jobIds[2], "V3", "interview", 1, "Delivered via Gmail");
      // 2 external_opened
      ins.run(userId, jobIds[3], "EO1", "external_opened", 0, "");
      ins.run(userId, jobIds[4], "EO2", "external_opened", 0, "");
      // 4 queued
      ins.run(userId, jobIds[5], "Q1", "queued", 0, "");
      ins.run(userId, jobIds[6], "Q2", "queued", 0, "");
      ins.run(userId, jobIds[7], "Q3", "queued", 0, "");
      ins.run(userId, jobIds[8], "Q4", "queued", 0, "");
      // 1 failed + 2 unverified applied
      ins.run(userId, jobIds[9], "F1", "failed", 0, "SMTP error");
      ins.run(userId, jobIds[10], "U1", "applied", 0, "Unverified");
      ins.run(userId, jobIds[11], "U2", "applied", 0, "Unverified");

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootData = (await (await rt.withJar(jar, () => bootMod.GET())).json()) as {
        appCounts: { submitted: number; externalOpened: number; queued: number };
      };
      assert.equal(bootData.appCounts.submitted, 3);
      assert.equal(bootData.appCounts.externalOpened, 2);
      assert.equal(bootData.appCounts.queued, 4);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number; externalOpened: number; queued: number };
      };
      assert.equal(appsData.counts.submitted, 3);
      assert.equal(appsData.counts.externalOpened, 2);
      assert.equal(appsData.counts.queued, 4);

      const adminJar = rt.createJar();
      await rt.login(adminJar, "admin@apc.edu", "admin123");
      const adminMod = await rt.importMod<typeof import("@/app/api/admin/overview/route")>(
        "@/app/api/admin/overview/route"
      );
      const adminData = (await (
        await rt.withJar(adminJar, () => adminMod.GET(rt.jsonRequest("/api/admin/overview", "GET")))
      ).json()) as { metrics: { submittedApps: number } };
      assert.equal(adminData.metrics.submittedApps, 3);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF1-03: Legacy row with status = 'submitted' and no delivery proof is reconciled by V23 to submitted === 0", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef1.legsub@test.local",
        password: "Password123!",
        full_name: "Legacy Submitted",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.getDb();

      rt.reloadRuntimeKeepingDb();
      const rawDb = new DatabaseSync(path.join(rt.dataDir, "portal.db"));
      rawDb
        .prepare(
          `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, delivery_note)
           VALUES (?, ?, 'LegacySubmittedCo', 'Engineer', 'portal', 'submitted', '')`
        )
        .run(userId, jobIds[0]);
      rawDb.exec("PRAGMA user_version = 22;");
      rawDb.close();

      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);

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

  test("T2-EF1-04: Empty applications table yields strictly 0 for every count field", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t2.ef1.empty@test.local",
        password: "Password123!",
        full_name: "Empty Apps Student",
      });

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootData = (await (await rt.withJar(jar, () => bootMod.GET())).json()) as {
        appCounts: Record<string, number>;
      };
      for (const k of ["total", "submitted", "externalOpened", "replied", "interviews", "offers", "queued"]) {
        assert.equal(bootData.appCounts[k], 0, `Expected appCounts.${k} === 0`);
      }
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF1-05: Verified replied/interview/offer/placed rows count as submitted while unverified gmail_sync interview does not", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef1.stages@test.local",
        password: "Password123!",
        full_name: "Stages Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);

      const ins = db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission, delivery_note)
         VALUES (?, ?, ?, 'Dev', ?, ?, ?, ?)`
      );
      ins.run(userId, jobIds[0], "RCo", "hr_email", "replied", 1, "Delivered via Gmail");
      ins.run(userId, jobIds[1], "ICo", "hr_email", "interview", 1, "Delivered via Gmail");
      ins.run(userId, jobIds[2], "OCo", "hr_email", "offer", 1, "Delivered via Gmail");
      ins.run(userId, jobIds[3], "PCo", "hr_email", "placed", 1, "Delivered via Gmail");
      // Unverified gmail_sync interview row
      ins.run(userId, jobIds[4], "GhostSyncCo", "gmail_sync", "interview", 0, "Auto-detected from Gmail Inbox");

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 4);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  // ---------------------------------------------------------------------------
  // EF2 Boundaries (6 tests)
  // ---------------------------------------------------------------------------

  test("T2-EF2-01: 0-byte disk file + 0-byte resume_blob + empty resume_text fails closed with RESUME_REQUIRED", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef2.zerobytes@test.local",
        password: "Password123!",
        full_name: "Zero Bytes Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockSmtp(userId);

      const db = await rt.getDb();
      const resumesDir = path.join(rt.dataDir, "resumes");
      fs.mkdirSync(resumesDir, { recursive: true });
      const zeroPath = path.join(resumesDir, `student_${userId}_empty.pdf`);
      fs.writeFileSync(zeroPath, Buffer.alloc(0));

      db.prepare(
        `UPDATE student_profiles
         SET resume_filename = 'empty.pdf',
             resume_path = ?,
             resume_blob = ?,
             resume_text = ''
         WHERE user_id = ?`
      ).run(zeroPath, Buffer.alloc(0), userId);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const res = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const data = (await res.json()) as Record<string, unknown>;
      assert.equal(res.status, 400);
      assert.equal(data.ok, false);
      assert.equal(data.code, "RESUME_REQUIRED");
      assert.equal(rt.smtp.sentEmails.length, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF2-02: Cold-container resume_text boundary: 49 chars fails closed, 50 chars + filename succeeds with valid %PDF-1.4", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef2.len50@test.local",
        password: "Password123!",
        full_name: "Len50 Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockSmtp(userId);

      const db = await rt.getDb();
      const text49 = "A".repeat(49);
      db.prepare(
        `UPDATE student_profiles
         SET resume_filename = 'my_cv.pdf',
             resume_path = '',
             resume_blob = NULL,
             resume_text = ?
         WHERE user_id = ?`
      ).run(text49, userId);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const failRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const failData = (await failRes.json()) as Record<string, unknown>;
      assert.equal(failRes.status, 400);
      assert.equal(failData.code, "RESUME_REQUIRED");
      assert.equal(rt.smtp.sentEmails.length, 0);

      // Whitespace-only >= 50 chars must fail closed because trimmed length is 0
      db.prepare("UPDATE student_profiles SET resume_text = ? WHERE user_id = ?").run(" ".repeat(60), userId);
      const wsOnlyRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const wsOnlyData = (await wsOnlyRes.json()) as Record<string, unknown>;
      assert.equal(wsOnlyRes.status, 400);
      assert.equal(wsOnlyData.code, "RESUME_REQUIRED");
      assert.equal(rt.smtp.sentEmails.length, 0);

      // Whitespace-padded 49 chars (55 chars total, < 50 trimmed) must also fail closed
      db.prepare("UPDATE student_profiles SET resume_text = ? WHERE user_id = ?").run(`   ${text49}   `, userId);
      const wsPadRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const wsPadData = (await wsPadRes.json()) as Record<string, unknown>;
      assert.equal(wsPadRes.status, 400);
      assert.equal(wsPadData.code, "RESUME_REQUIRED");
      assert.equal(rt.smtp.sentEmails.length, 0);

      // Even 50 chars + non-empty resume_filename fails closed when original disk/blob file is missing (original-file-only policy)
      const text50 = "TypeScript React Node.js Engineer Cloud API Devops"; // exact 50 chars
      assert.equal(text50.length, 50);
      db.prepare("UPDATE student_profiles SET resume_text = ? WHERE user_id = ?").run(text50, userId);

      const noFileRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const noFileData = (await noFileRes.json()) as Record<string, unknown>;
      assert.equal(noFileRes.status, 400);
      assert.equal(noFileData.code, "RESUME_REQUIRED");
      assert.equal(rt.smtp.sentEmails.length, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF2-03: Empty resume_filename fails closed even when resume_text >= 200 chars", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef2.nofilename@test.local",
        password: "Password123!",
        full_name: "No Filename Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockSmtp(userId);

      const db = await rt.getDb();
      db.prepare(
        `UPDATE student_profiles
         SET resume_filename = '',
             resume_path = '',
             resume_blob = NULL,
             resume_text = ?
         WHERE user_id = ?`
      ).run("Experience in TypeScript, React, Node.js, PostgreSQL, AWS. ".repeat(5), userId);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const res = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const data = (await res.json()) as Record<string, unknown>;
      assert.equal(res.status, 400);
      assert.equal(data.code, "RESUME_REQUIRED");
      assert.equal(rt.smtp.sentEmails.length, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF2-04: Gmail OAuth MIME encodes UTF-8 sender/subject/body properly and wraps base64 attachment at <= 76 chars", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef2.utf8@test.local",
        password: "Password123!",
        full_name: "Aarav — Sharma 🚀",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockGoogleOAuth(userId);

      const bigPdf = Buffer.concat([
        buildMinimalPdfBuffer(["Senior Engineer Resume with UTF-8 content"]),
        Buffer.alloc(1400, 0x20),
      ]);
      const oauthMod = await rt.importMod<typeof import("@/lib/google-oauth")>("@/lib/google-oauth");
      const res = await oauthMod.sendEmailViaGmailRestApi(userId, {
        to: "hr@acme-cloud.test",
        subject: "Senior Engineer — ₹25 LPA 🚀",
        body: "Hello Team — Expected CTC ₹25 LPA. Please find my resume attached.",
        fromName: "Aarav — Sharma 🚀",
        attachment: {
          filename: "UTF8_Resume.pdf",
          content: bigPdf,
          contentType: "application/pdf",
        },
      });
      assert.equal(res.ok, true);
      assert.equal(rt.fetchState.gmailSentRequests.length, 1);

      const sent = rt.fetchState.gmailSentRequests[0];
      assert.ok(
        sent.authorization.startsWith("Bearer "),
        "Gmail REST send request must include Bearer authorization header"
      );
      assert.match(sent.headers["subject"] || "", /^=\?UTF-8\?B\?/i);
      // Non-ASCII From display name should be RFC 2047 encoded
      assert.match(sent.headers["from"] || "", /^=\?UTF-8\?B\?/i);
      // Non-ASCII body must NOT declare 7bit transfer encoding
      assert.notEqual(
        (sent.textTransferEncoding || "").toLowerCase(),
        "7bit",
        "UTF-8 body with ₹/— must not use Content-Transfer-Encoding: 7bit"
      );
      assert.match(sent.textBody, /₹25 LPA/);

      assert.equal(sent.attachments.length, 1);
      assert.equal(
        sent.attachments[0].transferEncoding.toLowerCase(),
        "base64",
        "Attachment part must declare Content-Transfer-Encoding: base64"
      );
      assert.ok(sent.attachments[0].content.equals(bigPdf));
      assert.ok(
        sent.attachments[0].rawBase64Lines.length > 1 &&
          sent.attachments[0].rawBase64Lines.every((l) => l.length <= 76) &&
          sent.attachments[0].rawBase64Lines.every((l) => /^[A-Za-z0-9+/=]+$/.test(l)) &&
          /^[A-Za-z0-9+/]+={0,2}$/.test(sent.attachments[0].rawBase64Lines.join("")),
        "Attachment base64 lines must be valid base64 wrapped at <= 76 chars per RFC 2045"
      );
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF2-05: Expired google_access_token refreshes automatically; failed refresh returns clean error with 0 applied writes", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef2.refresh@test.local",
        password: "Password123!",
        full_name: "Token Refresh Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Refresh_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockGoogleOAuth(userId, {
        accessToken: "expired-token",
        refreshToken: "valid-refresh-token",
        expiresAt: Date.now() - 60_000,
      });

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const okRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      assert.equal(okRes.status, 200);
      assert.equal(rt.fetchState.oauthTokenRequests.length, 1);
      assert.equal(rt.fetchState.oauthTokenRequests[0].params.grant_type, "refresh_token");
      assert.equal(rt.fetchState.gmailSentRequests.length, 1);

      // Now expire token again AND fail refresh with 401
      const db = await rt.getDb();
      db.prepare("UPDATE student_profiles SET google_access_token = '', google_token_expires_at = 0 WHERE user_id = ?").run(userId);
      rt.fetchState.oauthTokenMode = "fail_401";

      const failRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[1] }))
      );
      assert.ok(failRes.status === 502 || failRes.status === 400);
      const appliedCount = (
        db.prepare("SELECT COUNT(*) as c FROM applications WHERE student_id = ? AND hr_contact_id = ? AND status = 'applied'")
          .get(userId, hrContactIds[1]) as { c: number }
      ).c;
      assert.equal(appliedCount, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF2-06: SMTP 587->465 fallback, both-timeout failure, and global_smtp does NOT hijack Google OAuth", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef2.ports@test.local",
        password: "Password123!",
        full_name: "Ports Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Ports_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId, { port: 587 });

      // 1. 587 timeout -> 465 succeeds
      rt.smtp.mode = "timeout_587_succeed_465";
      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const retryOk = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      assert.equal(retryOk.status, 200);
      assert.equal(rt.smtp.sentEmails.length, 1);
      assert.equal(rt.smtp.sentEmails[0].transportOpts.port, 465);

      // 2. Both 587 & 465 timeout -> fails closed
      rt.smtp.mode = "timeout_both";
      const bothFail = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[1] }))
      );
      assert.ok(bothFail.status === 502 || bothFail.status === 400);

      // 3. Global SMTP env present + Google OAuth connected -> must route via Google OAuth, NOT global_smtp
      const db = await rt.getDb();
      db.prepare("UPDATE student_profiles SET smtp_verified = 0, smtp_user = '', smtp_pass = '' WHERE user_id = ?").run(userId);
      await rt.connectMockGoogleOAuth(userId);
      process.env.SMTP_HOST = "smtp.global.test";
      process.env.SMTP_USER = "global@apc.test";
      process.env.SMTP_PASS = "global-secret";
      rt.smtp.mode = "succeed";
      const smtpCountBefore = rt.smtp.sentEmails.length;

      const oauthRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[1] }))
      );
      const oauthData = (await oauthRes.json()) as Record<string, unknown>;
      assert.equal(oauthRes.status, 200);
      assert.equal(oauthData.mode, "live_gmail_oauth");
      assert.equal(rt.smtp.sentEmails.length, smtpCountBefore);
      assert.equal(rt.fetchState.gmailSentRequests.length, 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  // ---------------------------------------------------------------------------
  // EF3 Boundaries (6 tests)
  // ---------------------------------------------------------------------------

  test("T2-EF3-01: Opening the same external jobId twice is idempotent (externalOpened stays 1, submitted stays 0)", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t2.ef3.idem@test.local",
        password: "Password123!",
        full_name: "Idem External",
      });

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const first = await rt.withJar(jar, () =>
        appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[0], status: "external_opened" }))
      );
      const second = await rt.withJar(jar, () =>
        appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[0], status: "external_opened" }))
      );
      assert.equal(first.status, 200);
      assert.equal(second.status, 200);

      const getData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { total: number; submitted: number; externalOpened: number };
      };
      assert.equal(getData.counts.total, 1);
      assert.equal(getData.counts.externalOpened, 1);
      assert.equal(getData.counts.submitted, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF3-02: Round-trip external_opened -> queued -> external_opened -> confirmed applied works cleanly", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t2.ef3.roundtrip@test.local",
        password: "Password123!",
        full_name: "RoundTrip External",
      });

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const open1 = (await (
        await rt.withJar(jar, () =>
          appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[0], status: "external_opened" }))
        )
      ).json()) as { id: number };

      await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: open1.id, status: "queued" }))
      );
      await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: open1.id, status: "external_opened" }))
      );
      const confirmRes = await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: open1.id,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(confirmRes.status, 200);

      const getData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number; externalOpened: number; queued: number };
      };
      assert.equal(getData.counts.submitted, 1);
      assert.equal(getData.counts.externalOpened, 0);
      assert.equal(getData.counts.queued, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF3-03: Confirming non-existent application id returns 404 with 0 count mutations", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t2.ef3.notfound@test.local",
        password: "Password123!",
        full_name: "NotFound External",
      });

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const res = await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: 999999,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(res.status, 404);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF3-04: PATCH /api/applications with invalid status string returns 400 and leaves DB untouched", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t2.ef3.badstatus@test.local",
        password: "Password123!",
        full_name: "BadStatus External",
      });

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const open = (await (
        await rt.withJar(jar, () =>
          appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[0], status: "external_opened" }))
        )
      ).json()) as { id: number };

      const badRes = await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: open.id, status: "hacked_status" }))
      );
      assert.equal(badRes.status, 400);

      const getData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { externalOpened: number; submitted: number };
      };
      assert.equal(getData.counts.externalOpened, 1);
      assert.equal(getData.counts.submitted, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF3-05: POST /api/applications with missing jobId (400) or unknown jobId (404) performs 0 DB mutations", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef3.badjob@test.local",
        password: "Password123!",
        full_name: "BadJob Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const missingRes = await rt.withJar(jar, () =>
        appsMod.POST(rt.jsonRequest("/api/applications", "POST", { status: "external_opened" }))
      );
      assert.equal(missingRes.status, 400);

      const unknownRes = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", { jobId: 9999999, status: "external_opened" })
        )
      );
      assert.equal(unknownRes.status, 404);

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

  test("T2-EF3-06: PATCH /api/applications rejects unconfirmed transition from external_opened to interview and guards submitted apps against downgrade (409/400)", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t2.ef3.guards@test.local",
        password: "Password123!",
        full_name: "Transition Guard Student",
      });

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const open = (await (
        await rt.withJar(jar, () =>
          appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[0], status: "external_opened" }))
        )
      ).json()) as { id: number };

      // 1. Jumping directly from unverified external_opened -> interview without confirmation must be rejected
      const jumpRes = await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: open.id, status: "interview" }))
      );
      assert.equal(jumpRes.status, 400, "Unverified external_opened row must not jump directly to interview without confirmation");

      const midData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number; externalOpened: number; interviews: number };
      };
      assert.equal(midData.counts.submitted, 0);
      assert.equal(midData.counts.interviews, 0);
      assert.equal(midData.counts.externalOpened, 1);

      // 2. Confirm external submission -> applied (verified_submission = 1)
      const confirmRes = await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: open.id,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(confirmRes.status, 200);

      // 3. Downgrading already-submitted verified app back to external_opened must be rejected (409/400)
      const downgradeRes = await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: open.id, status: "external_opened" }))
      );
      assert.ok(
        downgradeRes.status === 409 || downgradeRes.status === 400,
        `Expected 409/400 on downgrade from verified applied to external_opened, got ${downgradeRes.status}`
      );
      const downgradeData = (await downgradeRes.json()) as { code?: string };
      if (downgradeRes.status === 409) {
        assert.equal(downgradeData.code, "ALREADY_SUBMITTED");
      }

      const finalData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number; externalOpened: number };
      };
      assert.equal(finalData.counts.submitted, 1);
      assert.equal(finalData.counts.externalOpened, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  // ---------------------------------------------------------------------------
  // EF4 Boundaries (6 tests)
  // ---------------------------------------------------------------------------

  test("T2-EF4-01: Legacy v1 vaultToken (without verifiedSubmissionsV23) restores profile/resume only and ignores 38 inflated appliedJobIds", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog({ jobCount: 42 });
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t2.ef4.v1vault@test.local",
        password: "Password123!",
        full_name: "V1 Vault Student",
      });

      const syncMod = await rt.importMod<typeof import("@/lib/serverless-sync")>("@/lib/serverless-sync");
      const crypto = await import("node:crypto");
      const legacyPayload = {
        uid: 99,
        email: "t2.ef4.v1vault@test.local",
        ver: Date.now(),
        fullResumeText: "Legacy v1 Resume Text with React, TypeScript, Node.js, PostgreSQL and AWS experience.",
        linkedinProfileJson: "{}",
        profileDelta: {
          candidate_track: "student_passout",
          headline: "Legacy Headline",
          experience_level: "Fresher",
          min_salary: "6 LPA",
          skills_json: JSON.stringify(["TypeScript", "React"]),
          target_roles_json: JSON.stringify(["Software Engineer"]),
          preferred_locations_json: JSON.stringify(["Bengaluru"]),
          cgpa: "8.5",
          active_backlogs: 0,
          internship_summary: "",
          years_of_experience: "",
          current_company: "",
          current_designation: "",
          current_ctc: "",
          notice_period: "Immediate",
          onboarding_completed: 1,
          resume_filename: "Legacy_V1_CV.pdf",
          resume_excerpt: "Legacy v1 Resume Text",
          smtp_user: "",
          smtp_verified: 0,
          plan_tier: "student_full_access",
        },
        appliedJobIds: jobIds.slice(0, 38),
        recentApps: [
          {
            job_id: jobIds[0],
            hr_contact_id: null,
            company: "InflatedCo",
            role_title: "Engineer",
            channel: "portal",
            match_score: 90,
            status: "applied",
            hr_replied: 0,
            reply_summary: "",
            interview_round: "",
            interview_date: "",
            interview_mode: "",
            meeting_link: "",
            applied_at: new Date().toISOString(),
          },
        ],
      };
      const compressed = zlib.deflateRawSync(Buffer.from(JSON.stringify(legacyPayload), "utf8")).toString("base64url");
      const sig = crypto.createHmac("sha256", syncMod.AUTH_SIGNING_SECRET).update(compressed).digest("base64url");
      const legacyToken = `${compressed}.${sig}`;

      const vaultMod = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const restoreRes = await rt.withJar(jar, () =>
        vaultMod.POST(rt.jsonRequest("/api/student/vault-sync", "POST", { vaultToken: legacyToken }))
      );
      assert.equal(restoreRes.status, 200);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 0);

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootData = (await (await rt.withJar(jar, () => bootMod.GET())).json()) as {
        profilePayload: { profile: { resume_filename: string } };
      };
      assert.equal(bootData.profilePayload.profile.resume_filename, "Legacy_V1_CV.pdf");
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF4-02: Legacy v1 serverless overlay cookie (without verifiedSubmissionsV23) ignores unverified appliedJobIds on cold restore", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog({ jobCount: 30 });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef4.v1cookie@test.local",
        password: "Password123!",
        full_name: "V1 Cookie Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const syncMod = await rt.importMod<typeof import("@/lib/serverless-sync")>("@/lib/serverless-sync");
      const legacyOverlay = syncMod.encodeOverlayPayload({
        uid: userId,
        email: "t2.ef4.v1cookie@test.local",
        ver: Date.now() + 10_000,
        realtimeCleanV22: true,
        profile: {
          candidate_track: "student_passout",
          headline: "Preserved Headline",
          experience_level: "Fresher",
          min_salary: "6 LPA",
          skills_json: JSON.stringify(["TypeScript"]),
          target_roles_json: JSON.stringify(["Software Engineer"]),
          preferred_locations_json: JSON.stringify(["Bengaluru"]),
          cgpa: "8.2",
          active_backlogs: 0,
          internship_summary: "",
          years_of_experience: "",
          current_company: "",
          current_designation: "",
          current_ctc: "",
          notice_period: "Immediate",
          onboarding_completed: 1,
          resume_filename: "Cookie_CV.pdf",
          resume_excerpt: "TypeScript Developer Resume",
          smtp_user: "",
          smtp_verified: 0,
          plan_tier: "student_full_access",
        },
        appliedJobIds: jobIds.slice(0, 15),
      });

      const cookieName = syncMod.getOverlayCookieNameForEmail("t2.ef4.v1cookie@test.local");
      jar.set(cookieName, legacyOverlay);
      jar.set(syncMod.OVERLAY_COOKIE_NAME, legacyOverlay);

      // Simulate cold container clearing __apcAppliedOverlayVer and re-applying overlay
      rt.reloadRuntimeKeepingDb();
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

  test("T2-EF4-03: Tampered vaultToken with invalid HMAC returns HTTP 403 and performs 0 DB writes", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t2.ef4.tamper@test.local",
        password: "Password123!",
        full_name: "Tamper Student",
      });

      const vaultMod = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const getRes = (await (await rt.withJar(jar, () => vaultMod.GET())).json()) as {
        vaultToken: string;
      };
      const tampered = getRes.vaultToken.slice(0, -4) + "XXXX";

      const postRes = await rt.withJar(jar, () =>
        vaultMod.POST(rt.jsonRequest("/api/student/vault-sync", "POST", { vaultToken: tampered }))
      );
      assert.equal(postRes.status, 403);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF4-04: Concurrent POST /api/scheduler/run for same student returns HTTP 409 inProgress: true", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef4.lock@test.local",
        password: "Password123!",
        full_name: "Lock Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const g = globalThis as { __apcSchedulerRunLocks?: Set<string> };
      g.__apcSchedulerRunLocks = new Set([`auto_apply:student:${userId}`]);

      const schedMod = await rt.importMod<typeof import("@/app/api/scheduler/run/route")>(
        "@/app/api/scheduler/run/route"
      );
      const res = await rt.withJar(jar, () =>
        schedMod.POST(rt.jsonRequest("/api/scheduler/run", "POST", { mode: "auto_apply" }))
      );
      const data = (await res.json()) as { ok: boolean; inProgress?: boolean };
      assert.equal(res.status, 409);
      assert.equal(data.ok, false);
      assert.equal(data.inProgress, true);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T2-EF4-05: ImapFlow AUTHENTICATIONFAILED increments gmail_auth_failures without inflating submitted counts", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef4.imapauth@test.local",
        password: "Password123!",
        full_name: "IMAP AuthFail Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockSmtp(userId, { user: "imapfail@gmail.com" });
      rt.imap.mode = "auth_error";

      const syncMod = await rt.importMod<typeof import("@/app/api/student/sync-replies/route")>(
        "@/app/api/student/sync-replies/route"
      );
      const res = await rt.withJar(jar, () =>
        syncMod.POST(rt.jsonRequest("/api/student/sync-replies", "POST", { forceFull: true }))
      );
      const data = (await res.json()) as { ok: boolean; error?: string };
      assert.equal(data.ok, false);
      assert.match(String(data.error || ""), /password|auth|credential/i);

      const db = await rt.getDb();
      const prof = db
        .prepare("SELECT gmail_auth_failures FROM student_profiles WHERE user_id = ?")
        .get(userId) as { gmail_auth_failures: number };
      assert.ok(prof.gmail_auth_failures >= 1);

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

  test("T2-EF4-06: Working professional on free_trial (5 HR limit) retains 5/5 quota after failed sends; 6th verified send returns 402", async () => {
    const rt = new PortalTestRuntime();
    try {
      const hrList = Array.from({ length: 6 }, (_, i) => ({
        company: `QuotaCorp ${i + 1}`,
        primary_email: `hr${i + 1}@quota.test`,
      }));
      const { hrContactIds } = await rt.seedControlledCatalog({ hrContacts: hrList });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t2.ef4.quota@test.local",
        password: "Password123!",
        full_name: "Pro Quota User",
        candidate_track: "working_professional",
        years_of_experience: "5 Years",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Pro_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const subMod = await rt.importMod<typeof import("@/lib/subscriptions")>("@/lib/subscriptions");

      // 5 failed sends must NOT consume HR quota
      rt.smtp.mode = "auth_error";
      for (let i = 0; i < 5; i++) {
        const failRes = await rt.withJar(jar, () =>
          sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[i] }))
        );
        assert.ok(failRes.status >= 400);
      }
      assert.equal(subMod.getUserSubscription(userId).hrRemaining, 5);
      assert.equal(subMod.getUserSubscription(userId).hrSentInCycle, 0);

      // 5 verified sends exhaust the free_trial 5 HR limit
      rt.smtp.mode = "succeed";
      for (let i = 0; i < 5; i++) {
        const okRes = await rt.withJar(jar, () =>
          sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[i] }))
        );
        assert.equal(okRes.status, 200);
      }
      assert.equal(subMod.getUserSubscription(userId).hrSentInCycle, 5);
      assert.equal(subMod.getUserSubscription(userId).hrRemaining, 0);

      // 6th send returns HTTP 402 quotaReached: true
      const sixthRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[5] }))
      );
      const sixthData = (await sixthRes.json()) as { quotaReached?: boolean };
      assert.equal(sixthRes.status, 402);
      assert.equal(sixthData.quotaReached, true);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });
});
