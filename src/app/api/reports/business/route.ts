import { NextRequest } from "next/server";
import {
  getGstSummary,
  getOutstandingReport,
  getPnlAndBalanceSheet,
  getRepairAndReturnsReport,
  getSalesByItemType,
  getStockReport,
  getUsedPhoneMarginReport,
} from "@/lib/business-reports";
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  try {
    const fromParam = req.nextUrl.searchParams.get("from");
    const toParam = req.nextUrl.searchParams.get("to");
    const fromDate = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : undefined;
    const toDate = toParam ? new Date(`${toParam}T00:00:00.000Z`) : undefined;

    const [
      salesByType,
      usedPhoneMargins,
      stock,
      outstanding,
      pendingEmi,
      financials,
      gst,
      repairsAndReturns,
    ] = await Promise.all([
      getSalesByItemType(fromDate, toDate),
      getUsedPhoneMarginReport(),
      getStockReport(),
      getOutstandingReport(),
      prisma.emiRecord.findMany({
        where: { isSettled: false },
        include: {
          financeCompany: { select: { name: true } },
          saleVoucher: { select: { voucherNumber: true, voucherDate: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      getPnlAndBalanceSheet(),
      getGstSummary(fromDate, toDate),
      getRepairAndReturnsReport(),
    ]);

    return jsonOk({
      salesByType,
      usedPhoneMargins,
      stock,
      outstanding,
      pendingEmi,
      financials,
      gst,
      repairsAndReturns,
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load reports", 500);
  }
}
