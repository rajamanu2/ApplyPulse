import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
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

describe("Tier 3 — Cross-Feature Pairwise Combinations (8 tests)", () => {
  test("T3-01: Failed HR send + external open + confirmed external + cold container overlay/vault roundtrip", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds, hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t3.01.combo@test.local",
        password: "Password123!",
        full_name: "Combo Student 1",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Combo_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId);
      rt.smtp.mode = "auth_error";

      // 1. Failed HR send -> 0 applied
      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const failSend = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      assert.ok(failSend.status >= 400);

      // 2. Open 2 external jobs, confirm 1
      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const open1 = (await (
        await rt.withJar(jar, () =>
          appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[0], status: "external_opened" }))
        )
      ).json()) as { id: number };
      await rt.withJar(jar, () =>
        appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[1], status: "external_opened" }))
      );
      await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: open1.id,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );

      // Capture vaultToken before cold wipe
      const vaultMod = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const { vaultToken } = (await (await rt.withJar(jar, () => vaultMod.GET())).json()) as {
        vaultToken: string;
      };

      // Cold container wipe & restore via vault + overlay
      rt.wipeForColdRestart();
      const jar2 = rt.createJar();
      await rt.registerStudent(jar2, {
        email: "t3.01.combo@test.local",
        password: "Password123!",
        full_name: "Combo Student 1",
      });
      await rt.seedControlledCatalog();
      const vaultMod2 = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const restoreRes = await rt.withJar(jar2, () =>
        vaultMod2.POST(rt.jsonRequest("/api/student/vault-sync", "POST", { vaultToken }))
      );
      assert.equal(restoreRes.status, 200);

      const bootMod2 = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootData = (await (await rt.withJar(jar2, () => bootMod2.GET())).json()) as {
        appCounts: { submitted: number; externalOpened: number };
      };
      assert.equal(bootData.appCounts.submitted, 1);

      const appsMod2 = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsData = (await (await rt.withJar(jar2, () => appsMod2.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 1);

      const adminJar = rt.createJar();
      await rt.login(adminJar, "admin@apc.edu", "admin123");
      const adminMod2 = await rt.importMod<typeof import("@/app/api/admin/overview/route")>(
        "@/app/api/admin/overview/route"
      );
      const adminData = (await (
        await rt.withJar(adminJar, () => adminMod2.GET(rt.jsonRequest("/api/admin/overview", "GET")))
      ).json()) as { metrics: { submittedApps: number } };
      assert.equal(adminData.metrics.submittedApps, 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T3-02: Auto-Apply with 0 valid emails (all Gmail sends 500 + no mailto:) yields hrEmailsSent === 0 and externalApplyQueue > 0", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({
        hrContacts: [
          { company: "FailGmail1", primary_email: "hr1@fail.test" },
          { company: "FailGmail2", primary_email: "hr2@fail.test" },
        ],
      });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t3.02.zeroemails@test.local",
        password: "Password123!",
        full_name: "Zero Valid Emails",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Resume.pdf", buildMinimalPdfBuffer());
      await rt.connectMockGoogleOAuth(userId);
      rt.fetchState.gmailSendMode = "fail_500";

      const schedMod = await rt.importMod<typeof import("@/app/api/scheduler/run/route")>(
        "@/app/api/scheduler/run/route"
      );
      const res = await rt.withJar(jar, () =>
        schedMod.POST(rt.jsonRequest("/api/scheduler/run", "POST", { mode: "auto_apply" }))
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        hrEmailsSent: number;
        queueItemsAdded: number;
        externalApplyQueue?: unknown[];
        deliveryError?: string;
        error?: string;
        summary?: string;
      };
      assert.equal(data.hrEmailsSent, 0);
      assert.ok(data.queueItemsAdded > 0);
      assert.ok(Array.isArray(data.externalApplyQueue) && data.externalApplyQueue.length > 0);
      assert.ok(
        Boolean(data.deliveryError) ||
          Boolean(data.error) ||
          /error|fail|500/i.test(String(data.summary || "")),
        "Scheduler response must surface Gmail 500 delivery failure rather than silent 0-error summary"
      );

      const db = await rt.getDb();
      const hrAppliedCount = (
        db
          .prepare(
            "SELECT COUNT(*) as c FROM applications WHERE student_id = ? AND hr_contact_id IS NOT NULL AND status = 'applied'"
          )
          .get(userId) as { c: number }
      ).c;
      assert.equal(hrAppliedCount, 0, "Failed Gmail 500 sends must write 0 HR applied rows (verified or unverified)");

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

  test("T3-03: Subscription quota counts verified submissions only (queued, external_opened, failed, gmail_sync consume 0 quota)", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds, hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t3.03.quota@test.local",
        password: "Password123!",
        full_name: "Quota Combo User",
        candidate_track: "working_professional",
        years_of_experience: "4 Years",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Quota_Combo.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId);

      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);

      // 3 queued + 2 external_opened + 1 unverified gmail_sync
      for (let i = 0; i < 3; i++) {
        db.prepare(
          `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission)
           VALUES (?, ?, 'QueuedCo', 'Dev', 'external_ats', 'queued', 0)`
        ).run(userId, jobIds[i]);
      }
      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const open1 = (await (
        await rt.withJar(jar, () =>
          appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[3], status: "external_opened" }))
        )
      ).json()) as { id: number };
      await rt.withJar(jar, () =>
        appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[4], status: "external_opened" }))
      );
      db.prepare(
        `INSERT INTO applications (student_id, company, role_title, channel, status, verified_submission)
         VALUES (?, 'SyncCo', 'Dev', 'gmail_sync', 'interview', 0)`
      ).run(userId);

      // 2 failed HR sends
      rt.smtp.mode = "auth_error";
      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[1] }))
      );

      const subMod = await rt.importMod<typeof import("@/lib/subscriptions")>("@/lib/subscriptions");
      let sub = subMod.getUserSubscription(userId);
      assert.equal(sub.jobsAppliedInCycle, 0);
      assert.equal(sub.hrSentInCycle, 0);

      // Now 1 verified HR send + 1 confirmed external submission
      rt.smtp.mode = "succeed";
      const okSend = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      assert.equal(okSend.status, 200);
      await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: open1.id,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );

      sub = subMod.getUserSubscription(userId);
      assert.equal(sub.hrSentInCycle, 1);
      assert.equal(sub.jobsAppliedInCycle, 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T3-04: Inbox sync upgrades verified Acme app to interview while ignoring Razorpay noise and unmatched Beta Corp assessment", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog({
        hrContacts: [{ company: "Acme Cloud Systems", primary_email: "hr@acme-cloud.test" }],
      });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t3.04.inbox@test.local",
        password: "Password123!",
        full_name: "Inbox Upgrade Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Acme_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId, { user: "inbox.upgrade@gmail.com" });

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const sendRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      assert.equal(sendRes.status, 200);

      rt.imap.messages = [
        {
          uid: 201,
          envelope: {
            from: [{ address: "no-reply@razorpay.com", name: "Razorpay" }],
            subject: "Payment Receipt for Order #9912",
            date: new Date(),
            messageId: "<rzp-201@razorpay.com>",
          },
          source: "From: Razorpay <no-reply@razorpay.com>\r\nSubject: Payment Receipt\r\n\r\nReceipt.",
        },
        {
          uid: 202,
          envelope: {
            from: [{ address: "hr@acme-cloud.test", name: "Acme Cloud Systems HR" }],
            subject: "Re: Application — Technical Interview Invitation",
            date: new Date(),
            messageId: "<acme-iv-202@acme-cloud.test>",
          },
          source:
            "From: Acme HR <hr@acme-cloud.test>\r\nSubject: Re: Application — Technical Interview Invitation\r\n\r\nWe would like to schedule your technical interview on Monday at 3 PM.",
        },
        {
          uid: 203,
          envelope: {
            from: [{ address: "assess@beta-unapplied.test", name: "Beta Corp Talent" }],
            subject: "Beta Corp Online Coding Assessment Invitation",
            date: new Date(),
            messageId: "<beta-oa-203@beta-unapplied.test>",
          },
          source:
            "From: Beta Corp <assess@beta-unapplied.test>\r\nSubject: Beta Corp Online Coding Assessment Invitation\r\n\r\nComplete this assessment.",
        },
      ];

      const syncMod = await rt.importMod<typeof import("@/app/api/student/sync-replies/route")>(
        "@/app/api/student/sync-replies/route"
      );
      await rt.withJar(jar, () =>
        syncMod.POST(rt.jsonRequest("/api/student/sync-replies", "POST", { forceFull: true }))
      );

      const db = await rt.getDb();
      const acmeApp = db
        .prepare("SELECT status, verified_submission FROM applications WHERE student_id = ? AND hr_contact_id = ?")
        .get(userId, hrContactIds[0]) as { status: string; verified_submission: number };
      assert.equal(acmeApp.status, "interview");
      assert.equal(acmeApp.verified_submission, 1);

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 1, "Unmatched Beta Corp email must NOT inflate submitted count to 2");
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T3-05: Global SMTP env vars present + Google OAuth connected still dispatches via live_gmail_oauth with PDF attached", async () => {
    const rt = new PortalTestRuntime({
      preserveEnv: {
        SMTP_HOST: "smtp.global-env.test",
        SMTP_PORT: "587",
        SMTP_USER: "global-noreply@applypulse.test",
        SMTP_PASS: "global-pass",
      },
    });
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t3.05.globaloauth@test.local",
        password: "Password123!",
        full_name: "OAuth Priority Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const pdfBytes = buildMinimalPdfBuffer();
      await rt.uploadResume(jar, "Priority_OAuth_CV.pdf", pdfBytes);
      await rt.connectMockGoogleOAuth(userId);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const res = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      const data = (await res.json()) as Record<string, unknown>;
      assert.equal(res.status, 200);
      assert.equal(data.mode, "live_gmail_oauth");
      assert.equal(rt.smtp.sentEmails.length, 0);
      assert.equal(rt.fetchState.gmailSentRequests.length, 1);
      assert.ok(rt.fetchState.gmailSentRequests[0].attachments[0].content.equals(pdfBytes));
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T3-06: Resume fallback chain: disk -> SQLite blob -> cold container overlay resume_text >= 50 chars", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog({
        hrContacts: [
          { company: "DiskCo", primary_email: "hr1@chain.test" },
          { company: "BlobCo", primary_email: "hr2@chain.test" },
          { company: "ColdCo", primary_email: "hr3@chain.test" },
        ],
      });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t3.06.reschain@test.local",
        password: "Password123!",
        full_name: "Resume Chain Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const pdfBytes = buildMinimalPdfBuffer([
        "Resume Chain Student - Full Stack Developer",
        "Skills: TypeScript, React, Next.js, Node.js, PostgreSQL, AWS, Docker",
        "Experience: 3 years designing distributed backend APIs and React frontends.",
      ]);
      await rt.uploadResume(jar, "Chain_Resume.pdf", pdfBytes);
      await rt.connectMockSmtp(userId);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );

      // 1. Send via disk file
      const r1 = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      assert.equal(r1.status, 200);
      assert.ok(rt.smtp.sentEmails[0].attachments[0].contentBuffer.equals(pdfBytes));

      // 2. Delete disk file -> falls back to SQLite resume_blob
      const db = await rt.getDb();
      const profRow = db
        .prepare("SELECT resume_path FROM student_profiles WHERE user_id = ?")
        .get(userId) as { resume_path: string };
      if (profRow.resume_path && fs.existsSync(profRow.resume_path)) {
        fs.unlinkSync(profRow.resume_path);
      }
      const r2 = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[1] }))
      );
      assert.equal(r2.status, 200);
      assert.ok(rt.smtp.sentEmails[1].attachments[0].contentBuffer.equals(pdfBytes));

      // 3. Cold container wipe (no disk, no blob) + restore via overlay (preserving resume_filename + resume_text >= 50)
      const syncMod = await rt.importMod<typeof import("@/lib/serverless-sync")>("@/lib/serverless-sync");
      await rt.withJar(jar, () => syncMod.saveServerlessStateOverlay(userId));
      rt.wipeForColdRestart();
      await rt.seedControlledCatalog({
        hrContacts: [
          { company: "DiskCo", primary_email: "hr1@chain.test" },
          { company: "BlobCo", primary_email: "hr2@chain.test" },
          { company: "ColdCo", primary_email: "hr3@chain.test" },
        ],
      });
      // Re-open with preserved cookie jar -> getCurrentUser() hydrates user + applies overlay
      const sendMod2 = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const r3 = await rt.withJar(jar, () =>
        sendMod2.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[2] }))
      );
      assert.equal(r3.status, 200);
      const coldAttachment = rt.smtp.sentEmails[2].attachments[0].contentBuffer;
      assert.ok(coldAttachment.byteLength > 100);
      assert.ok(coldAttachment.subarray(0, 8).toString("latin1").startsWith("%PDF-1.4"));
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T3-07: Batch Direct HR send partial failure marks ONLY succeeded contacts as applied and surfaces failure details", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog({
        hrContacts: [
          { company: "BatchOne", primary_email: "c1@batch.test" },
          { company: "BatchTwo", primary_email: "c2@batch.test" },
          { company: "BatchThree", primary_email: "c3@batch.test" },
        ],
      });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t3.07.batch@test.local",
        password: "Password123!",
        full_name: "Batch Partial Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Batch_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId);
      rt.smtp.mode = "partial_fail";
      rt.smtp.failingRecipients = new Set(["c2@batch.test"]);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const res = await rt.withJar(jar, () =>
        sendMod.POST(
          rt.jsonRequest("/api/hr-contacts/send", "POST", {
            contactIds: hrContactIds,
          })
        )
      );
      const data = (await res.json()) as Record<string, unknown>;
      assert.equal(res.status, 200);
      assert.equal(data.sentCount, 2);
      assert.ok(
        Array.isArray(data.failures) && data.failures.length === 1,
        "Partial failure response must surface failed contact details"
      );

      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);
      const rows = db
        .prepare("SELECT hr_contact_id, status, verified_submission FROM applications WHERE student_id = ?")
        .all(userId) as Array<{ hr_contact_id: number; status: string; verified_submission: number }>;
      assert.equal(rows.find((r) => r.hr_contact_id === hrContactIds[0])?.verified_submission, 1);
      assert.equal(rows.find((r) => r.hr_contact_id === hrContactIds[2])?.verified_submission, 1);
      const c2Row = rows.find((r) => r.hr_contact_id === hrContactIds[1]);
      assert.ok(!c2Row || c2Row.status !== "applied", "Failed batch contact c2 must NOT be marked applied");

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const appsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 2);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T3-08: Auto-Apply probes external career pages for mailto:, emails Job A with resume, and queues Job B", async () => {
    const rt = new PortalTestRuntime();
    try {
      const db = await rt.getDb();
      db.exec("DELETE FROM applications; DELETE FROM jobs; DELETE FROM hr_contacts;");
      const insJob = db.prepare(
        `INSERT INTO jobs (external_id, source, title, company, location, remote, salary, description, tags_json, apply_url, hr_email)
         VALUES (?, 'greenhouse_live', ?, ?, 'Bengaluru / Remote', 1, '15 LPA', ?, ?, ?, '')`
      );
      const jobARes = insJob.run(
        "probe-job-a",
        "Full Stack TypeScript React Node.js Engineer",
        "Company A",
        "TypeScript React Next.js Node.js PostgreSQL AWS",
        JSON.stringify(["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL", "AWS"]),
        "https://careers.test/company-a"
      );
      const jobAId = Number(jobARes.lastInsertRowid);
      const jobBRes = insJob.run(
        "probe-job-b",
        "Full Stack TypeScript React Node.js Developer",
        "Company B",
        "TypeScript React Next.js Node.js PostgreSQL AWS",
        JSON.stringify(["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL", "AWS"]),
        "https://careers.test/company-b"
      );
      const jobBId = Number(jobBRes.lastInsertRowid);
      for (let i = 3; i <= 26; i++) {
        insJob.run(
          `filler-job-${i}`,
          `Mainframe COBOL Operator ${i}`,
          `LegacyCorp ${i}`,
          "COBOL JCL",
          JSON.stringify(["COBOL"]),
          `https://careers.test/filler-${i}`
        );
      }

      rt.fetchState.careerPages.set("https://careers.test/company-a", {
        status: 200,
        html: `<html><body>Send CV to <a href="mailto:hr@companya.test">hr@companya.test</a></body></html>`,
      });
      rt.fetchState.careerPages.set("https://careers.test/company-b", {
        status: 200,
        html: `<html><body><a href="/apply">Apply on Workday portal</a></body></html>`,
      });

      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t3.08.probe@test.local",
        password: "Password123!",
        full_name: "Mailto Probe Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const pdfBytes = buildMinimalPdfBuffer();
      await rt.uploadResume(jar, "Probe_CV.pdf", pdfBytes);
      await rt.connectMockSmtp(userId);

      const schedMod = await rt.importMod<typeof import("@/app/api/scheduler/run/route")>(
        "@/app/api/scheduler/run/route"
      );
      const res = await rt.withJar(jar, () =>
        schedMod.POST(
          rt.jsonRequest("/api/scheduler/run", "POST", {
            mode: "auto_apply",
            source: "greenhouse_live",
          })
        )
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        hrEmailsSent: number;
        externalApplyQueue?: Array<{ jobId: number }>;
      };
      assert.equal(data.hrEmailsSent, 1);
      assert.equal(rt.smtp.sentEmails.length, 1);
      assert.equal(rt.smtp.sentEmails[0].to, "hr@companya.test");
      assert.ok(rt.smtp.sentEmails[0].attachments[0].contentBuffer.equals(pdfBytes));

      assert.equal(hasColumn(db, "applications", "verified_submission"), true);
      const appA = db
        .prepare("SELECT status, verified_submission FROM applications WHERE student_id = ? AND job_id = ?")
        .get(userId, jobAId) as { status: string; verified_submission: number };
      const appB = db
        .prepare("SELECT status, verified_submission FROM applications WHERE student_id = ? AND job_id = ?")
        .get(userId, jobBId) as { status: string; verified_submission: number };
      assert.equal(appA.status, "applied");
      assert.equal(appA.verified_submission, 1);
      assert.equal(appB.status, "queued");
      assert.equal(appB.verified_submission, 0);
      assert.ok(data.externalApplyQueue?.some((q) => q.jobId === jobBId));
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });
});
