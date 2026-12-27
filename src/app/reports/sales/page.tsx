"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

interface ItemMarginRow {
  id: string;
  itemType: string;
  imei: string;
  model: string;
  quantity: number;
  voucherNumber: string;
  saleDate: string;
  purchaseCostPaise: string;
  refurbCostPaise: string;
  totalCostPaise: string;
  taxablePaise: string;
  sellingPricePaise: string;
  marginPaise: string;
  gstPaise: string;
  netProfitPaise: string;
}

interface SalesReportData {
  salesByType: Array<{
    itemType: string;
    qty: number;
    taxablePaise: string;
    gstPaise: string;
    grossPaise: string;
    profitPaise: string;
  }>;
  itemMargins: ItemMarginRow[];
}

const STREAM_FILTERS = [
  { value: "ALL", label: "All Items" },
  { value: "NEW_PHONE", label: "New Phones" },
  { value: "USED_PHONE", label: "Used Phones" },
  { value: "ACCESSORY", label: "Accessories" },
  { value: "SERVICE", label: "Services" },
] as const;

export default function SalesReportPage() {
  const { data, loading, fromDate, setFromDate, toDate, setToDate, load } =
    useBusinessReport<SalesReportData>("sales");
  const [streamFilter, setStreamFilter] = useState<string>("ALL");

  const filteredMargins = useMemo(() => {
    const rows = data?.itemMargins ?? [];
    if (streamFilter === "ALL") return rows;
    return rows.filter((r) => r.itemType === streamFilter);
  }, [data?.itemMargins, streamFilter]);

  function buildExportDoc(): ExportDocument | null {
    if (!data) return null;
    const period =
      fromDate || toDate ? `${fromDate || "Start"} to ${toDate || "Today"}` : "All Dates";
    return {
      title: "Sales & Margins Report",
      subtitle: "Sales by item stream and per-item / per-IMEI margin breakdown",
      filename: "sales-margins-report",
      orientation: "landscape",
      meta: [
        { label: "Period", value: period },
        { label: "Stream Filter", value: streamFilter },
      ],
      sections: [
        {
          title: "Sales by Stream",
          sheetName: "Sales by Stream",
          headers: ["Stream", "Qty", "Taxable Value", "GST", "Gross Value", "Est. Profit"],
          columnAligns: ["left", "right", "right", "right", "right", "right"],
          rows: data.salesByType.map((r) => [
            formatEnumLabel(r.itemType),
            r.qty,
            fmtPaisePdf(r.taxablePaise),
            fmtPaisePdf(r.gstPaise),
            fmtPaisePdf(r.grossPaise),
            fmtPaisePdf(r.profitPaise),
          ]),
          excelRows: data.salesByType.map((r) => [
            formatEnumLabel(r.itemType),
            r.qty,
            paiseToNumber(r.taxablePaise),
            paiseToNumber(r.gstPaise),
            paiseToNumber(r.grossPaise),
            paiseToNumber(r.profitPaise),
          ]),
          emptyMessage: "No sales in this period.",
        },
        {
          title: `Item & IMEI Margin Breakdown (${streamFilter})`,
          sheetName: "Item Margins",
          headers: [
            "Date",
            "Bill No.",
            "Stream",
            "Model",
            "IMEI",
            "Qty",
            "Cost",
            "Sold Price",
            "GST",
            "Margin / Net Profit",
          ],
          columnAligns: [
            "left",
            "left",
            "left",
            "left",
            "left",
            "right",
            "right",
            "right",
            "right",
            "right",
          ],
          rows: filteredMargins.map((u) => {
            const isUsed = u.itemType === "USED_PHONE";
            const primaryMargin = isUsed ? u.marginPaise : u.netProfitPaise;
            return [
              u.saleDate.slice(0, 10),
              u.voucherNumber,
              formatEnumLabel(u.itemType),
              u.model,
              u.imei || "-",
              u.quantity,
              fmtPaisePdf(u.totalCostPaise),
              fmtPaisePdf(u.sellingPricePaise),
              fmtPaisePdf(u.gstPaise),
              fmtPaisePdf(primaryMargin),
            ];
          }),
          excelRows: filteredMargins.map((u) => {
            const isUsed = u.itemType === "USED_PHONE";
            const primaryMargin = isUsed ? u.marginPaise : u.netProfitPaise;
            return [
              u.saleDate.slice(0, 10),
              u.voucherNumber,
              formatEnumLabel(u.itemType),
              u.model,
              u.imei || "-",
              u.quantity,
              paiseToNumber(u.totalCostPaise),
              paiseToNumber(u.sellingPricePaise),
              paiseToNumber(u.gstPaise),
              paiseToNumber(primaryMargin),
            ];
          }),
          emptyMessage: "No sales found for the selected stream and date range.",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <ReportPageHeader
        title="Sales & Margins"
        description="Sales by item stream and per-item / per-IMEI margin breakdown."
        showDateFilter
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onApply={load}
        loading={loading}
        actions={<ExportButtons getDocument={buildExportDoc} disabled={!data || loading} />}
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
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-base">Item &amp; IMEI Margin Breakdown</CardTitle>
              <Tabs value={streamFilter} onValueChange={setStreamFilter}>
                <TabsList className="flex-wrap h-auto">
                  {STREAM_FILTERS.map((f) => (
                    <TabsTrigger key={f.value} value={f.value}>
                      {f.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date / Bill</TableHead>
                    <TableHead>Stream</TableHead>
                    <TableHead>Item / IMEI</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                    <TableHead className="text-right">Sold Price</TableHead>
                    <TableHead className="text-right">GST</TableHead>
                    <TableHead className="text-right">Profit / Margin</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMargins.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-6">
                        No sales found for the selected stream and date range.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredMargins.map((u) => {
                      const isUsed = u.itemType === "USED_PHONE";
                      const primaryMargin = isUsed ? u.marginPaise : u.netProfitPaise;
                      return (
                        <TableRow key={u.id}>
                          <TableCell className="whitespace-nowrap text-xs">
                            <div>{new Date(u.saleDate).toLocaleDateString("en-IN")}</div>
                            <div className="font-mono text-muted-foreground">{u.voucherNumber}</div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs whitespace-nowrap">
                              {formatEnumLabel(u.itemType)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{u.model}</div>
                            {u.imei !== "—" && (
                              <div className="font-mono text-xs text-muted-foreground">
                                IMEI: {u.imei}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right">{u.quantity}</TableCell>
                          <TableCell className="text-right">
                            <div>{fmtPaise(u.totalCostPaise)}</div>
                            {BigInt(u.refurbCostPaise) > 0n && (
                              <div className="text-[11px] text-muted-foreground">
                                incl. refurb {fmtPaise(u.refurbCostPaise)}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right">{fmtPaise(u.sellingPricePaise)}</TableCell>
                          <TableCell className="text-right">{fmtPaise(u.gstPaise)}</TableCell>
                          <TableCell className="text-right font-semibold text-emerald-700">
                            <div>{fmtPaise(primaryMargin)}</div>
                            {isUsed && (
                              <div className="text-[11px] font-normal text-muted-foreground">
                                Net: {fmtPaise(u.netProfitPaise)}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
