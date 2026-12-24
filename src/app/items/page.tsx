import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getCachedItemsFull, getCachedTaxSlabs } from "@/lib/cached-queries";
import { ItemsClient } from "./ItemsClient";
import { TablePageSkeleton } from "@/components/RouteLoadingSkeletons";

async function ItemsLoader() {
  await connection();
  const session = await getSessionUser();
  if (!session?.tenantId) {
    return <ItemsClient />;
  }
  const [items, slabs] = await Promise.all([
    getCachedItemsFull(session.tenantId),
    getCachedTaxSlabs(session.tenantId, false),
  ]);
  return <ItemsClient initialItems={items} initialSlabs={slabs} />;
}

export default function ItemsPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <ItemsLoader />
    </Suspense>
  );
}
