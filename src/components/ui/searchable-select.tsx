"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { CheckIcon, ChevronDownIcon, SearchIcon, XIcon } from "lucide-react";
import { cn } from "cn";
import type { VariantProps } from "class-variance-authority";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { focusAdjacentFormElement } from "@/lib/form-navigation";

export interface SearchableSelectOption {
  value: string;
  label: string;
  keywords?: string;
  disabled?: boolean;
  badge?: string;
  badgeVariant?: VariantProps<typeof badgeVariants>["variant"];
}

interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  allowCustom?: boolean;
  minDropdownWidth?: number;
  className?: string;
  id?: string;
}

export function SearchableSelect({
  options,
  value,
  onValueChange,
  placeholder = "-- Select --",
  searchPlaceholder = "Search...",
  emptyMessage = "No matching items found.",
  disabled = false,
  required = false,
  clearable,
  allowCustom = false,
  minDropdownWidth = 400,
  className,
  id,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [isMobileSheet, setIsMobileSheet] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [highlightedIndex, setHighlightedIndex] = React.useState(0);
  const [coords, setCoords] = React.useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  } | null>(null);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  const selectedOption = React.useMemo(() => {
    const found = options.find((opt) => opt.value === value);
    if (found) return found;
    if (allowCustom && value) return { value, label: value };
    return undefined;
  }, [options, value, allowCustom]);

  const filteredOptions = React.useMemo(() => {
    const trimmed = query.trim();
    const tokens = trimmed
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const matches =
      tokens.length === 0
        ? options
        : options.filter((opt) => {
            const haystack = `${opt.label} ${opt.keywords ?? ""}`.toLowerCase();
            return tokens.every((token) => haystack.includes(token));
          });

    if (
      allowCustom &&
      trimmed &&
      !options.some((opt) => opt.label.toLowerCase() === trimmed.toLowerCase() || opt.value.toLowerCase() === trimmed.toLowerCase())
    ) {
      return [
        ...matches,
        { value: trimmed, label: `Use "${trimmed}"` },
      ];
    }

    return matches;
  }, [options, query, allowCustom]);

  const visibleOptions = React.useMemo(
    () => (filteredOptions.length > 120 ? filteredOptions.slice(0, 120) : filteredOptions),
    [filteredOptions]
  );

  const updatePosition = React.useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < 240 && spaceAbove > spaceBelow;
    const maxAllowedWidth = Math.max(220, window.innerWidth - 16);
    const width = Math.min(
      Math.max(rect.width, minDropdownWidth),
      maxAllowedWidth
    );
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - width - 8)
    );

    setCoords({
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      left,
      width,
    });
  }, [minDropdownWidth]);

  React.useEffect(() => {
    if (!open) return;

    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    const handleScrollOrResize = () => updatePosition();
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open, updatePosition]);

  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  React.useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-index="${highlightedIndex}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex, open]);

  const toggleOpen = () => {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    const mobile = typeof window !== "undefined" && window.innerWidth < 768;
    setIsMobileSheet(mobile);
    if (!mobile) {
      updatePosition();
    }
    setQuery("");
    const selectedIdx = options.findIndex((opt) => opt.value === value);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
    setOpen(true);
  };

  const selectOption = (opt: SearchableSelectOption, advanceFocus = false) => {
    if (opt.disabled) return;
    onValueChange(opt.value);
    setOpen(false);
    if (advanceFocus && triggerRef.current) {
      requestAnimationFrame(() => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        if (!focusAdjacentFormElement(trigger, 1)) {
          trigger.focus();
        }
      });
    } else {
      triggerRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (filteredOptions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev + 1 < filteredOptions.length ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev - 1 >= 0 ? prev - 1 : filteredOptions.length - 1
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredOptions[highlightedIndex];
      if (target) selectOption(target, true);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
      )}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={toggleOpen}
        className={cn(
          "flex h-11 md:h-8 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1 text-left text-base text-foreground transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:hover:bg-input/50 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
          open && "border-ring ring-3 ring-ring/50",
          !selectedOption && "text-muted-foreground",
          className
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <Badge
              variant={selectedOption.badgeVariant ?? "neutral"}
              className="h-4 px-1.5 text-[10px] shrink-0"
            >
              {selectedOption.badge}
            </Badge>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {value && (clearable ?? !required) && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear selection"
              onClick={(e) => {
                e.stopPropagation();
                onValueChange("");
              }}
              className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            >
              <XIcon className="size-3.5" />
            </span>
          )}
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        </span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        isMobileSheet &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex flex-col justify-end bg-black/45 backdrop-blur-[2px] animate-in fade-in duration-150"
            onClick={() => setOpen(false)}
          >
            <div
              ref={dropdownRef}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={handleKeyDown}
              className="flex max-h-[82dvh] flex-col rounded-t-2xl bg-popover text-popover-foreground shadow-2xl animate-in slide-in-from-bottom duration-200"
            >
              <div className="flex justify-center pt-2.5 pb-1">
                <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
              </div>
              <div className="flex items-center justify-between border-b border-border px-4 py-2">
                <span className="text-sm font-semibold text-foreground truncate">
                  {placeholder}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-primary active:bg-accent"
                >
                  Close
                </button>
              </div>
              <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
                <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="h-9 w-full bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setHighlightedIndex(0);
                      searchInputRef.current?.focus();
                    }}
                    className="rounded-lg p-1.5 text-muted-foreground active:bg-accent"
                  >
                    <XIcon className="size-4" />
                  </button>
                )}
              </div>
              <div
                ref={listRef}
                role="listbox"
                className="flex-1 overflow-y-auto overscroll-contain p-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
              >
                {filteredOptions.length === 0 ? (
                  <div className="px-3 py-8 text-center text-sm text-muted-foreground">
                    {emptyMessage}
                  </div>
                ) : (
                  <>
                    {visibleOptions.map((opt, index) => {
                      const isSelected = opt.value === value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          data-index={index}
                          disabled={opt.disabled}
                          onClick={() => selectOption(opt)}
                          className={cn(
                            "flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-base transition-colors active:bg-accent",
                            isSelected && "bg-primary/10 font-medium text-primary",
                            opt.disabled && "cursor-not-allowed opacity-50"
                          )}
                        >
                          <span className="truncate">{opt.label}</span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            {opt.badge && (
                              <Badge
                                variant={opt.badgeVariant ?? "neutral"}
                                className="h-5 px-2 text-[11px]"
                              >
                                {opt.badge}
                              </Badge>
                            )}
                            {isSelected && (
                              <CheckIcon className="size-4 shrink-0 text-primary" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                    {filteredOptions.length > 120 && (
                      <div className="px-3 py-2 text-center text-xs text-muted-foreground">
                        Showing first 120 of {filteredOptions.length} — type to narrow
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {open &&
        !isMobileSheet &&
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
              zIndex: 50,
            }}
            onKeyDown={handleKeyDown}
            className="rounded-lg border border-border bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10"
          >
            <div className="flex items-center gap-2 border-b border-border px-2.5 py-2">
              <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setHighlightedIndex(0);
                    searchInputRef.current?.focus();
                  }}
                  className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  <XIcon className="size-3.5" />
                </button>
              )}
            </div>
            <div
              ref={listRef}
              role="listbox"
              className="max-h-60 overflow-y-auto p-1"
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                  {emptyMessage}
                </div>
              ) : (
                <>
                  {visibleOptions.map((opt, index) => {
                    const isSelected = opt.value === value;
                    const isHighlighted = index === highlightedIndex;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-index={index}
                        disabled={opt.disabled}
                        onMouseEnter={() => setHighlightedIndex(index)}
                        onClick={() => selectOption(opt)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                          isHighlighted && "bg-accent text-accent-foreground",
                          isSelected && "font-medium text-primary",
                          opt.disabled && "cursor-not-allowed opacity-50"
                        )}
                      >
                        <span className="truncate">{opt.label}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {opt.badge && (
                            <Badge
                              variant={opt.badgeVariant ?? "neutral"}
                              className="h-4 px-1.5 text-[10px]"
                            >
                              {opt.badge}
                            </Badge>
                          )}
                          {isSelected && (
                            <CheckIcon className="size-4 shrink-0 text-primary" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                  {filteredOptions.length > 120 && (
                    <div className="px-2.5 py-1.5 text-center text-[11px] text-muted-foreground">
                      Showing first 120 of {filteredOptions.length} — type to narrow
                    </div>
                  )}
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
