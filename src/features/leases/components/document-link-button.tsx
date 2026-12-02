"use client";

import { useState, useTransition } from "react";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import { tenantDocumentLinkAction } from "../server/bylaws.actions";

/** Opens a five-minute link to a document of the party's lease (FR-DOC-01 BR-6). */
export function DocumentLinkButton({
  leaseId,
  documentId,
  label,
}: {
  leaseId: string;
  documentId: string;
  label: string;
}) {
  const t = useTranslations("leases");
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const outcome = await tenantDocumentLinkAction(leaseId, documentId);
            if (outcome.status === "link") {
              setFailed(false);
              window.open(outcome.url, "_blank", "noopener,noreferrer");
            } else {
              setFailed(true);
            }
          })
        }
      >
        {label}
      </Button>
      {failed ? (
        <span role="alert" className="text-destructive text-xs">
          {t("documents.unavailable")}
        </span>
      ) : null}
    </span>
  );
}
