import { NextRequest } from "next/server";
import { getLedgerStatement } from "@/lib/accounting-reports";
import { requireTenantSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const accountId = req.nextUrl.searchParams.get("accountId");
    if (!accountId) {
      return jsonError("accountId is required.");
    }
    const fromParam = req.nextUrl.searchParams.get("from");
    const toParam = req.nextUrl.searchParams.get("to");
    const partyId = req.nextUrl.searchParams.get("partyId") || undefined;
    const includeCounter = req.nextUrl.searchParams.get("includeCounterVouchers") === "1";

    const fromDate = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : undefined;
    const toDate = toParam ? new Date(`${toParam}T00:00:00.000Z`) : undefined;

    const statement = await getLedgerStatement(session.tenantId, accountId, fromDate, toDate, partyId);

    if (includeCounter && partyId) {
      const existingVoucherIds = new Set(statement.rows.map((r) => r.voucherId));
      const counterVouchers = await prisma.voucher.findMany({
        where: {
          tenantId: session.tenantId,
          partyId,
          voucherType: { in: ["SALES", "PURCHASE"] },
          ...(existingVoucherIds.size > 0
            ? { id: { notIn: Array.from(existingVoucherIds) } }
            : {}),
          ...(fromDate || toDate
            ? {
                voucherDate: {
                  ...(fromDate ? { gte: fromDate } : {}),
                  ...(toDate ? { lte: toDate } : {}),
                },
              }
            : {}),
        },
        select: {
          id: true,
          voucherNumber: true,
          voucherType: true,
          voucherDate: true,
          narration: true,
          totalPaise: true,
          createdAt: true,
        },
        orderBy: [{ voucherDate: "asc" }, { createdAt: "asc" }],
      });

      if (counterVouchers.length > 0) {
        type MergedItem = {
          sortDate: number;
          entryId: string;
          voucherId: string;
          voucherNumber: string;
          voucherType: string;
          voucherDate: Date;
          partyName: string | null;
          narration: string | null;
          debitPaise: bigint;
          creditPaise: bigint;
          runningBalancePaise: bigint;
          counterPaidPaise: bigint | null;
        };

        const merged: MergedItem[] = [
          ...statement.rows.map((r) => ({
            ...r,
            sortDate: new Date(r.voucherDate).getTime(),
            counterPaidPaise: null as bigint | null,
          })),
          ...counterVouchers.map((v) => ({
            sortDate: new Date(v.voucherDate).getTime(),
            entryId: `counter-${v.id}`,
            voucherId: v.id,
            voucherNumber: v.voucherNumber,
            voucherType: v.voucherType,
            voucherDate: v.voucherDate,
            partyName: null,
            narration: v.narration,
            debitPaise: 0n,
            creditPaise: 0n,
            runningBalancePaise: 0n,
            counterPaidPaise: v.totalPaise,
          })),
        ].sort((a, b) => a.sortDate - b.sortDate);

        let running = statement.openingBalancePaise;
        const rows = merged.map((item) => {
          running += item.debitPaise - item.creditPaise;
          return {
            entryId: item.entryId,
            voucherId: item.voucherId,
            voucherNumber: item.voucherNumber,
            voucherType: item.voucherType,
            voucherDate: item.voucherDate,
            partyName: item.partyName,
            narration: item.narration,
            debitPaise: item.debitPaise,
            creditPaise: item.creditPaise,
            runningBalancePaise: running,
            counterPaidPaise: item.counterPaidPaise,
          };
        });

        return jsonOk({
          statement: {
            ...statement,
            rows,
          },
        });
      }
    }

    return jsonOk({ statement });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load ledger statement", 400);
  }
}
