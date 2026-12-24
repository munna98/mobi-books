import { NextRequest } from "next/server";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { importOpeningMastersXml } from "@/lib/opening-import";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const body = await req.json();
    const xmlContent = String(body.xmlContent ?? "");
    const openingDateStr = String(
      body.openingDate ?? new Date().toISOString().slice(0, 10)
    );
    const openingDate = new Date(`${openingDateStr}T00:00:00.000Z`);
    if (Number.isNaN(openingDate.getTime())) {
      return jsonError("Invalid openingDate.");
    }

    const result = await importOpeningMastersXml(session.tenantId, xmlContent, openingDate);
    revalidateTenantTags(
      session.tenantId,
      [
        "dashboard",
        "reports",
        "accounts",
        "parties",
        "items",
        "items-catalog",
        "stock-imeis",
      ],
      { expire: 0 }
    );
    return jsonOk(result, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Opening balance import failed", 400);
  }
}
