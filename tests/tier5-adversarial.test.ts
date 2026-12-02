import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, describe } from "node:test";
import type * as React from "react";
import type * as ReactDomServer from "react-dom/server";
import type * as TestRuntimeMod from "./helpers/test-runtime";

const require = createRequire(import.meta.url);
const { createJiti } = require("jiti") as typeof import("jiti");
const helperJiti = createJiti(import.meta.url, { interopDefault: true });
const {
  assertNoRealNetworkCalls,
  buildMinimalPdfBuffer,
  PortalTestRuntime,
  REPO_ROOT,
  SEED_DB_PATH,
} = helperJiti("./helpers/test-runtime") as typeof TestRuntimeMod;

describe("Tier 5 — Adversarial Hardening & Regression Prevention (T5-01–T5-12)", () => {
  test("T5-01: AdminDashboard category & KPI drill-downs exclude unverified queued/external_opened rows", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog({ jobCount: 26 });
      const studentJar = rt.createJar();
      const reg = await rt.registerStudent(studentJar, {
        email: "t5.01.student@test.local",
        password: "Password123!",
        full_name: "Category Audit Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const db = await rt.getDb();

      // Seed 1 verified applied + 2 queued + 1 external_opened in the exact same category
      const category = "Software / Full-Stack Engineering";
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission, job_category, delivery_note)
         VALUES (?, ?, 'VerifiedCorp', 'Full Stack Software Engineer', 'hr_email', 'applied', 1, ?, 'Delivered via gmail')`
      ).run(userId, jobIds[0], category);
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission, job_category, delivery_note)
         VALUES (?, ?, 'QueuedCorp1', 'Full Stack Software Engineer', 'external_ats', 'queued', 0, ?, 'Saved to 1-Click Queue')`
      ).run(userId, jobIds[1], category);
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission, job_category, delivery_note)
         VALUES (?, ?, 'QueuedCorp2', 'Full Stack Software Engineer', 'external_ats', 'queued', 0, ?, 'Saved to 1-Click Queue')`
      ).run(userId, jobIds[2], category);
      db.prepare(
        `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission, job_category, delivery_note)
         VALUES (?, ?, 'OpenedCorp', 'Full Stack Software Engineer', 'external_ats', 'external_opened', 0, ?, 'Opened external link')`
      ).run(userId, jobIds[3], category);

      const adminJar = rt.createJar();
      const adminLogin = await rt.login(adminJar, "admin@apc.edu", "admin123");
      assert.equal(adminLogin.status, 200);

      const overviewMod = await rt.importMod<typeof import("@/app/api/admin/overview/route")>(
        "@/app/api/admin/overview/route"
      );
      const res = await rt.withJar(adminJar, () =>
        overviewMod.GET(rt.jsonRequest("/api/admin/overview", "GET"))
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        metrics: { submittedApps: number };
        jobCategoryStats: Array<{ category: string; applications: number }>;
        repliedApplications: Array<Record<string, unknown>>;
        recentApplications: Array<{
          job_category: string;
          status: string;
          verified_submission?: boolean;
        }>;
      };

      const catEntry = body.jobCategoryStats.find((c) => c.category === category);
      assert.ok(catEntry, "Category entry must exist");
      assert.equal(catEntry.applications, 1);
      assert.equal(body.metrics.submittedApps, 1);
      assert.equal(body.repliedApplications.length, 0);

      const dbMod = await rt.importMod<typeof import("@/lib/db")>("@/lib/db");
      const filteredDrill = body.recentApplications.filter(
        (a) =>
          a.job_category === category &&
          Boolean(a.verified_submission) &&
          dbMod.SUBMITTED_STATUSES_SET.has(a.status)
      );
      assert.equal(filteredDrill.length, 1);

      const adminSrc = fs.readFileSync(
        path.join(REPO_ROOT, "src", "components", "AdminDashboard.tsx"),
        "utf8"
      );
      assert.match(adminSrc, /isAdminVerifiedSubmittedApp/);
      assert.equal(adminSrc.includes("apps:\n                      data.repliedApplications.length > 0\n                        ? data.repliedApplications\n                        : data.recentApplications"), false);
      assert.equal(adminSrc.includes("apps: list.length > 0 ? list : data.recentApplications"), false);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-02: AgentSwarmOverlay renders partial sent count on partial success + error and preserves Blocked on 0 sent", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jsxJiti = createJiti(path.join(REPO_ROOT, "package.json"), {
        moduleCache: false,
        interopDefault: true,
        jsx: true,
        alias: {
          "@": path.join(REPO_ROOT, "src"),
        },
      });
      const reactMod = (await jsxJiti.import("react")) as typeof React;
      const reactDomServer = (await jsxJiti.import("react-dom/server")) as typeof ReactDomServer;
      const overlayMod = (await jsxJiti.import("@/components/AgentSwarmOverlay")) as typeof import("@/components/AgentSwarmOverlay");

      // Case A: Partial success (3 verified emails sent + 1 queued external + trailing error)
      const partialHtml = reactDomServer.renderToStaticMarkup(
        reactMod.createElement(overlayMod.AgentSwarmOverlay, {
          active: true,
          isOpen: true,
          completedCount: 3,
          queuedExternalCount: 1,
          errorMessage: "Student X has not uploaded a resume PDF/DOCX yet.",
        })
      );
      assert.match(partialHtml, /3 Sent/);
      assert.equal(partialHtml.includes("0 Sent · Blocked"), false);
      assert.equal(partialHtml.includes("Auto-Apply Blocked"), false);

      // Case B: Full block (0 verified emails sent + error)
      const blockedHtml = reactDomServer.renderToStaticMarkup(
        reactMod.createElement(overlayMod.AgentSwarmOverlay, {
          active: true,
          isOpen: true,
          completedCount: 0,
          queuedExternalCount: 0,
          errorMessage: "No uploaded resume found.",
        })
      );
      assert.match(blockedHtml, /Auto-Apply Blocked/);
      assert.match(blockedHtml, /0 Sent · Blocked/);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-03: StudentPortal emailReady aligns with backend & PATCH /api/student/profile resets smtp_verified when credentials change", async () => {
    const rt = new PortalTestRuntime({
      preserveEnv: {
        SMTP_HOST: "smtp.global.test",
        SMTP_USER: "global@apc.edu",
        SMTP_PASS: "global-secret",
      },
    });
    try {
      const { hrContactIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t5.03.smtp@test.local",
        password: "Password123!",
        full_name: "SMTP Reset Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.uploadResume(jar, "SmtpReset.pdf", buildMinimalPdfBuffer());
      await rt.connectMockSmtp(userId, {
        user: "verified.sender@gmail.com",
        pass: "verifiedpass1234",
        verified: 1,
      });

      const profMod = await rt.importMod<typeof import("@/app/api/student/profile/route")>(
        "@/app/api/student/profile/route"
      );
      const sendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );

      // Non-SMTP profile edit preserves smtp_verified === true
      const nonSmtpRes = await rt.withJar(jar, () =>
        profMod.PATCH(
          rt.jsonRequest("/api/student/profile", "PATCH", {
            headline: "Full Stack Engineer",
          })
        )
      );
      assert.equal(nonSmtpRes.status, 200);
      const nonSmtpData = (await nonSmtpRes.json()) as {
        profile: { smtp_verified: boolean };
      };
      assert.equal(nonSmtpData.profile.smtp_verified, true);

      // Changing smtp_user resets smtp_verified -> false & blocks /api/hr-contacts/send
      const changeUserRes = await rt.withJar(jar, () =>
        profMod.PATCH(
          rt.jsonRequest("/api/student/profile", "PATCH", {
            smtp_user: "untested.new@gmail.com",
          })
        )
      );
      assert.equal(changeUserRes.status, 200);
      const changeUserData = (await changeUserRes.json()) as {
        profile: { smtp_verified: boolean; smtp_user: string };
      };
      assert.equal(changeUserData.profile.smtp_verified, false);
      assert.equal(changeUserData.profile.smtp_user, "untested.new@gmail.com");

      const blockedAfterUser = await rt.withJar(jar, () =>
        sendMod.POST(
          rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] })
        )
      );
      assert.equal(blockedAfterUser.status, 400);
      assert.equal(((await blockedAfterUser.json()) as { code: string }).code, "EMAIL_NOT_CONNECTED");

      // Re-verify, then change smtp_pass -> resets smtp_verified -> false
      await rt.connectMockSmtp(userId, {
        user: "untested.new@gmail.com",
        pass: "verifiedpass1234",
        verified: 1,
      });
      const changePassRes = await rt.withJar(jar, () =>
        profMod.PATCH(
          rt.jsonRequest("/api/student/profile", "PATCH", {
            smtp_pass: "different-untested-pass",
          })
        )
      );
      assert.equal(changePassRes.status, 200);
      assert.equal(
        ((await changePassRes.json()) as { profile: { smtp_verified: boolean } }).profile.smtp_verified,
        false
      );

      const portalSrc = fs.readFileSync(
        path.join(REPO_ROOT, "src", "components", "StudentPortal.tsx"),
        "utf8"
      );
      const emailReadyMatch = portalSrc.match(/const emailReady = Boolean\(([\s\S]*?)\);/);
      assert.ok(emailReadyMatch, "emailReady declaration should exist in StudentPortal.tsx");
      assert.match(emailReadyMatch[1], /profile\.smtp_verified/);
      assert.equal(emailReadyMatch[1].includes("globalSmtpConfigured"), false);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-04: POST & PATCH /api/applications reject empty status, unverified hr_replied, and all verified downgrades", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds } = await rt.seedControlledCatalog();
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t5.04.apps@test.local",
        password: "Password123!",
        full_name: "Applications Guard Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );

      // 1. POST with empty / whitespace status -> 400
      for (const badStatus of ["", "   "]) {
        const res = await rt.withJar(jar, () =>
          appsMod.POST(
            rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[0], status: badStatus })
          )
        );
        assert.equal(res.status, 400);
      }

      // 2. Create external_opened row
      const openRes = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", { jobId: jobIds[0], status: "external_opened" })
        )
      );
      assert.equal(openRes.status, 200);
      const appId = Number(((await openRes.json()) as { id: number }).id);

      // 3. PATCH with empty status -> 400
      const patchEmptyRes = await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: appId, status: "" }))
      );
      assert.equal(patchEmptyRes.status, 400);

      // 4. PATCH { id, hr_replied: true } on unverified row -> 400 CONFIRMATION_REQUIRED
      const unverifiedHrRes = await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: appId, hr_replied: true }))
      );
      assert.equal(unverifiedHrRes.status, 400);
      assert.equal(((await unverifiedHrRes.json()) as { code: string }).code, "CONFIRMATION_REQUIRED");

      const db = await rt.getDb();
      const rowBeforeConfirm = db
        .prepare("SELECT status, verified_submission, hr_replied FROM applications WHERE id = ?")
        .get(appId) as { status: string; verified_submission: number; hr_replied: number };
      assert.equal(rowBeforeConfirm.status, "external_opened");
      assert.equal(rowBeforeConfirm.verified_submission, 0);
      assert.equal(rowBeforeConfirm.hr_replied, 0);
      assert.equal(
        Number(
          (
            db
              .prepare("SELECT COUNT(*) as c FROM gmail_messages WHERE student_id = ?")
              .get(userId) as { c: number }
          ).c
        ),
        0
      );

      // 5. Transition external_opened -> queued clears stale opened_at & delivery_note
      const cancelRes = await rt.withJar(jar, () =>
        appsMod.PATCH(rt.jsonRequest("/api/applications", "PATCH", { id: appId, status: "queued" }))
      );
      assert.equal(cancelRes.status, 200);
      const rowAfterCancel = db
        .prepare("SELECT opened_at, delivery_note FROM applications WHERE id = ?")
        .get(appId) as { opened_at: string; delivery_note: string };
      assert.equal(rowAfterCancel.opened_at, "");
      assert.equal(rowAfterCancel.delivery_note, "Saved to 1-Click Queue");

      // 6. Confirm submission, then test symmetric downgrade guard -> 409 ALREADY_SUBMITTED
      const confirmRes = await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: appId,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(confirmRes.status, 200);

      for (const downgradeTarget of ["external_opened", "queued", "failed", "skipped"]) {
        const downRes = await rt.withJar(jar, () =>
          appsMod.PATCH(
            rt.jsonRequest("/api/applications", "PATCH", { id: appId, status: downgradeTarget })
          )
        );
        assert.equal(downRes.status, 409, `Expected 409 downgrading to ${downgradeTarget}`);
        assert.equal(((await downRes.json()) as { code: string }).code, "ALREADY_SUBMITTED");
      }

      const rowAfterDowngrades = db
        .prepare("SELECT status, verified_submission, delivery_note FROM applications WHERE id = ?")
        .get(appId) as { status: string; verified_submission: number; delivery_note: string };
      assert.equal(rowAfterDowngrades.status, "applied");
      assert.equal(rowAfterDowngrades.verified_submission, 1);
      assert.match(rowAfterDowngrades.delivery_note, /confirmed external website submission/i);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-05: Working professional free_trial 25-job quota is enforced on POST & PATCH /api/applications", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { jobIds, campusJobId } = await rt.seedControlledCatalog({
        jobCount: 30,
        includeCampusDrive: true,
      });
      assert.ok(campusJobId);
      const nonCampusJobs = jobIds.filter((id) => id !== campusJobId);

      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t5.05.quota@test.local",
        password: "Password123!",
        full_name: "Trial Quota Pro",
        candidate_track: "working_professional",
        years_of_experience: "4 Years",
      });
      await rt.uploadResume(jar, "Trial_Pro_CV.pdf", buildMinimalPdfBuffer());

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );

      // Confirm 24 external jobs via POST
      for (let i = 0; i < 24; i++) {
        const res = await rt.withJar(jar, () =>
          appsMod.POST(
            rt.jsonRequest("/api/applications", "POST", {
              jobId: nonCampusJobs[i],
              status: "applied",
              confirmExternalSubmission: true,
            })
          )
        );
        assert.equal(res.status, 200);
      }

      // Open job 25 as external_opened and confirm via PATCH (reaches 25/25)
      const open25Res = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: nonCampusJobs[24],
            status: "external_opened",
          })
        )
      );
      assert.equal(open25Res.status, 200);
      const id25 = Number(((await open25Res.json()) as { id: number }).id);
      const confirm25Res = await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: id25,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(confirm25Res.status, 200);

      // 26th via POST confirmExternalSubmission: true -> 402 quotaReached: true
      const post26Res = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: nonCampusJobs[25],
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(post26Res.status, 402);
      assert.equal(((await post26Res.json()) as { quotaReached: boolean }).quotaReached, true);

      // 27th opened as external_opened (allowed), then PATCH confirm -> 402 quotaReached: true
      const open27Res = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: nonCampusJobs[26],
            status: "external_opened",
          })
        )
      );
      assert.equal(open27Res.status, 200);
      const id27 = Number(((await open27Res.json()) as { id: number }).id);
      const patch27Res = await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            id: id27,
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(patch27Res.status, 402);
      assert.equal(((await patch27Res.json()) as { quotaReached: boolean }).quotaReached, true);

      // Campus drive POST -> 402 quotaReached: true
      const campus28Res = await rt.withJar(jar, () =>
        appsMod.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: campusJobId,
            status: "applied",
          })
        )
      );
      assert.equal(campus28Res.status, 402);
      assert.equal(((await campus28Res.json()) as { quotaReached: boolean }).quotaReached, true);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-06: POST /api/student/inbox send_reply blocks CRLF header injection and returns 502 on SMTP failure", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t5.06.crlf@test.local",
        password: "Password123!",
        full_name: "Attacker\r\nBcc: evil@attacker.test",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockSmtp(userId, { verified: 1 });

      const db = await rt.getDb();
      db.prepare(
        `INSERT INTO gmail_messages (student_id, message_id, from_name, from_email, subject, snippet, body_text, category, company, role_title)
         VALUES (?, '<real-thread-506@acme.test>', 'Acme HR', 'hr@acme.test', 'Interview Slot', 'Pick a slot', 'Pick a slot', 'interview', 'Acme', 'SWE')`
      ).run(userId);

      const inboxMod = await rt.importMod<typeof import("@/app/api/student/inbox/route")>(
        "@/app/api/student/inbox/route"
      );

      // 1. CRLF in recipient `to` -> rejected 400 with 0 emails sent
      const badToRes = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "send_reply",
            messageId: "<real-thread-506@acme.test>",
            to: "hr@acme.test\r\nBcc: leaked@attacker.test",
            subject: "Re: Interview\r\nBcc: leaked2@attacker.test",
            body: "Confirming slot.",
          })
        )
      );
      assert.equal(badToRes.status, 400);
      assert.equal(rt.smtp.sentEmails.length, 0);

      // 2. CRLF in full_name and subject with clean `to` -> sanitized (0 \r or \n in SMTP headers)
      const sanitizedSendRes = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "send_reply",
            messageId: "<real-thread-506@acme.test>",
            to: "hr@acme.test",
            subject: "Re: Interview\r\nBcc: leaked2@attacker.test",
            body: "Confirming slot cleanly.",
          })
        )
      );
      assert.equal(sanitizedSendRes.status, 200);
      assert.equal(rt.smtp.sentEmails.length, 1);
      const sent = rt.smtp.sentEmails[0];
      assert.equal(/[\r\n]/.test(sent.from), false);
      assert.equal(/[\r\n]/.test(sent.to), false);
      assert.equal(/[\r\n]/.test(sent.subject), false);

      // 3. SMTP failure returns HTTP >= 400 (502) with ok: false, sentLive: false
      rt.smtp.mode = "auth_error";
      const failRes = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "send_reply",
            messageId: "<real-thread-506@acme.test>",
            body: "Retry after auth error.",
          })
        )
      );
      assert.ok(failRes.status >= 400);
      const failData = (await failRes.json()) as { ok: boolean; sentLive: boolean; error: string };
      assert.equal(failData.ok, false);
      assert.equal(failData.sentLive, false);
      assert.ok(failData.error.length > 0);

      const portalSrc = fs.readFileSync(
        path.join(REPO_ROOT, "src", "components", "StudentPortal.tsx"),
        "utf8"
      );
      assert.match(portalSrc, /if \(res\.ok && data\.ok !== false\)/);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-07: Google OAuth-only user dispatches live send_reply via Gmail REST API and surfaces errors on failure", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t5.07.oauth@test.local",
        password: "Password123!",
        full_name: "OAuth Reply Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockGoogleOAuth(userId);

      const db = await rt.getDb();
      db.prepare(
        `INSERT INTO gmail_messages (student_id, message_id, from_name, from_email, subject, snippet, body_text, category, company, role_title)
         VALUES (?, '<oauth-thread-507@acme.test>', 'Acme Recruiter', 'recruiter@acme.test', 'Technical Round', 'Are you free?', 'Are you free?', 'interview', 'Acme', 'Backend SWE')`
      ).run(userId);

      const inboxMod = await rt.importMod<typeof import("@/app/api/student/inbox/route")>(
        "@/app/api/student/inbox/route"
      );

      const okRes = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "send_reply",
            messageId: "<oauth-thread-507@acme.test>",
            body: "Yes, Tuesday 2 PM IST works great!",
          })
        )
      );
      assert.equal(okRes.status, 200);
      const okData = (await okRes.json()) as { ok: boolean; sentLive: boolean };
      assert.equal(okData.ok, true);
      assert.equal(okData.sentLive, true);
      assert.equal(rt.fetchState.gmailSentRequests.length, 1);
      assert.match(rt.fetchState.gmailSentRequests[0].headers.to || "", /recruiter@acme\.test/);

      // Gmail REST API 500 fails closed with HTTP 502 and ok: false
      rt.fetchState.gmailSendMode = "fail_500";
      const errRes = await rt.withJar(jar, () =>
        inboxMod.POST(
          rt.jsonRequest("/api/student/inbox", "POST", {
            action: "send_reply",
            messageId: "<oauth-thread-507@acme.test>",
            body: "Second reply failing",
          })
        )
      );
      assert.equal(errRes.status, 502);
      const errData = (await errRes.json()) as { ok: boolean; sentLive: boolean };
      assert.equal(errData.ok, false);
      assert.equal(errData.sentLive, false);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-08: serverless-sync cold restore upgrades pre-existing queued rows even when recentApps is truncated by cookie budget", async () => {
    const rt = new PortalTestRuntime({ isServerless: true });
    try {
      const { jobIds } = await rt.seedControlledCatalog({ jobCount: 40 });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t5.08.sync@test.local",
        password: "Password123!",
        full_name: "Truncated Sync Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const db = await rt.getDb();

      // Insert 30 verified applied rows with high-entropy notes so recentApps shrinks < 30
      const ins = db.prepare(
        `INSERT INTO applications
          (student_id, job_id, company, role_title, channel, status, verified_submission, delivery_note, reply_summary)
         VALUES (?, ?, ?, 'Full Stack Software Engineer', 'hr_email', 'applied', 1, ?, ?)`
      );
      for (let i = 0; i < 30; i++) {
        const noise = `${i}-${(i * 7919).toString(36)}-${(i * 104729).toString(36)}-${"x9q7z".repeat(12)}`;
        ins.run(userId, jobIds[i], `SyncCorp ${i}`, `Delivered ${noise}`, `Summary ${noise}`);
      }

      const syncMod = await rt.importMod<typeof import("@/lib/serverless-sync")>(
        "@/lib/serverless-sync"
      );
      await rt.withJar(jar, () => syncMod.saveServerlessStateOverlay(userId));
      const cookieVal = jar.get(syncMod.OVERLAY_COOKIE_NAME) || "";
      assert.ok(cookieVal.length > 0 && cookieVal.length <= 3650);

      // Cold container restart, re-seed same jobIds, register/hydrate user, and inject a pre-existing 'queued' row for jobIds[0]
      rt.wipeForColdRestart({ isServerless: true });
      const { jobIds: jobIds2 } = await rt.seedControlledCatalog({ jobCount: 40 });
      assert.equal(jobIds2[0], jobIds[0]);

      const coldJar = rt.createJar();
      const reg2 = await rt.registerStudent(coldJar, {
        email: "t5.08.sync@test.local",
        password: "Password123!",
        full_name: "Truncated Sync Student",
      });
      const coldUserId = Number((reg2.data.user as { id: number }).id);
      const coldDb = await rt.getDb();
      coldDb
        .prepare(
          `INSERT INTO applications (student_id, job_id, company, role_title, channel, status, verified_submission, delivery_note)
           VALUES (?, ?, 'SyncCorp 0', 'Full Stack Software Engineer', 'external_ats', 'queued', 0, 'Saved to 1-Click Queue')`
        )
        .run(coldUserId, jobIds2[0]);

      // Simulate cold container waking up with the pre-restart overlay cookie in jar
      rt.reloadRuntimeKeepingDb({ isServerless: true });
      const syncMod2 = await rt.importMod<typeof import("@/lib/serverless-sync")>(
        "@/lib/serverless-sync"
      );
      coldJar.set(syncMod2.OVERLAY_COOKIE_NAME, cookieVal);
      coldJar.set(syncMod2.getOverlayCookieNameForEmail("t5.08.sync@test.local"), cookieVal);

      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootRes = await rt.withJar(coldJar, () => bootMod.GET());
      assert.equal(bootRes.status, 200);
      const bootData = (await bootRes.json()) as {
        appCounts: { submitted: number; queued: number };
      };
      assert.equal(bootData.appCounts.submitted, 30);
      assert.equal(bootData.appCounts.queued, 0);

      const coldDbAfter = await rt.getDb();
      const job0After = coldDbAfter
        .prepare("SELECT status, verified_submission FROM applications WHERE student_id = ? AND job_id = ?")
        .get(coldUserId, jobIds2[0]) as { status: string; verified_submission: number };
      assert.equal(job0After.status, "applied");
      assert.equal(job0After.verified_submission, 1);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-09: POST /api/student/resume rejects 0-byte uploads with 400 and leaves DB/disk clean", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t5.09.empty@test.local",
        password: "Password123!",
        full_name: "Zero Byte Resume Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const res = await rt.uploadResume(jar, "empty.pdf", Buffer.alloc(0));
      assert.equal(res.status, 400);
      assert.match(String(res.data.error || ""), /empty|0 bytes/i);

      const db = await rt.getDb();
      const prof = db
        .prepare("SELECT resume_filename, resume_path FROM student_profiles WHERE user_id = ?")
        .get(userId) as { resume_filename?: string; resume_path?: string } | undefined;
      assert.equal(String(prof?.resume_filename || ""), "");
      assert.equal(String(prof?.resume_path || ""), "");

      const resumesDir = path.join(rt.dataDir, "resumes");
      const files = fs.existsSync(resumesDir) ? fs.readdirSync(resumesDir) : [];
      assert.equal(files.length, 0);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-10: sendEmailViaGmailRestApi strips path traversal via path.basename & job-engine reports actual planId on early abort", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t5.10.hardening@test.local",
        password: "Password123!",
        full_name: "Hardening Passout Student",
        candidate_track: "student_passout",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockGoogleOAuth(userId);

      // 1. path.basename strips traversal prefixes in Gmail REST attachment filename
      const oauthMod = await rt.importMod<typeof import("@/lib/google-oauth")>(
        "@/lib/google-oauth"
      );
      const sendRes1 = await oauthMod.sendEmailViaGmailRestApi(userId, {
        to: "hr@acme.test",
        subject: "Application",
        body: "Please find my resume attached.",
        attachment: {
          filename: "../../etc/passwd.pdf",
          content: buildMinimalPdfBuffer(),
          contentType: "application/pdf",
        },
      });
      assert.equal(sendRes1.ok, true);
      assert.equal(rt.fetchState.gmailSentRequests.length, 1);
      assert.equal(rt.fetchState.gmailSentRequests[0].attachments[0].filename, "passwd.pdf");

      const sendRes2 = await oauthMod.sendEmailViaGmailRestApi(userId, {
        to: "hr@acme.test",
        subject: "Application 2",
        body: "Please find my resume attached.",
        attachment: {
          filename: "..\\..\\secret\\cv.pdf",
          content: buildMinimalPdfBuffer(),
          contentType: "application/pdf",
        },
      });
      assert.equal(sendRes2.ok, true);
      assert.equal(rt.fetchState.gmailSentRequests[1].attachments[0].filename, "cv.pdf");

      // 2. job-engine early-abort paths report actual planId ("student_full_access")
      const db = await rt.getDb();
      db.prepare("UPDATE student_profiles SET google_gmail_connected = 0 WHERE user_id = ?").run(
        userId
      );
      const engineMod = await rt.importMod<typeof import("@/lib/job-engine")>("@/lib/job-engine");

      const noResumeRun = await engineMod.runAutoApplyWorkflow("student:manual", userId);
      assert.equal(noResumeRun.resumeMissing, true);
      assert.equal(noResumeRun.planId, "student_full_access");

      await rt.uploadResume(jar, "Passout_CV.pdf", buildMinimalPdfBuffer());
      const noEmailRun = await engineMod.runAutoApplyWorkflow("student:manual", userId);
      assert.equal(noEmailRun.requiresGmailConnect, true);
      assert.equal(noEmailRun.planId, "student_full_access");
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-11: Admin-created Campus Drives & verified student applications survive cold boot while legacy numeric seed campus rows are purged", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({ jobCount: 4 });
      const adminJar = rt.createJar();
      const adminLogin = await rt.login(adminJar, "admin@apc.edu", "admin123");
      assert.equal(adminLogin.status, 200);

      const createMod = await rt.importMod<typeof import("@/app/api/jobs/create/route")>(
        "@/app/api/jobs/create/route"
      );
      const createRes = await rt.withJar(adminJar, () =>
        createMod.POST(
          rt.jsonRequest("/api/jobs/create", "POST", {
            title: "Campus Drive Full Stack Engineer",
            company: "CampusPersistCorp",
            location: "Paderu / Bengaluru",
            salary: "14 LPA",
            description: "Official campus hiring drive",
            tags: ["TypeScript", "Node.js", "SQLite"],
          })
        )
      );
      assert.equal(createRes.status, 200);
      const createdCampusId = Number(((await createRes.json()) as { id: number }).id);
      assert.ok(createdCampusId > 0);

      const dbBefore = await rt.getDb();
      const createdRow = dbBefore
        .prepare("SELECT id, external_id, source FROM jobs WHERE id = ?")
        .get(createdCampusId) as { id: number; external_id: string; source: string } | undefined;
      assert.ok(createdRow);
      assert.match(createdRow.external_id, /^admin-campus-/);
      assert.equal(createdRow.source, "campus_drive");

      // Also verify an existing pre-fix timestamped `campus-<ts>-<rand>` row survives while legacy numeric `campus-12` is purged
      const existingTsId = Number(
        dbBefore
          .prepare(
            `INSERT INTO jobs (external_id, source, title, company, location, remote, salary, description, tags_json, apply_url, hr_email)
             VALUES ('campus-1764630000000-ab12', 'campus_drive', 'Legacy Timestamp Campus Drive', 'OldCampusCorp', 'Bengaluru', 0, '10 LPA', 'Pre-fix admin drive', '[]', '', '')`
          )
          .run().lastInsertRowid
      );
      const legacySeedId = Number(
        dbBefore
          .prepare(
            `INSERT INTO jobs (external_id, source, title, company, location, remote, salary, description, tags_json, apply_url, hr_email)
             VALUES ('campus-12', 'campus_drive', 'Legacy Seed Campus Row', 'SeedCorp', 'Hyderabad', 0, '8 LPA', 'Old seed row', '[]', '', '')`
          )
          .run().lastInsertRowid
      );

      const studentJar = rt.createJar();
      await rt.registerStudent(studentJar, {
        email: "t5.11.campus@test.local",
        password: "Password123!",
        full_name: "Campus Persistence Student",
      });
      await rt.uploadResume(studentJar, "CampusPersist.pdf", buildMinimalPdfBuffer());

      const appsModBefore = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const applyRes = await rt.withJar(studentJar, () =>
        appsModBefore.POST(
          rt.jsonRequest("/api/applications", "POST", {
            jobId: createdCampusId,
            status: "applied",
          })
        )
      );
      assert.equal(applyRes.status, 200);

      // Simulate cold boot / module reload keeping DB
      rt.reloadRuntimeKeepingDb();
      const dbAfter = await rt.getDb();

      const survivingAdminDrive = dbAfter
        .prepare("SELECT id, external_id, source FROM jobs WHERE id = ?")
        .get(createdCampusId) as { id: number; external_id: string; source: string } | undefined;
      assert.ok(survivingAdminDrive, "Admin-created Campus Drive must survive cold restart");
      assert.match(survivingAdminDrive.external_id, /^admin-campus-/);

      const survivingTimestampDrive = dbAfter
        .prepare("SELECT id, external_id FROM jobs WHERE id = ?")
        .get(existingTsId) as { id: number; external_id: string } | undefined;
      assert.ok(survivingTimestampDrive, "Existing campus-<timestamp> drive must survive cold restart");

      const purgedSeedDrive = dbAfter
        .prepare("SELECT id FROM jobs WHERE id = ?")
        .get(legacySeedId) as { id: number } | undefined;
      assert.equal(purgedSeedDrive, undefined, "Legacy numeric seed campus-12 row should be purged");

      const appsModAfter = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const getAppsRes = await rt.withJar(studentJar, () => appsModAfter.GET());
      assert.equal(getAppsRes.status, 200);
      const getAppsBody = (await getAppsRes.json()) as {
        applications: Array<{ job_id: number; status: string; verified_submission: boolean | number }>;
        counts: { submitted: number };
      };
      assert.equal(getAppsBody.counts.submitted, 1);
      assert.equal(getAppsBody.applications.length, 1);
      assert.equal(getAppsBody.applications[0].job_id, createdCampusId);
      assert.equal(getAppsBody.applications[0].status, "applied");
      assert.equal(Boolean(getAppsBody.applications[0].verified_submission), true);

      if (fs.existsSync(SEED_DB_PATH)) {
        const seedDb = new DatabaseSync(SEED_DB_PATH, { readOnly: true });
        try {
          const seedCampusCount = Number(
            (seedDb.prepare("SELECT COUNT(*) as c FROM jobs WHERE external_id LIKE 'campus-%'").get() as { c: number }).c
          );
          assert.equal(seedCampusCount, 0);
        } finally {
          seedDb.close();
        }
      }
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T5-12: StudentPortal syncs gmailLiveConnected via useEffect and gates canLiveSyncGmail on smtp_verified after SMTP changes", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "t5.12.gmailsync@test.local",
        password: "Password123!",
        full_name: "Gmail Sync State Student",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      await rt.connectMockSmtp(userId, {
        user: "verified.initial@gmail.com",
        pass: "initialpass1234",
        verified: 1,
      });

      const profMod = await rt.importMod<typeof import("@/app/api/student/profile/route")>(
        "@/app/api/student/profile/route"
      );

      const initialGetRes = await rt.withJar(jar, () => profMod.GET());
      assert.equal(initialGetRes.status, 200);
      const initialProfile = ((await initialGetRes.json()) as {
        profile: {
          smtp_verified: boolean;
          has_smtp_pass: boolean;
          google_gmail_connected: boolean;
        };
      }).profile;
      assert.equal(initialProfile.smtp_verified, true);
      assert.equal(initialProfile.has_smtp_pass, true);
      assert.equal(initialProfile.google_gmail_connected, false);
      const syncedBeforeEdit = Boolean(
        (initialProfile.smtp_verified && initialProfile.has_smtp_pass) ||
          initialProfile.google_gmail_connected
      );
      assert.equal(syncedBeforeEdit, true);

      // Editing smtp_user resets smtp_verified -> false, matching StudentPortal useEffect reset rule
      const patchRes = await rt.withJar(jar, () =>
        profMod.PATCH(
          rt.jsonRequest("/api/student/profile", "PATCH", {
            smtp_user: "edited.unverified@gmail.com",
          })
        )
      );
      assert.equal(patchRes.status, 200);
      const updatedProfile = ((await patchRes.json()) as {
        profile: {
          smtp_verified: boolean;
          has_smtp_pass: boolean;
          google_gmail_connected: boolean;
        };
      }).profile;
      assert.equal(updatedProfile.smtp_verified, false);
      assert.equal(updatedProfile.has_smtp_pass, true);
      assert.equal(updatedProfile.google_gmail_connected, false);
      const syncedAfterEdit = Boolean(
        (updatedProfile.smtp_verified && updatedProfile.has_smtp_pass) ||
          updatedProfile.google_gmail_connected
      );
      assert.equal(syncedAfterEdit, false);

      const portalSrc = fs.readFileSync(
        path.join(REPO_ROOT, "src", "components", "StudentPortal.tsx"),
        "utf8"
      );
      assert.match(
        portalSrc,
        /useEffect\(\(\)\s*=>\s*\{\s*setGmailLiveConnected\(\s*Boolean\(\(profile\.smtp_verified && profile\.has_smtp_pass\) \|\| profile\.google_gmail_connected\)\s*\);\s*\},\s*\[profile\.smtp_verified,\s*profile\.has_smtp_pass,\s*profile\.google_gmail_connected\]\)/
      );

      const canLiveSyncMatch = portalSrc.match(/const canLiveSyncGmail = Boolean\(([\s\S]*?)\);/);
      assert.ok(canLiveSyncMatch, "canLiveSyncGmail declaration should exist in StudentPortal.tsx");
      assert.match(
        canLiveSyncMatch[1],
        /\(profile\.smtp_verified && profile\.smtp_user && profile\.has_smtp_pass\)/
      );
      assert.equal(
        /\(\s*profile\.smtp_user\s*&&\s*profile\.has_smtp_pass\s*\)/.test(canLiveSyncMatch[1]),
        false,
        "canLiveSyncGmail must not fall back to unverified smtp_user && has_smtp_pass"
      );
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });
});
