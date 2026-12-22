/** FR-COM-01 BR-12: one authenticated stream is shared by all live views in this browser tab. */
export const LIVE_EVENTS_URL = "/api/bff/events";
/** When the stream is unavailable, subscribed views re-fetch every 30 seconds. */
export const POLL_MILLIS = 30_000;

const CLOSED = 2;
const TYPES = ["thread", "unread", "repair", "ledger", "notification"] as const;
export type LiveEventType = (typeof TYPES)[number];
type Source = Pick<EventSource, "addEventListener" | "close" | "readyState">;
type Listener = { type: LiveEventType; id?: string; onChange: () => void };

export type LiveEventsOptions = {
  open?: (url: string) => Source;
  every?: (callback: () => void, millis: number) => () => void;
};

function payloadId(type: LiveEventType, data: unknown): string | undefined {
  if (typeof data !== "string") return undefined;
  try {
    const parsed: unknown = JSON.parse(data);
    if (typeof parsed !== "object" || parsed === null) return undefined;
    const fields: Record<LiveEventType, string> = {
      thread: "threadId",
      unread: "count",
      repair: "repairId",
      ledger: "leaseId",
      notification: "notificationId",
    };
    const value = (parsed as Record<string, unknown>)[fields[type]];
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

const defaultEvery = (callback: () => void, millis: number) => {
  const timer = setInterval(callback, millis);
  return () => clearInterval(timer);
};

/** Testable stream manager; production creates one manager per browser module instance. */
export function createLiveEvents({
  open = (url) => new EventSource(url),
  every = defaultEvery,
}: LiveEventsOptions = {}) {
  let source: Source | undefined;
  let stopPolling: (() => void) | undefined;
  const listeners = new Set<Listener>();
  const notify = (type: LiveEventType, data?: unknown) => {
    const id = payloadId(type, data);
    for (const listener of listeners) {
      if (listener.type === type && (listener.id === undefined || listener.id === id)) listener.onChange();
    }
  };
  const poll = () => {
    stopPolling ??= every(() => {
      for (const listener of listeners) listener.onChange();
    }, POLL_MILLIS);
  };
  const stop = () => {
    source?.close();
    source = undefined;
    stopPolling?.();
    stopPolling = undefined;
  };
  const start = () => {
    try {
      source = open(LIVE_EVENTS_URL);
    } catch {
      poll();
      return;
    }
    source.addEventListener("ready", () => {
      stopPolling?.();
      stopPolling = undefined;
    });
    for (const type of TYPES) {
      source.addEventListener(type, (event) => notify(type, (event as MessageEvent).data));
    }
    source.addEventListener("error", () => {
      if (source?.readyState === CLOSED) poll();
    });
  };

  return {
    subscribe(type: LiveEventType, onChange: () => void, id?: string) {
      const listener: Listener = { type, onChange, ...(id === undefined ? {} : { id }) };
      listeners.add(listener);
      if (!source) start();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
    listenerCount: () => listeners.size,
  };
}

const liveEvents = createLiveEvents();

/** Re-fetches the lease thread. The legacy thread also matches its lease id during migration. */
export function subscribeLiveThread(
  { leaseId, onChange }: { leaseId: string; onChange: () => void },
  options?: LiveEventsOptions,
): () => void {
  // The injectable path is for unit tests. Production always uses the shared tab-level manager.
  return options
    ? createLiveEvents(options).subscribe("thread", onChange, leaseId)
    : liveEvents.subscribe("thread", onChange, leaseId);
}

export function subscribeLiveEvent(type: LiveEventType, onChange: () => void, id?: string): () => void {
  return liveEvents.subscribe(type, onChange, id);
}
