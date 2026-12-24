import { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { PartyType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { getCachedPartiesFull } from "@/lib/cached-queries";
import { jsonError, jsonOk } from "@/lib/serialize";

const PARTY_CONTROL_CODE: Record<PartyType, string> = {
  CUSTOMER: "1101",
  FINANCE_COMPANY: "1102",
  SUPPLIER: "2001",
  CUSTOMER_SUPPLIER: "1101",
};

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const partyType = req.nextUrl.searchParams.get("partyType") as PartyType | null;
    const allParties = await getCachedPartiesFull(session.tenantId);
    const parties = partyType
      ? allParties.filter((p) => p.partyType === partyType)
      : allParties;
    return jsonOk({ parties });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load parties", 500);
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const partyType = body.partyType as PartyType;
    if (!name || !partyType || !PARTY_CONTROL_CODE[partyType]) {
      return jsonError("Valid name and partyType are required.");
    }

    const duplicate = await prisma.party.findFirst({
      where: {
        tenantId: session.tenantId,
        name: { equals: name, mode: "insensitive" },
      },
      select: { id: true, name: true },
    });
    if (duplicate) {
      return jsonError(`Party "${duplicate.name}" already exists.`, 409);
    }

    const controlCode = PARTY_CONTROL_CODE[partyType];
    const controlAccount = await prisma.ledgerAccount.findUnique({
      where: {
        tenantId_code: { tenantId: session.tenantId, code: controlCode },
      },
    });
    if (!controlAccount) {
      return jsonError(`Control account ${controlCode} not found. Run seed first.`, 500);
    }

    const party = await prisma.party.create({
      data: {
        tenantId: session.tenantId,
        name,
        partyType,
        phone: body.phone ? String(body.phone).trim() : null,
        gstin: body.gstin ? String(body.gstin).trim().toUpperCase() : null,
        stateCode: body.stateCode ? String(body.stateCode).trim() : "32",
        address: body.address ? String(body.address).trim() : null,
        idProofType: body.idProofType ? String(body.idProofType).trim() : null,
        idProofNumber: body.idProofNumber ? String(body.idProofNumber).trim() : null,
        accountId: controlAccount.id,
      },
      include: { account: true },
    });
    revalidateTag(`parties:${session.tenantId}`, { expire: 0 });
    return jsonOk({ party }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create party", 400);
  }
}
