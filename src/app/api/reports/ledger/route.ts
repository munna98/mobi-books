import { NextRequest } from "next/server";
import { getLedgerStatement } from "@/lib/accounting-reports";
import { requireTenantSession } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const accountId = req.nextUrl.searchParams.get("accountId");
    if (!accountId) {
      return jsonError("accountId is required.");
    }
    const fromParam = req.nextUrl.searchParams.get("from");
    const toParam = req.nextUrl.searchParams.get("to");
    const partyId = req.nextUrl.searchParams.get("partyId") || undefined;

    const fromDate = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : undefined;
    const toDate = toParam ? new Date(`${toParam}T00:00:00.000Z`) : undefined;

    const statement = await getLedgerStatement(session.tenantId, accountId, fromDate, toDate, partyId);
    return jsonOk({ statement });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load ledger statement", 400);
  }
}
