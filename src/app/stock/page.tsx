"use client";

import { useEffect, useMemo, useState } from "react";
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
import { ArrowLeftRight, History, Package, Smartphone } from "lucide-react";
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
  saleVoucher: { voucherNumber: string; voucherDate: string } | null;
}

interface StockMovementRow {
  id: string;
  qtyDelta: number;
  unitCostPaise: string;
  totalCostPaise: string;
  itemType: string;
  createdAt: string;
  voucher: {
    id: string;
    voucherNumber: string;
    voucherType: string;
    voucherDate: string;
    party: { id: string; name: string } | null;
  };
  itemMaster: {
    id: string;
    name: string;
    brand: string | null;
    sku: string | null;
    barcode: string | null;
  };
  phoneUnit: {
    id: string;
    imei: string;
    color: string | null;
    status: string;
  } | null;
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
  const [activeTab, setActiveTab] = useState("phones");
  const [units, setUnits] = useState<PhoneUnitRow[]>([]);
  const [inStockUnits, setInStockUnits] = useState<PhoneUnitRow[]>([]);
  const [accessories, setAccessories] = useState<AccessoryRow[]>([]);
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [movementsLoading, setMovementsLoading] = useState(false);

  const [statusFilter, setStatusFilter] = useState("IN_STOCK");
  const [phoneTypeFilter, setPhoneTypeFilter] = useState<"ALL" | "NEW_PHONE" | "USED_PHONE">("ALL");
  const [phoneSearch, setPhoneSearch] = useState("");
  const [accSearch, setAccSearch] = useState("");
  const [onlyInStockAcc, setOnlyInStockAcc] = useState(false);

  const [moveSearch, setMoveSearch] = useState("");
  const [moveDirection, setMoveDirection] = useState<"ALL" | "IN" | "OUT">("ALL");
  const [moveType, setMoveType] = useState<"ALL" | "NEW_PHONE" | "USED_PHONE" | "ACCESSORY">("ALL");
  const [moveFrom, setMoveFrom] = useState("");
  const [moveTo, setMoveTo] = useState("");

  useEffect(() => {
    let cancelled = false;
    const qs = statusFilter === "ALL" ? "" : `?status=${statusFilter}`;
    fetch(`/api/stock/imeis${qs}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!cancelled && ok) setUnits(data.units ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [statusFilter]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/stock/imeis?status=IN_STOCK"),
      fetch("/api/items?itemType=ACCESSORY"),
    ])
      .then(async ([inStockRes, accRes]) => {
        const [inStockData, accData] = await Promise.all([
          inStockRes.json(),
          accRes.json(),
        ]);
        if (!cancelled) {
          if (inStockRes.ok) setInStockUnits(inStockData.units ?? []);
          if (accRes.ok) setAccessories(accData.items ?? []);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (activeTab !== "movements") return;
    let cancelled = false;
    const params = new URLSearchParams();
    if (moveSearch.trim()) params.set("q", moveSearch.trim());
    if (moveDirection !== "ALL") params.set("direction", moveDirection);
    if (moveType !== "ALL") params.set("itemType", moveType);
    if (moveFrom) params.set("from", moveFrom);
    if (moveTo) params.set("to", moveTo);
    const qs = params.toString();

    Promise.resolve()
      .then(() => {
        if (!cancelled) setMovementsLoading(true);
        return fetch(`/api/stock/movements${qs ? `?${qs}` : ""}`);
      })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!cancelled && ok) setMovements(data.movements ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setMovementsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, moveSearch, moveDirection, moveType, moveFrom, moveTo]);

  function openMovementHistory(query: string) {
    setMoveSearch(query);
    setMoveDirection("ALL");
    setMoveType("ALL");
    setActiveTab("movements");
  }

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
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
              <span>New Phones</span>
              <Badge variant="outline">Serialized</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.newCount} units</div>
            <p className="text-xs text-muted-foreground mt-1">
              In-stock value: {fmt(summary.newValue)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
              <span>Used Phones</span>
              <Badge variant="outline">Serialized</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.usedCount} units</div>
            <p className="text-xs text-muted-foreground mt-1">
              In-stock value (incl. refurb): {fmt(summary.usedValue)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
              <span>Accessories (Qty)</span>
              <Badge variant="secondary">Bulk Qty</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.accQty} pcs</div>
            <p className="text-xs text-muted-foreground mt-1">
              Across {accessories.length} items · Value: {fmt(summary.accValue)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="phones" className="gap-1.5 px-3">
            <Smartphone className="w-4 h-4" />
            Phones — {inStockUnits.length} in stock
          </TabsTrigger>
          <TabsTrigger value="accessories" className="gap-1.5 px-3">
            <Package className="w-4 h-4" />
            Accessories (Qty) — {summary.accQty} pcs
          </TabsTrigger>
          <TabsTrigger value="movements" className="gap-1.5 px-3">
            <ArrowLeftRight className="w-4 h-4" />
            Stock Movements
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
                  <p className="text-xs text-muted-foreground mt-0.5">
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
                    <TableHead>Sale / Exit Bill</TableHead>
                    <TableHead className="text-right">Total Cost</TableHead>
                    <TableHead className="text-right">History</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUnits.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-muted-foreground py-6">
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
                          <TableCell className="text-muted-foreground">{u.color || "—"}</TableCell>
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
                          <TableCell className="font-mono text-xs">
                            {u.saleVoucher ? (
                              <>
                                <Link
                                  href={`/vouchers/${encodeURIComponent(u.saleVoucher.voucherNumber)}`}
                                  className="text-sky-700 hover:underline"
                                >
                                  {u.saleVoucher.voucherNumber}
                                </Link>{" "}
                                ({u.saleVoucher.voucherDate.slice(0, 10)})
                              </>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {fmt(totalCost)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs gap-1"
                              onClick={() => openMovementHistory(u.imei)}
                              title="View all entry/exit vouchers for this IMEI"
                            >
                              <History className="w-3.5 h-3.5" />
                              Log
                            </Button>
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
                  <p className="text-xs text-muted-foreground mt-0.5">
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
                    <TableHead className="text-right">History</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAccessories.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-6">
                        No accessories matching filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredAccessories.map((a) => {
                      const value = BigInt(a.stockQty) * BigInt(a.avgCostPaise);
                      return (
                        <TableRow key={a.id}>
                          <TableCell className="font-medium">{a.name}</TableCell>
                          <TableCell className="text-muted-foreground">{a.brand || "—"}</TableCell>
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
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs gap-1"
                              onClick={() => openMovementHistory(a.name)}
                              title="View all entry/exit vouchers for this accessory"
                            >
                              <History className="w-3.5 h-3.5" />
                              Log
                            </Button>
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

        {/* Stock Movements Tab */}
        <TabsContent value="movements">
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex flex-row items-center justify-between flex-wrap gap-2">
                <div>
                  <CardTitle className="text-base">
                    Stock Movement Log ({movements.length})
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Every voucher that added (+) or removed (−) stock across purchases, sales, returns, trade-ins, and repairs.
                  </p>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {(["ALL", "IN", "OUT"] as const).map((d) => (
                    <Button
                      key={d}
                      type="button"
                      size="sm"
                      variant={moveDirection === d ? "default" : "outline"}
                      onClick={() => setMoveDirection(d)}
                    >
                      {d === "ALL" ? "All Moves" : d === "IN" ? "Stock In (+)" : "Stock Out (−)"}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col lg:flex-row gap-2 lg:items-center lg:justify-between">
                <div className="flex flex-col sm:flex-row gap-2 flex-1">
                  <Input
                    value={moveSearch}
                    onChange={(e) => setMoveSearch(e.target.value)}
                    placeholder="Search item, IMEI, SKU, voucher #, or party..."
                    className="sm:max-w-xs"
                  />
                  <div className="flex items-center gap-2">
                    <Input
                      type="date"
                      value={moveFrom}
                      onChange={(e) => setMoveFrom(e.target.value)}
                      className="w-36"
                      aria-label="From date"
                    />
                    <span className="text-xs text-muted-foreground">to</span>
                    <Input
                      type="date"
                      value={moveTo}
                      onChange={(e) => setMoveTo(e.target.value)}
                      className="w-36"
                      aria-label="To date"
                    />
                  </div>
                </div>

                <div className="flex gap-1.5 flex-wrap">
                  {(["ALL", "NEW_PHONE", "USED_PHONE", "ACCESSORY"] as const).map((t) => (
                    <Button
                      key={t}
                      type="button"
                      size="sm"
                      variant={moveType === t ? "default" : "outline"}
                      onClick={() => setMoveType(t)}
                    >
                      {t === "ALL"
                        ? "All Types"
                        : t === "NEW_PHONE"
                          ? "New"
                          : t === "USED_PHONE"
                            ? "Used"
                            : "Accessory"}
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Voucher</TableHead>
                    <TableHead>Party</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead>IMEI / SKU</TableHead>
                    <TableHead className="text-right">In / Out</TableHead>
                    <TableHead className="text-right">Unit Cost</TableHead>
                    <TableHead className="text-right">Total Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {movementsLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-6">
                        Loading stock movements...
                      </TableCell>
                    </TableRow>
                  ) : movements.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-6">
                        No stock movements matching filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    movements.map((m) => {
                      const isIn = m.qtyDelta > 0;
                      return (
                        <TableRow key={m.id}>
                          <TableCell className="whitespace-nowrap text-xs">
                            {m.voucher.voucherDate.slice(0, 10)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <Link
                                href={`/vouchers/${encodeURIComponent(m.voucher.voucherNumber)}`}
                                className="font-mono text-xs text-sky-700 hover:underline"
                              >
                                {m.voucher.voucherNumber}
                              </Link>
                              <Badge variant="outline" className="text-[10px]">
                                {formatEnumLabel(m.voucher.voucherType)}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {m.voucher.party?.name || "—"}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-sm">{m.itemMaster.name}</div>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {m.phoneUnit?.imei || m.itemMaster.sku || m.itemMaster.barcode || "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <Badge variant={isIn ? "success" : "warning"}>
                              {isIn ? `+${m.qtyDelta}` : m.qtyDelta}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {fmt(m.unitCostPaise)}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-xs">
                            {fmt(m.totalCostPaise)}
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
