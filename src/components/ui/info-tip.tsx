"use client"

import { InfoIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useRef, useState } from "react"

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import type { HelpKey } from "@/lib/help-keys"

type InfoTipProps = {
  /** Key of the help text in the help.json catalogues (`terms.<area>.<term>`). Free text cannot be passed (FR-UI-01 BR-3). */
  help: HelpKey
  /** The label this bubble explains, already translated; used in the accessible name. */
  term: string
}

/**
 * The "i" next to a word (FR-UI-01): a button that opens a popover on tap, click, Enter or Space, and on hover with a
 * pointer. Escape or a click outside closes it and focus returns to the button.
 */
export function InfoTip({ help, term }: InfoTipProps) {
  const t = useTranslations("help")
  const [open, setOpen] = useState(false)
  const contentId = useId()
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
  }
  const hoverOpen = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse") return
    cancelClose()
    setOpen(true)
  }
  const hoverClose = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse") return
    cancelClose()
    closeTimer.current = setTimeout(() => setOpen(false), 150)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("moreInfo", { term })}
          aria-describedby={open ? contentId : undefined}
          onPointerEnter={hoverOpen}
          onPointerLeave={hoverClose}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full align-middle text-muted-foreground outline-hidden hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <InfoIcon aria-hidden="true" className="size-6" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        id={contentId}
        onPointerEnter={hoverOpen}
        onPointerLeave={hoverClose}
        className="w-72 text-sm leading-snug"
      >
        {t(`terms.${help}`)}
      </PopoverContent>
    </Popover>
  )
}
