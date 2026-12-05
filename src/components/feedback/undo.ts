import { toast } from "sonner";

/** How long the "Annuler" of a toast stays offered before the action is sent. */
export const UNDO_DELAY_MS = 5000;

/**
 * UX audit PR-3 (NN3 user control, Material 3 snackbar): shows `message` with "Annuler" and sends the action only
 * when the toast ends. "Annuler" drops it. Leaving the page sends it at once, so it is never lost.
 */
export function withUndo(message: string, undoLabel: string, commit: () => void, delay = UNDO_DELAY_MS): void {
  const flush = () => {
    clearTimeout(timer);
    window.removeEventListener("pagehide", flush);
    commit();
  };
  const timer = setTimeout(flush, delay);
  window.addEventListener("pagehide", flush);
  toast(message, {
    duration: delay,
    action: {
      label: undoLabel,
      onClick: () => {
        clearTimeout(timer);
        window.removeEventListener("pagehide", flush);
      },
    },
  });
}
