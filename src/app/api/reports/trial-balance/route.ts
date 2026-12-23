import { NextRequest } from "next/server";
import { requireTenantSession } from "@/lib/auth";
import { getCachedTrialBalance } from "@/lib/cached-queries";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const asOfParam = req.nextUrl.searchParams.get("asOf") ?? undefined;
    const trialBalance = await getCachedTrialBalance(session.tenantId, asOfParam);
    return jsonOk({ trialBalance });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to compute trial balance", 500);
  }
}
