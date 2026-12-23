"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { VoucherNav } from "@/components/VoucherNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { toast } from "@/components/ui/toaster";

interface Party {
  id: string;
  name: string;
  partyType: string;
}

interface Item {
  id: string;
  name: string;
  itemType: string;
  gstRateBps: number;
}

interface InStockPhone {
  id: string;
  imei: string;
  color: string | null;
  itemMasterId: string;
  purchaseCostPaise: string;
  itemMaster: { name: string; gstRateBps: number };
}

export default function DebitNotePage() {
  const [voucherDate, setVoucherDate] = useState("");
  const [suppliers, setSuppliers] = useState<Party[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [inStockPhones, setInStockPhones] = useState<InStockPhone[]>([]);

  const [supplierId, setSupplierId] = useState("");
  const [returnKind, setReturnKind] = useState<"NEW_PHONE" | "ACCESSORY">("NEW_PHONE");
  const [selectedPhoneId, setSelectedPhoneId] = useState("");
  const [accessoryItemId, setAccessoryItemId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPriceRupees, setUnitPriceRupees] = useState("");
  const [narration, setNarration] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastPostedNumber, setLastPostedNumber] = useState<string | null>(null);

  async function loadData() {
    const [pData, iData, uData] = await Promise.all([
      fetch("/api/parties").then((r) => r.json()),
      fetch("/api/items?itemType=ACCESSORY").then((r) => r.json()),
      fetch("/api/stock/imeis?status=IN_STOCK&itemType=NEW_PHONE").then((r) => r.json()),
    ]);
    setSuppliers(
      (pData.parties ?? []).filter(
        (p: Party) => p.partyType === "SUPPLIER" || p.partyType === "CUSTOMER_SUPPLIER"
      )
    );
    setItems(iData.items ?? []);
    setInStockPhones(uData.units ?? []);
  }

  useEffect(() => {
    setVoucherDate(new Date().toISOString().slice(0, 10));
    loadData();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      let line;
      if (returnKind === "NEW_PHONE") {
        const phone = inStockPhones.find((p) => p.id === selectedPhoneId);
        if (!phone) {
          setError("Select an in-stock new phone.");
          setSubmitting(false);
          return;
        }
        line = {
          itemMasterId: phone.itemMasterId,
          quantity: 1,
          unitPriceRupees: (Number(phone.purchaseCostPaise) / 100).toFixed(2),
          gstRateBps: phone.itemMaster.gstRateBps,
          imei: phone.imei,
        };
      } else {
        const acc = items.find((i) => i.id === accessoryItemId);
        if (!acc) {
          setError("Select an accessory item.");
          setSubmitting(false);
          return;
        }
        line = {
          itemMasterId: acc.id,
          quantity: Number(quantity),
          unitPriceRupees,
          gstRateBps: acc.gstRateBps,
        };
      }

      const res = await fetch("/api/debit-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voucherDate,
          supplierId,
          settlementMode: "PARTY",
          narration,
          lines: [line],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Failed to post debit note";
        setError(msg);
        toast.error("Supplier return failed", msg);
      } else {
        setLastPostedNumber(data.voucher.voucherNumber);
        setSuccessMsg(`Posted ${data.voucher.voucherNumber}. Stock & Input GST reversed.`);
        toast.success(`Posted ${data.voucher.voucherNumber}`, "Stock & Input GST reversed.");
        setSelectedPhoneId("");
        setUnitPriceRupees("");
        setNarration("");
        await loadData();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <VoucherNav voucherType="DEBIT_NOTE" lastPostedNumber={lastPostedNumber} />

      <div>
        <h1 className="text-2xl font-bold tracking-tight">Debit Note (Purchase Return)</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New Purchase Return</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Date</Label>
                <Input
                  type="date"
                  value={voucherDate}
                  onChange={(e) => setVoucherDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label>Supplier</Label>
                <SearchableSelect
                  value={supplierId}
                  onValueChange={(v) => setSupplierId(v)}
                  placeholder="-- Select Supplier --"
                  searchPlaceholder="Search supplier..."
                  required
                  options={suppliers.map((s) => ({
                    value: s.id,
                    label: s.name,
                  }))}
                />
              </div>
              <div>
                <Label>Return Type</Label>
                <SearchableSelect
                  value={returnKind}
                  onValueChange={(v) =>
                    setReturnKind((v as "NEW_PHONE" | "ACCESSORY") || "NEW_PHONE")
                  }
                  options={[
                    { value: "NEW_PHONE", label: "New Phone" },
                    { value: "ACCESSORY", label: "Accessory (by Qty)" },
                  ]}
                  clearable={false}
                  minDropdownWidth={240}
                  searchPlaceholder="Search return type..."
                />
              </div>
            </div>

            {returnKind === "NEW_PHONE" ? (
              <div>
                <Label>Select In-Stock New Phone</Label>
                <SearchableSelect
                  value={selectedPhoneId}
                  onValueChange={setSelectedPhoneId}
                  placeholder="-- Choose Phone --"
                  searchPlaceholder="Search IMEI or model..."
                  options={inStockPhones.map((p) => ({
                    value: p.id,
                    label: `${p.imei} — ${p.itemMaster.name}${p.color ? ` · ${p.color}` : ""} (₹${(
                      Number(p.purchaseCostPaise) / 100
                    ).toFixed(2)})`,
                    keywords: `${p.imei} ${p.itemMaster.name} ${p.color ?? ""}`,
                  }))}
                  required
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label>Accessory Item</Label>
                  <SearchableSelect
                    value={accessoryItemId}
                    onValueChange={setAccessoryItemId}
                    placeholder="-- Choose Accessory --"
                    searchPlaceholder="Search accessory..."
                    options={items.map((i) => ({
                      value: i.id,
                      label: i.name,
                    }))}
                    required
                  />
                </div>
                <div>
                  <Label>Return Quantity</Label>
                  <Input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label>Taxable Unit Price (₹)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={unitPriceRupees}
                    onChange={(e) => setUnitPriceRupees(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <Label>Reason / Narration</Label>
              <Textarea
                rows={2}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={submitting}>
                {submitting ? "Posting..." : "Post Debit Note"}
              </Button>
              {error && <span className="text-sm text-red-600">{error}</span>}
              {successMsg && (
                <span className="text-sm text-emerald-700 font-medium flex items-center gap-2">
                  <span>{successMsg}</span>
                  {lastPostedNumber && (
                    <Link
                      href={`/vouchers/${encodeURIComponent(lastPostedNumber)}`}
                      className="underline font-mono text-emerald-800 hover:text-emerald-950"
                    >
                      View / Edit →
                    </Link>
                  )}
                </span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
