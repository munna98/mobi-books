import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getCachedItemsFull, getCachedTaxSlabs, getCachedTenantConfig } from "@/lib/cached-queries";
import { ItemsClient } from "./ItemsClient";
import { TablePageSkeleton } from "@/components/RouteLoadingSkeletons";

async function ItemsLoader() {
  await connection();
  const session = await getSessionUser();
  if (!session?.tenantId) {
    return <ItemsClient />;
  }
  const [items, slabs, tenantConfig] = await Promise.all([
    getCachedItemsFull(session.tenantId),
    getCachedTaxSlabs(session.tenantId, false),
    getCachedTenantConfig(session.tenantId),
  ]);
  return (
    <ItemsClient
      initialItems={items}
      initialSlabs={slabs}
      isGstRegistered={tenantConfig.isGstRegistered}
    />
  );
}

export default function ItemsPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <ItemsLoader />
    </Suspense>
  );
}
