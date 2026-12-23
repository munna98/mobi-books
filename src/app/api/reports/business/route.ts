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
import { requireTenantSession } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const fromParam = req.nextUrl.searchParams.get("from");
    const toParam = req.nextUrl.searchParams.get("to");
    const section = req.nextUrl.searchParams.get("section");
    const fromDate = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : undefined;
    const toDate = toParam ? new Date(`${toParam}T00:00:00.000Z`) : undefined;
    const tid = session.tenantId;

    if (section === "sales") {
      const [salesByType, usedPhoneMargins] = await Promise.all([
        getSalesByItemType(tid, fromDate, toDate),
        getUsedPhoneMarginReport(tid),
      ]);
      return jsonOk({ salesByType, usedPhoneMargins });
    }

    if (section === "stock") {
      const stock = await getStockReport(tid);
      return jsonOk({ stock });
    }

    if (section === "outstanding") {
      const [outstanding, pendingEmi] = await Promise.all([
        getOutstandingReport(tid),
        prisma.emiRecord.findMany({
          where: { tenantId: tid, isSettled: false },
          include: {
            financeCompany: { select: { name: true } },
            saleVoucher: { select: { voucherNumber: true, voucherDate: true } },
          },
          orderBy: { createdAt: "asc" },
        }),
      ]);
      return jsonOk({ outstanding, pendingEmi });
    }

    if (section === "financials") {
      const financials = await getPnlAndBalanceSheet(tid);
      return jsonOk({ financials });
    }

    if (section === "gst") {
      const gst = await getGstSummary(tid, fromDate, toDate);
      return jsonOk({ gst });
    }

    if (section === "repairs") {
      const repairsAndReturns = await getRepairAndReturnsReport(tid);
      return jsonOk({ repairsAndReturns });
    }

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
      getSalesByItemType(tid, fromDate, toDate),
      getUsedPhoneMarginReport(tid),
      getStockReport(tid),
      getOutstandingReport(tid),
      prisma.emiRecord.findMany({
        where: { tenantId: tid, isSettled: false },
        include: {
          financeCompany: { select: { name: true } },
          saleVoucher: { select: { voucherNumber: true, voucherDate: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      getPnlAndBalanceSheet(tid),
      getGstSummary(tid, fromDate, toDate),
      getRepairAndReturnsReport(tid),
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
