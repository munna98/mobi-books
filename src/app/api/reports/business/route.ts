import { NextRequest } from "next/server";
import { requireTenantSession } from "@/lib/auth";
import { getCachedBusinessReportSection } from "@/lib/cached-queries";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const fromParam = req.nextUrl.searchParams.get("from") ?? undefined;
    const toParam = req.nextUrl.searchParams.get("to") ?? undefined;
    const section = req.nextUrl.searchParams.get("section");
    const data = await getCachedBusinessReportSection(
      session.tenantId,
      section,
      fromParam,
      toParam
    );
    return jsonOk(data);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load reports", 500);
  }
}
