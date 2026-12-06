"use client";

import { useId, useState, useTransition } from "react";

import { CalendarX } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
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
  EMAIL_MAX,
  groupByDay,
  NAME_MAX,
  PHONE_MAX,
  type PublicSlot,
  refusalMessage,
  type ShowingOutcome,
  showingProblem,
  TIME_ZONE,
  VISITORS,
} from "../schemas/showings.schema";
import { bookShowingAction, confirmShowingAction, resendShowingCodeAction } from "../server/showings.actions";

type Step = "details" | "code" | "done";

function Booking({ slug, slot, onClose }: { slug: string; slot: PublicSlot; onClose: () => void }) {
  const t = useTranslations("showings.public");
  const format = useFormatter();
  const id = useId();
  const [pending, start] = useTransition();
  const [step, setStep] = useState<Step>("details");
  const [bookingId, setBookingId] = useState("");
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<ShowingOutcome>();
  const [resent, setResent] = useState(false);
  const key = problem ? showingProblem(problem) : undefined;
  const when = format.dateTime(new Date(slot.start), { dateStyle: "full", timeStyle: "short", timeZone: TIME_ZONE });
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t(`step.${step}.title`)}</DialogTitle>
        <DialogDescription>
          {step === "details" ? when : t(`step.${step}.description`, { email, when })}
        </DialogDescription>
      </DialogHeader>
      {key ? (
        <Callout tone="danger" role="alert">
          {refusalMessage(problem as ShowingOutcome) ?? t(`problems.${key}` as never)}
        </Callout>
      ) : null}
      {step === "details" ? (
        <form
          className="grid gap-3"
          action={(data) =>
            start(async () => {
              const outcome = await bookShowingAction(slug, data);
              setProblem(outcome);
              if (outcome.status === "done" && outcome.bookingId) {
                setEmail(String(data.get("email") ?? ""));
                setBookingId(outcome.bookingId);
                setStep("code");
              }
            })
          }
        >
          <input type="hidden" name="slotStart" value={slot.start} />
          <div className="grid gap-1 text-sm">
            <label htmlFor={`${id}-name`}>{t("form.name")}</label>
            <Input id={`${id}-name`} name="name" autoComplete="name" maxLength={NAME_MAX} required />
          </div>
          <div className="grid gap-1 text-sm">
            <label htmlFor={`${id}-email`}>{t("form.email")}</label>
            <Input id={`${id}-email`} type="email" name="email" autoComplete="email" maxLength={EMAIL_MAX} required />
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="grid gap-1">
              <label htmlFor={`${id}-phone`}>{t("form.phone")}</label>
              <Input id={`${id}-phone`} type="tel" name="phone" autoComplete="tel" maxLength={PHONE_MAX} />
            </div>
            <div className="grid gap-1">
              <label htmlFor={`${id}-visitors`}>{t("form.visitors")}</label>
              <NativeSelect id={`${id}-visitors`} name="visitors" defaultValue="1" className="w-full">
                {VISITORS.map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <p className="text-muted-foreground text-xs">{t("form.privacy")}</p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button type="submit" pending={pending}>
              {t("form.submit")}
            </Button>
          </DialogFooter>
        </form>
      ) : null}
      {step === "code" ? (
        <form
          className="grid gap-3"
          action={(data) =>
            start(async () => {
              const outcome = await confirmShowingAction(bookingId, String(data.get("code") ?? "").trim());
              setProblem(outcome);
              if (outcome.status === "done") setStep("done");
            })
          }
        >
          <div className="grid gap-1 text-sm">
            <label htmlFor={`${id}-code`}>{t("code.label")}</label>
            <Input
              id={`${id}-code`}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              className="text-lg tracking-widest tabular-nums"
            />
            <span className="text-muted-foreground text-xs">{t("code.hint")}</span>
          </div>
          {resent ? <Callout role="status">{t("code.resent")}</Callout> : null}
          <Button
            type="button"
            variant="link"
            className="w-fit px-0"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const outcome = await resendShowingCodeAction(bookingId);
                setProblem(outcome);
                setResent(outcome.status === "done");
              })
            }
          >
            {t("code.resend")}
          </Button>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button type="submit" pending={pending}>
              {t("code.submit")}
            </Button>
          </DialogFooter>
        </form>
      ) : null}
      {step === "done" ? (
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t("close")}
          </Button>
        </DialogFooter>
      ) : null}
    </DialogContent>
  );
}

/**
 * FR-APP-07 on the public page: the free slots by day, then one dialog in three steps (who comes, the code of the
 * email, confirmation). The address comes only with the confirmation email.
 */
export function PublicShowings({ slug, slots }: { slug: string; slots: PublicSlot[] }) {
  const t = useTranslations("showings.public");
  const format = useFormatter();
  const locale = useLocale();
  const [chosen, setChosen] = useState<PublicSlot>();
  if (slots.length === 0) {
    return (
      <section className="grid gap-3 rounded-md border p-3" aria-labelledby={`${slug}-visits`}>
        <h2 id={`${slug}-visits`} className="text-lg font-semibold">
          {t("title")}
        </h2>
        <EmptyState icon={CalendarX} title={t("none")} className="border-0 py-6" />
      </section>
    );
  }
  return (
    <section className="grid gap-3 rounded-md border p-3" aria-labelledby={`${slug}-visits`}>
      <div>
        <h2 id={`${slug}-visits`} className="text-lg font-semibold">
          {t("title")}
        </h2>
        <p className="text-muted-foreground text-sm">{t("description")}</p>
      </div>
      {groupByDay(slots).map((group) => (
        <div key={group.day} className="grid gap-1">
          <h3 className="text-sm font-medium">
            {new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: TIME_ZONE }).format(
              new Date(group.slots[0]?.start ?? group.day),
            )}
          </h3>
          <ul className="flex flex-wrap gap-2">
            {group.slots.map((slot) => (
              <li key={slot.start}>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 tabular-nums"
                  onClick={() => setChosen(slot)}
                >
                  {format.dateTime(new Date(slot.start), { timeStyle: "short", timeZone: TIME_ZONE })}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <Dialog open={chosen !== undefined} onOpenChange={(open) => (open ? undefined : setChosen(undefined))}>
        {chosen ? <Booking key={chosen.start} slug={slug} slot={chosen} onClose={() => setChosen(undefined)} /> : null}
      </Dialog>
    </section>
  );
}
