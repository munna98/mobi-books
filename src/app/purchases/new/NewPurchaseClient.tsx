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
import { Textarea } from "@/components/ui/textarea";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { CameraImeiScanner } from "@/components/CameraImeiScanner";
import { QuickCreatePartyModal } from "@/components/QuickCreatePartyModal";
import { toast } from "@/components/ui/toaster";
import {
  QuickCreateItemModal,
  QuickCreatedItem,
} from "@/components/QuickCreateItemModal";
import { Plus, Trash2, CheckCircle2 } from "lucide-react";

interface Item {
  id: string;
  name: string;
  itemType: string;
  gstRateBps: number;
  defaultSalePaise?: string | null;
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

interface SupplierLine {
  itemMasterId: string;
  quantity: string;
  unitPriceRupees: string;
  salePriceRupees: string;
  imei: string;
  color: string;
}

interface WalkInPhoneLine {
  itemMasterId: string;
  imei: string;
  color: string;
  purchaseCostRupees: string;
  salePriceRupees: string;
  conditionNotes: string;
}

export interface NewPurchaseInitialData {
  items: Item[];
  suppliers: Party[];
  cashBankAccounts: Account[];
  isGstRegistered: boolean;
}

export function NewPurchaseClient({
  initialData,
}: {
  initialData?: NewPurchaseInitialData;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editParam = searchParams.get("edit");
  const wasEditingRef = useRef(false);
  const [editingVoucherNumber, setEditingVoucherNumber] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>(initialData?.items ?? []);
  const [suppliers, setSuppliers] = useState<Party[]>(initialData?.suppliers ?? []);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>(
    initialData?.cashBankAccounts ?? []
  );
  const [voucherDate, setVoucherDate] = useState("");

  // Unified source selector: "" = not chosen, "__walkin__" = walk-in seller, otherwise supplier.id
  const [sourceId, setSourceId] = useState("");
  const isWalkIn = sourceId === "__walkin__";
  const supplierId = !isWalkIn ? sourceId : "";

  // Supplier / Dealer Purchase state (supports NEW_PHONE, USED_PHONE, ACCESSORY)
  const [paymentMode, setPaymentMode] = useState<"CREDIT" | "CASH_BANK">("CREDIT");
  const [cashBankAccountId, setCashBankAccountId] = useState(
    initialData?.cashBankAccounts[0]?.id ?? ""
  );
  const [referenceNo, setReferenceNo] = useState("");
  const [lines, setLines] = useState<SupplierLine[]>([
    { itemMasterId: "", quantity: "1", unitPriceRupees: "", salePriceRupees: "", imei: "", color: "" },
  ]);

  // Bulk IMEI paste helper (Supplier tab)
  const [showBulkSupplier, setShowBulkSupplier] = useState(false);
  const [bulkItemMasterId, setBulkItemMasterId] = useState("");
  const [bulkUnitPrice, setBulkUnitPrice] = useState("");
  const [bulkSalePrice, setBulkSalePrice] = useState("");
  const [bulkImeisText, setBulkImeisText] = useState("");

  // Walk-in Used Phone (single or bulk lot)
  const [walkInPhones, setWalkInPhones] = useState<WalkInPhoneLine[]>(() => {
    const firstUsed = initialData?.items.find((i) => i.itemType === "USED_PHONE");
    return [
      {
        itemMasterId: firstUsed?.id ?? "",
        imei: "",
        color: "",
        purchaseCostRupees: "",
        salePriceRupees: "",
        conditionNotes: "",
      },
    ];
  });
  const [usedPaymentAccountId, setUsedPaymentAccountId] = useState(
    initialData?.cashBankAccounts[0]?.id ?? ""
  );
  const [sellerName, setSellerName] = useState("");
  const [sellerPhone, setSellerPhone] = useState("");
  const [idProofType, setIdProofType] = useState("Aadhaar");
  const [idProofNumber, setIdProofNumber] = useState("");
  const [sellerAddress, setSellerAddress] = useState("");
  const [declarationSigned, setDeclarationSigned] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastPostedNumber, setLastPostedNumber] = useState<string | null>(null);
  const [isGstRegistered, setIsGstRegistered] = useState(
    initialData?.isGstRegistered ?? true
  );

  function resetToNewPurchase(availableItems: Item[] = items) {
    setEditingVoucherNumber(null);
    setVoucherDate(new Date().toISOString().slice(0, 10));
    setSourceId("");
    setPaymentMode("CREDIT");
    setReferenceNo("");
    setLines([{ itemMasterId: "", quantity: "1", unitPriceRupees: "", salePriceRupees: "", imei: "", color: "" }]);
    setShowBulkSupplier(false);
    setBulkItemMasterId("");
    setBulkUnitPrice("");
    setBulkSalePrice("");
    setBulkImeisText("");
    const firstUsed = availableItems.find((i) => i.itemType === "USED_PHONE");
    setWalkInPhones([
      {
        itemMasterId: firstUsed?.id ?? "",
        imei: "",
        color: "",
        purchaseCostRupees: "",
        salePriceRupees: "",
        conditionNotes: "",
      },
    ]);
    setSellerName("");
    setSellerPhone("");
    setIdProofType("Aadhaar");
    setIdProofNumber("");
    setSellerAddress("");
    setDeclarationSigned(false);
    setError(null);
    setSuccessMsg(null);
  }

  useEffect(() => {
    const wasEditing = wasEditingRef.current;
    wasEditingRef.current = Boolean(editParam);

    if (!editParam) {
      queueMicrotask(() => {
        if (wasEditing) {
          resetToNewPurchase();
        } else {
          setVoucherDate(new Date().toISOString().slice(0, 10));
        }
      });
    }
    if (initialData) {
      if (!editParam) return;
      fetch(`/api/vouchers/${encodeURIComponent(editParam)}`)
        .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
        .then((editRes) => {
          if (editRes && editRes.ok && editRes.d?.voucher) {
            const v = editRes.d.voucher;
            if (v.voucherType !== "PURCHASE") {
              setError(`Voucher ${v.voucherNumber} is not a Purchase voucher.`);
              return;
            }
            if (v.taxPostedAt) {
              setError(`Voucher ${v.voucherNumber} is already posted for tax and cannot be edited.`);
              return;
            }
            setEditingVoucherNumber(v.voucherNumber);
            setVoucherDate(String(v.voucherDate).slice(0, 10));
            setReferenceNo(v.referenceNo ?? "");
            if (v.walkInSeller) {
              setSourceId("__walkin__");
              setSellerName(v.walkInSeller.sellerName ?? "");
              setSellerPhone(v.walkInSeller.sellerPhone ?? "");
              setIdProofType(v.walkInSeller.idProofType ?? "Aadhaar");
              setIdProofNumber(v.walkInSeller.idProofNumber ?? "");
              setSellerAddress(v.walkInSeller.sellerAddress ?? "");
              setDeclarationSigned(Boolean(v.walkInSeller.declarationSigned));
              const unitMap = new Map<string, { color?: string | null; conditionNotes?: string | null; salePricePaise?: string | null }>(
                (v.purchasedPhones ?? []).map((u: { imei: string; color?: string | null; conditionNotes?: string | null; salePricePaise?: string | null }) => [u.imei, u])
              );
              const loadedPhones: WalkInPhoneLine[] = (v.purchaseLines ?? []).map(
                (pl: { itemMasterId: string; imei?: string | null; unitPricePaise: string; salePricePaise?: string | null }) => {
                  const u = pl.imei ? unitMap.get(pl.imei) : undefined;
                  const salePaise = pl.salePricePaise ?? u?.salePricePaise;
                  return {
                    itemMasterId: pl.itemMasterId,
                    imei: pl.imei ?? "",
                    color: u?.color ?? "",
                    purchaseCostRupees: (Number(pl.unitPricePaise) / 100).toFixed(2),
                    salePriceRupees: salePaise ? (Number(salePaise) / 100).toFixed(2) : "",
                    conditionNotes: u?.conditionNotes ?? "",
                  };
                }
              );
              if (loadedPhones.length > 0) setWalkInPhones(loadedPhones);
              const cbIds = new Set(initialData.cashBankAccounts.map((a) => a.id));
              const payEntry = (v.ledgerEntries ?? []).find(
                (e: { accountId: string; creditPaise: string }) =>
                  cbIds.has(e.accountId) && BigInt(e.creditPaise) > 0n
              );
              if (payEntry) setUsedPaymentAccountId(payEntry.accountId);
            } else {
              setSourceId(v.partyId ?? "");
              const cbIds = new Set(initialData.cashBankAccounts.map((a) => a.id));
              const payEntry = (v.ledgerEntries ?? []).find(
                (e: { accountId: string; creditPaise: string }) =>
                  cbIds.has(e.accountId) && BigInt(e.creditPaise) > 0n
              );
              if (payEntry) {
                setPaymentMode("CASH_BANK");
                setCashBankAccountId(payEntry.accountId);
              } else {
                setPaymentMode("CREDIT");
              }
              const unitMap = new Map<string, { color?: string | null; salePricePaise?: string | null }>(
                (v.purchasedPhones ?? []).map((u: { imei: string; color?: string | null; salePricePaise?: string | null }) => [u.imei, u])
              );
              const loadedLines: SupplierLine[] = (v.purchaseLines ?? []).map(
                (pl: { itemMasterId: string; quantity: number; unitPricePaise: string; salePricePaise?: string | null; imei?: string | null }) => {
                  const u = pl.imei ? unitMap.get(pl.imei) : undefined;
                  const salePaise = pl.salePricePaise ?? u?.salePricePaise;
                  return {
                    itemMasterId: pl.itemMasterId,
                    quantity: String(pl.quantity),
                    unitPriceRupees: (Number(pl.unitPricePaise) / 100).toFixed(2),
                    salePriceRupees: salePaise ? (Number(salePaise) / 100).toFixed(2) : "",
                    imei: pl.imei ?? "",
                    color: u?.color ?? "",
                  };
                }
              );
              if (loadedLines.length > 0) setLines(loadedLines);
            }
          } else if (editRes) {
            setError(editRes.d?.error ?? "Failed to load purchase voucher for editing.");
          }
        })
        .catch(() => setError("Failed to load purchase voucher for editing."));
      return;
    }
    Promise.all([
      fetch("/api/items").then((r) => r.json()),
      fetch("/api/parties").then((r) => r.json()),
      fetch("/api/accounts").then((r) => r.json()),
      fetch("/api/tenant/settings").then((r) => r.json()),
      editParam
        ? fetch(`/api/vouchers/${encodeURIComponent(editParam)}`).then((r) =>
            r.json().then((d) => ({ ok: r.ok, d }))
          )
        : Promise.resolve(null),
    ]).then(([itemData, partyData, accData, tenantData, editRes]) => {
      setIsGstRegistered(
        Boolean(tenantData.tenant?.isGstRegistered ?? tenantData.tenant?.gstin)
      );
      const allItems: Item[] = itemData.items ?? [];
      setItems(allItems);
      const firstUsed = allItems.find((i) => i.itemType === "USED_PHONE");
      if (firstUsed) {
        setWalkInPhones([
          {
            itemMasterId: firstUsed.id,
            imei: "",
            color: "",
            purchaseCostRupees: "",
            salePriceRupees: "",
            conditionNotes: "",
          },
        ]);
      }

      const sups = (partyData.parties ?? []).filter(
        (p: Party) => p.partyType === "SUPPLIER" || p.partyType === "CUSTOMER_SUPPLIER"
      );
      setSuppliers(sups);

      const cb: Account[] = (accData.accounts ?? []).filter(
        (a: Account) => a.subGroup === "CASH" || a.subGroup === "BANK"
      );
      setCashBankAccounts(cb);
      if (cb.length > 0) {
        setCashBankAccountId(cb[0].id);
        setUsedPaymentAccountId(cb[0].id);
      }

      if (editRes && editRes.ok && editRes.d?.voucher) {
        const v = editRes.d.voucher;
        if (v.voucherType !== "PURCHASE") {
          setError(`Voucher ${v.voucherNumber} is not a Purchase voucher.`);
          return;
        }
        if (v.taxPostedAt) {
          setError(`Voucher ${v.voucherNumber} is already posted for tax and cannot be edited.`);
          return;
        }
        setEditingVoucherNumber(v.voucherNumber);
        setVoucherDate(v.voucherDate.slice(0, 10));
        setReferenceNo(v.referenceNo ?? "");

        const phoneMap = new Map<string, { color?: string | null; conditionNotes?: string | null; salePricePaise?: string | null }>();
        for (const p of v.purchasedPhones ?? []) {
          phoneMap.set(p.imei, p);
        }

        if (v.walkInSeller) {
          setSourceId("__walkin__");
          setSellerName(v.walkInSeller.sellerName ?? "");
          setSellerPhone(v.walkInSeller.sellerPhone ?? "");
          setIdProofType(v.walkInSeller.idProofType ?? "Aadhaar");
          setIdProofNumber(v.walkInSeller.idProofNumber ?? "");
          setSellerAddress(v.walkInSeller.sellerAddress ?? "");
          setDeclarationSigned(Boolean(v.walkInSeller.declarationSigned));

          const creditEntry = (v.ledgerEntries ?? []).find(
            (le: { creditPaise: string }) => BigInt(le.creditPaise) > 0n
          );
          if (creditEntry?.account?.id) {
            setUsedPaymentAccountId(creditEntry.account.id);
          }

          if (Array.isArray(v.purchaseLines) && v.purchaseLines.length > 0) {
            setWalkInPhones(
              v.purchaseLines.map(
                (pl: {
                  itemMaster: { id: string };
                  imei: string | null;
                  unitPricePaise: string;
                  salePricePaise?: string | null;
                }) => {
                  const unit = pl.imei ? phoneMap.get(pl.imei) : undefined;
                  const salePaise = pl.salePricePaise ?? unit?.salePricePaise;
                  return {
                    itemMasterId: pl.itemMaster.id,
                    imei: pl.imei ?? "",
                    color: unit?.color ?? "",
                    purchaseCostRupees: (Number(pl.unitPricePaise) / 100).toFixed(2),
                    salePriceRupees: salePaise ? (Number(salePaise) / 100).toFixed(2) : "",
                    conditionNotes: unit?.conditionNotes ?? "",
                  };
                }
              )
            );
          }
        } else if (v.party?.id) {
          setSourceId(v.party.id);
          const creditEntry = (v.ledgerEntries ?? []).find(
            (le: { creditPaise: string }) => BigInt(le.creditPaise) > 0n
          );
          const isCashBank =
            creditEntry && cb.some((a) => a.id === creditEntry.account.id);
          if (isCashBank) {
            setPaymentMode("CASH_BANK");
            setCashBankAccountId(creditEntry.account.id);
          } else {
            setPaymentMode("CREDIT");
          }

          if (Array.isArray(v.purchaseLines) && v.purchaseLines.length > 0) {
            setLines(
              v.purchaseLines.map(
                (pl: {
                  itemMaster: { id: string };
                  quantity: number;
                  unitPricePaise: string;
                  salePricePaise?: string | null;
                  imei: string | null;
                }) => {
                  const unit = pl.imei ? phoneMap.get(pl.imei) : undefined;
                  const salePaise = pl.salePricePaise ?? unit?.salePricePaise;
                  return {
                    itemMasterId: pl.itemMaster.id,
                    quantity: String(pl.quantity),
                    unitPriceRupees: (Number(pl.unitPricePaise) / 100).toFixed(2),
                    salePriceRupees: salePaise ? (Number(salePaise) / 100).toFixed(2) : "",
                    imei: pl.imei ?? "",
                    color: unit?.color ?? "",
                  };
                }
              )
            );
          }
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editParam]);

  const supplierItems = items.filter(
    (i) =>
      i.itemType === "NEW_PHONE" ||
      i.itemType === "USED_PHONE" ||
      i.itemType === "ACCESSORY"
  );
  const phoneItems = items.filter(
    (i) => i.itemType === "NEW_PHONE" || i.itemType === "USED_PHONE"
  );
  const usedPhoneItems = items.filter((i) => i.itemType === "USED_PHONE");

  const supplierTaxable = lines.reduce(
    (s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitPriceRupees) || 0),
    0
  );
  const supplierGst = lines.reduce((s, l) => {
    if (!isGstRegistered) return s; // Non-GST tenant: no Input GST credit
    const item = supplierItems.find((i) => i.id === l.itemMasterId);
    if (!item || item.itemType === "USED_PHONE") return s; // No Input GST on used phones
    const rate = item.gstRateBps / 10000;
    return s + (Number(l.quantity) || 0) * (Number(l.unitPriceRupees) || 0) * rate;
  }, 0);
  const supplierGrandTotal = supplierTaxable + supplierGst;

  const walkInTotal = walkInPhones.reduce(
    (s, p) => s + (Number(p.purchaseCostRupees) || 0),
    0
  );

  function handleBulkAddImeis() {
    if (!bulkItemMasterId || !bulkUnitPrice || !bulkImeisText.trim()) return;
    const imeis = bulkImeisText
      .split(/[\n,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (imeis.length === 0) return;

    const newRows: SupplierLine[] = imeis.map((imei) => ({
      itemMasterId: bulkItemMasterId,
      quantity: "1",
      unitPriceRupees: bulkUnitPrice,
      salePriceRupees: bulkSalePrice,
      imei,
      color: "",
    }));

    setLines((prev) => {
      const cleaned = prev.filter((l) => l.itemMasterId || l.imei || l.unitPriceRupees);
      return [...cleaned, ...newRows];
    });
    setBulkSalePrice("");
    setBulkImeisText("");
    setShowBulkSupplier(false);
  }

  function attachSupplierItem(
    created: QuickCreatedItem,
    wasExisting = false
  ) {
    if (!wasExisting) {
      setItems((prev) => [...prev, created]);
    }
    setLines((prev) => {
      const emptyIdx = prev.findIndex((l) => !l.itemMasterId);
      if (emptyIdx !== -1) {
        return prev.map((l, i) =>
          i === emptyIdx ? { ...l, itemMasterId: created.id, quantity: "1" } : l
        );
      }
      return [
        ...prev,
        {
          itemMasterId: created.id,
          quantity: "1",
          unitPriceRupees: "",
          salePriceRupees: "",
          imei: "",
          color: "",
        },
      ];
    });
  }

  function attachWalkInItem(
    created: QuickCreatedItem,
    wasExisting = false
  ) {
    if (!wasExisting) {
      setItems((prev) => [...prev, created]);
    }
    setWalkInPhones((prev) => {
      const emptyIdx = prev.findIndex((w) => !w.itemMasterId);
      if (emptyIdx !== -1) {
        return prev.map((w, i) =>
          i === emptyIdx ? { ...w, itemMasterId: created.id } : w
        );
      }
      return [
        ...prev,
        {
          itemMasterId: created.id,
          imei: "",
          color: "",
          purchaseCostRupees: "",
          salePriceRupees: "",
          conditionNotes: "",
        },
      ];
    });
  }

  async function submitSupplierPurchase(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!supplierId) {
      const msg = "Please select a supplier (or choose Walk-in Seller).";
      setError(msg);
      toast.error("Supplier required", msg);
      return;
    }
    setSubmitting(true);
    try {
      const url = editingVoucherNumber
        ? `/api/purchases/${encodeURIComponent(editingVoucherNumber)}`
        : "/api/purchases";
      const res = await fetch(url, {
        method: editingVoucherNumber ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "SUPPLIER",
          voucherDate,
          supplierId,
          paymentMode,
          cashBankAccountId: paymentMode === "CASH_BANK" ? cashBankAccountId : undefined,
          referenceNo,
          lines,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Failed to save supplier purchase";
        setError(msg);
        toast.error("Purchase failed", msg);
      } else if (editingVoucherNumber) {
        toast.success(`Updated ${data.voucher.voucherNumber}`, "Stock & ledger re-posted.");
        router.push(`/vouchers/${encodeURIComponent(data.voucher.voucherNumber)}`);
      } else {
        setLastPostedNumber(data.voucher.voucherNumber);
        setSuccessMsg(`Posted ${data.voucher.voucherNumber} and updated stock.`);
        toast.success(`Posted ${data.voucher.voucherNumber}`, "Stock updated.");
        setReferenceNo("");
        setLines([{ itemMasterId: "", quantity: "1", unitPriceRupees: "", salePriceRupees: "", imei: "", color: "" }]);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function submitWalkInUsed(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const url = editingVoucherNumber
        ? `/api/purchases/${encodeURIComponent(editingVoucherNumber)}`
        : "/api/purchases";
      const res = await fetch(url, {
        method: editingVoucherNumber ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "WALK_IN_USED",
          voucherDate,
          phones: walkInPhones,
          paymentAccountId: usedPaymentAccountId,
          sellerName,
          sellerPhone,
          idProofType,
          idProofNumber,
          sellerAddress,
          declarationSigned,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Failed to save used phone purchase";
        setError(msg);
        toast.error("Used phone purchase failed", msg);
      } else if (editingVoucherNumber) {
        toast.success(`Updated ${data.voucher.voucherNumber}`, "Stock & ledger re-posted.");
        router.push(`/vouchers/${encodeURIComponent(data.voucher.voucherNumber)}`);
      } else {
        setLastPostedNumber(data.voucher.voucherNumber);
        const msg = `Posted ${data.voucher.voucherNumber} (${walkInPhones.length} phone${
          walkInPhones.length > 1 ? "s" : ""
        }, no Input GST). Added to stock.`;
        setSuccessMsg(msg);
        toast.success(`Posted ${data.voucher.voucherNumber}`, "Added to stock.");
        const defaultUsedId = usedPhoneItems[0]?.id ?? "";
        setWalkInPhones([
          { itemMasterId: defaultUsedId, imei: "", color: "", purchaseCostRupees: "", salePriceRupees: "", conditionNotes: "" },
        ]);
        setSellerName("");
        setSellerPhone("");
        setIdProofNumber("");
        setSellerAddress("");
        setDeclarationSigned(false);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <VoucherNav voucherType="PURCHASE" lastPostedNumber={lastPostedNumber} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">
            {editingVoucherNumber ? `Edit Purchase ${editingVoucherNumber}` : "Purchase"}
          </h1>
          {editingVoucherNumber && (
            <div className="flex items-center gap-2">
              <Link href="/purchases/new">
                <Button type="button" variant="secondary" size="sm">
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  New Purchase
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
        {isWalkIn ? (
          <Badge variant="warning" className="px-3 py-1">
            Walk-in Used · 0% ITC
          </Badge>
        ) : supplierId ? (
          <Badge variant="info" className="px-3 py-1">
            {isGstRegistered ? "Supplier Purchase · GST" : "Supplier Purchase · Non-GST"}
          </Badge>
        ) : (
          <Badge variant="neutral" className="px-3 py-1">
            Select Seller / Supplier
          </Badge>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-md bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-400 font-medium flex flex-wrap items-center justify-between gap-2">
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

      <form
        onSubmit={isWalkIn ? submitWalkInUsed : submitSupplierPurchase}
        className="space-y-4"
      >
        <Card>
          <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Date</Label>
              <Input
                type="date"
                className="h-10"
                value={voucherDate}
                onChange={(e) => setVoucherDate(e.target.value)}
                required
              />
            </div>
            <div className="md:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <Label>Buying From</Label>
                {!editingVoucherNumber && (
                  <button
                    type="button"
                    className="text-xs font-medium text-sky-700 hover:underline"
                    onClick={() => {
                      setError(null);
                      setSuccessMsg(null);
                      setSourceId(isWalkIn ? "" : "__walkin__");
                    }}
                  >
                    {isWalkIn ? "← Switch to Supplier" : "Walk-in Seller (Old Phone)?"}
                  </button>
                )}
              </div>
              <div className="flex gap-2 items-center">
                <div className="flex-1 min-w-0">
                  <SearchableSelect
                    className="h-10"
                    value={sourceId}
                    onValueChange={(val) => {
                      setError(null);
                      setSuccessMsg(null);
                      setSourceId(val);
                    }}
                    placeholder="-- Select Supplier or Walk-in Seller --"
                    searchPlaceholder="Search supplier or type 'walk-in'..."
                    required
                    options={[
                      {
                        value: "__walkin__",
                        label: "Walk-in Seller (Old Phone + KYC)",
                        keywords: "walkin walk-in customer old phone used kyc",
                      },
                      ...suppliers.map((s) => ({
                        value: s.id,
                        label: s.name,
                        keywords: `${s.name} supplier dealer`,
                      })),
                    ]}
                  />
                </div>
                <QuickCreatePartyModal
                  partyType="SUPPLIER"
                  buttonLabel="New Supplier"
                  onCreated={(party) => {
                    setSuppliers((prev) =>
                      [...prev, party].sort((a, b) => a.name.localeCompare(b.name))
                    );
                    setError(null);
                    setSuccessMsg(null);
                    setSourceId(party.id);
                  }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {!isWalkIn && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Supplier / Dealer Purchase (Normal GST for New; 0% ITC for Used)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <Label>Payment Mode</Label>
                  <SearchableSelect
                    className="md:h-10"
                    value={paymentMode}
                    onValueChange={(v) =>
                      setPaymentMode(v as "CREDIT" | "CASH_BANK")
                    }
                    options={[
                      { value: "CREDIT", label: "Credit (Supplier Bill)" },
                      { value: "CASH_BANK", label: "Paid Now (Cash / Bank)" },
                    ]}
                    clearable={false}
                    minDropdownWidth={260}
                    searchPlaceholder="Search payment mode..."
                  />
                </div>
                {paymentMode === "CASH_BANK" ? (
                  <div>
                    <Label>Paid From</Label>
                    <SearchableSelect
                      className="md:h-10"
                      value={cashBankAccountId}
                      onValueChange={(v) => setCashBankAccountId(v)}
                      options={cashBankAccounts.map((a) => ({
                        value: a.id,
                        label: a.name,
                      }))}
                      clearable={false}
                      minDropdownWidth={260}
                      searchPlaceholder="Search account..."
                    />
                  </div>
                ) : (
                  <div>
                    <Label>Supplier Invoice / Lot No.</Label>
                    <Input
                      className="h-10"
                      value={referenceNo}
                      onChange={(e) => setReferenceNo(e.target.value)}
                      placeholder="e.g. INV-908"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>Items</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <QuickCreateItemModal
                      allowedTypes={["NEW_PHONE", "USED_PHONE", "ACCESSORY"]}
                      existingItems={items}
                      buttonLabel="New Master Product"
                      isGstRegistered={isGstRegistered}
                      onCreated={(created, wasExisting) =>
                        attachSupplierItem(created, wasExisting)
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setShowBulkSupplier((v) => !v)}
                    >
                      {showBulkSupplier ? "Hide Bulk Paste" : "Bulk Paste IMEIs"}
                    </Button>
                  </div>
                </div>

                {showBulkSupplier && (
                  <div className="p-3 border border-sky-500/30 bg-sky-500/10 rounded-lg space-y-2.5">
                    <div className="text-xs font-semibold text-sky-900">
                      Paste multiple IMEIs (one per line or comma-separated) for one model &amp; rate
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <SearchableSelect
                        className="h-9 bg-background"
                        value={bulkItemMasterId}
                        onValueChange={setBulkItemMasterId}
                        placeholder="-- Select Phone Model --"
                        searchPlaceholder="Search phone model..."
                        options={phoneItems.map((it) => ({
                          value: it.id,
                          label: `${it.name} (${it.itemType})`,
                          keywords: `${it.name} ${it.itemType}`,
                        }))}
                      />
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        className="h-9 bg-background"
                        placeholder="Buy Rate per Phone (₹)"
                        value={bulkUnitPrice}
                        onChange={(e) => setBulkUnitPrice(e.target.value)}
                      />
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        className="h-9 bg-background"
                        placeholder="Sales Rate (₹, optional)"
                        value={bulkSalePrice}
                        onChange={(e) => setBulkSalePrice(e.target.value)}
                      />
                    </div>
                    <Textarea
                      rows={3}
                      className="bg-background font-mono text-xs"
                      placeholder={"351111111111111\n351111111111112\n351111111111113"}
                      value={bulkImeisText}
                      onChange={(e) => setBulkImeisText(e.target.value)}
                    />
                    <Button type="button" size="sm" onClick={handleBulkAddImeis}>
                      Add All IMEIs to Bill
                    </Button>
                  </div>
                )}

                {lines.map((line, idx) => {
                  const selected = supplierItems.find(
                    (i) => i.id === line.itemMasterId
                  );
                  const isPhone =
                    selected?.itemType === "NEW_PHONE" ||
                    selected?.itemType === "USED_PHONE";
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end border p-2.5 rounded-md bg-muted/50"
                    >
                      <div className="md:col-span-3">
                        <Label className="text-xs">Item</Label>
                        <SearchableSelect
                          className="h-9"
                          value={line.itemMasterId}
                          onValueChange={(val) =>
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === idx
                                  ? {
                                      ...l,
                                      itemMasterId: val,
                                      quantity: "1",
                                    }
                                  : l
                              )
                            )
                          }
                          placeholder="-- Select Item --"
                          searchPlaceholder="Search item..."
                          options={supplierItems.map((it) => ({
                            value: it.id,
                            label: it.name,
                            keywords: `${it.name} ${it.itemType}`,
                            badge:
                              it.itemType === "NEW_PHONE"
                                ? "New"
                                : it.itemType === "USED_PHONE"
                                  ? "Used"
                                  : "Accessory",
                            badgeVariant:
                              it.itemType === "NEW_PHONE"
                                ? "info"
                                : it.itemType === "USED_PHONE"
                                  ? "warning"
                                  : "neutral",
                          }))}
                          required
                        />
                      </div>
                      <div className="md:col-span-2">
                        <Label className="text-xs">
                          {isPhone ? "IMEI (Required)" : "IMEI (N/A)"}
                        </Label>
                        <div className="flex gap-1.5 items-center">
                          <Input
                            className="h-9 font-mono"
                            value={line.imei}
                            disabled={!isPhone}
                            required={isPhone}
                            placeholder={isPhone ? "15-digit IMEI" : "—"}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l, i) =>
                                  i === idx ? { ...l, imei: e.target.value } : l
                                )
                              )
                            }
                          />
                          {isPhone && (
                            <CameraImeiScanner
                              onDetected={(code) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? { ...l, imei: code } : l
                                  )
                                )
                              }
                            />
                          )}
                        </div>
                      </div>
                      <div className="md:col-span-1">
                        <Label className="text-xs">Color</Label>
                        <Input
                          className="h-9"
                          value={line.color}
                          disabled={!isPhone}
                          placeholder={isPhone ? "e.g. Black" : "—"}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === idx ? { ...l, color: e.target.value } : l
                              )
                            )
                          }
                        />
                      </div>
                      <div className="md:col-span-1">
                        <Label className="text-xs">Qty</Label>
                        <Input
                          type="number"
                          min="1"
                          className="h-9"
                          disabled={isPhone}
                          value={isPhone ? "1" : line.quantity}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === idx ? { ...l, quantity: e.target.value } : l
                              )
                            )
                          }
                          required
                        />
                      </div>
                      <div className="md:col-span-2">
                        <Label className="text-xs">
                          {selected?.itemType === "USED_PHONE"
                            ? "Buy Price (₹)"
                            : "Taxable Rate (₹)"}
                        </Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          className="h-9"
                          value={line.unitPriceRupees}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === idx
                                  ? { ...l, unitPriceRupees: e.target.value }
                                  : l
                              )
                            )
                          }
                          required
                        />
                      </div>
                      <div className="md:col-span-2">
                        <Label className="text-xs">Sales Rate (₹)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          className="h-9"
                          placeholder={
                            selected?.defaultSalePaise
                              ? (Number(selected.defaultSalePaise) / 100).toFixed(0)
                              : "Optional"
                          }
                          value={line.salePriceRupees}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === idx
                                  ? { ...l, salePriceRupees: e.target.value }
                                  : l
                              )
                            )
                          }
                        />
                      </div>
                      <div className="md:col-span-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={lines.length <= 1}
                          onClick={() =>
                            setLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <Trash2 className="w-4 h-4" />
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
                      { itemMasterId: "", quantity: "1", unitPriceRupees: "", salePriceRupees: "", imei: "", color: "" },
                    ])
                  }
                >
                  <Plus className="w-4 h-4 mr-1" /> Add Item
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
                <div className="text-sm text-foreground/85 space-x-4 tabular-nums">
                  <span>
                    Base: <strong>₹{supplierTaxable.toFixed(2)}</strong>
                  </span>
                  <span>
                    GST: <strong>₹{supplierGst.toFixed(2)}</strong>
                    {!isGstRegistered && (
                      <span className="text-xs text-muted-foreground ml-1">(Non-GST: no ITC)</span>
                    )}
                  </span>
                  <span className="text-base text-emerald-700">
                    Total Bill: <strong>₹{supplierGrandTotal.toFixed(2)}</strong>
                  </span>
                </div>
                <Button type="submit" size="lg" className="h-11 px-6" disabled={submitting}>
                  {submitting
                    ? "Saving..."
                    : editingVoucherNumber
                      ? "Update Supplier Purchase"
                      : "Save Supplier Purchase"}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {isWalkIn && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">
                Walk-in / Lot Used Phone Purchase (No Input GST)
              </CardTitle>
              <span className="text-sm font-bold text-emerald-700 tabular-nums">
                Total: ₹{walkInTotal.toFixed(2)} ({walkInPhones.length} phone
                {walkInPhones.length > 1 ? "s" : ""})
              </span>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <Label>Paid From (Cash / Bank)</Label>
                  <SearchableSelect
                    className="md:h-10"
                    value={usedPaymentAccountId}
                    onValueChange={(v) => setUsedPaymentAccountId(v)}
                    options={cashBankAccounts.map((a) => ({
                      value: a.id,
                      label: a.name,
                    }))}
                    required
                    minDropdownWidth={260}
                    searchPlaceholder="Search account..."
                  />
                </div>
                <div>
                  <Label>Seller Full Name</Label>
                  <Input
                    className="h-10"
                    value={sellerName}
                    onChange={(e) => setSellerName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label>Seller Phone</Label>
                  <Input
                    className="h-10"
                    value={sellerPhone}
                    onChange={(e) => setSellerPhone(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <Label>ID Proof Type</Label>
                  <SearchableSelect
                    className="md:h-10"
                    value={idProofType}
                    onValueChange={(v) => setIdProofType(v)}
                    options={[
                      { value: "Aadhaar", label: "Aadhaar" },
                      { value: "PAN", label: "PAN" },
                      { value: "Driving License", label: "Driving License" },
                      { value: "Voter ID", label: "Voter ID" },
                    ]}
                    clearable={false}
                    minDropdownWidth={220}
                    searchPlaceholder="Search ID type..."
                  />
                </div>
                <div>
                  <Label>ID Proof Number</Label>
                  <Input
                    className="h-10"
                    value={idProofNumber}
                    onChange={(e) => setIdProofNumber(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label>Seller Address (optional)</Label>
                  <Input
                    className="h-10"
                    value={sellerAddress}
                    onChange={(e) => setSellerAddress(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>Phones in This Buy</Label>
                  <QuickCreateItemModal
                    allowedTypes={["USED_PHONE"]}
                    defaultItemType="USED_PHONE"
                    existingItems={items}
                    buttonLabel="New Master Product"
                    isGstRegistered={isGstRegistered}
                    onCreated={(created, wasExisting) =>
                      attachWalkInItem(created, wasExisting)
                    }
                  />
                </div>
                {walkInPhones.map((p, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end border p-2.5 rounded-md bg-muted/50"
                  >
                    <div className="md:col-span-3">
                      <Label className="text-xs">Used Phone Model</Label>
                      <SearchableSelect
                        className="h-9"
                        value={p.itemMasterId}
                        onValueChange={(val) =>
                          setWalkInPhones((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, itemMasterId: val } : x
                            )
                          )
                        }
                        placeholder="-- Select Used Phone --"
                        searchPlaceholder="Search phone model..."
                        options={usedPhoneItems.map((it) => ({
                          value: it.id,
                          label: it.name,
                          badge: "Used",
                          badgeVariant: "warning",
                        }))}
                        required
                      />
                    </div>
                    <div className="md:col-span-2">
                      <Label className="text-xs">IMEI</Label>
                      <div className="flex gap-1.5 items-center">
                        <Input
                          className="h-9 font-mono"
                          value={p.imei}
                          onChange={(e) =>
                            setWalkInPhones((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, imei: e.target.value } : x
                              )
                            )
                          }
                          placeholder="15-digit IMEI"
                          required
                        />
                        <CameraImeiScanner
                          onDetected={(code) =>
                            setWalkInPhones((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, imei: code } : x
                              )
                            )
                          }
                        />
                      </div>
                    </div>
                    <div className="md:col-span-1">
                      <Label className="text-xs">Color</Label>
                      <Input
                        className="h-9"
                        value={p.color}
                        placeholder="Black"
                        onChange={(e) =>
                          setWalkInPhones((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, color: e.target.value } : x
                            )
                          )
                        }
                      />
                    </div>
                    <div className="md:col-span-2">
                      <Label className="text-xs">Buy Price (₹)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="1"
                        className="h-9"
                        value={p.purchaseCostRupees}
                        onChange={(e) =>
                          setWalkInPhones((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, purchaseCostRupees: e.target.value }
                                : x
                            )
                          )
                        }
                        required
                      />
                    </div>
                    <div className="md:col-span-2">
                      <Label className="text-xs">Sales Rate (₹)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="1"
                        className="h-9"
                        placeholder="Optional"
                        value={p.salePriceRupees}
                        onChange={(e) =>
                          setWalkInPhones((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, salePriceRupees: e.target.value }
                                : x
                            )
                          )
                        }
                      />
                    </div>
                    <div className="md:col-span-1">
                      <Label className="text-xs">Notes</Label>
                      <Input
                        className="h-9"
                        value={p.conditionNotes}
                        placeholder="Condition..."
                        onChange={(e) =>
                          setWalkInPhones((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, conditionNotes: e.target.value } : x
                            )
                          )
                        }
                      />
                    </div>
                    <div className="md:col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={walkInPhones.length <= 1}
                        onClick={() =>
                          setWalkInPhones((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setWalkInPhones((prev) => [
                      ...prev,
                      {
                        itemMasterId: usedPhoneItems[0]?.id ?? "",
                        imei: "",
                        color: "",
                        purchaseCostRupees: "",
                        salePriceRupees: "",
                        conditionNotes: "",
                      },
                    ])
                  }
                >
                  <Plus className="w-4 h-4 mr-1" /> Add Another Phone
                </Button>
              </div>

              <label className="flex items-start gap-2 text-sm bg-muted/50 p-3 rounded-md border cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={declarationSigned}
                  onChange={(e) => setDeclarationSigned(e.target.checked)}
                  required
                />
                <span>
                  I confirm the seller has signed the ownership &amp; non-stolen phone
                  declaration with valid ID verification for all phones listed above.
                </span>
              </label>

              <Button type="submit" size="lg" className="h-11 px-6" disabled={submitting}>
                {submitting
                  ? "Saving..."
                  : editingVoucherNumber
                    ? "Update Used Phone Purchase"
                    : "Post Used Phone Purchase"}
              </Button>
            </CardContent>
          </Card>
        )}
      </form>
    </div>
  );
}
