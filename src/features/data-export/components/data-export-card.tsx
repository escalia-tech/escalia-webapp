"use client";

import { useEffect, useState, useTransition } from "react";

import { DownloadIcon, FileArchiveIcon, Loader2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useRouter } from "@/i18n/navigation";
import { formatPropertyInstant } from "@/lib/dates";

import {
  type DataExport,
  type DataExportOutcome,
  type DataExports,
  formatSize,
  isDownloadable,
  isWorking,
} from "../schemas/data-export.schema";
import { requestDataExportAction } from "../server/data-export.actions";

const ZONE = "America/Toronto";
const REFRESH_MS = 10_000;

function StateBadge({ item, now }: { item: DataExport; now: Date }) {
  const t = useTranslations("settings.privacy.dataExport.states");
  if (item.state === "DONE" && !isDownloadable(item, now)) return <Badge variant="outline">{t("EXPIRED")}</Badge>;
  if (item.state === "DONE") return <Badge>{t("DONE")}</Badge>;
  if (item.state === "FAILED") return <Badge variant="destructive">{t("FAILED")}</Badge>;
  if (item.state === "EXPIRED") return <Badge variant="outline">{t("EXPIRED")}</Badge>;
  return (
    <Badge variant="secondary" className="gap-1">
      <Loader2Icon aria-hidden className="size-3 animate-spin" />
      {t("WORKING")}
    </Badge>
  );
}

function Row({ item, now }: { item: DataExport; now: Date }) {
  const t = useTranslations("settings.privacy.dataExport");
  const locale = useLocale();
  const ready = isDownloadable(item, now);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="grid gap-1 text-sm">
        <div className="flex items-center gap-2">
          <span className="font-medium">
            {t("requestedOn", { when: formatPropertyInstant(item.requestedAt, locale, ZONE) })}
          </span>
          <StateBadge item={item} now={now} />
        </div>
        {ready && item.expiresAt ? (
          <span className="text-muted-foreground">
            {t("availableUntil", { when: formatPropertyInstant(item.expiresAt, locale, ZONE) })}
            {item.sizeBytes ? ` · ${formatSize(item.sizeBytes, locale)}` : null}
          </span>
        ) : null}
        {item.state === "FAILED" ? <span className="text-muted-foreground">{t("failedHint")}</span> : null}
      </div>
      {ready ? (
        <Button asChild size="sm">
          <a href={`/api/bff/data-export/file?id=${item.id}`} download>
            <DownloadIcon aria-hidden />
            {t("download")}
          </a>
        </Button>
      ) : null}
    </li>
  );
}

/** FR-TEN-07 BR-5: "Télécharger mes données", a copy of everything Escalia holds about the signed-in person. */
export function DataExportCard({ exports }: { exports: DataExports }) {
  const t = useTranslations("settings.privacy.dataExport");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<DataExportOutcome | undefined>(undefined);
  const now = new Date();
  const working = isWorking(exports);
  const nextAllowed =
    exports.nextAllowedAt && new Date(exports.nextAllowedAt).getTime() > now.getTime() ? exports.nextAllowedAt : null;

  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [working, router]);

  const ask = () =>
    start(async () => {
      setOutcome(await requestDataExportAction());
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileArchiveIcon aria-hidden className="size-5" />
          {t("title")}
        </CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
          <li>{t("contents")}</li>
          <li>{t("howItWorks")}</li>
          <li>{t("onlyYou")}</li>
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={ask} disabled={pending || working || nextAllowed !== null}>
            {pending ? <Loader2Icon aria-hidden className="animate-spin" /> : null}
            {t("request")}
          </Button>
          {nextAllowed ? (
            <span className="text-muted-foreground text-sm">
              {t("nextAllowed", { when: formatPropertyInstant(nextAllowed, locale, ZONE) })}
            </span>
          ) : null}
          {working ? <span className="text-muted-foreground text-sm">{t("working")}</span> : null}
        </div>
        {outcome?.status === "refused" ? (
          <Callout tone="danger" role="alert">
            {outcome.message ?? t("refused")}
          </Callout>
        ) : null}
        {exports.items.length > 0 ? (
          <section aria-labelledby="data-export-history" className="space-y-1">
            <h2 id="data-export-history" className="text-sm font-semibold">
              {t("history")}
            </h2>
            <ul className="divide-y">
              {exports.items.map((item) => (
                <Row key={item.id} item={item} now={now} />
              ))}
            </ul>
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}
