import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getCachedTaxSlabs } from "@/lib/cached-queries";
import { TaxSlabsClient } from "./TaxSlabsClient";
import { TablePageSkeleton } from "@/components/RouteLoadingSkeletons";

async function TaxSlabsLoader() {
  await connection();
  const session = await getSessionUser();
  if (!session?.tenantId) {
    return <TaxSlabsClient />;
  }
  const slabs = await getCachedTaxSlabs(session.tenantId, true);
  return <TaxSlabsClient initialSlabs={slabs} />;
}

export default function TaxSlabsPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <TaxSlabsLoader />
    </Suspense>
  );
}
