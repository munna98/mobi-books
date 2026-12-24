import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  getCachedAccounts,
  getCachedInStockPhonesForBilling,
  getCachedItemsForBilling,
  getCachedPartiesForBilling,
  getCachedTenantConfig,
} from "@/lib/cached-queries";
import { NewSaleClient, type NewSaleInitialData } from "./NewSaleClient";

async function NewSaleLoader() {
  await connection();
  const session = await getSessionUser();

  if (!session?.tenantId) {
    return <NewSaleClient />;
  }

  const tid = session.tenantId;
  const [items, inStockPhones, parties, accounts, tenantConfig] = await Promise.all([
    getCachedItemsForBilling(tid),
    getCachedInStockPhonesForBilling(tid),
    getCachedPartiesForBilling(tid),
    getCachedAccounts(tid),
    getCachedTenantConfig(tid),
  ]);

  const initialData: NewSaleInitialData = {
    items,
    inStockPhones,
    customers: parties.filter(
      (p) => p.partyType === "CUSTOMER" || p.partyType === "CUSTOMER_SUPPLIER"
    ),
    financeCos: parties.filter((p) => p.partyType === "FINANCE_COMPANY"),
    cashBankAccounts: accounts.filter(
      (a) => a.subGroup === "CASH" || a.subGroup === "BANK"
    ),
    isGstRegistered: Boolean(tenantConfig.isGstRegistered ?? tenantConfig.gstin),
  };

  return <NewSaleClient initialData={initialData} />;
}

export default function NewSalePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading sale screen...</div>}>
      <NewSaleLoader />
    </Suspense>
  );
}
