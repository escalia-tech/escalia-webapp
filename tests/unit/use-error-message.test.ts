import { type ComponentProps, createElement } from "react";

import { type AbstractIntlMessages, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BffError } from "@/lib/bff-client";
import { useErrorMessage } from "@/lib/use-error-message";

import feedback from "../../messages/en-CA/feedback.json";

function Shown({ error }: { error: unknown }) {
  const { message, reference } = useErrorMessage()(error);
  return createElement("p", null, `${message}|${reference ?? "none"}`);
}

function shown(error: unknown) {
  const messages: AbstractIntlMessages = { feedback };
  const providerProps = { locale: "en-CA", timeZone: "America/Toronto", messages } as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, providerProps, createElement(Shown, { error })));
}

const failure = (code: BffError["code"]) =>
  new BffError({ code, status: 400, message: "raw", correlationId: "ref-1", retryable: false });

describe("useErrorMessage", () => {
  it("says a known code in the page language, with its support reference", () => {
    expect(shown(failure("auth.unauthenticated"))).toContain(`${feedback.error.codes.auth_unauthenticated}|ref-1`);
  });

  it("reads every dot of a code, and says the generic sentence for a code it does not know", () => {
    expect(shown(failure("request.invalid.origin" as BffError["code"]))).toContain(
      `${feedback.error.codes.request_invalid_origin}|ref-1`,
    );
    expect(shown(failure("nowhere.at.all" as BffError["code"]))).toContain(`${feedback.error.description}|ref-1`);
  });

  it("never shows the text of an unknown failure", () => {
    expect(shown(new Error("secret"))).toContain(`${feedback.error.description}|none`);
  });
});
