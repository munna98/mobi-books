import { NextRequest } from "next/server";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { postSalesCreditNote } from "@/lib/sales-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const body = await req.json();
    const voucherDate = new Date(`${String(body.voucherDate ?? "")}T00:00:00.000Z`);
    if (Number.isNaN(voucherDate.getTime())) {
      return jsonError("Valid voucherDate is required.");
    }

    const voucher = await postSalesCreditNote({
      tenantId: session.tenantId,
      voucherDate,
      originalSaleVoucherId: String(body.originalSaleVoucherId ?? ""),
      refundMode:
        body.refundMode === "CASH_BANK" || body.refundMode === "PARTY"
          ? body.refundMode
          : "REVERSAL_SPLIT",
      cashBankAccountId: body.cashBankAccountId
        ? String(body.cashBankAccountId)
        : undefined,
      narration: body.narration ? String(body.narration) : undefined,
    });

    revalidateTenantTags(session.tenantId, [
      "dashboard",
      "reports",
      "items",
      "stock-imeis",
    ]);
    return jsonOk({ voucher }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to post credit note", 400);
  }
}
