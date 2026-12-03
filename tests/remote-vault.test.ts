import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, test } from "node:test";
import type * as TestRuntimeMod from "./helpers/test-runtime";

const require = createRequire(import.meta.url);
const { createJiti } = require("jiti") as typeof import("jiti");
const helperJiti = createJiti(import.meta.url, { interopDefault: true });
const { PortalTestRuntime } = helperJiti("./helpers/test-runtime") as typeof TestRuntimeMod;

describe("Persistent Profile & Remote Vault Snapshot", () => {
  test("buildRemoteUserSnapshot + restoreRemoteSnapshotToLocalDb preserves Gmail, App Password, profile & resume across cold DB", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      const email = "persist.user@test.local";
      const reg = await rt.registerStudent(jar, {
        email,
        password: "Password123!",
        full_name: "Persist User",
        college_branch: "CSE",
      });
      const userId = Number((reg.data.user as { id: number }).id);

      const profMod = await rt.importMod<typeof import("@/app/api/student/profile/route")>(
        "@/app/api/student/profile/route"
      );
      const vaultMod = await rt.importMod<typeof import("@/app/api/student/vault-sync/route")>(
        "@/app/api/student/vault-sync/route"
      );
      const remoteVaultMod = await rt.importMod<typeof import("@/lib/remote-vault")>(
        "@/lib/remote-vault"
      );
      const db = await rt.getDb();

      // Save profile + Gmail + App Password
      const patchRes = await rt.withJar(jar, () =>
        profMod.PATCH(
          rt.jsonRequest("/api/student/profile", "PATCH", {
            headline: "Backend Engineer | Node & SQL",
            skills: ["TypeScript", "PostgreSQL", "Next.js"],
            target_roles: ["Backend Engineer"],
            preferred_locations: ["Bengaluru", "Remote"],
            smtp_user: "persist.user@gmail.com",
            smtp_pass: "abcd efgh ijkl mnop",
            onboarding_completed: true,
          })
        )
      );
      assert.equal(patchRes.status, 200);

      // Mark smtp_verified = 1 as smtp-test / gmail-connect would
      db.prepare("UPDATE student_profiles SET smtp_verified = 1 WHERE user_id = ?").run(userId);

      // Verify GET /api/student/vault-sync exposes SMTP & onboarding flags
      const vaultRes = await rt.withJar(jar, () => vaultMod.GET());
      assert.equal(vaultRes.status, 200);
      const vaultJson = (await vaultRes.json()) as Record<string, unknown>;
      assert.equal(vaultJson.hasSmtp, true);
      assert.equal(vaultJson.smtpUser, "persist.user@gmail.com");
      assert.equal(vaultJson.smtpVerified, true);
      assert.equal(vaultJson.onboardingCompleted, true);
      assert.equal(vaultJson.skillsCount, 3);

      // Capture snapshot before wiping local DB
      const snapshot = remoteVaultMod.buildRemoteUserSnapshot(db, userId);
      assert.ok(snapshot, "Snapshot should be built");
      assert.equal(snapshot.email, email);
      assert.equal(snapshot.profile?.smtp_user, "persist.user@gmail.com");
      assert.equal(snapshot.profile?.smtp_verified, 1);
      assert.ok(String(snapshot.profile?.smtp_pass || "").length > 10);

      // Wipe user & profile from local SQLite (simulating cold serverless container)
      db.prepare("DELETE FROM student_profiles WHERE user_id = ?").run(userId);
      db.prepare("DELETE FROM users WHERE id = ?").run(userId);

      // Restore from snapshot
      const restoredId = remoteVaultMod.restoreRemoteSnapshotToLocalDb(db, snapshot);
      assert.ok(restoredId, "Restored userId should be returned");

      const restoredProf = db
        .prepare(
          `SELECT headline, smtp_user, smtp_pass, smtp_verified, onboarding_completed, skills_json
           FROM student_profiles WHERE user_id = ?`
        )
        .get(restoredId) as Record<string, unknown>;
      assert.equal(restoredProf.headline, "Backend Engineer | Node & SQL");
      assert.equal(restoredProf.smtp_user, "persist.user@gmail.com");
      assert.equal(restoredProf.smtp_pass, snapshot.profile?.smtp_pass);
      assert.equal(restoredProf.smtp_verified, 1);
      assert.equal(restoredProf.onboarding_completed, 1);
      assert.deepEqual(JSON.parse(String(restoredProf.skills_json)), [
        "TypeScript",
        "PostgreSQL",
        "Next.js",
      ]);
    } finally {
      await rt.cleanup();
    }
  });

  test("classifyJobEmail excludes Office 365 / SMTP 550 5.1.1 bounce NDRs from HR replies", async () => {
    const rt = new PortalTestRuntime();
    try {
      const imapMod = await rt.importMod<typeof import("@/lib/imap-reply-sync")>(
        "@/lib/imap-reply-sync"
      );
      const res = imapMod.classifyJobEmail(
        "Undeliverable: Application for Salesforce Developer at Calpion — raja",
        "Your email couldn't be forwarded from Vijay.Baskaran@calpion.com to another email address.\nVijay.Baskaran wasn't found at calpion.com.\nStatus code: 550 5.1.1 User Unknown\nOriginal Message: Application for Salesforce Developer at Calpion",
        "postmaster@calpion.onmicrosoft.com",
        "Microsoft Outlook"
      );
      assert.equal(res.isJobRelated, false);
      assert.equal(res.excluded, true);
      assert.equal(res.exclusionReason, "delivery_bounce_ndr");
    } finally {
      await rt.cleanup();
    }
  });
});
