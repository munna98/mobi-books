"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Headphones, RefreshCw, Smartphone, Wrench } from "lucide-react";

type ItemTypeKey = "NEW_PHONE" | "USED_PHONE" | "ACCESSORY" | "SERVICE";

interface Item {
  id: string;
  name: string;
  itemType: ItemTypeKey;
  brand: string | null;
  model: string | null;
  sku: string | null;
  barcode: string | null;
  hsnSacCode: string | null;
  gstRateBps: number;
  stockQty: number;
  defaultSalePaise: string | null;
  _count: { phoneUnits: number };
}

const TYPE_CONFIG: Record<
  ItemTypeKey,
  {
    label: string;
    buttonLabel: string;
    nameLabel: string;
    namePlaceholder: string;
    codeLabel: string;
    defaultCode: string;
    defaultGst: string;
    priceLabel: string;
    showBrand: boolean;
    showModel: boolean;
    showSkuBarcode: boolean;
  }
> = {
  NEW_PHONE: {
    label: "New Phone",
    buttonLabel: "Add New Phone",
    nameLabel: "Model / Variant Name",
    namePlaceholder: "e.g. iPhone 15 128GB Black",
    codeLabel: "HSN Code",
    defaultCode: "8517",
    defaultGst: "18",
    priceLabel: "Default Sale Price (₹)",
    showBrand: true,
    showModel: true,
    showSkuBarcode: false,
  },
  USED_PHONE: {
    label: "Used Phone",
    buttonLabel: "Add Used Phone",
    nameLabel: "Model / Variant Name",
    namePlaceholder: "e.g. iPhone 13 128GB (Used)",
    codeLabel: "HSN Code",
    defaultCode: "8517",
    defaultGst: "0",
    priceLabel: "Expected Sale Price (₹)",
    showBrand: true,
    showModel: true,
    showSkuBarcode: false,
  },
  ACCESSORY: {
    label: "Accessory",
    buttonLabel: "Add Accessory",
    nameLabel: "Accessory Name",
    namePlaceholder: "e.g. Apple 20W USB-C Adapter",
    codeLabel: "HSN Code",
    defaultCode: "8504",
    defaultGst: "18",
    priceLabel: "Default Sale Price (₹)",
    showBrand: true,
    showModel: false,
    showSkuBarcode: true,
  },
  SERVICE: {
    label: "Service",
    buttonLabel: "Add Service",
    nameLabel: "Service Name",
    namePlaceholder: "e.g. Screen Replacement / Software Flash",
    codeLabel: "SAC Code",
    defaultCode: "9987",
    defaultGst: "18",
    priceLabel: "Default Service Charge (₹)",
    showBrand: false,
    showModel: false,
    showSkuBarcode: false,
  },
};

function fmtRupees(paiseStr: string | null): string {
  if (!paiseStr) return "—";
  const n = BigInt(paiseStr);
  return `₹${Number(n / 100n).toLocaleString("en-IN")}.${(n % 100n)
    .toString()
    .padStart(2, "0")}`;
}

export default function ItemsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [filterType, setFilterType] = useState<"ALL" | ItemTypeKey>("ALL");

  const [activeType, setActiveType] = useState<ItemTypeKey>("NEW_PHONE");
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [hsnSacCode, setHsnSacCode] = useState(TYPE_CONFIG.NEW_PHONE.defaultCode);
  const [gstRatePercent, setGstRatePercent] = useState(TYPE_CONFIG.NEW_PHONE.defaultGst);
  const [defaultSaleRupees, setDefaultSaleRupees] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cfg = TYPE_CONFIG[activeType];

  async function loadItems() {
    const res = await fetch("/api/items");
    const data = await res.json();
    if (res.ok) setItems(data.items ?? []);
  }

  useEffect(() => {
    loadItems();
  }, []);

  function handleTabChange(nextType: string) {
    const t = nextType as ItemTypeKey;
    setActiveType(t);
    setHsnSacCode(TYPE_CONFIG[t].defaultCode);
    setGstRatePercent(TYPE_CONFIG[t].defaultGst);
    setError(null);
    setSuccess(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          itemType: activeType,
          brand: cfg.showBrand ? brand : "",
          model: cfg.showModel ? model : "",
          sku: cfg.showSkuBarcode ? sku : "",
          barcode: cfg.showSkuBarcode ? barcode : "",
          hsnSacCode,
          gstRatePercent,
          defaultSaleRupees: defaultSaleRupees.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create item");
      } else {
        setName("");
        setBrand("");
        setModel("");
        setSku("");
        setBarcode("");
        setDefaultSaleRupees("");
        setSuccess(`Added ${cfg.label}: ${data.item.name}`);
        await loadItems();
      }
    } finally {
      setSaving(false);
    }
  }

  const filtered =
    filterType === "ALL" ? items : items.filter((i) => i.itemType === filterType);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Item Masters</h1>
        <p className="text-sm text-slate-600">
          Choose an item category below to create phones, accessories, or repair services.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Create Item by Type</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={activeType} onValueChange={handleTabChange}>
            <TabsList className="flex flex-wrap h-auto gap-1">
              <TabsTrigger value="NEW_PHONE" className="gap-1.5 px-3 py-1.5">
                <Smartphone className="w-4 h-4" />
                New Phone
              </TabsTrigger>
              <TabsTrigger value="USED_PHONE" className="gap-1.5 px-3 py-1.5">
                <RefreshCw className="w-4 h-4" />
                Used Phone
              </TabsTrigger>
              <TabsTrigger value="ACCESSORY" className="gap-1.5 px-3 py-1.5">
                <Headphones className="w-4 h-4" />
                Accessory
              </TabsTrigger>
              <TabsTrigger value="SERVICE" className="gap-1.5 px-3 py-1.5">
                <Wrench className="w-4 h-4" />
                Service
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <Label htmlFor="name">{cfg.nameLabel}</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={cfg.namePlaceholder}
                required
              />
            </div>

            {cfg.showBrand && (
              <div>
                <Label htmlFor="brand">Brand (optional)</Label>
                <Input
                  id="brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Apple, Samsung"
                />
              </div>
            )}

            {cfg.showModel && (
              <div>
                <Label htmlFor="model">Model Code (optional)</Label>
                <Input
                  id="model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. A3090"
                />
              </div>
            )}

            {cfg.showSkuBarcode && (
              <>
                <div>
                  <Label htmlFor="sku">SKU (optional)</Label>
                  <Input
                    id="sku"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="e.g. ACC-20W-APL"
                  />
                </div>
                <div>
                  <Label htmlFor="barcode">Barcode (optional)</Label>
                  <Input
                    id="barcode"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Scan or type barcode"
                  />
                </div>
              </>
            )}

            <div>
              <Label htmlFor="hsn">{cfg.codeLabel}</Label>
              <Input
                id="hsn"
                value={hsnSacCode}
                onChange={(e) => setHsnSacCode(e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="gst">GST Rate (%)</Label>
              <Input
                id="gst"
                type="number"
                step="0.01"
                value={gstRatePercent}
                onChange={(e) => setGstRatePercent(e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="defaultSale">{cfg.priceLabel}</Label>
              <Input
                id="defaultSale"
                type="number"
                step="0.01"
                value={defaultSaleRupees}
                onChange={(e) => setDefaultSaleRupees(e.target.value)}
                placeholder="Optional"
              />
            </div>

            <div className="md:col-span-4 flex items-center gap-3 pt-1">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : cfg.buttonLabel}
              </Button>
              {error && <span className="text-sm text-red-600">{error}</span>}
              {success && <span className="text-sm text-emerald-700">{success}</span>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-base">Items ({filtered.length})</CardTitle>
          <div className="flex gap-1.5 flex-wrap">
            {(["ALL", "NEW_PHONE", "USED_PHONE", "ACCESSORY", "SERVICE"] as const).map((t) => (
              <Button
                key={t}
                type="button"
                size="sm"
                variant={filterType === t ? "default" : "outline"}
                onClick={() => setFilterType(t)}
              >
                {t}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Brand / Model / SKU</TableHead>
                <TableHead>GST %</TableHead>
                <TableHead className="text-right">Default Price</TableHead>
                <TableHead className="text-right">In Stock</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item) => {
                const meta = [item.brand, item.model, item.sku, item.barcode]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{item.itemType}</Badge>
                    </TableCell>
                    <TableCell className="text-xs font-mono text-slate-600">
                      {meta || "—"}
                    </TableCell>
                    <TableCell>{(item.gstRateBps / 100).toFixed(2)}%</TableCell>
                    <TableCell className="text-right">
                      {fmtRupees(item.defaultSalePaise)}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {item.itemType === "ACCESSORY"
                        ? `${item.stockQty} pcs`
                        : item.itemType === "SERVICE"
                        ? "—"
                        : `${item._count.phoneUnits} units`}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
