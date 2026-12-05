"use client";

import { cloneElement, type ReactElement, type ReactNode, useId } from "react";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

interface ControlProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

interface FormFieldProps {
  label: ReactNode;
  /** One native control (input, select, textarea); it gets the id and the aria wiring. */
  children: ReactElement<ControlProps>;
  hint?: string;
  error?: string;
  /** Marks the field "(facultatif)"; required fields carry no marker, as most fields are required. */
  optional?: boolean;
  className?: string;
}

/**
 * Label, hint, optional marker and error for one control (UX audit PR-4, WCAG 1.3.1, 3.3.1, 3.3.2): the hint and the
 * error are tied to the control with `aria-describedby`, and an error sets `aria-invalid`.
 */
export function FormField({ label, children, hint, error, optional, className }: FormFieldProps) {
  const t = useTranslations("common.form");
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("grid gap-1 text-sm", className)} data-invalid={error ? true : undefined}>
      <label htmlFor={id} className="font-medium">
        {label}
        {optional ? <span className="text-muted-foreground font-normal"> ({t("optional")})</span> : null}
      </label>
      {cloneElement(children, {
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
      })}
      {hint ? (
        <p id={hintId} className="text-muted-foreground text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-destructive text-xs font-medium">
          {error}
        </p>
      ) : null}
    </div>
  );
}
