"use client";

import { useId, useState, useTransition } from "react";

import { useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

import {
  type ApplicationOutcome,
  applicationProblem,
  EMAIL_MAX,
  NAME_MAX,
  PHONE_MAX,
  refusalMessage,
} from "../schemas/applications.schema";
import { startApplicationAction } from "../server/applications.actions";

/**
 * FR-APP-02 BR-11: on the public page of a listing, an applicant starts with a name and an email only; the link to the
 * file comes by email, so there is no account and no password.
 */
export function ApplyStart({ slug }: { slug: string }) {
  const t = useTranslations("applications.start");
  const problems = useTranslations("applications.problems");
  const locale = useLocale();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<ApplicationOutcome | undefined>(undefined);
  const sent = outcome !== undefined && outcome.status === "done";
  const key = outcome ? applicationProblem(outcome) : undefined;
  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {sent ? (
          <Callout tone="success" role="status">
            {t("sent")}
          </Callout>
        ) : (
          <div>
            <Button type="button" onClick={() => setOpen(true)}>
              {t("action")}
            </Button>
          </div>
        )}
        <p className="text-muted-foreground text-xs">{t("never")}</p>
      </CardContent>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("dialogTitle")}</DialogTitle>
            <DialogDescription>{t("dialogDescription")}</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-3"
            action={(data) =>
              start(async () => {
                const result = await startApplicationAction(slug, data);
                setOutcome(result);
                if (result.status === "done") setOpen(false);
              })
            }
          >
            {key && !sent ? (
              <Callout tone="danger" role="alert">
                {refusalMessage(outcome as ApplicationOutcome) ?? problems(key as never)}
              </Callout>
            ) : null}
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-name`}>{t("name")}</label>
              <Input id={`${id}-name`} name="name" autoComplete="name" maxLength={NAME_MAX} required />
            </div>
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-email`}>{t("email")}</label>
              <Input id={`${id}-email`} name="email" type="email" autoComplete="email" maxLength={EMAIL_MAX} required />
            </div>
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-phone`}>{t("phone")}</label>
              <Input id={`${id}-phone`} name="phone" type="tel" autoComplete="tel" maxLength={PHONE_MAX} />
            </div>
            <div className="grid gap-1 text-sm">
              <label htmlFor={`${id}-language`}>{t("language")}</label>
              <NativeSelect
                id={`${id}-language`}
                name="language"
                defaultValue={locale.startsWith("en") ? "en" : "fr"}
                className="w-full"
              >
                <option value="fr">{t("french")}</option>
                <option value="en">{t("english")}</option>
              </NativeSelect>
            </div>
            <p className="text-muted-foreground text-xs">{t("never")}</p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? t("sending") : t("submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
