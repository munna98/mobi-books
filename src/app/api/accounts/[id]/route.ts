import { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { AccountSubGroup, AccountType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const { id } = await params;
    const existing = await prisma.ledgerAccount.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            ledgerEntries: true,
            parties: true,
          },
        },
      },
    });
    if (!existing || existing.tenantId !== session.tenantId) {
      return jsonError("Account not found.", 404);
    }
    if (existing.isSystem || existing.isPartyControl) {
      return jsonError("System and party-control accounts cannot be edited.");
    }

    const body = await req.json();
    const code =
      body.code !== undefined ? String(body.code).trim() : existing.code;
    const name =
      body.name !== undefined ? String(body.name).trim() : existing.name;
    const accountType =
      body.accountType !== undefined
        ? (body.accountType as AccountType)
        : existing.accountType;
    const subGroup =
      body.subGroup !== undefined
        ? (body.subGroup as AccountSubGroup)
        : existing.subGroup;

    if (!code || !name) {
      return jsonError("code and name cannot be empty.");
    }

    const typeChanged =
      accountType !== existing.accountType || subGroup !== existing.subGroup;
    const hasRefs = existing._count.ledgerEntries + existing._count.parties > 0;
    if (typeChanged && hasRefs) {
      return jsonError(
        "Cannot change account type or sub-group after ledger entries exist."
      );
    }

    const account = await prisma.ledgerAccount.update({
      where: { id },
      data: {
        code,
        name,
        accountType,
        subGroup,
      },
    });

    revalidateTag(`accounts:${session.tenantId}`, { expire: 0 });
    return jsonOk({ account });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to update account",
      400
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const { id } = await params;
    const existing = await prisma.ledgerAccount.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            ledgerEntries: true,
            parties: true,
          },
        },
      },
    });
    if (!existing || existing.tenantId !== session.tenantId) {
      return jsonError("Account not found.", 404);
    }
    if (existing.isSystem || existing.isPartyControl) {
      return jsonError("System and party-control accounts cannot be deleted.");
    }

    const hasRefs = existing._count.ledgerEntries + existing._count.parties > 0;
    if (hasRefs) {
      await prisma.ledgerAccount.update({
        where: { id },
        data: { isActive: false },
      });
      revalidateTag(`accounts:${session.tenantId}`, { expire: 0 });
      return jsonOk({
        deleted: true,
        archived: true,
        message: `Archived "${existing.name}" (used in past ledger entries).`,
      });
    }

    await prisma.ledgerAccount.delete({ where: { id } });
    revalidateTag(`accounts:${session.tenantId}`, { expire: 0 });
    return jsonOk({
      deleted: true,
      archived: false,
      message: `Deleted "${existing.name}".`,
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to delete account",
      400
    );
  }
}
