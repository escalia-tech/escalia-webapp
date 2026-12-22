"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import {
  type MediaRefusal,
  mediaKind,
  type RepairMediaKind,
  type RepairPlace,
  RepairUploadError,
  refusal,
  uploadResumable,
} from "../lib/repair-media";

type Reason = MediaRefusal | "tooLong" | "unreadable" | "infected" | "other";
type Item = {
  key: string;
  file: File;
  kind: RepairMediaKind;
  sent: number;
  documentId?: string;
  error?: Reason;
};

const REASONS: Record<string, Reason> = {
  "maintenance.repair.media_too_long": "tooLong",
  "maintenance.repair.media_too_large": "tooLarge",
  "maintenance.repair.media_type": "type",
  "maintenance.repair.media_unreadable": "unreadable",
  "documents.file.infected": "infected",
};

function reasonOf(error: unknown): Reason {
  return error instanceof RepairUploadError ? (REASONS[error.code] ?? "other") : "other";
}

function localStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Photos and one video for a repair request, each sent in resumable chunks before the form is submitted. */
export function RepairMediaField({
  place,
  onBusyChange,
}: {
  place: RepairPlace;
  onBusyChange: (busy: boolean) => void;
}) {
  const t = useTranslations("repairs.media");
  const [items, setItems] = useState<Item[]>([]);
  const [refused, setRefused] = useState<{ name: string; reason: MediaRefusal } | null>(null);
  const controllers = useRef(new Map<string, AbortController>());
  const busy = items.some((item) => !item.documentId && !item.error);

  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);
  useEffect(() => {
    const running = controllers.current;
    return () => {
      for (const controller of running.values()) controller.abort();
    };
  }, []);

  const update = useCallback((key: string, change: Partial<Item>) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }, []);

  const send = useCallback(
    (item: Item) => {
      const controller = new AbortController();
      controllers.current.set(item.key, controller);
      update(item.key, { error: undefined });
      uploadResumable({
        file: item.file,
        place,
        storage: localStore(),
        signal: controller.signal,
        onProgress: (sent) => update(item.key, { sent }),
      }).then(
        (documentId) => update(item.key, { documentId, sent: item.file.size }),
        (error: unknown) => {
          if (!controller.signal.aborted) update(item.key, { error: reasonOf(error) });
        },
      );
    },
    [place, update],
  );

  function choose(files: FileList | null) {
    setRefused(null);
    const kinds = items.map((item) => item.kind);
    const added: Item[] = [];
    for (const file of files ?? []) {
      const reason = refusal(file, kinds);
      const kind = mediaKind(file.type);
      if (reason || !kind) {
        setRefused({ name: file.name, reason: reason ?? "type" });
        continue;
      }
      kinds.push(kind);
      added.push({ key: crypto.randomUUID(), file, kind, sent: 0 });
    }
    setItems((current) => [...current, ...added]);
    for (const item of added) send(item);
  }

  function remove(key: string) {
    controllers.current.get(key)?.abort();
    controllers.current.delete(key);
    setItems((current) => current.filter((item) => item.key !== key));
  }

  function status(item: Item, percent: number): string {
    if (item.error) return t("failed", { name: item.file.name, reason: t(`refusal.${item.error}`) });
    if (item.documentId) return t("sent", { name: item.file.name });
    return t("sending", { name: item.file.name, percent });
  }

  const inputClass =
    "file:bg-secondary file:text-secondary-foreground text-sm file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:px-3";
  return (
    <fieldset className="grid gap-2 text-sm" aria-describedby="repair-media-hint">
      <legend className="font-medium">{t("title")}</legend>
      <p id="repair-media-hint" className="text-muted-foreground">
        {t("hint")}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1">
          {t("addPhotos")}
          <input
            type="file"
            accept="image/jpeg,image/png"
            multiple
            className={inputClass}
            onChange={(event) => {
              choose(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
        </label>
        <label className="grid gap-1">
          {t("addVideo")}
          <input
            type="file"
            accept="video/mp4,video/quicktime"
            className={inputClass}
            onChange={(event) => {
              choose(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
        </label>
      </div>
      {refused ? (
        <p role="alert" className="text-destructive">
          {t("failed", { name: refused.name, reason: t(`refusal.${refused.reason}`) })}
        </p>
      ) : null}
      {items.length ? (
        <ul className="grid gap-2" aria-live="polite">
          {items.map((item) => {
            const percent = item.file.size ? Math.floor((item.sent / item.file.size) * 100) : 0;
            return (
              <li key={item.key} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
                {item.documentId ? <input type="hidden" name="media" value={item.documentId} /> : null}
                <span className="min-w-0 flex-1 wrap-break-word">{status(item, percent)}</span>
                {!item.documentId && !item.error ? (
                  <progress max={100} value={percent} className="w-24" aria-hidden="true" />
                ) : null}
                {item.error === "other" ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => send(item)}>
                    {t("retry")}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(item.key)}
                  aria-label={t("remove", { name: item.file.name })}
                >
                  ×
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {busy ? <p className="text-muted-foreground">{t("waitForUploads")}</p> : null}
    </fieldset>
  );
}
