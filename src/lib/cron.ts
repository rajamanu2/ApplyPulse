import { syncOpenJobsFromApis } from "./job-engine";
import { getDb } from "./db";
import { publishRealtimeEvent } from "./realtime-bus";

const REALTIME_INBOX_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes
const JOB_FEED_INTERVAL_MS = 15 * 60 * 1000; // Every 15 minutes
const AUTO_APPLY_INTERVAL_MS = 60 * 60 * 1000; // Every 60 minutes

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
  var __apcCronTotalRuns: number | undefined;
}

export interface SchedulerTelemetry {
  running: boolean;
  realtimeInboxIntervalMin: 5;
  jobFeedIntervalMin: 15;
  autoApplyIntervalMin: 60;
  nextRunAt: string;
  lastRealtimeScanAt: string | null;
  totalRuns: number;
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
      concurrency: 6,
      onlyRealtimeTier,
    });
    return (res && typeof res === "object" ? res : {}) as Record<string, unknown>;
  }

  // Safe fallback if worker pool helper is still loading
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

export function ensureBackgroundScheduler() {
  if (!globalThis.__apcCronStarted) {
    globalThis.__apcCronStarted = true;
    globalThis.__apcCronIntervalMs = REALTIME_INBOX_INTERVAL_MS;
    globalThis.__apcCronNextRun = new Date(Date.now() + REALTIME_INBOX_INTERVAL_MS).toISOString();
    globalThis.__apcCronLastRealtimeScanAt = globalThis.__apcCronLastRealtimeScanAt ?? null;
    globalThis.__apcCronTotalRuns = globalThis.__apcCronTotalRuns ?? 0;

    // Tier 1 — Every 5 minutes: Realtime Inbox Loop (Ultimate ₹2,500 & Pro verified inboxes)
    const tier1Timer = setInterval(async () => {
      try {
        const poolStats = await runScalableGmailPool(true);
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
            tier: "realtime_inbox_5m",
            ...poolStats,
            lastRealtimeScanAt: nowIso,
            nextRunAt: globalThis.__apcCronNextRun,
            totalRuns: globalThis.__apcCronTotalRuns,
          },
          timestamp: nowIso,
        });
      } catch (err) {
        console.error("[Scheduler:5m] Error during realtime inbox worker pool:", err);
        globalThis.__apcCronNextRun = new Date(
          Date.now() + REALTIME_INBOX_INTERVAL_MS
        ).toISOString();
      }
    }, REALTIME_INBOX_INTERVAL_MS);
    tier1Timer.unref?.();

    // Tier 2 — Every 15 minutes: Live Job Feed Sync across 18 live APIs
    const tier2Timer = setInterval(async () => {
      try {
        const syncResult = await syncOpenJobsFromApis();
        const nowIso = new Date().toISOString();
        globalThis.__apcCronTotalRuns = (globalThis.__apcCronTotalRuns ?? 0) + 1;

        publishRealtimeEvent({
          type: "jobs_synced",
          userId: null,
          data: {
            tier: "job_feed_15m",
            added: syncResult.added,
            platformsChecked: Object.keys(syncResult.sources || {}).length,
            errorsCount: syncResult.errors?.length || 0,
            syncedAt: nowIso,
          },
          timestamp: nowIso,
        });
      } catch (err) {
        console.error("[Scheduler:15m] Error during live job feed sync:", err);
      }
    }, JOB_FEED_INTERVAL_MS);
    tier2Timer.unref?.();

    // Tier 3 — Every 60 minutes: Full Verified Inbox Pool Sync (never fabricates silent auto-apply apps)
    const tier3Timer = setInterval(async () => {
      try {
        const poolStats = await runScalableGmailPool(false);
        const nowIso = new Date().toISOString();
        globalThis.__apcCronLastRealtimeScanAt = nowIso;
        globalThis.__apcCronTotalRuns = (globalThis.__apcCronTotalRuns ?? 0) + 1;

        publishRealtimeEvent({
          type: "scheduler_tick",
          userId: null,
          data: {
            tier: "inbox_pool_60m",
            ...poolStats,
            completedAt: nowIso,
          },
          timestamp: nowIso,
        });
      } catch (err) {
        console.error("[Scheduler:60m] Error during hourly verified inbox pool sync:", err);
      }
    }, AUTO_APPLY_INTERVAL_MS);
    tier3Timer.unref?.();
  }

  const nextRunAt =
    globalThis.__apcCronNextRun || new Date(Date.now() + REALTIME_INBOX_INTERVAL_MS).toISOString();

  return {
    running: true,
    intervalMinutes: 5,
    realtimeInboxIntervalMin: 5 as const,
    jobFeedIntervalMin: 15 as const,
    autoApplyIntervalMin: 60 as const,
    nextRunAt,
    lastRealtimeScanAt: globalThis.__apcCronLastRealtimeScanAt ?? null,
    totalRuns: globalThis.__apcCronTotalRuns ?? 0,
  };
}

export function getSchedulerTelemetry(): SchedulerTelemetry {
  const state = ensureBackgroundScheduler();
  return {
    running: state.running,
    realtimeInboxIntervalMin: 5,
    jobFeedIntervalMin: 15,
    autoApplyIntervalMin: 60,
    nextRunAt: state.nextRunAt,
    lastRealtimeScanAt: state.lastRealtimeScanAt,
    totalRuns: state.totalRuns,
  };
}
