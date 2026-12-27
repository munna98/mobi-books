"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { VoucherNav } from "@/components/VoucherNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Plus, Search, Trash2, CheckCircle2 } from "lucide-react";
import { CameraImeiScanner } from "@/components/CameraImeiScanner";
import { QuickCreatePartyModal } from "@/components/QuickCreatePartyModal";
import { toast } from "@/components/ui/toaster";
import {
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  resolvePaymentAccountId,
} from "@/lib/payment-methods";

interface Item {
  id: string;
  name: string;
  itemType: string;
  gstRateBps: number;
  defaultSalePaise: string | null;
}

interface InStockPhone {
  id: string;
  imei: string;
  color: string | null;
  itemMasterId: string;
  itemType: string;
  purchaseCostPaise: string;
  refurbCostPaise: string;
  salePricePaise?: string | null;
  itemMaster: { name: string; defaultSalePaise: string | null };
}

interface Party {
  id: string;
  name: string;
  partyType: string;
  stateCode: string;
}

interface Account {
  id: string;
  code: string;
  name: string;
  subGroup: string;
}

interface SaleLineForm {
  itemMasterId: string;
  imei: string;
  quantity: string;
  unitPriceRupees: string;
}

const ITEM_TYPE_LABELS: Record<string, string> = {
  NEW_PHONE: "New Phone",
  USED_PHONE: "Used Phone",
  ACCESSORY: "Accessory",
  SERVICE: "Service",
};

const CATEGORY_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "NEW_PHONE", label: "New" },
  { id: "USED_PHONE", label: "Used" },
  { id: "ACCESSORY", label: "Accessory" },
  { id: "SERVICE", label: "Service" },
] as const;

export interface NewSaleInitialData {
  items: Item[];
  inStockPhones?: InStockPhone[];
  customers: Party[];
  financeCos: Party[];
  cashBankAccounts: Account[];
  isGstRegistered: boolean;
}

export function NewSaleClient({ initialData }: { initialData?: NewSaleInitialData }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editParam = searchParams.get("edit");
  const wasEditingRef = useRef(false);
  const editedSoldPhoneIdsRef = useRef<Set<string>>(new Set());
  const [editingVoucherNumber, setEditingVoucherNumber] = useState<string | null>(null);
  const [voucherDate, setVoucherDate] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [items, setItems] = useState<Item[]>(initialData?.items ?? []);
  const [inStockPhones, setInStockPhones] = useState<InStockPhone[]>(
    initialData?.inStockPhones ?? []
  );
  const [inStockPhonesLoading, setInStockPhonesLoading] = useState<boolean>(
    !initialData?.inStockPhones
  );
  const [customers, setCustomers] = useState<Party[]>(initialData?.customers ?? []);
  const [financeCos, setFinanceCos] = useState<Party[]>(initialData?.financeCos ?? []);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>(
    initialData?.cashBankAccounts ?? []
  );

  const [imeiQuery, setImeiQuery] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [lines, setLines] = useState<SaleLineForm[]>([
    { itemMasterId: "", imei: "", quantity: "1", unitPriceRupees: "" },
  ]);

  // Payment legs
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [cashRupees, setCashRupees] = useState("");
  const [creditRupees, setCreditRupees] = useState("");

  // Exchange
  const [hasExchange, setHasExchange] = useState(false);
  const [exItemMasterId, setExItemMasterId] = useState(
    () => initialData?.items.find((i) => i.itemType === "USED_PHONE")?.id ?? ""
  );
  const [exImei, setExImei] = useState("");
  const [exColor, setExColor] = useState("");
  const [exValuationRupees, setExValuationRupees] = useState("");

  // EMI
  const [hasEmi, setHasEmi] = useState(false);
  const [emiFinanceCoId, setEmiFinanceCoId] = useState("");
  const [emiRupees, setEmiRupees] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastPostedNumber, setLastPostedNumber] = useState<string | null>(null);
  const [isGstRegistered, setIsGstRegistered] = useState(
    initialData?.isGstRegistered ?? true
  );

  async function refreshInStockPhones() {
    setInStockPhonesLoading(true);
    try {
      const uData = await fetch("/api/stock/imeis?status=IN_STOCK&compact=1").then((r) =>
        r.json()
      );
      const fresh: InStockPhone[] = uData.units ?? [];
      setInStockPhones((prev) => {
        const keepIds = editedSoldPhoneIdsRef.current;
        if (keepIds.size === 0) return fresh;
        const freshIds = new Set(fresh.map((u) => u.id));
        const extra = prev.filter((u) => keepIds.has(u.id) && !freshIds.has(u.id));
        return extra.length > 0 ? [...extra, ...fresh] : fresh;
      });
    } catch {
      // keep existing list on transient network error
    } finally {
      setInStockPhonesLoading(false);
    }
  }

  async function loadAll() {
    const [iData, uData, pData, aData, tData] = await Promise.all([
      fetch("/api/items").then((r) => r.json()),
      fetch("/api/stock/imeis?status=IN_STOCK&compact=1").then((r) => r.json()),
      fetch("/api/parties").then((r) => r.json()),
      fetch("/api/accounts").then((r) => r.json()),
      fetch("/api/tenant/settings").then((r) => r.json()),
    ]);
    setIsGstRegistered(Boolean(tData.tenant?.isGstRegistered ?? tData.tenant?.gstin));
    const allItems: Item[] = iData.items ?? [];
    setItems(allItems);
    const firstUsed = allItems.find((i) => i.itemType === "USED_PHONE");
    if (firstUsed) setExItemMasterId(firstUsed.id);

    setInStockPhones(uData.units ?? []);
    setInStockPhonesLoading(false);

    const allParties: Party[] = pData.parties ?? [];
    setCustomers(
      allParties.filter(
        (p) => p.partyType === "CUSTOMER" || p.partyType === "CUSTOMER_SUPPLIER"
      )
    );
    setFinanceCos(allParties.filter((p) => p.partyType === "FINANCE_COMPANY"));

    const cb = (aData.accounts ?? []).filter(
      (a: Account) => a.subGroup === "CASH" || a.subGroup === "BANK"
    );
    setCashBankAccounts(cb);
  }

  function resetToNewSale(availableItems: Item[] = items) {
    editedSoldPhoneIdsRef.current.clear();
    setEditingVoucherNumber(null);
    setVoucherDate(new Date().toISOString().slice(0, 10));
    setCategoryFilter("ALL");
    setImeiQuery("");
    setCustomerId("");
    setLines([{ itemMasterId: "", imei: "", quantity: "1", unitPriceRupees: "" }]);
    setPaymentMethod("CASH");
    setCashRupees("");
    setCreditRupees("");
    setHasExchange(false);
    const firstUsed = availableItems.find((i) => i.itemType === "USED_PHONE");
    setExItemMasterId(firstUsed?.id ?? "");
    setExImei("");
    setExColor("");
    setExValuationRupees("");
    setHasEmi(false);
    setEmiFinanceCoId("");
    setEmiRupees("");
    setError(null);
    setSuccessMsg(null);
  }

  useEffect(() => {
    const wasEditing = wasEditingRef.current;
    wasEditingRef.current = Boolean(editParam);

    async function init() {
      if (!editParam) {
        if (wasEditing) {
          resetToNewSale();
        } else {
          setVoucherDate(new Date().toISOString().slice(0, 10));
        }
      }
      let cbAccounts = initialData?.cashBankAccounts ?? [];
      if (!initialData && items.length === 0) {
        await loadAll();
      } else if (initialData && !initialData.inStockPhones) {
        void refreshInStockPhones();
      }
      if (!editParam) return;

      const res = await fetch(`/api/vouchers/${encodeURIComponent(editParam)}`);
      const data = await res.json();
      if (!res.ok || !data.voucher) {
        setError(data.error || "Failed to load sale for editing.");
        return;
      }
      const v = data.voucher;
      if (v.voucherType !== "SALES") {
        setError(`Voucher ${v.voucherNumber} is not a Sales voucher.`);
        return;
      }
      if (v.taxPostedAt) {
        setError(`Voucher ${v.voucherNumber} is already posted for tax and cannot be edited.`);
        return;
      }

      setEditingVoucherNumber(v.voucherNumber);
      setVoucherDate(v.voucherDate.slice(0, 10));

      // Merge soldPhones from this voucher into inStockPhones so their IMEIs remain selectable
      editedSoldPhoneIdsRef.current = new Set(
        Array.isArray(v.soldPhones)
          ? v.soldPhones.map((sp: { id: string }) => sp.id)
          : []
      );
      if (Array.isArray(v.soldPhones) && v.soldPhones.length > 0) {
        setInStockPhones((prev) => {
          const existingIds = new Set(prev.map((u) => u.id));
          const extra: InStockPhone[] = v.soldPhones
            .filter((sp: { id: string }) => !existingIds.has(sp.id))
            .map((sp: {
              id: string;
              imei: string;
              color: string | null;
              itemMasterId: string;
              itemType: string;
              purchaseCostPaise: string;
              refurbCostPaise: string;
              salePricePaise?: string | null;
              itemMaster: { name: string; defaultSalePaise?: string | null };
            }) => ({
              id: sp.id,
              imei: sp.imei,
              color: sp.color,
              itemMasterId: sp.itemMasterId,
              itemType: sp.itemType,
              purchaseCostPaise: sp.purchaseCostPaise ?? "0",
              refurbCostPaise: sp.refurbCostPaise ?? "0",
              salePricePaise: sp.salePricePaise ?? null,
              itemMaster: {
                name: sp.itemMaster.name,
                defaultSalePaise: sp.itemMaster.defaultSalePaise ?? null,
              },
            }));
          return [...extra, ...prev];
        });
      }

      if (Array.isArray(v.saleLines) && v.saleLines.length > 0) {
        setLines(
          v.saleLines.map((sl: {
            itemMaster: { id: string };
            imei: string | null;
            quantity: number;
            unitPricePaise: string;
          }) => ({
            itemMasterId: sl.itemMaster.id,
            imei: sl.imei ?? "",
            quantity: String(sl.quantity),
            unitPriceRupees: (Number(sl.unitPricePaise) / 100).toFixed(2),
          }))
        );
      }

      // Customer vs FinanceCo
      const finCoId = v.emiRecord?.financeCompany?.id ?? null;
      if (v.party?.id && v.party.id !== finCoId) {
        setCustomerId(v.party.id);
      } else {
        setCustomerId("");
      }

      // Payment legs from ledgerEntries
      if (cbAccounts.length === 0) {
        const aRes = await fetch("/api/accounts").then((r) => r.json());
        cbAccounts = (aRes.accounts ?? []).filter(
          (a: Account) => a.subGroup === "CASH" || a.subGroup === "BANK"
        );
      }
      const cbIds = new Set(cbAccounts.map((a) => a.id));
      let cashBankPaise = 0n;
      let creditPaise = 0n;
      for (const le of v.ledgerEntries ?? []) {
        const d = BigInt(le.debitPaise);
        if (d <= 0n) continue;
        if (cbIds.has(le.account.id)) {
          cashBankPaise += d;
        } else if (le.party?.id && le.party.id !== finCoId && le.account.code !== "1102") {
          creditPaise += d;
        }
      }
      if (
        v.referenceNo === "UPI" ||
        v.referenceNo === "CARD" ||
        v.referenceNo === "BANK" ||
        v.referenceNo === "CASH"
      ) {
        setPaymentMethod(v.referenceNo as PaymentMethod);
      } else {
        setPaymentMethod("CASH");
      }
      setCashRupees(cashBankPaise > 0n ? (Number(cashBankPaise) / 100).toFixed(2) : "");
      setCreditRupees(creditPaise > 0n ? (Number(creditPaise) / 100).toFixed(2) : "");

      if (Array.isArray(v.exchangeTradeIns) && v.exchangeTradeIns.length > 0) {
        const ex = v.exchangeTradeIns[0];
        setHasExchange(true);
        setExItemMasterId(ex.itemMasterId);
        setExImei(ex.imei);
        setExValuationRupees((Number(ex.valuationPaise) / 100).toFixed(2));
      } else {
        setHasExchange(false);
      }

      if (v.emiRecord) {
        setHasEmi(true);
        setEmiFinanceCoId(v.emiRecord.financeCompany.id);
        setEmiRupees((Number(v.emiRecord.principalPaise) / 100).toFixed(2));
      } else {
        setHasEmi(false);
      }
    }

    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editParam]);

  const itemById = new Map(items.map((i) => [i.id, i]));
  const selectedLineItems = lines
    .map((l) => itemById.get(l.itemMasterId))
    .filter((i): i is Item => Boolean(i));

  const hasUsedPhone = selectedLineItems.some((i) => i.itemType === "USED_PHONE");
  const hasNonUsedItem = selectedLineItems.some((i) => i.itemType !== "USED_PHONE");

  const invoiceType: "NORMAL_GST" | "MARGIN_SCHEME" | "SERVICE" = hasUsedPhone
    ? "MARGIN_SCHEME"
    : selectedLineItems.length > 0 &&
        selectedLineItems.every((i) => i.itemType === "SERVICE")
      ? "SERVICE"
      : "NORMAL_GST";

  const filteredItems = items.filter(
    (i) => categoryFilter === "ALL" || i.itemType === categoryFilter
  );

  const usedItems = items.filter((i) => i.itemType === "USED_PHONE");

  const invoiceTotal = lines.reduce(
    (s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitPriceRupees) || 0),
    0
  );
  const settledTotal =
    (Number(cashRupees) || 0) +
    (Number(creditRupees) || 0) +
    (hasExchange ? Number(exValuationRupees) || 0 : 0) +
    (hasEmi ? Number(emiRupees) || 0 : 0);
  const remaining = invoiceTotal - settledTotal;

  function handleQuickAddImei(unit: InStockPhone) {
    setError(null);
    const isUnitUsed = unit.itemType === "USED_PHONE";
    if (isUnitUsed && hasNonUsedItem) {
      setError(
        "Used phones (Margin Scheme) must be billed separately from new phones, accessories, or services."
      );
      return;
    }
    if (!isUnitUsed && hasUsedPhone) {
      setError(
        "New phones cannot be mixed on a Used Phone (Margin Scheme) bill. Save or clear this bill first."
      );
      return;
    }
    const effectiveSalePaise = unit.salePricePaise ?? unit.itemMaster.defaultSalePaise;
    const price = effectiveSalePaise
      ? (Number(effectiveSalePaise) / 100).toFixed(2)
      : "";
    setLines((prev) => {
      const emptyIdx = prev.findIndex((l) => !l.itemMasterId && !l.imei);
      const newLine = {
        itemMasterId: unit.itemMasterId,
        imei: unit.imei,
        quantity: "1",
        unitPriceRupees: price,
      };
      if (emptyIdx >= 0) {
        return prev.map((l, i) => (i === emptyIdx ? newLine : l));
      }
      if (prev.some((l) => l.imei === unit.imei)) return prev;
      return [...prev, newLine];
    });
    setImeiQuery("");
  }

  const matchingQuickPhones =
    imeiQuery.trim().length >= 3
      ? inStockPhones
          .filter((u) => u.imei.toLowerCase().includes(imeiQuery.trim().toLowerCase()))
          .slice(0, 5)
      : [];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const resolvedAccountId = resolvePaymentAccountId(
        cashBankAccounts,
        paymentMethod
      );
      const url = editingVoucherNumber
        ? `/api/sales/${encodeURIComponent(editingVoucherNumber)}`
        : "/api/sales";
      const res = await fetch(url, {
        method: editingVoucherNumber ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceType,
          voucherDate,
          customerId: customerId || undefined,
          referenceNo: paymentMethod !== "CASH" ? paymentMethod : undefined,
          lines: lines.map((l) => ({ ...l, priceIncludesGst: true })),
          cashBankPayments:
            Number(cashRupees) > 0
              ? [{ accountId: resolvedAccountId, amountRupees: cashRupees }]
              : [],
          creditCustomerRupees: creditRupees || "0",
          exchange: hasExchange
            ? {
                itemMasterId: exItemMasterId,
                imei: exImei,
                color: exColor || undefined,
                valuationRupees: exValuationRupees,
              }
            : undefined,
          emi: hasEmi
            ? {
                financeCompanyId: emiFinanceCoId,
                amountRupees: emiRupees,
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Failed to save sale";
        setError(msg);
        toast.error("Sale failed", msg);
      } else if (editingVoucherNumber) {
        toast.success(`Updated ${data.voucher.voucherNumber}`, "Stock & ledger re-posted.");
        router.push(`/vouchers/${encodeURIComponent(data.voucher.voucherNumber)}`);
      } else {
        const soldImeis = new Set(
          lines.map((l) => l.imei.trim()).filter(Boolean)
        );
        const hadExchange = hasExchange;
        setLastPostedNumber(data.voucher.voucherNumber);
        setSuccessMsg(`Bill ${data.voucher.voucherNumber} saved!`);
        toast.success(`Bill ${data.voucher.voucherNumber} saved!`);
        if (soldImeis.size > 0) {
          setInStockPhones((prev) => prev.filter((u) => !soldImeis.has(u.imei)));
        }
        setLines([{ itemMasterId: "", imei: "", quantity: "1", unitPriceRupees: "" }]);
        setCashRupees("");
        setCreditRupees("");
        setHasExchange(false);
        setExImei("");
        setExColor("");
        setExValuationRupees("");
        setHasEmi(false);
        setEmiRupees("");
        if (hadExchange) {
          void refreshInStockPhones();
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <VoucherNav voucherType="SALES" lastPostedNumber={lastPostedNumber} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">
            {editingVoucherNumber ? `Edit Sale ${editingVoucherNumber}` : "Sale"}
          </h1>
          {editingVoucherNumber && (
            <div className="flex items-center gap-2">
              <Link href="/sales/new">
                <Button type="button" variant="secondary" size="sm">
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  New Sale
                </Button>
              </Link>
              <Link href={`/vouchers/${encodeURIComponent(editingVoucherNumber)}`}>
                <Button type="button" variant="outline" size="sm">
                  Cancel Edit
                </Button>
              </Link>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {selectedLineItems.length === 0 ? (
            <Badge variant="neutral" className="px-3 py-1">
              Auto-detecting bill type
            </Badge>
          ) : invoiceType === "MARGIN_SCHEME" ? (
            <Badge variant="warning" className="px-3 py-1">
              {isGstRegistered ? "Margin Scheme · Used Phone" : "Used Phone · Non-GST"}
            </Badge>
          ) : invoiceType === "SERVICE" ? (
            <Badge variant="secondary" className="px-3 py-1">
              {isGstRegistered ? "Service / Repair Bill" : "Service / Repair · Non-GST"}
            </Badge>
          ) : (
            <Badge variant="info" className="px-3 py-1">
              {isGstRegistered ? "Standard GST Bill" : "Bill of Supply (Non-GST)"}
            </Badge>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/30 text-sm text-destructive font-medium">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-400 font-semibold flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            {successMsg}
          </span>
          {lastPostedNumber && (
            <Link
              href={`/vouchers/${encodeURIComponent(lastPostedNumber)}`}
              className="underline font-mono text-emerald-900 hover:text-emerald-950"
            >
              View / Edit {lastPostedNumber} →
            </Link>
          )}
        </div>
      )}

      {/* Fast IMEI Search / Scan Bar */}
      <Card className="border-sky-500/30 bg-sky-500/10">
        <CardContent className="pt-4 space-y-2">
          <Label htmlFor="imeiQuick" className="text-xs font-semibold uppercase text-sky-900">
            Quick Add by IMEI (Scan or type last 4+ digits)
          </Label>
          <div className="flex gap-2 items-start">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
              <Input
                id="imeiQuick"
                className="pl-9 h-10 bg-background"
                placeholder="Scan or type IMEI..."
                value={imeiQuery}
                onChange={(e) => setImeiQuery(e.target.value)}
              />
            </div>
            <CameraImeiScanner onDetected={(code) => setImeiQuery(code)} />
          </div>
          {inStockPhonesLoading && imeiQuery.trim().length >= 3 && (
            <div className="flex flex-wrap gap-2 pt-1" aria-busy="true" aria-label="Loading in-stock IMEIs">
              <Skeleton className="h-12 w-44 rounded-lg" />
              <Skeleton className="h-12 w-44 rounded-lg" />
            </div>
          )}
          {matchingQuickPhones.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {matchingQuickPhones.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleQuickAddImei(u)}
                  className="text-left px-3 py-2 rounded-lg bg-background border border-sky-500/30 hover:border-sky-500 text-xs shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-foreground">{u.itemMaster.name}</div>
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-muted text-foreground/85">
                      {ITEM_TYPE_LABELS[u.itemType] ?? u.itemType}
                    </span>
                  </div>
                  <div className="font-mono text-muted-foreground">{u.imei}</div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card>
          <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Bill Date</Label>
              <Input
                type="date"
                className="h-10"
                value={voucherDate}
                onChange={(e) => setVoucherDate(e.target.value)}
                required
              />
            </div>
            <div>
              <Label>Customer (optional for cash; required for credit)</Label>
              <div className="flex gap-2 items-center">
                <div className="flex-1 min-w-0">
                  <SearchableSelect
                    className="md:h-10"
                    value={customerId}
                    onValueChange={(v) => setCustomerId(v)}
                    options={[
                      { value: "", label: "Walk-in Customer" },
                      ...customers.map((c) => ({
                        value: c.id,
                        label: c.name,
                      })),
                    ]}
                    searchPlaceholder="Search customer..."
                  />
                </div>
                <QuickCreatePartyModal
                  partyType="CUSTOMER"
                  buttonLabel="New"
                  onCreated={(party) => {
                    setCustomers((prev) =>
                      [...prev, party].sort((a, b) => a.name.localeCompare(b.name))
                    );
                    setCustomerId(party.id);
                  }}
                />
              </div>
            </div>
            {isGstRegistered && invoiceType === "MARGIN_SCHEME" && (
              <div className="md:col-span-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
                Used Phone Margin Scheme: GST is computed internally on profit margin only. No
                separate tax line prints on the customer bill. (Wording to be confirmed by CA.)
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">Items on Bill</CardTitle>
              <div className="flex flex-wrap gap-1">
                {CATEGORY_FILTERS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                      categoryFilter === cat.id
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="text-lg font-bold tabular-nums text-sky-700">
              Total: ₹{invoiceTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {lines.map((line, idx) => {
              const selected = itemById.get(line.itemMasterId);
              const isPhone =
                selected?.itemType === "NEW_PHONE" ||
                selected?.itemType === "USED_PHONE";
              const matchingImeis = inStockPhones.filter(
                (u) => u.itemMasterId === line.itemMasterId
              );
              const otherLines = lines.filter((_, i) => i !== idx);
              const otherHasUsed = otherLines.some(
                (l) => itemById.get(l.itemMasterId)?.itemType === "USED_PHONE"
              );
              const otherHasNonUsed = otherLines.some((l) => {
                const it = itemById.get(l.itemMasterId);
                return it && it.itemType !== "USED_PHONE";
              });
              const dropdownItems = filteredItems.some(
                (i) => i.id === line.itemMasterId
              )
                ? filteredItems
                : selected
                  ? [selected, ...filteredItems]
                  : filteredItems;
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end border p-3 rounded-xl bg-muted/50"
                >
                  <div className="md:col-span-4">
                    <Label className="text-xs">Product</Label>
                    <SearchableSelect
                      className="h-10"
                      value={line.itemMasterId}
                      onValueChange={(val) => {
                        const chosen = itemById.get(val);
                        const defaultPrice = chosen?.defaultSalePaise
                          ? (Number(chosen.defaultSalePaise) / 100).toFixed(2)
                          : "";
                        setError(null);
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? {
                                  ...l,
                                  itemMasterId: val,
                                  imei: "",
                                  quantity: "1",
                                  unitPriceRupees: l.unitPriceRupees || defaultPrice,
                                }
                              : l
                          )
                        );
                      }}
                      placeholder="-- Choose Product --"
                      searchPlaceholder="Search product or type (new, used, service)..."
                      options={dropdownItems.map((it) => {
                        const typeLabel = ITEM_TYPE_LABELS[it.itemType] ?? it.itemType;
                        const incompatible =
                          (otherHasUsed && it.itemType !== "USED_PHONE") ||
                          (otherHasNonUsed && it.itemType === "USED_PHONE");
                        const badgeVariant =
                          it.itemType === "NEW_PHONE"
                            ? "info"
                            : it.itemType === "USED_PHONE"
                              ? "warning"
                              : it.itemType === "SERVICE"
                                ? "secondary"
                                : "neutral";
                        return {
                          value: it.id,
                          label: incompatible
                            ? `${it.name} — Bill separately`
                            : it.name,
                          keywords: `${it.name} ${typeLabel} ${it.itemType}`,
                          disabled: incompatible,
                          badge: typeLabel,
                          badgeVariant,
                        };
                      })}
                      required
                    />
                  </div>
                  <div className="md:col-span-3">
                    <Label className="text-xs">IMEI (In Stock)</Label>
                    {isPhone ? (
                      <SearchableSelect
                        className="h-10 font-mono"
                        value={line.imei}
                        onValueChange={(val) => {
                          const unit = matchingImeis.find((u) => u.imei === val);
                          const unitSalePaise = unit?.salePricePaise;
                          const fallbackPaise = unit?.itemMaster.defaultSalePaise;
                          setLines((prev) =>
                            prev.map((l, i) => {
                              if (i !== idx) return l;
                              const nextPrice = unitSalePaise
                                ? (Number(unitSalePaise) / 100).toFixed(2)
                                : !l.unitPriceRupees && fallbackPaise
                                  ? (Number(fallbackPaise) / 100).toFixed(2)
                                  : l.unitPriceRupees;
                              return { ...l, imei: val, unitPriceRupees: nextPrice };
                            })
                          );
                        }}
                        placeholder={inStockPhonesLoading ? "Loading IMEIs..." : "-- Pick IMEI --"}
                        searchPlaceholder="Search IMEI..."
                        emptyMessage={
                          inStockPhonesLoading
                            ? "Loading in-stock IMEIs..."
                            : "No matching items found."
                        }
                        options={matchingImeis.map((u) => ({
                          value: u.imei,
                          label: `${u.imei}${u.color ? ` · ${u.color}` : ""} (Cost ₹${(
                            (Number(u.purchaseCostPaise) + Number(u.refurbCostPaise)) /
                            100
                          ).toFixed(0)}${
                            u.salePricePaise
                              ? ` · Sale ₹${(Number(u.salePricePaise) / 100).toFixed(0)}`
                              : ""
                          })`,
                          keywords: `${u.imei} ${u.color ?? ""}`,
                        }))}
                        required
                      />
                    ) : (
                      <Input className="h-10" disabled placeholder="Not required" />
                    )}
                  </div>
                  <div className="md:col-span-2">
                    <Label className="text-xs">Qty</Label>
                    <Input
                      type="number"
                      min="1"
                      className="h-10"
                      disabled={isPhone}
                      value={isPhone ? "1" : line.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, quantity: e.target.value } : l
                          )
                        )
                      }
                    />
                  </div>
                  <div className="md:col-span-2">
                    <Label className="text-xs">Final Price (₹)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="h-10 font-semibold"
                      placeholder="0.00"
                      value={line.unitPriceRupees}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, unitPriceRupees: e.target.value } : l
                          )
                        )
                      }
                      required
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={lines.length <= 1}
                      onClick={() =>
                        setLines((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="w-4 h-4 text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              );
            })}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  { itemMasterId: "", imei: "", quantity: "1", unitPriceRupees: "" },
                ])
              }
            >
              <Plus className="w-4 h-4 mr-1" /> Add Another Item
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
            <CardTitle className="text-base">How Customer Pays</CardTitle>
            <div className="flex gap-2 items-center">
              {invoiceTotal > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setCashRupees(invoiceTotal.toFixed(2));
                    setCreditRupees("");
                    setHasExchange(false);
                    setHasEmi(false);
                  }}
                >
                  Full Cash / UPI
                </Button>
              )}
              <Badge
                variant={
                  Math.abs(remaining) < 0.005 && invoiceTotal > 0 ? "success" : "destructive"
                }
              >
                {Math.abs(remaining) < 0.005
                  ? "Ready to Save"
                  : `Remaining: ₹${remaining.toFixed(2)}`}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <Label>Payment Method</Label>
                <SearchableSelect
                  className="md:h-10"
                  value={paymentMethod}
                  onValueChange={(v) => setPaymentMethod((v as PaymentMethod) || "CASH")}
                  placeholder="-- Select Payment Method --"
                  searchPlaceholder="Search payment method..."
                  options={(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => ({
                    value: m,
                    label: PAYMENT_METHOD_LABELS[m],
                  }))}
                  clearable={false}
                  minDropdownWidth={260}
                />
              </div>
              <div>
                <div className="flex justify-between items-center">
                  <Label>Paid Now (₹)</Label>
                  {remaining > 0.005 && (
                    <button
                      type="button"
                      className="text-xs text-sky-600 font-medium hover:underline"
                      onClick={() =>
                        setCashRupees(((Number(cashRupees) || 0) + remaining).toFixed(2))
                      }
                    >
                      Fill ₹{remaining.toFixed(0)}
                    </button>
                  )}
                </div>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  className="h-10"
                  placeholder="0.00"
                  value={cashRupees}
                  onChange={(e) => setCashRupees(e.target.value)}
                />
              </div>
              <div>
                <div className="flex justify-between items-center">
                  <Label>Customer Credit / Udhaar (₹)</Label>
                  {remaining > 0.005 && (
                    <button
                      type="button"
                      className="text-xs text-sky-600 font-medium hover:underline"
                      onClick={() =>
                        setCreditRupees(((Number(creditRupees) || 0) + remaining).toFixed(2))
                      }
                    >
                      Fill ₹{remaining.toFixed(0)}
                    </button>
                  )}
                </div>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  className="h-10"
                  placeholder="0.00"
                  value={creditRupees}
                  onChange={(e) => setCreditRupees(e.target.value)}
                />
              </div>
            </div>

            <div className="border rounded-xl p-3.5 space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4"
                  checked={hasExchange}
                  onChange={(e) => setHasExchange(e.target.checked)}
                />
                Old Phone Exchange (Trade-in)
              </label>
              {hasExchange && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <Label className="text-xs">Used Phone Model</Label>
                    <SearchableSelect
                      className="h-10"
                      value={exItemMasterId}
                      onValueChange={setExItemMasterId}
                      placeholder="-- Choose Model --"
                      searchPlaceholder="Search phone model..."
                      options={usedItems.map((u) => ({
                        value: u.id,
                        label: u.name,
                      }))}
                      required
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Old Phone IMEI</Label>
                    <Input
                      className="h-10 font-mono"
                      value={exImei}
                      onChange={(e) => setExImei(e.target.value)}
                      placeholder="15-digit IMEI"
                      required
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Color</Label>
                    <Input
                      className="h-10"
                      value={exColor}
                      onChange={(e) => setExColor(e.target.value)}
                      placeholder="e.g. Black"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Exchange Value (₹)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="1"
                      className="h-10"
                      value={exValuationRupees}
                      onChange={(e) => setExValuationRupees(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="border rounded-xl p-3.5 space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4"
                  checked={hasEmi}
                  onChange={(e) => setHasEmi(e.target.checked)}
                />
                EMI via Finance Company (Bajaj / HDFC / etc.)
              </label>
              {hasEmi && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Finance Company</Label>
                    <SearchableSelect
                      className="md:h-10"
                      value={emiFinanceCoId}
                      onValueChange={(v) => setEmiFinanceCoId(v)}
                      placeholder="-- Choose Finance Co --"
                      searchPlaceholder="Search finance company..."
                      required
                      options={financeCos.map((f) => ({
                        value: f.id,
                        label: f.name,
                      }))}
                      minDropdownWidth={260}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between items-center">
                      <Label className="text-xs">EMI Amount (₹)</Label>
                      {remaining > 0.005 && (
                        <button
                          type="button"
                          className="text-xs text-sky-600 font-medium hover:underline"
                          onClick={() =>
                            setEmiRupees(((Number(emiRupees) || 0) + remaining).toFixed(2))
                          }
                        >
                          Fill ₹{remaining.toFixed(0)}
                        </button>
                      )}
                    </div>
                    <Input
                      type="number"
                      step="0.01"
                      min="1"
                      className="h-10"
                      value={emiRupees}
                      onChange={(e) => setEmiRupees(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Button type="submit" size="lg" className="w-full md:w-auto h-12 px-8 text-base" disabled={submitting}>
          {submitting
            ? "Saving Bill..."
            : editingVoucherNumber
              ? "Update & Re-post Bill"
              : "Complete & Save Bill"}
        </Button>
      </form>
    </div>
  );
}
