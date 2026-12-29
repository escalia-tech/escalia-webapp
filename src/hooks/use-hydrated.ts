import { useSyncExternalStore } from "react";

/** The store behind {@link useHydrated}: nothing to subscribe to, true in the browser, false on the server. */
export const hydration = {
  subscribe: () => () => undefined,
  client: () => true,
  server: () => false,
};

/**
 * False on the server and during hydration, true once React handles events: a control that is clicked before then
 * would lose the click, so it stays disabled until this is true.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore<boolean>(hydration.subscribe, hydration.client, hydration.server);
}
