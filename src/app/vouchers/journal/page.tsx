"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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
import { Plus, Trash2 } from "lucide-react";

interface Account {
  id: string;
  code: string;
  name: string;
  isPartyControl: boolean;
}

interface Party {
  id: string;
  name: string;
}

interface JournalLine {
  accountId: string;
  partyId: string;
  debitRupees: string;
  creditRupees: string;
  narration: string;
}

export default function JournalPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [voucherDate, setVoucherDate] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [narration, setNarration] = useState("");
  const [lines, setLines] = useState<JournalLine[]>([
    { accountId: "", partyId: "", debitRupees: "", creditRupees: "", narration: "" },
    { accountId: "", partyId: "", debitRupees: "", creditRupees: "", narration: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setVoucherDate(new Date().toISOString().slice(0, 10));
    Promise.all([
      fetch("/api/accounts").then((r) => r.json()),
      fetch("/api/parties").then((r) => r.json()),
    ]).then(([accData, partyData]) => {
      setAccounts(accData.accounts ?? []);
      setParties(partyData.parties ?? []);
    });
  }, []);

  function updateLine(idx: number, patch: Partial<JournalLine>) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function addLine() {
    setLines((prev) => [
      ...prev,
      { accountId: "", partyId: "", debitRupees: "", creditRupees: "", narration: "" },
    ]);
  }

  function removeLine(idx: number) {
    if (lines.length <= 2) return;
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  const totalDebitPaise = lines.reduce(
    (s, l) => s + Math.round((Number(l.debitRupees) || 0) * 100),
    0
  );
  const totalCreditPaise = lines.reduce(
    (s, l) => s + Math.round((Number(l.creditRupees) || 0) * 100),
    0
  );
  const isBalanced = totalDebitPaise > 0 && totalDebitPaise === totalCreditPaise;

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
          voucherType: "JOURNAL",
          voucherDate,
          referenceNo,
          narration,
          lines,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to post journal voucher");
      } else {
        setSuccessMsg(`Posted ${data.voucher.voucherNumber} successfully.`);
        setReferenceNo("");
        setNarration("");
        setLines([
          { accountId: "", partyId: "", debitRupees: "", creditRupees: "", narration: "" },
          { accountId: "", partyId: "", debitRupees: "", creditRupees: "", narration: "" },
        ]);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Journal Voucher (Dr / Cr)</h1>
        <p className="text-sm text-slate-600">
          Manual double-entry voucher. Total Debit must equal Total Credit.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">New Journal Entry</CardTitle>
          <Badge variant={isBalanced ? "success" : "destructive"}>
            {isBalanced ? "Balanced" : "Unbalanced"}
          </Badge>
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
                <Label htmlFor="referenceNo">Reference No. (optional)</Label>
                <Input
                  id="referenceNo"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                />
              </div>
            </div>

            <div className="overflow-x-auto border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ledger Account</TableHead>
                    <TableHead>Party (if control)</TableHead>
                    <TableHead className="w-32 text-right">Debit (₹)</TableHead>
                    <TableHead className="w-32 text-right">Credit (₹)</TableHead>
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((line, idx) => {
                    const selectedAcc = accounts.find((a) => a.id === line.accountId);
                    return (
                      <TableRow key={idx}>
                        <TableCell>
                          <Select
                            value={line.accountId}
                            onValueChange={(v) =>
                              updateLine(idx, { accountId: v ?? "", partyId: "" })
                            }
                            required
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="-- Select Account --">
                                {selectedAcc
                                  ? `${selectedAcc.code} — ${selectedAcc.name}`
                                  : null}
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
                        </TableCell>
                        <TableCell>
                          <Select
                            value={line.partyId}
                            disabled={!selectedAcc?.isPartyControl}
                            onValueChange={(v) => updateLine(idx, { partyId: v ?? "" })}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue
                                placeholder={
                                  selectedAcc?.isPartyControl ? "-- Select Party --" : "N/A"
                                }
                              >
                                {parties.find((p) => p.id === line.partyId)?.name ?? null}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {parties.map((p) => (
                                <SelectItem key={p.id} value={p.id}>
                                  {p.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            className="text-right"
                            placeholder="0.00"
                            value={line.debitRupees}
                            onChange={(e) =>
                              updateLine(idx, {
                                debitRupees: e.target.value,
                                creditRupees: e.target.value ? "" : line.creditRupees,
                              })
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            className="text-right"
                            placeholder="0.00"
                            value={line.creditRupees}
                            onChange={(e) =>
                              updateLine(idx, {
                                creditRupees: e.target.value,
                                debitRupees: e.target.value ? "" : line.debitRupees,
                              })
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={lines.length <= 2}
                            onClick={() => removeLine(idx)}
                          >
                            <Trash2 className="w-4 h-4 text-slate-500" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  <TableRow className="bg-slate-50 font-semibold">
                    <TableCell colSpan={2} className="text-right">
                      Totals
                    </TableCell>
                    <TableCell className="text-right">
                      ₹{(totalDebitPaise / 100).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right">
                      ₹{(totalCreditPaise / 100).toFixed(2)}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            <div className="flex justify-between items-center">
              <Button type="button" variant="outline" size="sm" onClick={addLine}>
                <Plus className="w-4 h-4 mr-1" /> Add Row
              </Button>
            </div>

            <div>
              <Label htmlFor="narration">Narration</Label>
              <Textarea
                id="narration"
                rows={2}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Reason for journal entry"
              />
            </div>

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={submitting}>
                {submitting ? "Posting..." : "Post Journal"}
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
