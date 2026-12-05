"use client";

import { useEffect } from "react";

import { toast } from "sonner";

interface SuccessToastProps {
  message: string;
  /**
   * The result object that produced the message (a form state). A new object is a new save, so the same message is
   * shown again; without it, only a different message shows again.
   */
  of?: unknown;
}

/**
 * The one feedback pattern for a saved action (audit decision 4): a toast, announced politely by the toaster, that
 * goes away by itself. Errors stay inline next to the field or form they concern. Renders nothing in the page.
 */
export function SuccessToast({ message, of }: SuccessToastProps) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: `of` only exists to repeat the toast for a new result.
  useEffect(() => {
    toast.success(message);
  }, [message, of]);
  return null;
}
