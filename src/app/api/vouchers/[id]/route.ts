import { NextRequest } from "next/server";
import { VoucherType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { getFinancialYear, rupeesToPaise } from "@/lib/money";
import { jsonError, jsonOk } from "@/lib/serialize";

function parseDate(dateStr: string): Date {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid date: ${dateStr}`);
  }
  return d;
}

const voucherDetailInclude = {
  party: {
    select: {
      id: true,
      name: true,
      partyType: true,
      phone: true,
      gstin: true,
      stateCode: true,
    },
  },
  ledgerEntries: {
    include: {
      account: { select: { id: true, code: true, name: true } },
      party: { select: { id: true, name: true } },
    },
    orderBy: { id: "asc" as const },
  },
  purchaseLines: {
    include: {
      itemMaster: { select: { id: true, name: true, itemType: true } },
      taxSlab: { select: { id: true, name: true, rateBps: true } },
    },
  },
  saleLines: {
    include: {
      itemMaster: { select: { id: true, name: true, itemType: true } },
      phoneUnit: { select: { id: true, imei: true, color: true } },
      taxSlab: { select: { id: true, name: true, rateBps: true } },
    },
  },
  purchasedPhones: {
    include: {
      itemMaster: { select: { id: true, name: true } },
    },
  },
  soldPhones: {
    include: {
      itemMaster: { select: { id: true, name: true } },
    },
  },
  exchangeTradeIns: true,
  emiRecord: {
    include: {
      financeCompany: { select: { id: true, name: true } },
    },
  },
  walkInSeller: true,
};

async function findVoucherByIdOrNumber(tenantId: string, idOrNumber: string) {
  const key = decodeURIComponent(idOrNumber).trim();
  if (!key) return null;
  return prisma.voucher.findFirst({
    where: {
      tenantId,
      OR: [
        { id: key },
        { voucherNumber: { equals: key, mode: "insensitive" } },
      ],
    },
    include: voucherDetailInclude,
  });
}

async function findAdjacentVoucher(
  tenantId: string,
  anchor: { id: string; voucherDate: Date; createdAt: Date; voucherType: VoucherType },
  direction: "prev" | "next",
  sameTypeOnly: boolean
) {
  const op = direction === "prev" ? "lt" : "gt";
  const sort = direction === "prev" ? "desc" : "asc";
  return prisma.voucher.findFirst({
    where: {
      tenantId,
      ...(sameTypeOnly ? { voucherType: anchor.voucherType } : {}),
      OR: [
        { voucherDate: { [op]: anchor.voucherDate } },
        { voucherDate: anchor.voucherDate, createdAt: { [op]: anchor.createdAt } },
        {
          voucherDate: anchor.voucherDate,
          createdAt: anchor.createdAt,
          id: { [op]: anchor.id },
        },
      ],
    },
    orderBy: [{ voucherDate: sort }, { createdAt: sort }, { id: sort }],
    select: {
      voucherNumber: true,
      voucherType: true,
      voucherDate: true,
    },
  });
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const { id } = await context.params;
    const voucher = await findVoucherByIdOrNumber(session.tenantId, id);
    if (!voucher) {
      return jsonError("Voucher not found.", 404);
    }

    const [prevByType, nextByType, prevAll, nextAll] = await Promise.all([
      findAdjacentVoucher(session.tenantId, voucher, "prev", true),
      findAdjacentVoucher(session.tenantId, voucher, "next", true),
      findAdjacentVoucher(session.tenantId, voucher, "prev", false),
      findAdjacentVoucher(session.tenantId, voucher, "next", false),
    ]);

    return jsonOk({
      voucher,
      navigation: { prevByType, nextByType, prevAll, nextAll },
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to load voucher",
      500
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const { id } = await context.params;
    const existing = await findVoucherByIdOrNumber(session.tenantId, id);
    if (!existing) {
      return jsonError("Voucher not found.", 404);
    }

    const body = await req.json();

    if (body.action === "POST_FOR_TAX") {
      if (existing.taxPostedAt) {
        return jsonError("Voucher is already posted for tax.", 400);
      }
      const updated = await prisma.voucher.update({
        where: { id: existing.id },
        data: { taxPostedAt: new Date() },
        include: voucherDetailInclude,
      });
      return jsonOk({ voucher: updated });
    }

    if (existing.taxPostedAt) {
      return jsonError(
        "This voucher has already been posted (submitted for tax) and cannot be edited.",
        400
      );
    }

    const nextDate = body.voucherDate
      ? parseDate(String(body.voucherDate))
      : existing.voucherDate;
    const nextFY = getFinancialYear(nextDate);
    const nextReferenceNo =
      body.referenceNo !== undefined
        ? String(body.referenceNo ?? "").trim() || null
        : existing.referenceNo;
    const nextNarration =
      body.narration !== undefined
        ? String(body.narration ?? "").trim() || null
        : existing.narration;

    const updated = await prisma.$transaction(async (tx) => {
      // Update header fields
      await tx.voucher.update({
        where: { id: existing.id },
        data: {
          voucherDate: nextDate,
          financialYear: nextFY,
          referenceNo: nextReferenceNo,
          narration: nextNarration,
        },
      });

      // Update purchased phone unit color / conditionNotes if provided
      if (Array.isArray(body.phoneUpdates)) {
        for (const pu of body.phoneUpdates as Array<{
          id: string;
          color?: string;
          conditionNotes?: string;
        }>) {
          const belongs = existing.purchasedPhones.some((p) => p.id === pu.id);
          if (!belongs) continue;
          await tx.phoneUnit.update({
            where: { id: pu.id },
            data: {
              ...(pu.color !== undefined
                ? { color: String(pu.color).trim() || null }
                : {}),
              ...(pu.conditionNotes !== undefined
                ? { conditionNotes: String(pu.conditionNotes).trim() || null }
                : {}),
            },
          });
        }
      }

      // Allow editing amount on simple 2-line ledger vouchers (CONTRA, RECEIPT, PAYMENT)
      if (
        body.amountRupees !== undefined &&
        (existing.voucherType === "CONTRA" ||
          existing.voucherType === "RECEIPT" ||
          existing.voucherType === "PAYMENT") &&
        existing.ledgerEntries.length === 2
      ) {
        const amountPaise = rupeesToPaise(String(body.amountRupees));
        if (amountPaise <= 0n) {
          throw new Error("Amount must be greater than zero.");
        }
        const debitEntry = existing.ledgerEntries.find((l) => l.debitPaise > 0n);
        const creditEntry = existing.ledgerEntries.find((l) => l.creditPaise > 0n);
        if (!debitEntry || !creditEntry) {
          throw new Error("Cannot update unbalanced voucher entries.");
        }
        await tx.ledgerEntry.update({
          where: { id: debitEntry.id },
          data: { debitPaise: amountPaise, creditPaise: 0n },
        });
        await tx.ledgerEntry.update({
          where: { id: creditEntry.id },
          data: { debitPaise: 0n, creditPaise: amountPaise },
        });
        await tx.voucher.update({
          where: { id: existing.id },
          data: { totalPaise: amountPaise },
        });
      }

      // Allow editing lines on JOURNAL vouchers
      if (
        existing.voucherType === "JOURNAL" &&
        Array.isArray(body.journalLines)
      ) {
        const rawLines = body.journalLines as Array<{
          accountId: string;
          partyId?: string | null;
          debitRupees?: string;
          creditRupees?: string;
          narration?: string;
        }>;
        if (rawLines.length < 2) {
          throw new Error("Journal voucher requires at least 2 lines.");
        }
        let sumDebit = 0n;
        let sumCredit = 0n;
        const parsed = rawLines.map((l) => {
          const debitPaise = l.debitRupees ? rupeesToPaise(String(l.debitRupees)) : 0n;
          const creditPaise = l.creditRupees ? rupeesToPaise(String(l.creditRupees)) : 0n;
          if (!l.accountId) throw new Error("Account is required on every line.");
          if (debitPaise > 0n && creditPaise > 0n) {
            throw new Error("A line cannot have both Debit and Credit.");
          }
          if (debitPaise === 0n && creditPaise === 0n) {
            throw new Error("Line amount must be greater than zero.");
          }
          sumDebit += debitPaise;
          sumCredit += creditPaise;
          return {
            tenantId: session.tenantId,
            voucherId: existing.id,
            accountId: l.accountId,
            partyId: l.partyId || null,
            debitPaise,
            creditPaise,
            narration: l.narration?.trim() || null,
          };
        });
        if (sumDebit !== sumCredit || sumDebit <= 0n) {
          throw new Error("Journal lines must be balanced (Total Debit = Total Credit).");
        }
        await tx.ledgerEntry.deleteMany({ where: { voucherId: existing.id } });
        await tx.ledgerEntry.createMany({ data: parsed });
        await tx.voucher.update({
          where: { id: existing.id },
          data: { totalPaise: sumDebit },
        });
      }

      return tx.voucher.findUniqueOrThrow({
        where: { id: existing.id },
        include: voucherDetailInclude,
      });
    });

    return jsonOk({ voucher: updated });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to update voucher",
      400
    );
  }
}
