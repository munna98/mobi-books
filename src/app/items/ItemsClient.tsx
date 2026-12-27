"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Check,
  Copy,
  Eye,
  Headphones,
  Pencil,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { CameraImeiScanner } from "@/components/CameraImeiScanner";
import { PhoneCatalogIconPicker } from "@/components/PhoneCatalogQuickPick";
import { formatEnumLabel } from "@/lib/utils";

type ItemTypeKey = "NEW_PHONE" | "USED_PHONE" | "ACCESSORY" | "SERVICE";

interface TaxSlabOption {
  id: string;
  code: string;
  name: string;
  scheme: "NORMAL" | "MARGIN_SCHEME" | "EXEMPT";
  rateBps: number;
}

interface Item {
  id: string;
  name: string;
  itemType: ItemTypeKey;
  brand: string | null;
  model: string | null;
  sku: string | null;
  barcode: string | null;
  hsnSacCode: string | null;
  taxSlabId: string | null;
  taxSlab?: TaxSlabOption | null;
  gstRateBps: number;
  stockQty: number;
  defaultSalePaise: string | null;
  _count: { phoneUnits: number };
}

interface StockUnitDetail {
  id: string;
  imei: string;
  imei2?: string | null;
  color: string | null;
  purchaseCostPaise: string;
  refurbCostPaise: string;
  salePricePaise: string | null;
  conditionNotes?: string | null;
  purchaseVoucher?: { voucherNumber: string; voucherDate: string } | null;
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
    namePlaceholder: "e.g. iPhone 15 128GB",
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

export function ItemsClient({
  initialItems,
  initialSlabs,
  isGstRegistered = true,
}: {
  initialItems?: Item[];
  initialSlabs?: TaxSlabOption[];
  isGstRegistered?: boolean;
}) {
  const [items, setItems] = useState<Item[]>(initialItems ?? []);
  const [slabs, setSlabs] = useState<TaxSlabOption[]>(initialSlabs ?? []);
  const [filterType, setFilterType] = useState<"ALL" | ItemTypeKey>("ALL");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeType, setActiveType] = useState<ItemTypeKey | null>(null);
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [hsnSacCode, setHsnSacCode] = useState("");
  const [taxSlabId, setTaxSlabId] = useState("");
  const [defaultSaleRupees, setDefaultSaleRupees] = useState("");
  const [alsoCreateUsed, setAlsoCreateUsed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editBrand, setEditBrand] = useState("");
  const [editBarcode, setEditBarcode] = useState("");
  const [editTaxSlabId, setEditTaxSlabId] = useState("");
  const [editPriceRupees, setEditPriceRupees] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  // Inline delete confirmation state
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

  // Inline clone confirmation state
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [cloneSaving, setCloneSaving] = useState(false);

  // Stock unit detail modal state
  const [stockModalItem, setStockModalItem] = useState<Item | null>(null);
  const [stockUnits, setStockUnits] = useState<StockUnitDetail[]>([]);
  const [stockUnitsLoading, setStockUnitsLoading] = useState(false);
  const [stockUnitsError, setStockUnitsError] = useState<string | null>(null);

  const cfg = activeType ? TYPE_CONFIG[activeType] : null;

  function pickDefaultSlabId(list: TaxSlabOption[], itemType: ItemTypeKey): string {
    if (itemType === "USED_PHONE") {
      return (
        list.find((s) => s.code === "GST_0")?.id ??
        list[0]?.id ??
        ""
      );
    }
    return (
      list.find((s) => s.code === "GST_18")?.id ??
      list.find((s) => s.scheme === "NORMAL")?.id ??
      list[0]?.id ??
      ""
    );
  }

  async function loadItems() {
    const res = await fetch("/api/items");
    const data = await res.json();
    if (res.ok) setItems(data.items ?? []);
  }

  async function loadSlabs() {
    const res = await fetch("/api/tax-slabs");
    const data = await res.json();
    if (res.ok) {
      const list: TaxSlabOption[] = data.slabs ?? [];
      setSlabs(list);
      setTaxSlabId((prev) =>
        prev || (activeType ? pickDefaultSlabId(list, activeType) : "")
      );
    } else {
      setError(data.error || "Failed to load tax slabs. Restart the dev server if schema was recently updated.");
    }
  }

  useEffect(() => {
    if (initialItems && initialSlabs) return;
    if (!initialItems) loadItems();
    if (!initialSlabs) loadSlabs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const DEFAULT_BRANDS = [
    "Apple",
    "Samsung",
    "OnePlus",
    "Xiaomi",
    "Redmi",
    "Vivo",
    "Oppo",
    "Realme",
    "Motorola",
    "Google",
    "Nothing",
    "Poco",
    "iQOO",
    "Nokia",
    "boAt",
    "JBL",
    "Anker",
    "SanDisk",
  ];

  const brandMap = new Map<string, string>();
  for (const b of DEFAULT_BRANDS) {
    brandMap.set(b.toLowerCase(), b);
  }
  for (const i of items) {
    const trimmed = i.brand?.trim();
    if (trimmed) {
      brandMap.set(trimmed.toLowerCase(), trimmed);
    }
  }
  const existingBrands = Array.from(brandMap.values()).sort((a, b) =>
    a.localeCompare(b)
  );

  const similarItems =
    name.trim().length >= 3
      ? items
          .filter((i) =>
            i.name.toLowerCase().includes(name.trim().toLowerCase())
          )
          .slice(0, 3)
      : [];

  function handleTabChange(nextType: string) {
    const t = nextType as ItemTypeKey;
    setActiveType(t);
    setHsnSacCode(TYPE_CONFIG[t].defaultCode);
    setTaxSlabId(pickDefaultSlabId(slabs, t));
    if (t !== "NEW_PHONE") setAlsoCreateUsed(false);
    setError(null);
    setSuccess(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!activeType || !cfg) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    const formatUsedName = (raw: string) => {
      const trimmed = raw.trim();
      return trimmed.toLowerCase().includes("used")
        ? trimmed
        : `${trimmed} (Used)`;
    };
    const itemName =
      activeType === "USED_PHONE" ? formatUsedName(name) : name.trim();
    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: itemName,
          itemType: activeType,
          brand: cfg.showBrand ? brand : "",
          model: cfg.showModel ? model : "",
          sku: cfg.showSkuBarcode ? sku : "",
          barcode: cfg.showSkuBarcode ? barcode : "",
          hsnSacCode,
          taxSlabId: taxSlabId || undefined,
          defaultSaleRupees: defaultSaleRupees.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create item");
      } else {
        let msg = `Added ${cfg.label}: ${data.item.name}`;
        if (activeType === "NEW_PHONE" && alsoCreateUsed) {
          const usedName = formatUsedName(name);
          const usedSlabId = pickDefaultSlabId(slabs, "USED_PHONE");
          const usedRes = await fetch("/api/items", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: usedName,
              itemType: "USED_PHONE",
              brand,
              model,
              hsnSacCode: "8517",
              taxSlabId: usedSlabId || undefined,
            }),
          });
          if (usedRes.ok) {
            msg += ` + Used variant (${usedName})`;
          }
        }
        setName("");
        setBrand("");
        setModel("");
        setSku("");
        setBarcode("");
        setDefaultSaleRupees("");
        setAlsoCreateUsed(false);
        setSuccess(msg);
        await loadItems();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleClonePhone(item: Item) {
    setCloneSaving(true);
    setError(null);
    setSuccess(null);
    const targetType: ItemTypeKey =
      item.itemType === "NEW_PHONE" ? "USED_PHONE" : "NEW_PHONE";
    const baseName = item.name.replace(/\s*\(Used\)\s*$/i, "").trim();
    const targetName =
      targetType === "USED_PHONE" ? `${baseName} (Used)` : baseName;
    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: targetName,
          itemType: targetType,
          brand: item.brand ?? "",
          model: item.model ?? "",
          hsnSacCode: item.hsnSacCode ?? "8517",
          taxSlabId: pickDefaultSlabId(slabs, targetType) || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to clone item");
      } else {
        setCloningId(null);
        setSuccess(`Cloned as ${TYPE_CONFIG[targetType].label}: ${data.item.name}`);
        await loadItems();
      }
    } finally {
      setCloneSaving(false);
    }
  }

  function startEdit(item: Item) {
    setDeletingId(null);
    setCloningId(null);
    setEditingId(item.id);
    setEditName(item.name);
    setEditBrand(item.brand ?? "");
    setEditBarcode(item.barcode ?? "");
    setEditTaxSlabId(item.taxSlabId ?? "");
    setEditPriceRupees(
      item.defaultSalePaise ? (Number(item.defaultSalePaise) / 100).toFixed(2) : ""
    );
  }

  async function saveEdit(id: string) {
    setEditSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          brand: editBrand,
          barcode: editBarcode,
          taxSlabId: editTaxSlabId || null,
          defaultSaleRupees: editPriceRupees,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update item");
      } else {
        setEditingId(null);
        setSuccess(`Updated ${data.item.name}`);
        await loadItems();
      }
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeleteSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/items/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete item");
      } else {
        setDeletingId(null);
        setSuccess(data.message || "Item deleted.");
        await loadItems();
      }
    } finally {
      setDeleteSaving(false);
    }
  }

  async function openStockModal(item: Item) {
    setStockModalItem(item);
    setStockUnits([]);
    setStockUnitsError(null);
    setStockUnitsLoading(true);
    try {
      const res = await fetch(
        `/api/stock/imeis?status=IN_STOCK&itemMasterId=${encodeURIComponent(item.id)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setStockUnitsError(data.error || "Failed to load available units");
      } else {
        setStockUnits(data.units ?? []);
      }
    } catch {
      setStockUnitsError("Failed to load available units");
    } finally {
      setStockUnitsLoading(false);
    }
  }

  const q = searchQuery.trim().toLowerCase();
  const filtered = items.filter((i) => {
    if (filterType !== "ALL" && i.itemType !== filterType) return false;
    if (inStockOnly) {
      const stockCount =
        i.itemType === "ACCESSORY"
          ? i.stockQty
          : i.itemType === "SERVICE"
            ? 0
            : i._count.phoneUnits;
      if (stockCount <= 0) return false;
    }
    if (!q) return true;
    const haystack = [i.name, i.brand, i.model, i.sku, i.barcode]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Item Masters</h1>
      </div>

      <Card>
        <CardHeader className="pb-2 sm:pb-3">
          <CardTitle className="text-base">Create Item by Type</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Item category">
            {([
              { value: "NEW_PHONE", label: "New Phone", Icon: Smartphone },
              { value: "USED_PHONE", label: "Used Phone", Icon: RefreshCw },
              { value: "ACCESSORY", label: "Accessory", Icon: Headphones },
              { value: "SERVICE", label: "Service", Icon: Wrench },
            ] as const).map(({ value, label, Icon }) => {
              const selected = activeType === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleTabChange(value)}
                  className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border px-2 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                    selected
                      ? "border-primary bg-background text-foreground shadow-sm"
                      : "border-transparent bg-muted text-muted-foreground hover:bg-muted/80"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </div>

          {!activeType || !cfg ? (
            <div className="rounded-lg border border-dashed border-border bg-muted/50 px-4 py-6 text-center text-sm text-muted-foreground">
              Select an item type above to continue.
              {error && <p className="mt-2 text-red-600">{error}</p>}
            </div>
          ) : (
          <form onSubmit={handleCreate} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-start md:gap-3">
              <div className={cfg.showBrand ? "space-y-1.5 md:col-span-5" : "space-y-1.5 md:col-span-8"}>
                <Label htmlFor="name">{cfg.nameLabel}</Label>
                {activeType === "NEW_PHONE" || activeType === "USED_PHONE" ? (
                  <div className="relative">
                    <Input
                      id="name"
                      className="pr-9"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={cfg.namePlaceholder}
                      required
                    />
                    <PhoneCatalogIconPicker
                      itemType={activeType}
                      existingItems={items}
                      onSelect={(variant, formattedName) => {
                        setName(formattedName);
                        setBrand(variant.brand);
                        setModel(variant.modelCode || variant.model);
                      }}
                    />
                  </div>
                ) : (
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={cfg.namePlaceholder}
                    required
                  />
                )}
                {similarItems.length > 0 && (
                  <p className="text-xs text-amber-700 mt-1">
                    Similar already exists:{" "}
                    {similarItems.map((s) => `${s.name} (${TYPE_CONFIG[s.itemType].label})`).join(", ")}
                  </p>
                )}
              </div>

              {cfg.showBrand && (
                <div className="space-y-1.5 md:col-span-3">
                  <Label htmlFor="brand">Brand (optional)</Label>
                  <SearchableSelect
                    id="brand"
                    value={brand}
                    onValueChange={setBrand}
                    placeholder="-- Select Brand --"
                    searchPlaceholder="Search or type brand..."
                    emptyMessage="Type to add a new brand."
                    allowCustom
                    options={existingBrands.map((b) => ({
                      value: b,
                      label: b,
                    }))}
                  />
                </div>
              )}

              <div className="space-y-1.5 md:col-span-4">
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
            </div>

            {cfg.showSkuBarcode && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                  <div className="flex gap-1.5 items-center">
                    <Input
                      id="barcode"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      placeholder="Scan or type barcode"
                    />
                    <CameraImeiScanner onDetected={(code) => setBarcode(code)} />
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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
              {isGstRegistered && (
                <>
                  <div>
                    <Label htmlFor="hsn">{cfg.codeLabel}</Label>
                    <Input
                      id="hsn"
                      value={hsnSacCode}
                      onChange={(e) => setHsnSacCode(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="tax-slab">Tax Slab</Label>
                    <SearchableSelect
                      id="tax-slab"
                      value={taxSlabId}
                      onValueChange={(v) => setTaxSlabId(v)}
                      options={slabs.map((s) => ({
                        value: s.id,
                        label: s.name,
                      }))}
                      clearable={false}
                      minDropdownWidth={260}
                      searchPlaceholder="Search tax slab..."
                    />
                  </div>
                </>
              )}
            </div>

            {activeType === "NEW_PHONE" && (
              <label className="flex items-center gap-2 text-sm cursor-pointer pt-1">
                <input
                  type="checkbox"
                  className="w-4 h-4"
                  checked={alsoCreateUsed}
                  onChange={(e) => setAlsoCreateUsed(e.target.checked)}
                />
                Also create Used Phone variant
              </label>
            )}

            <div className="flex items-center gap-3 pt-1">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : cfg.buttonLabel}
              </Button>
              {error && <span className="text-sm text-red-600">{error}</span>}
              {success && <span className="text-sm text-emerald-700">{success}</span>}
            </div>
          </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <CardTitle className="text-base">Items ({filtered.length})</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                className="pl-8 md:h-9"
                placeholder="Search items..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {(["ALL", "NEW_PHONE", "USED_PHONE", "ACCESSORY", "SERVICE"] as const).map((t) => (
                <Button
                  key={t}
                  type="button"
                  size="sm"
                  variant={filterType === t ? "default" : "outline"}
                  onClick={() => setFilterType(t)}
                >
                  {formatEnumLabel(t)}
                </Button>
              ))}
              <Button
                type="button"
                size="sm"
                variant={inStockOnly ? "default" : "outline"}
                onClick={() => setInStockOnly((v) => !v)}
              >
                In Stock Only
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Brand / Model / SKU</TableHead>
                {isGstRegistered && <TableHead>Tax Slab</TableHead>}
                <TableHead className="text-right">Default Price</TableHead>
                <TableHead className="text-right">In Stock</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item) => {
                const isEditing = editingId === item.id;
                const meta = [item.brand, item.model, item.sku, item.barcode]
                  .filter(Boolean)
                  .join(" · ");
                const isPhone =
                  item.itemType === "NEW_PHONE" || item.itemType === "USED_PHONE";
                const cloneTargetType: ItemTypeKey =
                  item.itemType === "NEW_PHONE" ? "USED_PHONE" : "NEW_PHONE";
                const cloneBaseName = item.name.replace(/\s*\(Used\)\s*$/i, "").trim();
                const cloneTargetName =
                  cloneTargetType === "USED_PHONE"
                    ? `${cloneBaseName} (Used)`
                    : cloneBaseName;
                const isAlreadyCloned =
                  isPhone &&
                  items.some(
                    (other) =>
                      other.itemType === cloneTargetType &&
                      other.name.trim().toLowerCase() === cloneTargetName.toLowerCase()
                  );
                return (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      {isEditing ? (
                        <Input
                          className="h-8 min-w-[160px]"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                        />
                      ) : (
                        item.name
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          item.itemType === "NEW_PHONE"
                            ? "info"
                            : item.itemType === "USED_PHONE"
                              ? "warning"
                              : "outline"
                        }
                      >
                        {formatEnumLabel(item.itemType)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs font-mono text-muted-foreground">
                      {isEditing ? (
                        <div className="flex gap-1.5">
                          <SearchableSelect
                            className="h-8 w-32 font-sans"
                            value={editBrand}
                            onValueChange={setEditBrand}
                            placeholder="Brand"
                            searchPlaceholder="Search or type..."
                            emptyMessage="Type to add brand."
                            allowCustom
                            options={existingBrands.map((b) => ({
                              value: b,
                              label: b,
                            }))}
                          />
                          {item.itemType === "ACCESSORY" && (
                            <Input
                              className="h-8 w-28"
                              placeholder="Barcode"
                              value={editBarcode}
                              onChange={(e) => setEditBarcode(e.target.value)}
                            />
                          )}
                        </div>
                      ) : (
                        meta || "—"
                      )}
                    </TableCell>
                    {isGstRegistered && (
                      <TableCell>
                        {isEditing ? (
                          <SearchableSelect
                            className="h-8 md:h-8 text-xs min-w-[140px]"
                            value={editTaxSlabId}
                            onValueChange={(v) => setEditTaxSlabId(v)}
                            options={[
                              {
                                value: "",
                                label: `Legacy (${(item.gstRateBps / 100).toFixed(0)}%)`,
                              },
                              ...slabs.map((s) => ({
                                value: s.id,
                                label: s.name,
                              })),
                            ]}
                            minDropdownWidth={240}
                            searchPlaceholder="Search tax slab..."
                          />
                        ) : item.taxSlab ? (
                          <span className="text-xs font-medium">{item.taxSlab.name}</span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {(item.gstRateBps / 100).toFixed(2)}%
                          </span>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      {isEditing ? (
                        <Input
                          type="number"
                          step="0.01"
                          className="h-8 w-24 ml-auto text-right"
                          placeholder="Price"
                          value={editPriceRupees}
                          onChange={(e) => setEditPriceRupees(e.target.value)}
                        />
                      ) : (
                        fmtRupees(item.defaultSalePaise)
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {item.itemType === "ACCESSORY" ? (
                        <span className={item.stockQty > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground font-normal"}>
                          {item.stockQty} pcs
                        </span>
                      ) : item.itemType === "SERVICE" ? (
                        <span className="text-muted-foreground font-normal">—</span>
                      ) : item._count.phoneUnits > 0 ? (
                        <button
                          type="button"
                          onClick={() => openStockModal(item)}
                          className="inline-flex items-center gap-1 text-primary hover:underline cursor-pointer"
                          title="View available IMEIs and rates"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{item._count.phoneUnits} units</span>
                        </button>
                      ) : (
                        <span className="text-muted-foreground font-normal">0 units</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {isEditing ? (
                        <div className="inline-flex gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={editSaving}
                            onClick={() => saveEdit(item.id)}
                            title="Save"
                          >
                            <Check className="w-4 h-4 text-emerald-600" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => setEditingId(null)}
                            title="Cancel"
                          >
                            <X className="w-4 h-4 text-muted-foreground" />
                          </Button>
                        </div>
                      ) : deletingId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <span className="text-xs text-red-600 font-medium mr-1">
                            Delete?
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={deleteSaving}
                            onClick={() => handleDelete(item.id)}
                            title="Confirm delete"
                          >
                            <Check className="w-4 h-4 text-red-600" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={deleteSaving}
                            onClick={() => setDeletingId(null)}
                            title="Cancel"
                          >
                            <X className="w-4 h-4 text-muted-foreground" />
                          </Button>
                        </div>
                      ) : cloningId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <span className="text-xs text-blue-700 font-medium mr-1">
                            {item.itemType === "NEW_PHONE"
                              ? "Clone as Used?"
                              : "Clone as New?"}
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={cloneSaving}
                            onClick={() => handleClonePhone(item)}
                            title="Confirm clone"
                          >
                            <Check className="w-4 h-4 text-emerald-600" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={cloneSaving}
                            onClick={() => setCloningId(null)}
                            title="Cancel"
                          >
                            <X className="w-4 h-4 text-muted-foreground" />
                          </Button>
                        </div>
                      ) : (
                        <div className="inline-flex gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => startEdit(item)}
                            title="Edit item"
                          >
                            <Pencil className="w-4 h-4 text-muted-foreground" />
                          </Button>
                          {isPhone && !isAlreadyCloned && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => {
                                setEditingId(null);
                                setDeletingId(null);
                                setCloningId(item.id);
                              }}
                              title={
                                item.itemType === "NEW_PHONE"
                                  ? "Clone as Used Phone"
                                  : "Clone as New Phone"
                              }
                            >
                              <Copy className="w-4 h-4 text-muted-foreground" />
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              setEditingId(null);
                              setCloningId(null);
                              setDeletingId(item.id);
                            }}
                            title="Delete item"
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {stockModalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setStockModalItem(null)}
        >
          <div
            className="w-full max-w-3xl rounded-xl border bg-background shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold">{stockModalItem.name}</h2>
                <Badge variant={stockModalItem.itemType === "USED_PHONE" ? "warning" : "info"}>
                  {formatEnumLabel(stockModalItem.itemType)}
                </Badge>
                <Badge variant="outline">
                  {stockUnitsLoading
                    ? "Loading..."
                    : `${stockUnits.length} in stock`}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/stock"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Open Stock Page →
                </Link>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setStockModalItem(null)}
                  title="Close"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <div className="max-h-[65vh] overflow-auto p-4">
              {stockUnitsError ? (
                <p className="text-sm text-destructive">{stockUnitsError}</p>
              ) : stockUnitsLoading ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  Loading available units...
                </p>
              ) : stockUnits.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  No units currently in stock.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>IMEI</TableHead>
                      <TableHead>Color</TableHead>
                      <TableHead className="text-right">Buy Cost</TableHead>
                      <TableHead className="text-right">Total Cost</TableHead>
                      <TableHead className="text-right">Sales Rate</TableHead>
                      <TableHead>Purchase Bill</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stockUnits.map((u) => {
                      const totalCostPaise = (
                        BigInt(u.purchaseCostPaise) + BigInt(u.refurbCostPaise)
                      ).toString();
                      const effectiveSale =
                        u.salePricePaise ?? stockModalItem.defaultSalePaise;
                      const isFallback =
                        !u.salePricePaise && Boolean(stockModalItem.defaultSalePaise);
                      return (
                        <TableRow key={u.id}>
                          <TableCell className="font-mono text-xs">{u.imei}</TableCell>
                          <TableCell className="text-xs">
                            {u.color || "—"}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {fmtRupees(u.purchaseCostPaise)}
                          </TableCell>
                          <TableCell className="text-right text-xs font-medium tabular-nums">
                            {fmtRupees(totalCostPaise)}
                          </TableCell>
                          <TableCell className="text-right text-xs font-semibold tabular-nums">
                            {effectiveSale ? (
                              <span>
                                {fmtRupees(effectiveSale)}
                                {isFallback && (
                                  <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                                    (default)
                                  </span>
                                )}
                              </span>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell className="text-xs font-mono">
                            {u.purchaseVoucher?.voucherNumber ? (
                              <Link
                                href={`/vouchers/${encodeURIComponent(u.purchaseVoucher.voucherNumber)}`}
                                className="text-primary hover:underline"
                              >
                                {u.purchaseVoucher.voucherNumber}
                              </Link>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[160px] truncate">
                            {u.conditionNotes || "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
