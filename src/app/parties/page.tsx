import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getCachedPartiesFull } from "@/lib/cached-queries";
import { PartiesClient } from "./PartiesClient";
import { TablePageSkeleton } from "@/components/RouteLoadingSkeletons";

async function PartiesLoader() {
  await connection();
  const session = await getSessionUser();
  if (!session?.tenantId) {
    return <PartiesClient />;
  }
  const parties = await getCachedPartiesFull(session.tenantId);
  return <PartiesClient initialParties={parties} />;
}

export default function PartiesPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <PartiesLoader />
    </Suspense>
  );
}
