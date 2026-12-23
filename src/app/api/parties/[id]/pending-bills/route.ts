import { NextRequest } from "next/server";
import { getPendingBills } from "@/lib/accounting-reports";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const kindParam = req.nextUrl.searchParams.get("kind");
    const kind = kindParam === "PAYABLE" ? "PAYABLE" : "RECEIVABLE";
    const bills = await getPendingBills(id, kind);
    return jsonOk({ bills });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load pending bills", 400);
  }
}
