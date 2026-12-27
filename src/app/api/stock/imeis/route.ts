import { NextRequest } from "next/server";
import { ImeiStatus, ItemType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const status = req.nextUrl.searchParams.get("status") as ImeiStatus | null;
    const itemType = req.nextUrl.searchParams.get("itemType") as ItemType | null;
    const itemMasterId = req.nextUrl.searchParams.get("itemMasterId");
    const compact = req.nextUrl.searchParams.get("compact") === "1";

    if (compact) {
      const units = await prisma.phoneUnit.findMany({
        where: {
          tenantId: session.tenantId,
          ...(status ? { status } : {}),
          ...(itemType ? { itemType } : {}),
          ...(itemMasterId ? { itemMasterId } : {}),
        },
        select: {
          id: true,
          imei: true,
          color: true,
          itemMasterId: true,
          itemType: true,
          purchaseCostPaise: true,
          refurbCostPaise: true,
          salePricePaise: true,
          itemMaster: {
            select: {
              name: true,
              defaultSalePaise: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });
      return jsonOk({ units });
    }

    const units = await prisma.phoneUnit.findMany({
      where: {
        tenantId: session.tenantId,
        ...(status ? { status } : {}),
        ...(itemType ? { itemType } : {}),
        ...(itemMasterId ? { itemMasterId } : {}),
      },
      include: {
        itemMaster: {
          select: {
            id: true,
            name: true,
            brand: true,
            model: true,
            sku: true,
            defaultSalePaise: true,
          },
        },
        purchaseVoucher: {
          select: { voucherNumber: true, voucherDate: true },
        },
        saleVoucher: {
          select: { voucherNumber: true, voucherDate: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return jsonOk({ units });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load IMEI stock", 500);
  }
}
