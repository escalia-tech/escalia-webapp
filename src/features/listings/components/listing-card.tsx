"use client";

import { useId, useRef, useState, useTransition } from "react";

import { useFormatter, useTranslations } from "next-intl";

import { Callout } from "@/components/feedback/callout";
import { RuleChip } from "@/components/legal/rule-chip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import {
  ALT_MAX,
  CRITERIA,
  DESCRIPTION_MAX,
  type Listing,
  type ListingOutcome,
  listingProblem,
  refusalMessage,
  rentField,
  TITLE_MAX,
} from "../schemas/listings.schema";
import {
  addPhotoAction,
  closeListingAction,
  createListingAction,
  pauseListingAction,
  publishListingAction,
  removePhotoAction,
  updateListingAction,
} from "../server/listings.actions";
import { PublicListingLink } from "./public-listing-link";

function Photos({ listing, onOutcome }: { listing: Listing; onOutcome: (outcome: ListingOutcome) => void }) {
  const t = useTranslations("listings");
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const locked = listing.state === "CLOSED";
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-medium">{t("photos.title", { count: listing.photos.length })}</h3>
      <ul className="grid gap-1 text-sm">
        {listing.photos.map((photo) => (
          <li key={photo.id} className="flex items-center justify-between gap-2">
            <span>
              {photo.position}. {photo.altTextFr}
            </span>
            {locked ? null : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => start(async () => onOutcome(await removePhotoAction(listing.id, photo.id)))}
              >
                {t("photos.remove")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {locked ? null : (
        <form
          ref={formRef}
          className="grid gap-2"
          action={(data) =>
            start(async () => {
              const outcome = await addPhotoAction(listing.id, data);
              onOutcome(outcome);
              if (outcome.status === "done") formRef.current?.reset();
            })
          }
        >
          <input
            type="file"
            name="file"
            accept="image/jpeg,image/png,image/heic"
            required
            aria-label={t("photos.file")}
          />
          <Input
            name="altTextFr"
            maxLength={ALT_MAX}
            required
            placeholder={t("photos.alt")}
            aria-label={t("photos.alt")}
          />
          <Input name="altTextEn" maxLength={ALT_MAX} placeholder={t("photos.altEn")} aria-label={t("photos.altEn")} />
          <div>
            <Button type="submit" size="sm" variant="outline" pending={pending}>
              {t("photos.add")}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

function Offer({
  listing,
  onOutcome,
  onSaved,
}: {
  listing: Listing;
  onOutcome: (outcome: ListingOutcome) => void;
  onSaved: () => void;
}) {
  const t = useTranslations("listings");
  const id = useId();
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-3"
      action={(data) =>
        start(async () => {
          const outcome = await updateListingAction(listing.id, data);
          onOutcome(outcome);
          if (outcome.status === "done") onSaved();
        })
      }
    >
      <label htmlFor={`${id}-titleFr`} className="text-sm">
        {t("form.titleFr")}
      </label>
      <Input id={`${id}-titleFr`} name="titleFr" defaultValue={listing.titleFr} maxLength={TITLE_MAX} required />
      <label htmlFor={`${id}-descriptionFr`} className="text-sm">
        {t("form.descriptionFr")}
      </label>
      <Textarea
        id={`${id}-descriptionFr`}
        name="descriptionFr"
        defaultValue={listing.descriptionFr}
        maxLength={DESCRIPTION_MAX}
        rows={5}
      />
      <details className="grid gap-2 text-sm">
        <summary className="cursor-pointer">{t("form.english")}</summary>
        <Input
          name="titleEn"
          defaultValue={listing.titleEn ?? ""}
          maxLength={TITLE_MAX}
          aria-label={t("form.titleEn")}
          placeholder={t("form.titleEn")}
        />
        <Textarea
          name="descriptionEn"
          defaultValue={listing.descriptionEn ?? ""}
          maxLength={DESCRIPTION_MAX}
          rows={4}
          aria-label={t("form.descriptionEn")}
          placeholder={t("form.descriptionEn")}
        />
      </details>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-rent`}>{t("form.rent")}</label>
          <Input
            id={`${id}-rent`}
            name="rent"
            inputMode="decimal"
            defaultValue={rentField(listing.rentCents)}
            required
          />
        </div>
        <div className="grid gap-1 text-sm">
          <label htmlFor={`${id}-availableOn`}>{t("form.availableOn")}</label>
          <Input
            id={`${id}-availableOn`}
            type="date"
            name="availableOn"
            defaultValue={listing.availableOn ?? ""}
            required
          />
        </div>
      </div>
      <fieldset className="grid gap-1 text-sm">
        <legend className="font-medium">{t("form.criteria")}</legend>
        <span className="text-muted-foreground text-xs">{t("form.criteriaHint")}</span>
        {CRITERIA.map((criterion) => (
          <label key={criterion} className="flex items-center gap-2">
            <input
              type="checkbox"
              name="criteria"
              value={criterion}
              defaultChecked={listing.criteria.includes(criterion)}
            />
            {t(`criteria.${criterion}`)}
          </label>
        ))}
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="showExactAddress" defaultChecked={listing.showExactAddress} />
        {t("form.showExactAddress")}
      </label>
      <div>
        <Button type="submit" pending={pending}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

function Publishing({ listing, onOutcome }: { listing: Listing; onOutcome: (outcome: ListingOutcome) => void }) {
  const t = useTranslations("listings");
  const [pending, start] = useTransition();
  const [acknowledged, setAcknowledged] = useState(false);
  const [intent, setIntent] = useState<"pause" | "rented" | "withdrawn" | null>(null);
  const selectedIntent = intent ?? "rented";
  const live = listing.state === "PUBLISHED";
  return (
    <section className="grid gap-3">
      {listing.warnings.length > 0 ? (
        <Callout tone="warning">
          <p>{t("warning")}</p>
          <ul className="list-disc pl-5">
            {listing.warnings.map((one) => (
              <li key={`${one.field}-${one.phrase}`}>
                {t(`warningField.${one.field}`)} : « {one.phrase} »
              </li>
            ))}
          </ul>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} />
            {t("acknowledge")}
          </label>
        </Callout>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {live ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => setIntent("pause")}>
            {t("pause")}
          </Button>
        ) : (
          <Button
            type="button"
            disabled={pending}
            onClick={() => start(async () => onOutcome(await publishListingAction(listing.id, acknowledged)))}
          >
            {listing.state === "PAUSED" ? t("resume") : t("publish")}
          </Button>
        )}
        <Button type="button" variant="outline" disabled={pending} onClick={() => setIntent("rented")}>
          {t("closeRented")}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setIntent("withdrawn")}>
          {t("closeWithdrawn")}
        </Button>
      </div>
      <AlertDialog
        open={Boolean(intent)}
        onOpenChange={(open) => {
          if (!open) setIntent(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(`confirm.${selectedIntent}.title` as never)}</AlertDialogTitle>
            <AlertDialogDescription>{t(`confirm.${selectedIntent}.description` as never)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("confirm.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const outcome =
                    selectedIntent === "pause"
                      ? await pauseListingAction(listing.id)
                      : await closeListingAction(listing.id, selectedIntent === "rented");
                  onOutcome(outcome);
                  if (outcome.status === "done") setIntent(null);
                })
              }
            >
              {t(`confirm.${selectedIntent}.action` as never)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

/**
 * FR-APP-01: "Annonce", a card of the unit's leases tab: create a listing pre-filled from the unit, write the offer, add
 * photos, publish, pause and close it, and share the public link.
 */
export function ListingCard({ unitId, listing }: { unitId: string; listing: Listing | null | undefined }) {
  const t = useTranslations("listings");
  const format = useFormatter();
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<ListingOutcome>();
  const [editing, setEditing] = useState(false);
  const [updated, setUpdated] = useState(false);
  const onOutcome = (outcome: ListingOutcome) => {
    setProblem(outcome.status === "done" ? undefined : outcome);
    setUpdated(outcome.status === "done");
  };
  const key = problem ? listingProblem(problem) : undefined;
  const message = problem ? refusalMessage(problem) : undefined;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {t("title")}
          {listing ? <Badge variant="outline">{t(`state.${listing.state}`)}</Badge> : null}
          <RuleChip rule="deposit" />
        </CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {listing === undefined ? <Callout tone="warning">{t("unavailable")}</Callout> : null}
        {key ? <Callout tone="danger">{message ?? t(`problems.${key}` as never)}</Callout> : null}
        {updated ? (
          <Callout tone="success" role="status">
            {t("updated")}
          </Callout>
        ) : null}
        {listing === null ? (
          <div className="grid gap-2">
            <p className="text-muted-foreground text-sm">{t("empty")}</p>
            <div>
              <Button
                type="button"
                disabled={pending}
                onClick={() => start(async () => onOutcome(await createListingAction(unitId)))}
              >
                {t("create")}
              </Button>
            </div>
          </div>
        ) : null}
        {listing ? (
          <>
            <div className="bg-muted/20 grid gap-3 rounded-lg border p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <p className="font-semibold">{listing.titleFr || listing.unitLabel}</p>
                <p className="text-muted-foreground mt-1 text-sm">
                  {listing.descriptionFr || t("summary.noDescription")}
                </p>
                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  {listing.rentCents == null ? null : (
                    <div className="flex gap-1">
                      <dt className="text-muted-foreground">{t("summary.rent")}</dt>
                      <dd className="tabular-nums">
                        {format.number(listing.rentCents / 100, { style: "currency", currency: "CAD" })}
                      </dd>
                    </div>
                  )}
                  {listing.availableOn == null ? null : (
                    <div className="flex gap-1">
                      <dt className="text-muted-foreground">{t("summary.availableOn")}</dt>
                      <dd>{format.dateTime(new Date(`${listing.availableOn}T12:00:00`), { dateStyle: "medium" })}</dd>
                    </div>
                  )}
                </dl>
              </div>
              {listing.state === "CLOSED" ? null : (
                <Button type="button" variant="outline" onClick={() => setEditing((open) => !open)}>
                  {editing ? t("cancelEdit") : t("edit")}
                </Button>
              )}
            </div>
            <Callout tone={listing.state === "PUBLISHED" ? "success" : "info"}>
              <p className="font-medium">{t(`statusDetails.${listing.state}.title` as never)}</p>
              <p className="mt-1 text-sm">{t(`statusDetails.${listing.state}.description` as never)}</p>
            </Callout>
            {listing.state === "PUBLISHED" ? <PublicListingLink slug={listing.slug} /> : null}
            {listing.state === "PUBLISHED" ? (
              <p className="text-muted-foreground text-sm">{t("views", { count: listing.views })}</p>
            ) : null}
            {listing.state === "CLOSED" ? <Callout tone="info">{t("closed")}</Callout> : null}
            {editing ? (
              <Offer
                key={`${listing.id}-${listing.photos.length}-${listing.titleFr}`}
                listing={listing}
                onOutcome={onOutcome}
                onSaved={() => setEditing(false)}
              />
            ) : null}
            <Photos listing={listing} onOutcome={onOutcome} />
            {listing.state === "CLOSED" ? null : <Publishing listing={listing} onOutcome={onOutcome} />}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
