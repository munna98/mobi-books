"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  fmtPaise,
  ReportPageHeader,
  useBusinessReport,
} from "@/components/reports/BusinessReportShell";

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
