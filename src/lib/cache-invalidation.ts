import { revalidateTag } from "next/cache";

export type CacheScope =
  | "tenant-config"
  | "accounts"
  | "items"
  | "parties"
  | "tax-slabs"
  | "dashboard"
  | "reports";

/**
 * Revalidates tenant-scoped Next.js cache tags immediately (`expire: 0`)
 * so subsequent reads reflect the latest committed database state.
 */
export function revalidateTenantTags(tenantId: string, scopes: CacheScope[]) {
  const seen = new Set<CacheScope>();
  for (const scope of scopes) {
    if (seen.has(scope)) continue;
    seen.add(scope);
    revalidateTag(`${scope}:${tenantId}`, { expire: 0 });
  }
}
