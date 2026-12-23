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

  return (
    <div className="space-y-6">
      <ReportPageHeader
        title="Stock & Ageing"
        description="Phone stock ageing and quantity-wise accessory inventory valuation."
        onApply={load}
        loading={loading}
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
