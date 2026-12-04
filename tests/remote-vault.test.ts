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

      // Seed subscription, interview progress, verified application, and inbox message
      db.prepare(
        `INSERT INTO subscriptions (user_id, plan_id, status, price_inr, job_apply_limit, hr_outreach_limit, payment_method)
         VALUES (?, 'starter_899', 'active', 899, 150, 50, 'upi')
         ON CONFLICT(user_id) DO UPDATE SET plan_id = 'starter_899', price_inr = 899, job_apply_limit = 150, hr_outreach_limit = 50`
      ).run(userId);
      db.prepare(
        `INSERT INTO interview_stage_progress (user_id, candidate_track, target_role, level, unlocked, completed, best_score, attempts)
         VALUES (?, 'working_professional', 'Backend Engineer', 1, 1, 1, 88, 1)`
      ).run(userId);
      db.prepare(
        `INSERT INTO applications (student_id, company, role_title, channel, match_score, status, verified_submission)
         VALUES (?, 'VaultCorp', 'Backend Engineer', 'hr_email', 92, 'applied', 1)`
      ).run(userId);
      db.prepare(
        `INSERT INTO gmail_messages (student_id, message_id, from_email, company, subject, snippet, body_text, category, is_unread, source_type, received_at)
         VALUES (?, 'uid-vault-1', 'hr@vaultcorp.test', 'VaultCorp', 'Interview Invite', 'Next steps', 'Let us schedule R1.', 'interview', 0, 'portal_logged', '2026-12-01T10:00:00Z')`
      ).run(userId);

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

      // Wipe user, profile & related tables from local SQLite (simulating cold serverless container)
      db.prepare("DELETE FROM gmail_messages WHERE student_id = ?").run(userId);
      db.prepare("DELETE FROM applications WHERE student_id = ?").run(userId);
      db.prepare("DELETE FROM interview_stage_progress WHERE user_id = ?").run(userId);
      db.prepare("DELETE FROM subscriptions WHERE user_id = ?").run(userId);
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

      const restoredSub = db
        .prepare("SELECT plan_id, status FROM subscriptions WHERE user_id = ? AND status = 'active' LIMIT 1")
        .get(restoredId) as { plan_id: string; status: string } | undefined;
      assert.equal(restoredSub?.plan_id, "starter_899");

      const restoredIv = db
        .prepare("SELECT completed, best_score FROM interview_stage_progress WHERE user_id = ? AND level = 1")
        .get(restoredId) as { completed: number; best_score: number } | undefined;
      assert.equal(restoredIv?.completed, 1);
      assert.equal(restoredIv?.best_score, 88);

      const restoredApp = db
        .prepare("SELECT company, verified_submission FROM applications WHERE student_id = ? AND company = 'VaultCorp'")
        .get(restoredId) as { company: string; verified_submission: number } | undefined;
      assert.equal(restoredApp?.verified_submission, 1);

      const restoredMsg = db
        .prepare("SELECT subject, is_unread FROM gmail_messages WHERE student_id = ? AND message_id = 'uid-vault-1'")
        .get(restoredId) as { subject: string; is_unread: number } | undefined;
      assert.equal(restoredMsg?.subject, "Interview Invite");
      assert.equal(restoredMsg?.is_unread, 0);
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

  test("Spaced 16-char Gmail App Password normalizes, verifies via smtp-test, and preserves smtp_verified=1 on re-save", async () => {
    const rt = new PortalTestRuntime();
    try {
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "spaced.apppass@test.local",
        password: "Password123!",
        full_name: "Spaced AppPass User",
      });
      assert.equal(reg.status, 201);
      const userId = Number((reg.data.user as { id: number }).id);

      const profMod = await rt.importMod<typeof import("@/app/api/student/profile/route")>(
        "@/app/api/student/profile/route"
      );
      const smtpTestMod = await rt.importMod<typeof import("@/app/api/student/smtp-test/route")>(
        "@/app/api/student/smtp-test/route"
      );
      const cryptoMod = await rt.importMod<typeof import("@/lib/crypto")>("@/lib/crypto");
      const db = await rt.getDb();

      // 1. Save spaced 16-char Gmail App Password
      const saveRes = await rt.withJar(jar, () =>
        profMod.PATCH(
          rt.jsonRequest("/api/student/profile", "PATCH", {
            smtp_user: "spaced.apppass@gmail.com",
            smtp_pass: "abcd efgh ijkl mnop",
          })
        )
      );
      assert.equal(saveRes.status, 200);
      const saveData = (await saveRes.json()) as {
        profile: { has_smtp_pass?: boolean; smtp_user?: string };
      };
      assert.equal(saveData.profile.has_smtp_pass, true);
      assert.equal(saveData.profile.smtp_user, "spaced.apppass@gmail.com");

      const row1 = db
        .prepare("SELECT smtp_pass, smtp_verified FROM student_profiles WHERE user_id = ?")
        .get(userId) as { smtp_pass: string; smtp_verified: number };
      assert.equal(cryptoMod.decryptSecret(row1.smtp_pass), "abcdefghijklmnop");

      // 2. Verify via POST /api/student/smtp-test -> sets smtp_verified = 1
      const testRes1 = await rt.withJar(jar, () => smtpTestMod.POST());
      assert.equal(testRes1.status, 200);

      const rowAfterTest = db
        .prepare("SELECT smtp_verified FROM student_profiles WHERE user_id = ?")
        .get(userId) as { smtp_verified: number };
      assert.equal(rowAfterTest.smtp_verified, 1);

      // 3. Re-save same Gmail (different case) + spaced App Password -> must preserve smtp_verified = 1
      const resaveSame = await rt.withJar(jar, () =>
        profMod.PATCH(
          rt.jsonRequest("/api/student/profile", "PATCH", {
            smtp_user: "SPACED.APPPASS@gmail.com",
            smtp_pass: "abcd-efgh-ijkl-mnop",
          })
        )
      );
      assert.equal(resaveSame.status, 200);

      // 4. Re-save unrelated profile field without smtp_pass -> must preserve smtp_pass & smtp_verified = 1
      const resaveOther = await rt.withJar(jar, () =>
        profMod.PATCH(
          rt.jsonRequest("/api/student/profile", "PATCH", {
            headline: "Staff Platform Engineer",
          })
        )
      );
      assert.equal(resaveOther.status, 200);

      const rowAfterResave = db
        .prepare("SELECT smtp_pass, smtp_verified FROM student_profiles WHERE user_id = ?")
        .get(userId) as { smtp_pass: string; smtp_verified: number };
      assert.equal(cryptoMod.decryptSecret(rowAfterResave.smtp_pass), "abcdefghijklmnop");
      assert.equal(rowAfterResave.smtp_verified, 1);

      // 5. POST /api/student/smtp-test still works cleanly
      const testRes2 = await rt.withJar(jar, () => smtpTestMod.POST());
      assert.equal(testRes2.status, 200);
    } finally {
      await rt.cleanup();
    }
  });
});
