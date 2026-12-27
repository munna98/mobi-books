import { NextRequest } from "next/server";
import { ItemType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const sp = req.nextUrl.searchParams;
    const itemMasterId = sp.get("itemMasterId")?.trim() || undefined;
    const imei = sp.get("imei")?.trim() || undefined;
    const q = sp.get("q")?.trim() || undefined;
    const itemType = sp.get("itemType") as ItemType | null;
    const direction = sp.get("direction"); // "IN" | "OUT"
    const from = sp.get("from")?.trim();
    const to = sp.get("to")?.trim();
    const rawLimit = Number(sp.get("limit") || "200");
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 500) : 200;

    const voucherDateFilter: Prisma.DateTimeFilter = {};
    if (from) {
      const d = new Date(from);
      if (!Number.isNaN(d.getTime())) voucherDateFilter.gte = d;
    }
    if (to) {
      const d = new Date(to);
      if (!Number.isNaN(d.getTime())) voucherDateFilter.lte = d;
    }

    const where: Prisma.StockMovementWhereInput = {
      tenantId: session.tenantId,
      ...(itemMasterId ? { itemMasterId } : {}),
      ...(itemType ? { itemType } : {}),
      ...(direction === "IN"
        ? { qtyDelta: { gt: 0 } }
        : direction === "OUT"
          ? { qtyDelta: { lt: 0 } }
          : {}),
      ...(imei
        ? {
            phoneUnit: {
              imei: { contains: imei, mode: "insensitive" },
            },
          }
        : {}),
      ...(Object.keys(voucherDateFilter).length > 0
        ? { voucher: { voucherDate: voucherDateFilter } }
        : {}),
      ...(q
        ? {
            OR: [
              { itemMaster: { name: { contains: q, mode: "insensitive" } } },
              { itemMaster: { sku: { contains: q, mode: "insensitive" } } },
              { itemMaster: { barcode: { contains: q, mode: "insensitive" } } },
              { phoneUnit: { imei: { contains: q, mode: "insensitive" } } },
              { voucher: { voucherNumber: { contains: q, mode: "insensitive" } } },
              { voucher: { party: { name: { contains: q, mode: "insensitive" } } } },
            ],
          }
        : {}),
    };

    const movements = await prisma.stockMovement.findMany({
      where,
      select: {
        id: true,
        qtyDelta: true,
        unitCostPaise: true,
        totalCostPaise: true,
        itemType: true,
        createdAt: true,
        voucher: {
          select: {
            id: true,
            voucherNumber: true,
            voucherType: true,
            voucherDate: true,
            party: {
              select: { id: true, name: true },
            },
          },
        },
        itemMaster: {
          select: {
            id: true,
            name: true,
            brand: true,
            sku: true,
            barcode: true,
          },
        },
        phoneUnit: {
          select: {
            id: true,
            imei: true,
            color: true,
            status: true,
          },
        },
      },
      orderBy: [{ voucher: { voucherDate: "desc" } }, { createdAt: "desc" }],
      take: limit,
    });

    return jsonOk({ movements });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to load stock movements",
      500
    );
  }
}
