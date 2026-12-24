import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth";
import { VoucherFormSkeleton } from "@/components/RouteLoadingSkeletons";
import {
  getCachedAccounts,
  getCachedItemsForBilling,
  getCachedPartiesForBilling,
  getCachedTenantConfig,
} from "@/lib/cached-queries";
import { NewSaleClient, type NewSaleInitialData } from "./NewSaleClient";

async function NewSaleLoader() {
  const session = await getSessionUser();

  if (!session?.tenantId) {
    return <NewSaleClient />;
  }

  const tid = session.tenantId;
  const [items, parties, accounts, tenantConfig] = await Promise.all([
    getCachedItemsForBilling(tid),
    getCachedPartiesForBilling(tid),
    getCachedAccounts(tid),
    getCachedTenantConfig(tid),
  ]);

  const initialData: NewSaleInitialData = {
    items,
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
    <Suspense fallback={<VoucherFormSkeleton />}>
      <NewSaleLoader />
    </Suspense>
  );
}
