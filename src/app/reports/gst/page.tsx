"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  fmtPaise,
  ReportPageHeader,
  useBusinessReport,
} from "@/components/reports/BusinessReportShell";
import { ExportButtons } from "@/components/ExportButtons";
import { ExportDocument, fmtPaisePdf, paiseToNumber } from "@/lib/export-utils";

interface GstReportData {
  gst: {
    isGstRegistered: boolean;
    gstin: string | null;
    gstr1: {
      b2b: { taxablePaise: string; cgstPaise: string; sgstPaise: string; igstPaise: string };
      b2c: { taxablePaise: string; cgstPaise: string; sgstPaise: string; igstPaise: string };
      marginSchemeSeparate: {
        count: number;
        grossPaise: string;
        totalMarginPaise: string;
        cgstPaise: string;
        sgstPaise: string;
      };
    };
    gstr3b: {
      inputItc: { cgstPaise: string; sgstPaise: string; igstPaise: string };
      netPayable: { cgstPaise: string; sgstPaise: string; igstPaise: string };
    };
  };
}

export default function GstReportPage() {
  const { data, loading, fromDate, setFromDate, toDate, setToDate, load } =
    useBusinessReport<GstReportData>("gst");

  function buildExportDoc(): ExportDocument | null {
    if (!data) return null;
    const { gst } = data;
    const period =
      fromDate || toDate ? `${fromDate || "Start"} to ${toDate || "Today"}` : "All Dates";
    const gstr1Rows = [
      [
        "Normal GST - B2B (With GSTIN)",
        "-",
        fmtPaisePdf(gst.gstr1.b2b.taxablePaise),
        fmtPaisePdf(gst.gstr1.b2b.cgstPaise),
        fmtPaisePdf(gst.gstr1.b2b.sgstPaise),
        fmtPaisePdf(gst.gstr1.b2b.igstPaise),
      ],
      [
        "Normal GST - B2C",
        "-",
        fmtPaisePdf(gst.gstr1.b2c.taxablePaise),
        fmtPaisePdf(gst.gstr1.b2c.cgstPaise),
        fmtPaisePdf(gst.gstr1.b2c.sgstPaise),
        fmtPaisePdf(gst.gstr1.b2c.igstPaise),
      ],
      [
        `Margin Scheme (${gst.gstr1.marginSchemeSeparate.count} bills)`,
        fmtPaisePdf(gst.gstr1.marginSchemeSeparate.grossPaise),
        fmtPaisePdf(gst.gstr1.marginSchemeSeparate.totalMarginPaise),
        fmtPaisePdf(gst.gstr1.marginSchemeSeparate.cgstPaise),
        fmtPaisePdf(gst.gstr1.marginSchemeSeparate.sgstPaise),
        fmtPaisePdf("0"),
      ],
    ];
    const gstr1ExcelRows = [
      [
        "Normal GST - B2B (With GSTIN)",
        "-",
        paiseToNumber(gst.gstr1.b2b.taxablePaise),
        paiseToNumber(gst.gstr1.b2b.cgstPaise),
        paiseToNumber(gst.gstr1.b2b.sgstPaise),
        paiseToNumber(gst.gstr1.b2b.igstPaise),
      ],
      [
        "Normal GST - B2C",
        "-",
        paiseToNumber(gst.gstr1.b2c.taxablePaise),
        paiseToNumber(gst.gstr1.b2c.cgstPaise),
        paiseToNumber(gst.gstr1.b2c.sgstPaise),
        paiseToNumber(gst.gstr1.b2c.igstPaise),
      ],
      [
        `Margin Scheme (${gst.gstr1.marginSchemeSeparate.count} bills)`,
        paiseToNumber(gst.gstr1.marginSchemeSeparate.grossPaise),
        paiseToNumber(gst.gstr1.marginSchemeSeparate.totalMarginPaise),
        paiseToNumber(gst.gstr1.marginSchemeSeparate.cgstPaise),
        paiseToNumber(gst.gstr1.marginSchemeSeparate.sgstPaise),
        0,
      ],
    ];

    const gstr3bRows = [
      [
        "Input Tax Credit (Purchases)",
        fmtPaisePdf(gst.gstr3b.inputItc.cgstPaise),
        fmtPaisePdf(gst.gstr3b.inputItc.sgstPaise),
        fmtPaisePdf(gst.gstr3b.inputItc.igstPaise),
      ],
      [
        "Net GST Payable / (Credit)",
        fmtPaisePdf(gst.gstr3b.netPayable.cgstPaise),
        fmtPaisePdf(gst.gstr3b.netPayable.sgstPaise),
        fmtPaisePdf(gst.gstr3b.netPayable.igstPaise),
      ],
    ];
    const gstr3bExcelRows = [
      [
        "Input Tax Credit (Purchases)",
        paiseToNumber(gst.gstr3b.inputItc.cgstPaise),
        paiseToNumber(gst.gstr3b.inputItc.sgstPaise),
        paiseToNumber(gst.gstr3b.inputItc.igstPaise),
      ],
      [
        "Net GST Payable / (Credit)",
        paiseToNumber(gst.gstr3b.netPayable.cgstPaise),
        paiseToNumber(gst.gstr3b.netPayable.sgstPaise),
        paiseToNumber(gst.gstr3b.netPayable.igstPaise),
      ],
    ];

    return {
      title: "GSTR-1 & GSTR-3B Tax Report",
      subtitle: "B2B, B2C, margin scheme sales summary, Input Tax Credit, and net GST payable",
      filename: "gst-gstr1-gstr3b-report",
      orientation: "landscape",
      meta: [
        { label: "Period", value: period },
        { label: "GSTIN", value: gst.gstin || (gst.isGstRegistered ? "Configured" : "Unregistered") },
      ],
      sections: [
        {
          title: "GSTR-1 Ready Summary",
          sheetName: "GSTR-1",
          headers: ["Supply Type", "Gross Sales", "Taxable / Margin", "CGST", "SGST", "IGST"],
          columnAligns: ["left", "right", "right", "right", "right", "right"],
          rows: gstr1Rows,
          excelRows: gstr1ExcelRows,
        },
        {
          title: "GSTR-3B Ready Summary (Output - Input ITC)",
          sheetName: "GSTR-3B",
          headers: ["Particulars", "CGST", "SGST", "IGST"],
          columnAligns: ["left", "right", "right", "right"],
          rows: gstr3bRows,
          excelRows: gstr3bExcelRows,
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <ReportPageHeader
        title="GSTR-1 & GSTR-3B"
        description="B2B, B2C, margin scheme sales summary, Input Tax Credit, and net GST payable."
        showDateFilter
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onApply={load}
        loading={loading}
        actions={<ExportButtons getDocument={buildExportDoc} disabled={!data || loading} />}
      />

      {data && !data.gst.isGstRegistered && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          <strong>Non-GST Shop (Unregistered):</strong> No GSTIN is configured for this tenant.
          Output GST is not charged on sales and Input Tax Credit is not claimed on purchases, so
          GSTR-1 / GSTR-3B filing is not applicable.
        </div>
      )}

      {data && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">GSTR-1 Ready Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="border rounded p-3">
                <div className="font-semibold mb-1">Normal GST — B2B (With GSTIN)</div>
                <div>Taxable: {fmtPaise(data.gst.gstr1.b2b.taxablePaise)}</div>
                <div>
                  CGST: {fmtPaise(data.gst.gstr1.b2b.cgstPaise)} | SGST:{" "}
                  {fmtPaise(data.gst.gstr1.b2b.sgstPaise)} | IGST:{" "}
                  {fmtPaise(data.gst.gstr1.b2b.igstPaise)}
                </div>
              </div>
              <div className="border rounded p-3">
                <div className="font-semibold mb-1">Normal GST — B2C</div>
                <div>Taxable: {fmtPaise(data.gst.gstr1.b2c.taxablePaise)}</div>
                <div>
                  CGST: {fmtPaise(data.gst.gstr1.b2c.cgstPaise)} | SGST:{" "}
                  {fmtPaise(data.gst.gstr1.b2c.sgstPaise)} | IGST:{" "}
                  {fmtPaise(data.gst.gstr1.b2c.igstPaise)}
                </div>
              </div>
              <div className="border border-amber-500/30 bg-amber-500/10 rounded p-3">
                <div className="font-semibold mb-1">
                  Margin Scheme Sales (Shown Separately — {data.gst.gstr1.marginSchemeSeparate.count}{" "}
                  bills)
                </div>
                <div>Gross Sales: {fmtPaise(data.gst.gstr1.marginSchemeSeparate.grossPaise)}</div>
                <div>
                  Total Margin: {fmtPaise(data.gst.gstr1.marginSchemeSeparate.totalMarginPaise)}
                </div>
                <div>
                  CGST: {fmtPaise(data.gst.gstr1.marginSchemeSeparate.cgstPaise)} | SGST:{" "}
                  {fmtPaise(data.gst.gstr1.marginSchemeSeparate.sgstPaise)}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">GSTR-3B Ready Summary (Output − Input ITC)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="border rounded p-3">
                <div className="font-semibold mb-1">Input Tax Credit (Purchases)</div>
                <div>Input CGST: {fmtPaise(data.gst.gstr3b.inputItc.cgstPaise)}</div>
                <div>Input SGST: {fmtPaise(data.gst.gstr3b.inputItc.sgstPaise)}</div>
                <div>Input IGST: {fmtPaise(data.gst.gstr3b.inputItc.igstPaise)}</div>
              </div>
              <div className="border rounded p-3 bg-muted/50 font-semibold">
                <div className="mb-1">Net GST Payable / (Credit)</div>
                <div>CGST: {fmtPaise(data.gst.gstr3b.netPayable.cgstPaise)}</div>
                <div>SGST: {fmtPaise(data.gst.gstr3b.netPayable.sgstPaise)}</div>
                <div>IGST: {fmtPaise(data.gst.gstr3b.netPayable.igstPaise)}</div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
