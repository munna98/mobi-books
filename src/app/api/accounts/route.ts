import { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { AccountSubGroup, AccountType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET() {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const accounts = await prisma.ledgerAccount.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      orderBy: { code: "asc" },
    });
    return jsonOk({ accounts });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load accounts", 500);
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const body = await req.json();
    const code = String(body.code ?? "").trim();
    const name = String(body.name ?? "").trim();
    const accountType = body.accountType as AccountType;
    const subGroup = body.subGroup as AccountSubGroup;

    if (!code || !name || !accountType || !subGroup) {
      return jsonError("code, name, accountType, and subGroup are required.");
    }

    const account = await prisma.ledgerAccount.create({
      data: {
        tenantId: session.tenantId,
        code,
        name,
        accountType,
        subGroup,
        isSystem: false,
        isPartyControl: false,
      },
    });
    revalidateTag(`accounts:${session.tenantId}`, { expire: 0 });
    return jsonOk({ account }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create account", 400);
  }
}
