import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { getOutstandingReport, getSalesSummaryBuckets } from "@/lib/business-reports";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET() {
  const { session, error } = await requireTenantSession(["OWNER"]);
  if (error) return error;

  try {
    const tid = session.tenantId;
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const today = new Date(`${todayStr}T00:00:00.000Z`);
    const monthStart = new Date(`${todayStr.slice(0, 7)}-01T00:00:00.000Z`);

    const [
      salesBuckets,
      outstanding,
      emiPending,
      cashBankAccounts,
      newPhonesInStock,
      usedPhonesInStock,
      accessoriesSummary,
      openRepairsCount,
      readyRepairsCount,
      recentSales,
    ] = await Promise.all([
      getSalesSummaryBuckets(tid, today, monthStart),
      getOutstandingReport(tid, today),
      prisma.emiRecord.aggregate({
        where: { tenantId: tid, isSettled: false },
        _sum: { principalPaise: true },
        _count: { id: true },
      }),
      prisma.ledgerAccount.findMany({
        where: { tenantId: tid, subGroup: { in: ["CASH", "BANK"] }, isActive: true },
        orderBy: { code: "asc" },
      }),
      prisma.phoneUnit.count({ where: { tenantId: tid, status: "IN_STOCK", itemType: "NEW_PHONE" } }),
      prisma.phoneUnit.count({ where: { tenantId: tid, status: "IN_STOCK", itemType: "USED_PHONE" } }),
      prisma.itemMaster.aggregate({
        where: { tenantId: tid, itemType: "ACCESSORY", isActive: true },
        _count: { id: true },
        _sum: { stockQty: true },
      }),
      prisma.repairJobCard.count({
        where: { tenantId: tid, status: { in: ["RECEIVED", "IN_REPAIR", "READY"] } },
      }),
      prisma.repairJobCard.count({ where: { tenantId: tid, status: "READY" } }),
      prisma.voucher.findMany({
        where: { tenantId: tid, voucherType: "SALES" },
        orderBy: [{ voucherDate: "desc" }, { createdAt: "desc" }],
        take: 5,
        select: {
          id: true,
          voucherNumber: true,
          voucherDate: true,
          totalPaise: true,
          party: { select: { name: true } },
        },
      }),
    ]);

    const cashBankIds = cashBankAccounts.map((a) => a.id);
    const cashBankSums =
      cashBankIds.length > 0
        ? await prisma.ledgerEntry.groupBy({
            by: ["accountId"],
            where: { tenantId: tid, accountId: { in: cashBankIds } },
            _sum: { debitPaise: true, creditPaise: true },
          })
        : [];
    const balanceByAccount = new Map(
      cashBankSums.map((row) => [
        row.accountId,
        (row._sum.debitPaise ?? 0n) - (row._sum.creditPaise ?? 0n),
      ])
    );
    const cashBankBalances = cashBankAccounts.map((acc) => ({
      id: acc.id,
      code: acc.code,
      name: acc.name,
      balancePaise: balanceByAccount.get(acc.id) ?? 0n,
    }));

    const totalReceivablesPaise = outstanding.receivables.reduce(
      (s, r) => s + r.pendingPaise,
      0n
    );
    const totalPayablesPaise = outstanding.payables.reduce(
      (s, r) => s + r.pendingPaise,
      0n
    );

    return jsonOk({
      date: todayStr,
      todaySales: salesBuckets.today,
      monthSales: salesBuckets.month,
      allTimeSales: salesBuckets.allTime,
      outstanding: {
        receivablesPaise: totalReceivablesPaise,
        receivablesCount: outstanding.receivables.length,
        payablesPaise: totalPayablesPaise,
        payablesCount: outstanding.payables.length,
        emiPendingPaise: emiPending._sum.principalPaise ?? 0n,
        emiPendingCount: emiPending._count.id,
      },
      stockSummary: {
        newPhonesInStock,
        usedPhonesInStock,
        totalPhonesInStock: newPhonesInStock + usedPhonesInStock,
        accessoryItems: accessoriesSummary._count.id,
        accessoryUnits: accessoriesSummary._sum.stockQty ?? 0,
      },
      repairsSummary: {
        openCount: openRepairsCount,
        readyCount: readyRepairsCount,
      },
      recentSales: recentSales.map((v) => ({
        id: v.id,
        voucherNumber: v.voucherNumber,
        voucherDate: v.voucherDate.toISOString().slice(0, 10),
        partyName: v.party?.name ?? "Walk-in Customer",
        totalPaise: v.totalPaise,
      })),
      cashBankBalances,
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load owner dashboard", 500);
  }
}
