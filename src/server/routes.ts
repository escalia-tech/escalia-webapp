/**
 * The route pattern of a page as its file lies under src/app, which is what `revalidatePath(..., "page")` matches. The
 * visible URL has no locale (`localePrefix: "never"`), but every page sits under `[locale]` and a route group: a
 * pattern without them refreshes nothing and the page shows stale data after an action.
 */
export function appPage(route: `/${string}`): string {
  return `/[locale]/(app)${route}`;
}

/** The pages of the public signing link, outside the signed-in app. */
export function signPage(route: `/${string}`): string {
  return `/[locale]/(sign)${route}`;
}
