import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import { PaymentMethod } from "@/lib/payment-methods";
import { parseUtcDate, payStaffPayroll } from "@/lib/staff-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await req.json();

    if (body.action === "PAY") {
      const paymentMethod = (body.paymentMethod ?? "CASH") as PaymentMethod;
      const paymentDate = parseUtcDate(
        String(body.paymentDate ?? new Date().toISOString().slice(0, 10))
      );

      const paid = await payStaffPayroll({
        tenantId: session.tenantId,
        payrollId: id,
        paymentMethod,
        paymentAccountId: body.paymentAccountId ? String(body.paymentAccountId) : null,
        paymentDate,
        postToAccounts: body.postToAccounts !== false,
        note: body.note !== undefined ? String(body.note) : undefined,
      });

      if (paid.voucherId) {
        revalidateTenantTags(session.tenantId, ["dashboard", "reports"]);
      }

      return jsonOk({ payroll: paid });
    }

    const existing = await prisma.staffPayroll.findFirst({
      where: { id, tenantId: session.tenantId },
    });
    if (!existing) return jsonError("Payroll record not found.", 404);
    if (existing.status === "PAID") {
      return jsonError("Cannot edit a payroll that is already paid.");
    }

    const bonusPaise =
      body.bonusRupees !== undefined
        ? rupeesToPaise(String(body.bonusRupees))
        : existing.bonusPaise;
    const deductionPaise =
      body.deductionRupees !== undefined
        ? rupeesToPaise(String(body.deductionRupees))
        : existing.deductionPaise;

    if (bonusPaise < 0n || deductionPaise < 0n) {
      return jsonError("Bonus and deduction cannot be negative.");
    }

    const netPayablePaise =
      existing.earnedSalaryPaise +
      bonusPaise -
      deductionPaise -
      existing.advanceDeductedPaise;

    const updated = await prisma.staffPayroll.update({
      where: { id },
      data: {
        bonusPaise,
        deductionPaise,
        netPayablePaise,
        ...(body.note !== undefined
          ? { note: body.note ? String(body.note).trim() || null : null }
          : {}),
      },
      include: {
        staff: {
          select: { id: true, name: true, designation: true, salaryType: true },
        },
        voucher: { select: { voucherNumber: true } },
      },
    });

    return jsonOk({ payroll: updated });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to update payroll",
      400
    );
  }
}
