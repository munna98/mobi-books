import { NextRequest } from "next/server";
import { Prisma, VoucherType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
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

  // Fast path: hit the (tenantId, voucherNumber) unique index directly
  const upperKey = key.toUpperCase();
  const base =
    (await prisma.voucher.findUnique({
      where: { tenantId_voucherNumber: { tenantId, voucherNumber: upperKey } },
    })) ??
    (upperKey !== key
      ? await prisma.voucher.findUnique({
          where: { tenantId_voucherNumber: { tenantId, voucherNumber: key } },
        })
      : null) ??
    (await prisma.voucher.findFirst({
      where: {
        tenantId,
        OR: [
          { id: key },
          { voucherNumber: { equals: key, mode: "insensitive" } },
        ],
      },
    }));

  if (!base) return null;

  const isPurchaseSide =
    base.voucherType === "PURCHASE" || base.voucherType === "DEBIT_NOTE";
  const isSaleSide =
    base.voucherType === "SALES" || base.voucherType === "CREDIT_NOTE";

  const [
    party,
    ledgerEntries,
    purchaseLines,
    saleLines,
    purchasedPhones,
    soldPhones,
    exchangeTradeIns,
    emiRecord,
    walkInSeller,
  ] = await Promise.all([
    base.partyId
      ? prisma.party.findUnique({
          where: { id: base.partyId },
          select: {
            id: true,
            name: true,
            partyType: true,
            phone: true,
            gstin: true,
            stateCode: true,
          },
        })
      : Promise.resolve(null),
    prisma.ledgerEntry.findMany({
      where: { voucherId: base.id },
      include: {
        account: { select: { id: true, code: true, name: true } },
        party: { select: { id: true, name: true } },
      },
      orderBy: { id: "asc" },
    }),
    isPurchaseSide
      ? prisma.purchaseLine.findMany({
          where: { voucherId: base.id },
          include: {
            itemMaster: { select: { id: true, name: true, itemType: true } },
            taxSlab: { select: { id: true, name: true, rateBps: true } },
          },
        })
      : Promise.resolve([]),
    isSaleSide
      ? prisma.saleLine.findMany({
          where: { voucherId: base.id },
          include: {
            itemMaster: { select: { id: true, name: true, itemType: true } },
            taxSlab: { select: { id: true, name: true, rateBps: true } },
          },
        })
      : Promise.resolve([]),
    isPurchaseSide
      ? prisma.phoneUnit.findMany({
          where: { purchaseVoucherId: base.id },
          include: { itemMaster: { select: { id: true, name: true } } },
        })
      : Promise.resolve([]),
    isSaleSide
      ? prisma.phoneUnit.findMany({
          where: { saleVoucherId: base.id },
          include: { itemMaster: { select: { id: true, name: true } } },
        })
      : Promise.resolve([]),
    isSaleSide
      ? prisma.exchangeTradeIn.findMany({ where: { voucherId: base.id } })
      : Promise.resolve([]),
    isSaleSide
      ? prisma.emiRecord.findUnique({
          where: { saleVoucherId: base.id },
          include: { financeCompany: { select: { id: true, name: true } } },
        })
      : Promise.resolve(null),
    isPurchaseSide
      ? prisma.walkInSellerDetail.findUnique({ where: { voucherId: base.id } })
      : Promise.resolve(null),
  ]);

  return {
    ...base,
    party,
    ledgerEntries,
    purchaseLines,
    saleLines,
    purchasedPhones,
    soldPhones,
    exchangeTradeIns,
    emiRecord,
    walkInSeller,
  };
}

interface AdjacentRow {
  dir: "prevByType" | "nextByType" | "prevAll" | "nextAll";
  voucherNumber: string;
  voucherType: string;
  voucherDate: Date;
}

async function findAdjacentVouchers(
  tenantId: string,
  anchor: { id: string; voucherDate: Date; createdAt: Date; voucherType: VoucherType }
) {
  const rows = await prisma.$queryRaw<AdjacentRow[]>(Prisma.sql`
    SELECT dir, "voucherNumber", "voucherType"::text AS "voucherType", "voucherDate" FROM (
      SELECT 'prevByType' AS dir, "voucherNumber", "voucherType", "voucherDate"
      FROM "vouchers"
      WHERE "tenantId" = ${tenantId}
        AND "voucherType" = ${anchor.voucherType}::"VoucherType"
        AND ("voucherDate", "createdAt", id) < (${anchor.voucherDate}::date, ${anchor.createdAt}, ${anchor.id})
      ORDER BY "voucherDate" DESC, "createdAt" DESC, id DESC
      LIMIT 1
    ) pbt
    UNION ALL
    SELECT dir, "voucherNumber", "voucherType"::text AS "voucherType", "voucherDate" FROM (
      SELECT 'nextByType' AS dir, "voucherNumber", "voucherType", "voucherDate"
      FROM "vouchers"
      WHERE "tenantId" = ${tenantId}
        AND "voucherType" = ${anchor.voucherType}::"VoucherType"
        AND ("voucherDate", "createdAt", id) > (${anchor.voucherDate}::date, ${anchor.createdAt}, ${anchor.id})
      ORDER BY "voucherDate" ASC, "createdAt" ASC, id ASC
      LIMIT 1
    ) nbt
    UNION ALL
    SELECT dir, "voucherNumber", "voucherType"::text AS "voucherType", "voucherDate" FROM (
      SELECT 'prevAll' AS dir, "voucherNumber", "voucherType", "voucherDate"
      FROM "vouchers"
      WHERE "tenantId" = ${tenantId}
        AND ("voucherDate", "createdAt", id) < (${anchor.voucherDate}::date, ${anchor.createdAt}, ${anchor.id})
      ORDER BY "voucherDate" DESC, "createdAt" DESC, id DESC
      LIMIT 1
    ) pa
    UNION ALL
    SELECT dir, "voucherNumber", "voucherType"::text AS "voucherType", "voucherDate" FROM (
      SELECT 'nextAll' AS dir, "voucherNumber", "voucherType", "voucherDate"
      FROM "vouchers"
      WHERE "tenantId" = ${tenantId}
        AND ("voucherDate", "createdAt", id) > (${anchor.voucherDate}::date, ${anchor.createdAt}, ${anchor.id})
      ORDER BY "voucherDate" ASC, "createdAt" ASC, id ASC
      LIMIT 1
    ) na
  `);

  const map: Record<AdjacentRow["dir"], Omit<AdjacentRow, "dir"> | null> = {
    prevByType: null,
    nextByType: null,
    prevAll: null,
    nextAll: null,
  };
  for (const r of rows) {
    map[r.dir] = {
      voucherNumber: r.voucherNumber,
      voucherType: r.voucherType,
      voucherDate: r.voucherDate,
    };
  }
  return map;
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

    const navigation = await findAdjacentVouchers(session.tenantId, voucher);

    return jsonOk({
      voucher,
      navigation,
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
      revalidateTenantTags(session.tenantId, ["dashboard", "reports"]);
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

      // Allow editing amount, accounts, and party on simple 2-line ledger vouchers (CONTRA, RECEIPT, PAYMENT)
      if (
        (existing.voucherType === "CONTRA" ||
          existing.voucherType === "RECEIPT" ||
          existing.voucherType === "PAYMENT") &&
        existing.ledgerEntries.length === 2
      ) {
        const debitEntry = existing.ledgerEntries.find((l) => l.debitPaise > 0n);
        const creditEntry = existing.ledgerEntries.find((l) => l.creditPaise > 0n);
        if (!debitEntry || !creditEntry) {
          throw new Error("Cannot update unbalanced voucher entries.");
        }

        const amountPaise =
          body.amountRupees !== undefined
            ? rupeesToPaise(String(body.amountRupees))
            : existing.totalPaise;
        if (amountPaise <= 0n) {
          throw new Error("Amount must be greater than zero.");
        }

        if (existing.voucherType === "CONTRA") {
          const toAccountId = body.toAccountId
            ? String(body.toAccountId)
            : debitEntry.accountId;
          const fromAccountId = body.fromAccountId
            ? String(body.fromAccountId)
            : creditEntry.accountId;

          if (toAccountId === fromAccountId) {
            throw new Error("Select two different Cash/Bank accounts for Contra.");
          }

          const accs = await tx.ledgerAccount.findMany({
            where: {
              tenantId: session.tenantId,
              id: { in: [toAccountId, fromAccountId] },
            },
          });
          if (accs.length !== 2) {
            throw new Error("Invalid Cash/Bank account selected.");
          }
          for (const acc of accs) {
            if (acc.subGroup !== "CASH" && acc.subGroup !== "BANK") {
              throw new Error(
                `Contra voucher only allows Cash or Bank accounts ("${acc.name}" is ${acc.subGroup}).`
              );
            }
          }

          await tx.ledgerEntry.update({
            where: { id: debitEntry.id },
            data: { accountId: toAccountId, debitPaise: amountPaise, creditPaise: 0n },
          });
          await tx.ledgerEntry.update({
            where: { id: creditEntry.id },
            data: { accountId: fromAccountId, debitPaise: 0n, creditPaise: amountPaise },
          });
          await tx.voucher.update({
            where: { id: existing.id },
            data: { totalPaise: amountPaise },
          });
        } else {
          // RECEIPT or PAYMENT
          const isReceipt = existing.voucherType === "RECEIPT";
          const currentCashBankEntry = isReceipt ? debitEntry : creditEntry;
          const currentCounterEntry = isReceipt ? creditEntry : debitEntry;

          const cashBankAccountId = body.cashBankAccountId
            ? String(body.cashBankAccountId)
            : currentCashBankEntry.accountId;

          const cashBankAcc = await tx.ledgerAccount.findUnique({
            where: { id: cashBankAccountId },
          });
          if (
            !cashBankAcc ||
            cashBankAcc.tenantId !== session.tenantId ||
            (cashBankAcc.subGroup !== "CASH" && cashBankAcc.subGroup !== "BANK")
          ) {
            throw new Error("Selected mode account must be a Cash or Bank account.");
          }

          const nextPartyId =
            body.partyId !== undefined
              ? body.partyId
                ? String(body.partyId)
                : null
              : existing.partyId;

          let counterAccountId = body.counterAccountId
            ? String(body.counterAccountId)
            : currentCounterEntry.accountId;

          if (nextPartyId) {
            const party = await tx.party.findUnique({ where: { id: nextPartyId } });
            if (!party || party.tenantId !== session.tenantId) {
              throw new Error("Selected party not found.");
            }
            if (body.partyId !== undefined && !body.counterAccountId) {
              counterAccountId = party.accountId;
            }
          } else {
            const counterAcc = await tx.ledgerAccount.findUnique({
              where: { id: counterAccountId },
            });
            if (!counterAcc || counterAcc.tenantId !== session.tenantId) {
              throw new Error("Selected counter account not found.");
            }
            if (counterAcc.isPartyControl) {
              throw new Error("Select a Party when using a party control account.");
            }
          }

          // Handle existing bill allocations if party or amount changed
          const existingAllocs = await tx.billAllocation.findMany({
            where: { sourceVoucherId: existing.id },
          });
          if (existingAllocs.length > 0) {
            if (nextPartyId !== existing.partyId) {
              await tx.billAllocation.deleteMany({
                where: { sourceVoucherId: existing.id },
              });
            } else {
              const allocSum = existingAllocs.reduce((s, a) => s + a.amountPaise, 0n);
              if (amountPaise < allocSum) {
                throw new Error(
                  "Amount cannot be less than existing bill allocations on this voucher."
                );
              }
            }
          }

          await tx.ledgerEntry.update({
            where: { id: currentCashBankEntry.id },
            data: {
              accountId: cashBankAccountId,
              partyId: null,
              debitPaise: isReceipt ? amountPaise : 0n,
              creditPaise: isReceipt ? 0n : amountPaise,
            },
          });
          await tx.ledgerEntry.update({
            where: { id: currentCounterEntry.id },
            data: {
              accountId: counterAccountId,
              partyId: nextPartyId,
              debitPaise: isReceipt ? 0n : amountPaise,
              creditPaise: isReceipt ? amountPaise : 0n,
            },
          });
          await tx.voucher.update({
            where: { id: existing.id },
            data: {
              partyId: nextPartyId,
              totalPaise: amountPaise,
            },
          });
        }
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

    revalidateTenantTags(session.tenantId, ["dashboard", "reports"]);
    return jsonOk({ voucher: updated });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to update voucher",
      400
    );
  }
}
