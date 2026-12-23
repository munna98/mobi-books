import { NextRequest } from "next/server";
import { AllocationType, VoucherType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { postVoucher } from "@/lib/voucher-engine";
import { rupeesToPaise } from "@/lib/money";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
    const voucherType = req.nextUrl.searchParams.get("voucherType") as VoucherType | null;
    const taxStatus = req.nextUrl.searchParams.get("taxStatus"); // "POSTED" | "UNPOSTED" | null
    const rawLimit = Number(req.nextUrl.searchParams.get("limit") ?? "50");
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100) : 50;
    const compact = req.nextUrl.searchParams.get("compact") === "1";

    const where = {
      tenantId: session.tenantId,
      ...(voucherType ? { voucherType } : {}),
      ...(taxStatus === "POSTED"
        ? { taxPostedAt: { not: null } }
        : taxStatus === "UNPOSTED"
          ? { taxPostedAt: null }
          : {}),
      ...(q
        ? {
            OR: [
              { voucherNumber: { contains: q, mode: "insensitive" as const } },
              { referenceNo: { contains: q, mode: "insensitive" as const } },
              { party: { name: { contains: q, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const vouchers = compact
      ? await prisma.voucher.findMany({
          where,
          select: { id: true, voucherNumber: true },
          orderBy: [{ voucherDate: "desc" }, { createdAt: "desc" }],
          take: limit,
        })
      : await prisma.voucher.findMany({
          where,
          include: {
            party: { select: { id: true, name: true, partyType: true } },
          },
          orderBy: [{ voucherDate: "desc" }, { createdAt: "desc" }],
          take: limit,
        });

    return jsonOk({ vouchers });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to load vouchers",
      500
    );
  }
}

function parseDate(dateStr: string): Date {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid date: ${dateStr}`);
  }
  return d;
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const body = await req.json();
    const voucherType = body.voucherType as VoucherType;
    const voucherDate = parseDate(String(body.voucherDate ?? ""));
    const narration = body.narration ? String(body.narration).trim() : null;
    const referenceNo = body.referenceNo ? String(body.referenceNo).trim() : null;

    if (voucherType === "JOURNAL") {
      const rawLines = Array.isArray(body.lines) ? body.lines : [];
      const lines = rawLines.map((l: Record<string, unknown>) => ({
        accountId: String(l.accountId ?? ""),
        partyId: l.partyId ? String(l.partyId) : null,
        debitPaise: l.debitRupees ? rupeesToPaise(String(l.debitRupees)) : 0n,
        creditPaise: l.creditRupees ? rupeesToPaise(String(l.creditRupees)) : 0n,
        narration: l.narration ? String(l.narration) : null,
      }));

      const voucher = await postVoucher({
        tenantId: session.tenantId,
        voucherType: "JOURNAL",
        voucherDate,
        referenceNo,
        narration,
        lines,
      });
      return jsonOk({ voucher }, 201);
    }

    if (voucherType === "CONTRA") {
      const fromAccountId = String(body.fromAccountId ?? "");
      const toAccountId = String(body.toAccountId ?? "");
      const amountPaise = rupeesToPaise(String(body.amountRupees ?? "0"));

      if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
        return jsonError("Select two different Cash/Bank accounts for Contra.");
      }

      const accounts = await prisma.ledgerAccount.findMany({
        where: { tenantId: session.tenantId, id: { in: [fromAccountId, toAccountId] } },
      });
      if (accounts.length !== 2) {
        return jsonError("Invalid Cash/Bank account selected.");
      }
      for (const acc of accounts) {
        if (acc.subGroup !== "CASH" && acc.subGroup !== "BANK") {
          return jsonError(
            `Contra voucher only allows Cash or Bank accounts ("${acc.name}" is ${acc.subGroup}).`
          );
        }
      }

      const voucher = await postVoucher({
        tenantId: session.tenantId,
        voucherType: "CONTRA",
        voucherDate,
        referenceNo,
        narration,
        lines: [
          { accountId: toAccountId, debitPaise: amountPaise, creditPaise: 0n },
          { accountId: fromAccountId, debitPaise: 0n, creditPaise: amountPaise },
        ],
      });
      return jsonOk({ voucher }, 201);
    }

    if (voucherType === "RECEIPT" || voucherType === "PAYMENT") {
      const cashBankAccountId = String(body.cashBankAccountId ?? "");
      const counterAccountId = String(body.counterAccountId ?? "");
      const partyId = body.partyId ? String(body.partyId) : null;
      const amountPaise = rupeesToPaise(String(body.amountRupees ?? "0"));

      if (!cashBankAccountId || !counterAccountId) {
        return jsonError("Both Cash/Bank account and Party/Ledger account are required.");
      }
      if (amountPaise <= 0n) {
        return jsonError("Amount must be greater than zero.");
      }

      const cashBank = await prisma.ledgerAccount.findUnique({
        where: { id: cashBankAccountId },
      });
      if (
        !cashBank ||
        cashBank.tenantId !== session.tenantId ||
        (cashBank.subGroup !== "CASH" && cashBank.subGroup !== "BANK")
      ) {
        return jsonError("Selected mode account must be a Cash or Bank account.");
      }

      const allocations = Array.isArray(body.allocations)
        ? body.allocations
            .filter((a: Record<string, unknown>) => Number(a.amountRupees ?? 0) > 0)
            .map((a: Record<string, unknown>) => ({
              targetVoucherId: a.targetVoucherId ? String(a.targetVoucherId) : null,
              partyId: partyId ?? "",
              allocationType: (a.allocationType as AllocationType) ?? "AGAINST_BILL",
              amountPaise: rupeesToPaise(String(a.amountRupees)),
            }))
        : [];

      const totalAllocated = allocations.reduce((s: bigint, a: { amountPaise: bigint }) => s + a.amountPaise, 0n);
      if (totalAllocated > amountPaise) {
        return jsonError("Total bill allocations cannot exceed voucher amount.");
      }
      if (allocations.length > 0 && !partyId) {
        return jsonError("Party is required when allocating against bills.");
      }

      const lines =
        voucherType === "RECEIPT"
          ? [
              { accountId: cashBankAccountId, debitPaise: amountPaise, creditPaise: 0n },
              {
                accountId: counterAccountId,
                partyId,
                debitPaise: 0n,
                creditPaise: amountPaise,
              },
            ]
          : [
              {
                accountId: counterAccountId,
                partyId,
                debitPaise: amountPaise,
                creditPaise: 0n,
              },
              { accountId: cashBankAccountId, debitPaise: 0n, creditPaise: amountPaise },
            ];

      const voucher = await postVoucher({
        tenantId: session.tenantId,
        voucherType,
        voucherDate,
        partyId,
        referenceNo,
        narration,
        lines,
        allocations,
      });
      revalidateTenantTags(session.tenantId, ["dashboard", "reports"]);
      return jsonOk({ voucher }, 201);
    }

    return jsonError(`Voucher type ${voucherType} is not enabled in Phase 1.`);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to post voucher", 400);
  }
}
