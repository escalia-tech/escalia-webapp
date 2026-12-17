import { useTranslations } from "next-intl";

import { StatusScreen } from "@/components/feedback/status-screen";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * Localised 404. Used for unknown routes and `notFound()` calls (e.g. unknown building id). It renders under the locale
 * layout, outside the app and auth shells, so it brings its own main landmark: a `notFound()` thrown after the app shell
 * has streamed replaces that shell, and the page must still have one main region.
 */
export default function LocaleNotFound() {
  const t = useTranslations("feedback.status.notFound");
  const tCommon = useTranslations("common.actions");

  return (
    <main id="main-content" tabIndex={-1}>
      <StatusScreen
        code={t("code")}
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild>
            <Link href="/dashboard">{tCommon("backToDashboard")}</Link>
          </Button>
        }
      />
    </main>
  );
}
