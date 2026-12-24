import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import { addUsedPhoneRefurbCost } from "@/lib/repair-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET() {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const entries = await prisma.refurbEntry.findMany({
      where: { tenantId: session.tenantId },
      include: {
        phoneUnit: { include: { itemMaster: { select: { name: true } } } },
        voucher: { select: { voucherNumber: true, voucherDate: true } },
        partItem: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return jsonOk({ entries });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load refurb entries", 500);
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const body = await req.json();
    const voucherDate = new Date(`${String(body.voucherDate ?? "")}T00:00:00.000Z`);
    if (Number.isNaN(voucherDate.getTime())) {
      return jsonError("Valid voucherDate is required.");
    }

    const res = await addUsedPhoneRefurbCost({
      tenantId: session.tenantId,
      phoneUnitId: String(body.phoneUnitId ?? ""),
      voucherDate,
      mode: body.mode === "STOCK_PART" ? "STOCK_PART" : "CASH_BANK",
      cashBankAccountId: body.cashBankAccountId
        ? String(body.cashBankAccountId)
        : undefined,
      costPaise: body.costRupees ? rupeesToPaise(String(body.costRupees)) : undefined,
      partItemId: body.partItemId ? String(body.partItemId) : undefined,
      partQuantity: body.partQuantity ? Number(body.partQuantity) : undefined,
      description: String(body.description ?? ""),
    });

    revalidateTenantTags(session.tenantId, [
      "dashboard",
      "reports",
      "items",
      "stock-imeis",
    ]);
    return jsonOk(res, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to add refurb cost", 400);
  }
}
