import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.fn();
vi.mock("sonner", () => ({ toast: (...args: unknown[]) => toast(...args) }));

import { UNDO_DELAY_MS, withUndo } from "@/components/feedback/undo";

type Options = { action: { onClick: () => void } };

describe("an action that can be undone for a few seconds (UX audit PR-3)", () => {
  const listeners = new Map<string, () => void>();
  beforeEach(() => {
    vi.useFakeTimers();
    toast.mockClear();
    listeners.clear();
    vi.stubGlobal("window", {
      addEventListener: (name: string, listener: () => void) => listeners.set(name, listener),
      removeEventListener: (name: string) => listeners.delete(name),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("sends the action when the toast ends", () => {
    const commit = vi.fn();
    withUndo("Message retiré", "Annuler", commit);
    expect(toast).toHaveBeenCalledWith("Message retiré", expect.objectContaining({ duration: UNDO_DELAY_MS }));
    vi.advanceTimersByTime(UNDO_DELAY_MS - 1);
    expect(commit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(listeners.has("pagehide")).toBe(false);
  });

  it("drops the action on Annuler", () => {
    const commit = vi.fn();
    withUndo("Message retiré", "Annuler", commit, 1000);
    const [, options] = toast.mock.calls[0] as [string, Options];
    options.action.onClick();
    vi.advanceTimersByTime(2000);
    expect(commit).not.toHaveBeenCalled();
    expect(listeners.has("pagehide")).toBe(false);
  });

  it("sends the action at once when the page is left", () => {
    const commit = vi.fn();
    withUndo("Message retiré", "Annuler", commit);
    listeners.get("pagehide")?.();
    vi.advanceTimersByTime(UNDO_DELAY_MS);
    expect(commit).toHaveBeenCalledTimes(1);
  });
});
