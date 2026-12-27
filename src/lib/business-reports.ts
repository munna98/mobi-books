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

export interface ItemMarginRow {
  id: string;
  itemType: ItemType;
  imei: string;
  model: string;
  quantity: number;
  voucherNumber: string;
  saleDate: Date;
  purchaseCostPaise: bigint;
  refurbCostPaise: bigint;
  totalCostPaise: bigint;
  taxablePaise: bigint;
  sellingPricePaise: bigint;
  marginPaise: bigint;
  gstPaise: bigint;
  netProfitPaise: bigint;
}

/**
 * Per-sale-line margin & profit breakdown across all item types (or filtered by itemType/dates).
 */
export async function getItemMarginReport(
  tenantId: string,
  fromDate?: Date,
  toDate?: Date,
  client: PrismaClient = prisma,
  itemType?: ItemType
): Promise<ItemMarginRow[]> {
  const rows = await client.$queryRaw<
    Array<{
      id: string;
      itemType: ItemType;
      imei: string | null;
      model: string;
      quantity: number;
      voucherNumber: string;
      saleDate: Date;
      purchaseCostPaise: bigint;
      refurbCostPaise: bigint;
      sellingPricePaise: bigint;
      taxablePaise: bigint;
      gstPaise: bigint;
    }>
  >`
    SELECT
      sl."id" AS "id",
      sl."itemType" AS "itemType",
      sl."imei" AS "imei",
      sl."description" AS "model",
      sl."quantity"::int AS "quantity",
      v."voucherNumber" AS "voucherNumber",
      v."voucherDate" AS "saleDate",
      COALESCE(pu."purchaseCostPaise", sl."costPaise")::bigint AS "purchaseCostPaise",
      COALESCE(pu."refurbCostPaise", 0)::bigint AS "refurbCostPaise",
      sl."totalPaise"::bigint AS "sellingPricePaise",
      sl."taxablePaise"::bigint AS "taxablePaise",
      (sl."cgstPaise" + sl."sgstPaise" + sl."igstPaise")::bigint AS "gstPaise"
    FROM "sale_lines" sl
    INNER JOIN "vouchers" v ON v."id" = sl."voucherId"
    LEFT JOIN "phone_units" pu ON pu."tenantId" = sl."tenantId" AND pu."imei" = sl."imei"
    WHERE sl."tenantId" = ${tenantId}
      ${itemType ? Prisma.sql`AND sl."itemType" = ${itemType}::"ItemType"` : Prisma.empty}
      ${fromDate ? Prisma.sql`AND v."voucherDate" >= ${fromDate}::date` : Prisma.empty}
      ${toDate ? Prisma.sql`AND v."voucherDate" <= ${toDate}::date` : Prisma.empty}
    ORDER BY v."voucherDate" DESC, sl."createdAt" DESC
  `;

  return rows.map((r) => {
    const purchaseCostPaise = BigInt(r.purchaseCostPaise);
    const refurbCostPaise = BigInt(r.refurbCostPaise);
    const totalCostPaise = purchaseCostPaise + refurbCostPaise;
    const sellingPricePaise = BigInt(r.sellingPricePaise);
    const taxablePaise = BigInt(r.taxablePaise);
    const gstPaise = BigInt(r.gstPaise);
    return {
      id: r.id,
      itemType: r.itemType,
      imei: r.imei ?? "—",
      model: r.model,
      quantity: Number(r.quantity),
      voucherNumber: r.voucherNumber,
      saleDate: r.saleDate instanceof Date ? r.saleDate : new Date(r.saleDate),
      purchaseCostPaise,
      refurbCostPaise,
      totalCostPaise,
      taxablePaise,
      sellingPricePaise,
      marginPaise: sellingPricePaise - totalCostPaise,
      gstPaise,
      netProfitPaise: taxablePaise - totalCostPaise,
    };
  });
}

export async function getUsedPhoneMarginReport(
  tenantId: string,
  client: PrismaClient = prisma
) {
  return getItemMarginReport(tenantId, undefined, undefined, client, "USED_PHONE");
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
  const [rows, partyRows] = await Promise.all([
    client.$queryRaw<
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
        pba."partyAmountPaise" AS "totalPaise",
        COALESCE(als."allocatedPaise", 0)::bigint AS "allocatedPaise"
      FROM "vouchers" v
      JOIN (
        SELECT
          le."voucherId",
          COALESCE(
            SUM(CASE WHEN v2."voucherType" = 'SALES' THEN le."debitPaise" ELSE le."creditPaise" END),
            0
          )::bigint AS "partyAmountPaise"
        FROM "ledger_entries" le
        JOIN "vouchers" v2 ON v2."id" = le."voucherId"
        JOIN "parties" p2 ON p2."id" = v2."partyId"
        WHERE v2."tenantId" = ${tenantId}
          AND v2."voucherType" IN ('SALES', 'PURCHASE')
          AND v2."partyId" IS NOT NULL
          AND le."partyId" = v2."partyId"
          AND le."accountId" = p2."accountId"
        GROUP BY le."voucherId"
      ) pba ON pba."voucherId" = v."id"
      LEFT JOIN "parties" p ON p."id" = v."partyId"
      LEFT JOIN (
        SELECT
          ba."targetVoucherId" AS "voucherId",
          COALESCE(SUM(ba."amountPaise"), 0)::bigint AS "allocatedPaise"
        FROM "bill_allocations" ba
        WHERE ba."tenantId" = ${tenantId}
          AND ba."targetVoucherId" IS NOT NULL
        GROUP BY ba."targetVoucherId"
      ) als ON als."voucherId" = v."id"
      WHERE v."tenantId" = ${tenantId}
        AND v."voucherType" IN ('SALES', 'PURCHASE')
        AND v."partyId" IS NOT NULL
        AND pba."partyAmountPaise" > COALESCE(als."allocatedPaise", 0)
      ORDER BY v."voucherDate" ASC
    `,
    client.$queryRaw<
      Array<{
        partyId: string;
        partyName: string;
        partyType: PartyType;
        phone: string | null;
        accountId: string;
        totalDebitPaise: bigint;
        totalCreditPaise: bigint;
        entryCount: number;
        lastVoucherDate: Date | null;
      }>
    >`
      SELECT
        p."id" AS "partyId",
        p."name" AS "partyName",
        p."partyType"::text AS "partyType",
        p."phone" AS "phone",
        p."accountId" AS "accountId",
        COALESCE(SUM(le."debitPaise"), 0)::bigint AS "totalDebitPaise",
        COALESCE(SUM(le."creditPaise"), 0)::bigint AS "totalCreditPaise",
        COUNT(le."id")::int AS "entryCount",
        MAX(v."voucherDate") AS "lastVoucherDate"
      FROM "parties" p
      JOIN "ledger_entries" le
        ON le."partyId" = p."id"
        AND le."accountId" = p."accountId"
        AND le."tenantId" = ${tenantId}
      JOIN "vouchers" v
        ON v."id" = le."voucherId"
      WHERE p."tenantId" = ${tenantId}
        AND p."isActive" = true
      GROUP BY p."id", p."name", p."partyType", p."phone", p."accountId"
      HAVING COUNT(le."id") > 0
      ORDER BY ABS(COALESCE(SUM(le."debitPaise"), 0) - COALESCE(SUM(le."creditPaise"), 0)) DESC, p."name" ASC
    `,
  ]);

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

  const partyWise = partyRows.map((p) => {
    const totalDebitPaise = BigInt(p.totalDebitPaise);
    const totalCreditPaise = BigInt(p.totalCreditPaise);
    const netBalancePaise = totalDebitPaise - totalCreditPaise;
    return {
      partyId: p.partyId,
      partyName: p.partyName,
      partyType: p.partyType,
      phone: p.phone,
      accountId: p.accountId,
      totalDebitPaise,
      totalCreditPaise,
      netBalancePaise,
      entryCount: Number(p.entryCount),
      lastVoucherDate: p.lastVoucherDate,
    };
  });

  const partySummary = summarizePartyWiseOutstanding(partyWise);

  return { receivables, payables, partyWise, partySummary };
}

export function summarizePartyWiseOutstanding(
  partyWise: Array<{
    partyType: PartyType | string;
    netBalancePaise: bigint | string;
  }>
) {
  let customerReceivablePaise = 0n;
  let customerReceivableCount = 0;
  let customerAdvancePaise = 0n;
  let supplierPayablePaise = 0n;
  let supplierPayableCount = 0;
  let supplierAdvancePaise = 0n;

  for (const p of partyWise) {
    const net = BigInt(p.netBalancePaise);
    if (net === 0n) continue;

    if (p.partyType === "CUSTOMER") {
      if (net > 0n) {
        customerReceivablePaise += net;
        customerReceivableCount += 1;
      } else {
        customerAdvancePaise += -net;
      }
    } else if (p.partyType === "SUPPLIER") {
      if (net < 0n) {
        supplierPayablePaise += -net;
        supplierPayableCount += 1;
      } else {
        supplierAdvancePaise += net;
      }
    } else if (p.partyType === "CUSTOMER_SUPPLIER") {
      if (net > 0n) {
        customerReceivablePaise += net;
        customerReceivableCount += 1;
      } else {
        supplierPayablePaise += -net;
        supplierPayableCount += 1;
      }
    }
  }

  return {
    customerReceivablePaise,
    customerReceivableCount,
    customerAdvancePaise,
    supplierPayablePaise,
    supplierPayableCount,
    supplierAdvancePaise,
  };
}

export async function getPnlAndBalanceSheet(
  tenantId: string,
  client: PrismaClient = prisma
) {
  const [accounts, sums] = await Promise.all([
    client.ledgerAccount.findMany({
      where: { tenantId, isActive: true },
      orderBy: { code: "asc" },
    }),
    client.ledgerEntry.groupBy({
      by: ["accountId"],
      where: { tenantId },
      _sum: { debitPaise: true, creditPaise: true },
    }),
  ]);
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
  const hasDateFilter = Boolean(fromDate || toDate);

  const [saleAggRows, purchaseAggRows, tenantConfig] = await Promise.all([
    client.$queryRaw<
      Array<{
        b2bTaxable: bigint;
        b2bCgst: bigint;
        b2bSgst: bigint;
        b2bIgst: bigint;
        b2bGross: bigint;
        b2cTaxable: bigint;
        b2cCgst: bigint;
        b2cSgst: bigint;
        b2cIgst: bigint;
        b2cGross: bigint;
        marginCount: number;
        marginTaxable: bigint;
        marginCgst: bigint;
        marginSgst: bigint;
        marginIgst: bigint;
        marginGross: bigint;
        marginTotal: bigint;
      }>
    >`
      SELECT
        COALESCE(SUM(sl."taxablePaise") FILTER (WHERE sl."invoiceType" <> 'MARGIN_SCHEME' AND p."gstin" IS NOT NULL AND p."gstin" <> ''), 0)::bigint AS "b2bTaxable",
        COALESCE(SUM(sl."cgstPaise") FILTER (WHERE sl."invoiceType" <> 'MARGIN_SCHEME' AND p."gstin" IS NOT NULL AND p."gstin" <> ''), 0)::bigint AS "b2bCgst",
        COALESCE(SUM(sl."sgstPaise") FILTER (WHERE sl."invoiceType" <> 'MARGIN_SCHEME' AND p."gstin" IS NOT NULL AND p."gstin" <> ''), 0)::bigint AS "b2bSgst",
        COALESCE(SUM(sl."igstPaise") FILTER (WHERE sl."invoiceType" <> 'MARGIN_SCHEME' AND p."gstin" IS NOT NULL AND p."gstin" <> ''), 0)::bigint AS "b2bIgst",
        COALESCE(SUM(sl."totalPaise") FILTER (WHERE sl."invoiceType" <> 'MARGIN_SCHEME' AND p."gstin" IS NOT NULL AND p."gstin" <> ''), 0)::bigint AS "b2bGross",

        COALESCE(SUM(sl."taxablePaise") FILTER (WHERE sl."invoiceType" <> 'MARGIN_SCHEME' AND (p."gstin" IS NULL OR p."gstin" = '')), 0)::bigint AS "b2cTaxable",
        COALESCE(SUM(sl."cgstPaise") FILTER (WHERE sl."invoiceType" <> 'MARGIN_SCHEME' AND (p."gstin" IS NULL OR p."gstin" = '')), 0)::bigint AS "b2cCgst",
        COALESCE(SUM(sl."sgstPaise") FILTER (WHERE sl."invoiceType" <> 'MARGIN_SCHEME' AND (p."gstin" IS NULL OR p."gstin" = '')), 0)::bigint AS "b2cSgst",
        COALESCE(SUM(sl."igstPaise") FILTER (WHERE sl."invoiceType" <> 'MARGIN_SCHEME' AND (p."gstin" IS NULL OR p."gstin" = '')), 0)::bigint AS "b2cIgst",
        COALESCE(SUM(sl."totalPaise") FILTER (WHERE sl."invoiceType" <> 'MARGIN_SCHEME' AND (p."gstin" IS NULL OR p."gstin" = '')), 0)::bigint AS "b2cGross",

        COUNT(*) FILTER (WHERE sl."invoiceType" = 'MARGIN_SCHEME')::int AS "marginCount",
        COALESCE(SUM(sl."taxablePaise") FILTER (WHERE sl."invoiceType" = 'MARGIN_SCHEME'), 0)::bigint AS "marginTaxable",
        COALESCE(SUM(sl."cgstPaise") FILTER (WHERE sl."invoiceType" = 'MARGIN_SCHEME'), 0)::bigint AS "marginCgst",
        COALESCE(SUM(sl."sgstPaise") FILTER (WHERE sl."invoiceType" = 'MARGIN_SCHEME'), 0)::bigint AS "marginSgst",
        COALESCE(SUM(sl."igstPaise") FILTER (WHERE sl."invoiceType" = 'MARGIN_SCHEME'), 0)::bigint AS "marginIgst",
        COALESCE(SUM(sl."totalPaise") FILTER (WHERE sl."invoiceType" = 'MARGIN_SCHEME'), 0)::bigint AS "marginGross",
        COALESCE(SUM(sl."marginPaise") FILTER (WHERE sl."invoiceType" = 'MARGIN_SCHEME'), 0)::bigint AS "marginTotal"
      FROM "sale_lines" sl
      INNER JOIN "vouchers" v ON v."id" = sl."voucherId"
      LEFT JOIN "parties" p ON p."id" = v."partyId"
      WHERE sl."tenantId" = ${tenantId}
        ${fromDate ? Prisma.sql`AND v."voucherDate" >= ${fromDate}::date` : Prisma.empty}
        ${toDate ? Prisma.sql`AND v."voucherDate" <= ${toDate}::date` : Prisma.empty}
    `,
    client.$queryRaw<
      Array<{
        cgstPaise: bigint;
        sgstPaise: bigint;
        igstPaise: bigint;
      }>
    >`
      SELECT
        COALESCE(SUM(pl."cgstPaise"), 0)::bigint AS "cgstPaise",
        COALESCE(SUM(pl."sgstPaise"), 0)::bigint AS "sgstPaise",
        COALESCE(SUM(pl."igstPaise"), 0)::bigint AS "igstPaise"
      FROM "purchase_lines" pl
      ${
        hasDateFilter
          ? Prisma.sql`INNER JOIN "vouchers" v ON v."id" = pl."voucherId"`
          : Prisma.empty
      }
      WHERE pl."tenantId" = ${tenantId}
        ${fromDate ? Prisma.sql`AND v."voucherDate" >= ${fromDate}::date` : Prisma.empty}
        ${toDate ? Prisma.sql`AND v."voucherDate" <= ${toDate}::date` : Prisma.empty}
    `,
    getTenantConfig(tenantId, client),
  ]);

  const s = saleAggRows[0];
  const p = purchaseAggRows[0];

  const b2b = {
    taxablePaise: BigInt(s?.b2bTaxable ?? 0),
    cgstPaise: BigInt(s?.b2bCgst ?? 0),
    sgstPaise: BigInt(s?.b2bSgst ?? 0),
    igstPaise: BigInt(s?.b2bIgst ?? 0),
    grossPaise: BigInt(s?.b2bGross ?? 0),
  };
  const b2c = {
    taxablePaise: BigInt(s?.b2cTaxable ?? 0),
    cgstPaise: BigInt(s?.b2cCgst ?? 0),
    sgstPaise: BigInt(s?.b2cSgst ?? 0),
    igstPaise: BigInt(s?.b2cIgst ?? 0),
    grossPaise: BigInt(s?.b2cGross ?? 0),
  };
  const normalSummary = {
    taxablePaise: b2b.taxablePaise + b2c.taxablePaise,
    cgstPaise: b2b.cgstPaise + b2c.cgstPaise,
    sgstPaise: b2b.sgstPaise + b2c.sgstPaise,
    igstPaise: b2b.igstPaise + b2c.igstPaise,
    grossPaise: b2b.grossPaise + b2c.grossPaise,
  };
  const marginSummary = {
    taxablePaise: BigInt(s?.marginTaxable ?? 0),
    cgstPaise: BigInt(s?.marginCgst ?? 0),
    sgstPaise: BigInt(s?.marginSgst ?? 0),
    igstPaise: BigInt(s?.marginIgst ?? 0),
    grossPaise: BigInt(s?.marginGross ?? 0),
  };

  const inputItc = {
    cgstPaise: BigInt(p?.cgstPaise ?? 0),
    sgstPaise: BigInt(p?.sgstPaise ?? 0),
    igstPaise: BigInt(p?.igstPaise ?? 0),
  };

  const totalOutCgst = normalSummary.cgstPaise + marginSummary.cgstPaise;
  const totalOutSgst = normalSummary.sgstPaise + marginSummary.sgstPaise;
  const totalOutIgst = normalSummary.igstPaise + marginSummary.igstPaise;

  return {
    isGstRegistered: tenantConfig.isGstRegistered,
    gstin: tenantConfig.gstin,
    gstr1: {
      b2b,
      b2c,
      marginSchemeSeparate: {
        count: Number(s?.marginCount ?? 0),
        ...marginSummary,
        totalMarginPaise: BigInt(s?.marginTotal ?? 0),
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
