"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  PHONE_CATALOG_VARIANTS,
  PhoneCatalogVariant,
  findCatalogVariant,
} from "@/lib/phone-catalog";
import { BookOpen, Plus, Sparkles } from "lucide-react";

export type PhoneItemType = "NEW_PHONE" | "USED_PHONE";

export interface CreatedCatalogItem {
  id: string;
  name: string;
  itemType: string;
  gstRateBps: number;
  brand?: string | null;
  model?: string | null;
}

interface PhoneCatalogQuickPickProps {
  /**
   * "fill": prefills a parent form (e.g. /items) and optionally supports 1-click create.
   * "create": creates (or reuses existing) ItemMaster via POST /api/items and returns it.
   */
  mode: "fill" | "create";
  /** For "fill" mode: called when a catalog variant is picked. */
  onSelectVariant?: (variant: PhoneCatalogVariant) => void;
  /** Default / fixed itemType when creating an item. */
  defaultItemType?: PhoneItemType;
  /** Allow switching between NEW_PHONE and USED_PHONE in "create" mode. */
  allowTypeToggle?: boolean;
  /** Existing shop items, used to avoid duplicates and show "Already in shop" badge. */
  existingItems?: Array<{ id: string; name: string; itemType: string; gstRateBps?: number }>;
  /** Called after an ItemMaster is created or matched in "create" mode (or 1-click add in "fill" mode). */
  onItemCreated?: (item: CreatedCatalogItem, wasExisting: boolean) => void;
  /** Compact button-triggered toggle for inline use inside purchase lines. */
  collapsible?: boolean;
  buttonLabel?: string;
}

export function PhoneCatalogQuickPick({
  mode,
  onSelectVariant,
  defaultItemType = "NEW_PHONE",
  allowTypeToggle = false,
  existingItems = [],
  onItemCreated,
  collapsible = false,
  buttonLabel = "Quick Add from Phone Catalog",
}: PhoneCatalogQuickPickProps) {
  const [expanded, setExpanded] = useState(!collapsible);
  const [selectedKey, setSelectedKey] = useState("");
  const [itemType, setItemType] = useState<PhoneItemType>(defaultItemType);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveType = allowTypeToggle ? itemType : defaultItemType;

  const catalogOptions = useMemo(() => {
    const existingSet = new Set(
      existingItems
        .filter((i) => i.itemType === effectiveType)
        .map((i) => i.name.trim().toLowerCase())
    );

    return PHONE_CATALOG_VARIANTS.map((v) => {
      const targetName =
        effectiveType === "USED_PHONE" ? `${v.name} (Used)` : v.name;
      const inShop =
        existingSet.has(targetName.toLowerCase()) ||
        existingSet.has(v.name.toLowerCase());
      return {
        value: v.key,
        label: inShop ? `${v.name} ✓ In Shop` : v.name,
        keywords: `${v.keywords} ${inShop ? "in shop" : ""}`,
      };
    });
  }, [existingItems, effectiveType]);

  const selectedVariant = selectedKey ? findCatalogVariant(selectedKey) : undefined;

  function handleSelect(key: string) {
    setSelectedKey(key);
    setError(null);
    const variant = findCatalogVariant(key);
    if (variant && mode === "fill" && onSelectVariant) {
      onSelectVariant(variant);
    }
  }

  async function handleCreateFromCatalog() {
    if (!selectedVariant) return;
    setError(null);

    const targetName =
      effectiveType === "USED_PHONE"
        ? `${selectedVariant.name} (Used)`
        : selectedVariant.name;

    const existing = existingItems.find(
      (i) =>
        i.itemType === effectiveType &&
        (i.name.trim().toLowerCase() === targetName.toLowerCase() ||
          i.name.trim().toLowerCase() === selectedVariant.name.toLowerCase())
    );

    if (existing) {
      onItemCreated?.(
        {
          id: existing.id,
          name: existing.name,
          itemType: existing.itemType,
          gstRateBps: existing.gstRateBps ?? (effectiveType === "USED_PHONE" ? 0 : 1800),
        },
        true
      );
      setSelectedKey("");
      if (collapsible) setExpanded(false);
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: targetName,
          itemType: effectiveType,
          brand: selectedVariant.brand,
          model: selectedVariant.modelCode || selectedVariant.model,
          hsnSacCode: "8517",
          gstRatePercent: effectiveType === "USED_PHONE" ? 0 : 18,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add model from catalog");
        return;
      }
      onItemCreated?.(data.item, false);
      setSelectedKey("");
      if (collapsible) setExpanded(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setCreating(false);
    }
  }

  if (collapsible && !expanded) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5 text-indigo-700 border-indigo-200 hover:bg-indigo-50"
        onClick={() => setExpanded(true)}
      >
        <BookOpen className="w-3.5 h-3.5" />
        {buttonLabel}
      </Button>
    );
  }

  return (
    <div className="rounded-md border border-indigo-200 bg-indigo-50/60 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
          <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
          <span>Phone Reference Catalog ({PHONE_CATALOG_VARIANTS.length} popular models)</span>
        </div>
        {collapsible && (
          <button
            type="button"
            className="text-xs text-slate-500 hover:text-slate-800"
            onClick={() => {
              setExpanded(false);
              setError(null);
            }}
          >
            Close
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        <div className="flex-1 min-w-0">
          <SearchableSelect
            className="h-9 bg-white"
            value={selectedKey}
            onValueChange={handleSelect}
            placeholder="Search catalog (e.g. iPhone 15 128GB, Galaxy S24, Redmi Note 14)..."
            searchPlaceholder="Type brand, model, or storage..."
            emptyMessage="No catalog model matched — type it manually."
            options={catalogOptions}
          />
        </div>

        {allowTypeToggle && (
          <div className="flex rounded-md border bg-white p-0.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setItemType("NEW_PHONE")}
              className={`px-2.5 py-1 rounded ${
                itemType === "NEW_PHONE"
                  ? "bg-indigo-600 text-white font-medium"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              New (18%)
            </button>
            <button
              type="button"
              onClick={() => setItemType("USED_PHONE")}
              className={`px-2.5 py-1 rounded ${
                itemType === "USED_PHONE"
                  ? "bg-indigo-600 text-white font-medium"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Used (0%)
            </button>
          </div>
        )}

        {onItemCreated && (
          <Button
            type="button"
            size="sm"
            disabled={!selectedVariant || creating}
            onClick={handleCreateFromCatalog}
            className="gap-1 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {creating
              ? "Adding..."
              : mode === "create"
              ? "Add & Select"
              : "1-Click Add"}
          </Button>
        )}
      </div>

      {mode === "fill" && (
        <p className="text-[11px] text-indigo-800/80">
          Pick a model to prefill the form below (add color/price if needed), or click{" "}
          <strong>1-Click Add</strong> to save it straight to your shop items.
        </p>
      )}

      {error && <p className="text-xs text-red-700 font-medium">{error}</p>}
    </div>
  );
}
