import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getCachedAccounts,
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
  const [items, rawUnits, parties, accounts, tenantConfig] = await Promise.all([
    getCachedItemsForBilling(tid),
    prisma.phoneUnit.findMany({
      where: { tenantId: tid, status: "IN_STOCK" },
      select: {
        id: true,
        imei: true,
        color: true,
        itemMasterId: true,
        itemType: true,
        purchaseCostPaise: true,
        refurbCostPaise: true,
        itemMaster: {
          select: {
            name: true,
            defaultSalePaise: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    getCachedPartiesForBilling(tid),
    getCachedAccounts(tid),
    getCachedTenantConfig(tid),
  ]);

  const initialData: NewSaleInitialData = {
    items,
    inStockPhones: rawUnits.map((u) => ({
      id: u.id,
      imei: u.imei,
      color: u.color,
      itemMasterId: u.itemMasterId,
      itemType: u.itemType,
      purchaseCostPaise: u.purchaseCostPaise.toString(),
      refurbCostPaise: u.refurbCostPaise.toString(),
      itemMaster: {
        name: u.itemMaster.name,
        defaultSalePaise:
          u.itemMaster.defaultSalePaise !== null
            ? u.itemMaster.defaultSalePaise.toString()
            : null,
      },
    })),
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
