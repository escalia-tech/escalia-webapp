import { PhoneIcon, SirenIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";

import type { RightsContact } from "../schemas/rights.schema";
import { telHref } from "../schemas/rights.schema";

/**
 * FR-TEN-06 BR-5, AC-5: "En cas d'urgence", the one list of emergency numbers. "Mes droits" and the repair
 * emergency screen both render this block from the same content file, so they never differ.
 */
export async function EmergencyContacts({ contacts }: { contacts: RightsContact[] }) {
  const [t, format] = await Promise.all([getTranslations("rights.emergency"), getFormatter()]);
  const urgent = contacts.filter((contact) => contact.group === "EMERGENCY");
  if (urgent.length === 0) return null;
  return (
    <section
      aria-labelledby="emergency-title"
      className="border-danger-foreground/30 bg-danger-surface text-danger-foreground rounded-xl border p-4"
    >
      <h2 id="emergency-title" className="flex items-center gap-2 text-lg font-semibold">
        <SirenIcon aria-hidden className="size-5" />
        {t("title")}
      </h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {urgent.map((contact) => (
          <li key={contact.id} className="bg-background text-foreground rounded-lg border p-3">
            <p className="font-medium">{contact.label}</p>
            {contact.instruction ? <p className="text-muted-foreground mt-1 text-sm">{contact.instruction}</p> : null}
            {contact.phone ? (
              <a
                href={telHref(contact.phone)}
                className="focus-visible:ring-ring mt-2 inline-flex min-h-11 items-center gap-2 rounded-md text-lg font-semibold underline-offset-4 hover:underline focus-visible:ring-2"
              >
                <PhoneIcon aria-hidden className="size-4" />
                {contact.phone}
              </a>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs">
        {t("verified", { date: format.dateTime(new Date(`${urgent[0]?.verifiedOn}T12:00:00`), "long") })}
      </p>
    </section>
  );
}
