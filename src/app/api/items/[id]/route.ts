import { NextRequest } from "next/server";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { rupeesToPaise } from "@/lib/money";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const { id } = await params;
    const existing = await prisma.itemMaster.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== session.tenantId) {
      return jsonError("Item not found.", 404);
    }

    const body = await req.json();
    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    if (!name) {
      return jsonError("Item name cannot be empty.");
    }

    if (name.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await prisma.itemMaster.findFirst({
        where: {
          tenantId: session.tenantId,
          id: { not: id },
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true, name: true },
      });
      if (duplicate) {
        return jsonError(`Item "${duplicate.name}" already exists.`, 409);
      }
    }

    const defaultSalePaise =
      body.defaultSaleRupees !== undefined
        ? String(body.defaultSaleRupees).trim()
          ? rupeesToPaise(String(body.defaultSaleRupees))
          : null
        : existing.defaultSalePaise;

    let taxSlabId = existing.taxSlabId;
    let gstRateBps = existing.gstRateBps;
    if (body.taxSlabId !== undefined) {
      const nextSlabId = body.taxSlabId ? String(body.taxSlabId).trim() : null;
      if (nextSlabId) {
        const slab = await prisma.taxSlab.findUnique({ where: { id: nextSlabId } });
        if (!slab || slab.tenantId !== session.tenantId) {
          return jsonError("Selected tax slab not found.");
        }
        taxSlabId = slab.id;
        gstRateBps = slab.scheme === "EXEMPT" ? 0 : slab.rateBps;
      } else {
        taxSlabId = null;
      }
    }

    const item = await prisma.itemMaster.update({
      where: { id },
      data: {
        name,
        brand:
          body.brand !== undefined
            ? String(body.brand).trim() || null
            : existing.brand,
        model:
          body.model !== undefined
            ? String(body.model).trim() || null
            : existing.model,
        sku:
          body.sku !== undefined ? String(body.sku).trim() || null : existing.sku,
        barcode:
          body.barcode !== undefined
            ? String(body.barcode).trim() || null
            : existing.barcode,
        hsnSacCode:
          body.hsnSacCode !== undefined
            ? String(body.hsnSacCode).trim() || null
            : existing.hsnSacCode,
        taxSlabId,
        gstRateBps,
        defaultSalePaise,
      },
      include: { taxSlab: true },
    });
    revalidateTenantTags(
      session.tenantId,
      ["items", "items-catalog", "stock-imeis"],
      { expire: 0 }
    );
    return jsonOk({ item });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to update item",
      400
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const { id } = await params;
    const existing = await prisma.itemMaster.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            phoneUnits: true,
            purchaseLines: true,
            saleLines: true,
            stockMovements: true,
            repairParts: true,
            refurbParts: true,
          },
        },
      },
    });
    if (!existing || existing.tenantId !== session.tenantId) {
      return jsonError("Item not found.", 404);
    }

    const inStockPhones = await prisma.phoneUnit.count({
      where: { itemMasterId: id, status: "IN_STOCK" },
    });
    if (existing.stockQty > 0 || inStockPhones > 0) {
      return jsonError("Cannot delete item while stock is on hand.");
    }

    const hasRefs =
      existing._count.phoneUnits +
        existing._count.purchaseLines +
        existing._count.saleLines +
        existing._count.stockMovements +
        existing._count.repairParts +
        existing._count.refurbParts >
      0;

    if (hasRefs) {
      await prisma.itemMaster.update({
        where: { id },
        data: { isActive: false },
      });
      revalidateTenantTags(
      session.tenantId,
      ["items", "items-catalog", "stock-imeis"],
      { expire: 0 }
    );
      return jsonOk({
        deleted: true,
        archived: true,
        message: `Archived "${existing.name}" (used in past transactions).`,
      });
    }

    await prisma.itemMaster.delete({ where: { id } });
    revalidateTenantTags(
      session.tenantId,
      ["items", "items-catalog", "stock-imeis"],
      { expire: 0 }
    );
    return jsonOk({
      deleted: true,
      archived: false,
      message: `Deleted "${existing.name}".`,
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to delete item",
      400
    );
  }
}
