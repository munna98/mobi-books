import { NextRequest } from "next/server";
import { RepairStatus } from "@prisma/client";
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
  try {
    const { id } = await context.params;
    const body = await req.json();
    const action = String(body.action ?? "");

    if (action === "STATUS") {
      const job = await updateRepairStatus(id, body.status as RepairStatus);
      return jsonOk({ job });
    }

    if (action === "CONSUME_PART") {
      const voucherDate = new Date(`${String(body.voucherDate ?? "")}T00:00:00.000Z`);
      if (Number.isNaN(voucherDate.getTime())) {
        return jsonError("Valid voucherDate is required.");
      }
      const res = await consumeRepairPart({
        jobCardId: id,
        itemMasterId: String(body.itemMasterId ?? ""),
        quantity: Number(body.quantity ?? 1),
        voucherDate,
      });
      return jsonOk(res);
    }

    if (action === "DELIVER") {
      const voucherDate = new Date(`${String(body.voucherDate ?? "")}T00:00:00.000Z`);
      if (Number.isNaN(voucherDate.getTime())) {
        return jsonError("Valid voucherDate is required.");
      }
      const res = await deliverRepairJobCard({
        jobCardId: id,
        voucherDate,
        serviceChargePaise: rupeesToPaise(String(body.serviceChargeRupees ?? "0")),
        paymentMode: body.paymentMode === "CREDIT" ? "CREDIT" : "CASH_BANK",
        cashBankAccountId: body.cashBankAccountId
          ? String(body.cashBankAccountId)
          : undefined,
        narration: body.narration ? String(body.narration) : undefined,
      });
      return jsonOk(res);
    }

    return jsonError("Unsupported action.");
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update repair job", 400);
  }
}
