import { NextRequest } from "next/server";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import {
  updateSupplierPurchase,
  updateWalkInUsedPhonePurchase,
} from "@/lib/purchase-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

function parseDate(dateStr: string): Date {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid date: ${dateStr}`);
  return d;
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const mode = String(body.mode ?? "SUPPLIER");
    const voucherDate = parseDate(String(body.voucherDate ?? ""));

    if (mode === "WALK_IN_USED") {
      const rawPhones = Array.isArray(body.phones) ? body.phones : null;
      const phones = rawPhones
        ? rawPhones.map((p: Record<string, unknown>) => ({
            itemMasterId: String(p.itemMasterId ?? ""),
            imei: String(p.imei ?? ""),
            imei2: p.imei2 ? String(p.imei2) : undefined,
            color: p.color ? String(p.color) : undefined,
            purchaseCostPaise: rupeesToPaise(String(p.purchaseCostRupees ?? "0")),
            salePricePaise:
              p.salePriceRupees && String(p.salePriceRupees).trim() !== ""
                ? rupeesToPaise(String(p.salePriceRupees))
                : undefined,
            conditionNotes: p.conditionNotes ? String(p.conditionNotes) : undefined,
          }))
        : undefined;

      const voucher = await updateWalkInUsedPhonePurchase(id, {
        tenantId: session.tenantId,
        voucherDate,
        phones,
        itemMasterId: body.itemMasterId ? String(body.itemMasterId) : undefined,
        imei: body.imei ? String(body.imei) : undefined,
        imei2: body.imei2 ? String(body.imei2) : undefined,
        color: body.color ? String(body.color) : undefined,
        purchaseCostPaise: body.purchaseCostRupees
          ? rupeesToPaise(String(body.purchaseCostRupees))
          : undefined,
        salePricePaise:
          body.salePriceRupees && String(body.salePriceRupees).trim() !== ""
            ? rupeesToPaise(String(body.salePriceRupees))
            : undefined,
        paymentAccountId: String(body.paymentAccountId ?? ""),
        sellerName: String(body.sellerName ?? ""),
        sellerPhone: String(body.sellerPhone ?? ""),
        idProofType: String(body.idProofType ?? ""),
        idProofNumber: String(body.idProofNumber ?? ""),
        sellerAddress: body.sellerAddress ? String(body.sellerAddress) : undefined,
        declarationSigned: Boolean(body.declarationSigned),
        conditionNotes: body.conditionNotes ? String(body.conditionNotes) : undefined,
        narration: body.narration ? String(body.narration) : undefined,
      });
      revalidateTenantTags(session.tenantId, [
        "dashboard",
        "reports",
        "items",
        "items-catalog",
        "stock-imeis",
      ]);
      return jsonOk({ voucher });
    }

    const rawLines = Array.isArray(body.lines) ? body.lines : [];
    const lines = rawLines.map((l: Record<string, unknown>) => ({
      itemMasterId: String(l.itemMasterId ?? ""),
      quantity: Number(l.quantity ?? 1),
      unitPricePaise: rupeesToPaise(String(l.unitPriceRupees ?? "0")),
      salePricePaise:
        l.salePriceRupees && String(l.salePriceRupees).trim() !== ""
          ? rupeesToPaise(String(l.salePriceRupees))
          : undefined,
      imei: l.imei ? String(l.imei) : undefined,
      imei2: l.imei2 ? String(l.imei2) : undefined,
      color: l.color ? String(l.color) : undefined,
    }));

    const voucher = await updateSupplierPurchase(id, {
      tenantId: session.tenantId,
      voucherDate,
      supplierId: String(body.supplierId ?? ""),
      paymentMode: body.paymentMode === "CASH_BANK" ? "CASH_BANK" : "CREDIT",
      cashBankAccountId: body.cashBankAccountId
        ? String(body.cashBankAccountId)
        : undefined,
      referenceNo: body.referenceNo ? String(body.referenceNo) : undefined,
      narration: body.narration ? String(body.narration) : undefined,
      lines,
    });
    revalidateTenantTags(session.tenantId, [
      "dashboard",
      "reports",
      "items",
      "items-catalog",
      "stock-imeis",
    ]);
    return jsonOk({ voucher });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update purchase", 400);
  }
}
