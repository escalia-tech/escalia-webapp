"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import type { ArrearsCase } from "../schemas/arrears.schema";
import { PauseDialog } from "./arrears-cases";

export function TodayPauseButton({ arrears }: { arrears: ArrearsCase }) {
  const t = useTranslations("payments.arrears");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t("pause")}
      </Button>
      <PauseDialog
        arrears={open ? arrears : undefined}
        onClose={() => setOpen(false)}
        onDone={(message) => {
          setOpen(false);
          toast.success(message);
        }}
      />
    </>
  );
}
