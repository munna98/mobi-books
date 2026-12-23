import { NextRequest } from "next/server";
import { RepairStatus } from "@prisma/client";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import {
  consumeRepairPart,
  deliverRepairJobCard,
  updateRepairStatus,
} from "@/lib/repair-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const action = String(body.action ?? "");

    if (action === "STATUS") {
      const job = await updateRepairStatus(session.tenantId, id, body.status as RepairStatus);
      revalidateTenantTags(session.tenantId, ["dashboard", "reports"]);
      return jsonOk({ job });
    }

    if (action === "CONSUME_PART") {
      const voucherDate = new Date(`${String(body.voucherDate ?? "")}T00:00:00.000Z`);
      if (Number.isNaN(voucherDate.getTime())) {
        return jsonError("Valid voucherDate is required.");
      }
      const res = await consumeRepairPart({
        tenantId: session.tenantId,
        jobCardId: id,
        itemMasterId: String(body.itemMasterId ?? ""),
        quantity: Number(body.quantity ?? 1),
        voucherDate,
      });
      revalidateTenantTags(session.tenantId, ["dashboard", "reports", "items"]);
      return jsonOk(res);
    }

    if (action === "DELIVER") {
      const voucherDate = new Date(`${String(body.voucherDate ?? "")}T00:00:00.000Z`);
      if (Number.isNaN(voucherDate.getTime())) {
        return jsonError("Valid voucherDate is required.");
      }
      const res = await deliverRepairJobCard({
        tenantId: session.tenantId,
        jobCardId: id,
        voucherDate,
        serviceChargePaise: rupeesToPaise(String(body.serviceChargeRupees ?? "0")),
        paymentMode: body.paymentMode === "CREDIT" ? "CREDIT" : "CASH_BANK",
        cashBankAccountId: body.cashBankAccountId
          ? String(body.cashBankAccountId)
          : undefined,
        narration: body.narration ? String(body.narration) : undefined,
      });
      revalidateTenantTags(session.tenantId, ["dashboard", "reports"]);
      return jsonOk(res);
    }

    return jsonError("Unsupported action.");
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update repair job", 400);
  }
}
