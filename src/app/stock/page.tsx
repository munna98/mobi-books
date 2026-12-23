"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Package, Smartphone } from "lucide-react";
import { formatEnumLabel } from "@/lib/utils";

interface PhoneUnitRow {
  id: string;
  imei: string;
  imei2: string | null;
  color: string | null;
  itemType: string;
  status: string;
  purchaseCostPaise: string;
  refurbCostPaise: string;
  itemMaster: { name: string; brand: string | null };
  purchaseVoucher: { voucherNumber: string; voucherDate: string };
  saleVoucher: { voucherNumber: string } | null;
}

interface AccessoryRow {
  id: string;
  name: string;
  brand: string | null;
  sku: string | null;
  barcode: string | null;
  stockQty: number;
  avgCostPaise: string;
  defaultSalePaise: string | null;
}

function fmt(paiseStr: string | bigint): string {
  const n = typeof paiseStr === "bigint" ? paiseStr : BigInt(paiseStr);
  const abs = n < 0n ? -n : n;
  const sign = n < 0n ? "-" : "";
  return `${sign}₹${Number(abs / 100n).toLocaleString("en-IN")}.${(abs % 100n)
    .toString()
    .padStart(2, "0")}`;
}

export default function StockPage() {
  const [units, setUnits] = useState<PhoneUnitRow[]>([]);
  const [inStockUnits, setInStockUnits] = useState<PhoneUnitRow[]>([]);
  const [accessories, setAccessories] = useState<AccessoryRow[]>([]);

  const [statusFilter, setStatusFilter] = useState("IN_STOCK");
  const [phoneTypeFilter, setPhoneTypeFilter] = useState<"ALL" | "NEW_PHONE" | "USED_PHONE">("ALL");
  const [phoneSearch, setPhoneSearch] = useState("");
  const [accSearch, setAccSearch] = useState("");
  const [onlyInStockAcc, setOnlyInStockAcc] = useState(false);

  const loadPhones = useCallback(async () => {
    const qs = statusFilter === "ALL" ? "" : `?status=${statusFilter}`;
    const res = await fetch(`/api/stock/imeis${qs}`);
    const data = await res.json();
    if (res.ok) setUnits(data.units ?? []);
  }, [statusFilter]);

  const loadSummaryAndAccessories = useCallback(async () => {
    const [inStockRes, accRes] = await Promise.all([
      fetch("/api/stock/imeis?status=IN_STOCK"),
      fetch("/api/items?itemType=ACCESSORY"),
    ]);
    const [inStockData, accData] = await Promise.all([inStockRes.json(), accRes.json()]);
    if (inStockRes.ok) setInStockUnits(inStockData.units ?? []);
    if (accRes.ok) setAccessories(accData.items ?? []);
  }, []);

  useEffect(() => {
    loadPhones();
  }, [loadPhones]);

  useEffect(() => {
    loadSummaryAndAccessories();
  }, [loadSummaryAndAccessories]);

  const summary = useMemo(() => {
    let newCount = 0;
    let newValue = 0n;
    let usedCount = 0;
    let usedValue = 0n;

    for (const u of inStockUnits) {
      const cost = BigInt(u.purchaseCostPaise) + BigInt(u.refurbCostPaise);
      if (u.itemType === "NEW_PHONE") {
        newCount += 1;
        newValue += cost;
      } else if (u.itemType === "USED_PHONE") {
        usedCount += 1;
        usedValue += cost;
      }
    }

    let accQty = 0;
    let accValue = 0n;
    for (const a of accessories) {
      accQty += a.stockQty;
      accValue += BigInt(a.stockQty) * BigInt(a.avgCostPaise);
    }

    return { newCount, newValue, usedCount, usedValue, accQty, accValue };
  }, [inStockUnits, accessories]);

  const filteredUnits = useMemo(() => {
    const q = phoneSearch.trim().toLowerCase();
    return units.filter((u) => {
      if (phoneTypeFilter !== "ALL" && u.itemType !== phoneTypeFilter) return false;
      if (!q) return true;
      return (
        u.imei.toLowerCase().includes(q) ||
        (u.imei2?.toLowerCase().includes(q) ?? false) ||
        (u.color?.toLowerCase().includes(q) ?? false) ||
        u.itemMaster.name.toLowerCase().includes(q)
      );
    });
  }, [units, phoneTypeFilter, phoneSearch]);

  const filteredAccessories = useMemo(() => {
    const q = accSearch.trim().toLowerCase();
    return accessories.filter((a) => {
      if (onlyInStockAcc && a.stockQty <= 0) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        (a.brand?.toLowerCase().includes(q) ?? false) ||
        (a.sku?.toLowerCase().includes(q) ?? false) ||
        (a.barcode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [accessories, accSearch, onlyInStockAcc]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Stock</h1>
        <p className="text-sm text-slate-600">
          Phones are tracked individually; accessories are tracked by quantity (pcs).
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-600 flex items-center justify-between">
              <span>New Phones</span>
              <Badge variant="outline">Serialized</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.newCount} units</div>
            <p className="text-xs text-slate-500 mt-1">
              In-stock value: {fmt(summary.newValue)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-600 flex items-center justify-between">
              <span>Used Phones</span>
              <Badge variant="outline">Serialized</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.usedCount} units</div>
            <p className="text-xs text-slate-500 mt-1">
              In-stock value (incl. refurb): {fmt(summary.usedValue)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-600 flex items-center justify-between">
              <span>Accessories (Qty)</span>
              <Badge variant="secondary">Bulk Qty</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.accQty} pcs</div>
            <p className="text-xs text-slate-500 mt-1">
              Across {accessories.length} items · Value: {fmt(summary.accValue)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="phones" className="space-y-4">
        <TabsList>
          <TabsTrigger value="phones" className="gap-1.5 px-3">
            <Smartphone className="w-4 h-4" />
            Phones — {inStockUnits.length} in stock
          </TabsTrigger>
          <TabsTrigger value="accessories" className="gap-1.5 px-3">
            <Package className="w-4 h-4" />
            Accessories (Qty) — {summary.accQty} pcs
          </TabsTrigger>
        </TabsList>

        {/* Phones Tab */}
        <TabsContent value="phones">
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex flex-row items-center justify-between flex-wrap gap-2">
                <div>
                  <CardTitle className="text-base">
                    Phone Register ({filteredUnits.length})
                  </CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Every phone unit has a unique IMEI, purchase bill, and unit cost.
                  </p>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {(["ALL", "NEW_PHONE", "USED_PHONE"] as const).map((t) => (
                    <Button
                      key={t}
                      type="button"
                      size="sm"
                      variant={phoneTypeFilter === t ? "default" : "outline"}
                      onClick={() => setPhoneTypeFilter(t)}
                    >
                      {t === "ALL" ? "All Types" : t === "NEW_PHONE" ? "New" : "Used"}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
                <Input
                  value={phoneSearch}
                  onChange={(e) => setPhoneSearch(e.target.value)}
                  placeholder="Search by IMEI or model..."
                  className="sm:max-w-xs"
                />
                <div className="flex gap-1.5 flex-wrap">
                  {[
                    "IN_STOCK",
                    "SOLD",
                    "RETURNED_TO_SUPPLIER",
                    "RETURNED_BY_CUSTOMER",
                    "ALL",
                  ].map((s) => (
                    <Button
                      key={s}
                      type="button"
                      size="sm"
                      variant={statusFilter === s ? "default" : "outline"}
                      onClick={() => setStatusFilter(s)}
                    >
                      {formatEnumLabel(s)}
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>IMEI</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Color</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Purchase Bill</TableHead>
                    <TableHead className="text-right">Total Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUnits.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-slate-500 py-6">
                        No phones matching filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredUnits.map((u) => {
                      const totalCost =
                        BigInt(u.purchaseCostPaise) + BigInt(u.refurbCostPaise);
                      return (
                        <TableRow key={u.id}>
                          <TableCell className="font-mono text-xs">{u.imei}</TableCell>
                          <TableCell className="font-medium">{u.itemMaster.name}</TableCell>
                          <TableCell className="text-slate-600">{u.color || "—"}</TableCell>
                          <TableCell>
                            <Badge variant={u.itemType === "NEW_PHONE" ? "info" : "warning"}>
                              {u.itemType === "NEW_PHONE" ? "New" : "Used"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                u.status === "IN_STOCK"
                                  ? "success"
                                  : u.status === "SOLD"
                                    ? "neutral"
                                    : "warning"
                              }
                            >
                              {formatEnumLabel(u.status)}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            <Link
                              href={`/vouchers/${encodeURIComponent(u.purchaseVoucher.voucherNumber)}`}
                              className="text-sky-700 hover:underline"
                            >
                              {u.purchaseVoucher.voucherNumber}
                            </Link>{" "}
                            ({u.purchaseVoucher.voucherDate.slice(0, 10)})
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {fmt(totalCost)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Accessories Tab */}
        <TabsContent value="accessories">
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex flex-row items-center justify-between flex-wrap gap-2">
                <div>
                  <CardTitle className="text-base">
                    Accessory Stock ({filteredAccessories.length})
                  </CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tracked by quantity (pcs) and weighted average cost.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={onlyInStockAcc ? "default" : "outline"}
                  onClick={() => setOnlyInStockAcc((v) => !v)}
                >
                  {onlyInStockAcc ? "Showing In Stock Only" : "Show In Stock Only"}
                </Button>
              </div>
              <Input
                value={accSearch}
                onChange={(e) => setAccSearch(e.target.value)}
                placeholder="Search accessory by name, brand, SKU, or barcode..."
                className="sm:max-w-sm"
              />
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead>Brand</TableHead>
                    <TableHead>SKU / Barcode</TableHead>
                    <TableHead className="text-right">In Stock</TableHead>
                    <TableHead className="text-right">Avg Cost</TableHead>
                    <TableHead className="text-right">Default Sale</TableHead>
                    <TableHead className="text-right">Stock Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAccessories.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-slate-500 py-6">
                        No accessories matching filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredAccessories.map((a) => {
                      const value = BigInt(a.stockQty) * BigInt(a.avgCostPaise);
                      return (
                        <TableRow key={a.id}>
                          <TableCell className="font-medium">{a.name}</TableCell>
                          <TableCell className="text-slate-600">{a.brand || "—"}</TableCell>
                          <TableCell className="text-xs font-mono">
                            {a.sku || "—"} {a.barcode ? `/ ${a.barcode}` : ""}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            <Badge variant={a.stockQty > 0 ? "success" : "neutral"}>
                              {a.stockQty} pcs
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            {fmt(a.avgCostPaise)}
                          </TableCell>
                          <TableCell className="text-right">
                            {a.defaultSalePaise ? fmt(a.defaultSalePaise) : "—"}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {fmt(value)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
