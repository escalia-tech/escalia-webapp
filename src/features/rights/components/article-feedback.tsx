"use client";

import { useId, useState, useTransition } from "react";

import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { rateArticleAction } from "../server/rights.actions";

const MAX_COMMENT = 300;

/**
 * BR-8: "Cet article vous a-t-il aidé ?" Oui / Non, then an optional comment. Nothing identifies the reader; the
 * comment asks for no personal data and the core drops one that holds an email or a phone number.
 */
export function ArticleFeedback({ articleId, version }: { articleId: string; version: string }) {
  const t = useTranslations("rights.feedback");
  const [helpful, setHelpful] = useState<"yes" | "no" | null>(null);
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const [pending, start] = useTransition();
  const commentId = useId();

  const send = (form: FormData) =>
    start(async () => {
      const outcome = await rateArticleAction(articleId, form);
      setState(outcome.status === "done" ? "done" : "failed");
    });

  if (state === "done") {
    return (
      <p role="status" className="rounded-lg border p-4 text-sm">
        {t("thanks")}
      </p>
    );
  }
  return (
    <form action={send} className="space-y-3 rounded-lg border p-4">
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="helpful" value={helpful ?? ""} />
      <fieldset className="space-y-3">
        <legend className="font-medium">{t("question")}</legend>
        <div className="flex gap-2">
          {(["yes", "no"] as const).map((answer) => (
            <Button
              key={answer}
              type="button"
              variant={helpful === answer ? "default" : "outline"}
              aria-pressed={helpful === answer}
              onClick={() => setHelpful(answer)}
            >
              {answer === "yes" ? <ThumbsUpIcon aria-hidden /> : <ThumbsDownIcon aria-hidden />}
              {t(answer)}
            </Button>
          ))}
        </div>
      </fieldset>
      {helpful ? (
        <>
          <label htmlFor={commentId} className="block text-sm">
            {t(helpful === "yes" ? "commentYes" : "commentNo")}
          </label>
          <Textarea
            id={commentId}
            name="comment"
            maxLength={MAX_COMMENT}
            rows={3}
            aria-describedby={`${commentId}-hint`}
          />
          <p id={`${commentId}-hint`} className="text-muted-foreground text-xs">
            {t("hint", { max: MAX_COMMENT })}
          </p>
          <Button type="submit" disabled={pending}>
            {t("send")}
          </Button>
        </>
      ) : null}
      {state === "failed" ? (
        <p role="alert" className="text-danger-foreground text-sm">
          {t("failed")}
        </p>
      ) : null}
    </form>
  );
}
