"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatEnumLabel } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function fmt(paiseStr: string): string {
  const n = BigInt(paiseStr);
  const neg = n < 0n;
  const abs = neg ? -n : n;
  return `${neg ? "-" : ""}₹${Number(abs / 100n).toLocaleString("en-IN")}.${(
    abs % 100n
  )
    .toString()
    .padStart(2, "0")}`;
}

export default function BusinessReportsPage() {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (fromDate) p.set("from", fromDate);
      if (toDate) p.set("to", toDate);
      const res = await fetch(`/api/reports/business?${p.toString()}`);
      const json = await res.json();
      if (res.ok) setData(json);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Business &amp; GST Reports</h1>
          <p className="text-sm text-slate-600">
            Sales, margins, stock ageing, receivables/payables, P&amp;L, Balance Sheet, and GSTR-1/3B.
          </p>
        </div>
        <div className="flex gap-2 items-end">
          <div>
            <Label className="text-xs">From</Label>
            <Input
              type="date"
              className="h-9"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div>
            <Label className="text-xs">To</Label>
            <Input
              type="date"
              className="h-9"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
          <Button size="sm" className="h-9" onClick={load} disabled={loading}>
            {loading ? "Loading..." : "Apply"}
          </Button>
        </div>
      </div>

      {data && (
        <Tabs defaultValue="sales" className="space-y-4">
          <TabsList className="flex flex-wrap h-auto gap-1">
            <TabsTrigger value="sales">Sales &amp; Margins</TabsTrigger>
            <TabsTrigger value="stock">Stock &amp; Ageing</TabsTrigger>
            <TabsTrigger value="outstanding">Outstanding &amp; EMI</TabsTrigger>
            <TabsTrigger value="financials">P&amp;L &amp; Balance Sheet</TabsTrigger>
            <TabsTrigger value="gst">GSTR-1 &amp; GSTR-3B</TabsTrigger>
            <TabsTrigger value="repairs">Repairs &amp; Returns</TabsTrigger>
          </TabsList>

          {/* 1. SALES & MARGINS */}
          <TabsContent value="sales" className="space-y-4">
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
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {data.salesByType.map((r: any) => (
                      <TableRow key={r.itemType}>
                        <TableCell className="font-medium">{formatEnumLabel(r.itemType)}</TableCell>
                        <TableCell className="text-right">{r.qty}</TableCell>
                        <TableCell className="text-right">{fmt(r.taxablePaise)}</TableCell>
                        <TableCell className="text-right">{fmt(r.gstPaise)}</TableCell>
                        <TableCell className="text-right font-semibold">{fmt(r.grossPaise)}</TableCell>
                        <TableCell className="text-right font-semibold text-emerald-700">
                          {fmt(r.profitPaise)}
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
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {data.usedPhoneMargins.map((u: any) => (
                      <TableRow key={`${u.voucherNumber}-${u.imei}`}>
                        <TableCell className="font-mono text-xs">{u.imei}</TableCell>
                        <TableCell>{u.model}</TableCell>
                        <TableCell className="text-right">{fmt(u.totalCostPaise)}</TableCell>
                        <TableCell className="text-right">{fmt(u.sellingPricePaise)}</TableCell>
                        <TableCell className="text-right font-semibold">{fmt(u.marginPaise)}</TableCell>
                        <TableCell className="text-right">{fmt(u.gstPaise)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 2. STOCK & AGEING */}
          <TabsContent value="stock" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  IMEI Phone Stock &amp; Ageing ({data.stock.phoneRows.length})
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
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {data.stock.phoneRows.map((p: any) => (
                      <TableRow key={p.imei}>
                        <TableCell className="font-mono text-xs">{p.imei}</TableCell>
                        <TableCell>{p.model}</TableCell>
                        <TableCell><Badge variant="outline">{formatEnumLabel(p.itemType)}</Badge></TableCell>
                        <TableCell>{p.purchaseDate.slice(0, 10)}</TableCell>
                        <TableCell>
                          <Badge variant={p.ageDays > 60 ? "destructive" : "secondary"}>
                            {p.ageDays}d ({p.ageBucket})
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold">{fmt(p.totalCostPaise)}</TableCell>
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
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {data.stock.accessoryRows.map((a: any) => (
                      <TableRow key={a.id}>
                        <TableCell>{a.name}</TableCell>
                        <TableCell className="font-mono text-xs">{a.sku || "—"}</TableCell>
                        <TableCell className="text-right">{a.stockQty}</TableCell>
                        <TableCell className="text-right">{fmt(a.avgCostPaise)}</TableCell>
                        <TableCell className="text-right font-semibold">{fmt(a.totalValuePaise)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 3. OUTSTANDING & EMI */}
          <TabsContent value="outstanding" className="space-y-4">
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
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {data.pendingEmi.map((e: any) => (
                      <TableRow key={e.id}>
                        <TableCell className="font-mono text-xs">{e.saleVoucher.voucherNumber}</TableCell>
                        <TableCell>{e.saleVoucher.voucherDate.slice(0, 10)}</TableCell>
                        <TableCell>{e.financeCompany.name}</TableCell>
                        <TableCell className="text-right font-semibold">{fmt(e.principalPaise)}</TableCell>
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
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {data.outstanding.receivables.map((r: any) => (
                        <TableRow key={r.voucherId}>
                          <TableCell>
                            <div className="font-medium">{r.partyName}</div>
                            <div className="font-mono text-xs text-slate-500">{r.voucherNumber}</div>
                          </TableCell>
                          <TableCell><Badge variant="outline">{r.ageBucket}</Badge></TableCell>
                          <TableCell className="text-right font-semibold">{fmt(r.pendingPaise)}</TableCell>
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
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {data.outstanding.payables.map((r: any) => (
                        <TableRow key={r.voucherId}>
                          <TableCell>
                            <div className="font-medium">{r.partyName}</div>
                            <div className="font-mono text-xs text-slate-500">{r.voucherNumber}</div>
                          </TableCell>
                          <TableCell><Badge variant="outline">{r.ageBucket}</Badge></TableCell>
                          <TableCell className="text-right font-semibold">{fmt(r.pendingPaise)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* 4. P&L & BALANCE SHEET */}
          <TabsContent value="financials" className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Profit &amp; Loss</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="font-semibold text-slate-700">Income</div>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {data.financials.pnl.incomeRows.map((r: any) => (
                  <div key={r.code} className="flex justify-between">
                    <span>{r.name}</span>
                    <span className="tabular-nums">{fmt(r.amountPaise)}</span>
                  </div>
                ))}
                <div className="font-semibold text-slate-700 pt-2">Expenses</div>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {data.financials.pnl.expenseRows.map((r: any) => (
                  <div key={r.code} className="flex justify-between">
                    <span>{r.name}</span>
                    <span className="tabular-nums">{fmt(r.amountPaise)}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t pt-2 font-bold text-base">
                  <span>Net Profit / (Loss)</span>
                  <span className="tabular-nums">{fmt(data.financials.pnl.netProfitPaise)}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Balance Sheet</CardTitle>
                <Badge variant={BigInt(data.financials.balanceSheet.differencePaise) === 0n ? "default" : "destructive"}>
                  Diff: {fmt(data.financials.balanceSheet.differencePaise)}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="font-semibold text-slate-700">Assets</div>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {data.financials.balanceSheet.assetRows.map((r: any) => (
                  <div key={r.code} className="flex justify-between">
                    <span>{r.name}</span>
                    <span className="tabular-nums">{fmt(r.amountPaise)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold border-t pt-1">
                  <span>Total Assets</span>
                  <span className="tabular-nums">{fmt(data.financials.balanceSheet.totalAssetsPaise)}</span>
                </div>
                <div className="font-semibold text-slate-700 pt-2">Liabilities &amp; Equity</div>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {data.financials.balanceSheet.liabilityRows.map((r: any) => (
                  <div key={r.code} className="flex justify-between">
                    <span>{r.name}</span>
                    <span className="tabular-nums">{fmt(r.amountPaise)}</span>
                  </div>
                ))}
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {data.financials.balanceSheet.equityRows.map((r: any) => (
                  <div key={r.code} className="flex justify-between">
                    <span>{r.name}</span>
                    <span className="tabular-nums">{fmt(r.amountPaise)}</span>
                  </div>
                ))}
                <div className="flex justify-between">
                  <span>Current Period Profit</span>
                  <span className="tabular-nums">{fmt(data.financials.balanceSheet.netProfitPaise)}</span>
                </div>
                <div className="flex justify-between font-bold border-t pt-1">
                  <span>Total Liabilities &amp; Equity</span>
                  <span className="tabular-nums">
                    {fmt(data.financials.balanceSheet.totalLiabilitiesAndEquityPaise)}
                  </span>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 5. GSTR-1 & GSTR-3B */}
          <TabsContent value="gst" className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">GSTR-1 Ready Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="border rounded p-3">
                  <div className="font-semibold mb-1">Normal GST — B2B (With GSTIN)</div>
                  <div>Taxable: {fmt(data.gst.gstr1.b2b.taxablePaise)}</div>
                  <div>CGST: {fmt(data.gst.gstr1.b2b.cgstPaise)} | SGST: {fmt(data.gst.gstr1.b2b.sgstPaise)} | IGST: {fmt(data.gst.gstr1.b2b.igstPaise)}</div>
                </div>
                <div className="border rounded p-3">
                  <div className="font-semibold mb-1">Normal GST — B2C</div>
                  <div>Taxable: {fmt(data.gst.gstr1.b2c.taxablePaise)}</div>
                  <div>CGST: {fmt(data.gst.gstr1.b2c.cgstPaise)} | SGST: {fmt(data.gst.gstr1.b2c.sgstPaise)} | IGST: {fmt(data.gst.gstr1.b2c.igstPaise)}</div>
                </div>
                <div className="border border-amber-200 bg-amber-50 rounded p-3">
                  <div className="font-semibold mb-1">
                    Margin Scheme Sales (Shown Separately — {data.gst.gstr1.marginSchemeSeparate.count} bills)
                  </div>
                  <div>Gross Sales: {fmt(data.gst.gstr1.marginSchemeSeparate.grossPaise)}</div>
                  <div>Total Margin: {fmt(data.gst.gstr1.marginSchemeSeparate.totalMarginPaise)}</div>
                  <div>CGST: {fmt(data.gst.gstr1.marginSchemeSeparate.cgstPaise)} | SGST: {fmt(data.gst.gstr1.marginSchemeSeparate.sgstPaise)}</div>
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
                  <div>Input CGST: {fmt(data.gst.gstr3b.inputItc.cgstPaise)}</div>
                  <div>Input SGST: {fmt(data.gst.gstr3b.inputItc.sgstPaise)}</div>
                  <div>Input IGST: {fmt(data.gst.gstr3b.inputItc.igstPaise)}</div>
                </div>
                <div className="border rounded p-3 bg-slate-50 font-semibold">
                  <div className="mb-1">Net GST Payable / (Credit)</div>
                  <div>CGST: {fmt(data.gst.gstr3b.netPayable.cgstPaise)}</div>
                  <div>SGST: {fmt(data.gst.gstr3b.netPayable.sgstPaise)}</div>
                  <div>IGST: {fmt(data.gst.gstr3b.netPayable.igstPaise)}</div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 6. REPAIRS & RETURNS */}
          <TabsContent value="repairs" className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Repair Job Report ({data.repairsAndReturns.repairs.length})</CardTitle>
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
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {data.repairsAndReturns.repairs.map((j: any) => (
                      <TableRow key={j.id}>
                        <TableCell className="font-mono text-xs">{j.jobNumber}</TableCell>
                        <TableCell>{j.deviceModel}</TableCell>
                        <TableCell><Badge variant="outline">{formatEnumLabel(j.status)}</Badge></TableCell>
                        <TableCell className="text-right">{fmt(j.serviceChargePaise)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Returns Report ({data.repairsAndReturns.returns.length})</CardTitle>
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
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {data.repairsAndReturns.returns.map((r: any) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono text-xs">{r.voucherNumber}</TableCell>
                        <TableCell><Badge variant="outline">{formatEnumLabel(r.voucherType)}</Badge></TableCell>
                        <TableCell>{r.voucherDate.slice(0, 10)}</TableCell>
                        <TableCell className="text-right font-semibold">{fmt(r.totalPaise)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
