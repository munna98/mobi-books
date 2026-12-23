import { NextRequest } from "next/server";
import { getTrialBalance } from "@/lib/accounting-reports";
import { requireTenantSession } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const asOfParam = req.nextUrl.searchParams.get("asOf");
    const asOfDate = asOfParam ? new Date(`${asOfParam}T00:00:00.000Z`) : undefined;
    const trialBalance = await getTrialBalance(session.tenantId, asOfDate);
    return jsonOk({ trialBalance });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to compute trial balance", 500);
  }
}
