"use client";

import { type ReactNode, useEffect, useRef } from "react";

import { Callout } from "@/components/feedback/callout";

/**
 * Why a form was refused (UX audit PR-4): announced at once and given focus, so keyboard and screen-reader users land
 * on it. `of` is the form state: a new refusal moves focus here again even with the same text.
 */
export function FormAlert({ children, of }: { children: ReactNode; of?: unknown }) {
  const ref = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `of` only exists to focus again for a new refusal.
  useEffect(() => {
    ref.current?.focus();
  }, [of]);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="focus-visible:ring-ring rounded-lg outline-none focus-visible:ring-2"
    >
      <Callout tone="danger">{children}</Callout>
    </div>
  );
}
