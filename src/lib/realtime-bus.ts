import { EventEmitter } from "node:events";

export type RealtimeEventType =
  | "connected"
  | "heartbeat"
  | "auto_apply_progress"
  | "auto_apply_done"
  | "gmail_reply_detected"
  | "gmail_sync_status"
  | "subscription_updated"
  | "upi_payment_verified"
  | "jobs_synced"
  | "scheduler_tick"
  | "interview_stage_completed"
  | "persona_updated"
  | "call_session_updated";

export interface RealtimePayload {
  type: RealtimeEventType;
  userId?: number | null;
  data: Record<string, unknown>;
  timestamp?: string;
}

interface RealtimeBusStatsState {
  activeSubscribers: number;
  totalEventsPublished: number;
  startedAt: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __apcRealtimeBus: EventEmitter | undefined;
  // eslint-disable-next-line no-var
  var __apcRealtimeBusStats: RealtimeBusStatsState | undefined;
  // eslint-disable-next-line no-var
  var __apcRealtimeUserStreams: Map<number, Set<() => void>> | undefined;
}

const INTERNAL_CHANNEL = "apc:realtime:event";

function getBus(): EventEmitter {
  if (!globalThis.__apcRealtimeBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(0); // Support hundreds/thousands of concurrent SSE streams
    globalThis.__apcRealtimeBus = emitter;
  }
  return globalThis.__apcRealtimeBus;
}

function getStatsState(): RealtimeBusStatsState {
  if (!globalThis.__apcRealtimeBusStats) {
    globalThis.__apcRealtimeBusStats = {
      activeSubscribers: 0,
      totalEventsPublished: 0,
      startedAt: new Date().toISOString(),
    };
  }
  return globalThis.__apcRealtimeBusStats;
}

function getUserStreamsMap(): Map<number, Set<() => void>> {
  if (!globalThis.__apcRealtimeUserStreams) {
    globalThis.__apcRealtimeUserStreams = new Map<number, Set<() => void>>();
  }
  return globalThis.__apcRealtimeUserStreams;
}

/**
 * Tracks active SSE stream closers per userId and enforces a strict upper bound
 * (default max 2 concurrent streams per user) to prevent browser HTTP/1.1 6-socket exhaustion.
 * Evicts and closes the oldest stream(s) immediately when a new stream exceeds maxPerUser.
 */
export function registerUserSseStream(
  userId: number,
  closer: () => void,
  maxPerUser = 2
): () => void {
  const streamsMap = getUserStreamsMap();
  let userSet = streamsMap.get(userId);
  if (!userSet) {
    userSet = new Set<() => void>();
    streamsMap.set(userId, userSet);
  }

  // Set preserves insertion order: evict oldest stream(s) first so userSet.size < maxPerUser
  while (userSet.size >= maxPerUser) {
    const oldest = userSet.values().next().value;
    if (!oldest) break;
    userSet.delete(oldest);
    try {
      oldest();
    } catch {
      // Ignore errors while closing stale stream
    }
  }

  userSet.add(closer);

  let unregistered = false;
  return () => {
    if (unregistered) return;
    unregistered = true;
    const set = streamsMap.get(userId);
    if (set) {
      set.delete(closer);
      if (set.size === 0) {
        streamsMap.delete(userId);
      }
    }
  };
}

export function publishRealtimeEvent(event: RealtimePayload): void {
  const bus = getBus();
  const stats = getStatsState();

  const normalized: Required<RealtimePayload> = {
    type: event.type,
    userId: event.userId ?? null,
    data: event.data ?? {},
    timestamp: event.timestamp || new Date().toISOString(),
  };

  stats.totalEventsPublished += 1;
  bus.emit(INTERNAL_CHANNEL, normalized);
}

export function subscribeRealtimeEvents(
  userId: number,
  isAdmin: boolean,
  listener: (event: Required<RealtimePayload>) => void
): () => void {
  const bus = getBus();
  const stats = getStatsState();

  const handler = (event: Required<RealtimePayload>) => {
    // Broadcast events (userId === null) go to all authenticated subscribers;
    // user-scoped events go to the target user and Placement Cell admins.
    if (event.userId === null || isAdmin || event.userId === userId) {
      try {
        listener(event);
      } catch {
        // Prevent individual stream listener errors from affecting other subscribers
      }
    }
  };

  stats.activeSubscribers += 1;
  bus.on(INTERNAL_CHANNEL, handler);

  let unsubscribed = false;
  return () => {
    if (unsubscribed) return;
    unsubscribed = true;
    stats.activeSubscribers = Math.max(0, stats.activeSubscribers - 1);
    bus.off(INTERNAL_CHANNEL, handler);
  };
}

export function getRealtimeStats(): {
  activeSubscribers: number;
  totalEventsPublished: number;
  startedAt: string;
} {
  const stats = getStatsState();
  return {
    activeSubscribers: stats.activeSubscribers,
    totalEventsPublished: stats.totalEventsPublished,
    startedAt: stats.startedAt,
  };
}
