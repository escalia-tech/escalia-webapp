import { getTranslations } from "next-intl/server";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { type TenantHome as Home, type HomeFact, homeFacts } from "../schemas/tenant-home.schema";

function Facts({ title, facts, label }: { title: string; facts: HomeFact[]; label: (fact: HomeFact) => string }) {
  if (facts.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="grid gap-1 text-sm">
        {facts.map((fact) => (
          <li key={fact.key}>
            {label(fact)}
            {fact.note ? <span className="text-muted-foreground"> — {fact.note}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** FR-TEN-01 BR-13 "Mon logement": read only, first on the page, values as the lease holds them (BR-14). */
export async function TenantHome({ home }: { home: Home }) {
  const t = await getTranslations("leases.home");
  type Key = Parameters<typeof t>[0];
  const { dwelling, services } = homeFacts(home);
  const label = (fact: HomeFact) => {
    const text = t(fact.key as Key, fact.values);
    if (!fact.items) return text;
    const items = fact.items.map((item) => {
      const key = `item.${item}` as Key;
      return t.has(key) ? t(key) : item;
    });
    return t("list", { label: text, items: items.join(", ") });
  };
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <address className="text-sm not-italic">
          <div className="font-medium">{home.unitLabel}</div>
          <div>{home.street}</div>
          <div>
            {home.city} {home.postalCode}
          </div>
        </address>
        <Facts title={t("dwelling")} facts={dwelling} label={label} />
        <Facts title={t("services")} facts={services} label={label} />
        {dwelling.length === 0 && services.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("empty")}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
