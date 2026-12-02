"use client";

import { useActionState, useId, useState } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";

import { uploadImportAction } from "../server/imports.actions";
import type { UploadOutcome } from "../server/imports.service";

/** Picks a CSV, Excel or TAL lease PDF file; the core reads it, and the page of the import opens on the columns. */
export function UploadForm() {
  const t = useTranslations("imports");
  const router = useRouter();
  const hint = useId();
  const [reviewed, setReviewed] = useState(false);
  const [state, action, pending] = useActionState<UploadOutcome | undefined, FormData>(async (previous, form) => {
    try {
      const outcome = await uploadImportAction(previous, form);
      if (outcome.status === "done" && outcome.job) router.push(`/imports/${outcome.job.id}`);
      return outcome;
    } catch {
      return { status: "unknown" };
    }
  }, undefined);
  return (
    <form action={action} onSubmit={() => setReviewed(false)} className="grid gap-3">
      <label className="grid gap-1 text-sm">
        {t("upload.label")}
        <input
          name="file"
          aria-describedby={hint}
          type="file"
          accept=".csv,.xlsx,.pdf,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          required
          className="border-input bg-background rounded-md border p-2 text-sm"
        />
      </label>
      <p id={hint} className="text-muted-foreground text-xs">
        {t("upload.hint")}
      </p>
      {state?.status === "invalid" ? <Callout tone="danger">{t(`invalid.${state.reason}`)}</Callout> : null}
      {state?.status === "refused" ? (
        <Callout tone="danger">
          {state.reason ? t(`refusals.${state.reason}`) : (state.message ?? t("refused"))}
        </Callout>
      ) : null}
      <p role="status" className="text-muted-foreground text-sm">
        {pending ? t("upload.reading") : null}
      </p>
      {state?.status === "unknown" ? (
        <Callout tone="warning">
          {t("upload.unknown")}{" "}
          <Button
            type="button"
            variant="link"
            onClick={() => {
              router.refresh();
              const history = document.getElementById("import-history");
              history?.focus();
              setReviewed(true);
            }}
          >
            {t("upload.review")}
          </Button>
        </Callout>
      ) : null}
      <div>
        <Button type="submit" disabled={pending || (state?.status === "unknown" && !reviewed)}>
          {t("upload.submit")}
        </Button>
      </div>
    </form>
  );
}
