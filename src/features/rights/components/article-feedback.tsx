"use client";

import { useId, useRef, useState, useTransition } from "react";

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
  const [state, setState] = useState<"idle" | "voted" | "done" | "failed">("idle");
  const vote = useRef<{ key: string; answer: "yes" | "no" } | null>(null);
  const busy = useRef<boolean>(false);
  const [commentDraft, setCommentDraft] = useState("");
  const [pending, start] = useTransition();
  const commentId = useId();

  function send(answer: "yes" | "no", comment?: string) {
    if (busy.current) return;
    const attempt = vote.current ?? { key: crypto.randomUUID(), answer };
    vote.current = attempt;
    setHelpful(attempt.answer);
    busy.current = true;
    const form = new FormData();
    form.set("version", version);
    form.set("helpful", attempt.answer);
    if (comment) form.set("comment", comment);
    start(async () => {
      try {
        const outcome = await rateArticleAction(articleId, form, attempt.key);
        const saved = comment ? "done" : "voted";
        setState(outcome.status === "done" ? saved : "failed");
      } catch {
        setState("failed");
      } finally {
        busy.current = false;
      }
    });
  }

  if (state === "done") {
    return (
      <p role="status" className="rounded-lg border p-4 text-sm">
        {t("thanks")}
      </p>
    );
  }
  return (
    <form
      action={(form) => {
        if (helpful) send(helpful, String(form.get("comment") ?? "").trim());
      }}
      className="space-y-3 rounded-lg border p-4"
    >
      <fieldset className="space-y-3">
        <legend className="font-medium">{t("question")}</legend>
        <div className="flex gap-2">
          {(["yes", "no"] as const).map((answer) => (
            <Button
              key={answer}
              type="button"
              variant={helpful === answer ? "default" : "outline"}
              aria-pressed={helpful === answer}
              disabled={pending || (helpful !== null && (answer !== helpful || state === "voted"))}
              onClick={() => send(answer)}
            >
              {answer === "yes" ? <ThumbsUpIcon aria-hidden /> : <ThumbsDownIcon aria-hidden />}
              {t(answer)}
            </Button>
          ))}
        </div>
      </fieldset>
      {state === "voted" ? <p role="status">{t("voted")}</p> : null}
      {helpful && (state === "voted" || state === "failed") ? (
        <>
          <label htmlFor={commentId} className="block text-sm">
            {t(helpful === "yes" ? "commentYes" : "commentNo")}
          </label>
          <Textarea
            id={commentId}
            name="comment"
            value={commentDraft}
            onChange={(event) => setCommentDraft(event.target.value)}
            maxLength={MAX_COMMENT}
            rows={3}
            aria-describedby={`${commentId}-hint`}
          />
          <p id={`${commentId}-hint`} className="text-muted-foreground text-xs">
            {t("hint", { max: MAX_COMMENT })}
          </p>
          <Button type="submit" pending={pending}>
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
