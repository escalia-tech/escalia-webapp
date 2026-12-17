import { ArrowRight, CircleCheck } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/format";

import type { RealFigures } from "../lib/dashboard-view";
import { todoItems } from "../lib/todo";

/**
 * "À faire": what needs the landlord, above the figures. Each row is one whole-row link to the screen where it is
 * handled; with nothing waiting the card says so, so an empty home never looks broken.
 */
export async function TodoCard({ real }: { real: RealFigures }) {
  const [t, locale] = await Promise.all([getTranslations("dashboard.todo"), getLocale()]);
  const items = todoItems(real);

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{items.length === 0 ? t("none") : t("description")}</CardDescription>
      </CardHeader>
      {items.length === 0 ? (
        <CardContent>
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <CircleCheck className="size-4" aria-hidden />
            {t("caughtUp")}
          </p>
        </CardContent>
      ) : (
        <CardContent>
          <ul className="divide-y rounded-lg border">
            {items.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className="hover:bg-muted/60 flex min-h-14 items-center justify-between gap-3 px-3 py-2 text-sm transition-colors"
                >
                  <span className="min-w-0">
                    {t(`items.${item.key}`, { count: item.count, amount: formatMoney(item.cents ?? 0, locale) ?? "" })}
                  </span>
                  {/* The name comes from the visible text, so speech input can say what it sees (WCAG 2.5.3). */}
                  <span className="sr-only"> — </span>
                  <span className="text-muted-foreground inline-flex shrink-0 items-center gap-1 text-xs">
                    {t("openDetails")}
                    <ArrowRight className="size-4" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}
