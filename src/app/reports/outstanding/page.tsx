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

  return (
    <div className="space-y-6">
      <ReportPageHeader
        title="Outstanding & EMI"
        description="Pending EMI payouts from financiers and bill-wise receivables/payables ageing."
        onApply={load}
        loading={loading}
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
