/** Do not query browser push APIs when this deployment has no server key to register with. */
export function shouldProbePush(publicKey: string | null | undefined, hasRequiredApis: () => boolean): boolean {
  return publicKey !== null && publicKey !== undefined && publicKey.trim().length > 0 && hasRequiredApis();
}
