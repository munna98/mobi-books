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
  const [lastPostedNumber, setLastPostedNumber] = useState<string | null>(null);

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
        const msg = data.error || "Failed to post contra voucher";
        setError(msg);
        toast.error("Contra failed", msg);
      } else {
        setLastPostedNumber(data.voucher.voucherNumber);
        setSuccessMsg(`Posted ${data.voucher.voucherNumber} successfully.`);
        toast.success(`Posted ${data.voucher.voucherNumber}`);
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
      <VoucherNav voucherType="CONTRA" lastPostedNumber={lastPostedNumber} />

      <div>
        <h1 className="text-2xl font-bold tracking-tight">Contra Voucher</h1>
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
                <SearchableSelect
                  id="fromAcc"
                  value={fromAccountId}
                  onValueChange={(v) => setFromAccountId(v)}
                  placeholder="-- Select Account --"
                  searchPlaceholder="Search account..."
                  required
                  options={accounts.map((a) => ({
                    value: a.id,
                    label: `${a.code} — ${a.name}`,
                  }))}
                />
              </div>
              <div>
                <Label htmlFor="toAcc">To Account (Destination)</Label>
                <SearchableSelect
                  id="toAcc"
                  value={toAccountId}
                  onValueChange={(v) => setToAccountId(v)}
                  placeholder="-- Select Account --"
                  searchPlaceholder="Search account..."
                  required
                  options={accounts.map((a) => ({
                    value: a.id,
                    label: `${a.code} — ${a.name}`,
                  }))}
                />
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
