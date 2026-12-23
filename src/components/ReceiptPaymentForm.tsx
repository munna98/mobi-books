"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatEnumLabel } from "@/lib/utils";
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

interface Account {
  id: string;
  code: string;
  name: string;
  subGroup: string;
  isPartyControl: boolean;
}

interface Party {
  id: string;
  name: string;
  partyType: string;
  accountId: string;
}

interface PendingBill {
  voucherId: string;
  voucherNumber: string;
  voucherDate: string;
  totalPaise: string;
  allocatedPaise: string;
  pendingPaise: string;
}

function paiseStrToRupees(paiseStr: string): string {
  const n = BigInt(paiseStr);
  const rupees = n / 100n;
  const rem = (n % 100n).toString().padStart(2, "0");
  return `${rupees}.${rem}`;
}

export function ReceiptPaymentForm({ mode }: { mode: "RECEIPT" | "PAYMENT" }) {
  const isReceipt = mode === "RECEIPT";

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [voucherDate, setVoucherDate] = useState("");
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [targetKind, setTargetKind] = useState<"PARTY" | "LEDGER">("PARTY");
  const [partyId, setPartyId] = useState("");
  const [counterAccountId, setCounterAccountId] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [narration, setNarration] = useState("");

  const [pendingBills, setPendingBills] = useState<PendingBill[]>([]);
  const [allocations, setAllocations] = useState<Record<string, string>>({});

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setVoucherDate(new Date().toISOString().slice(0, 10));
    Promise.all([
      fetch("/api/accounts").then((r) => r.json()),
      fetch("/api/parties").then((r) => r.json()),
    ]).then(([accData, partyData]) => {
      const accs: Account[] = accData.accounts ?? [];
      setAccounts(accs);
      const cash = accs.find((a) => a.code === "1001") ?? accs.find((a) => a.subGroup === "CASH" || a.subGroup === "BANK");
      if (cash) setCashBankAccountId(cash.id);
      setParties(partyData.parties ?? []);
    });
  }, []);

  useEffect(() => {
    if (targetKind !== "PARTY" || !partyId) {
      setPendingBills([]);
      setAllocations({});
      return;
    }
    const p = parties.find((x) => x.id === partyId);
    if (p) setCounterAccountId(p.accountId);

    const kind = isReceipt ? "RECEIVABLE" : "PAYABLE";
    fetch(`/api/parties/${partyId}/pending-bills?kind=${kind}`)
      .then((r) => r.json())
      .then((data) => {
        setPendingBills(data.bills ?? []);
        setAllocations({});
      });
  }, [partyId, targetKind, parties, isReceipt]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const allocList = Object.entries(allocations)
        .filter(([, val]) => Number(val) > 0)
        .map(([targetVoucherId, val]) => ({
          targetVoucherId,
          allocationType: "AGAINST_BILL",
          amountRupees: val,
        }));

      const res = await fetch("/api/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voucherType: mode,
          voucherDate,
          cashBankAccountId,
          counterAccountId,
          partyId: targetKind === "PARTY" ? partyId : null,
          amountRupees,
          referenceNo,
          narration,
          allocations: allocList,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Failed to post ${mode.toLowerCase()}`);
      } else {
        setSuccessMsg(`Posted ${data.voucher.voucherNumber} successfully.`);
        setAmountRupees("");
        setReferenceNo("");
        setNarration("");
        setAllocations({});
        if (targetKind === "PARTY" && partyId) {
          const kind = isReceipt ? "RECEIVABLE" : "PAYABLE";
          const bRes = await fetch(`/api/parties/${partyId}/pending-bills?kind=${kind}`);
          const bData = await bRes.json();
          setPendingBills(bData.bills ?? []);
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  const cashBankAccounts = accounts.filter(
    (a) => a.subGroup === "CASH" || a.subGroup === "BANK"
  );
  const nonCashAccounts = accounts.filter(
    (a) => a.subGroup !== "CASH" && a.subGroup !== "BANK" && !a.isPartyControl
  );
  const selectedCashBank = cashBankAccounts.find((a) => a.id === cashBankAccountId);
  const selectedParty = parties.find((p) => p.id === partyId);
  const selectedCounterAccount = nonCashAccounts.find(
    (a) => a.id === counterAccountId
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {isReceipt ? "Receipt Voucher" : "Payment Voucher"}
        </h1>
        <p className="text-sm text-slate-600">
          {isReceipt
            ? "Record money received from customers, finance companies, or other sources."
            : "Record money paid to suppliers or for shop expenses."}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {isReceipt ? "New Receipt" : "New Payment"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                <Label htmlFor="cashBank">
                  {isReceipt ? "Received Into (Cash / Bank)" : "Paid From (Cash / Bank)"}
                </Label>
                <Select
                  value={cashBankAccountId}
                  onValueChange={(v) => setCashBankAccountId(v ?? "")}
                  required
                >
                  <SelectTrigger id="cashBank" className="w-full">
                    <SelectValue placeholder="-- Select Account --">
                      {selectedCashBank
                        ? `${selectedCashBank.code} — ${selectedCashBank.name}`
                        : null}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {cashBankAccounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.code} — {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="targetKind">
                  {isReceipt ? "Received From" : "Paid To"}
                </Label>
                <Select
                  value={targetKind}
                  onValueChange={(v) => {
                    const next = (v as "PARTY" | "LEDGER") ?? "PARTY";
                    setTargetKind(next);
                    setPartyId("");
                    setCounterAccountId("");
                  }}
                >
                  <SelectTrigger id="targetKind" className="w-full">
                    <SelectValue>
                      {targetKind === "PARTY"
                        ? "Party (Customer / Supplier / Finance Co)"
                        : "Other Ledger Account"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PARTY">Party (Customer / Supplier / Finance Co)</SelectItem>
                    <SelectItem value="LEDGER">Other Ledger Account</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {targetKind === "PARTY" ? (
                <div>
                  <Label htmlFor="party">Select Party</Label>
                  <Select
                    value={partyId}
                    onValueChange={(v) => setPartyId(v ?? "")}
                    required
                  >
                    <SelectTrigger id="party" className="w-full">
                      <SelectValue placeholder="-- Choose Party --">
                        {selectedParty
                          ? `${selectedParty.name} (${formatEnumLabel(selectedParty.partyType)})`
                          : null}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {parties.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} ({formatEnumLabel(p.partyType)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div>
                  <Label htmlFor="counterAccount">Ledger Account</Label>
                  <Select
                    value={counterAccountId}
                    onValueChange={(v) => setCounterAccountId(v ?? "")}
                    required
                  >
                    <SelectTrigger id="counterAccount" className="w-full">
                      <SelectValue placeholder="-- Choose Account --">
                        {selectedCounterAccount
                          ? `${selectedCounterAccount.code} — ${selectedCounterAccount.name}`
                          : null}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {nonCashAccounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.code} — {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div>
                <Label htmlFor="referenceNo">Reference / UTR / Cheque No.</Label>
                <Input
                  id="referenceNo"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>

            {targetKind === "PARTY" && pendingBills.length > 0 && (
              <div className="border rounded-md p-3 bg-slate-50 space-y-2">
                <div className="text-sm font-medium">
                  Bill-wise Allocation (Pending Bills)
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bill No.</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Bill Total</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead className="text-right">Allocate (₹)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingBills.map((b) => (
                      <TableRow key={b.voucherId}>
                        <TableCell className="font-mono text-xs">{b.voucherNumber}</TableCell>
                        <TableCell>{b.voucherDate.slice(0, 10)}</TableCell>
                        <TableCell className="text-right">
                          ₹{paiseStrToRupees(b.totalPaise)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          ₹{paiseStrToRupees(b.pendingPaise)}
                        </TableCell>
                        <TableCell className="text-right w-36">
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            max={paiseStrToRupees(b.pendingPaise)}
                            placeholder="0.00"
                            value={allocations[b.voucherId] ?? ""}
                            onChange={(e) =>
                              setAllocations((prev) => ({
                                ...prev,
                                [b.voucherId]: e.target.value,
                              }))
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <div>
              <Label htmlFor="narration">Narration / Notes</Label>
              <Textarea
                id="narration"
                rows={2}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Optional note"
              />
            </div>

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={submitting}>
                {submitting
                  ? "Posting..."
                  : isReceipt
                  ? "Post Receipt"
                  : "Post Payment"}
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
