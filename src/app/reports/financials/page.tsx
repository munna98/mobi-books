"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  fmtPaise,
  ReportPageHeader,
  useBusinessReport,
} from "@/components/reports/BusinessReportShell";
import { ExportButtons } from "@/components/ExportButtons";
import { ExportDocument, fmtPaisePdf, paiseToNumber } from "@/lib/export-utils";

interface AccountAmountRow {
  code: string;
  name: string;
  amountPaise: string;
}

interface FinancialsReportData {
  financials: {
    pnl: {
      incomeRows: AccountAmountRow[];
      expenseRows: AccountAmountRow[];
      netProfitPaise: string;
    };
    balanceSheet: {
      assetRows: AccountAmountRow[];
      totalAssetsPaise: string;
      liabilityRows: AccountAmountRow[];
      equityRows: AccountAmountRow[];
      netProfitPaise: string;
      totalLiabilitiesAndEquityPaise: string;
      differencePaise: string;
    };
  };
}

export default function FinancialsReportPage() {
  const { data, loading, load } = useBusinessReport<FinancialsReportData>("financials");

  function buildExportDoc(): ExportDocument | null {
    if (!data) return null;
    const { pnl, balanceSheet } = data.financials;
    const pnlRows = [
      ...pnl.incomeRows.map((r) => ["Income", r.code, r.name, fmtPaisePdf(r.amountPaise)]),
      ...pnl.expenseRows.map((r) => ["Expense", r.code, r.name, fmtPaisePdf(r.amountPaise)]),
    ];
    const pnlExcelRows = [
      ...pnl.incomeRows.map((r) => ["Income", r.code, r.name, paiseToNumber(r.amountPaise)]),
      ...pnl.expenseRows.map((r) => ["Expense", r.code, r.name, paiseToNumber(r.amountPaise)]),
    ];

    const bsRows = [
      ...balanceSheet.assetRows.map((r) => ["Asset", r.code, r.name, fmtPaisePdf(r.amountPaise)]),
      ...balanceSheet.liabilityRows.map((r) => ["Liability", r.code, r.name, fmtPaisePdf(r.amountPaise)]),
      ...balanceSheet.equityRows.map((r) => ["Equity", r.code, r.name, fmtPaisePdf(r.amountPaise)]),
      ["Equity", "-", "Current Period Profit", fmtPaisePdf(balanceSheet.netProfitPaise)],
    ];
    const bsExcelRows = [
      ...balanceSheet.assetRows.map((r) => ["Asset", r.code, r.name, paiseToNumber(r.amountPaise)]),
      ...balanceSheet.liabilityRows.map((r) => ["Liability", r.code, r.name, paiseToNumber(r.amountPaise)]),
      ...balanceSheet.equityRows.map((r) => ["Equity", r.code, r.name, paiseToNumber(r.amountPaise)]),
      ["Equity", "-", "Current Period Profit", paiseToNumber(balanceSheet.netProfitPaise)],
    ];

    return {
      title: "Profit & Loss and Balance Sheet",
      subtitle: "Financial statements from posted ledger balances",
      filename: "financials-pnl-balance-sheet",
      sections: [
        {
          title: "Profit & Loss Statement",
          sheetName: "Profit & Loss",
          headers: ["Category", "Code", "Account", "Amount"],
          columnAligns: ["left", "left", "left", "right"],
          rows: pnlRows,
          excelRows: pnlExcelRows,
          summary: [
            { label: "Net Profit / (Loss)", value: fmtPaisePdf(pnl.netProfitPaise) },
          ],
          emptyMessage: "No P&L entries.",
        },
        {
          title: "Balance Sheet",
          sheetName: "Balance Sheet",
          headers: ["Category", "Code", "Account", "Amount"],
          columnAligns: ["left", "left", "left", "right"],
          rows: bsRows,
          excelRows: bsExcelRows,
          summary: [
            { label: "Total Assets", value: fmtPaisePdf(balanceSheet.totalAssetsPaise) },
            {
              label: "Total Liabilities & Equity",
              value: fmtPaisePdf(balanceSheet.totalLiabilitiesAndEquityPaise),
            },
            { label: "Difference", value: fmtPaisePdf(balanceSheet.differencePaise) },
          ],
          emptyMessage: "No Balance Sheet entries.",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <ReportPageHeader
        title="P&L & Balance Sheet"
        description="Profit & Loss statement and Balance Sheet from posted ledger balances."
        onApply={load}
        loading={loading}
        actions={<ExportButtons getDocument={buildExportDoc} disabled={!data || loading} />}
      />

      {data && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Profit &amp; Loss</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="font-semibold text-foreground/85">Income</div>
              {data.financials.pnl.incomeRows.map((r) => (
                <div key={r.code} className="flex justify-between">
                  <span>{r.name}</span>
                  <span className="tabular-nums">{fmtPaise(r.amountPaise)}</span>
                </div>
              ))}
              <div className="font-semibold text-foreground/85 pt-2">Expenses</div>
              {data.financials.pnl.expenseRows.map((r) => (
                <div key={r.code} className="flex justify-between">
                  <span>{r.name}</span>
                  <span className="tabular-nums">{fmtPaise(r.amountPaise)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t pt-2 font-bold text-base">
                <span>Net Profit / (Loss)</span>
                <span className="tabular-nums">{fmtPaise(data.financials.pnl.netProfitPaise)}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Balance Sheet</CardTitle>
              <Badge
                variant={
                  BigInt(data.financials.balanceSheet.differencePaise) === 0n
                    ? "success"
                    : "destructive"
                }
              >
                Diff: {fmtPaise(data.financials.balanceSheet.differencePaise)}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="font-semibold text-foreground/85">Assets</div>
              {data.financials.balanceSheet.assetRows.map((r) => (
                <div key={r.code} className="flex justify-between">
                  <span>{r.name}</span>
                  <span className="tabular-nums">{fmtPaise(r.amountPaise)}</span>
                </div>
              ))}
              <div className="flex justify-between font-bold border-t pt-1">
                <span>Total Assets</span>
                <span className="tabular-nums">
                  {fmtPaise(data.financials.balanceSheet.totalAssetsPaise)}
                </span>
              </div>
              <div className="font-semibold text-foreground/85 pt-2">Liabilities &amp; Equity</div>
              {data.financials.balanceSheet.liabilityRows.map((r) => (
                <div key={r.code} className="flex justify-between">
                  <span>{r.name}</span>
                  <span className="tabular-nums">{fmtPaise(r.amountPaise)}</span>
                </div>
              ))}
              {data.financials.balanceSheet.equityRows.map((r) => (
                <div key={r.code} className="flex justify-between">
                  <span>{r.name}</span>
                  <span className="tabular-nums">{fmtPaise(r.amountPaise)}</span>
                </div>
              ))}
              <div className="flex justify-between">
                <span>Current Period Profit</span>
                <span className="tabular-nums">
                  {fmtPaise(data.financials.balanceSheet.netProfitPaise)}
                </span>
              </div>
              <div className="flex justify-between font-bold border-t pt-1">
                <span>Total Liabilities &amp; Equity</span>
                <span className="tabular-nums">
                  {fmtPaise(data.financials.balanceSheet.totalLiabilitiesAndEquityPaise)}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
