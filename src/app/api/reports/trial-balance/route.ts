import { NextRequest } from "next/server";
import { getTrialBalance } from "@/lib/accounting-reports";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  try {
    const asOfParam = req.nextUrl.searchParams.get("asOf");
    const asOfDate = asOfParam ? new Date(`${asOfParam}T00:00:00.000Z`) : undefined;
    const trialBalance = await getTrialBalance(asOfDate);
    return jsonOk({ trialBalance });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to compute trial balance", 500);
  }
}
