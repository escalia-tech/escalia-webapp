"use client";

import { useEffect, useState } from "react";

import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export function PublicListingLink({ slug }: { slug: string }) {
  const t = useTranslations("listings");
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState(`/l/${slug}`);
  useEffect(() => setUrl(new URL(`/l/${slug}`, window.location.origin).toString()), [slug]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="bg-muted/30 grid gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <p className="text-muted-foreground text-xs font-medium">{t("link")}</p>
        <a
          className="block font-mono text-sm break-all underline underline-offset-2"
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          {url}
        </a>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={copy}
        aria-label={copied ? t("copied") : t("copyLink")}
      >
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copied ? t("copied") : t("copyLink")}
      </Button>
    </div>
  );
}
