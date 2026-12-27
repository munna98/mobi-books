import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { generateMonthlyPayroll } from "@/lib/staff-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const now = new Date();
    const year = Number(req.nextUrl.searchParams.get("year") ?? now.getUTCFullYear());
    const month = Number(req.nextUrl.searchParams.get("month") ?? now.getUTCMonth() + 1);

    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
      return jsonError("Invalid year or month.");
    }

    const payrolls = await prisma.staffPayroll.findMany({
      where: { tenantId: session.tenantId, year, month },
      include: {
        staff: {
          select: { id: true, name: true, designation: true, salaryType: true },
        },
        voucher: { select: { voucherNumber: true } },
      },
      orderBy: { staff: { name: "asc" } },
    });

    return jsonOk({ payrolls, year, month });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to load payroll",
      500
    );
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const body = await req.json();
    const year = Number(body.year);
    const month = Number(body.month);
    const workingDays = body.workingDays ? Number(body.workingDays) : undefined;
    const staffId = body.staffId ? String(body.staffId) : undefined;

    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
      return jsonError("Valid year and month are required.");
    }

    await generateMonthlyPayroll({
      tenantId: session.tenantId,
      year,
      month,
      workingDays,
      staffId,
    });

    const payrolls = await prisma.staffPayroll.findMany({
      where: { tenantId: session.tenantId, year, month },
      include: {
        staff: {
          select: { id: true, name: true, designation: true, salaryType: true },
        },
        voucher: { select: { voucherNumber: true } },
      },
      orderBy: { staff: { name: "asc" } },
    });

    revalidateTenantTags(session.tenantId, ["dashboard"]);
    return jsonOk({ payrolls });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to generate payroll",
      400
    );
  }
}
