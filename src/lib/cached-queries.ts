import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "./prisma";
import { getTenantConfig, seedTenantTaxSlabs } from "./tenant";
import { serializeBigInts } from "./serialize";
import { getTrialBalance } from "./accounting-reports";
import {
  getGstSummary,
  getItemMarginReport,
  getOutstandingReport,
  getPnlAndBalanceSheet,
  getRepairAndReturnsReport,
  getSalesByItemType,
  getSalesSummaryBuckets,
  getStockReport,
  getUsedPhoneMarginReport,
} from "./business-reports";

export async function getCachedTenantConfig(tenantId: string) {
  "use cache";
  cacheTag(`tenant-config:${tenantId}`);
  cacheLife("hours");
  return getTenantConfig(tenantId);
}

export async function getCachedAccounts(tenantId: string) {
  "use cache";
  cacheTag(`accounts:${tenantId}`);
  cacheLife("hours");
  return prisma.ledgerAccount.findMany({
    where: { tenantId, isActive: true },
    select: {
      id: true,
      code: true,
      name: true,
      accountType: true,
      subGroup: true,
      isSystem: true,
      isPartyControl: true,
    },
    orderBy: { code: "asc" },
  });
}

export async function getCachedItemsForBilling(tenantId: string) {
  "use cache";
  cacheTag(`items-catalog:${tenantId}`);
  cacheLife("hours");
  const rows = await prisma.itemMaster.findMany({
    where: { tenantId, isActive: true },
    select: {
      id: true,
      name: true,
      itemType: true,
      gstRateBps: true,
      defaultSalePaise: true,
    },
    orderBy: [{ itemType: "asc" }, { name: "asc" }],
  });
  return rows.map((r) => ({
    ...r,
    defaultSalePaise: r.defaultSalePaise !== null ? r.defaultSalePaise.toString() : null,
  }));
}

export async function getCachedInStockPhonesForBilling(tenantId: string) {
  "use cache";
  cacheTag(`stock-imeis:${tenantId}`);
  cacheLife("minutes");
  const rawUnits = await prisma.phoneUnit.findMany({
    where: { tenantId, status: "IN_STOCK" },
    select: {
      id: true,
      imei: true,
      color: true,
      itemMasterId: true,
      itemType: true,
      purchaseCostPaise: true,
      refurbCostPaise: true,
      salePricePaise: true,
      itemMaster: {
        select: {
          name: true,
          defaultSalePaise: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  return rawUnits.map((u) => ({
    id: u.id,
    imei: u.imei,
    color: u.color,
    itemMasterId: u.itemMasterId,
    itemType: u.itemType,
    purchaseCostPaise: u.purchaseCostPaise.toString(),
    refurbCostPaise: u.refurbCostPaise.toString(),
    salePricePaise: u.salePricePaise !== null ? u.salePricePaise.toString() : null,
    itemMaster: {
      name: u.itemMaster.name,
      defaultSalePaise:
        u.itemMaster.defaultSalePaise !== null
          ? u.itemMaster.defaultSalePaise.toString()
          : null,
    },
  }));
}

export async function getCachedItemsFull(tenantId: string) {
  "use cache";
  cacheTag(`items:${tenantId}`);
  cacheLife("minutes");
  const items = await prisma.itemMaster.findMany({
    where: { tenantId, isActive: true },
    include: {
      taxSlab: true,
      _count: {
        select: {
          phoneUnits: { where: { status: "IN_STOCK" } },
        },
      },
    },
    orderBy: [{ itemType: "asc" }, { name: "asc" }],
  });
  return serializeBigInts(items);
}

export async function getCachedPartiesForBilling(tenantId: string) {
  "use cache";
  cacheTag(`parties:${tenantId}`);
  cacheLife("minutes");
  return prisma.party.findMany({
    where: { tenantId, isActive: true },
    select: {
      id: true,
      name: true,
      partyType: true,
      stateCode: true,
    },
    orderBy: { name: "asc" },
  });
}

export async function getCachedPartiesFull(tenantId: string) {
  "use cache";
  cacheTag(`parties:${tenantId}`);
  cacheLife("minutes");
  const parties = await prisma.party.findMany({
    where: { tenantId, isActive: true },
    include: {
      account: { select: { id: true, code: true, name: true } },
    },
    orderBy: { name: "asc" },
  });
  return serializeBigInts(parties);
}

export async function getCachedTaxSlabs(tenantId: string, includeInactive = false) {
  "use cache";
  cacheTag(`tax-slabs:${tenantId}`);
  cacheLife("minutes");
  let slabs = await prisma.taxSlab.findMany({
    where: {
      tenantId,
      ...(includeInactive ? {} : { isActive: true }),
    },
    include: {
      _count: {
        select: { items: { where: { isActive: true } } },
      },
    },
    orderBy: [{ scheme: "asc" }, { rateBps: "desc" }, { name: "asc" }],
  });

  if (slabs.length === 0) {
    const tenantExists = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (tenantExists) {
      await seedTenantTaxSlabs(prisma, tenantId);
      slabs = await prisma.taxSlab.findMany({
        where: {
          tenantId,
          ...(includeInactive ? {} : { isActive: true }),
        },
        include: {
          _count: {
            select: { items: { where: { isActive: true } } },
          },
        },
        orderBy: [{ scheme: "asc" }, { rateBps: "desc" }, { name: "asc" }],
      });
    }
  }

  return serializeBigInts(slabs);
}

export async function getCachedHomeSnapshot(
  tenantId: string,
  todayStr: string,
  showBooksAndCash: boolean,
  showOwnerSections: boolean
) {
  "use cache";
  cacheTag(`dashboard:${tenantId}`);
  cacheLife("minutes");

  const today = new Date(`${todayStr}T00:00:00.000Z`);
  const monthStart = new Date(`${todayStr.slice(0, 7)}-01T00:00:00.000Z`);
  const curYear = Number(todayStr.slice(0, 4));
  const curMonth = Number(todayStr.slice(5, 7));

  const [
    newPhonesInStock,
    usedPhonesInStock,
    accessoriesAgg,
    emiAgg,
    partyCount,
    openRepairsCount,
    readyRepairsCount,
    tb,
    salesBuckets,
    cashBankAccounts,
    recentSales,
    outstanding,
    staffSummary,
  ] = await Promise.all([
    prisma.phoneUnit.count({
      where: { tenantId, status: "IN_STOCK", itemType: "NEW_PHONE" },
    }),
    prisma.phoneUnit.count({
      where: { tenantId, status: "IN_STOCK", itemType: "USED_PHONE" },
    }),
    prisma.itemMaster.aggregate({
      where: { tenantId, itemType: "ACCESSORY", isActive: true },
      _sum: { stockQty: true },
    }),
    prisma.emiRecord.aggregate({
      where: { tenantId, isSettled: false },
      _count: { id: true },
      _sum: { principalPaise: true },
    }),
    prisma.party.count({ where: { tenantId, isActive: true } }),
    prisma.repairJobCard.count({
      where: { tenantId, status: { in: ["RECEIVED", "IN_REPAIR", "READY"] } },
    }),
    prisma.repairJobCard.count({ where: { tenantId, status: "READY" } }),
    showBooksAndCash ? getTrialBalance(tenantId) : Promise.resolve({ netDifferencePaise: 0n }),
    getSalesSummaryBuckets(tenantId, today, monthStart),
    showBooksAndCash
      ? prisma.ledgerAccount.findMany({
          where: { tenantId, subGroup: { in: ["CASH", "BANK"] }, isActive: true },
          select: { id: true, code: true, name: true },
          orderBy: { code: "asc" },
        })
      : Promise.resolve([]),
    prisma.voucher.findMany({
      where: { tenantId, voucherType: "SALES" },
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
    showOwnerSections
      ? getOutstandingReport(tenantId, today)
      : Promise.resolve({
          receivables: [],
          payables: [],
          partyWise: [],
          partySummary: {
            customerReceivablePaise: 0n,
            customerReceivableCount: 0,
            customerAdvancePaise: 0n,
            supplierPayablePaise: 0n,
            supplierPayableCount: 0,
            supplierAdvancePaise: 0n,
          },
        }),
    showOwnerSections
      ? Promise.all([
          prisma.staffMember.count({ where: { tenantId, isActive: true } }),
          prisma.staffPayroll.aggregate({
            where: { tenantId, year: curYear, month: curMonth, status: "GENERATED" },
            _count: { id: true },
            _sum: { netPayablePaise: true },
          }),
          prisma.staffPayroll.aggregate({
            where: { tenantId, year: curYear, month: curMonth, status: "PAID" },
            _sum: { paidPaise: true },
          }),
          prisma.staffAdvance.aggregate({
            where: { tenantId, isSettled: false },
            _sum: { amountPaise: true },
          }),
        ]).catch(() => null)
      : Promise.resolve(null),
  ]);

  let cashBankList: Array<{ id: string; code: string; name: string; balancePaise: string }> = [];
  let cashBankTotalPaise = 0n;
  if (showBooksAndCash && cashBankAccounts.length > 0) {
    const cashBankIds = cashBankAccounts.map((a) => a.id);
    const grouped = await prisma.ledgerEntry.groupBy({
      by: ["accountId"],
      where: { tenantId, accountId: { in: cashBankIds } },
      _sum: { debitPaise: true, creditPaise: true },
    });
    const balById = new Map(
      grouped.map((row) => [
        row.accountId,
        (row._sum.debitPaise ?? 0n) - (row._sum.creditPaise ?? 0n),
      ])
    );
    cashBankList = cashBankAccounts.map((acc) => {
      const bal = balById.get(acc.id) ?? 0n;
      cashBankTotalPaise += bal;
      return {
        id: acc.id,
        code: acc.code,
        name: acc.name,
        balancePaise: bal.toString(),
      };
    });
  }

  const receivablesCount = showOwnerSections
    ? outstanding.partySummary.customerReceivableCount
    : 0;
  const receivablesPaise = showOwnerSections
    ? outstanding.partySummary.customerReceivablePaise
    : 0n;
  const payablesCount = showOwnerSections
    ? outstanding.partySummary.supplierPayableCount
    : 0;
  const payablesPaise = showOwnerSections
    ? outstanding.partySummary.supplierPayablePaise
    : 0n;

  const activeStaffCount = staffSummary ? staffSummary[0] : 0;
  const pendingPayrollCount = staffSummary ? staffSummary[1]._count.id : 0;
  const pendingPayrollPaise = staffSummary
    ? (staffSummary[1]._sum.netPayablePaise ?? 0n)
    : 0n;
  const paidPayrollPaise = staffSummary
    ? (staffSummary[2]._sum.paidPaise ?? 0n)
    : 0n;
  const pendingAdvancePaise = staffSummary
    ? (staffSummary[3]._sum.amountPaise ?? 0n)
    : 0n;

  return serializeBigInts({
    newPhonesInStock,
    usedPhonesInStock,
    accessoryUnits: accessoriesAgg._sum.stockQty ?? 0,
    pendingEmiCount: emiAgg._count.id,
    pendingEmiPaise: (emiAgg._sum.principalPaise ?? 0n).toString(),
    receivablesCount,
    receivablesPaise: receivablesPaise.toString(),
    payablesCount,
    payablesPaise: payablesPaise.toString(),
    activeStaffCount,
    pendingPayrollCount,
    pendingPayrollPaise: pendingPayrollPaise.toString(),
    paidPayrollPaise: paidPayrollPaise.toString(),
    pendingAdvancePaise: pendingAdvancePaise.toString(),
    partyCount,
    openRepairsCount,
    readyRepairsCount,
    tbNet: tb.netDifferencePaise.toString(),
    cashBankTotalPaise: cashBankTotalPaise.toString(),
    cashBankList,
    todaySales: salesBuckets.today,
    monthSales: salesBuckets.month,
    allTimeSales: salesBuckets.allTime,
    recentSales: recentSales.map((s) => ({
      id: s.id,
      voucherNumber: s.voucherNumber,
      voucherDate: s.voucherDate.toISOString().slice(0, 10),
      totalPaise: s.totalPaise.toString(),
      partyName: s.party?.name ?? "Walk-in Customer",
    })),
  });
}

export async function getCachedTrialBalance(tenantId: string, asOfStr?: string) {
  "use cache";
  cacheTag(`reports:${tenantId}`);
  cacheLife("minutes");
  const asOfDate = asOfStr ? new Date(`${asOfStr}T00:00:00.000Z`) : undefined;
  const trialBalance = await getTrialBalance(tenantId, asOfDate);
  return serializeBigInts(trialBalance);
}

export async function getCachedBusinessReportSection(
  tenantId: string,
  section: string | null,
  fromStr?: string,
  toStr?: string
) {
  "use cache";
  cacheTag(`reports:${tenantId}`);
  cacheLife("minutes");

  const fromDate = fromStr ? new Date(`${fromStr}T00:00:00.000Z`) : undefined;
  const toDate = toStr ? new Date(`${toStr}T00:00:00.000Z`) : undefined;

  if (section === "sales") {
    const [salesByType, usedPhoneMargins, itemMargins] = await Promise.all([
      getSalesByItemType(tenantId, fromDate, toDate),
      getUsedPhoneMarginReport(tenantId),
      getItemMarginReport(tenantId, fromDate, toDate),
    ]);
    return serializeBigInts({ salesByType, usedPhoneMargins, itemMargins });
  }

  if (section === "stock") {
    const stock = await getStockReport(tenantId);
    return serializeBigInts({ stock });
  }

  if (section === "outstanding") {
    const [outstanding, pendingEmi] = await Promise.all([
      getOutstandingReport(tenantId),
      prisma.emiRecord.findMany({
        where: { tenantId, isSettled: false },
        include: {
          financeCompany: { select: { name: true } },
          saleVoucher: { select: { voucherNumber: true, voucherDate: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);
    return serializeBigInts({ outstanding, pendingEmi });
  }

  if (section === "financials") {
    const financials = await getPnlAndBalanceSheet(tenantId);
    return serializeBigInts({ financials });
  }

  if (section === "gst") {
    const gst = await getGstSummary(tenantId, fromDate, toDate);
    return serializeBigInts({ gst });
  }

  if (section === "repairs") {
    const repairsAndReturns = await getRepairAndReturnsReport(tenantId);
    return serializeBigInts({ repairsAndReturns });
  }

  const [
    salesByType,
    usedPhoneMargins,
    itemMargins,
    stock,
    outstanding,
    pendingEmi,
    financials,
    gst,
    repairsAndReturns,
  ] = await Promise.all([
    getSalesByItemType(tenantId, fromDate, toDate),
    getUsedPhoneMarginReport(tenantId),
    getItemMarginReport(tenantId, fromDate, toDate),
    getStockReport(tenantId),
    getOutstandingReport(tenantId),
    prisma.emiRecord.findMany({
      where: { tenantId, isSettled: false },
      include: {
        financeCompany: { select: { name: true } },
        saleVoucher: { select: { voucherNumber: true, voucherDate: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    getPnlAndBalanceSheet(tenantId),
    getGstSummary(tenantId, fromDate, toDate),
    getRepairAndReturnsReport(tenantId),
  ]);

  return serializeBigInts({
    salesByType,
    usedPhoneMargins,
    itemMargins,
    stock,
    outstanding,
    pendingEmi,
    financials,
    gst,
    repairsAndReturns,
  });
}
