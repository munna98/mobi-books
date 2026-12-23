import { prisma } from "@/lib/prisma";
import { getOutstandingReport, getSalesByItemType } from "@/lib/business-reports";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET() {
  try {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const today = new Date(`${todayStr}T00:00:00.000Z`);
    const monthStart = new Date(`${todayStr.slice(0, 7)}-01T00:00:00.000Z`);

    const [
      todaySales,
      monthSales,
      allTimeSales,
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
      getSalesByItemType(today, today),
      getSalesByItemType(monthStart, today),
      getSalesByItemType(),
      getOutstandingReport(today),
      prisma.emiRecord.aggregate({
        where: { isSettled: false },
        _sum: { principalPaise: true },
        _count: { id: true },
      }),
      prisma.ledgerAccount.findMany({
        where: { subGroup: { in: ["CASH", "BANK"] }, isActive: true },
        orderBy: { code: "asc" },
      }),
      prisma.phoneUnit.count({ where: { status: "IN_STOCK", itemType: "NEW_PHONE" } }),
      prisma.phoneUnit.count({ where: { status: "IN_STOCK", itemType: "USED_PHONE" } }),
      prisma.itemMaster.aggregate({
        where: { itemType: "ACCESSORY", isActive: true },
        _count: { id: true },
        _sum: { stockQty: true },
      }),
      prisma.repairJobCard.count({
        where: { status: { in: ["RECEIVED", "IN_REPAIR", "READY"] } },
      }),
      prisma.repairJobCard.count({ where: { status: "READY" } }),
      prisma.voucher.findMany({
        where: { voucherType: "SALES" },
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

    const cashBankBalances = await Promise.all(
      cashBankAccounts.map(async (acc) => {
        const agg = await prisma.ledgerEntry.aggregate({
          where: { accountId: acc.id },
          _sum: { debitPaise: true, creditPaise: true },
        });
        const bal = (agg._sum.debitPaise ?? 0n) - (agg._sum.creditPaise ?? 0n);
        return { id: acc.id, code: acc.code, name: acc.name, balancePaise: bal };
      })
    );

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
      todaySales,
      monthSales,
      allTimeSales,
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
