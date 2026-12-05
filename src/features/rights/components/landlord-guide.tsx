import { ChevronRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

import type { RightsGuide } from "../schemas/rights.schema";

/**
 * FR-TEN-06 section 14, decision 2: the landlord's side of the guide, inside "Règles en vigueur" (FR-JUR-01 §7)
 * rather than in a menu of its own. Each topic opens the public article.
 */
export async function LandlordGuide({ guide }: { guide: RightsGuide | undefined }) {
  const t = await getTranslations("rights.landlordGuide");
  return (
    <Card aria-labelledby="landlord-guide-title">
      <CardHeader>
        <CardTitle id="landlord-guide-title">{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
        <CardAction>
          <Link href={"/droits?audience=LANDLORD" as `/${string}`} className="text-sm underline underline-offset-4">
            {t("all")}
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        {guide ? (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {guide.articles.map((article) => (
              <li key={article.id}>
                <Link
                  href={`/droits/${article.id}` as `/${string}`}
                  className="hover:bg-muted/50 focus-visible:ring-ring flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm font-medium focus-visible:ring-2"
                >
                  {article.title}
                  <ChevronRightIcon aria-hidden className="text-muted-foreground size-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">{t("unavailable")}</p>
        )}
      </CardContent>
    </Card>
  );
}
