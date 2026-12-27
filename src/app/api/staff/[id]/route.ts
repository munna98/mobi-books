import { NextRequest } from "next/server";
import { StaffSalaryType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import { parseUtcDate } from "@/lib/staff-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const { id } = await context.params;
    const existing = await prisma.staffMember.findFirst({
      where: { id, tenantId: session.tenantId },
    });
    if (!existing) return jsonError("Staff member not found.", 404);

    const body = await req.json();
    const data: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) return jsonError("Staff name cannot be empty.");
      data.name = name;
    }
    if (body.phone !== undefined) {
      data.phone = body.phone ? String(body.phone).trim() || null : null;
    }
    if (body.designation !== undefined) {
      data.designation = String(body.designation).trim() || "Staff";
    }
    if (body.salaryType !== undefined) {
      data.salaryType =
        body.salaryType === "DAILY" ? StaffSalaryType.DAILY : StaffSalaryType.MONTHLY;
    }
    if (body.baseSalaryRupees !== undefined) {
      const p = rupeesToPaise(String(body.baseSalaryRupees));
      if (p < 0n) return jsonError("Base salary cannot be negative.");
      data.baseSalaryPaise = p;
    }
    if (body.joiningDate !== undefined) {
      data.joiningDate = parseUtcDate(String(body.joiningDate));
    }
    if (body.isActive !== undefined) {
      data.isActive = Boolean(body.isActive);
    }
    if (body.notes !== undefined) {
      data.notes = body.notes ? String(body.notes).trim() || null : null;
    }

    const updated = await prisma.staffMember.update({
      where: { id },
      data,
    });

    revalidateTenantTags(session.tenantId, ["dashboard"]);
    return jsonOk({ staff: updated });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to update staff member",
      400
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const { id } = await context.params;
    const existing = await prisma.staffMember.findFirst({
      where: { id, tenantId: session.tenantId },
      include: {
        _count: {
          select: { attendances: true, advances: true, payrolls: true },
        },
      },
    });
    if (!existing) return jsonError("Staff member not found.", 404);

    if (
      existing._count.attendances > 0 ||
      existing._count.advances > 0 ||
      existing._count.payrolls > 0
    ) {
      const deactivated = await prisma.staffMember.update({
        where: { id },
        data: { isActive: false },
      });
      return jsonOk({
        staff: deactivated,
        deactivated: true,
        message: "Staff has attendance/payroll history and was marked inactive.",
      });
    }

    await prisma.staffMember.delete({ where: { id } });
    return jsonOk({ deleted: true });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to remove staff member",
      400
    );
  }
}
