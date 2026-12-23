import { ItemType, PartyType, Prisma, PrismaClient } from "@prisma/client";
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

export interface SalesByItemTypeRow {
  itemType: ItemType;
  qty: number;
  taxablePaise: bigint;
  gstPaise: bigint;
  grossPaise: bigint;
  costPaise: bigint;
  profitPaise: bigint;
}

const ITEM_TYPES: ItemType[] = ["NEW_PHONE", "USED_PHONE", "ACCESSORY", "SERVICE"];

function emptySalesMap() {
  const map = new Map<ItemType, SalesByItemTypeRow>();
  for (const t of ITEM_TYPES) {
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
  return map;
}

export async function getSalesByItemType(
  tenantId: string,
  fromDate?: Date,
  toDate?: Date,
  client: PrismaClient = prisma
): Promise<SalesByItemTypeRow[]> {
  const rows = await client.$queryRaw<
    Array<{
      itemType: ItemType;
      qty: number;
      taxablePaise: bigint;
      gstPaise: bigint;
      grossPaise: bigint;
      costPaise: bigint;
      profitPaise: bigint;
    }>
  >`
    SELECT
      sl."itemType" AS "itemType",
      COALESCE(SUM(sl."quantity"), 0)::int AS "qty",
      COALESCE(SUM(sl."taxablePaise"), 0)::bigint AS "taxablePaise",
      COALESCE(SUM(sl."cgstPaise" + sl."sgstPaise" + sl."igstPaise"), 0)::bigint AS "gstPaise",
      COALESCE(SUM(sl."totalPaise"), 0)::bigint AS "grossPaise",
      COALESCE(SUM(sl."costPaise"), 0)::bigint AS "costPaise",
      COALESCE(SUM(sl."taxablePaise" - sl."costPaise"), 0)::bigint AS "profitPaise"
    FROM "sale_lines" sl
    ${
      fromDate || toDate
        ? Prisma.sql`INNER JOIN "vouchers" v ON v."id" = sl."voucherId"`
        : Prisma.empty
    }
    WHERE sl."tenantId" = ${tenantId}
      ${fromDate ? Prisma.sql`AND v."voucherDate" >= ${fromDate}::date` : Prisma.empty}
      ${toDate ? Prisma.sql`AND v."voucherDate" <= ${toDate}::date` : Prisma.empty}
    GROUP BY sl."itemType"
  `;

  const map = emptySalesMap();
  for (const r of rows) {
    map.set(r.itemType, {
      itemType: r.itemType,
      qty: Number(r.qty),
      taxablePaise: BigInt(r.taxablePaise),
      gstPaise: BigInt(r.gstPaise),
      grossPaise: BigInt(r.grossPaise),
      costPaise: BigInt(r.costPaise),
      profitPaise: BigInt(r.profitPaise),
    });
  }

  return Array.from(map.values());
}

/**
 * Fetches Today, Month-to-Date, and All-Time sales grouped by itemType
 * in a single PostgreSQL scan using conditional FILTER aggregation.
 */
export async function getSalesSummaryBuckets(
  tenantId: string,
  today: Date,
  monthStart: Date,
  client: PrismaClient = prisma
): Promise<{
  today: SalesByItemTypeRow[];
  month: SalesByItemTypeRow[];
  allTime: SalesByItemTypeRow[];
}> {
  const rows = await client.$queryRaw<
    Array<{
      itemType: ItemType;
      todayQty: number;
      todayTaxable: bigint;
      todayGst: bigint;
      todayGross: bigint;
      todayCost: bigint;
      todayProfit: bigint;
      monthQty: number;
      monthTaxable: bigint;
      monthGst: bigint;
      monthGross: bigint;
      monthCost: bigint;
      monthProfit: bigint;
      allQty: number;
      allTaxable: bigint;
      allGst: bigint;
      allGross: bigint;
      allCost: bigint;
      allProfit: bigint;
    }>
  >`
    SELECT
      sl."itemType" AS "itemType",
      COALESCE(SUM(sl."quantity") FILTER (WHERE v."voucherDate" = ${today}::date), 0)::int AS "todayQty",
      COALESCE(SUM(sl."taxablePaise") FILTER (WHERE v."voucherDate" = ${today}::date), 0)::bigint AS "todayTaxable",
      COALESCE(SUM(sl."cgstPaise" + sl."sgstPaise" + sl."igstPaise") FILTER (WHERE v."voucherDate" = ${today}::date), 0)::bigint AS "todayGst",
      COALESCE(SUM(sl."totalPaise") FILTER (WHERE v."voucherDate" = ${today}::date), 0)::bigint AS "todayGross",
      COALESCE(SUM(sl."costPaise") FILTER (WHERE v."voucherDate" = ${today}::date), 0)::bigint AS "todayCost",
      COALESCE(SUM(sl."taxablePaise" - sl."costPaise") FILTER (WHERE v."voucherDate" = ${today}::date), 0)::bigint AS "todayProfit",

      COALESCE(SUM(sl."quantity") FILTER (WHERE v."voucherDate" >= ${monthStart}::date AND v."voucherDate" <= ${today}::date), 0)::int AS "monthQty",
      COALESCE(SUM(sl."taxablePaise") FILTER (WHERE v."voucherDate" >= ${monthStart}::date AND v."voucherDate" <= ${today}::date), 0)::bigint AS "monthTaxable",
      COALESCE(SUM(sl."cgstPaise" + sl."sgstPaise" + sl."igstPaise") FILTER (WHERE v."voucherDate" >= ${monthStart}::date AND v."voucherDate" <= ${today}::date), 0)::bigint AS "monthGst",
      COALESCE(SUM(sl."totalPaise") FILTER (WHERE v."voucherDate" >= ${monthStart}::date AND v."voucherDate" <= ${today}::date), 0)::bigint AS "monthGross",
      COALESCE(SUM(sl."costPaise") FILTER (WHERE v."voucherDate" >= ${monthStart}::date AND v."voucherDate" <= ${today}::date), 0)::bigint AS "monthCost",
      COALESCE(SUM(sl."taxablePaise" - sl."costPaise") FILTER (WHERE v."voucherDate" >= ${monthStart}::date AND v."voucherDate" <= ${today}::date), 0)::bigint AS "monthProfit",

      COALESCE(SUM(sl."quantity"), 0)::int AS "allQty",
      COALESCE(SUM(sl."taxablePaise"), 0)::bigint AS "allTaxable",
      COALESCE(SUM(sl."cgstPaise" + sl."sgstPaise" + sl."igstPaise"), 0)::bigint AS "allGst",
      COALESCE(SUM(sl."totalPaise"), 0)::bigint AS "allGross",
      COALESCE(SUM(sl."costPaise"), 0)::bigint AS "allCost",
      COALESCE(SUM(sl."taxablePaise" - sl."costPaise"), 0)::bigint AS "allProfit"
    FROM "sale_lines" sl
    INNER JOIN "vouchers" v ON v."id" = sl."voucherId"
    WHERE sl."tenantId" = ${tenantId}
    GROUP BY sl."itemType"
  `;

  const todayMap = emptySalesMap();
  const monthMap = emptySalesMap();
  const allMap = emptySalesMap();

  for (const r of rows) {
    todayMap.set(r.itemType, {
      itemType: r.itemType,
      qty: Number(r.todayQty),
      taxablePaise: BigInt(r.todayTaxable),
      gstPaise: BigInt(r.todayGst),
      grossPaise: BigInt(r.todayGross),
      costPaise: BigInt(r.todayCost),
      profitPaise: BigInt(r.todayProfit),
    });
    monthMap.set(r.itemType, {
      itemType: r.itemType,
      qty: Number(r.monthQty),
      taxablePaise: BigInt(r.monthTaxable),
      gstPaise: BigInt(r.monthGst),
      grossPaise: BigInt(r.monthGross),
      costPaise: BigInt(r.monthCost),
      profitPaise: BigInt(r.monthProfit),
    });
    allMap.set(r.itemType, {
      itemType: r.itemType,
      qty: Number(r.allQty),
      taxablePaise: BigInt(r.allTaxable),
      gstPaise: BigInt(r.allGst),
      grossPaise: BigInt(r.allGross),
      costPaise: BigInt(r.allCost),
      profitPaise: BigInt(r.allProfit),
    });
  }

  return {
    today: Array.from(todayMap.values()),
    month: Array.from(monthMap.values()),
    allTime: Array.from(allMap.values()),
  };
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
  const rows = await client.$queryRaw<
    Array<{
      voucherId: string;
      voucherNumber: string;
      voucherDate: Date;
      voucherType: "SALES" | "PURCHASE";
      partyName: string | null;
      partyType: PartyType | null;
      totalPaise: bigint;
      allocatedPaise: bigint;
    }>
  >`
    SELECT
      v."id" AS "voucherId",
      v."voucherNumber" AS "voucherNumber",
      v."voucherDate" AS "voucherDate",
      v."voucherType"::text AS "voucherType",
      p."name" AS "partyName",
      p."partyType" AS "partyType",
      v."totalPaise" AS "totalPaise",
      COALESCE(SUM(ba."amountPaise"), 0)::bigint AS "allocatedPaise"
    FROM "vouchers" v
    LEFT JOIN "parties" p ON p."id" = v."partyId"
    LEFT JOIN "bill_allocations" ba ON ba."targetVoucherId" = v."id"
    WHERE v."tenantId" = ${tenantId}
      AND v."voucherType" IN ('SALES', 'PURCHASE')
      AND v."partyId" IS NOT NULL
    GROUP BY v."id", p."name", p."partyType"
    HAVING v."totalPaise" > COALESCE(SUM(ba."amountPaise"), 0)
    ORDER BY v."voucherDate" ASC
  `;

  const receivables = [];
  const payables = [];

  for (const r of rows) {
    const totalPaise = BigInt(r.totalPaise);
    const allocatedPaise = BigInt(r.allocatedPaise);
    const pendingPaise = totalPaise - allocatedPaise;
    const voucherDate =
      r.voucherDate instanceof Date ? r.voucherDate : new Date(r.voucherDate);
    const ageDays = diffDays(voucherDate, asOfDate);
    const item = {
      voucherId: r.voucherId,
      voucherNumber: r.voucherNumber,
      voucherDate,
      partyName: r.partyName ?? "Unknown",
      partyType: r.partyType ?? ("CUSTOMER" as PartyType),
      totalPaise,
      allocatedPaise,
      pendingPaise,
      ageDays,
      ageBucket: ageBucket(ageDays),
    };
    if (r.voucherType === "SALES") {
      receivables.push(item);
    } else {
      payables.push(item);
    }
  }

  return { receivables, payables };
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
