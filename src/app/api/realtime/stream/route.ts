import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getRealtimeStats,
  registerUserSseStream,
  subscribeRealtimeEvents,
  type RealtimePayload,
} from "@/lib/realtime-bus";
import { ensureBackgroundScheduler } from "@/lib/cron";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const MAX_CONCURRENT_SSE_PER_USER = 2;
const MAX_SSE_STREAM_LIFETIME_MS = 4 * 60 * 1000; // Local Node 4-minute keep-alive cycle

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!IS_SERVERLESS) {
    ensureBackgroundScheduler();
  }

  const encoder = new TextEncoder();

  // On Vercel Serverless: emit connected handshake with retry: 15000 and close immediately
  // so EventSource NEVER pins a Lambda instance open or forces concurrent fetches onto cold split-brain containers.
  if (IS_SERVERLESS) {
    const nowIso = new Date().toISOString();
    const payload: Required<RealtimePayload> = {
      type: "connected",
      userId: user.id,
      data: {
        role: user.role,
        mode: "serverless-burst",
        serverTime: nowIso,
        stats: getRealtimeStats(),
      },
      timestamp: nowIso,
    };

    const oneShotStream = new ReadableStream<Uint8Array>({
      start(controller) {
        const chunk = `: apc-realtime-stream-open\nretry: 15000\ndata: ${JSON.stringify(payload)}\n\n`;
        controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });

    return new Response(oneShotStream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "close",
        "X-Accel-Buffering": "no",
      },
    });
  }

  let cleanupFn: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let unregisterUserStream: (() => void) | null = null;
      let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
      let maxLifetimeTimer: ReturnType<typeof setTimeout> | null = null;
      let unsubscribeBus: (() => void) | null = null;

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
        unregisterUserStream?.();
        unsubscribeBus?.();
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      cleanupFn = cleanup;

      // Enforce max 2 concurrent SSE streams per userId (evicts oldest stream(s) immediately)
      unregisterUserStream = registerUserSseStream(
        user.id,
        cleanup,
        MAX_CONCURRENT_SSE_PER_USER
      );

      const sendFrame = (
        payload: Required<RealtimePayload>,
        comment?: string,
        retryMs?: number
      ) => {
        if (closed) return;
        try {
          const retryLine = typeof retryMs === "number" ? `retry: ${retryMs}\n` : "";
          const commentLine = comment ? `: ${comment}\n` : "";
          const chunk = `${retryLine}${commentLine}data: ${JSON.stringify(payload)}\n\n`;
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      unsubscribeBus = subscribeRealtimeEvents(
        user.id,
        user.role === "admin",
        (event) => {
          sendFrame(event);
        }
      );

      // Immediately push initial connected frame with server timestamp & bus stats
      const nowIso = new Date().toISOString();
      sendFrame(
        {
          type: "connected",
          userId: user.id,
          data: {
            role: user.role,
            serverTime: nowIso,
            stats: getRealtimeStats(),
          },
          timestamp: nowIso,
        },
        "apc-realtime-stream-open",
        2500
      );

      // 15-second keep-alive heartbeat comments + events
      heartbeatTimer = setInterval(() => {
        const beatTs = new Date().toISOString();
        sendFrame(
          {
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
      }, 15_000);
      heartbeatTimer.unref?.();

      // Auto-close stream cleanly after 4 minutes so EventSource cycles without zombie sockets
      maxLifetimeTimer = setTimeout(() => {
        cleanup();
      }, MAX_SSE_STREAM_LIFETIME_MS);
      maxLifetimeTimer.unref?.();

      if (request.signal.aborted) {
        cleanup();
      } else {
        request.signal.addEventListener("abort", cleanup, { once: true });
      }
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
