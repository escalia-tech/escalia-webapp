"use client";

import { useId, useRef, useState } from "react";

import { InfoIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { type HelpKey, helpMessages } from "./help-key";

const HOVER_CLOSE_MS = 150;

/**
 * FR-UI-01 InfoTip: an "i" after a label that explains the term in one or two sentences. It is a button (BR-1): a
 * click, a tap, Enter or Space opens it, and so does a mouse hover; Escape or a click outside closes it and the focus
 * stays on the button, which the text describes while it is open (BR-2). It takes a glossary key only (BR-3).
 */
export function InfoTip({ id }: { id: HelpKey }) {
  const t = useTranslations("help");
  const messages = helpMessages(id);
  const describedBy = useId();
  const [open, setOpen] = useState(false);
  const hovering = useRef<boolean>(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const term = t(messages.term);

  const hoverIn = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(timer.current);
    hovering.current = true;
    setOpen(true);
  };
  const hoverOut = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse" || !hovering.current) return;
    timer.current = setTimeout(() => {
      hovering.current = false;
      setOpen(false);
    }, HOVER_CLOSE_MS);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        hovering.current = false;
        setOpen(next);
      }}
    >
      <PopoverTrigger
        type="button"
        aria-label={t("tip.open", { term })}
        aria-describedby={open ? describedBy : undefined}
        onPointerEnter={hoverIn}
        onPointerLeave={hoverOut}
        onClick={(event) => {
          // A click after a hover keeps the text open instead of toggling it shut.
          if (hovering.current) {
            event.preventDefault();
            hovering.current = false;
          }
        }}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring -my-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full align-middle focus-visible:ring-2 focus-visible:outline-none"
        data-testid="info-tip"
      >
        <InfoIcon aria-hidden className="size-6" />
      </PopoverTrigger>
      <PopoverContent
        id={describedBy}
        role="note"
        className="w-72 max-w-[calc(100vw-2rem)] text-sm"
        collisionPadding={8}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onPointerEnter={hoverIn}
        onPointerLeave={hoverOut}
      >
        {t(messages.text)}
      </PopoverContent>
    </Popover>
  );
}
