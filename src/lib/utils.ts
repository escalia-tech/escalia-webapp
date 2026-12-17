import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Class-name helper used by every shadcn/ui primitive.
 * Studio Admin ships the compiled `cn` package (Node >= 22); Escalia uses the
 * equivalent clsx + tailwind-merge pair to stay compatible with Node 20 LTS.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** `Map.groupBy` for Node 20, which the engines field still allows: the items by key, in their order. */
export function groupBy<T, K>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const at = key(item);
    const group = groups.get(at);
    if (group) group.push(item);
    else groups.set(at, [item]);
  }
  return groups;
}
