import { NextRequest } from "next/server";
import { VoucherType } from "@prisma/client";
import { getDayBook } from "@/lib/accounting-reports";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const fromStr = req.nextUrl.searchParams.get("from") ?? today;
    const toStr = req.nextUrl.searchParams.get("to") ?? today;
    const typeParam = req.nextUrl.searchParams.get("voucherType") as VoucherType | null;

    const fromDate = new Date(`${fromStr}T00:00:00.000Z`);
    const toDate = new Date(`${toStr}T00:00:00.000Z`);

    const vouchers = await getDayBook(fromDate, toDate, typeParam || undefined);
    return jsonOk({ vouchers });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load day book", 500);
  }
}
