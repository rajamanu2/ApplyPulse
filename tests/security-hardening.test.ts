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

describe("Security & Backend Hardening Regressions", () => {
  test("SEC-01: SSRF guard blocks localhost, loopback, link-local, RFC1918, and non-http(s) URLs", async () => {
    const rt = new PortalTestRuntime();
    try {
      const ssrfMod = await rt.importMod<typeof import("@/lib/ssrf-guard")>("@/lib/ssrf-guard");
      const blockedUrls = [
        "http://localhost:3000/api/health",
        "http://127.0.0.1:8080/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal",
        "http://172.16.0.1/internal",
        "http://192.168.1.1/router",
        "http://[::1]:3000/",
        "file:///etc/passwd",
        "ftp://example.com/file",
      ];
      for (const url of blockedUrls) {
        const res = ssrfMod.isSafeHttpUrlSync(url);
        assert.equal(res.ok, false, `Expected SSRF guard to block ${url}`);
      }

      const safeRes = ssrfMod.isSafeHttpUrlSync("https://boards.greenhouse.io/example/jobs/123");
      assert.equal(safeRes.ok, true);

      // external-prepare route rejects disallowed applyUrl with 400
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "sec.ssrf@test.local",
        password: "Password123!",
        full_name: "SSRF Tester",
      });
      const extMod = await rt.importMod<typeof import("@/app/api/student/external-prepare/route")>(
        "@/app/api/student/external-prepare/route"
      );
      const extRes = await rt.withJar(jar, () =>
        extMod.POST(
          rt.jsonRequest("/api/student/external-prepare", "POST", {
            applyUrl: "http://169.254.169.254/latest/meta-data/",
            company: "Evil Corp",
            roleTitle: "Engineer",
          })
        )
      );
      assert.equal(extRes.status, 400);
    } finally {
      rt.cleanup();
    }
  });

  test("SEC-02: Auth cookies & vault-sync strip password_hash/smtp_pass/google_refresh_token and protect plan_tier", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "sec.vault@test.local",
        password: "Password123!",
        full_name: "Vault Tester",
        candidate_track: "working_professional",
      });
      assert.equal(reg.status, 201);

      const sessionCookie = jar.get("apc_portal_session") || "";
      const vaultCookie = jar.get("apc_account_vault") || "";
      assert.ok(sessionCookie.includes("."));
      assert.ok(vaultCookie.includes("."));

      const sessionPayload = JSON.parse(
        Buffer.from(sessionCookie.split(".")[0], "base64url").toString("utf8")
      ) as Record<string, unknown>;
      assert.equal(sessionPayload.password_hash, undefined);

      const vaultPayload = JSON.parse(
        Buffer.from(vaultCookie.split(".")[0], "base64url").toString("utf8")
      ) as Array<Record<string, unknown>>;
      assert.equal(vaultPayload[0]?.password_hash, undefined);

      // Seed sensitive secrets in DB and verify vault-sync GET strips them
      const db = await rt.getDb();
      const userId = Number((reg.data.user as { id: number }).id);
      db.prepare(
        "UPDATE student_profiles SET smtp_pass = ?, google_refresh_token = ?, plan_tier = 'free_trial' WHERE user_id = ?"
      ).run("super-secret-smtp-pass", "super-secret-refresh-token", userId);

      const vaultSyncMod = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const getRes = await rt.withJar(jar, () => vaultSyncMod.GET());
      assert.equal(getRes.status, 200);
      const getData = (await getRes.json()) as { vaultToken: string };
      assert.ok(getData.vaultToken);

      const zlib = await import("node:zlib");
      const rawCompressed = getData.vaultToken.split(".")[0];
      const decodedVault = JSON.parse(
        zlib.inflateRawSync(Buffer.from(rawCompressed, "base64url")).toString("utf8")
      ) as {
        profileDelta?: { smtp_pass?: string; google_refresh_token?: string; plan_tier?: string };
      };
      assert.equal(decodedVault.profileDelta?.smtp_pass, "");
      assert.equal(decodedVault.profileDelta?.google_refresh_token, "");

      // Ensure POST vault-sync cannot overwrite server-authoritative plan_tier
      if (decodedVault.profileDelta) {
        decodedVault.profileDelta.plan_tier = "ultimate_2500";
      }
      const crypto = await import("node:crypto");
      const { AUTH_SIGNING_SECRET } = await rt.importMod<typeof import("@/lib/serverless-sync")>(
        "@/lib/serverless-sync"
      );
      const forgedCompressed = zlib
        .deflateRawSync(Buffer.from(JSON.stringify(decodedVault), "utf8"))
        .toString("base64url");
      const forgedSig = crypto
        .createHmac("sha256", AUTH_SIGNING_SECRET)
        .update(forgedCompressed)
        .digest("base64url");
      const postRes = await rt.withJar(jar, () =>
        vaultSyncMod.POST(
          rt.jsonRequest("/api/student/vault-sync", "POST", {
            vaultToken: `${forgedCompressed}.${forgedSig}`,
          })
        )
      );
      assert.equal(postRes.status, 200);
      const row = db
        .prepare("SELECT plan_tier FROM student_profiles WHERE user_id = ?")
        .get(userId) as { plan_tier: string };
      assert.equal(row.plan_tier, "free_trial");
    } finally {
      rt.cleanup();
    }
  });

  test("SEC-03: Applications PATCH enforces quota before verified_submission early return", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({ jobCount: 3 });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "sec.quota@test.local",
        password: "Password123!",
        full_name: "Quota Tester",
        candidate_track: "working_professional",
      });
      const userId = Number((reg.data.user as { id: number }).id);
      const db = await rt.getDb();

      // Exhaust free_trial job_apply_limit (25 verified submissions)
      const insApp = db.prepare(
        `INSERT INTO applications (student_id, company, role_title, channel, status, verified_submission)
         VALUES (?, ?, 'SDE', 'external_site', 'applied', 1)`
      );
      for (let i = 0; i < 25; i++) {
        insApp.run(userId, `Existing Corp ${i}`);
      }

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const patchRes = await rt.withJar(jar, () =>
        appsMod.PATCH(
          rt.jsonRequest("/api/applications", "PATCH", {
            company: "New Corp",
            roleTitle: "Backend Engineer",
            status: "applied",
            confirmExternalSubmission: true,
          })
        )
      );
      assert.equal(patchRes.status, 402);
    } finally {
      rt.cleanup();
    }
  });

  test("SEC-04: UPI promo code supports PROMO_FREE_CODE, resume/[userId] returns 404 for missing profile, hackathons/sync allows rate-limited student", async () => {
    const rt = new PortalTestRuntime();
    const prevPromo = process.env.PROMO_FREE_CODE;
    try {
      process.env.PROMO_FREE_CODE = "CUSTOMFREE99";
      const upiMod = await rt.importMod<typeof import("@/lib/upi-gateway")>("@/lib/upi-gateway");

      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "sec.biz@test.local",
        password: "Password123!",
        full_name: "Biz Tester",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const order = await upiMod.createUpiPaymentOrder(userId, "starter_899", "CUSTOMFREE99");
      assert.equal(order.amountInr, 0);

      // Admin requesting nonexistent student profile resume -> 404
      const adminJar = rt.createJar();
      const adminLogin = await rt.login(adminJar, "admin@apc.edu", "admin123");
      assert.equal(adminLogin.status, 200);
      const dlMod = await rt.importMod<typeof import("@/app/api/student/resume/[userId]/route")>(
        "@/app/api/student/resume/[userId]/route"
      );
      const missingRes = await rt.withJar(adminJar, () =>
        dlMod.GET(new Request("http://127.0.0.1/api/student/resume/999999"), {
          params: Promise.resolve({ userId: "999999" }),
        })
      );
      assert.equal(missingRes.status, 404);

      // Authenticated student can call hackathons/sync (not 403), rate limited on 4th call
      const hackMod = await rt.importMod<typeof import("@/app/api/hackathons/sync/route")>(
        "@/app/api/hackathons/sync/route"
      );
      for (let i = 0; i < 3; i++) {
        const syncRes = await rt.withJar(jar, () =>
          hackMod.POST(new Request("http://127.0.0.1/api/hackathons/sync", { method: "POST" }))
        );
        assert.notEqual(syncRes.status, 403);
      }
      const rateLimitedRes = await rt.withJar(jar, () =>
        hackMod.POST(new Request("http://127.0.0.1/api/hackathons/sync", { method: "POST" }))
      );
      assert.equal(rateLimitedRes.status, 429);
    } finally {
      if (prevPromo === undefined) delete process.env.PROMO_FREE_CODE;
      else process.env.PROMO_FREE_CODE = prevPromo;
      rt.cleanup();
    }
  });

  test("SEC-05: Status codes (400 malformed JSON, 404 UPI verify/HR send), public/ats-check caps, health & me redaction", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      await rt.registerStudent(jar, {
        email: "sec.status@test.local",
        password: "Password123!",
        full_name: "Status Tester",
      });

      const appsMod = await rt.importMod<typeof import("@/app/api/applications/route")>(
        "@/app/api/applications/route"
      );
      const malformedPost = await rt.withJar(jar, () =>
        appsMod.POST(
          new Request("http://127.0.0.1/api/applications", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{not-json",
          })
        )
      );
      assert.equal(malformedPost.status, 400);

      const malformedPatch = await rt.withJar(jar, () =>
        appsMod.PATCH(
          new Request("http://127.0.0.1/api/applications", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: "{not-json",
          })
        )
      );
      assert.equal(malformedPatch.status, 400);

      const upiVerifyMod = await rt.importMod<typeof import("@/app/api/payments/upi/verify/route")>(
        "@/app/api/payments/upi/verify/route"
      );
      const notFoundUpi = await rt.withJar(jar, () =>
        upiVerifyMod.POST(
          rt.jsonRequest("/api/payments/upi/verify", "POST", {
            orderId: "APQR_DOES_NOT_EXIST",
            utrNumber: "123456789012",
          })
        )
      );
      assert.equal(notFoundUpi.status, 404);

      // Upload resume & mark gmail connected so hr-contacts/send reaches DB lookup and returns 404 for nonexistent batch
      const resumeMod = await rt.importMod<typeof import("@/app/api/student/resume/route")>(
        "@/app/api/student/resume/route"
      );
      const fd = new FormData();
      fd.append(
        "file",
        new File([new Uint8Array(buildMinimalPdfBuffer(["Status Tester React TypeScript"]))], "resume.pdf", {
          type: "application/pdf",
        })
      );
      await rt.withJar(jar, () =>
        resumeMod.POST(new Request("http://127.0.0.1/api/student/resume", { method: "POST", body: fd }))
      );
      const db = await rt.getDb();
      db.prepare("UPDATE student_profiles SET google_gmail_connected = 1").run();

      const hrSendMod = await rt.importMod<typeof import("@/app/api/hr-contacts/send/route")>(
        "@/app/api/hr-contacts/send/route"
      );
      const hr404 = await rt.withJar(jar, () =>
        hrSendMod.POST(
          rt.jsonRequest("/api/hr-contacts/send", "POST", {
            contactIds: [999991, 999992],
          })
        )
      );
      assert.equal(hr404.status, 404);

      // public/ats-check max length cap
      const atsMod = await rt.importMod<typeof import("@/app/api/public/ats-check/route")>(
        "@/app/api/public/ats-check/route"
      );
      const tooLongRes = await atsMod.POST(
        rt.jsonRequest("/api/public/ats-check", "POST", {
          resumeText: "a".repeat(55_000),
        }) as never
      );
      assert.equal(tooLongRes.status, 400);

      // health & me redact internal infra when unauthenticated
      const healthMod = await rt.importMod<typeof import("@/app/api/health/route")>(
        "@/app/api/health/route"
      );
      const healthRes = await healthMod.GET();
      const healthJson = (await healthRes.json()) as Record<string, unknown>;
      assert.equal(healthJson.status, "ok");
      assert.equal(healthJson.authSecretConfigured, undefined);
      assert.equal(healthJson.diskWritable, undefined);
      assert.equal(healthJson.remoteDbBackend, undefined);

      const meMod = await rt.importMod<typeof import("@/app/api/auth/me/route")>(
        "@/app/api/auth/me/route"
      );
      const emptyJar = rt.createJar();
      const meRes = await rt.withJar(emptyJar, () => meMod.GET());
      const meJson = (await meRes.json()) as Record<string, unknown>;
      assert.equal(meJson.user, null);
      assert.equal(meJson.globalSmtpConfigured, undefined);
      assert.equal(meJson.scheduler, undefined);
    } finally {
      rt.cleanup();
    }
  });
});
