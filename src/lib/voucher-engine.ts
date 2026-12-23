import {
  AllocationType,
  Prisma,
  PrismaClient,
  VoucherType,
} from "@prisma/client";
import { prisma } from "./prisma";
import { getFinancialYear, getShortFY } from "./money";

export interface LedgerLineInput {
  accountId: string;
  partyId?: string | null;
  debitPaise: bigint;
  creditPaise: bigint;
  narration?: string | null;
}

export interface BillAllocationInput {
  targetVoucherId?: string | null;
  partyId: string;
  allocationType: AllocationType;
  amountPaise: bigint;
}

export interface PostVoucherInput {
  tenantId: string;
  voucherType: VoucherType;
  voucherDate: Date;
  partyId?: string | null;
  referenceNo?: string | null;
  narration?: string | null;
  lines: LedgerLineInput[];
  allocations?: BillAllocationInput[];
}

const VOUCHER_PREFIX: Record<VoucherType, string> = {
  SALES: "SL",
  PURCHASE: "PR",
  RECEIPT: "RC",
  PAYMENT: "PY",
  CREDIT_NOTE: "CN",
  DEBIT_NOTE: "DN",
  JOURNAL: "JV",
  CONTRA: "CT",
};

export function validateVoucherLines(lines: LedgerLineInput[]): bigint {
  if (!lines || lines.length < 2) {
    throw new Error("A voucher must have at least 2 ledger entries.");
  }

  let totalDebit = 0n;
  let totalCredit = 0n;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.accountId) {
      throw new Error(`Line ${i + 1}: accountId is required.`);
    }
    if (line.debitPaise < 0n || line.creditPaise < 0n) {
      throw new Error(`Line ${i + 1}: amounts cannot be negative.`);
    }
    const hasDebit = line.debitPaise > 0n;
    const hasCredit = line.creditPaise > 0n;
    if (hasDebit === hasCredit) {
      throw new Error(
        `Line ${i + 1}: must have either a positive debit or a positive credit, never both or zero.`
      );
    }
    totalDebit += line.debitPaise;
    totalCredit += line.creditPaise;
  }

  if (totalDebit <= 0n) {
    throw new Error("Voucher total must be greater than zero.");
  }
  if (totalDebit !== totalCredit) {
    throw new Error(
      `Unbalanced voucher: total debit (${totalDebit}) does not equal total credit (${totalCredit}).`
    );
  }

  return totalDebit;
}

async function nextVoucherNumber(
  tx: Prisma.TransactionClient,
  tenantId: string,
  voucherType: VoucherType,
  financialYear: string
): Promise<string> {
  const seq = await tx.voucherSequence.upsert({
    where: {
      tenantId_voucherType_financialYear: {
        tenantId,
        voucherType,
        financialYear,
      },
    },
    update: {
      lastNumber: { increment: 1 },
    },
    create: {
      tenantId,
      voucherType,
      financialYear,
      lastNumber: 1,
    },
  });

  const prefix = VOUCHER_PREFIX[voucherType];
  const shortFy = getShortFY(financialYear);
  const numStr = seq.lastNumber.toString().padStart(4, "0");
  return `${prefix}/${shortFy}/${numStr}`;
}

export async function postVoucher(
  input: PostVoucherInput,
  existingTx?: Prisma.TransactionClient,
  client: PrismaClient = prisma
) {
  const totalPaise = validateVoucherLines(input.lines);
  const financialYear = getFinancialYear(input.voucherDate);

  const run = async (tx: Prisma.TransactionClient) => {
    if (input.allocations && input.allocations.length > 0) {
      for (const alloc of input.allocations) {
        if (alloc.amountPaise <= 0n) {
          throw new Error("Bill allocation amount must be greater than zero.");
        }
        if (alloc.allocationType === "AGAINST_BILL") {
          if (!alloc.targetVoucherId) {
            throw new Error("targetVoucherId is required for AGAINST_BILL allocation.");
          }
          const target = await tx.voucher.findUnique({
            where: { id: alloc.targetVoucherId },
            select: { id: true, tenantId: true, partyId: true },
          });
          if (!target || target.tenantId !== input.tenantId) {
            throw new Error(`Target bill ${alloc.targetVoucherId} not found.`);
          }
          if (target.partyId !== alloc.partyId) {
            throw new Error("Bill allocation party does not match target bill party.");
          }
        }
      }
    }

    const voucherNumber = await nextVoucherNumber(
      tx,
      input.tenantId,
      input.voucherType,
      financialYear
    );

    const voucher = await tx.voucher.create({
      data: {
        tenantId: input.tenantId,
        voucherNumber,
        voucherType: input.voucherType,
        voucherDate: input.voucherDate,
        financialYear,
        partyId: input.partyId ?? null,
        referenceNo: input.referenceNo ?? null,
        narration: input.narration ?? null,
        totalPaise,
        ledgerEntries: {
          create: input.lines.map((line) => ({
            tenantId: input.tenantId,
            accountId: line.accountId,
            partyId: line.partyId ?? null,
            debitPaise: line.debitPaise,
            creditPaise: line.creditPaise,
            narration: line.narration ?? null,
          })),
        },
        ...(input.allocations && input.allocations.length > 0
          ? {
              allocationsMade: {
                create: input.allocations.map((alloc) => ({
                  tenantId: input.tenantId,
                  targetVoucherId: alloc.targetVoucherId ?? null,
                  partyId: alloc.partyId,
                  allocationType: alloc.allocationType,
                  amountPaise: alloc.amountPaise,
                })),
              },
            }
          : {}),
      },
      include: {
        ledgerEntries: {
          include: { account: true, party: true },
        },
        allocationsMade: true,
        party: true,
      },
    });

    return voucher;
  };

  if (existingTx) {
    return run(existingTx);
  }
  return client.$transaction(run);
}
