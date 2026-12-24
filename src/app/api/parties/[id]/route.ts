import { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { PartyType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/serialize";

const PARTY_CONTROL_CODE: Record<PartyType, string> = {
  CUSTOMER: "1101",
  FINANCE_COMPANY: "1102",
  SUPPLIER: "2001",
  CUSTOMER_SUPPLIER: "1101",
};

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const { id } = await params;
    const existing = await prisma.party.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            ledgerEntries: true,
            vouchers: true,
            allocations: true,
            emiFinanced: true,
            repairJobs: true,
          },
        },
      },
    });
    if (!existing || existing.tenantId !== session.tenantId) {
      return jsonError("Party not found.", 404);
    }

    const body = await req.json();
    const name =
      body.name !== undefined ? String(body.name).trim() : existing.name;
    if (!name) {
      return jsonError("Party name cannot be empty.");
    }

    if (name.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await prisma.party.findFirst({
        where: {
          tenantId: session.tenantId,
          id: { not: id },
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true, name: true },
      });
      if (duplicate) {
        return jsonError(`Party "${duplicate.name}" already exists.`, 409);
      }
    }

    const nextType =
      body.partyType !== undefined
        ? (body.partyType as PartyType)
        : existing.partyType;
    if (!PARTY_CONTROL_CODE[nextType]) {
      return jsonError("Invalid partyType.");
    }

    let accountId = existing.accountId;
    if (PARTY_CONTROL_CODE[nextType] !== PARTY_CONTROL_CODE[existing.partyType]) {
      const hasRefs =
        existing._count.ledgerEntries +
          existing._count.vouchers +
          existing._count.allocations +
          existing._count.emiFinanced +
          existing._count.repairJobs >
        0;
      if (hasRefs) {
        return jsonError(
          "Cannot change party type across different control ledgers after transactions exist."
        );
      }
      const controlAccount = await prisma.ledgerAccount.findUnique({
        where: {
          tenantId_code: {
            tenantId: session.tenantId,
            code: PARTY_CONTROL_CODE[nextType],
          },
        },
      });
      if (!controlAccount) {
        return jsonError(
          `Control account ${PARTY_CONTROL_CODE[nextType]} not found.`,
          500
        );
      }
      accountId = controlAccount.id;
    }

    const party = await prisma.party.update({
      where: { id },
      data: {
        name,
        partyType: nextType,
        accountId,
        phone:
          body.phone !== undefined
            ? String(body.phone).trim() || null
            : existing.phone,
        gstin:
          body.gstin !== undefined
            ? String(body.gstin).trim().toUpperCase() || null
            : existing.gstin,
        stateCode:
          body.stateCode !== undefined
            ? String(body.stateCode).trim() || "32"
            : existing.stateCode,
        address:
          body.address !== undefined
            ? String(body.address).trim() || null
            : existing.address,
        idProofType:
          body.idProofType !== undefined
            ? String(body.idProofType).trim() || null
            : existing.idProofType,
        idProofNumber:
          body.idProofNumber !== undefined
            ? String(body.idProofNumber).trim() || null
            : existing.idProofNumber,
      },
      include: { account: true },
    });

    revalidateTag(`parties:${session.tenantId}`, { expire: 0 });
    return jsonOk({ party });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to update party",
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
    const existing = await prisma.party.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            ledgerEntries: true,
            vouchers: true,
            allocations: true,
            emiFinanced: true,
            repairJobs: true,
          },
        },
      },
    });
    if (!existing || existing.tenantId !== session.tenantId) {
      return jsonError("Party not found.", 404);
    }

    const hasRefs =
      existing._count.ledgerEntries +
        existing._count.vouchers +
        existing._count.allocations +
        existing._count.emiFinanced +
        existing._count.repairJobs >
      0;

    if (hasRefs) {
      await prisma.party.update({
        where: { id },
        data: { isActive: false },
      });
      revalidateTag(`parties:${session.tenantId}`, { expire: 0 });
      return jsonOk({
        deleted: true,
        archived: true,
        message: `Archived "${existing.name}" (used in past transactions).`,
      });
    }

    await prisma.party.delete({ where: { id } });
    revalidateTag(`parties:${session.tenantId}`, { expire: 0 });
    return jsonOk({
      deleted: true,
      archived: false,
      message: `Deleted "${existing.name}".`,
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to delete party",
      400
    );
  }
}
