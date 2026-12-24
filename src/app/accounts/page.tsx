import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getCachedAccounts } from "@/lib/cached-queries";
import { AccountsClient } from "./AccountsClient";
import { TablePageSkeleton } from "@/components/RouteLoadingSkeletons";

async function AccountsLoader() {
  await connection();
  const session = await getSessionUser();
  if (!session?.tenantId) {
    return <AccountsClient />;
  }
  const accounts = await getCachedAccounts(session.tenantId);
  return <AccountsClient initialAccounts={accounts} />;
}

export default function AccountsPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <AccountsLoader />
    </Suspense>
  );
}
