"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatEnumLabel } from "@/lib/utils";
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

interface RepairsReportData {
  repairsAndReturns: {
    repairs: Array<{
      id: string;
      jobNumber: string;
      deviceModel: string;
      status: string;
      serviceChargePaise: string;
    }>;
    returns: Array<{
      id: string;
      voucherNumber: string;
      voucherType: string;
      voucherDate: string;
      totalPaise: string;
    }>;
  };
}

const STATUS_VARIANTS: Record<string, "success" | "info" | "warning" | "neutral"> = {
  DELIVERED: "success",
  READY: "info",
  IN_REPAIR: "warning",
  RECEIVED: "neutral",
};

export default function RepairsReportPage() {
  const { data, loading, load } = useBusinessReport<RepairsReportData>("repairs");

  function buildExportDoc(): ExportDocument | null {
    if (!data) return null;
    const { repairs, returns } = data.repairsAndReturns;
    return {
      title: "Repairs & Returns Report",
      subtitle: "Repair job register and customer/supplier return vouchers",
      filename: "repairs-returns-report",
      meta: [
        { label: "Repair Jobs", value: String(repairs.length) },
        { label: "Return Vouchers", value: String(returns.length) },
      ],
      sections: [
        {
          title: `Repair Job Report (${repairs.length})`,
          sheetName: "Repair Jobs",
          headers: ["Job No.", "Device Model", "Status", "Billed Amount"],
          columnAligns: ["left", "left", "left", "right"],
          rows: repairs.map((j) => [
            j.jobNumber,
            j.deviceModel,
            formatEnumLabel(j.status),
            fmtPaisePdf(j.serviceChargePaise),
          ]),
          excelRows: repairs.map((j) => [
            j.jobNumber,
            j.deviceModel,
            formatEnumLabel(j.status),
            paiseToNumber(j.serviceChargePaise),
          ]),
          emptyMessage: "No repair jobs found.",
        },
        {
          title: `Returns Report (${returns.length})`,
          sheetName: "Returns",
          headers: ["Voucher No.", "Type", "Date", "Amount"],
          columnAligns: ["left", "left", "left", "right"],
          rows: returns.map((r) => [
            r.voucherNumber,
            formatEnumLabel(r.voucherType),
            r.voucherDate.slice(0, 10),
            fmtPaisePdf(r.totalPaise),
          ]),
          excelRows: returns.map((r) => [
            r.voucherNumber,
            formatEnumLabel(r.voucherType),
            r.voucherDate.slice(0, 10),
            paiseToNumber(r.totalPaise),
          ]),
          emptyMessage: "No return vouchers found.",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <ReportPageHeader
        title="Repairs & Returns"
        description="Repair job register and customer/supplier return vouchers."
        onApply={load}
        loading={loading}
        actions={<ExportButtons getDocument={buildExportDoc} disabled={!data || loading} />}
      />

      {data && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Repair Job Report ({data.repairsAndReturns.repairs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Job</TableHead>
                    <TableHead>Device</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Billed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.repairsAndReturns.repairs.map((j) => (
                    <TableRow key={j.id}>
                      <TableCell className="font-mono text-xs">{j.jobNumber}</TableCell>
                      <TableCell>{j.deviceModel}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANTS[j.status] ?? "neutral"}>
                          {formatEnumLabel(j.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {fmtPaise(j.serviceChargePaise)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Returns Report ({data.repairsAndReturns.returns.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Voucher</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.repairsAndReturns.returns.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.voucherNumber}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{formatEnumLabel(r.voucherType)}</Badge>
                      </TableCell>
                      <TableCell>{r.voucherDate.slice(0, 10)}</TableCell>
                      <TableCell className="text-right font-semibold">
                        {fmtPaise(r.totalPaise)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
