import { getLocale, getTranslations } from "next-intl/server";

import { Callout } from "@/components/feedback/callout";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { formatCalendarDate } from "@/lib/dates";
import { groupBy } from "@/lib/utils";
import { redirectIfUnauthenticated } from "@/server/auth/sign-in-redirect";

import { monthOf } from "../schemas/preventive.schema";
import { fetchMaintenanceCalendar } from "../server/preventive.service";

/**
 * The preventive maintenance of every building on the Maintenance page (FR-MNT-06 section 7, BR-4): what is due or
 * overdue first ("Aujourd'hui · À faire"), then month by month, each linking to its building.
 */
export async function MaintenanceCalendarSection() {
  const [t, locale] = await Promise.all([getTranslations("repairs.preventive"), getLocale()]);
  try {
    const calendar = await fetchMaintenanceCalendar(locale);
    const groups = groupBy(calendar.items, (item) =>
      item.occurrence.dueOn <= calendar.today ? "today" : monthOf(item.occurrence.dueOn),
    );
    return (
      <section aria-labelledby="maintenance-calendar-title" className="grid gap-3">
        <h2 id="maintenance-calendar-title" className="text-lg font-semibold">
          {t("title")}
        </h2>
        {calendar.items.length === 0 ? <p className="text-muted-foreground text-sm">{t("calendarEmpty")}</p> : null}
        {[...groups.entries()].map(([month, items]) => (
          <div key={month} className="grid gap-2">
            <h3 className="text-sm font-medium">
              {month === "today"
                ? t("today")
                : new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(
                    new Date(`${month}-15T00:00:00Z`),
                  )}
            </h3>
            <ul className="grid gap-1">
              {items.map((item) => (
                <li key={item.occurrence.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <Link className="font-medium underline" href={`/buildings/${item.buildingId}#maintenance`}>
                    {item.title ??
                      (item.templateCode
                        ? t(`templates.${item.templateCode}` as Parameters<typeof t>[0])
                        : t("openBuilding"))}
                  </Link>
                  <span className="text-muted-foreground">
                    {item.buildingName} · {t("due", { date: formatCalendarDate(item.occurrence.dueOn, locale) })}
                  </span>
                  {item.occurrence.overdue ? <Badge variant="secondary">{t("todo")}</Badge> : null}
                  {item.occurrence.state === "SCHEDULED" ? <Badge variant="outline">{t("scheduled")}</Badge> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    );
  } catch (error) {
    redirectIfUnauthenticated(error, locale, "/maintenance");
    return <Callout tone="warning">{t("unavailable")}</Callout>;
  }
}
