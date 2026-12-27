"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneCatalogIconPicker } from "@/components/PhoneCatalogQuickPick";
import {
  CheckCircle2,
  Headphones,
  PackagePlus,
  RefreshCw,
  Smartphone,
  X,
} from "lucide-react";

export type QuickItemType = "NEW_PHONE" | "USED_PHONE" | "ACCESSORY";

export interface QuickCreatedItem {
  id: string;
  name: string;
  itemType: string;
  gstRateBps: number;
  brand?: string | null;
  model?: string | null;
}

interface TaxSlabOption {
  id: string;
  code: string;
  name: string;
  scheme: "NORMAL" | "MARGIN_SCHEME" | "EXEMPT";
  rateBps: number;
}

interface QuickCreateItemModalProps {
  allowedTypes?: QuickItemType[];
  defaultItemType?: QuickItemType;
  existingItems?: Array<{
    id: string;
    name: string;
    itemType: string;
    gstRateBps?: number;
  }>;
  buttonLabel?: string;
  isGstRegistered?: boolean;
  onCreated: (item: QuickCreatedItem, wasExisting?: boolean) => void;
}

const TYPE_META: Record<
  QuickItemType,
  {
    label: string;
    nameLabel: string;
    namePlaceholder: string;
    defaultHsn: string;
    defaultGstPercent: string;
    Icon: typeof Smartphone;
  }
> = {
  NEW_PHONE: {
    label: "New Phone",
    nameLabel: "Model / Variant Name *",
    namePlaceholder: "e.g. iPhone 15 128GB",
    defaultHsn: "8517",
    defaultGstPercent: "18",
    Icon: Smartphone,
  },
  USED_PHONE: {
    label: "Used Phone",
    nameLabel: "Model / Variant Name *",
    namePlaceholder: "e.g. iPhone 13 128GB (Used)",
    defaultHsn: "8517",
    defaultGstPercent: "0",
    Icon: RefreshCw,
  },
  ACCESSORY: {
    label: "Accessory",
    nameLabel: "Accessory Name *",
    namePlaceholder: "e.g. Apple 20W USB-C Adapter",
    defaultHsn: "8504",
    defaultGstPercent: "18",
    Icon: Headphones,
  },
};

function pickDefaultSlabId(slabs: TaxSlabOption[], itemType: QuickItemType): string {
  if (itemType === "USED_PHONE") {
    return slabs.find((s) => s.code === "GST_0")?.id ?? slabs[0]?.id ?? "";
  }
  return (
    slabs.find((s) => s.code === "GST_18")?.id ??
    slabs.find((s) => s.scheme === "NORMAL")?.id ??
    slabs[0]?.id ??
    ""
  );
}

export function QuickCreateItemModal({
  allowedTypes = ["NEW_PHONE", "USED_PHONE", "ACCESSORY"],
  defaultItemType,
  existingItems = [],
  buttonLabel = "New Master Product",
  isGstRegistered = true,
  onCreated,
}: QuickCreateItemModalProps) {
  const initialType: QuickItemType | "" =
    defaultItemType ?? (allowedTypes.length === 1 ? allowedTypes[0] : "");

  const [open, setOpen] = useState(false);
  const [itemType, setItemType] = useState<QuickItemType | "">(initialType);
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [hsnSacCode, setHsnSacCode] = useState(
    initialType ? TYPE_META[initialType].defaultHsn : ""
  );
  const [slabs, setSlabs] = useState<TaxSlabOption[]>([]);
  const [taxSlabId, setTaxSlabId] = useState("");
  const [gstRatePercent, setGstRatePercent] = useState(
    initialType ? TYPE_META[initialType].defaultGstPercent : "18"
  );
  const [defaultSaleRupees, setDefaultSaleRupees] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || slabs.length > 0) return;
    fetch("/api/tax-slabs")
      .then((r) => r.json())
      .then((data) => {
        const list: TaxSlabOption[] = data.slabs ?? [];
        if (list.length > 0) {
          setSlabs(list);
          if (itemType) {
            setTaxSlabId((prev) => prev || pickDefaultSlabId(list, itemType));
          }
        }
      })
      .catch(() => {
        // Fallback to gstRatePercent select if tax slabs fail to load
      });
  }, [open, slabs.length, itemType]);

  const isPhoneType = itemType === "NEW_PHONE" || itemType === "USED_PHONE";

  const matchingExisting = useMemo(() => {
    const trimmed = name.trim().toLowerCase();
    if (!trimmed) return undefined;
    return existingItems.find(
      (i) =>
        i.itemType === itemType && i.name.trim().toLowerCase() === trimmed
    );
  }, [existingItems, itemType, name]);

  function handleTypeChange(nextType: QuickItemType) {
    setItemType(nextType);
    setHsnSacCode(TYPE_META[nextType].defaultHsn);
    setGstRatePercent(TYPE_META[nextType].defaultGstPercent);
    if (slabs.length > 0) {
      setTaxSlabId(pickDefaultSlabId(slabs, nextType));
    }
    setError(null);
  }

  function resetForm() {
    setItemType(initialType);
    setName("");
    setBrand("");
    setModel("");
    setSku("");
    setBarcode("");
    setHsnSacCode(initialType ? TYPE_META[initialType].defaultHsn : "");
    setGstRatePercent(
      initialType ? TYPE_META[initialType].defaultGstPercent : "18"
    );
    setTaxSlabId(
      initialType && slabs.length > 0
        ? pickDefaultSlabId(slabs, initialType)
        : ""
    );
    setDefaultSaleRupees("");
    setError(null);
  }

  function handleUseExisting() {
    if (!matchingExisting || !itemType) return;
    onCreated(
      {
        id: matchingExisting.id,
        name: matchingExisting.name,
        itemType: matchingExisting.itemType,
        gstRateBps:
          matchingExisting.gstRateBps ?? (itemType === "USED_PHONE" ? 0 : 1800),
      },
      true
    );
    resetForm();
    setOpen(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!itemType) {
      setError("Please select a product type.");
      return;
    }
    if (!name.trim()) {
      setError("Product name is required.");
      return;
    }

    if (matchingExisting) {
      handleUseExisting();
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          itemType,
          brand: brand.trim() || undefined,
          model: isPhoneType ? model.trim() || undefined : undefined,
          sku: itemType === "ACCESSORY" ? sku.trim() || undefined : undefined,
          barcode: itemType === "ACCESSORY" ? barcode.trim() || undefined : undefined,
          hsnSacCode: hsnSacCode.trim() || undefined,
          taxSlabId: taxSlabId || undefined,
          gstRatePercent: taxSlabId ? undefined : Number(gstRatePercent),
          defaultSaleRupees: defaultSaleRupees.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create product");
        return;
      }
      onCreated(data.item, false);
      resetForm();
      setOpen(false);
    } catch {
      setError("Network error while creating product.");
    } finally {
      setSaving(false);
    }
  }

  const meta = itemType ? TYPE_META[itemType] : null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <PackagePlus className="w-4 h-4" />
        {buttonLabel}
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => !saving && setOpen(false)}
          >
            <div
              className="w-full max-w-lg rounded-xl bg-card text-card-foreground border border-border p-5 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">
                  New Master Product
                </h2>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setOpen(false)}
                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {error && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                  {error}
                </div>
              )}

              <div className="space-y-3.5">
                {allowedTypes.length > 1 && (
                  <div
                    className="grid w-full grid-cols-3 gap-2"
                    role="group"
                    aria-label="Product type"
                  >
                    {allowedTypes.map((typeKey) => {
                      const { label, Icon } = TYPE_META[typeKey];
                      const selected = itemType === typeKey;
                      return (
                        <button
                          key={typeKey}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => handleTypeChange(typeKey)}
                          className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border px-2 py-2.5 text-xs font-medium transition-colors ${
                            selected
                              ? "border-primary bg-card text-foreground shadow-sm"
                              : "border-transparent bg-muted text-muted-foreground hover:bg-muted/80"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="whitespace-nowrap">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {!itemType || !meta ? (
                  <div className="rounded-lg border border-dashed border-border bg-muted/50 px-4 py-6 text-center text-sm text-muted-foreground">
                    Select a product type above to continue.
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-3.5">

                <div>
                  <Label className="text-xs">{meta.nameLabel}</Label>
                  <div className="relative">
                    <Input
                      autoFocus
                      className={isPhoneType ? "h-9 pr-9" : "h-9"}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={meta.namePlaceholder}
                      required
                    />
                    {isPhoneType && (
                      <PhoneCatalogIconPicker
                        itemType={itemType}
                        existingItems={existingItems}
                        onSelect={(variant, formattedName) => {
                          setName(formattedName);
                          setBrand(variant.brand);
                          setModel(variant.modelCode || variant.model);
                          setHsnSacCode("8517");
                          setError(null);
                        }}
                      />
                    )}
                  </div>
                  {matchingExisting && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        Already exists in shop items.
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs bg-background"
                        onClick={handleUseExisting}
                      >
                        Use Existing
                      </Button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Brand (optional)</Label>
                    <Input
                      className="h-9"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      placeholder={
                        itemType === "ACCESSORY" ? "e.g. Apple, boAt" : "e.g. Apple, Samsung"
                      }
                    />
                  </div>
                  {itemType === "ACCESSORY" ? (
                    <div>
                      <Label className="text-xs">SKU (optional)</Label>
                      <Input
                        className="h-9"
                        value={sku}
                        onChange={(e) => setSku(e.target.value)}
                        placeholder="e.g. ACC-20W-USB"
                      />
                    </div>
                  ) : (
                    <div>
                      <Label className="text-xs">Model (optional)</Label>
                      <Input
                        className="h-9"
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                        placeholder="e.g. iPhone 15"
                      />
                    </div>
                  )}
                </div>

                {itemType === "ACCESSORY" && (
                  <div>
                    <Label className="text-xs">Barcode (optional)</Label>
                    <Input
                      className="h-9 font-mono"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      placeholder="Scan or enter barcode"
                    />
                  </div>
                )}

                <div className={isGstRegistered ? "grid grid-cols-3 gap-3" : "grid grid-cols-1 gap-3"}>
                  {isGstRegistered && (
                    <>
                      <div>
                        <Label className="text-xs">HSN Code</Label>
                        <Input
                          className="h-9 font-mono"
                          value={hsnSacCode}
                          onChange={(e) => setHsnSacCode(e.target.value)}
                          placeholder={meta.defaultHsn}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Tax Slab</Label>
                        {slabs.length > 0 ? (
                          <select
                            className="w-full h-9 rounded-md border border-input bg-background text-foreground px-2 text-xs"
                            value={taxSlabId}
                            onChange={(e) => setTaxSlabId(e.target.value)}
                          >
                            {slabs.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({(s.rateBps / 100).toFixed(0)}%)
                              </option>
                            ))}
                          </select>
                        ) : (
                          <select
                            className="w-full h-9 rounded-md border border-input bg-background text-foreground px-2 text-xs"
                            value={gstRatePercent}
                            onChange={(e) => setGstRatePercent(e.target.value)}
                          >
                            <option value="0">0% GST</option>
                            <option value="5">5% GST</option>
                            <option value="12">12% GST</option>
                            <option value="18">18% GST</option>
                            <option value="28">28% GST</option>
                          </select>
                        )}
                      </div>
                    </>
                  )}
                  <div>
                    <Label className="text-xs">Sale Price (₹)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      className="h-9"
                      value={defaultSaleRupees}
                      onChange={(e) => setDefaultSaleRupees(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving
                      ? "Saving..."
                      : matchingExisting
                      ? "Use Existing Product"
                      : `Save ${meta.label}`}
                  </Button>
                </div>
              </form>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
