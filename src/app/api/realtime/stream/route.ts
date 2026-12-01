import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getRealtimeStats,
  getRecentRealtimeEvents,
  nextRealtimeEventId,
  registerUserSseStream,
  subscribeRealtimeEvents,
  type NormalizedRealtimeEvent,
} from "@/lib/realtime-bus";
import { ensureBackgroundScheduler } from "@/lib/cron";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const MAX_CONCURRENT_SSE_PER_USER = 2;
const RETRY_INTERVAL_MS = 3_000;
const HEARTBEAT_INTERVAL_MS = 15_000;
// Gracefully close at 50s on Vercel (before 60s maxDuration) so EventSource reconnects cleanly without 504
const MAX_SSE_STREAM_LIFETIME_MS = IS_SERVERLESS ? 50_000 : 4 * 60 * 1000;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!IS_SERVERLESS) {
    ensureBackgroundScheduler();
  }

  const reqUrl = new URL(request.url);
  const lastEventId =
    request.headers.get("last-event-id")?.trim() ||
    reqUrl.searchParams.get("lastEventId")?.trim() ||
    null;

  const encoder = new TextEncoder();
  let cleanupFn: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let unregisterUserStream: (() => void) | null = null;
      let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
      let maxLifetimeTimer: ReturnType<typeof setTimeout> | null = null;
      let unsubscribeBus: (() => void) | null = null;
      const sentIds = new Set<string>();

      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (maxLifetimeTimer) {
          clearTimeout(maxLifetimeTimer);
          maxLifetimeTimer = null;
        }
        request.signal.removeEventListener("abort", cleanup);
        unregisterUserStream?.();
        unregisterUserStream = null;
        unsubscribeBus?.();
        unsubscribeBus = null;
        try {
          controller.close();
        } catch {
          // Stream already closed or errored
        }
      };

      cleanupFn = cleanup;

      const enqueueRaw = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      const sendFrame = (payload: NormalizedRealtimeEvent, comment?: string) => {
        if (closed) return;
        if (payload.id && sentIds.has(payload.id)) return;
        if (payload.id) {
          sentIds.add(payload.id);
          // Cap dedupe set to avoid unbounded growth on long-lived local streams
          if (sentIds.size > 500) {
            const oldest = sentIds.values().next().value;
            if (oldest) sentIds.delete(oldest);
          }
        }
        const commentLine = comment ? `: ${comment}\n` : "";
        const idLine = payload.id ? `id: ${payload.id}\n` : "";
        enqueueRaw(`${commentLine}${idLine}data: ${JSON.stringify(payload)}\n\n`);
      };

      // Enforce max 2 concurrent SSE streams per userId (evicts oldest stream(s) immediately)
      unregisterUserStream = registerUserSseStream(
        user.id,
        cleanup,
        MAX_CONCURRENT_SSE_PER_USER
      );

      // Register abort listener early so already-aborted requests exit cleanly
      if (request.signal.aborted) {
        cleanup();
        return;
      }
      request.signal.addEventListener("abort", cleanup, { once: true });

      // Subscribe before replaying ring buffer so no event is missed in the handoff window
      unsubscribeBus = subscribeRealtimeEvents(user.id, user.role === "admin", (event) => {
        sendFrame(event);
      });

      // Immediate SSE handshake: `: connected` + `retry: 3000` + initial `hello` event with live timestamp
      const nowIso = new Date().toISOString();
      const helloId = nextRealtimeEventId();
      const helloPayload: NormalizedRealtimeEvent = {
        id: helloId,
        type: "hello",
        userId: user.id,
        data: {
          role: user.role,
          mode: IS_SERVERLESS ? "vercel-sse-live" : "node-sse-live",
          serverTime: nowIso,
          retryMs: RETRY_INTERVAL_MS,
          maxLifetimeMs: MAX_SSE_STREAM_LIFETIME_MS,
          reconnectedFrom: lastEventId,
          stats: getRealtimeStats(),
        },
        timestamp: nowIso,
      };
      sentIds.add(helloId);
      enqueueRaw(
        `: connected\nretry: ${RETRY_INTERVAL_MS}\nid: ${helloId}\ndata: ${JSON.stringify(helloPayload)}\n\n`
      );

      // Replay any events emitted during the 1-3s reconnect gap (30s ring buffer)
      if (lastEventId) {
        const missedEvents = getRecentRealtimeEvents(user.id, user.role === "admin", {
          sinceId: lastEventId,
        });
        for (const missed of missedEvents) {
          sendFrame(missed);
        }
      }

      // 15-second keep-alive heartbeat comment + event
      heartbeatTimer = setInterval(() => {
        if (closed) return;
        const beatTs = new Date().toISOString();
        sendFrame(
          {
            id: nextRealtimeEventId(),
            type: "heartbeat",
            userId: user.id,
            data: {
              serverTime: beatTs,
              stats: getRealtimeStats(),
            },
            timestamp: beatTs,
          },
          `heartbeat ${beatTs}`
        );
      }, HEARTBEAT_INTERVAL_MS);
      heartbeatTimer.unref?.();

      // Gracefully close before Vercel 60s timeout (50s) or local 4m cycle so EventSource reconnects cleanly
      maxLifetimeTimer = setTimeout(() => {
        if (closed) return;
        enqueueRaw(`: graceful-reconnect ${new Date().toISOString()}\n\n`);
        cleanup();
      }, MAX_SSE_STREAM_LIFETIME_MS);
      maxLifetimeTimer.unref?.();
    },
    cancel() {
      cleanupFn?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
