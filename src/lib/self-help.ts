/** FR-ARR-06: the core refuses a landlord text that mentions a forbidden self-help action with this code. */
export const SELF_HELP_BLOCKED = "text.self_help_blocked";

export function isSelfHelpBlocked(code: string | undefined): boolean {
  return code === SELF_HELP_BLOCKED;
}
