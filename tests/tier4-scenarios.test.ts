import assert from "node:assert/strict";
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

describe("Tier 4 — Real-World End-to-End Application Journeys (5 scenarios)", () => {
  test("T4-J1: New student gated without resume/Gmail -> uploads PDF -> connects OAuth -> HR send + external open/confirm -> cold restart preserves 2 verified submissions & resume", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds, hrContactIds } = await rt.seedControlledCatalog({
        hrContacts: [
          { company: "Acme Cloud", primary_email: "hr@acme.test" },
          { company: "Nova Systems", primary_email: "talent@nova.test" },
        ],
      });

      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t4.j1.student@test.local",
        password: "Password123!",
        full_name: "Journey One Student",
        center: "Paderu",
      });
      assert.equal(reg.status, 200);
      const userId = Number((reg.data.user as { id: number }).id);

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );

      // 1. Starts at 0
      const boot0 = (await (await rt.withJar(jar, () => bootMod.GET())).json()) as {
        appCounts: { submitted: number };
      };
      assert.equal(boot0.appCounts.submitted, 0);

      // 2. Blocked without resume
      const noRes = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      assert.equal(noRes.status, 400);
      assert.equal(((await noRes.json()) as { code?: string }).code, "RESUME_REQUIRED");

      // 3. Upload PDF -> blocked without Gmail/SMTP
      const pdfBytes = buildMinimalPdfBuffer([
        "Journey One Student - Full Stack Engineer",
        "Skills: TypeScript, React, Next.js, Node.js, PostgreSQL, AWS",
        "Projects: Built cloud job analytics platform and automated REST pipelines.",
      ]);
      const up = await rt.uploadResume(jar, "Journey_One_CV.pdf", pdfBytes);
      assert.equal(up.status, 200);

      const noMail = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      assert.equal(noMail.status, 400);
      assert.equal(((await noMail.json()) as { code?: string }).code, "EMAIL_NOT_CONNECTED");

      // 4. Connect Google OAuth -> send 1 Direct HR email
      await rt.connectMockGoogleOAuth(userId);
      const hrSend = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      assert.equal(hrSend.status, 200);
      assert.equal(rt.fetchState.gmailSentRequests.length, 1);
      assert.ok(rt.fetchState.gmailSentRequests[0].attachments[0].content.equals(pdfBytes));

      // 5. Open 2 external sites, confirm 1, leave 1 pending
      const ext1 = (await (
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
            id: ext1.id,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );

      // 6. Verify counts across bootstrap, applications, admin/overview === 2
      const boot1 = (await (await rt.withJar(jar, () => bootMod.GET())).json()) as {
        appCounts: { submitted: number; externalOpened: number };
      };
      assert.equal(boot1.appCounts.submitted, 2);
      assert.equal(boot1.appCounts.externalOpened, 1);

      const vaultMod = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const { vaultToken } = (await (await rt.withJar(jar, () => vaultMod.GET())).json()) as {
        vaultToken: string;
      };

      // 7. Cold container restart: wipe SQLite DB, preserve cookie jar & vaultToken, hydrate
      rt.wipeForColdRestart();
      await rt.seedControlledCatalog({
        hrContacts: [
          { company: "Acme Cloud", primary_email: "hr@acme.test" },
          { company: "Nova Systems", primary_email: "talent@nova.test" },
        ],
      });

      const bootMod2 = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const vaultMod2 = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const sendMod2 = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );

      // Hydrate user + overlay via bootstrap, then restore full resume text via vault-sync
      await rt.withJar(jar, () => bootMod2.GET());
      const restore = await rt.withJar(jar, () =>
        vaultMod2.POST(rt.jsonRequest("/api/student/vault-sync", "POST", { vaultToken }))
      );
      assert.equal(restore.status, 200);

      const boot2 = (await (await rt.withJar(jar, () => bootMod2.GET())).json()) as {
        appCounts: { submitted: number };
      };
      assert.equal(boot2.appCounts.submitted, 2);

      // Re-connect OAuth token on cold DB and verify cold-container resume text still attaches a valid PDF on 2nd send
      const db2 = await rt.getDb();
      const restoredUser = db2
        .prepare("SELECT id FROM users WHERE lower(email) = 't4.j1.student@test.local'")
        .get() as { id: number };
      await rt.connectMockGoogleOAuth(restoredUser.id);
      const hrSend2 = await rt.withJar(jar, () =>
        sendMod2.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[1] }))
      );
      assert.equal(hrSend2.status, 200);
      assert.equal(rt.fetchState.gmailSentRequests.length, 2);
      assert.ok(
        rt.fetchState.gmailSentRequests[1].attachments[0].content
          .subarray(0, 8)
          .toString("latin1")
          .startsWith("%PDF-1.4")
      );
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T4-J2: Legacy inflated student (38 pre-V23 fake rows + 2 verified rows + v1 95-app vault) reconciles to submitted === 2", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog({ jobCount: 100 });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t4.j2.legacy38@test.local",
        password: "Password123!",
        full_name: "Legacy 38 Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.getDb();

      // Inject 38 pre-V23 unverified rows + 2 genuine delivered rows
      rt.reloadRuntimeKeepingDb();
      const rawDb = new DatabaseSync(path.join(rt.dataDir, "portal.db"));
      const ins = rawDb.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, delivery_note)
         VALUES (?, ?, ?, 'Engineer', ?, ?, ?)`
      );
      for (let i = 0; i < 38; i++) {
        const st = i % 5 === 0 ? "submitted" : "applied";
        const note =
          i % 3 === 0
            ? "Auto-applied via 1-Click Autopilot"
            : i % 3 === 1
              ? "Tracked via 1-click assisted apply (Resume + LinkedIn tailored cover letter)"
              : "Application & tailored Resume+LinkedIn cover letter logged in ApplyPulse";
        ins.run(userId, jobIds[i], `LegacyFake ${i}`, "portal", st, note);
      }
      ins.run(
        userId,
        jobIds[50],
        "GenuineOne",
        "hr_email",
        "applied",
        "Delivered via student@gmail.com with resume attached (cv.pdf)"
      );
      ins.run(
        userId,
        jobIds[51],
        "GenuineTwo",
        "hr_email",
        "interview",
        "Delivered directly to hr@genuinetwo.com via connected Google Gmail OAuth API."
      );
      rawDb.exec("PRAGMA user_version = 22;");
      rawDb.close();

      // Trigger Migration V23
      const db = await rt.getDb();
      assert.equal(hasColumn(db, "applications", "verified_submission"), true);

      // Apply legacy v1 vault claiming 95 appliedJobIds
      const syncMod = await rt.importMod<typeof import("@/lib/serverless-sync")>("@/lib/serverless-sync");
      const crypto = await import("node:crypto");
      const v1Payload = {
        uid: userId,
        email: "t4.j2.legacy38@test.local",
        ver: Date.now(),
        fullResumeText: "Legacy 38 Student Resume with TypeScript, React, Node.js, PostgreSQL.",
        linkedinProfileJson: "{}",
        appliedJobIds: jobIds.slice(0, 95),
      };
      const compressed = zlib.deflateRawSync(Buffer.from(JSON.stringify(v1Payload), "utf8")).toString("base64url");
      const sig = crypto.createHmac("sha256", syncMod.AUTH_SIGNING_SECRET).update(compressed).digest("base64url");
      const v1Token = `${compressed}.${sig}`;

      const vaultMod = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      await rt.withJar(jar, () =>
        vaultMod.POST(rt.jsonRequest("/api/student/vault-sync", "POST", { vaultToken: v1Token }))
      );

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootData = (await (await rt.withJar(jar, () => bootMod.GET())).json()) as {
        appCounts: { submitted: number };
      };
      assert.equal(bootData.appCounts.submitted, 2);

      const adminJar = rt.createJar();
      await rt.login(adminJar, "admin@apc.edu", "admin123");
      const adminMod = await rt.importMod<typeof import("@/app/api/admin/overview/route")>(
        "@/app/api/admin/overview/route"
      );
      const adminData = (await (
        await rt.withJar(adminJar, () => adminMod.GET(rt.jsonRequest("/api/admin/overview", "GET")))
      ).json()) as { metrics: { submittedApps: number } };
      assert.equal(adminData.metrics.submittedApps, 2);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T4-J3: Working professional free_trial (5 HR limit): 2 failed sends -> 3 verified HR -> 2 ext open/1 confirm -> Auto-Apply capped at remaining 2 -> 6th returns 402", async () => {
    const rt = new PortalTestRuntime();
    try {
      const hrList = Array.from({ length: 8 }, (_, i) => ({
        company: `ProTarget ${i + 1}`,
        primary_email: `hr${i + 1}@protarget.test`,
      }));
      const { jobIds, hrContactIds } = await rt.seedControlledCatalog({ hrContacts: hrList });

      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t4.j3.pro@test.local",
        password: "Password123!",
        full_name: "Working Pro Journey",
        candidate_track: "working_professional",
        years_of_experience: "6 Years",
        current_company: "FinStack",
        current_designation: "Senior Backend Engineer",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Working_Pro_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const schedMod = await rt.importMod<typeof import("@/app/api/scheduler/run/route")>(
        "@/app/api/scheduler/run/route"
      );
      const subMod = await rt.importMod<typeof import("@/lib/subscriptions")>("@/lib/subscriptions");

      // 1. 2 failing SMTP sends leave quota 5/5
      rt.smtp.mode = "auth_error";
      await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[1] }))
      );
      assert.equal(subMod.getUserSubscription(userId).hrRemaining, 5);

      // 2. 3 verified HR sends -> submitted: 3, hrRemaining: 2
      rt.smtp.mode = "succeed";
      for (let i = 0; i < 3; i++) {
        const res = await rt.withJar(jar, () =>
          sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[i] }))
        );
        assert.equal(res.status, 200);
      }
      assert.equal(subMod.getUserSubscription(userId).hrRemaining, 2);

      // 3. 2 external opens + 1 confirmed external -> submitted: 4, jobsAppliedInCycle: 1
      const ext1 = (await (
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
            id: ext1.id,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(subMod.getUserSubscription(userId).jobsAppliedInCycle, 1);

      // 4. Auto-Apply (hr_email) capped at remaining 2 HR quota -> hrSentInCycle === 5
      const autoRes = await rt.withJar(jar, () =>
        schedMod.POST(rt.jsonRequest("/api/scheduler/run", "POST", { mode: "auto_apply", source: "hr_email" }))
      );
      assert.equal(autoRes.status, 200);
      const autoData = (await autoRes.json()) as { hrEmailsSent: number; hrQuotaReached: boolean };
      assert.equal(autoData.hrEmailsSent, 2);
      assert.equal(autoData.hrQuotaReached, true);
      assert.equal(subMod.getUserSubscription(userId).hrSentInCycle, 5);

      // 5. 6th HR send returns 402
      const blocked = await rt.withJar(jar, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[7] }))
      );
      assert.equal(blocked.status, 402);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T4-J4: Full Auto-Apply (2 HR + queued external) -> open/cancel/confirm -> IMAP interview upgrade + simulate_reply + send_reply", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({
        hrContacts: [
          { company: "AutoAlpha", primary_email: "hr@autoalpha.test" },
          { company: "AutoBeta", primary_email: "hr@autobeta.test" },
        ],
      });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t4.j4.full@test.local",
        password: "Password123!",
        full_name: "Full Flow Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "Full_Flow_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId, { user: "fullflow@gmail.com" });

      const schedMod = await rt.importMod<typeof import("@/app/api/scheduler/run/route")>(
        "@/app/api/scheduler/run/route"
      );
      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const syncMod = await rt.importMod<typeof import("@/app/api/student/sync-replies/route")>(
        "@/app/api/student/sync-replies/route"
      );
      const inboxMod = await rt.importMod<typeof import("@/app/api/student/inbox/route")>(
        "@/app/api/student/inbox/route"
      );

      // 1. Run Auto-Apply -> 2 HR emails sent + external jobs queued
      const autoRes = await rt.withJar(jar, () =>
        schedMod.POST(rt.jsonRequest("/api/scheduler/run", "POST", { mode: "auto_apply" }))
      );
      assert.equal(autoRes.status, 200);
      const autoData = (await autoRes.json()) as {
        hrEmailsSent: number;
        externalApplyQueue: Array<{ applicationId: number; jobId: number }>;
      };
      assert.equal(autoData.hrEmailsSent, 2);
      assert.ok(autoData.externalApplyQueue.length >= 2);

      // 2. Open 2 queued external jobs -> cancel 1 back to queued, confirm the other -> submitted === 3
      const q1 = autoData.externalApplyQueue[0];
      const q2 = autoData.externalApplyQueue[1];
      await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: q1.applicationId, status: "external_opened" }))
      );
      await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: q2.applicationId, status: "external_opened" }))
      );
      await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: q1.applicationId, status: "queued" }))
      );
      await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: q2.applicationId,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );

      let appsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 3);

      // 3. IMAP delivers HR interview reply for AutoAlpha -> upgrades to 'interview', submitted stays 3
      rt.imap.messages = [
        {
          uid: 301,
          envelope: {
            from: [{ address: "hr@autoalpha.test", name: "AutoAlpha Talent" }],
            subject: "Re: Application — Interview Invitation with AutoAlpha",
            date: new Date(),
            messageId: "<alpha-iv-301@autoalpha.test>",
          },
          source:
            "From: AutoAlpha Talent <hr@autoalpha.test>\r\nSubject: Re: Application — Interview Invitation\r\n\r\nJoin us for Round 1 Technical Interview tomorrow.",
        },
      ];
      await rt.withJar(jar, () =>
        syncMod.POST(rt.jsonRequest("/api/student/sync-replies", "POST", { forceFull: true }))
      );
      appsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 3);

      // 4. simulate_reply does not inflate submitted
      await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "simulate_reply",
            scenario: "offer",
          })
        )
      );
      appsData = (await (await rt.withJar(jar, () => appsMod.GET())).json()) as {
        counts: { submitted: number };
      };
      assert.equal(appsData.counts.submitted, 3);

      // 5. send_reply uses mocked SMTP on real thread and skips SMTP on sim-gmail-* thread
      const smtpBefore = rt.smtp.sentEmails.length;
      const realReply = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "send_reply",
            messageId: "<alpha-iv-301@autoalpha.test>",
            body: "Confirmed for tomorrow!",
          })
        )
      );
      assert.equal(((await realReply.json()) as { sentLive: boolean }).sentLive, true);
      assert.equal(rt.smtp.sentEmails.length, smtpBefore + 1);

      const db = await rt.getDb();
      const simMsg = db
        .prepare("SELECT message_id FROM gmail_messages WHERE student_id = ? AND message_id LIKE 'sim-gmail-%' LIMIT 1")
        .get(userId) as { message_id: string };
      const simReply = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "send_reply",
            messageId: simMsg.message_id,
            body: "Thanks!",
          })
        )
      );
      assert.equal(((await simReply.json()) as { sentLive: boolean }).sentLive, false);
      assert.equal(rt.smtp.sentEmails.length, smtpBefore + 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T4-J5: Multi-student cross-tenant isolation & Admin cohort audit (Paderu vs Bengaluru)", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds, hrContactIds } = await rt.seedControlledCatalog({
        hrContacts: [
          { company: "CenterCo 1", primary_email: "hr1@center.test" },
          { company: "CenterCo 2", primary_email: "hr2@center.test" },
          { company: "CenterCo 3", primary_email: "hr3@center.test" },
        ],
      });

      const jar1 = rt.createJar();
      const reg1 = await rt.registerStudent(jar1, {
        email: "t4.j5.paderu@test.local",
        password: "Password123!",
        full_name: "Paderu Student",
        center: "Paderu",
      });
      const id1 = Number((reg1.data.user as { id: number }).id);
      await rt.uploadResume(jar1, "Paderu_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockGoogleOAuth(id1);

      const jar2 = rt.createJar();
      const reg2 = await rt.registerStudent(jar2, {
        email: "t4.j5.blr@test.local",
        password: "Password123!",
        full_name: "Bengaluru Pro",
        candidate_track: "working_professional",
        center: "Bengaluru",
      });
      const id2 = Number((reg2.data.user as { id: number }).id);
      await rt.uploadResume(jar2, "Blr_CV.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(id2);

      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );

      // Student 1 (Paderu): 2 verified Gmail OAuth HR sends + 1 external_opened
      await rt.withJar(jar1, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      await rt.withJar(jar1, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[1] }))
      );
      const s1Open = (await (
        await rt.withJar(jar1, () =>
          appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[0], status: "external_opened" }))
        )
      ).json()) as { id: number };

      // Student 2 (Bengaluru): 1 confirmed external + 1 failed SMTP + 1 queued
      const s2Open = (await (
        await rt.withJar(jar2, () =>
          appsMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[1], status: "external_opened" }))
        )
      ).json()) as { id: number };
      await rt.withJar(jar2, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: s2Open.id,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      rt.smtp.mode = "auth_error";
      await rt.withJar(jar2, () =>
        sendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[2] }))
      );
      const db = await rt.getDb();
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission)
         VALUES (?, ?, 'QueuedBlr', 'Dev', 'external_ats', 'queued', 0)`
      ).run(id2, jobIds[2]);

      // Cross-tenant isolation check: Student 2 cannot modify Student 1's application
      const hijackRes = await rt.withJar(jar2, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: s1Open.id,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(hijackRes.status, 404);

      // Admin cohort audit: all centers vs center=Paderu
      const adminJar = rt.createJar();
      await rt.login(adminJar, "admin@apc.edu", "admin123");
      const adminMod = await rt.importMod<typeof import("@/app/api/admin/overview/route")>(
        "@/app/api/admin/overview/route"
      );

      const allData = (await (
        await rt.withJar(adminJar, () => adminMod.GET(rt.jsonRequest("/api/admin/overview", "GET")))
      ).json()) as {
        metrics: { submittedApps: number; allCentersSubmittedApps: number };
        students: Array<{ email: string; submitted_apps: number }>;
      };
      assert.equal(allData.students.find((s) => s.email === "t4.j5.paderu@test.local")?.submitted_apps, 2);
      assert.equal(allData.students.find((s) => s.email === "t4.j5.blr@test.local")?.submitted_apps, 1);
      assert.equal(allData.metrics.allCentersSubmittedApps, 3);
      assert.equal(allData.metrics.submittedApps, 3);

      const paderuData = (await (
        await rt.withJar(adminJar, () =>
          adminMod.GET(rt.jsonRequest("/api/admin/overview?center=Paderu", "GET"))
        )
      ).json()) as {
        metrics: { submittedApps: number; allCentersSubmittedApps: number };
      };
      assert.equal(paderuData.metrics.submittedApps, 2);
      assert.equal(paderuData.metrics.allCentersSubmittedApps, 3);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });
});
