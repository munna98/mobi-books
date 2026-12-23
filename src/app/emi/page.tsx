"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface EmiRow {
  id: string;
  principalPaise: string;
  receivedPaise: string;
  chargesPaise: string;
  isSettled: boolean;
  financeCompany: { name: string };
  saleVoucher: { voucherNumber: string; voucherDate: string };
  settlementVoucher: { voucherNumber: string } | null;
}

interface Account {
  id: string;
  name: string;
  subGroup: string;
}

function fmt(p: string) {
  const n = BigInt(p);
  return `₹${Number(n / 100n).toLocaleString("en-IN")}.${(n % 100n)
    .toString()
    .padStart(2, "0")}`;
}

export default function EmiSettlementPage() {
  const [records, setRecords] = useState<EmiRow[]>([]);
  const [bankAccounts, setBankAccounts] = useState<Account[]>([]);
  const [voucherDate, setVoucherDate] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [bankAccountId, setBankAccountId] = useState("");
  const [receivedRupees, setReceivedRupees] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function loadData() {
    const [eData, aData] = await Promise.all([
      fetch("/api/emi").then((r) => r.json()),
      fetch("/api/accounts").then((r) => r.json()),
    ]);
    setRecords(eData.records ?? []);
    const banks = (aData.accounts ?? []).filter(
      (a: Account) => a.subGroup === "BANK" || a.subGroup === "CASH"
    );
    setBankAccounts(banks);
    if (banks.length > 0 && !bankAccountId) setBankAccountId(banks[0].id);
  }

  useEffect(() => {
    setVoucherDate(new Date().toISOString().slice(0, 10));
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pending = records.filter((r) => !r.isSettled);
  const selectedRec = pending.find((r) => r.id === selectedId);
  const principalRupees = selectedRec ? Number(selectedRec.principalPaise) / 100 : 0;
  const charges = selectedRec
    ? Math.max(0, principalRupees - (Number(receivedRupees) || 0))
    : 0;

  async function handleSettle(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/emi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emiRecordId: selectedId,
          voucherDate,
          bankAccountId,
          receivedRupees,
          referenceNo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to settle EMI");
      } else {
        setSuccessMsg(
          `Settled via ${data.voucher.voucherNumber}. Processing charges booked to expense.`
        );
        setSelectedId("");
        setReceivedRupees("");
        setReferenceNo("");
        await loadData();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">EMI Settlement</h1>
        <p className="text-sm text-slate-600">
          Record finance company payouts net of processing charges.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Settle Pending EMI</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSettle} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <Label>Pending EMI Bill</Label>
                <Select
                  value={selectedId}
                  onValueChange={(val) => {
                    const id = val ?? "";
                    setSelectedId(id);
                    const rec = pending.find((r) => r.id === id);
                    if (rec) {
                      setReceivedRupees((Number(rec.principalPaise) / 100).toFixed(2));
                    }
                  }}
                  required
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="-- Select EMI --">
                      {(() => {
                        const r = pending.find((x) => x.id === selectedId);
                        return r
                          ? `${r.saleVoucher.voucherNumber} — ${r.financeCompany.name} (${fmt(r.principalPaise)})`
                          : null;
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {pending.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.saleVoucher.voucherNumber} — {r.financeCompany.name} ({fmt(r.principalPaise)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Settlement Date</Label>
                <Input
                  type="date"
                  value={voucherDate}
                  onChange={(e) => setVoucherDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label>Received Into Bank</Label>
                <Select
                  value={bankAccountId}
                  onValueChange={(v) => setBankAccountId(v ?? "")}
                  required
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="-- Select Bank --">
                      {bankAccounts.find((a) => a.id === bankAccountId)?.name ?? null}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {bankAccounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Net Amount Received (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={receivedRupees}
                  onChange={(e) => setReceivedRupees(e.target.value)}
                  required
                />
              </div>
            </div>

            {selectedRec && (
              <div className="text-sm bg-slate-50 border rounded p-3 flex flex-wrap gap-6">
                <span>
                  Principal Due: <strong>₹{principalRupees.toFixed(2)}</strong>
                </span>
                <span>
                  Processing Charges (Expense):{" "}
                  <strong className="text-amber-700">₹{charges.toFixed(2)}</strong>
                </span>
              </div>
            )}

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={submitting || !selectedId}>
                {submitting ? "Settling..." : "Settle EMI"}
              </Button>
              {error && <span className="text-sm text-red-600">{error}</span>}
              {successMsg && (
                <span className="text-sm text-emerald-700 font-medium">{successMsg}</span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">EMI Register ({records.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Finance Co</TableHead>
                <TableHead className="text-right">Principal</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="text-right">Charges</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">{r.saleVoucher.voucherNumber}</TableCell>
                  <TableCell>{r.financeCompany.name}</TableCell>
                  <TableCell className="text-right">{fmt(r.principalPaise)}</TableCell>
                  <TableCell className="text-right">{fmt(r.receivedPaise)}</TableCell>
                  <TableCell className="text-right">{fmt(r.chargesPaise)}</TableCell>
                  <TableCell>
                    <Badge variant={r.isSettled ? "success" : "warning"}>
                      {r.isSettled ? "Settled" : "Pending"}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
