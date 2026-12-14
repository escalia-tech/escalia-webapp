import { describe, expect, it, vi } from "vitest";

import { hasSearchFailure, retrySearch } from "@/components/layout/search-command-state";

describe("global search recovery", () => {
  it("shows recovery only for failed or partial search results", () => {
    expect(hasSearchFailure(false, false, false)).toBe(false);
    expect(hasSearchFailure(true, false, false)).toBe(true);
    expect(hasSearchFailure(false, true, false)).toBe(true);
    expect(hasSearchFailure(false, false, true)).toBe(true);
  });

  it("retries both search sources and waits for each even if one rejects", async () => {
    const refetchPortfolio = vi.fn().mockRejectedValue(new Error("portfolio unavailable"));
    const refetchBuildings = vi.fn().mockResolvedValue(undefined);

    await expect(retrySearch(refetchPortfolio, refetchBuildings)).resolves.toBeUndefined();
    expect(refetchPortfolio).toHaveBeenCalledOnce();
    expect(refetchBuildings).toHaveBeenCalledOnce();
  });
});
