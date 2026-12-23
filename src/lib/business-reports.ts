import { ItemType, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { getTenantConfig } from "./tenant";

function ageBucket(days: number): "0-30" | "31-60" | "61-90" | "90+" {
  if (days <= 30) return "0-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}

function diffDays(from: Date, to: Date): number {
  const ms = to.getTime() - from.getTime();
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
}

export async function getSalesByItemType(
  tenantId: string,
  fromDate?: Date,
  toDate?: Date,
  client: PrismaClient = prisma
) {
  const lines = await client.saleLine.findMany({
    where: {
      tenantId,
      ...(fromDate || toDate
        ? {
            voucher: {
              voucherDate: {
                ...(fromDate ? { gte: fromDate } : {}),
                ...(toDate ? { lte: toDate } : {}),
              },
            },
          }
        : {}),
    },
  });

  const types: ItemType[] = ["NEW_PHONE", "USED_PHONE", "ACCESSORY", "SERVICE"];
  const map = new Map<
    ItemType,
    {
      itemType: ItemType;
      qty: number;
      taxablePaise: bigint;
      gstPaise: bigint;
      grossPaise: bigint;
      costPaise: bigint;
      profitPaise: bigint;
    }
  >();

  for (const t of types) {
    map.set(t, {
      itemType: t,
      qty: 0,
      taxablePaise: 0n,
      gstPaise: 0n,
      grossPaise: 0n,
      costPaise: 0n,
      profitPaise: 0n,
    });
  }

  for (const l of lines) {
    const row = map.get(l.itemType)!;
    row.qty += l.quantity;
    row.taxablePaise += l.taxablePaise;
    row.gstPaise += l.cgstPaise + l.sgstPaise + l.igstPaise;
    row.grossPaise += l.totalPaise;
    row.costPaise += l.costPaise;
    row.profitPaise += l.taxablePaise - l.costPaise;
  }

  return Array.from(map.values());
}

export async function getUsedPhoneMarginReport(
  tenantId: string,
  client: PrismaClient = prisma
) {
  const soldLines = await client.saleLine.findMany({
    where: { tenantId, itemType: "USED_PHONE" },
    include: {
      voucher: { select: { voucherNumber: true, voucherDate: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const imeis = soldLines.map((l) => l.imei).filter((x): x is string => Boolean(x));
  const units = await client.phoneUnit.findMany({
    where: { tenantId, imei: { in: imeis } },
  });
  const unitMap = new Map(units.map((u) => [u.imei, u]));

  return soldLines.map((l) => {
    const unit = l.imei ? unitMap.get(l.imei) : undefined;
    const purchaseCostPaise = unit?.purchaseCostPaise ?? l.costPaise;
    const refurbCostPaise = unit?.refurbCostPaise ?? 0n;
    const totalCostPaise = purchaseCostPaise + refurbCostPaise;
    const gstPaise = l.cgstPaise + l.sgstPaise + l.igstPaise;
    return {
      imei: l.imei ?? "—",
      model: l.description,
      voucherNumber: l.voucher.voucherNumber,
      saleDate: l.voucher.voucherDate,
      purchaseCostPaise,
      refurbCostPaise,
      totalCostPaise,
      sellingPricePaise: l.totalPaise,
      marginPaise: l.totalPaise - totalCostPaise,
      gstPaise,
      netProfitPaise: l.taxablePaise - totalCostPaise,
    };
  });
}

export async function getStockReport(
  tenantId: string,
  asOfDate: Date = new Date(),
  client: PrismaClient = prisma
) {
  const [inStockPhones, accessories] = await Promise.all([
    client.phoneUnit.findMany({
      where: { tenantId, status: "IN_STOCK" },
      include: {
        itemMaster: { select: { name: true } },
        purchaseVoucher: { select: { voucherNumber: true, voucherDate: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    client.itemMaster.findMany({
      where: { tenantId, itemType: "ACCESSORY", isActive: true, stockQty: { gt: 0 } },
      orderBy: { name: "asc" },
    }),
  ]);

  const phoneRows = inStockPhones.map((u) => {
    const ageDays = diffDays(u.purchaseVoucher.voucherDate, asOfDate);
    const totalCostPaise = u.purchaseCostPaise + u.refurbCostPaise;
    return {
      imei: u.imei,
      model: u.itemMaster.name,
      itemType: u.itemType,
      purchaseDate: u.purchaseVoucher.voucherDate,
      purchaseVoucher: u.purchaseVoucher.voucherNumber,
      purchaseCostPaise: u.purchaseCostPaise,
      refurbCostPaise: u.refurbCostPaise,
      totalCostPaise,
      ageDays,
      ageBucket: ageBucket(ageDays),
    };
  });

  const accessoryRows = accessories.map((a) => ({
    id: a.id,
    name: a.name,
    sku: a.sku,
    stockQty: a.stockQty,
    avgCostPaise: a.avgCostPaise,
    totalValuePaise: BigInt(a.stockQty) * a.avgCostPaise,
  }));

  return { phoneRows, accessoryRows };
}

export async function getOutstandingReport(
  tenantId: string,
  asOfDate: Date = new Date(),
  client: PrismaClient = prisma
) {
  const [salesBills, purchaseBills] = await Promise.all([
    client.voucher.findMany({
      where: { tenantId, voucherType: "SALES", partyId: { not: null } },
      include: { party: true, allocationsReceived: true },
      orderBy: { voucherDate: "asc" },
    }),
    client.voucher.findMany({
      where: { tenantId, voucherType: "PURCHASE", partyId: { not: null } },
      include: { party: true, allocationsReceived: true },
      orderBy: { voucherDate: "asc" },
    }),
  ]);

  const mapBills = (bills: typeof salesBills) =>
    bills
      .map((b) => {
        const allocated = b.allocationsReceived.reduce((s, a) => s + a.amountPaise, 0n);
        const pendingPaise = b.totalPaise - allocated;
        const ageDays = diffDays(b.voucherDate, asOfDate);
        return {
          voucherId: b.id,
          voucherNumber: b.voucherNumber,
          voucherDate: b.voucherDate,
          partyName: b.party?.name ?? "Unknown",
          partyType: b.party?.partyType ?? "CUSTOMER",
          totalPaise: b.totalPaise,
          allocatedPaise: allocated,
          pendingPaise,
          ageDays,
          ageBucket: ageBucket(ageDays),
        };
      })
      .filter((b) => b.pendingPaise > 0n);

  return {
    receivables: mapBills(salesBills),
    payables: mapBills(purchaseBills),
  };
}

export async function getPnlAndBalanceSheet(
  tenantId: string,
  client: PrismaClient = prisma
) {
  const accounts = await client.ledgerAccount.findMany({
    where: { tenantId, isActive: true },
    orderBy: { code: "asc" },
  });
  const sums = await client.ledgerEntry.groupBy({
    by: ["accountId"],
    where: { tenantId },
    _sum: { debitPaise: true, creditPaise: true },
  });
  const sumMap = new Map(
    sums.map((s) => [
      s.accountId,
      { dr: s._sum.debitPaise ?? 0n, cr: s._sum.creditPaise ?? 0n },
    ])
  );

  const incomeRows: Array<{ code: string; name: string; amountPaise: bigint }> = [];
  const expenseRows: Array<{ code: string; name: string; amountPaise: bigint }> = [];
  const assetRows: Array<{ code: string; name: string; amountPaise: bigint }> = [];
  const liabilityRows: Array<{ code: string; name: string; amountPaise: bigint }> = [];
  const equityRows: Array<{ code: string; name: string; amountPaise: bigint }> = [];

  let totalIncome = 0n;
  let totalExpense = 0n;
  let totalAssets = 0n;
  let totalLiabilities = 0n;
  let totalEquity = 0n;

  for (const acc of accounts) {
    const s = sumMap.get(acc.id) ?? { dr: 0n, cr: 0n };
    if (s.dr === 0n && s.cr === 0n) continue;

    if (acc.accountType === "INCOME") {
      const amt = s.cr - s.dr;
      totalIncome += amt;
      incomeRows.push({ code: acc.code, name: acc.name, amountPaise: amt });
    } else if (acc.accountType === "EXPENSE") {
      const amt = s.dr - s.cr;
      totalExpense += amt;
      expenseRows.push({ code: acc.code, name: acc.name, amountPaise: amt });
    } else if (acc.accountType === "ASSET") {
      const amt = s.dr - s.cr;
      totalAssets += amt;
      assetRows.push({ code: acc.code, name: acc.name, amountPaise: amt });
    } else if (acc.accountType === "LIABILITY") {
      const amt = s.cr - s.dr;
      totalLiabilities += amt;
      liabilityRows.push({ code: acc.code, name: acc.name, amountPaise: amt });
    } else if (acc.accountType === "EQUITY") {
      const amt = s.cr - s.dr;
      totalEquity += amt;
      equityRows.push({ code: acc.code, name: acc.name, amountPaise: amt });
    }
  }

  const netProfitPaise = totalIncome - totalExpense;
  const totalLiabilitiesAndEquity = totalLiabilities + totalEquity + netProfitPaise;

  return {
    pnl: {
      incomeRows,
      expenseRows,
      totalIncomePaise: totalIncome,
      totalExpensePaise: totalExpense,
      netProfitPaise,
    },
    balanceSheet: {
      assetRows,
      liabilityRows,
      equityRows,
      netProfitPaise,
      totalAssetsPaise: totalAssets,
      totalLiabilitiesAndEquityPaise: totalLiabilitiesAndEquity,
      differencePaise: totalAssets - totalLiabilitiesAndEquity,
    },
  };
}

export async function getGstSummary(
  tenantId: string,
  fromDate?: Date,
  toDate?: Date,
  client: PrismaClient = prisma
) {
  const dateFilter = {
    tenantId,
    ...(fromDate || toDate
      ? {
          voucher: {
            voucherDate: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          },
        }
      : {}),
  };

  const [saleLines, purchaseLines, tenantConfig] = await Promise.all([
    client.saleLine.findMany({
      where: dateFilter,
      include: { voucher: { include: { party: true } } },
    }),
    client.purchaseLine.findMany({
      where: dateFilter,
    }),
    getTenantConfig(tenantId, client),
  ]);

  const normalSales = saleLines.filter((l) => l.invoiceType !== "MARGIN_SCHEME");
  const marginSales = saleLines.filter((l) => l.invoiceType === "MARGIN_SCHEME");

  const sumTax = (lines: typeof saleLines) =>
    lines.reduce(
      (acc, l) => ({
        taxablePaise: acc.taxablePaise + l.taxablePaise,
        cgstPaise: acc.cgstPaise + l.cgstPaise,
        sgstPaise: acc.sgstPaise + l.sgstPaise,
        igstPaise: acc.igstPaise + l.igstPaise,
        grossPaise: acc.grossPaise + l.totalPaise,
      }),
      { taxablePaise: 0n, cgstPaise: 0n, sgstPaise: 0n, igstPaise: 0n, grossPaise: 0n }
    );

  const normalSummary = sumTax(normalSales);
  const marginSummary = sumTax(marginSales);
  const b2bNormal = normalSales.filter((l) => Boolean(l.voucher.party?.gstin));
  const b2cNormal = normalSales.filter((l) => !l.voucher.party?.gstin);

  const inputItc = purchaseLines.reduce(
    (acc, p) => ({
      cgstPaise: acc.cgstPaise + p.cgstPaise,
      sgstPaise: acc.sgstPaise + p.sgstPaise,
      igstPaise: acc.igstPaise + p.igstPaise,
    }),
    { cgstPaise: 0n, sgstPaise: 0n, igstPaise: 0n }
  );

  const totalOutCgst = normalSummary.cgstPaise + marginSummary.cgstPaise;
  const totalOutSgst = normalSummary.sgstPaise + marginSummary.sgstPaise;
  const totalOutIgst = normalSummary.igstPaise + marginSummary.igstPaise;

  return {
    isGstRegistered: tenantConfig.isGstRegistered,
    gstin: tenantConfig.gstin,
    gstr1: {
      b2b: sumTax(b2bNormal),
      b2c: sumTax(b2cNormal),
      marginSchemeSeparate: {
        count: marginSales.length,
        ...marginSummary,
        totalMarginPaise: marginSales.reduce((s, l) => s + l.marginPaise, 0n),
      },
    },
    gstr3b: {
      outputNormal: normalSummary,
      outputMarginScheme: marginSummary,
      inputItc,
      netPayable: {
        cgstPaise: totalOutCgst - inputItc.cgstPaise,
        sgstPaise: totalOutSgst - inputItc.sgstPaise,
        igstPaise: totalOutIgst - inputItc.igstPaise,
      },
    },
  };
}

export async function getRepairAndReturnsReport(
  tenantId: string,
  client: PrismaClient = prisma
) {
  const [repairs, returns] = await Promise.all([
    client.repairJobCard.findMany({
      where: { tenantId },
      include: {
        partsUsed: { include: { itemMaster: { select: { name: true } } } },
        deliveryVoucher: { select: { voucherNumber: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    client.voucher.findMany({
      where: { tenantId, voucherType: { in: ["CREDIT_NOTE", "DEBIT_NOTE"] } },
      include: { party: { select: { name: true } } },
      orderBy: { voucherDate: "desc" },
    }),
  ]);

  return { repairs, returns };
}
