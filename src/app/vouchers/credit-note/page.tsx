"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
        setError(data.error || "Failed to post credit note");
      } else {
        setSuccessMsg(`Posted ${data.voucher.voucherNumber}. Sale reversed & stock restored.`);
        setNarration("");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Credit Note (Sales Return)</h1>
        <p className="text-sm text-slate-600">
          Reverse a sales invoice and restore phone / accessory stock.
        </p>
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
                <Select
                  value={originalSaleVoucherId}
                  onValueChange={(v) => setOriginalSaleVoucherId(v ?? "")}
                  required
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="-- Select Invoice --">
                      {(() => {
                        const s = sales.find((x) => x.id === originalSaleVoucherId);
                        return s
                          ? `${s.voucherNumber} (${s.voucherDate.slice(0, 10)}) — ₹${(Number(s.totalPaise) / 100).toFixed(2)}${s.party ? ` — ${s.party.name}` : ""}`
                          : null;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {sales.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.voucherNumber} ({s.voucherDate.slice(0, 10)}) — ₹
                        {(Number(s.totalPaise) / 100).toFixed(2)}
                        {s.party ? ` — ${s.party.name}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Refund / Reversal Mode</Label>
                <Select
                  value={refundMode}
                  onValueChange={(v) =>
                    setRefundMode(
                      (v as "REVERSAL_SPLIT" | "CASH_BANK" | "PARTY") ??
                        "REVERSAL_SPLIT"
                    )
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {{
                        REVERSAL_SPLIT: "Reverse Original Split (Cash/EMI/Exchange)",
                        CASH_BANK: "Refund via Cash / Bank",
                        PARTY: "Credit Customer Account",
                      }[refundMode]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="REVERSAL_SPLIT">Reverse Original Split (Cash/EMI/Exchange)</SelectItem>
                    <SelectItem value="CASH_BANK">Refund via Cash / Bank</SelectItem>
                    <SelectItem value="PARTY">Credit Customer Account</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {refundMode === "CASH_BANK" && (
              <div>
                <Label>Refund From (Cash / Bank)</Label>
                <Select
                  value={cashBankAccountId}
                  onValueChange={(v) => setCashBankAccountId(v ?? "")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="-- Select Account --">
                      {cashBankAccounts.find((a) => a.id === cashBankAccountId)?.name ?? null}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {cashBankAccounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
                <span className="text-sm text-emerald-700 font-medium">{successMsg}</span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
