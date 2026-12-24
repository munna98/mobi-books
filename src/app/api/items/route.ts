import { NextRequest } from "next/server";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { ItemType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { getCachedItemsFull } from "@/lib/cached-queries";
import { rupeesToPaise } from "@/lib/money";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const itemType = req.nextUrl.searchParams.get("itemType") as ItemType | null;
    const allItems = await getCachedItemsFull(session.tenantId);
    const items = itemType
      ? allItems.filter((item) => item.itemType === itemType)
      : allItems;
    return jsonOk({ items });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load items", 500);
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const itemType = body.itemType as ItemType;
    if (!name || !itemType) {
      return jsonError("name and itemType are required.");
    }

    const duplicate = await prisma.itemMaster.findFirst({
      where: {
        tenantId: session.tenantId,
        name: { equals: name, mode: "insensitive" },
      },
      select: { id: true, name: true },
    });
    if (duplicate) {
      return jsonError(`Item "${duplicate.name}" already exists.`, 409);
    }

    let taxSlabId: string | null = body.taxSlabId ? String(body.taxSlabId).trim() : null;
    let gstRateBps: number;

    if (taxSlabId) {
      const slab = await prisma.taxSlab.findUnique({ where: { id: taxSlabId } });
      if (!slab || slab.tenantId !== session.tenantId) {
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
      const fallbackSlab = await prisma.taxSlab.findUnique({
        where: { tenantId_code: { tenantId: session.tenantId, code: defaultCode } },
      });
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
        tenantId: session.tenantId,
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
    revalidateTenantTags(session.tenantId, ["items", "items-catalog"], { expire: 0 });
    return jsonOk({ item }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create item", 400);
  }
}
