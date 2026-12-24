import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCachedAccounts } from "@/lib/cached-queries";
import { serializeBigInts } from "@/lib/serialize";
import { EmiClient, type EmiInitialData } from "./EmiClient";
import { TablePageSkeleton } from "@/components/RouteLoadingSkeletons";

async function EmiLoader() {
  await connection();
  const session = await getSessionUser();
  if (!session?.tenantId) {
    return <EmiClient />;
  }

  const [records, accounts] = await Promise.all([
    prisma.emiRecord.findMany({
      where: { tenantId: session.tenantId },
      include: {
        financeCompany: true,
        saleVoucher: { select: { voucherNumber: true, voucherDate: true } },
        settlementVoucher: { select: { voucherNumber: true, voucherDate: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    getCachedAccounts(session.tenantId),
  ]);

  const initialData: EmiInitialData = serializeBigInts({
    records,
    bankAccounts: accounts.filter(
      (a) => a.subGroup === "BANK" || a.subGroup === "CASH"
    ),
  }) as unknown as EmiInitialData;

  return <EmiClient initialData={initialData} />;
}

export default function EmiSettlementPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <EmiLoader />
    </Suspense>
  );
}
