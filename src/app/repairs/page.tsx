import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getCachedAccounts,
  getCachedItemsFull,
  getCachedPartiesForBilling,
} from "@/lib/cached-queries";
import { serializeBigInts } from "@/lib/serialize";
import { RepairsClient, type RepairsInitialData } from "./RepairsClient";
import { TablePageSkeleton } from "@/components/RouteLoadingSkeletons";

async function RepairsLoader() {
  await connection();
  const session = await getSessionUser();
  if (!session?.tenantId) {
    return <RepairsClient />;
  }

  const tid = session.tenantId;
  const [jobs, parties, items, accounts] = await Promise.all([
    prisma.repairJobCard.findMany({
      where: { tenantId: tid },
      include: {
        customer: true,
        deliveryVoucher: { select: { voucherNumber: true, totalPaise: true } },
        partsUsed: {
          include: { itemMaster: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    getCachedPartiesForBilling(tid),
    getCachedItemsFull(tid),
    getCachedAccounts(tid),
  ]);

  const initialData: RepairsInitialData = serializeBigInts({
    jobs,
    customers: parties.filter(
      (p) => p.partyType === "CUSTOMER" || p.partyType === "CUSTOMER_SUPPLIER"
    ),
    parts: items.filter((i) => i.itemType === "ACCESSORY"),
    cashBank: accounts.filter(
      (a) => a.subGroup === "CASH" || a.subGroup === "BANK"
    ),
  }) as unknown as RepairsInitialData;

  return <RepairsClient initialData={initialData} />;
}

export default function RepairsPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <RepairsLoader />
    </Suspense>
  );
}
