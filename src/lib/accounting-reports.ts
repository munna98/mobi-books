import { AccountType, PrismaClient, VoucherType } from "@prisma/client";
import { prisma } from "./prisma";

export interface TrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  accountType: AccountType;
  debitTotalPaise: bigint;
  creditTotalPaise: bigint;
  closingDebitPaise: bigint;
  closingCreditPaise: bigint;
}

export interface TrialBalanceResult {
  rows: TrialBalanceRow[];
  totalDebitPaise: bigint;
  totalCreditPaise: bigint;
  totalClosingDebitPaise: bigint;
  totalClosingCreditPaise: bigint;
  netDifferencePaise: bigint;
}

export async function getTrialBalance(
  tenantId: string,
  asOfDate?: Date,
  client: PrismaClient = prisma
): Promise<TrialBalanceResult> {
  const [accounts, grouped] = await Promise.all([
    client.ledgerAccount.findMany({
      where: { tenantId, isActive: true },
      orderBy: { code: "asc" },
    }),
    client.ledgerEntry.groupBy({
      by: ["accountId"],
      where: {
        tenantId,
        ...(asOfDate
          ? {
              voucher: {
                voucherDate: { lte: asOfDate },
              },
            }
          : {}),
      },
      _sum: {
        debitPaise: true,
        creditPaise: true,
      },
    }),
  ]);

  const sumByAccount = new Map<string, { debit: bigint; credit: bigint }>();
  for (const row of grouped) {
    sumByAccount.set(row.accountId, {
      debit: row._sum.debitPaise ?? 0n,
      credit: row._sum.creditPaise ?? 0n,
    });
  }

  const rows: TrialBalanceRow[] = [];
  let totalDebitPaise = 0n;
  let totalCreditPaise = 0n;
  let totalClosingDebitPaise = 0n;
  let totalClosingCreditPaise = 0n;

  for (const acc of accounts) {
    const sums = sumByAccount.get(acc.id) ?? { debit: 0n, credit: 0n };
    if (sums.debit === 0n && sums.credit === 0n) continue;

    const net = sums.debit - sums.credit;
    const closingDebitPaise = net > 0n ? net : 0n;
    const closingCreditPaise = net < 0n ? -net : 0n;

    totalDebitPaise += sums.debit;
    totalCreditPaise += sums.credit;
    totalClosingDebitPaise += closingDebitPaise;
    totalClosingCreditPaise += closingCreditPaise;

    rows.push({
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      accountType: acc.accountType,
      debitTotalPaise: sums.debit,
      creditTotalPaise: sums.credit,
      closingDebitPaise,
      closingCreditPaise,
    });
  }

  return {
    rows,
    totalDebitPaise,
    totalCreditPaise,
    totalClosingDebitPaise,
    totalClosingCreditPaise,
    netDifferencePaise: totalClosingDebitPaise - totalClosingCreditPaise,
  };
}

export async function getDayBook(
  tenantId: string,
  fromDate: Date,
  toDate: Date,
  voucherType?: VoucherType,
  client: PrismaClient = prisma
) {
  return client.voucher.findMany({
    where: {
      tenantId,
      voucherDate: {
        gte: fromDate,
        lte: toDate,
      },
      ...(voucherType ? { voucherType } : {}),
    },
    include: {
      party: true,
      ledgerEntries: {
        include: {
          account: true,
          party: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: [{ voucherDate: "asc" }, { createdAt: "asc" }],
  });
}

export interface LedgerStatementRow {
  entryId: string;
  voucherId: string;
  voucherNumber: string;
  voucherType: VoucherType;
  voucherDate: Date;
  partyName: string | null;
  narration: string | null;
  debitPaise: bigint;
  creditPaise: bigint;
  runningBalancePaise: bigint; // positive = Dr, negative = Cr
}

export async function getLedgerStatement(
  tenantId: string,
  accountId: string,
  fromDate?: Date,
  toDate?: Date,
  partyId?: string,
  client: PrismaClient = prisma
) {
  const account = await client.ledgerAccount.findUnique({
    where: { id: accountId },
  });
  if (!account || account.tenantId !== tenantId) {
    throw new Error("Ledger account not found.");
  }

  let openingBalancePaise = 0n;
  if (fromDate) {
    const prior = await client.ledgerEntry.aggregate({
      where: {
        tenantId,
        accountId,
        ...(partyId ? { partyId } : {}),
        voucher: { voucherDate: { lt: fromDate } },
      },
      _sum: {
        debitPaise: true,
        creditPaise: true,
      },
    });
    openingBalancePaise =
      (prior._sum.debitPaise ?? 0n) - (prior._sum.creditPaise ?? 0n);
  }

  const entries = await client.ledgerEntry.findMany({
    where: {
      tenantId,
      accountId,
      ...(partyId ? { partyId } : {}),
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
    include: {
      voucher: true,
      party: true,
    },
    orderBy: [
      { voucher: { voucherDate: "asc" } },
      { voucher: { createdAt: "asc" } },
      { createdAt: "asc" },
    ],
  });

  let running = openingBalancePaise;
  const rows: LedgerStatementRow[] = entries.map((e) => {
    running += e.debitPaise - e.creditPaise;
    return {
      entryId: e.id,
      voucherId: e.voucherId,
      voucherNumber: e.voucher.voucherNumber,
      voucherType: e.voucher.voucherType,
      voucherDate: e.voucher.voucherDate,
      partyName: e.party?.name ?? null,
      narration: e.narration ?? e.voucher.narration ?? null,
      debitPaise: e.debitPaise,
      creditPaise: e.creditPaise,
      runningBalancePaise: running,
    };
  });

  return {
    account,
    openingBalancePaise,
    closingBalancePaise: running,
    rows,
  };
}

export async function getPendingBills(
  tenantId: string,
  partyId: string,
  kind: "RECEIVABLE" | "PAYABLE",
  client: PrismaClient = prisma
) {
  const targetType: VoucherType = kind === "RECEIVABLE" ? "SALES" : "PURCHASE";

  const bills = await client.$queryRaw<
    Array<{
      voucherId: string;
      voucherNumber: string;
      voucherDate: Date;
      totalPaise: bigint;
      allocatedPaise: bigint;
    }>
  >`
    SELECT
      v."id" AS "voucherId",
      v."voucherNumber" AS "voucherNumber",
      v."voucherDate" AS "voucherDate",
      pba."partyAmountPaise"::bigint AS "totalPaise",
      COALESCE(als."allocatedPaise", 0)::bigint AS "allocatedPaise"
    FROM "vouchers" v
    JOIN (
      SELECT
        le."voucherId",
        COALESCE(
          SUM(CASE WHEN ${targetType} = 'SALES' THEN le."debitPaise" ELSE le."creditPaise" END),
          0
        )::bigint AS "partyAmountPaise"
      FROM "ledger_entries" le
      JOIN "vouchers" v2 ON v2."id" = le."voucherId"
      JOIN "parties" p2 ON p2."id" = v2."partyId"
      WHERE v2."tenantId" = ${tenantId}
        AND v2."partyId" = ${partyId}
        AND v2."voucherType"::text = ${targetType}
        AND le."partyId" = v2."partyId"
        AND le."accountId" = p2."accountId"
      GROUP BY le."voucherId"
    ) pba ON pba."voucherId" = v."id"
    LEFT JOIN (
      SELECT
        ba."targetVoucherId" AS "voucherId",
        COALESCE(SUM(ba."amountPaise"), 0)::bigint AS "allocatedPaise"
      FROM "bill_allocations" ba
      WHERE ba."tenantId" = ${tenantId}
        AND ba."partyId" = ${partyId}
        AND ba."targetVoucherId" IS NOT NULL
      GROUP BY ba."targetVoucherId"
    ) als ON als."voucherId" = v."id"
    WHERE v."tenantId" = ${tenantId}
      AND v."partyId" = ${partyId}
      AND v."voucherType"::text = ${targetType}
      AND pba."partyAmountPaise" > COALESCE(als."allocatedPaise", 0)
    ORDER BY v."voucherDate" ASC
  `;

  return bills.map((bill) => {
    const totalPaise = BigInt(bill.totalPaise);
    const allocatedPaise = BigInt(bill.allocatedPaise);
    return {
      voucherId: bill.voucherId,
      voucherNumber: bill.voucherNumber,
      voucherDate:
        bill.voucherDate instanceof Date ? bill.voucherDate : new Date(bill.voucherDate),
      totalPaise,
      allocatedPaise,
      pendingPaise: totalPaise - allocatedPaise,
    };
  });
}
