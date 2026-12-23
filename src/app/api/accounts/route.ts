import { NextRequest } from "next/server";
import { AccountSubGroup, AccountType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET() {
  try {
    const accounts = await prisma.ledgerAccount.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
    });
    return jsonOk({ accounts });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load accounts", 500);
  }
}

export async function POST(req: NextRequest) {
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
        code,
        name,
        accountType,
        subGroup,
        isSystem: false,
        isPartyControl: false,
      },
    });
    return jsonOk({ account }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create account", 400);
  }
}
