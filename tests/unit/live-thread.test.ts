import { describe, expect, it, vi } from "vitest";

import { createLiveEvents, LIVE_EVENTS_URL, POLL_MILLIS } from "@/features/leases/lib/live-thread";

const LEASE = "0197a000-0000-7000-8000-000000000001";

function fakeSource() {
  const listeners = new Map<string, ((event: Event) => void)[]>();
  const source = {
    readyState: 0,
    close: vi.fn(),
    addEventListener: (name: string, listener: (event: Event) => void) => {
      listeners.set(name, [...(listeners.get(name) ?? []), listener]);
    },
    emit(name: string, data?: string) {
      for (const listener of listeners.get(name) ?? []) listener({ data } as MessageEvent);
    },
  };
  return source;
}

function fakeTimer() {
  let callback: (() => void) | undefined;
  const stop = vi.fn();
  const every = vi.fn((next: () => void, millis: number) => {
    expect(millis).toBe(POLL_MILLIS);
    callback = next;
    return stop;
  });
  return { every, stop, tick: () => callback?.() };
}

describe("shared live updates (FR-COM-01 BR-12)", () => {
  it("shares one EventSource between thread and unread subscribers and filters by subject", () => {
    const source = fakeSource();
    const open = vi.fn(() => source as unknown as EventSource);
    const stream = createLiveEvents({ open });
    const threadChanged = vi.fn();
    const otherThreadChanged = vi.fn();
    const unreadChanged = vi.fn();

    const offThread = stream.subscribe("thread", threadChanged, LEASE);
    const offOther = stream.subscribe("thread", otherThreadChanged, "other");
    const offUnread = stream.subscribe("unread", unreadChanged);

    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(LIVE_EVENTS_URL);
    source.emit("thread", JSON.stringify({ threadId: "other" }));
    expect(threadChanged).not.toHaveBeenCalled();
    expect(otherThreadChanged).toHaveBeenCalledOnce();
    source.emit("unread", JSON.stringify({ personId: LEASE, count: 1 }));
    expect(unreadChanged).toHaveBeenCalledOnce();

    offThread();
    offOther();
    expect(source.close).not.toHaveBeenCalled();
    offUnread();
    expect(source.close).toHaveBeenCalledOnce();
  });

  it("routes repair, ledger, and notification signals to the matching views on the shared stream", () => {
    const source = fakeSource();
    const open = vi.fn(() => source as unknown as EventSource);
    const stream = createLiveEvents({ open });
    const repairChanged = vi.fn();
    const otherRepairChanged = vi.fn();
    const ledgerChanged = vi.fn();
    const notificationChanged = vi.fn();
    const unsubscribers = [
      stream.subscribe("repair", repairChanged, "repair-1"),
      stream.subscribe("repair", otherRepairChanged, "repair-2"),
      stream.subscribe("ledger", ledgerChanged, LEASE),
      stream.subscribe("notification", notificationChanged, "notice-1"),
    ];

    source.emit("repair", JSON.stringify({ repairId: "repair-1" }));
    source.emit("ledger", JSON.stringify({ leaseId: LEASE }));
    source.emit("notification", JSON.stringify({ notificationId: "notice-1" }));
    expect(repairChanged).toHaveBeenCalledOnce();
    expect(otherRepairChanged).not.toHaveBeenCalled();
    expect(ledgerChanged).toHaveBeenCalledOnce();
    expect(notificationChanged).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledOnce();

    for (const unsubscribe of unsubscribers) unsubscribe();
  });

  it("polls all live views every 30 seconds after stream failure and stops when it recovers", () => {
    const source = fakeSource();
    const timer = fakeTimer();
    const stream = createLiveEvents({ open: () => source as unknown as EventSource, every: timer.every });
    const changed = vi.fn();
    const unsubscribe = stream.subscribe("repair", changed);

    source.readyState = 2;
    source.emit("error");
    source.emit("error");
    expect(timer.every).toHaveBeenCalledOnce();
    timer.tick();
    expect(changed).toHaveBeenCalledOnce();
    source.emit("ready");
    expect(timer.stop).toHaveBeenCalledOnce();
    unsubscribe();
  });

  it("starts polling if EventSource cannot be created", () => {
    const timer = fakeTimer();
    const stream = createLiveEvents({
      open: () => {
        throw new Error("no EventSource");
      },
      every: timer.every,
    });
    const changed = vi.fn();
    const unsubscribe = stream.subscribe("ledger", changed);
    expect(timer.every).toHaveBeenCalledOnce();
    timer.tick();
    expect(changed).toHaveBeenCalledOnce();
    unsubscribe();
    expect(timer.stop).toHaveBeenCalledOnce();
  });
});
