import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test, describe } from "node:test";
import type * as TestRuntimeMod from "./helpers/test-runtime";

const require = createRequire(import.meta.url);
const { createJiti } = require("jiti") as typeof import("jiti");
const helperJiti = createJiti(import.meta.url, { interopDefault: true });
const {
  assertNoRealNetworkCalls,
  buildMinimalPdfBuffer,
  PortalTestRuntime,
  REPO_ROOT,
} = helperJiti("./helpers/test-runtime") as typeof TestRuntimeMod;

describe("Tier 6 — Negative Testing & Backend DB Profile Persistence (T6-01–T6-08)", () => {
  test("T6-DB-01: Profile opens & saves in backend DB and auto-populates on fresh login without browser storage", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({ jobCount: 5 });
      const jarA = rt.createJar();
      const email = "t6.db.persist@test.local";
      const password = "Password123!";

      const reg = await rt.registerStudent(jarA, {
        email,
        password,
        full_name: "DB Persisted User",
      });
      assert.equal(reg.status, 201);
      const userId = Number((reg.data.user as { id: number }).id);

      // 1. Delete profile row to simulate legacy/missing row, then open profile (GET) -> auto-creates & saves in DB
      const db = await rt.getDb();
      db.prepare("DELETE FROM student_profiles WHERE user_id = ?").run(userId);

      const profMod = await rt.importMod<typeof import("@/app/api/student/profile/route")>(
        "@/app/api/student/profile/route"
      );
      const openRes = await rt.withJar(jarA, () => profMod.GET());
      assert.equal(openRes.status, 200);
      const rowAfterOpen = db
        .prepare("SELECT user_id FROM student_profiles WHERE user_id = ?")
        .get(userId) as { user_id: number } | undefined;
      assert.equal(rowAfterOpen?.user_id, userId);

      // 2. Save profile fields + upload PDF resume
      const patchRes = await rt.withJar(jarA, () =>
        profMod.PATCH(
          rt.jsonRequest("/api/student/profile", "PATCH", {
            headline: "Staff Backend Engineer",
            skills: ["TypeScript", "PostgreSQL", "Kubernetes"],
            target_roles: ["Staff Engineer"],
            preferred_locations: ["Bengaluru", "Remote"],
            onboarding_completed: true,
          })
        )
      );
      assert.equal(patchRes.status, 200);

      const resumeMod = await rt.importMod<typeof import("@/app/api/student/resume/route")>(
        "@/app/api/student/resume/route"
      );
      const pdfBytes = buildMinimalPdfBuffer(["Staff Backend Engineer TypeScript PostgreSQL Kubernetes"]);
      const fd = new FormData();
      fd.append("file", new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" }), "db_persisted.pdf");
      const upRes = await rt.withJar(jarA, () =>
        resumeMod.POST(
          new Request("http://127.0.0.1/api/student/resume", { method: "POST", body: fd })
        )
      );
      assert.equal(upRes.status, 200);

      // 3. Login from a brand-new empty cookie jar (new browser / device, zero localStorage)
      const freshJar = rt.createJar();
      const loginMod = await rt.importMod<typeof import("@/app/api/auth/login/route")>(
        "@/app/api/auth/login/route"
      );
      const loginRes = await rt.withJar(freshJar, () =>
        loginMod.POST(rt.jsonRequest("/api/auth/login", "POST", { email, password }))
      );
      assert.equal(loginRes.status, 200);

      // 4. Verify profile, bootstrap, and resume auto-populate directly from backend DB
      const bootMod = await rt.importMod<typeof import("@/app/api/student/bootstrap/route")>(
        "@/app/api/student/bootstrap/route"
      );
      const bootRes = await rt.withJar(freshJar, () => bootMod.GET());
      assert.equal(bootRes.status, 200);
      const bootData = (await bootRes.json()) as {
        profilePayload?: { profile?: Record<string, unknown> };
      };
      const loadedProf = bootData.profilePayload?.profile;
      assert.ok(String(loadedProf?.headline || "").includes("Staff Backend Engineer"));
      assert.equal(loadedProf?.resume_filename, "db_persisted.pdf");
      assert.equal(loadedProf?.onboarding_completed, true);
      assert.deepEqual(loadedProf?.preferred_locations, ["Bengaluru", "Remote"]);
      assert.ok(Array.isArray(loadedProf?.skills) && loadedProf.skills.includes("TypeScript"));

      const dlMod = await rt.importMod<typeof import("@/app/api/student/resume/[userId]/route")>(
        "@/app/api/student/resume/[userId]/route"
      );
      const dlRes = await rt.withJar(freshJar, () =>
        dlMod.GET(new Request(`http://127.0.0.1/api/student/resume/${userId}`), {
          params: Promise.resolve({ userId: String(userId) }),
        })
      );
      assert.equal(dlRes.status, 200);
      const dlBuf = Buffer.from(await dlRes.arrayBuffer());
      assert.ok(dlBuf.equals(pdfBytes));
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("T6-DB-02: StudentPortal never stores profile/vault snapshots in browser localStorage", () => {
    const portalPath = path.join(REPO_ROOT, "src", "components", "StudentPortal.tsx");
    const src = fs.readFileSync(portalPath, "utf8");
    assert.equal(
      /localStorage\.setItem\([^)]*apc_vault_/.test(src),
      false,
      "StudentPortal.tsx must not persist profile/vault snapshots to localStorage"
    );
  });

  test("T6-DB-03: Cross-tenant isolation prevents profile leakage and blocks resume/admin access", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jarA = rt.createJar();
      const jarB = rt.createJar();

      const regA = await rt.registerStudent(jarA, {
        email: "t6.user.a@test.local",
        password: "Password123!",
        full_name: "User A",
      });
      const userAId = Number((regA.data.user as { id: number }).id);

      const regB = await rt.registerStudent(jarB, {
        email: "t6.user.b@test.local",
        password: "Password123!",
        full_name: "User B",
      });
      assert.equal(regB.status, 201);

      const profMod = await rt.importMod<typeof import("@/app/api/student/profile/route")>(
        "@/app/api/student/profile/route"
      );
      await rt.withJar(jarA, () =>
        profMod.PATCH(
          rt.jsonRequest("/api/student/profile", "PATCH", {
            headline: "Secret User A Headline",
            skills: ["Rust", "Go"],
          })
        )
      );

      const profBRes = await rt.withJar(jarB, () => profMod.GET());
      const profBData = (await profBRes.json()) as { profile?: { headline?: string; skills?: string[] } };
      assert.notEqual(profBData.profile?.headline, "Secret User A Headline");

      const dlMod = await rt.importMod<typeof import("@/app/api/student/resume/[userId]/route")>(
        "@/app/api/student/resume/[userId]/route"
      );
      const dlForbidden = await rt.withJar(jarB, () =>
        dlMod.GET(new Request(`http://127.0.0.1/api/student/resume/${userAId}`), {
          params: Promise.resolve({ userId: String(userAId) }),
        })
      );
      assert.equal(dlForbidden.status, 403);
    } finally {
      rt.cleanup();
    }
  });

  test("T6-NEG-01: Auth negative tests (invalid inputs, duplicate email, tampered cookie, forgot-password)", async () => {
    const rt = new PortalTestRuntime();
    try {
      const regMod = await rt.importMod<typeof import("@/app/api/auth/register/route")>(
        "@/app/api/auth/register/route"
      );
      const loginMod = await rt.importMod<typeof import("@/app/api/auth/login/route")>(
        "@/app/api/auth/login/route"
      );
      const meMod = await rt.importMod<typeof import("@/app/api/auth/me/route")>(
        "@/app/api/auth/me/route"
      );
      const fpMod = await rt.importMod<typeof import("@/app/api/auth/forgot-password/route")>(
        "@/app/api/auth/forgot-password/route"
      );

      // Empty/invalid register
      const badEmail = await regMod.POST(
        rt.jsonRequest("/api/auth/register", "POST", { email: "not-an-email", password: "Password123!" })
      );
      assert.equal(badEmail.status, 400);

      const shortPass = await regMod.POST(
        rt.jsonRequest("/api/auth/register", "POST", { email: "short@test.local", password: "123" })
      );
      assert.equal(shortPass.status, 400);

      // Duplicate email -> 400/409
      const jar = rt.createJar();
      await rt.registerStudent(jar, { email: "dup@test.local", password: "Password123!", full_name: "Dup User" });
      const dupRes = await regMod.POST(
        rt.jsonRequest("/api/auth/register", "POST", { email: "dup@test.local", password: "Password123!" })
      );
      assert.ok([400, 409].includes(dupRes.status));

      // Wrong password & non-existent user -> 401
      const wrongPass = await loginMod.POST(
        rt.jsonRequest("/api/auth/login", "POST", { email: "dup@test.local", password: "WrongPassword!" })
      );
      assert.equal(wrongPass.status, 401);

      const missingUser = await loginMod.POST(
        rt.jsonRequest("/api/auth/login", "POST", { email: "nobody@test.local", password: "Password123!" })
      );
      assert.equal(missingUser.status, 401);

      // Tampered session cookie -> null user (not authenticated)
      const tamperedJar = rt.createJar();
      tamperedJar.set("apc_portal_session", "forged.token.signature");
      const meTampered = await rt.withJar(tamperedJar, () => meMod.GET());
      const meData = (await meTampered.json()) as { user: unknown };
      assert.equal(meData.user, null);

      // Forgot-password: no OTP leak (503 when SMTP unset) and no auto-create on reset
      const fpReq = await fpMod.POST(
        rt.jsonRequest("/api/auth/forgot-password", "POST", { action: "request", email: "dup@test.local" })
      );
      const fpData = (await fpReq.json()) as Record<string, unknown>;
      assert.equal(fpReq.status, 503);
      assert.equal(fpData.verificationCode, undefined);

      const fpReset = await fpMod.POST(
        rt.jsonRequest("/api/auth/forgot-password", "POST", {
          action: "reset",
          email: "nonexistent.reset@test.local",
          code: "000000",
          newPassword: "Password123!",
        })
      );
      assert.ok([400, 404].includes(fpReset.status));
    } finally {
      rt.cleanup();
    }
  });

  test("T6-NEG-02: Profile & Resume negative tests (unauth 401, 0-byte, disallowed extension, 404)", async () => {
    const rt = new PortalTestRuntime();
    try {
      const profMod = await rt.importMod<typeof import("@/app/api/student/profile/route")>(
        "@/app/api/student/profile/route"
      );
      const resumeMod = await rt.importMod<typeof import("@/app/api/student/resume/route")>(
        "@/app/api/student/resume/route"
      );
      const dlMod = await rt.importMod<typeof import("@/app/api/student/resume/[userId]/route")>(
        "@/app/api/student/resume/[userId]/route"
      );

      // Unauthenticated profile PATCH -> 401
      const emptyJar = rt.createJar();
      const unauthPatch = await rt.withJar(emptyJar, () =>
        profMod.PATCH(rt.jsonRequest("/api/student/profile", "PATCH", { headline: "Hacked" }))
      );
      assert.equal(unauthPatch.status, 401);

      const jar = rt.createJar();
      await rt.registerStudent(jar, { email: "t6.neg.resume@test.local", password: "Password123!", full_name: "Neg Resume" });

      // 0-byte file -> 400
      const fdEmpty = new FormData();
      fdEmpty.append("file", new Blob([], { type: "application/pdf" }), "empty.pdf");
      const resEmpty = await rt.withJar(jar, () =>
        resumeMod.POST(new Request("http://127.0.0.1/api/student/resume", { method: "POST", body: fdEmpty }))
      );
      assert.equal(resEmpty.status, 400);

      // Disallowed .exe file -> 400
      const fdExe = new FormData();
      fdExe.append("file", new Blob([Buffer.from("MZ...")], { type: "application/octet-stream" }), "malware.exe");
      const resExe = await rt.withJar(jar, () =>
        resumeMod.POST(new Request("http://127.0.0.1/api/student/resume", { method: "POST", body: fdExe }))
      );
      assert.equal(resExe.status, 400);

      // Non-existent user resume -> 404 or 403
      const dlMissing = await rt.withJar(jar, () =>
        dlMod.GET(new Request("http://127.0.0.1/api/student/resume/999999"), {
          params: Promise.resolve({ userId: "999999" }),
        })
      );
      assert.ok([403, 404].includes(dlMissing.status));
    } finally {
      rt.cleanup();
    }
  });

  test("T6-NEG-03: Applications & HR negative tests (invalid IDs, student HR import 403, missing resume/email)", async () => {
    const rt = new PortalTestRuntime();
    try {
      const { hrContactIds } = await rt.seedControlledCatalog({ jobCount: 2 });
      const jar = rt.createJar();
      await rt.registerStudent(jar, { email: "t6.neg.hr@test.local", password: "Password123!", full_name: "Neg HR" });

      const appMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const hrImpMod = await rt.importMod<typeof import("@/app/api/hr-contacts/import/route")>(
        "@/app/api/hr-contacts/import/route"
      );
      const hrSendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );

      // Invalid jobId -> 400/404
      const badApp = await rt.withJar(jar, () =>
        appMod.POST(rt.jsonRequest("/api/applications", "POST", { jobId: 999999, status: "external_opened" }))
      );
      assert.ok([400, 404].includes(badApp.status));

      // Student HR import -> 403
      const impRes = await rt.withJar(jar, () =>
        hrImpMod.POST(new Request("http://127.0.0.1/api/hr-contacts/import", { method: "POST" }))
      );
      assert.equal(impRes.status, 403);

      // Invalid contactId -> 400
      const badSend = await rt.withJar(jar, () =>
        hrSendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: -5 }))
      );
      assert.equal(badSend.status, 400);

      // No resume -> 400 RESUME_REQUIRED
      const noResumeSend = await rt.withJar(jar, () =>
        hrSendMod.POST(rt.jsonRequest("/api/hr-contacts/send", "POST", { contactId: hrContactIds[0] }))
      );
      assert.equal(noResumeSend.status, 400);
      const noResumeData = (await noResumeSend.json()) as { code?: string };
      assert.equal(noResumeData.code, "RESUME_REQUIRED");
    } finally {
      rt.cleanup();
    }
  });

  test("T6-NEG-04: Billing & UPI negative tests (invalid plan, unverified card, non-edu switch, fake UTR, unsigned webhook)", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "t6.neg.billing@example.com",
        password: "Password123!",
        full_name: "Neg Billing",
        candidate_track: "working_professional",
      });

      const subMod = await rt.importMod<typeof import("@/app/api/subscription/route")>(
        "@/app/api/subscription/route"
      );
      const checkoutMod = await rt.importMod<typeof import("@/app/api/subscription/checkout/route")>(
        "@/app/api/subscription/checkout/route"
      );
      const upiCreateMod = await rt.importMod<typeof import("@/app/api/payments/upi/create-order/route")>(
        "@/app/api/payments/upi/create-order/route"
      );
      const upiVerifyMod = await rt.importMod<typeof import("@/app/api/payments/upi/verify/route")>(
        "@/app/api/payments/upi/verify/route"
      );
      const upiWebhookMod = await rt.importMod<typeof import("@/app/api/payments/upi/webhook/route")>(
        "@/app/api/payments/upi/webhook/route"
      );

      // Non-.edu self-switch to student_passout -> 403
      const trackRes = await rt.withJar(jar, () =>
        subMod.PATCH(rt.jsonRequest("/api/subscription", "PATCH", { candidateTrack: "student_passout" }))
      );
      assert.equal(trackRes.status, 403);

      // Invalid planId -> 400
      const badPlan = await rt.withJar(jar, () =>
        checkoutMod.POST(rt.jsonRequest("/api/subscription/checkout", "POST", { planId: "free_forever" }))
      );
      assert.equal(badPlan.status, 400);

      // Unverified card checkout -> 402
      const unverifiedCard = await rt.withJar(jar, () =>
        checkoutMod.POST(
          rt.jsonRequest("/api/subscription/checkout", "POST", {
            planId: "starter_899",
            paymentMethod: "card",
          })
        )
      );
      assert.equal(unverifiedCard.status, 402);

      // Create UPI order, then test malformed & fake UTR -> 400
      const ordRes = await rt.withJar(jar, () =>
        upiCreateMod.POST(rt.jsonRequest("/api/payments/upi/create-order", "POST", { planId: "starter_899" }))
      );
      const ordData = (await ordRes.json()) as { order?: { orderId?: string } };
      const orderId = ordData.order?.orderId || "";
      assert.ok(orderId);

      const badUtr = await rt.withJar(jar, () =>
        upiVerifyMod.POST(rt.jsonRequest("/api/payments/upi/verify", "POST", { orderId, utrNumber: "abc" }))
      );
      assert.equal(badUtr.status, 400);

      const fakeUtr = await rt.withJar(jar, () =>
        upiVerifyMod.POST(
          rt.jsonRequest("/api/payments/upi/verify", "POST", { orderId, utrNumber: "999999999999" })
        )
      );
      assert.equal(fakeUtr.status, 400);

      // Unsigned webhook -> 401
      const badWebhook = await upiWebhookMod.POST(
        rt.jsonRequest("/api/payments/upi/webhook", "POST", { utr: "999999999999", amount: 899 })
      );
      assert.equal(badWebhook.status, 401);
    } finally {
      rt.cleanup();
    }
  });

  test("T6-NEG-05: Admin RBAC, Scheduler auth, and SQL-injection resilience", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({ jobCount: 3 });
      const jar = rt.createJar();
      await rt.registerStudent(jar, { email: "t6.neg.admin@test.local", password: "Password123!", full_name: "Neg Admin" });

      const ovMod = await rt.importMod<typeof import("@/app/api/admin/overview/route")>(
        "@/app/api/admin/overview/route"
      );
      const anMod = await rt.importMod<typeof import("@/app/api/admin/analytics/route")>(
        "@/app/api/admin/analytics/route"
      );
      const expMod = await rt.importMod<typeof import("@/app/api/admin/export/route")>(
        "@/app/api/admin/export/route"
      );
      const subAdminMod = await rt.importMod<typeof import("@/app/api/admin/subscriptions/route")>(
        "@/app/api/admin/subscriptions/route"
      );
      const jobsCreateMod = await rt.importMod<typeof import("@/app/api/jobs/create/route")>(
        "@/app/api/jobs/create/route"
      );
      const schedMod = await rt.importMod<typeof import("@/app/api/scheduler/run/route")>(
        "@/app/api/scheduler/run/route"
      );
      const jobsMod = await rt.importMod<typeof import("@/app/api/jobs/route")>("@/app/api/jobs/route");

      // Student blocked on all admin endpoints -> 403
      assert.equal((await rt.withJar(jar, () => ovMod.GET(new Request("http://127.0.0.1/api/admin/overview")))).status, 403);
      assert.equal((await rt.withJar(jar, () => anMod.GET(new Request("http://127.0.0.1/api/admin/analytics")))).status, 403);
      assert.equal((await rt.withJar(jar, () => expMod.GET(new Request("http://127.0.0.1/api/admin/export")))).status, 403);
      assert.equal(
        (
          await rt.withJar(jar, () =>
            subAdminMod.POST(rt.jsonRequest("/api/admin/subscriptions", "POST", { userId: 1, planId: "ultimate_2500" }))
          )
        ).status,
        403
      );
      assert.equal(
        (
          await rt.withJar(jar, () =>
            jobsCreateMod.POST(rt.jsonRequest("/api/jobs/create", "POST", { title: "X", company: "Y" }))
          )
        ).status,
        403
      );

      // Spoofed x-vercel-cron header -> 401
      const emptyJar = rt.createJar();
      const spoofedCron = await rt.withJar(emptyJar, () =>
        schedMod.POST(
          new Request("http://127.0.0.1/api/scheduler/run", {
            method: "POST",
            headers: { "x-vercel-cron": "1", "Content-Type": "application/json" },
            body: JSON.stringify({ mode: "realtime_scan" }),
          })
        )
      );
      assert.equal(spoofedCron.status, 401);

      // SQL injection payload in jobs search returns safe 200 and leaves users table intact
      const sqliRes = await rt.withJar(jar, () =>
        jobsMod.GET(new Request("http://127.0.0.1/api/jobs?q=' OR '1'='1'; DROP TABLE users;--"))
      );
      assert.equal(sqliRes.status, 200);
      const db = await rt.getDb();
      const userCount = (db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }).c;
      assert.ok(userCount >= 1);
    } finally {
      rt.cleanup();
    }
  });
});
