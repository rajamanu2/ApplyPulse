import { syncOpenJobsFromApis } from "./job-engine";
import { syncGlobalHackathonsFromApis } from "./hackathons-engine";
import { getDb } from "./db";
import { publishRealtimeEvent } from "./realtime-bus";

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const REALTIME_INBOX_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes
const JOB_FEED_INTERVAL_MS = 15 * 60 * 1000; // Every 15 minutes
const FULL_SYNC_INTERVAL_MS = 60 * 60 * 1000; // Every 60 minutes

type SchedulerTaskKey = "gmail" | "jobs" | "hackathons" | "maintenance";

declare global {
  // eslint-disable-next-line no-var
  var __apcCronStarted: boolean | undefined;
  // eslint-disable-next-line no-var
  var __apcCronNextRun: string | undefined;
  // eslint-disable-next-line no-var
  var __apcCronIntervalMs: number | undefined;
  // eslint-disable-next-line no-var
  var __apcCronLastRealtimeScanAt: string | null | undefined;
  // eslint-disable-next-line no-var
  var __apcCronLastJobsSyncAt: string | null | undefined;
  // eslint-disable-next-line no-var
  var __apcCronLastHackathonsSyncAt: string | null | undefined;
  // eslint-disable-next-line no-var
  var __apcCronTotalRuns: number | undefined;
  // eslint-disable-next-line no-var
  var __apcCronLocks: Set<SchedulerTaskKey> | undefined;
}

export interface SchedulerTelemetry {
  running: boolean;
  mode: "local-interval" | "serverless-webhook";
  realtimeInboxIntervalMin: 5;
  jobFeedIntervalMin: 15;
  autoApplyIntervalMin: 60;
  nextRunAt: string;
  lastRealtimeScanAt: string | null;
  lastJobsSyncAt: string | null;
  lastHackathonsSyncAt: string | null;
  totalRuns: number;
  activeLocks: SchedulerTaskKey[];
}

function getCronLocks(): Set<SchedulerTaskKey> {
  if (!globalThis.__apcCronLocks) {
    globalThis.__apcCronLocks = new Set<SchedulerTaskKey>();
  }
  return globalThis.__apcCronLocks;
}

async function withTaskLock<T>(
  key: SchedulerTaskKey,
  fn: () => Promise<T>
): Promise<{ skipped: true; reason: "already_running" } | { skipped: false; result: T }> {
  const locks = getCronLocks();
  if (locks.has(key)) {
    return { skipped: true, reason: "already_running" };
  }
  locks.add(key);
  try {
    const result = await fn();
    return { skipped: false, result };
  } finally {
    locks.delete(key);
  }
}

async function runScalableGmailPool(onlyRealtimeTier: boolean): Promise<Record<string, unknown>> {
  const imapModule = (await import("./imap-reply-sync")) as {
    syncGmailWorkerPool?: (options?: {
      concurrency?: number;
      onlyRealtimeTier?: boolean;
    }) => Promise<Record<string, unknown>>;
    syncGmailRepliesForStudent?: (studentId: number) => Promise<unknown>;
  };

  if (typeof imapModule.syncGmailWorkerPool === "function") {
    const res = await imapModule.syncGmailWorkerPool({
      concurrency: IS_SERVERLESS ? 4 : 6,
      onlyRealtimeTier,
    });
    return (res && typeof res === "object" ? res : {}) as Record<string, unknown>;
  }

  // Safe fallback if worker pool helper is unavailable
  if (typeof imapModule.syncGmailRepliesForStudent === "function") {
    const db = getDb();
    const verifiedStudents = db
      .prepare(
        "SELECT user_id FROM student_profiles WHERE smtp_verified = 1 AND COALESCE(gmail_auth_failures, 0) < 3"
      )
      .all();
    let scannedStudents = 0;
    for (const s of verifiedStudents) {
      await imapModule.syncGmailRepliesForStudent(Number(s.user_id));
      scannedStudents += 1;
    }
    return { scannedStudents, mode: "sequential_fallback" };
  }

  return { scannedStudents: 0 };
}

export async function runScheduledGmailSync(onlyRealtimeTier = true): Promise<{
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  stats?: Record<string, unknown>;
  error?: string;
  completedAt: string;
}> {
  const outcome = await withTaskLock("gmail", async () => {
    try {
      const poolStats = await runScalableGmailPool(onlyRealtimeTier);
      const nowIso = new Date().toISOString();
      globalThis.__apcCronLastRealtimeScanAt = nowIso;
      globalThis.__apcCronTotalRuns = (globalThis.__apcCronTotalRuns ?? 0) + 1;
      globalThis.__apcCronNextRun = new Date(
        Date.now() + REALTIME_INBOX_INTERVAL_MS
      ).toISOString();

      publishRealtimeEvent({
        type: "scheduler_tick",
        userId: null,
        data: {
          tier: onlyRealtimeTier ? "realtime_inbox_5m" : "inbox_pool_60m",
          ...poolStats,
          lastRealtimeScanAt: nowIso,
          nextRunAt: globalThis.__apcCronNextRun,
          totalRuns: globalThis.__apcCronTotalRuns,
        },
        timestamp: nowIso,
      });

      return { ok: true, stats: poolStats, completedAt: nowIso };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[Scheduler:Gmail] Error during inbox worker pool:", err);
      globalThis.__apcCronNextRun = new Date(
        Date.now() + REALTIME_INBOX_INTERVAL_MS
      ).toISOString();
      return { ok: false, error: message, completedAt: new Date().toISOString() };
    }
  });

  if (outcome.skipped) {
    return {
      ok: true,
      skipped: true,
      reason: outcome.reason,
      completedAt: new Date().toISOString(),
    };
  }
  return outcome.result;
}

export async function runScheduledJobSync(): Promise<{
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  added?: number;
  platformsChecked?: number;
  errorsCount?: number;
  error?: string;
  completedAt: string;
}> {
  const outcome = await withTaskLock("jobs", async () => {
    try {
      const syncResult = await syncOpenJobsFromApis();
      const nowIso = new Date().toISOString();
      globalThis.__apcCronLastJobsSyncAt = nowIso;
      globalThis.__apcCronTotalRuns = (globalThis.__apcCronTotalRuns ?? 0) + 1;

      const added = syncResult.added ?? 0;
      const platformsChecked = Object.keys(syncResult.sources || {}).length;
      const errorsCount = syncResult.errors?.length || 0;

      publishRealtimeEvent({
        type: "jobs_synced",
        userId: null,
        data: {
          tier: "job_feed_15m",
          added,
          platformsChecked,
          errorsCount,
          syncedAt: nowIso,
        },
        timestamp: nowIso,
      });

      return { ok: true, added, platformsChecked, errorsCount, completedAt: nowIso };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[Scheduler:Jobs] Error during live job feed sync:", err);
      return { ok: false, error: message, completedAt: new Date().toISOString() };
    }
  });

  if (outcome.skipped) {
    return {
      ok: true,
      skipped: true,
      reason: outcome.reason,
      completedAt: new Date().toISOString(),
    };
  }
  return outcome.result;
}

export async function runScheduledHackathonSync(): Promise<{
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  synced?: number;
  total?: number;
  error?: string;
  completedAt: string;
}> {
  const outcome = await withTaskLock("hackathons", async () => {
    try {
      const syncResult = await syncGlobalHackathonsFromApis();
      const nowIso = new Date().toISOString();
      globalThis.__apcCronLastHackathonsSyncAt = nowIso;
      globalThis.__apcCronTotalRuns = (globalThis.__apcCronTotalRuns ?? 0) + 1;

      const synced = Number((syncResult as { synced?: number; added?: number }).synced ?? (syncResult as { added?: number }).added ?? 0);
      const total = Number((syncResult as { total?: number }).total ?? 0);

      publishRealtimeEvent({
        type: "hackathons_synced",
        userId: null,
        data: {
          tier: "hackathons_60m",
          synced,
          total,
          syncedAt: nowIso,
        },
        timestamp: nowIso,
      });

      return { ok: true, synced, total, completedAt: nowIso };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[Scheduler:Hackathons] Error during live hackathon sync:", err);
      return { ok: false, error: message, completedAt: new Date().toISOString() };
    }
  });

  if (outcome.skipped) {
    return {
      ok: true,
      skipped: true,
      reason: outcome.reason,
      completedAt: new Date().toISOString(),
    };
  }
  return outcome.result;
}

export async function runScheduledMaintenanceCycle(options?: {
  jobs?: boolean;
  hackathons?: boolean;
  gmail?: boolean;
  onlyRealtimeTier?: boolean;
  trigger?: string;
}): Promise<{
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  trigger: string;
  jobs?: Awaited<ReturnType<typeof runScheduledJobSync>>;
  hackathons?: Awaited<ReturnType<typeof runScheduledHackathonSync>>;
  gmail?: Awaited<ReturnType<typeof runScheduledGmailSync>>;
  completedAt: string;
}> {
  const trigger = options?.trigger || "scheduled_webhook";
  const includeJobs = options?.jobs ?? true;
  const includeHackathons = options?.hackathons ?? true;
  const includeGmail = options?.gmail ?? true;
  const onlyRealtimeTier = options?.onlyRealtimeTier ?? false;

  const outcome = await withTaskLock("maintenance", async () => {
    const [jobsRes, hackathonsRes, gmailRes] = await Promise.all([
      includeJobs ? runScheduledJobSync() : Promise.resolve(undefined),
      includeHackathons ? runScheduledHackathonSync() : Promise.resolve(undefined),
      includeGmail ? runScheduledGmailSync(onlyRealtimeTier) : Promise.resolve(undefined),
    ]);

    const completedAt = new Date().toISOString();
    publishRealtimeEvent({
      type: "scheduler_tick",
      userId: null,
      data: {
        tier: "maintenance_cycle",
        trigger,
        jobsOk: jobsRes?.ok ?? null,
        hackathonsOk: hackathonsRes?.ok ?? null,
        gmailOk: gmailRes?.ok ?? null,
        completedAt,
      },
      timestamp: completedAt,
    });

    return {
      ok: true,
      trigger,
      jobs: jobsRes,
      hackathons: hackathonsRes,
      gmail: gmailRes,
      completedAt,
    };
  });

  if (outcome.skipped) {
    return {
      ok: true,
      skipped: true,
      reason: outcome.reason,
      trigger,
      completedAt: new Date().toISOString(),
    };
  }
  return outcome.result;
}

export function ensureBackgroundScheduler() {
  globalThis.__apcCronIntervalMs = REALTIME_INBOX_INTERVAL_MS;
  globalThis.__apcCronLastRealtimeScanAt = globalThis.__apcCronLastRealtimeScanAt ?? null;
  globalThis.__apcCronLastJobsSyncAt = globalThis.__apcCronLastJobsSyncAt ?? null;
  globalThis.__apcCronLastHackathonsSyncAt = globalThis.__apcCronLastHackathonsSyncAt ?? null;
  globalThis.__apcCronTotalRuns = globalThis.__apcCronTotalRuns ?? 0;

  if (!IS_SERVERLESS && !globalThis.__apcCronStarted) {
    globalThis.__apcCronStarted = true;
    globalThis.__apcCronNextRun = new Date(Date.now() + REALTIME_INBOX_INTERVAL_MS).toISOString();

    // Tier 1 — Every 5 minutes: Realtime Inbox Loop (Ultimate & Pro verified inboxes)
    const tier1Timer = setInterval(() => {
      runScheduledGmailSync(true).catch((err) =>
        console.error("[Scheduler:Tier1] Unhandled error:", err)
      );
    }, REALTIME_INBOX_INTERVAL_MS);
    tier1Timer.unref?.();

    // Tier 2 — Every 15 minutes: Live Job Feed Sync across live APIs
    const tier2Timer = setInterval(() => {
      runScheduledJobSync().catch((err) =>
        console.error("[Scheduler:Tier2] Unhandled error:", err)
      );
    }, JOB_FEED_INTERVAL_MS);
    tier2Timer.unref?.();

    // Tier 3 — Every 60 minutes: Full Verified Inbox Pool + Global Hackathons Sync
    const tier3Timer = setInterval(() => {
      Promise.allSettled([
        runScheduledGmailSync(false),
        runScheduledHackathonSync(),
      ]).catch((err) => console.error("[Scheduler:Tier3] Unhandled error:", err));
    }, FULL_SYNC_INTERVAL_MS);
    tier3Timer.unref?.();
  }

  const nextRunAt =
    globalThis.__apcCronNextRun || new Date(Date.now() + REALTIME_INBOX_INTERVAL_MS).toISOString();

  return {
    running: !IS_SERVERLESS,
    mode: (IS_SERVERLESS ? "serverless-webhook" : "local-interval") as
      | "local-interval"
      | "serverless-webhook",
    intervalMinutes: 5,
    realtimeInboxIntervalMin: 5 as const,
    jobFeedIntervalMin: 15 as const,
    autoApplyIntervalMin: 60 as const,
    nextRunAt,
    lastRealtimeScanAt: globalThis.__apcCronLastRealtimeScanAt ?? null,
    lastJobsSyncAt: globalThis.__apcCronLastJobsSyncAt ?? null,
    lastHackathonsSyncAt: globalThis.__apcCronLastHackathonsSyncAt ?? null,
    totalRuns: globalThis.__apcCronTotalRuns ?? 0,
    activeLocks: Array.from(getCronLocks()),
  };
}

export function getSchedulerTelemetry(): SchedulerTelemetry {
  const state = ensureBackgroundScheduler();
  return {
    running: state.running,
    mode: state.mode,
    realtimeInboxIntervalMin: 5,
    jobFeedIntervalMin: 15,
    autoApplyIntervalMin: 60,
    nextRunAt: state.nextRunAt,
    lastRealtimeScanAt: state.lastRealtimeScanAt,
    lastJobsSyncAt: state.lastJobsSyncAt,
    lastHackathonsSyncAt: state.lastHackathonsSyncAt,
    totalRuns: state.totalRuns,
    activeLocks: state.activeLocks,
  };
}
