/**
 * Pages where the floating help button stays hidden (UX audit PR-11): signing, the public listing and the sign-in
 * pages, where it would cover the main action and offers nothing a stranger or a signer can use yet.
 */
const HIDDEN = [
  "/sign",
  "/verify",
  "/l",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/session-expired",
  "/verify-email",
];

export function assistHidden(pathname: string): boolean {
  return HIDDEN.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
