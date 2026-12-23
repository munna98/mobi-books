import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  getCachedAccounts,
  getCachedItemsForBilling,
  getCachedPartiesForBilling,
  getCachedTenantConfig,
} from "@/lib/cached-queries";
import { NewPurchaseClient, type NewPurchaseInitialData } from "./NewPurchaseClient";

async function NewPurchaseLoader() {
  await connection();
  const session = await getSessionUser();

  if (!session?.tenantId) {
    return <NewPurchaseClient />;
  }

  const tid = session.tenantId;
  const [items, parties, accounts, tenantConfig] = await Promise.all([
    getCachedItemsForBilling(tid),
    getCachedPartiesForBilling(tid),
    getCachedAccounts(tid),
    getCachedTenantConfig(tid),
  ]);

  const initialData: NewPurchaseInitialData = {
    items,
    suppliers: parties.filter(
      (p) => p.partyType === "SUPPLIER" || p.partyType === "CUSTOMER_SUPPLIER"
    ),
    cashBankAccounts: accounts.filter(
      (a) => a.subGroup === "CASH" || a.subGroup === "BANK"
    ),
    isGstRegistered: Boolean(tenantConfig.isGstRegistered ?? tenantConfig.gstin),
  };

  return <NewPurchaseClient initialData={initialData} />;
}

export default function NewPurchasePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading purchase screen...</div>}>
      <NewPurchaseLoader />
    </Suspense>
  );
}
