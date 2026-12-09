"use client";

import { useEffect, useRef, useState } from "react";

import { useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Link, useRouter } from "@/i18n/navigation";

import { openApplicationAction } from "../server/applications.actions";

/**
 * The first visit through the email link (FR-APP-02 BR-11): the address is verified, the token moves into an httpOnly
 * cookie, and the page reloads without the token in its address.
 */
export function OpenApplication({
  slug,
  applicationId,
  token,
}: {
  slug: string;
  applicationId: string;
  token: string;
}) {
  const t = useTranslations("applications.open");
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const once = useRef<boolean>(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    void openApplicationAction(applicationId, token).then((outcome) => {
      if (outcome.status === "done") {
        router.replace(`/l/${slug}/apply/${applicationId}` as `/${string}`);
      } else {
        setFailed(true);
      }
    });
  }, [applicationId, token, slug, router]);
  if (failed) {
    return (
      <div className="grid gap-3">
        <Callout tone="danger" role="alert">
          {t("failed")}
        </Callout>
        <Link href={`/l/${slug}` as `/${string}`} className="underline">
          {t("back")}
        </Link>
      </div>
    );
  }
  return (
    <p role="status" className="text-muted-foreground text-sm">
      {t("checking")}
    </p>
  );
}
