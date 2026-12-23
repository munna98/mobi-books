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
  const accounts = await client.ledgerAccount.findMany({
    where: { tenantId, isActive: true },
    orderBy: { code: "asc" },
  });

  const grouped = await client.ledgerEntry.groupBy({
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
  });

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

  const bills = await client.voucher.findMany({
    where: {
      tenantId,
      partyId,
      voucherType: targetType,
    },
    include: {
      allocationsReceived: true,
    },
    orderBy: { voucherDate: "asc" },
  });

  return bills
    .map((bill) => {
      const allocatedPaise = bill.allocationsReceived.reduce(
        (sum, a) => sum + a.amountPaise,
        0n
      );
      const pendingPaise = bill.totalPaise - allocatedPaise;
      return {
        voucherId: bill.id,
        voucherNumber: bill.voucherNumber,
        voucherDate: bill.voucherDate,
        totalPaise: bill.totalPaise,
        allocatedPaise,
        pendingPaise,
      };
    })
    .filter((b) => b.pendingPaise > 0n);
}
