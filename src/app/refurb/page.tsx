import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCachedAccounts, getCachedItemsFull } from "@/lib/cached-queries";
import { serializeBigInts } from "@/lib/serialize";
import { RefurbClient, type RefurbInitialData } from "./RefurbClient";
import { TablePageSkeleton } from "@/components/RouteLoadingSkeletons";

async function RefurbLoader() {
  await connection();
  const session = await getSessionUser();
  if (!session?.tenantId) {
    return <RefurbClient />;
  }

  const tid = session.tenantId;
  const [units, items, accounts, entries] = await Promise.all([
    prisma.phoneUnit.findMany({
      where: { tenantId: tid, status: "IN_STOCK", itemType: "USED_PHONE" },
      include: {
        itemMaster: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    getCachedItemsFull(tid),
    getCachedAccounts(tid),
    prisma.refurbEntry.findMany({
      where: { tenantId: tid },
      include: {
        phoneUnit: { include: { itemMaster: { select: { name: true } } } },
        voucher: { select: { voucherNumber: true, voucherDate: true } },
        partItem: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  const initialData: RefurbInitialData = serializeBigInts({
    usedPhones: units,
    parts: items.filter((i) => i.itemType === "ACCESSORY"),
    cashBank: accounts.filter(
      (a) => a.subGroup === "CASH" || a.subGroup === "BANK"
    ),
    entries,
  }) as unknown as RefurbInitialData;

  return <RefurbClient initialData={initialData} />;
}

export default function RefurbPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <RefurbLoader />
    </Suspense>
  );
}
