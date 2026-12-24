import { revalidateTag } from "next/cache";

export type CacheScope =
  | "tenant-config"
  | "accounts"
  | "items"
  | "items-catalog"
  | "stock-imeis"
  | "parties"
  | "tax-slabs"
  | "dashboard"
  | "reports";

/**
 * Revalidates tenant-scoped Next.js cache tags.
 * Defaults to stale-while-revalidate (`"max"`) so frequent counter transactions
 * do not force blocking cache misses on the next page navigation.
 * Pass `{ expire: 0 }` only for rare master edits that must appear immediately.
 */
export function revalidateTenantTags(
  tenantId: string,
  scopes: CacheScope[],
  profile: "max" | { expire: number } = "max"
) {
  const seen = new Set<CacheScope>();
  for (const scope of scopes) {
    if (seen.has(scope)) continue;
    seen.add(scope);
    revalidateTag(`${scope}:${tenantId}`, profile);
  }
}
