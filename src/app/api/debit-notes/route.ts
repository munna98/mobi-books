import { NextRequest } from "next/server";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import { postDebitNote } from "@/lib/purchase-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const body = await req.json();
    const voucherDate = new Date(`${String(body.voucherDate ?? "")}T00:00:00.000Z`);
    if (Number.isNaN(voucherDate.getTime())) {
      return jsonError("Valid voucherDate is required.");
    }

    const rawLines = Array.isArray(body.lines) ? body.lines : [];
    const lines = rawLines.map((l: Record<string, unknown>) => ({
      itemMasterId: String(l.itemMasterId ?? ""),
      quantity: Number(l.quantity ?? 1),
      unitPricePaise: rupeesToPaise(String(l.unitPriceRupees ?? "0")),
      gstRateBps: Number(l.gstRateBps ?? 1800),
      imei: l.imei ? String(l.imei) : undefined,
    }));

    const voucher = await postDebitNote({
      tenantId: session.tenantId,
      voucherDate,
      supplierId: String(body.supplierId ?? ""),
      settlementMode: body.settlementMode === "CASH_BANK" ? "CASH_BANK" : "PARTY",
      cashBankAccountId: body.cashBankAccountId
        ? String(body.cashBankAccountId)
        : undefined,
      targetPurchaseVoucherId: body.targetPurchaseVoucherId
        ? String(body.targetPurchaseVoucherId)
        : undefined,
      referenceNo: body.referenceNo ? String(body.referenceNo) : undefined,
      narration: body.narration ? String(body.narration) : undefined,
      lines,
    });

    revalidateTenantTags(session.tenantId, [
      "dashboard",
      "reports",
      "items",
      "stock-imeis",
    ]);
    return jsonOk({ voucher }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to post debit note", 400);
  }
}
