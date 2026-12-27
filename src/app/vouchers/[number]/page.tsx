"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatEnumLabel } from "@/lib/utils";
import { VoucherNav, VOUCHER_NAV_ITEMS } from "@/components/VoucherNav";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { toast } from "@/components/ui/toaster";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  Pencil,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";

interface VoucherDetail {
  id: string;
  voucherNumber: string;
  voucherType: string;
  voucherDate: string;
  financialYear: string;
  referenceNo: string | null;
  narration: string | null;
  totalPaise: string;
  taxPostedAt: string | null;
  createdAt: string;
  party: {
    id: string;
    name: string;
    partyType: string;
    phone: string | null;
    gstin: string | null;
    stateCode: string;
  } | null;
  ledgerEntries: Array<{
    id: string;
    debitPaise: string;
    creditPaise: string;
    account: { id: string; code: string; name: string };
    party: { id: string; name: string } | null;
  }>;
  purchaseLines: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPricePaise: string;
    gstRateBps: number;
    totalPaise: string;
    imei: string | null;
    itemMaster: { id: string; name: string; itemType: string };
  }>;
  saleLines: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPricePaise: string;
    gstRateBps: number;
    totalPaise: string;
    imei: string | null;
    itemMaster: { id: string; name: string; itemType: string };
  }>;
  purchasedPhones: Array<{
    id: string;
    imei: string;
    color: string | null;
    conditionNotes: string | null;
    purchaseCostPaise: string;
    itemMaster: { id: string; name: string };
  }>;
  soldPhones?: Array<{
    id: string;
    imei: string;
    color: string | null;
  }>;
  exchangeTradeIns: Array<{
    id: string;
    imei: string;
    valuationPaise: string;
    phoneUnit: { id: string; imei: string; color: string | null };
  }>;
  emiRecord: {
    id: string;
    principalPaise: string;
    status: string;
    financeCompany: { id: string; name: string };
  } | null;
  walkInSeller: {
    sellerName: string;
    sellerPhone: string;
    idProofType: string;
    idProofNumber: string;
  } | null;
}

function fmt(paiseStr: string): string {
  const n = BigInt(paiseStr);
  if (n === 0n) return "—";
  const rupees = Number(n / 100n).toLocaleString("en-IN");
  const rem = (n % 100n).toString().padStart(2, "0");
  return `₹${rupees}.${rem}`;
}

interface AdjacentVoucherRef {
  voucherNumber: string;
  voucherType: string;
  voucherDate: string;
}

interface VoucherNavigation {
  prevByType: AdjacentVoucherRef | null;
  nextByType: AdjacentVoucherRef | null;
  prevAll: AdjacentVoucherRef | null;
  nextAll: AdjacentVoucherRef | null;
}

export default function VoucherDetailPage() {
  const params = useParams<{ number: string }>();
  const router = useRouter();
  const voucherKey = params?.number ?? "";

  const [voucher, setVoucher] = useState<VoucherDetail | null>(null);
  const [navigation, setNavigation] = useState<VoucherNavigation | null>(null);
  const [loading, setLoading] = useState(true);
  const [isGstRegistered, setIsGstRegistered] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [jumpNumber, setJumpNumber] = useState("");

  // Edit mode state
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editDate, setEditDate] = useState("");
  const [editRefNo, setEditRefNo] = useState("");
  const [editNarration, setEditNarration] = useState("");
  const [editAmountRupees, setEditAmountRupees] = useState("");
  const [accounts, setAccounts] = useState<
    Array<{ id: string; code: string; name: string; subGroup: string; isPartyControl: boolean }>
  >([]);
  const [parties, setParties] = useState<
    Array<{ id: string; name: string; partyType: string; accountId: string }>
  >([]);
  const [editCashBankAccountId, setEditCashBankAccountId] = useState("");
  const [editTargetKind, setEditTargetKind] = useState<"PARTY" | "LEDGER">("PARTY");
  const [editPartyId, setEditPartyId] = useState("");
  const [editCounterAccountId, setEditCounterAccountId] = useState("");
  const [editFromAccountId, setEditFromAccountId] = useState("");
  const [editToAccountId, setEditToAccountId] = useState("");
  const [phoneEdits, setPhoneEdits] = useState<
    Record<string, { color: string; conditionNotes: string }>
  >({});

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user && typeof d.user.isGstRegistered === "boolean") {
          setIsGstRegistered(d.user.isGstRegistered);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!voucherKey) return;
    let ignore = false;
    fetch(`/api/vouchers/${encodeURIComponent(voucherKey)}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ignore) return;
        if (!ok) {
          setVoucher(null);
          setNavigation(null);
          setError(data.error || "Voucher not found.");
        } else {
          setVoucher(data.voucher);
          setNavigation(data.navigation ?? null);
          setError(null);
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [voucherKey]);

  function startEdit() {
    if (!voucher || voucher.taxPostedAt) return;
    if (voucher.voucherType === "PURCHASE") {
      router.push(`/purchases/new?edit=${encodeURIComponent(voucher.voucherNumber)}`);
      return;
    }
    if (voucher.voucherType === "SALES") {
      router.push(`/sales/new?edit=${encodeURIComponent(voucher.voucherNumber)}`);
      return;
    }
    setEditDate(voucher.voucherDate.slice(0, 10));
    setEditRefNo(voucher.referenceNo ?? "");
    setEditNarration(voucher.narration ?? "");
    setEditAmountRupees((Number(voucher.totalPaise) / 100).toFixed(2));

    if (
      (voucher.voucherType === "RECEIPT" ||
        voucher.voucherType === "PAYMENT" ||
        voucher.voucherType === "CONTRA") &&
      voucher.ledgerEntries.length === 2
    ) {
      if (accounts.length === 0 || parties.length === 0) {
        Promise.all([
          fetch("/api/accounts").then((r) => r.json()),
          fetch("/api/parties").then((r) => r.json()),
        ]).then(([accData, partyData]) => {
          setAccounts(accData.accounts ?? []);
          setParties(partyData.parties ?? []);
        });
      }
      const debitEntry = voucher.ledgerEntries.find((l) => BigInt(l.debitPaise) > 0n);
      const creditEntry = voucher.ledgerEntries.find((l) => BigInt(l.creditPaise) > 0n);
      if (voucher.voucherType === "CONTRA") {
        setEditToAccountId(debitEntry?.account.id ?? "");
        setEditFromAccountId(creditEntry?.account.id ?? "");
      } else {
        const isReceipt = voucher.voucherType === "RECEIPT";
        const cashBankEntry = isReceipt ? debitEntry : creditEntry;
        const counterEntry = isReceipt ? creditEntry : debitEntry;
        setEditCashBankAccountId(cashBankEntry?.account.id ?? "");
        setEditCounterAccountId(counterEntry?.account.id ?? "");
        const pId = counterEntry?.party?.id ?? voucher.party?.id ?? "";
        setEditPartyId(pId);
        setEditTargetKind(pId ? "PARTY" : "LEDGER");
      }
    }

    const map: Record<string, { color: string; conditionNotes: string }> = {};
    for (const p of voucher.purchasedPhones) {
      map[p.id] = {
        color: p.color ?? "",
        conditionNotes: p.conditionNotes ?? "",
      };
    }
    setPhoneEdits(map);
    setError(null);
    setSuccessMsg(null);
    setEditing(true);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!voucher) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const canEditAmount =
        (voucher.voucherType === "RECEIPT" ||
          voucher.voucherType === "PAYMENT" ||
          voucher.voucherType === "CONTRA") &&
        voucher.ledgerEntries.length === 2;

      const isContra = voucher.voucherType === "CONTRA";
      const isReceiptOrPayment =
        voucher.voucherType === "RECEIPT" || voucher.voucherType === "PAYMENT";

      const res = await fetch(
        `/api/vouchers/${encodeURIComponent(voucher.voucherNumber)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            voucherDate: editDate,
            referenceNo: editRefNo,
            narration: editNarration,
            ...(canEditAmount ? { amountRupees: editAmountRupees } : {}),
            ...(canEditAmount && isContra
              ? {
                  fromAccountId: editFromAccountId,
                  toAccountId: editToAccountId,
                }
              : {}),
            ...(canEditAmount && isReceiptOrPayment
              ? {
                  cashBankAccountId: editCashBankAccountId,
                  partyId: editTargetKind === "PARTY" ? editPartyId || null : null,
                  counterAccountId: editCounterAccountId,
                }
              : {}),
            ...(voucher.purchasedPhones.length > 0
              ? {
                  phoneUpdates: Object.entries(phoneEdits).map(([id, val]) => ({
                    id,
                    color: val.color,
                    conditionNotes: val.conditionNotes,
                  })),
                }
              : {}),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Failed to update voucher.";
        setError(msg);
        toast.error("Update failed", msg);
      } else {
        setVoucher(data.voucher);
        setEditing(false);
        setSuccessMsg("Voucher updated.");
        toast.success(`Voucher ${data.voucher.voucherNumber} updated`);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handlePostForTax() {
    if (!voucher || voucher.taxPostedAt) return;
    if (
      !window.confirm(
        `Submit ${voucher.voucherNumber} for tax? Once posted for tax, this voucher will be locked and cannot be edited.`
      )
    ) {
      return;
    }
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `/api/vouchers/${encodeURIComponent(voucher.voucherNumber)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "POST_FOR_TAX" }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Failed to post voucher for tax.";
        setError(msg);
        toast.error("Tax post failed", msg);
      } else {
        setVoucher(data.voucher);
        setEditing(false);
        setSuccessMsg(
          `Voucher ${voucher.voucherNumber} has been posted for tax and is now locked.`
        );
        toast.success(`Voucher ${voucher.voucherNumber} locked for tax`);
      }
    } finally {
      setSaving(false);
    }
  }

  function handleJump(e: React.FormEvent) {
    e.preventDefault();
    const target = jumpNumber.trim();
    if (!target) return;
    router.push(`/vouchers/${encodeURIComponent(target)}`);
  }

  const prevTarget = navigation?.prevByType ?? null;
  const nextTarget = navigation?.nextByType ?? null;
  const currentTypeItem = voucher
    ? VOUCHER_NAV_ITEMS.find((i) => i.type === voucher.voucherType) ?? null
    : null;

  useEffect(() => {
    if (prevTarget) {
      router.prefetch(`/vouchers/${encodeURIComponent(prevTarget.voucherNumber)}`);
    }
    if (nextTarget) {
      router.prefetch(`/vouchers/${encodeURIComponent(nextTarget.voucherNumber)}`);
    }
  }, [prevTarget, nextTarget, router]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (editing) return;
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.key === "ArrowLeft" && prevTarget) {
        e.preventDefault();
        router.push(`/vouchers/${encodeURIComponent(prevTarget.voucherNumber)}`);
      } else if (e.key === "ArrowRight" && nextTarget) {
        e.preventDefault();
        router.push(`/vouchers/${encodeURIComponent(nextTarget.voucherNumber)}`);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editing, prevTarget, nextTarget, router]);

  const isPostedForTax = Boolean(voucher?.taxPostedAt);
  const canEditSimpleAmount =
    voucher &&
    (voucher.voucherType === "RECEIPT" ||
      voucher.voucherType === "PAYMENT" ||
      voucher.voucherType === "CONTRA") &&
    voucher.ledgerEntries.length === 2;

  return (
    <div className="space-y-6">
      <VoucherNav voucherType={voucher?.voucherType} hideLatestShortcut />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={
              voucher
                ? `/vouchers?type=${encodeURIComponent(voucher.voucherType)}`
                : "/vouchers"
            }
          >
            <Button type="button" variant="outline" size="sm" className="gap-1">
              <ArrowLeft className="w-4 h-4" />{" "}
              {currentTypeItem ? `All ${currentTypeItem.label}` : "All Vouchers"}
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight font-mono">
              {voucher?.voucherNumber ?? decodeURIComponent(voucherKey)}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {voucher && (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1"
                disabled={!prevTarget}
                title={
                  prevTarget
                    ? `Previous: ${prevTarget.voucherNumber} (← key)`
                    : "No previous voucher"
                }
                onClick={() =>
                  prevTarget &&
                  router.push(`/vouchers/${encodeURIComponent(prevTarget.voucherNumber)}`)
                }
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
                {prevTarget && (
                  <span className="hidden md:inline font-mono text-[11px] text-muted-foreground">
                    ({prevTarget.voucherNumber})
                  </span>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1"
                disabled={!nextTarget}
                title={
                  nextTarget
                    ? `Next: ${nextTarget.voucherNumber} (→ key)`
                    : "No next voucher"
                }
                onClick={() =>
                  nextTarget &&
                  router.push(`/vouchers/${encodeURIComponent(nextTarget.voucherNumber)}`)
                }
              >
                {nextTarget && (
                  <span className="hidden md:inline font-mono text-[11px] text-muted-foreground">
                    ({nextTarget.voucherNumber})
                  </span>
                )}
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}

          <form onSubmit={handleJump} data-enter-nav="off" className="flex items-center gap-2">
            <Input
              className="h-9 w-40 sm:w-44 font-mono text-xs"
              value={jumpNumber}
              onChange={(e) => setJumpNumber(e.target.value)}
              placeholder="Go to Voucher #..."
            />
            <Button type="submit" size="sm" variant="outline" className="h-9 gap-1">
              Go <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </form>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-md bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          {successMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading voucher">
          <Card>
            <CardContent className="pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-5 w-32 rounded-full" />
                </div>
                <div className="flex gap-2">
                  <Skeleton className="h-8 w-28 rounded-md" />
                  <Skeleton className="h-8 w-32 rounded-md" />
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-5 w-28" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5 space-y-3">
              <Skeleton className="h-5 w-36" />
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full rounded-md" />
              ))}
            </CardContent>
          </Card>
        </div>
      ) : !voucher ? (
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <div className="text-sm text-muted-foreground">
              No voucher found matching{" "}
              <span className="font-mono font-semibold">
                {decodeURIComponent(voucherKey)}
              </span>
              .
            </div>
            <Link href="/vouchers">
              <Button variant="outline" size="sm">
                Browse Vouchers
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {formatEnumLabel(voucher.voucherType)}
                </Badge>
                {isGstRegistered &&
                  (isPostedForTax ? (
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 gap-1">
                      <Lock className="w-3 h-3" />
                      Posted for Tax ({voucher.taxPostedAt?.slice(0, 10)})
                    </Badge>
                  ) : (
                    <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 gap-1">
                      <Pencil className="w-3 h-3" />
                      Not Posted (Editable)
                    </Badge>
                  ))}
                <span className="text-xs text-muted-foreground">
                  FY {voucher.financialYear}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isPostedForTax && !editing && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={startEdit}
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit Voucher
                    </Button>
                    {isGstRegistered && (
                      <Button
                        type="button"
                        size="sm"
                        className="gap-1.5"
                        disabled={saving}
                        onClick={handlePostForTax}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Submit for Tax
                      </Button>
                    )}
                  </>
                )}
              </div>
            </CardHeader>

            <CardContent>
              {editing ? (
                <form onSubmit={handleSaveEdit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <Label className="text-xs">Voucher Date</Label>
                      <Input
                        type="date"
                        className="h-9"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Reference No.</Label>
                      <Input
                        className="h-9"
                        value={editRefNo}
                        onChange={(e) => setEditRefNo(e.target.value)}
                        placeholder="Invoice / Ref #"
                      />
                    </div>
                    {canEditSimpleAmount && (
                      <div>
                        <Label className="text-xs">Amount (₹)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          className="h-9"
                          value={editAmountRupees}
                          onChange={(e) => setEditAmountRupees(e.target.value)}
                          required
                        />
                      </div>
                    )}
                  </div>

                  {canEditSimpleAmount && voucher.voucherType === "CONTRA" && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t pt-3">
                      <div>
                        <Label className="text-xs">From Account (Credit — Cash / Bank)</Label>
                        <SearchableSelect
                          value={editFromAccountId}
                          onValueChange={setEditFromAccountId}
                          placeholder="Select source account..."
                          searchPlaceholder="Search account..."
                          required
                          options={accounts
                            .filter((a) => a.subGroup === "CASH" || a.subGroup === "BANK")
                            .map((a) => ({
                              value: a.id,
                              label: `${a.code} — ${a.name}`,
                            }))}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">To Account (Debit — Cash / Bank)</Label>
                        <SearchableSelect
                          value={editToAccountId}
                          onValueChange={setEditToAccountId}
                          placeholder="Select destination account..."
                          searchPlaceholder="Search account..."
                          required
                          options={accounts
                            .filter((a) => a.subGroup === "CASH" || a.subGroup === "BANK")
                            .map((a) => ({
                              value: a.id,
                              label: `${a.code} — ${a.name}`,
                            }))}
                        />
                      </div>
                    </div>
                  )}

                  {canEditSimpleAmount &&
                    (voucher.voucherType === "RECEIPT" ||
                      voucher.voucherType === "PAYMENT") && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t pt-3">
                        <div>
                          <Label className="text-xs">
                            {voucher.voucherType === "RECEIPT"
                              ? "Received Into (Cash / Bank)"
                              : "Paid From (Cash / Bank)"}
                          </Label>
                          <SearchableSelect
                            value={editCashBankAccountId}
                            onValueChange={setEditCashBankAccountId}
                            placeholder="Select Cash / Bank..."
                            searchPlaceholder="Search account..."
                            required
                            options={accounts
                              .filter((a) => a.subGroup === "CASH" || a.subGroup === "BANK")
                              .map((a) => ({
                                value: a.id,
                                label: `${a.code} — ${a.name}`,
                              }))}
                          />
                        </div>
                        <div>
                          <Label className="text-xs">
                            {voucher.voucherType === "RECEIPT"
                              ? "Received From"
                              : "Paid To"}
                          </Label>
                          <SearchableSelect
                            value={editTargetKind}
                            onValueChange={(v) => {
                              const next = (v as "PARTY" | "LEDGER") || "PARTY";
                              setEditTargetKind(next);
                              setEditPartyId("");
                              setEditCounterAccountId("");
                            }}
                            clearable={false}
                            options={[
                              { value: "PARTY", label: "Party (Customer / Supplier)" },
                              { value: "LEDGER", label: "Other Ledger Account" },
                            ]}
                          />
                        </div>
                        {editTargetKind === "PARTY" ? (
                          <div>
                            <Label className="text-xs">Party</Label>
                            <SearchableSelect
                              value={editPartyId}
                              onValueChange={(v) => {
                                setEditPartyId(v);
                                const p = parties.find((x) => x.id === v);
                                if (p) setEditCounterAccountId(p.accountId);
                              }}
                              placeholder="Select party..."
                              searchPlaceholder="Search party..."
                              required
                              options={parties.map((p) => ({
                                value: p.id,
                                label: `${p.name} (${formatEnumLabel(p.partyType)})`,
                              }))}
                            />
                          </div>
                        ) : (
                          <div>
                            <Label className="text-xs">Ledger Account</Label>
                            <SearchableSelect
                              value={editCounterAccountId}
                              onValueChange={setEditCounterAccountId}
                              placeholder="Select account..."
                              searchPlaceholder="Search account..."
                              required
                              options={accounts
                                .filter(
                                  (a) =>
                                    a.subGroup !== "CASH" &&
                                    a.subGroup !== "BANK" &&
                                    !a.isPartyControl
                                )
                                .map((a) => ({
                                  value: a.id,
                                  label: `${a.code} — ${a.name}`,
                                }))}
                            />
                          </div>
                        )}
                      </div>
                    )}

                  <div>
                    <Label className="text-xs">Narration</Label>
                    <Textarea
                      rows={2}
                      value={editNarration}
                      onChange={(e) => setEditNarration(e.target.value)}
                      placeholder="Optional notes..."
                    />
                  </div>

                  {voucher.purchasedPhones.length > 0 && (
                    <div className="space-y-2 border-t pt-3">
                      <div className="text-xs font-semibold text-foreground/85">
                        Purchased Phone Units (Color &amp; Condition Notes)
                      </div>
                      {voucher.purchasedPhones.map((p) => (
                        <div
                          key={p.id}
                          className="grid grid-cols-1 md:grid-cols-4 gap-2 items-center bg-muted/50 p-2 rounded-md border"
                        >
                          <div className="text-xs">
                            <div className="font-medium">{p.itemMaster.name}</div>
                            <div className="font-mono text-muted-foreground">{p.imei}</div>
                          </div>
                          <div>
                            <Label className="text-xs">Color</Label>
                            <Input
                              className="h-8"
                              value={phoneEdits[p.id]?.color ?? ""}
                              onChange={(e) =>
                                setPhoneEdits((prev) => ({
                                  ...prev,
                                  [p.id]: {
                                    ...prev[p.id],
                                    color: e.target.value,
                                  },
                                }))
                              }
                              placeholder="e.g. Black"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <Label className="text-xs">Condition Notes</Label>
                            <Input
                              className="h-8"
                              value={phoneEdits[p.id]?.conditionNotes ?? ""}
                              onChange={(e) =>
                                setPhoneEdits((prev) => ({
                                  ...prev,
                                  [p.id]: {
                                    ...prev[p.id],
                                    conditionNotes: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Condition notes..."
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={() => setEditing(false)}
                      className="gap-1"
                    >
                      <X className="w-3.5 h-3.5" /> Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={saving}
                      className="gap-1"
                    >
                      <Save className="w-3.5 h-3.5" />{" "}
                      {saving ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <div className="text-xs text-muted-foreground">Date</div>
                    <div className="font-medium">
                      {voucher.voucherDate.slice(0, 10)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Party</div>
                    <div className="font-medium">
                      {voucher.party ? (
                        <>
                          {voucher.party.name}{" "}
                          <span className="text-xs text-muted-foreground">
                            (State {voucher.party.stateCode})
                          </span>
                        </>
                      ) : (
                        "—"
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Reference No.</div>
                    <div className="font-medium">
                      {voucher.referenceNo || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Total Amount</div>
                    <div className="font-bold text-base tabular-nums">
                      {fmt(voucher.totalPaise)}
                    </div>
                  </div>
                  {voucher.narration && (
                    <div className="col-span-2 md:col-span-4">
                      <div className="text-xs text-muted-foreground">Narration</div>
                      <div className="text-foreground/85">{voucher.narration}</div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {voucher.purchaseLines.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Purchase Items</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead>IMEI</TableHead>
                      <TableHead>Color</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Rate</TableHead>
                      {isGstRegistered && <TableHead className="text-right">GST</TableHead>}
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {voucher.purchaseLines.map((pl) => {
                      const unit = voucher.purchasedPhones.find(
                        (u) => u.imei === pl.imei
                      );
                      return (
                        <TableRow key={pl.id}>
                          <TableCell className="font-medium">
                            {pl.itemMaster.name}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {pl.imei || "—"}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {unit?.color || "—"}
                          </TableCell>
                          <TableCell className="text-right">{pl.quantity}</TableCell>
                          <TableCell className="text-right">
                            {fmt(pl.unitPricePaise)}
                          </TableCell>
                          {isGstRegistered && (
                            <TableCell className="text-right">
                              {(pl.gstRateBps / 100).toFixed(0)}%
                            </TableCell>
                          )}
                          <TableCell className="text-right font-semibold">
                            {fmt(pl.totalPaise)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {voucher.saleLines.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Sale Items</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead>IMEI</TableHead>
                      <TableHead>Color</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Rate</TableHead>
                      {isGstRegistered && <TableHead className="text-right">GST</TableHead>}
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {voucher.saleLines.map((sl) => (
                      <TableRow key={sl.id}>
                        <TableCell className="font-medium">
                          {sl.itemMaster.name}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {sl.imei || "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {(sl.imei &&
                            voucher.soldPhones?.find((p) => p.imei === sl.imei)
                              ?.color) ||
                            "—"}
                        </TableCell>
                        <TableCell className="text-right">{sl.quantity}</TableCell>
                        <TableCell className="text-right">
                          {fmt(sl.unitPricePaise)}
                        </TableCell>
                        {isGstRegistered && (
                          <TableCell className="text-right">
                            {(sl.gstRateBps / 100).toFixed(0)}%
                          </TableCell>
                        )}
                        <TableCell className="text-right font-semibold">
                          {fmt(sl.totalPaise)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ledger Entries</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Account</TableHead>
                    <TableHead>Party</TableHead>
                    <TableHead className="text-right">Debit</TableHead>
                    <TableHead className="text-right">Credit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {voucher.ledgerEntries.map((le) => (
                    <TableRow key={le.id}>
                      <TableCell>
                        <span className="font-mono text-xs text-muted-foreground mr-1.5">
                          {le.account.code}
                        </span>
                        {le.account.name}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {le.party?.name ?? "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {fmt(le.debitPaise)}
                      </TableCell>
                      <TableCell className="text-right">
                        {fmt(le.creditPaise)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
