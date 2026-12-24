import { NextRequest } from "next/server";
import { InvoiceType } from "@prisma/client";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import { updateSalesInvoice } from "@/lib/sales-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const { id } = await context.params;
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
      priceIncludesGst: l.priceIncludesGst !== false,
      imei: l.imei ? String(l.imei) : undefined,
    }));

    const cashBankPayments = Array.isArray(body.cashBankPayments)
      ? body.cashBankPayments
          .filter((p: Record<string, unknown>) => Number(p.amountRupees ?? 0) > 0)
          .map((p: Record<string, unknown>) => ({
            accountId: String(p.accountId ?? ""),
            amountPaise: rupeesToPaise(String(p.amountRupees)),
          }))
      : [];

    const exchange =
      body.exchange && Number(body.exchange.valuationRupees ?? 0) > 0
        ? {
            itemMasterId: String(body.exchange.itemMasterId ?? ""),
            imei: String(body.exchange.imei ?? ""),
            imei2: body.exchange.imei2 ? String(body.exchange.imei2) : undefined,
            color: body.exchange.color ? String(body.exchange.color) : undefined,
            valuationPaise: rupeesToPaise(String(body.exchange.valuationRupees)),
            conditionNotes: body.exchange.conditionNotes
              ? String(body.exchange.conditionNotes)
              : undefined,
          }
        : undefined;

    const emi =
      body.emi && Number(body.emi.amountRupees ?? 0) > 0
        ? {
            financeCompanyId: String(body.emi.financeCompanyId ?? ""),
            amountPaise: rupeesToPaise(String(body.emi.amountRupees)),
          }
        : undefined;

    const creditCustomerPaise =
      body.creditCustomerRupees && Number(body.creditCustomerRupees) > 0
        ? rupeesToPaise(String(body.creditCustomerRupees))
        : 0n;

    const voucher = await updateSalesInvoice(id, {
      tenantId: session.tenantId,
      invoiceType: (body.invoiceType as InvoiceType) ?? "NORMAL_GST",
      voucherDate,
      customerId: body.customerId ? String(body.customerId) : undefined,
      referenceNo: body.referenceNo ? String(body.referenceNo) : undefined,
      narration: body.narration ? String(body.narration) : undefined,
      lines,
      exchange,
      cashBankPayments,
      creditCustomerPaise,
      emi,
    });

    revalidateTenantTags(session.tenantId, [
      "dashboard",
      "reports",
      "items",
      "stock-imeis",
    ]);
    return jsonOk({ voucher });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update sale", 400);
  }
}
