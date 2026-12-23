import { NextRequest } from "next/server";
import { RepairStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { rupeesToPaise } from "@/lib/money";
import { createRepairJobCard } from "@/lib/repair-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const status = req.nextUrl.searchParams.get("status") as RepairStatus | null;
    const jobs = await prisma.repairJobCard.findMany({
      where: {
        tenantId: session.tenantId,
        ...(status ? { status } : {}),
      },
      include: {
        customer: true,
        deliveryVoucher: { select: { voucherNumber: true, totalPaise: true } },
        partsUsed: {
          include: { itemMaster: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return jsonOk({ jobs });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load repair jobs", 500);
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const body = await req.json();
    const job = await createRepairJobCard({
      tenantId: session.tenantId,
      customerId: body.customerId ? String(body.customerId) : undefined,
      customerName: String(body.customerName ?? ""),
      customerPhone: String(body.customerPhone ?? ""),
      deviceModel: String(body.deviceModel ?? ""),
      imei: body.imei ? String(body.imei) : undefined,
      issueDescription: String(body.issueDescription ?? ""),
      estimatedPaise: body.estimatedRupees
        ? rupeesToPaise(String(body.estimatedRupees))
        : 0n,
    });
    revalidateTenantTags(session.tenantId, ["dashboard", "reports"]);
    return jsonOk({ job }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create job card", 400);
  }
}
