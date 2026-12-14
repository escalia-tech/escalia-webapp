import { useTranslations } from "next-intl";

type InvitationAttributionProps = {
  landlordName?: string | null;
  city?: string | null;
};

/** Shows whichever invitation identity details the BFF has available. */
export function InvitationAttribution({ landlordName, city }: InvitationAttributionProps) {
  const t = useTranslations("leases");
  const landlord = landlordName?.trim();
  const location = city?.trim();

  if (landlord && location) {
    return <p className="text-muted-foreground text-sm">{t("accept.preview", { landlord, city: location })}</p>;
  }
  if (landlord) {
    return <p className="text-muted-foreground text-sm">{t("accept.previewLandlord", { landlord })}</p>;
  }
  if (location) {
    return <p className="text-muted-foreground text-sm">{t("accept.previewCity", { city: location })}</p>;
  }

  return null;
}
