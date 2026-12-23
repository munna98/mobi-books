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

interface SaleVoucher {
  id: string;
  voucherNumber: string;
  voucherDate: string;
  totalPaise: string;
  party: { name: string } | null;
}

interface Account {
  id: string;
  name: string;
  subGroup: string;
}

export default function CreditNotePage() {
  const [voucherDate, setVoucherDate] = useState("");
  const [sales, setSales] = useState<SaleVoucher[]>([]);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);
  const [originalSaleVoucherId, setOriginalSaleVoucherId] = useState("");
  const [refundMode, setRefundMode] = useState<"REVERSAL_SPLIT" | "CASH_BANK" | "PARTY">("REVERSAL_SPLIT");
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [narration, setNarration] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastPostedNumber, setLastPostedNumber] = useState<string | null>(null);

  useEffect(() => {
    setVoucherDate(new Date().toISOString().slice(0, 10));
    Promise.all([
      fetch("/api/sales").then((r) => r.json()),
      fetch("/api/accounts").then((r) => r.json()),
    ]).then(([sData, aData]) => {
      setSales(sData.sales ?? []);
      const cb = (aData.accounts ?? []).filter(
        (a: Account) => a.subGroup === "CASH" || a.subGroup === "BANK"
      );
      setCashBankAccounts(cb);
      if (cb.length > 0) setCashBankAccountId(cb[0].id);
    });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/credit-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voucherDate,
          originalSaleVoucherId,
          refundMode,
          cashBankAccountId: refundMode === "CASH_BANK" ? cashBankAccountId : undefined,
          narration,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Failed to post credit note";
        setError(msg);
        toast.error("Customer return failed", msg);
      } else {
        setLastPostedNumber(data.voucher.voucherNumber);
        setSuccessMsg(`Posted ${data.voucher.voucherNumber}. Sale reversed & stock restored.`);
        toast.success(`Posted ${data.voucher.voucherNumber}`, "Sale reversed & stock restored.");
        setNarration("");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <VoucherNav voucherType="CREDIT_NOTE" lastPostedNumber={lastPostedNumber} />

      <div>
        <h1 className="text-2xl font-bold tracking-tight">Credit Note (Sales Return)</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New Sales Return</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Return Date</Label>
                <Input
                  type="date"
                  value={voucherDate}
                  onChange={(e) => setVoucherDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label>Original Sales Invoice</Label>
                <SearchableSelect
                  value={originalSaleVoucherId}
                  onValueChange={(v) => setOriginalSaleVoucherId(v)}
                  placeholder="-- Select Invoice --"
                  searchPlaceholder="Search invoice or customer..."
                  required
                  options={sales.map((s) => ({
                    value: s.id,
                    label: `${s.voucherNumber} (${s.voucherDate.slice(0, 10)}) — ₹${(Number(s.totalPaise) / 100).toFixed(2)}${s.party ? ` — ${s.party.name}` : ""}`,
                    keywords: `${s.voucherNumber} ${s.party?.name ?? ""}`,
                  }))}
                />
              </div>
              <div>
                <Label>Refund / Reversal Mode</Label>
                <SearchableSelect
                  value={refundMode}
                  onValueChange={(v) =>
                    setRefundMode(
                      (v as "REVERSAL_SPLIT" | "CASH_BANK" | "PARTY") ||
                        "REVERSAL_SPLIT"
                    )
                  }
                  options={[
                    {
                      value: "REVERSAL_SPLIT",
                      label: "Reverse Original Split (Cash/EMI/Exchange)",
                    },
                    { value: "CASH_BANK", label: "Refund via Cash / Bank" },
                    { value: "PARTY", label: "Credit Customer Account" },
                  ]}
                  clearable={false}
                  minDropdownWidth={300}
                  searchPlaceholder="Search refund mode..."
                />
              </div>
            </div>

            {refundMode === "CASH_BANK" && (
              <div>
                <Label>Refund From (Cash / Bank)</Label>
                <SearchableSelect
                  value={cashBankAccountId}
                  onValueChange={(v) => setCashBankAccountId(v)}
                  placeholder="-- Select Account --"
                  searchPlaceholder="Search account..."
                  options={cashBankAccounts.map((a) => ({
                    value: a.id,
                    label: a.name,
                  }))}
                />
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
                {submitting ? "Posting..." : "Post Credit Note"}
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
