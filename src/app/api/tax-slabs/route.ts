import { NextRequest } from "next/server";
import { ItemType, TaxScheme } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/serialize";
import { seedTenantTaxSlabs } from "@/lib/tenant";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const includeInactive = req.nextUrl.searchParams.get("includeInactive") === "true";
    let slabs = await prisma.taxSlab.findMany({
      where: {
        tenantId: session.tenantId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        _count: {
          select: { items: { where: { isActive: true } } },
        },
      },
      orderBy: [{ scheme: "asc" }, { rateBps: "desc" }, { name: "asc" }],
    });

    if (slabs.length === 0) {
      await seedTenantTaxSlabs(prisma, session.tenantId);
      slabs = await prisma.taxSlab.findMany({
        where: {
          tenantId: session.tenantId,
          ...(includeInactive ? {} : { isActive: true }),
        },
        include: {
          _count: {
            select: { items: { where: { isActive: true } } },
          },
        },
        orderBy: [{ scheme: "asc" }, { rateBps: "desc" }, { name: "asc" }],
      });
    }

    return jsonOk({ slabs });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load tax slabs", 500);
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const body = await req.json();
    const code = String(body.code ?? "").trim().toUpperCase().replace(/\s+/g, "_");
    const name = String(body.name ?? "").trim();
    const scheme = (body.scheme as TaxScheme) || "NORMAL";
    const ratePercent = Number(body.ratePercent ?? 0);

    if (!code || !name) {
      return jsonError("code and name are required.");
    }
    if (!Number.isFinite(ratePercent) || ratePercent < 0 || ratePercent > 100) {
      return jsonError("ratePercent must be between 0 and 100.");
    }

    const rateBps = scheme === "EXEMPT" ? 0 : Math.round(ratePercent * 100);
    const slab = await prisma.taxSlab.create({
      data: {
        tenantId: session.tenantId,
        code,
        name,
        scheme,
        rateBps,
        description: body.description ? String(body.description).trim() : null,
      },
    });
    return jsonOk({ slab }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create tax slab", 400);
  }
}

export async function PATCH(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const body = await req.json();

    // Action 1: Bulk migrate items from one slab to another
    if (body.action === "migrate") {
      const fromSlabId = String(body.fromSlabId ?? "").trim();
      const toSlabId = String(body.toSlabId ?? "").trim();
      const itemType = body.itemType ? (String(body.itemType) as ItemType) : undefined;

      if (!fromSlabId || !toSlabId) {
        return jsonError("fromSlabId and toSlabId are required for migration.");
      }
      if (fromSlabId === toSlabId) {
        return jsonError("Source and target tax slabs must be different.");
      }

      const targetSlab = await prisma.taxSlab.findUnique({ where: { id: toSlabId } });
      if (!targetSlab || targetSlab.tenantId !== session.tenantId) {
        return jsonError("Target tax slab not found.", 404);
      }

      const effectiveRateBps = targetSlab.scheme === "EXEMPT" ? 0 : targetSlab.rateBps;
      const result = await prisma.itemMaster.updateMany({
        where: {
          tenantId: session.tenantId,
          taxSlabId: fromSlabId,
          ...(itemType ? { itemType } : {}),
        },
        data: {
          taxSlabId: targetSlab.id,
          gstRateBps: effectiveRateBps,
        },
      });

      return jsonOk({ migratedCount: result.count, targetSlab });
    }

    // Action 2: Update a tax slab (and sync cached gstRateBps on linked ItemMaster rows)
    const id = String(body.id ?? "").trim();
    if (!id) {
      return jsonError("Tax slab id is required.");
    }

    const existing = await prisma.taxSlab.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== session.tenantId) {
      return jsonError("Tax slab not found.", 404);
    }

    const nextScheme = (body.scheme as TaxScheme) ?? existing.scheme;
    const nextRateBps =
      body.ratePercent !== undefined
        ? nextScheme === "EXEMPT"
          ? 0
          : Math.round(Number(body.ratePercent) * 100)
        : existing.rateBps;

    if (!Number.isFinite(nextRateBps) || nextRateBps < 0 || nextRateBps > 10000) {
      return jsonError("Invalid GST rate.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const slab = await tx.taxSlab.update({
        where: { id },
        data: {
          name: body.name !== undefined ? String(body.name).trim() : existing.name,
          scheme: nextScheme,
          rateBps: nextRateBps,
          isActive: body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive,
          description:
            body.description !== undefined
              ? body.description
                ? String(body.description).trim()
                : null
              : existing.description,
        },
      });

      // Keep cached gstRateBps on linked ItemMaster rows in sync
      await tx.itemMaster.updateMany({
        where: { taxSlabId: slab.id },
        data: { gstRateBps: slab.scheme === "EXEMPT" ? 0 : slab.rateBps },
      });

      return slab;
    });

    return jsonOk({ slab: updated });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update tax slab", 400);
  }
}

export async function DELETE(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    let id = req.nextUrl.searchParams.get("id")?.trim() ?? "";
    if (!id) {
      try {
        const body = await req.json();
        id = String(body.id ?? "").trim();
      } catch {
        // ignore missing body
      }
    }
    if (!id) {
      return jsonError("Tax slab id is required.");
    }

    const existing = await prisma.taxSlab.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            items: true,
            purchaseLines: true,
            saleLines: true,
          },
        },
      },
    });
    if (!existing || existing.tenantId !== session.tenantId) {
      return jsonError("Tax slab not found.", 404);
    }
    if (existing.isSystem) {
      return jsonError("System tax slabs cannot be deleted.");
    }

    const hasRefs =
      existing._count.items +
        existing._count.purchaseLines +
        existing._count.saleLines >
      0;

    if (hasRefs) {
      await prisma.taxSlab.update({
        where: { id },
        data: { isActive: false },
      });
      return jsonOk({
        deleted: true,
        archived: true,
        message: `Deactivated "${existing.name}" (linked to items or invoices).`,
      });
    }

    await prisma.taxSlab.delete({ where: { id } });
    return jsonOk({
      deleted: true,
      archived: false,
      message: `Deleted "${existing.name}".`,
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to delete tax slab",
      400
    );
  }
}
