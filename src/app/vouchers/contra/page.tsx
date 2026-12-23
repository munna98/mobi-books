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

interface Account {
  id: string;
  code: string;
  name: string;
  subGroup: string;
}

export default function ContraPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [voucherDate, setVoucherDate] = useState("");
  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [narration, setNarration] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setVoucherDate(new Date().toISOString().slice(0, 10));
    fetch("/api/accounts")
      .then((r) => r.json())
      .then((data) => {
        const cashBank = (data.accounts ?? []).filter(
          (a: Account) => a.subGroup === "CASH" || a.subGroup === "BANK"
        );
        setAccounts(cashBank);
        if (cashBank.length >= 2) {
          setFromAccountId(cashBank[0].id);
          setToAccountId(cashBank[1].id);
        }
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voucherType: "CONTRA",
          voucherDate,
          fromAccountId,
          toAccountId,
          amountRupees,
          referenceNo,
          narration,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to post contra voucher");
      } else {
        setSuccessMsg(`Posted ${data.voucher.voucherNumber} successfully.`);
        setAmountRupees("");
        setReferenceNo("");
        setNarration("");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Contra Voucher</h1>
        <p className="text-sm text-slate-600">
          Transfer funds between Cash, Bank, and UPI/Card Clearing accounts.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New Cash / Bank Transfer</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="voucherDate">Date</Label>
                <Input
                  id="voucherDate"
                  type="date"
                  value={voucherDate}
                  onChange={(e) => setVoucherDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="amount">Amount (₹)</Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="fromAcc">From Account (Source)</Label>
                <Select
                  value={fromAccountId}
                  onValueChange={(v) => setFromAccountId(v ?? "")}
                  required
                >
                  <SelectTrigger id="fromAcc" className="w-full">
                    <SelectValue placeholder="-- Select Account --">
                      {(() => {
                        const a = accounts.find((x) => x.id === fromAccountId);
                        return a ? `${a.code} — ${a.name}` : null;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.code} — {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="toAcc">To Account (Destination)</Label>
                <Select
                  value={toAccountId}
                  onValueChange={(v) => setToAccountId(v ?? "")}
                  required
                >
                  <SelectTrigger id="toAcc" className="w-full">
                    <SelectValue placeholder="-- Select Account --">
                      {(() => {
                        const a = accounts.find((x) => x.id === toAccountId);
                        return a ? `${a.code} — ${a.name}` : null;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.code} — {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="referenceNo">Slip / UTR No. (optional)</Label>
              <Input
                id="referenceNo"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="narration">Narration (optional)</Label>
              <Textarea
                id="narration"
                rows={2}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={submitting}>
                {submitting ? "Posting..." : "Post Contra"}
              </Button>
              {error && <span className="text-sm text-red-600">{error}</span>}
              {successMsg && <span className="text-sm text-emerald-700 font-medium">{successMsg}</span>}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
