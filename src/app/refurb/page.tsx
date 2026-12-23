"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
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

interface UsedPhone {
  id: string;
  imei: string;
  color: string | null;
  purchaseCostPaise: string;
  refurbCostPaise: string;
  itemMaster: { name: string };
}

interface PartItem {
  id: string;
  name: string;
  stockQty: number;
}

interface Account {
  id: string;
  name: string;
  subGroup: string;
}

interface RefurbLog {
  id: string;
  costPaise: string;
  description: string;
  partQuantity: number;
  phoneUnit: { imei: string; itemMaster: { name: string } };
  voucher: { voucherNumber: string; voucherDate: string };
  partItem: { name: string } | null;
}

function fmt(p: string) {
  const n = BigInt(p);
  return `₹${Number(n / 100n).toLocaleString("en-IN")}.${(n % 100n)
    .toString()
    .padStart(2, "0")}`;
}

export default function RefurbPage() {
  const [voucherDate, setVoucherDate] = useState("");
  const [usedPhones, setUsedPhones] = useState<UsedPhone[]>([]);
  const [parts, setParts] = useState<PartItem[]>([]);
  const [cashBank, setCashBank] = useState<Account[]>([]);
  const [entries, setEntries] = useState<RefurbLog[]>([]);

  const [phoneUnitId, setPhoneUnitId] = useState("");
  const [mode, setMode] = useState<"CASH_BANK" | "STOCK_PART">("CASH_BANK");
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [costRupees, setCostRupees] = useState("");
  const [partItemId, setPartItemId] = useState("");
  const [partQuantity, setPartQuantity] = useState("1");
  const [description, setDescription] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function loadAll() {
    const [uData, pData, aData, rData] = await Promise.all([
      fetch("/api/stock/imeis?status=IN_STOCK&itemType=USED_PHONE").then((r) => r.json()),
      fetch("/api/items?itemType=ACCESSORY").then((r) => r.json()),
      fetch("/api/accounts").then((r) => r.json()),
      fetch("/api/refurb").then((r) => r.json()),
    ]);
    setUsedPhones(uData.units ?? []);
    setParts(pData.items ?? []);
    const cb = (aData.accounts ?? []).filter(
      (a: Account) => a.subGroup === "CASH" || a.subGroup === "BANK"
    );
    setCashBank(cb);
    if (cb.length > 0 && !cashBankAccountId) setCashBankAccountId(cb[0].id);
    setEntries(rData.entries ?? []);
  }

  useEffect(() => {
    setVoucherDate(new Date().toISOString().slice(0, 10));
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/refurb", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phoneUnitId,
          voucherDate,
          mode,
          cashBankAccountId: mode === "CASH_BANK" ? cashBankAccountId : undefined,
          costRupees: mode === "CASH_BANK" ? costRupees : undefined,
          partItemId: mode === "STOCK_PART" ? partItemId : undefined,
          partQuantity: mode === "STOCK_PART" ? Number(partQuantity) : undefined,
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add refurb cost");
      } else {
        setMsg(`Refurb cost added (${data.voucher.voucherNumber}). Phone cost updated!`);
        setCostRupees("");
        setDescription("");
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Used Phone Refurbishment</h1>
        <p className="text-sm text-slate-600">
          Add battery, display, or repair cost to an in-stock used phone. Automatically
          updates Margin Scheme cost.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Refurb Cost</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <Label>Used Phone (In Stock)</Label>
                <SearchableSelect
                  className="h-10"
                  value={phoneUnitId}
                  onValueChange={setPhoneUnitId}
                  placeholder="-- Choose Phone --"
                  searchPlaceholder="Search IMEI or model..."
                  options={usedPhones.map((u) => {
                    const total = (
                      BigInt(u.purchaseCostPaise) + BigInt(u.refurbCostPaise)
                    ).toString();
                    return {
                      value: u.id,
                      label: `${u.imei} — ${u.itemMaster.name}${u.color ? ` · ${u.color}` : ""} (Cost: ${fmt(total)})`,
                      keywords: `${u.imei} ${u.itemMaster.name} ${u.color ?? ""}`,
                    };
                  })}
                  required
                />
              </div>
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
              <div>
                <Label>Cost Source</Label>
                <Select
                  value={mode}
                  onValueChange={(v) => setMode((v as "CASH_BANK" | "STOCK_PART") ?? "CASH_BANK")}
                >
                  <SelectTrigger className="w-full h-10!">
                    <SelectValue>
                      {mode === "CASH_BANK" ? "Paid Cash / Bank" : "Part Used from Stock"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASH_BANK">Paid Cash / Bank</SelectItem>
                    <SelectItem value="STOCK_PART">Part Used from Stock</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {mode === "CASH_BANK" ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <Label>Paid From</Label>
                  <Select
                    value={cashBankAccountId}
                    onValueChange={(v) => setCashBankAccountId(v ?? "")}
                  >
                    <SelectTrigger className="w-full h-10!">
                      <SelectValue placeholder="-- Select Account --">
                        {cashBank.find((a) => a.id === cashBankAccountId)?.name ?? null}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {cashBank.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Refurb Amount (₹)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="1"
                    className="h-10"
                    value={costRupees}
                    onChange={(e) => setCostRupees(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label>Work Done</Label>
                  <Input
                    className="h-10"
                    placeholder="e.g. New battery + screen polish"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    required
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <Label>Part from Stock</Label>
                  <SearchableSelect
                    className="h-10"
                    value={partItemId}
                    onValueChange={setPartItemId}
                    placeholder="-- Choose Part --"
                    searchPlaceholder="Search part..."
                    options={parts.map((p) => ({
                      value: p.id,
                      label: `${p.name} (Stock: ${p.stockQty})`,
                    }))}
                    required
                  />
                </div>
                <div>
                  <Label>Qty</Label>
                  <Input
                    type="number"
                    min="1"
                    className="h-10"
                    value={partQuantity}
                    onChange={(e) => setPartQuantity(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label>Work Done</Label>
                  <Input
                    className="h-10"
                    placeholder="e.g. Replaced battery"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <Button type="submit" className="h-10" disabled={busy}>
                {busy ? "Saving..." : "Add Refurb Cost"}
              </Button>
              {error && <span className="text-sm text-red-600">{error}</span>}
              {msg && <span className="text-sm text-emerald-700 font-medium">{msg}</span>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Refurbishment History</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Voucher</TableHead>
                <TableHead>IMEI / Model</TableHead>
                <TableHead>Work Done</TableHead>
                <TableHead className="text-right">Cost Added</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>{e.voucher.voucherDate.slice(0, 10)}</TableCell>
                  <TableCell className="font-mono text-xs">{e.voucher.voucherNumber}</TableCell>
                  <TableCell>
                    <div className="font-medium">{e.phoneUnit.itemMaster.name}</div>
                    <div className="font-mono text-xs text-slate-500">{e.phoneUnit.imei}</div>
                  </TableCell>
                  <TableCell>{e.description}</TableCell>
                  <TableCell className="text-right font-semibold">{fmt(e.costPaise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
