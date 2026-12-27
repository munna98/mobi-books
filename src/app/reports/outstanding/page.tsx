"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  fmtPaise,
  ReportPageHeader,
  useBusinessReport,
} from "@/components/reports/BusinessReportShell";
import { ExportButtons } from "@/components/ExportButtons";
import { ExportDocument, fmtPaisePdf, paiseToNumber } from "@/lib/export-utils";

interface OutstandingRow {
  voucherId: string;
  partyName: string;
  voucherNumber: string;
  ageBucket: string;
  pendingPaise: string;
}

interface OutstandingReportData {
  pendingEmi: Array<{
    id: string;
    principalPaise: string;
    financeCompany: { name: string };
    saleVoucher: { voucherNumber: string; voucherDate: string };
  }>;
  outstanding: {
    receivables: OutstandingRow[];
    payables: OutstandingRow[];
  };
}

export default function OutstandingReportPage() {
  const { data, loading, load } = useBusinessReport<OutstandingReportData>("outstanding");

  function buildExportDoc(): ExportDocument | null {
    if (!data) return null;
    return {
      title: "Outstanding & EMI Report",
      subtitle: "Pending EMI payouts from financiers and bill-wise receivables/payables ageing",
      filename: "outstanding-emi-report",
      meta: [
        { label: "Pending EMI Bills", value: String(data.pendingEmi.length) },
        { label: "Receivables", value: String(data.outstanding.receivables.length) },
        { label: "Payables", value: String(data.outstanding.payables.length) },
      ],
      sections: [
        {
          title: "Pending EMI from Financiers",
          sheetName: "Pending EMI",
          headers: ["Bill No.", "Date", "Finance Company", "Pending Amount"],
          columnAligns: ["left", "left", "left", "right"],
          rows: data.pendingEmi.map((e) => [
            e.saleVoucher.voucherNumber,
            e.saleVoucher.voucherDate.slice(0, 10),
            e.financeCompany.name,
            fmtPaisePdf(e.principalPaise),
          ]),
          excelRows: data.pendingEmi.map((e) => [
            e.saleVoucher.voucherNumber,
            e.saleVoucher.voucherDate.slice(0, 10),
            e.financeCompany.name,
            paiseToNumber(e.principalPaise),
          ]),
          emptyMessage: "No pending EMI payouts.",
        },
        {
          title: "Receivables (Bill-wise Ageing)",
          sheetName: "Receivables",
          headers: ["Party", "Bill No.", "Age Bucket", "Pending"],
          columnAligns: ["left", "left", "left", "right"],
          rows: data.outstanding.receivables.map((r) => [
            r.partyName,
            r.voucherNumber,
            r.ageBucket,
            fmtPaisePdf(r.pendingPaise),
          ]),
          excelRows: data.outstanding.receivables.map((r) => [
            r.partyName,
            r.voucherNumber,
            r.ageBucket,
            paiseToNumber(r.pendingPaise),
          ]),
          emptyMessage: "No pending receivables.",
        },
        {
          title: "Payables (Bill-wise Ageing)",
          sheetName: "Payables",
          headers: ["Supplier", "Bill No.", "Age Bucket", "Pending"],
          columnAligns: ["left", "left", "left", "right"],
          rows: data.outstanding.payables.map((r) => [
            r.partyName,
            r.voucherNumber,
            r.ageBucket,
            fmtPaisePdf(r.pendingPaise),
          ]),
          excelRows: data.outstanding.payables.map((r) => [
            r.partyName,
            r.voucherNumber,
            r.ageBucket,
            paiseToNumber(r.pendingPaise),
          ]),
          emptyMessage: "No pending payables.",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <ReportPageHeader
        title="Outstanding & EMI"
        description="Pending EMI payouts from financiers and bill-wise receivables/payables ageing."
        onApply={load}
        loading={loading}
        actions={<ExportButtons getDocument={buildExportDoc} disabled={!data || loading} />}
      />

      {data && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pending EMI from Financiers</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Bill No.</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Finance Company</TableHead>
                    <TableHead className="text-right">Pending Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.pendingEmi.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-mono text-xs">{e.saleVoucher.voucherNumber}</TableCell>
                      <TableCell>{e.saleVoucher.voucherDate.slice(0, 10)}</TableCell>
                      <TableCell>{e.financeCompany.name}</TableCell>
                      <TableCell className="text-right font-semibold">
                        {fmtPaise(e.principalPaise)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Receivables (Bill-wise Ageing)</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bill / Party</TableHead>
                      <TableHead>Age</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.outstanding.receivables.map((r) => (
                      <TableRow key={r.voucherId}>
                        <TableCell>
                          <div className="font-medium">{r.partyName}</div>
                          <div className="font-mono text-xs text-muted-foreground">{r.voucherNumber}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{r.ageBucket}</Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {fmtPaise(r.pendingPaise)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Payables (Bill-wise Ageing)</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bill / Supplier</TableHead>
                      <TableHead>Age</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.outstanding.payables.map((r) => (
                      <TableRow key={r.voucherId}>
                        <TableCell>
                          <div className="font-medium">{r.partyName}</div>
                          <div className="font-mono text-xs text-muted-foreground">{r.voucherNumber}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{r.ageBucket}</Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {fmtPaise(r.pendingPaise)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
