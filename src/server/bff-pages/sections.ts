/**
 * UX audit PR-2 (NN9, page-model §1): one source of a page that fails must not blank the page. The page loads its
 * main record first (a failure there is the page's failure); every other section is settled on its own and shows a
 * "could not load" block with "Réessayer" in its place.
 */
export type Loaded<T> = { ok: true; value: T } | { ok: false };

export async function settle<T>(load: Promise<T> | T): Promise<Loaded<T>> {
  try {
    return { ok: true, value: await load };
  } catch {
    return { ok: false };
  }
}
