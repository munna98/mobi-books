"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PackagePlus, X } from "lucide-react";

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
  buttonLabel?: string;
  onCreated: (item: QuickCreatedItem) => void;
}

const TYPE_META: Record<
  QuickItemType,
  {
    label: string;
    nameLabel: string;
    namePlaceholder: string;
    defaultHsn: string;
    defaultGstPercent: string;
  }
> = {
  NEW_PHONE: {
    label: "New Phone",
    nameLabel: "Model / Variant Name *",
    namePlaceholder: "e.g. iPhone 15 128GB Black",
    defaultHsn: "8517",
    defaultGstPercent: "18",
  },
  USED_PHONE: {
    label: "Used Phone",
    nameLabel: "Model / Variant Name *",
    namePlaceholder: "e.g. iPhone 13 128GB (Used)",
    defaultHsn: "8517",
    defaultGstPercent: "0",
  },
  ACCESSORY: {
    label: "Accessory",
    nameLabel: "Accessory Name *",
    namePlaceholder: "e.g. Apple 20W USB-C Adapter",
    defaultHsn: "8504",
    defaultGstPercent: "18",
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
  buttonLabel = "New Custom Item",
  onCreated,
}: QuickCreateItemModalProps) {
  const initialType = defaultItemType ?? allowedTypes[0] ?? "NEW_PHONE";

  const [open, setOpen] = useState(false);
  const [itemType, setItemType] = useState<QuickItemType>(initialType);
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [hsnSacCode, setHsnSacCode] = useState(TYPE_META[initialType].defaultHsn);
  const [slabs, setSlabs] = useState<TaxSlabOption[]>([]);
  const [taxSlabId, setTaxSlabId] = useState("");
  const [gstRatePercent, setGstRatePercent] = useState(
    TYPE_META[initialType].defaultGstPercent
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
          setTaxSlabId((prev) => prev || pickDefaultSlabId(list, itemType));
        }
      })
      .catch(() => {
        // Fallback to gstRatePercent select if tax slabs fail to load
      });
  }, [open, slabs.length, itemType]);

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
    setHsnSacCode(TYPE_META[initialType].defaultHsn);
    setGstRatePercent(TYPE_META[initialType].defaultGstPercent);
    if (slabs.length > 0) {
      setTaxSlabId(pickDefaultSlabId(slabs, initialType));
    }
    setDefaultSaleRupees("");
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!name.trim()) {
      setError("Item name is required.");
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
          model: itemType !== "ACCESSORY" ? model.trim() || undefined : undefined,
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
        setError(data.error || "Failed to create item");
        return;
      }
      onCreated(data.item);
      resetForm();
      setOpen(false);
    } catch {
      setError("Network error while creating item.");
    } finally {
      setSaving(false);
    }
  }

  const meta = TYPE_META[itemType];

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
              className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl ring-1 ring-black/10 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Add Custom Item
                </h2>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                {allowedTypes.length > 1 && (
                  <div>
                    <Label className="text-xs">Item Type</Label>
                    <div className="mt-1 grid grid-cols-3 gap-1.5">
                      {allowedTypes.map((typeKey) => (
                        <button
                          key={typeKey}
                          type="button"
                          onClick={() => handleTypeChange(typeKey)}
                          className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            itemType === typeKey
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {TYPE_META[typeKey].label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <Label className="text-xs">{meta.nameLabel}</Label>
                  <Input
                    autoFocus
                    className="h-9"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={meta.namePlaceholder}
                    required
                  />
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

                <div className="grid grid-cols-3 gap-3">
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
                        className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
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
                        className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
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
                    {saving ? "Saving..." : `Save ${meta.label}`}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
