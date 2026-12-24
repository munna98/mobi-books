"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  PHONE_CATALOG_VARIANTS,
  PhoneCatalogVariant,
  findCatalogVariant,
} from "@/lib/phone-catalog";
import { BookOpen, Plus, Search, Sparkles, X } from "lucide-react";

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
        className="gap-1.5 text-indigo-700 dark:text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/10"
        onClick={() => setExpanded(true)}
      >
        <BookOpen className="w-3.5 h-3.5" />
        {buttonLabel}
      </Button>
    );
  }

  return (
    <div className="rounded-md border border-indigo-500/25 bg-indigo-500/10 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
          <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>Phone Reference Catalog ({PHONE_CATALOG_VARIANTS.length} popular models)</span>
        </div>
        {collapsible && (
          <button
            type="button"
            className="text-xs text-muted-foreground hover:text-foreground"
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
            className="h-9 bg-background"
            value={selectedKey}
            onValueChange={handleSelect}
            placeholder="Search catalog (e.g. iPhone 15 128GB, Galaxy S24, Redmi Note 14)..."
            searchPlaceholder="Type brand, model, or storage..."
            emptyMessage="No catalog model matched — type it manually."
            options={catalogOptions}
          />
        </div>

        {allowTypeToggle && (
          <div className="flex rounded-md border border-border bg-background p-0.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setItemType("NEW_PHONE")}
              className={`px-2.5 py-1 rounded ${
                itemType === "NEW_PHONE"
                  ? "bg-indigo-600 text-white font-medium"
                  : "text-muted-foreground hover:text-foreground"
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
                  : "text-muted-foreground hover:text-foreground"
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

interface PhoneCatalogIconPickerProps {
  itemType: PhoneItemType;
  existingItems?: Array<{ id: string; name: string; itemType: string }>;
  onSelect: (variant: PhoneCatalogVariant, formattedName: string) => void;
}

/**
 * Compact catalog icon button meant to sit inside the right edge of a text input.
 * Clicking it opens a searchable dropdown of PHONE_CATALOG_VARIANTS.
 */
export function PhoneCatalogIconPicker({
  itemType,
  existingItems = [],
  onSelect,
}: PhoneCatalogIconPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState<string>("ALL");
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  } | null>(null);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const updatePosition = useCallback(() => {
    const anchor = buttonRef.current?.parentElement ?? buttonRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < 260 && spaceAbove > spaceBelow;

    setCoords({
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      left: rect.left,
      width: Math.max(rect.width, 280),
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => searchRef.current?.focus());

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, updatePosition]);

  const existingSet = useMemo(
    () =>
      new Set(
        existingItems
          .filter((i) => i.itemType === itemType)
          .map((i) => i.name.trim().toLowerCase())
      ),
    [existingItems, itemType]
  );

  const brands = useMemo(() => {
    const seen = new Set<string>();
    for (const v of PHONE_CATALOG_VARIANTS) seen.add(v.brand);
    return Array.from(seen);
  }, []);

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return PHONE_CATALOG_VARIANTS.filter((v) => {
      if (brandFilter !== "ALL" && v.brand !== brandFilter) return false;
      if (tokens.length === 0) return true;
      const hay = v.keywords.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }, [query, brandFilter]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        title="Pick from Phone Catalog"
        aria-label="Pick from Phone Catalog"
        aria-expanded={open}
        onClick={() => {
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
        className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 transition-colors ${
          open
            ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
            : "text-muted-foreground hover:bg-muted hover:text-indigo-600 dark:hover:text-indigo-400"
        }`}
      >
        <BookOpen className="w-4 h-4" />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: "fixed",
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
              zIndex: 9999,
            }}
            className="rounded-md border border-border bg-popover text-popover-foreground shadow-lg"
          >
            <div className="flex items-center gap-1.5 border-b border-border px-2.5 py-2">
              <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <Input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search phone catalog (e.g. iPhone 18, S26, Redmi Note 15)..."
                className="h-7 border-0 px-0 text-sm shadow-none focus-visible:ring-0"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 overflow-x-auto border-b border-border px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => setBrandFilter("ALL")}
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  brandFilter === "ALL"
                    ? "bg-indigo-600 text-white"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                All
              </button>
              {brands.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBrandFilter((prev) => (prev === b ? "ALL" : b))}
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    brandFilter === b
                      ? "bg-indigo-600 text-white"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
            <div className="max-h-60 overflow-y-auto py-1">
              {filtered.length === 0 ? (
                <p className="px-3 py-2 text-xs text-muted-foreground">
                  No matching models in catalog.
                </p>
              ) : (
                filtered.map((v) => {
                  const formatted =
                    itemType === "USED_PHONE" ? `${v.name} (Used)` : v.name;
                  const inShop =
                    existingSet.has(formatted.toLowerCase()) ||
                    existingSet.has(v.name.toLowerCase());
                  return (
                    <button
                      key={v.key}
                      type="button"
                      onClick={() => {
                        onSelect(v, formatted);
                        setOpen(false);
                        setQuery("");
                      }}
                      className="flex w-full items-center justify-between px-3 py-1.5 text-left text-sm hover:bg-accent"
                    >
                      <span className="truncate font-medium text-popover-foreground">
                        {v.name}
                      </span>
                      <span className="ml-2 flex items-center gap-1.5 shrink-0 text-xs">
                        {inShop && (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            ✓ In Shop
                          </span>
                        )}
                        <span className="text-muted-foreground">{v.brand}</span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
