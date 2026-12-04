import type { ReactNode } from "react";

import { PublicShell } from "@/components/layout/public-shell";

/** The public page of a listing needs no account: the link is the way in (FR-APP-01 BR-8). */
export default function ListingLayout({ children }: { children: ReactNode }) {
  return <PublicShell width="max-w-3xl">{children}</PublicShell>;
}
