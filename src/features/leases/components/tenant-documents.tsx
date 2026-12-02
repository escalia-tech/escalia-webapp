import { getFormatter, getTranslations } from "next-intl/server";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import type { TenantDocument } from "../schemas/bylaws.schema";
import { DocumentLinkButton } from "./document-link-button";

/** FR-DOC-01 BR-12: the documents of the lease shared with this party, newest first, read-only. */
export async function TenantDocuments({ leaseId, documents }: { leaseId: string; documents: TenantDocument[] }) {
  const [t, format] = await Promise.all([getTranslations("leases"), getFormatter()]);
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>{t("documents.title")}</CardTitle>
        <CardDescription>{t("documents.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {documents.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("documents.empty")}</p>
        ) : (
          <ul className="grid gap-3 text-sm">
            {documents.map((document) => (
              <li key={document.id} className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium">{document.title}</div>
                  <div className="text-muted-foreground text-xs">
                    {format.dateTime(new Date(document.createdAt), { dateStyle: "medium" })}
                  </div>
                </div>
                {document.contentDestroyed ? (
                  <span className="text-muted-foreground text-xs">{t("documents.destroyed")}</span>
                ) : (
                  <DocumentLinkButton leaseId={leaseId} documentId={document.id} label={t("documents.open")} />
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
