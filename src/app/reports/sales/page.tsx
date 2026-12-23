"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

interface SalesReportData {
  salesByType: Array<{
    itemType: string;
    qty: number;
    taxablePaise: string;
    gstPaise: string;
    grossPaise: string;
    profitPaise: string;
  }>;
  usedPhoneMargins: Array<{
    voucherNumber: string;
    imei: string;
    model: string;
    totalCostPaise: string;
    sellingPricePaise: string;
    marginPaise: string;
    gstPaise: string;
  }>;
}

export default function SalesReportPage() {
  const { data, loading, fromDate, setFromDate, toDate, setToDate, load } =
    useBusinessReport<SalesReportData>("sales");

  return (
    <div className="space-y-6">
      <ReportPageHeader
        title="Sales & Margins"
        description="Sales by item stream and used phone margin per IMEI."
        showDateFilter
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onApply={load}
        loading={loading}
      />

      {data && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sales by Stream (item_type)</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Stream</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Taxable Value</TableHead>
                    <TableHead className="text-right">GST</TableHead>
                    <TableHead className="text-right">Gross Value</TableHead>
                    <TableHead className="text-right">Est. Profit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.salesByType.map((r) => (
                    <TableRow key={r.itemType}>
                      <TableCell className="font-medium">{formatEnumLabel(r.itemType)}</TableCell>
                      <TableCell className="text-right">{r.qty}</TableCell>
                      <TableCell className="text-right">{fmtPaise(r.taxablePaise)}</TableCell>
                      <TableCell className="text-right">{fmtPaise(r.gstPaise)}</TableCell>
                      <TableCell className="text-right font-semibold">{fmtPaise(r.grossPaise)}</TableCell>
                      <TableCell className="text-right font-semibold text-emerald-700">
                        {fmtPaise(r.profitPaise)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Used Phone Margin per IMEI</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>IMEI</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead className="text-right">Buy + Refurb</TableHead>
                    <TableHead className="text-right">Sold Price</TableHead>
                    <TableHead className="text-right">Margin</TableHead>
                    <TableHead className="text-right">Margin GST</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.usedPhoneMargins.map((u) => (
                    <TableRow key={`${u.voucherNumber}-${u.imei}`}>
                      <TableCell className="font-mono text-xs">{u.imei}</TableCell>
                      <TableCell>{u.model}</TableCell>
                      <TableCell className="text-right">{fmtPaise(u.totalCostPaise)}</TableCell>
                      <TableCell className="text-right">{fmtPaise(u.sellingPricePaise)}</TableCell>
                      <TableCell className="text-right font-semibold">{fmtPaise(u.marginPaise)}</TableCell>
                      <TableCell className="text-right">{fmtPaise(u.gstPaise)}</TableCell>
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
