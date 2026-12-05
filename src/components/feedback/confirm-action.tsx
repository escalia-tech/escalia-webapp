"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type ConfirmActionProps = {
  /** The button that opens the confirmation; it does nothing by itself. */
  trigger: ReactNode;
  /** A question that names the object: "Annuler le bail du 4B ?" */
  title: string;
  /** What will happen, and whether it can be undone. */
  description: ReactNode;
  /** The verb of the action: "Annuler le bail", never "OK". */
  confirmLabel: string;
  /** Red when the action destroys or ends something. */
  destructive?: boolean;
  onConfirm: () => void;
};

/**
 * UX audit PR-3: a destructive or high-impact action asks first (NN3, NN5, Apple HIG, Material 3). The dialog names
 * the object and the consequence, the confirm button repeats the verb, and "Annuler" gets the focus so Enter never
 * confirms by accident.
 */
export function ConfirmAction({
  trigger,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
}: ConfirmActionProps) {
  const t = useTranslations("common.confirm");
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="grid gap-2">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus>{t("keep")}</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? "destructive" : "default"} onClick={onConfirm}>
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
