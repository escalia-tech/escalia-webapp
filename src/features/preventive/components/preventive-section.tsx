import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { formatCalendarDate } from "@/lib/dates";
import { groupBy } from "@/lib/utils";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";

import { monthOf, type Task } from "../schemas/preventive.schema";
import { fetchBuildingMaintenance } from "../server/preventive.service";
import {
  CompleteForm,
  CustomTaskForm,
  EquipmentForm,
  RecommendedForm,
  ScheduleForm,
  SkipForm,
} from "./preventive-forms";

/**
 * "Entretien préventif" on a building's overview (FR-MNT-06): what is due, with "Planifier", "Marquer comme fait" and
 * "Sauter" on each occurrence, the equipment log, the recommended set and the history.
 */
export async function PreventiveSection({
  buildingId,
  units,
}: {
  buildingId: string;
  units: { id: string; label: string }[];
}) {
  const [t, locale] = await Promise.all([getTranslations("repairs.preventive"), getLocale()]);
  const day = (iso: string) => formatCalendarDate(iso, locale);
  try {
    const page = await fetchBuildingMaintenance(buildingId, locale);
    const tasks = new Map(page.tasks.map((task) => [task.id, task]));
    const dueNow = page.open.filter((occurrence) => occurrence.dueOn <= page.today).length;
    const name = (task: Task | undefined) =>
      task?.title ?? (task?.templateCode ? t(`templates.${task.templateCode}` as Parameters<typeof t>[0]) : t("todo"));
    const months = groupBy(page.open, (occurrence) =>
      occurrence.dueOn <= page.today ? "today" : monthOf(occurrence.dueOn),
    );
    return (
      <section id="maintenance" aria-labelledby="preventive-title" className="grid gap-4 rounded-lg border p-4">
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="preventive-title" className="text-lg font-semibold">
              {t("title")}
            </h2>
            <Badge variant={dueNow > 0 ? "destructive" : "secondary"}>{t("dueCount", { count: dueNow })}</Badge>
          </div>
          <p className="text-muted-foreground text-sm">{t("description")}</p>
        </div>
        {page.open.length === 0 ? <Callout tone="info">{t("empty")}</Callout> : null}
        {[...months.entries()].map(([month, occurrences]) => (
          <div key={month} className="grid gap-2">
            <h3 className="text-sm font-medium">
              {month === "today"
                ? t("today")
                : new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(
                    new Date(`${month}-15T00:00:00Z`),
                  )}
            </h3>
            <ul className="grid gap-2">
              {occurrences.map((occurrence) => {
                const task = tasks.get(occurrence.taskId);
                return (
                  <li key={occurrence.id} className="grid gap-2 rounded-md border p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{name(task)}</span>
                      <span className="text-muted-foreground text-sm">{t("due", { date: day(occurrence.dueOn) })}</span>
                      {occurrence.overdue ? <Badge variant="secondary">{t("todo")}</Badge> : null}
                      {occurrence.state === "SCHEDULED" ? <Badge variant="outline">{t("scheduled")}</Badge> : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <details className="w-full">
                        <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
                          {t("schedule.summary")}
                        </summary>
                        <ScheduleForm
                          occurrenceId={occurrence.id}
                          buildingId={buildingId}
                          dueOn={[occurrence.dueOn, page.today].sort().at(-1) ?? page.today}
                          entersUnits={task?.requiresUnitEntry ?? false}
                        />
                      </details>
                      <details className="w-full">
                        <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
                          {t("complete.summary")}
                        </summary>
                        <CompleteForm occurrenceId={occurrence.id} today={page.today} />
                      </details>
                      <SkipForm occurrenceId={occurrence.id} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <details className="rounded-md border p-3">
          <summary className="min-h-11 cursor-pointer content-center font-medium">{t("recommended.summary")}</summary>
          <Callout tone="info">{t("bylawNote")}</Callout>
          <RecommendedForm buildingId={buildingId} templates={page.templates} />
        </details>
        <details className="rounded-md border p-3">
          <summary className="min-h-11 cursor-pointer content-center font-medium">{t("custom.summary")}</summary>
          <CustomTaskForm buildingId={buildingId} today={page.today} />
        </details>
        <details className="rounded-md border p-3" data-testid="maintenance-equipment">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-medium">
            <span>{t("equipment.title")}</span>
            <Badge variant="secondary" aria-label={t("equipment.count", { count: page.equipment.length })}>
              {page.equipment.length}
            </Badge>
          </summary>
          <div className="grid gap-3 pt-3">
            {page.equipment.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("equipment.empty")}</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {page.equipment.map((equipment) => (
                  <li key={equipment.id} className="grid gap-1 rounded-md border p-3 text-sm">
                    <span className="font-medium">
                      {t(`equipment.types.${equipment.type}`)}
                      {(equipment.unitLabel ?? equipment.commonAreaLabel)
                        ? ` · ${equipment.unitLabel ?? equipment.commonAreaLabel}`
                        : ""}
                    </span>
                    <span className="text-muted-foreground">
                      {[
                        [equipment.brand, equipment.model].filter(Boolean).join(" "),
                        equipment.installedOn
                          ? t("equipment.installed", { year: Number(equipment.installedOn.slice(0, 4)) })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {equipment.endOfLifeSoon && equipment.endOfLifeYear ? (
                      <Badge variant="secondary">{t("equipment.endOfLife", { year: equipment.endOfLifeYear })}</Badge>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <h3 className="font-medium">{t("equipment.summary")}</h3>
            <EquipmentForm buildingId={buildingId} today={page.today} units={units} />
          </div>
        </details>
        {page.history.length > 0 ? (
          <details className="rounded-md border p-3" data-testid="maintenance-history">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-medium">
              <span>{t("history.title")}</span>
              <Badge variant="secondary" aria-label={t("history.count", { count: page.history.length })}>
                {page.history.length}
              </Badge>
            </summary>
            <ul className="grid gap-1 text-sm">
              {page.history.map((occurrence) => (
                <li key={occurrence.id}>
                  <span className="font-medium">{name(tasks.get(occurrence.taskId))}</span>
                  {" · "}
                  {occurrence.state === "DONE"
                    ? t("history.DONE", { date: day(occurrence.doneOn ?? occurrence.dueOn) })
                    : t("history.SKIPPED", { date: day(occurrence.dueOn) })}
                  {occurrence.doneBy ? ` ${t("history.by", { name: occurrence.doneBy })}` : ""}
                  {occurrence.note ? <span className="text-muted-foreground block">{occurrence.note}</span> : null}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, `/buildings/${buildingId}`);
    return <Callout tone="warning">{t("unavailable")}</Callout>;
  }
}
