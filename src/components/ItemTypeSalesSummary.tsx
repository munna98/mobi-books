"use client";

import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";

export interface ItemTypeSaleRow {
  itemType: "NEW_PHONE" | "USED_PHONE" | "ACCESSORY" | "SERVICE";
  qty: number;
  taxablePaise: string;
  gstPaise: string;
  grossPaise: string;
  costPaise: string;
  profitPaise: string;
}

interface ItemTypeSalesSummaryProps {
  todaySales: ItemTypeSaleRow[];
  monthSales: ItemTypeSaleRow[];
  allTimeSales: ItemTypeSaleRow[];
  title?: string;
}

const ITEM_TYPE_LABELS: Record<ItemTypeSaleRow["itemType"], string> = {
  NEW_PHONE: "New Phones",
  USED_PHONE: "Used Phones",
  ACCESSORY: "Accessories",
  SERVICE: "Services & Repairs",
};

function fmtPaise(paiseStr: string): string {
  const n = BigInt(paiseStr);
  const neg = n < 0n;
  const abs = neg ? -n : n;
  return `${neg ? "-" : ""}₹${Number(abs / 100n).toLocaleString("en-IN")}.${(
    abs % 100n
  )
    .toString()
    .padStart(2, "0")}`;
}

function PeriodPanel({ rows, label }: { rows: ItemTypeSaleRow[]; label: string }) {
  const totals = rows.reduce(
    (acc, r) => ({
      qty: acc.qty + r.qty,
      taxablePaise: acc.taxablePaise + BigInt(r.taxablePaise),
      gstPaise: acc.gstPaise + BigInt(r.gstPaise),
      grossPaise: acc.grossPaise + BigInt(r.grossPaise),
      profitPaise: acc.profitPaise + BigInt(r.profitPaise),
    }),
    { qty: 0, taxablePaise: 0n, gstPaise: 0n, grossPaise: 0n, profitPaise: 0n }
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="text-2xl font-bold tabular-nums">
          {fmtPaise(totals.grossPaise.toString())}
        </span>
        <span className="text-sm text-muted-foreground">
          {label} • {totals.qty} unit{totals.qty === 1 ? "" : "s"} • Profit{" "}
          {fmtPaise(totals.profitPaise.toString())}
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {rows.map((row) => {
          const gross = BigInt(row.grossPaise);
          const sharePct =
            totals.grossPaise > 0n
              ? Number((gross * 100n) / totals.grossPaise)
              : 0;

          return (
            <Card key={row.itemType}>
              <CardHeader className="pb-1">
                <CardDescription className="flex items-center justify-between">
                  <span>{ITEM_TYPE_LABELS[row.itemType]}</span>
                  <span className="tabular-nums">{sharePct}%</span>
                </CardDescription>
                <CardTitle className="text-lg tabular-nums">
                  {fmtPaise(row.grossPaise)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground flex items-center justify-between">
                <span>{row.qty} qty</span>
                <span className="tabular-nums">
                  {fmtPaise(row.profitPaise)} profit
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Item Type</TableHead>
            <TableHead className="text-right">Qty</TableHead>
            <TableHead className="text-right">Taxable</TableHead>
            <TableHead className="text-right">GST</TableHead>
            <TableHead className="text-right">Gross Sales</TableHead>
            <TableHead className="text-right">Profit</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.itemType}>
              <TableCell className="font-medium">
                {ITEM_TYPE_LABELS[row.itemType]}
              </TableCell>
              <TableCell className="text-right tabular-nums">{row.qty}</TableCell>
              <TableCell className="text-right tabular-nums">
                {fmtPaise(row.taxablePaise)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {fmtPaise(row.gstPaise)}
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                {fmtPaise(row.grossPaise)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {fmtPaise(row.profitPaise)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>Total ({label})</TableCell>
            <TableCell className="text-right tabular-nums">{totals.qty}</TableCell>
            <TableCell className="text-right tabular-nums">
              {fmtPaise(totals.taxablePaise.toString())}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {fmtPaise(totals.gstPaise.toString())}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {fmtPaise(totals.grossPaise.toString())}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {fmtPaise(totals.profitPaise.toString())}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}

export function ItemTypeSalesSummary({
  todaySales,
  monthSales,
  allTimeSales,
  title = "Sales by Item Type",
}: ItemTypeSalesSummaryProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        <Link href="/reports/sales">
          <Button variant="link" size="sm" className="px-0">
            Full Report
          </Button>
        </Link>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="today">
          <TabsList>
            <TabsTrigger value="today">Today</TabsTrigger>
            <TabsTrigger value="month">This Month</TabsTrigger>
            <TabsTrigger value="all">All Time</TabsTrigger>
          </TabsList>
          <TabsContent value="today" className="pt-3">
            <PeriodPanel rows={todaySales} label="Today" />
          </TabsContent>
          <TabsContent value="month" className="pt-3">
            <PeriodPanel rows={monthSales} label="This Month" />
          </TabsContent>
          <TabsContent value="all" className="pt-3">
            <PeriodPanel rows={allTimeSales} label="All Time" />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
