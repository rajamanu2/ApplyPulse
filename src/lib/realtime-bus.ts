import { EventEmitter } from "node:events";

export type RealtimeEventType =
  | "hello"
  | "connected"
  | "heartbeat"
  | "auto_apply_progress"
  | "auto_apply_done"
  | "application_created"
  | "application_updated"
  | "gmail_reply"
  | "gmail_reply_detected"
  | "gmail_sync_status"
  | "subscription_updated"
  | "upi_payment_verified"
  | "jobs_synced"
  | "hackathons_synced"
  | "scheduler_tick"
  | "interview_stage_completed"
  | "persona_updated"
  | "call_session_updated"
  | "track_downgraded";

export interface RealtimePayload {
  id?: string;
  type: RealtimeEventType;
  userId?: number | null;
  data: Record<string, unknown>;
  timestamp?: string;
}

export type NormalizedRealtimeEvent = Required<RealtimePayload>;

interface BufferedRealtimeEvent {
  event: NormalizedRealtimeEvent;
  emittedAtMs: number;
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
  // eslint-disable-next-line no-var
  var __apcRealtimeEventSeq: number | undefined;
  // eslint-disable-next-line no-var
  var __apcRealtimeRecentEvents: BufferedRealtimeEvent[] | undefined;
}

const INTERNAL_CHANNEL = "apc:realtime:event";
export const RECENT_EVENT_TTL_MS = 30_000; // 30-second ring buffer for seamless SSE reconnect replay
const MAX_BUFFERED_EVENTS_GLOBAL = 250;
const MAX_BUFFERED_EVENTS_PER_USER = 50;
const EPHEMERAL_EVENT_TYPES = new Set<RealtimeEventType>(["hello", "connected", "heartbeat"]);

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

function getRecentEventsBuffer(): BufferedRealtimeEvent[] {
  if (!globalThis.__apcRealtimeRecentEvents) {
    globalThis.__apcRealtimeRecentEvents = [];
  }
  return globalThis.__apcRealtimeRecentEvents;
}

export function nextRealtimeEventId(): string {
  const seq = (globalThis.__apcRealtimeEventSeq ?? 0) + 1;
  globalThis.__apcRealtimeEventSeq = seq;
  return `${Date.now()}-${seq}`;
}

function pruneRecentEventsBuffer(nowMs = Date.now(), maxAgeMs = RECENT_EVENT_TTL_MS): BufferedRealtimeEvent[] {
  const buffer = getRecentEventsBuffer();
  const cutoff = nowMs - maxAgeMs;
  let firstValidIdx = 0;
  while (firstValidIdx < buffer.length && buffer[firstValidIdx].emittedAtMs < cutoff) {
    firstValidIdx += 1;
  }
  if (firstValidIdx > 0) {
    buffer.splice(0, firstValidIdx);
  }
  if (buffer.length > MAX_BUFFERED_EVENTS_GLOBAL) {
    buffer.splice(0, buffer.length - MAX_BUFFERED_EVENTS_GLOBAL);
  }
  return buffer;
}

function appendToRecentEventsBuffer(event: NormalizedRealtimeEvent, nowMs = Date.now()): void {
  if (EPHEMERAL_EVENT_TYPES.has(event.type)) return;
  const buffer = pruneRecentEventsBuffer(nowMs);
  buffer.push({ event, emittedAtMs: nowMs });

  // Enforce per-user ring-buffer cap so a bursty user cannot evict everyone else
  if (event.userId !== null) {
    let userCount = 0;
    for (let i = buffer.length - 1; i >= 0; i -= 1) {
      if (buffer[i].event.userId === event.userId) {
        userCount += 1;
        if (userCount > MAX_BUFFERED_EVENTS_PER_USER) {
          buffer.splice(i, 1);
        }
      }
    }
  }

  if (buffer.length > MAX_BUFFERED_EVENTS_GLOBAL) {
    buffer.splice(0, buffer.length - MAX_BUFFERED_EVENTS_GLOBAL);
  }
}

function parseEventIdTimestamp(eventId: string): number | null {
  const dashIdx = eventId.indexOf("-");
  const tsPart = dashIdx > 0 ? eventId.slice(0, dashIdx) : eventId;
  const parsed = Number(tsPart);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function isEventVisibleToSubscriber(
  event: NormalizedRealtimeEvent,
  userId: number,
  isAdmin: boolean
): boolean {
  return event.userId === null || isAdmin || event.userId === userId;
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

export function publishRealtimeEvent(event: RealtimePayload): NormalizedRealtimeEvent {
  const bus = getBus();
  const stats = getStatsState();
  const nowMs = Date.now();

  const normalized: NormalizedRealtimeEvent = {
    id: event.id || nextRealtimeEventId(),
    type: event.type,
    userId: event.userId ?? null,
    data: event.data ?? {},
    timestamp: event.timestamp || new Date(nowMs).toISOString(),
  };

  stats.totalEventsPublished += 1;
  appendToRecentEventsBuffer(normalized, nowMs);
  bus.emit(INTERNAL_CHANNEL, normalized);
  return normalized;
}

/**
 * Returns recent buffered events (within the last 30s) visible to this subscriber
 * that were emitted after `sinceId` (from EventSource `Last-Event-ID`) or `sinceMs`.
 * Prevents missed events during the 1-3s SSE reconnect gap.
 */
export function getRecentRealtimeEvents(
  userId: number,
  isAdmin: boolean,
  options?: {
    sinceId?: string | null;
    sinceMs?: number;
    maxAgeMs?: number;
  }
): NormalizedRealtimeEvent[] {
  const maxAgeMs = options?.maxAgeMs ?? RECENT_EVENT_TTL_MS;
  const buffer = pruneRecentEventsBuffer(Date.now(), maxAgeMs);
  if (buffer.length === 0) return [];

  const sinceId = options?.sinceId?.trim() || null;
  let startIndex = 0;
  let fallbackSinceMs = typeof options?.sinceMs === "number" ? options.sinceMs : null;

  if (sinceId) {
    const exactIdx = buffer.findIndex((entry) => entry.event.id === sinceId);
    if (exactIdx >= 0) {
      startIndex = exactIdx + 1;
      fallbackSinceMs = null;
    } else if (fallbackSinceMs === null) {
      // If sinceId was an ephemeral hello/heartbeat id or pruned, replay events emitted after its timestamp
      fallbackSinceMs = parseEventIdTimestamp(sinceId);
    }
  }

  const results: NormalizedRealtimeEvent[] = [];
  for (let i = startIndex; i < buffer.length; i += 1) {
    const entry = buffer[i];
    if (fallbackSinceMs !== null && entry.emittedAtMs <= fallbackSinceMs) {
      continue;
    }
    if (isEventVisibleToSubscriber(entry.event, userId, isAdmin)) {
      results.push(entry.event);
    }
  }
  return results;
}

export function subscribeRealtimeEvents(
  userId: number,
  isAdmin: boolean,
  listener: (event: NormalizedRealtimeEvent) => void
): () => void {
  const bus = getBus();
  const stats = getStatsState();

  const handler = (event: NormalizedRealtimeEvent) => {
    // Broadcast events (userId === null) go to all authenticated subscribers;
    // user-scoped events go to the target user and Placement Cell admins.
    if (isEventVisibleToSubscriber(event, userId, isAdmin)) {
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
  bufferedEvents: number;
  startedAt: string;
} {
  const stats = getStatsState();
  const bufferedEvents = pruneRecentEventsBuffer().length;
  return {
    activeSubscribers: stats.activeSubscribers,
    totalEventsPublished: stats.totalEventsPublished,
    bufferedEvents,
    startedAt: stats.startedAt,
  };
}
