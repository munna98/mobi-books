import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import { PaymentMethod } from "@/lib/payment-methods";
import { parseUtcDate, recordStaffAdvance } from "@/lib/staff-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const staffId = req.nextUrl.searchParams.get("staffId");
    const unsettledOnly = req.nextUrl.searchParams.get("unsettledOnly") === "true";

    const advances = await prisma.staffAdvance.findMany({
      where: {
        tenantId: session.tenantId,
        ...(staffId ? { staffId } : {}),
        ...(unsettledOnly ? { isSettled: false } : {}),
      },
      include: {
        staff: { select: { id: true, name: true, designation: true } },
        voucher: { select: { voucherNumber: true } },
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });

    return jsonOk({ advances });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to load staff advances",
      500
    );
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const body = await req.json();
    const staffId = String(body.staffId ?? "").trim();
    if (!staffId) return jsonError("Staff member is required.");

    const date = parseUtcDate(
      String(body.date ?? new Date().toISOString().slice(0, 10))
    );
    const amountPaise = rupeesToPaise(String(body.amountRupees ?? "0"));
    const paymentMethod = (body.paymentMethod ?? "CASH") as PaymentMethod;

    const advance = await recordStaffAdvance({
      tenantId: session.tenantId,
      staffId,
      date,
      amountPaise,
      paymentMethod,
      paymentAccountId: body.paymentAccountId ? String(body.paymentAccountId) : null,
      note: body.note ? String(body.note) : null,
      postToAccounts: body.postToAccounts !== false,
    });

    if (advance.voucherId) {
      revalidateTenantTags(session.tenantId, ["dashboard", "reports"]);
    }

    return jsonOk({ advance }, 201);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to record advance",
      400
    );
  }
}
