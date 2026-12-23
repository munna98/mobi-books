import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import { settleEmiReceivable } from "@/lib/sales-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const settledParam = req.nextUrl.searchParams.get("settled");
    const records = await prisma.emiRecord.findMany({
      where: {
        tenantId: session.tenantId,
        ...(settledParam === "true"
          ? { isSettled: true }
          : settledParam === "false"
          ? { isSettled: false }
          : {}),
      },
      include: {
        financeCompany: true,
        saleVoucher: { select: { voucherNumber: true, voucherDate: true } },
        settlementVoucher: { select: { voucherNumber: true, voucherDate: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return jsonOk({ records });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load EMI records", 500);
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const body = await req.json();
    const voucherDate = new Date(`${String(body.voucherDate ?? "")}T00:00:00.000Z`);
    if (Number.isNaN(voucherDate.getTime())) {
      return jsonError("Valid voucherDate is required.");
    }

    const voucher = await settleEmiReceivable({
      tenantId: session.tenantId,
      emiRecordId: String(body.emiRecordId ?? ""),
      voucherDate,
      bankAccountId: String(body.bankAccountId ?? ""),
      receivedPaise: rupeesToPaise(String(body.receivedRupees ?? "0")),
      referenceNo: body.referenceNo ? String(body.referenceNo) : undefined,
      narration: body.narration ? String(body.narration) : undefined,
    });

    revalidateTenantTags(session.tenantId, ["dashboard", "reports"]);
    return jsonOk({ voucher }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to settle EMI", 400);
  }
}
