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

interface StockReportData {
  stock: {
    phoneRows: Array<{
      imei: string;
      model: string;
      itemType: string;
      purchaseDate: string;
      ageDays: number;
      ageBucket: string;
      totalCostPaise: string;
    }>;
    accessoryRows: Array<{
      id: string;
      name: string;
      sku: string | null;
      stockQty: number;
      avgCostPaise: string;
      totalValuePaise: string;
    }>;
  };
}

export default function StockReportPage() {
  const { data, loading, load } = useBusinessReport<StockReportData>("stock");

  function buildExportDoc(): ExportDocument | null {
    if (!data) return null;
    return {
      title: "Stock & Ageing Report",
      subtitle: "Phone stock ageing and quantity-wise accessory inventory valuation",
      filename: "stock-ageing-report",
      orientation: "landscape",
      meta: [
        { label: "Phones in Stock", value: String(data.stock.phoneRows.length) },
        { label: "Accessories", value: String(data.stock.accessoryRows.length) },
      ],
      sections: [
        {
          title: `Phone Stock & Ageing (${data.stock.phoneRows.length})`,
          sheetName: "Phone Stock",
          headers: ["IMEI", "Model", "Type", "Purchase Date", "Age (Days)", "Age Bucket", "Total Cost"],
          columnAligns: ["left", "left", "left", "left", "right", "left", "right"],
          rows: data.stock.phoneRows.map((p) => [
            p.imei,
            p.model,
            formatEnumLabel(p.itemType),
            p.purchaseDate.slice(0, 10),
            p.ageDays,
            p.ageBucket,
            fmtPaisePdf(p.totalCostPaise),
          ]),
          excelRows: data.stock.phoneRows.map((p) => [
            p.imei,
            p.model,
            formatEnumLabel(p.itemType),
            p.purchaseDate.slice(0, 10),
            p.ageDays,
            p.ageBucket,
            paiseToNumber(p.totalCostPaise),
          ]),
          emptyMessage: "No phones in stock.",
        },
        {
          title: `Accessory Stock (${data.stock.accessoryRows.length})`,
          sheetName: "Accessory Stock",
          headers: ["Item", "SKU", "Qty", "Avg Cost", "Stock Value"],
          columnAligns: ["left", "left", "right", "right", "right"],
          rows: data.stock.accessoryRows.map((a) => [
            a.name,
            a.sku || "-",
            a.stockQty,
            fmtPaisePdf(a.avgCostPaise),
            fmtPaisePdf(a.totalValuePaise),
          ]),
          excelRows: data.stock.accessoryRows.map((a) => [
            a.name,
            a.sku || "-",
            a.stockQty,
            paiseToNumber(a.avgCostPaise),
            paiseToNumber(a.totalValuePaise),
          ]),
          emptyMessage: "No accessories in stock.",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <ReportPageHeader
        title="Stock & Ageing"
        description="Phone stock ageing and quantity-wise accessory inventory valuation."
        onApply={load}
        loading={loading}
        actions={<ExportButtons getDocument={buildExportDoc} disabled={!data || loading} />}
      />

      {data && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Phone Stock &amp; Ageing ({data.stock.phoneRows.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>IMEI</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Purchase Date</TableHead>
                    <TableHead>Age</TableHead>
                    <TableHead className="text-right">Total Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.stock.phoneRows.map((p) => (
                    <TableRow key={p.imei}>
                      <TableCell className="font-mono text-xs">{p.imei}</TableCell>
                      <TableCell>{p.model}</TableCell>
                      <TableCell>
                        <Badge variant={p.itemType === "NEW_PHONE" ? "info" : "warning"}>
                          {formatEnumLabel(p.itemType)}
                        </Badge>
                      </TableCell>
                      <TableCell>{p.purchaseDate.slice(0, 10)}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            p.ageDays > 60
                              ? "destructive"
                              : p.ageDays > 30
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {p.ageDays}d ({p.ageBucket})
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-semibold">
                        {fmtPaise(p.totalCostPaise)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Accessory Stock (Quantity-wise)</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Avg Cost</TableHead>
                    <TableHead className="text-right">Stock Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.stock.accessoryRows.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{a.name}</TableCell>
                      <TableCell className="font-mono text-xs">{a.sku || "—"}</TableCell>
                      <TableCell className="text-right">{a.stockQty}</TableCell>
                      <TableCell className="text-right">{fmtPaise(a.avgCostPaise)}</TableCell>
                      <TableCell className="text-right font-semibold">
                        {fmtPaise(a.totalValuePaise)}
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
