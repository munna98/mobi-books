import { NextRequest } from "next/server";
import { StaffSalaryType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import { parseUtcDate } from "@/lib/staff-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const activeOnly = req.nextUrl.searchParams.get("activeOnly") === "true";
    const staff = await prisma.staffMember.findMany({
      where: {
        tenantId: session.tenantId,
        ...(activeOnly ? { isActive: true } : {}),
      },
      include: {
        advances: {
          where: { isSettled: false },
          select: { id: true, amountPaise: true },
        },
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });

    const enriched = staff.map((s) => ({
      ...s,
      pendingAdvancePaise: s.advances.reduce((acc, a) => acc + a.amountPaise, 0n),
    }));

    return jsonOk({ staff: enriched });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to load staff",
      500
    );
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) return jsonError("Staff name is required.");

    const salaryType: StaffSalaryType =
      body.salaryType === "DAILY" ? "DAILY" : "MONTHLY";
    const baseSalaryPaise = rupeesToPaise(String(body.baseSalaryRupees ?? "0"));
    if (baseSalaryPaise < 0n) {
      return jsonError("Base salary cannot be negative.");
    }

    const joiningDateStr = String(
      body.joiningDate ?? new Date().toISOString().slice(0, 10)
    );
    const joiningDate = parseUtcDate(joiningDateStr);

    const created = await prisma.staffMember.create({
      data: {
        tenantId: session.tenantId,
        name,
        phone: body.phone ? String(body.phone).trim() || null : null,
        designation: String(body.designation ?? "Staff").trim() || "Staff",
        salaryType,
        baseSalaryPaise,
        joiningDate,
        notes: body.notes ? String(body.notes).trim() || null : null,
      },
    });

    revalidateTenantTags(session.tenantId, ["dashboard"]);
    return jsonOk({ staff: created }, 201);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to create staff member",
      400
    );
  }
}
