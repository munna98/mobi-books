import { NextRequest } from "next/server";
import { ItemType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { rupeesToPaise } from "@/lib/money";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  try {
    const itemType = req.nextUrl.searchParams.get("itemType") as ItemType | null;
    const items = await prisma.itemMaster.findMany({
      where: {
        isActive: true,
        ...(itemType ? { itemType } : {}),
      },
      include: {
        taxSlab: true,
        _count: {
          select: {
            phoneUnits: { where: { status: "IN_STOCK" } },
          },
        },
      },
      orderBy: [{ itemType: "asc" }, { name: "asc" }],
    });
    return jsonOk({ items });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load items", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const itemType = body.itemType as ItemType;
    if (!name || !itemType) {
      return jsonError("name and itemType are required.");
    }

    let taxSlabId: string | null = body.taxSlabId ? String(body.taxSlabId).trim() : null;
    let gstRateBps: number;

    if (taxSlabId) {
      const slab = await prisma.taxSlab.findUnique({ where: { id: taxSlabId } });
      if (!slab) {
        return jsonError("Selected tax slab not found.");
      }
      gstRateBps = slab.scheme === "EXEMPT" ? 0 : slab.rateBps;
    } else {
      const gstRatePercent = Number(body.gstRatePercent ?? (itemType === "USED_PHONE" ? 0 : 18));
      gstRateBps = Math.round(gstRatePercent * 100);
      const defaultCode =
        itemType === "USED_PHONE" || gstRateBps === 0
          ? "GST_0"
          : `GST_${Math.round(gstRateBps / 100)}`;
      const fallbackSlab = await prisma.taxSlab.findUnique({ where: { code: defaultCode } });
      if (fallbackSlab) {
        taxSlabId = fallbackSlab.id;
        gstRateBps = fallbackSlab.scheme === "EXEMPT" ? 0 : fallbackSlab.rateBps;
      }
    }

    const defaultSalePaise = body.defaultSaleRupees
      ? rupeesToPaise(String(body.defaultSaleRupees))
      : null;

    const item = await prisma.itemMaster.create({
      data: {
        name,
        itemType,
        brand: body.brand ? String(body.brand).trim() : null,
        model: body.model ? String(body.model).trim() : null,
        sku: body.sku ? String(body.sku).trim() : null,
        barcode: body.barcode ? String(body.barcode).trim() : null,
        hsnSacCode: body.hsnSacCode ? String(body.hsnSacCode).trim() : null,
        taxSlabId,
        gstRateBps,
        defaultSalePaise,
      },
      include: { taxSlab: true },
    });
    return jsonOk({ item }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create item", 400);
  }
}
