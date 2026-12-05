import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { StatusScreen } from "@/components/feedback/status-screen";
import { Button } from "@/components/ui/button";
import { homePath, navAudience } from "@/config/navigation";
import { Link } from "@/i18n/navigation";
import { fetchShellRoles } from "@/server/auth/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("feedback.status.forbidden");
  return { title: t("title") };
}

export default async function ForbiddenPage() {
  const [t, tCommon] = await Promise.all([
    getTranslations("feedback.status.forbidden"),
    getTranslations("common.actions"),
  ]);
  // A lease party's home is "Mes baux", not the landlord dashboard (the menu follows the same rule).
  const locale = await getLocale();
  const home = homePath(navAudience(await fetchShellRoles(locale)));
  return (
    <StatusScreen
      code={t("code")}
      title={t("title")}
      description={t("description")}
      actions={
        <Button asChild>
          <Link href={home}>{tCommon("backToDashboard")}</Link>
        </Button>
      }
    />
  );
}
