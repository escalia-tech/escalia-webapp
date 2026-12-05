import { ExternalLinkIcon, PhoneIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import type { RightsContact } from "../schemas/rights.schema";
import { telHref } from "../schemas/rights.schema";

/** BR-1 topic 9 and BR-5: where to get help (TAL, Éducaloi, housing committees, legal aid), each with its source. */
export async function HelpContacts({ contacts }: { contacts: RightsContact[] }) {
  const t = await getTranslations("rights.help");
  const help = contacts.filter((contact) => contact.group === "HELP");
  if (help.length === 0) return null;
  return (
    <section aria-labelledby="help-title" className="space-y-3">
      <h2 id="help-title" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {help.map((contact) => (
          <li key={contact.id} className="rounded-lg border p-3 text-sm">
            <p className="font-medium">{contact.label}</p>
            {contact.instruction ? <p className="text-muted-foreground mt-1">{contact.instruction}</p> : null}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {contact.phone ? (
                <a href={telHref(contact.phone)} className="inline-flex min-h-8 items-center gap-1 underline">
                  <PhoneIcon aria-hidden className="size-3.5" />
                  {contact.phone}
                </a>
              ) : null}
              {contact.url ? (
                <a
                  href={contact.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-8 items-center gap-1 underline"
                >
                  {t("website")}
                  <ExternalLinkIcon aria-hidden className="size-3.5" />
                  <span className="sr-only">{t("newTab")}</span>
                </a>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
