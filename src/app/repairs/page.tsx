"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { formatEnumLabel } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface JobCard {
  id: string;
  jobNumber: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  imei: string | null;
  issueDescription: string;
  status: string;
  estimatedPaise: string;
  serviceChargePaise: string;
  deliveryVoucher: { voucherNumber: string } | null;
  partsUsed: Array<{
    id: string;
    quantity: number;
    totalCostPaise: string;
    itemMaster: { name: string };
  }>;
}

interface Party {
  id: string;
  name: string;
  phone: string | null;
  partyType: string;
}

interface Item {
  id: string;
  name: string;
  stockQty: number;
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

export default function RepairsPage() {
  const [jobs, setJobs] = useState<JobCard[]>([]);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [parts, setParts] = useState<Item[]>([]);
  const [cashBank, setCashBank] = useState<Account[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [today, setToday] = useState("");

  // New Job form
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deviceModel, setDeviceModel] = useState("");
  const [imei, setImei] = useState("");
  const [issueDescription, setIssueDescription] = useState("");
  const [estimatedRupees, setEstimatedRupees] = useState("");

  // Inline action states
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<"PART" | "DELIVER" | null>(null);
  const [partItemId, setPartItemId] = useState("");
  const [partQty, setPartQty] = useState("1");
  const [serviceChargeRupees, setServiceChargeRupees] = useState("");
  const [paymentMode, setPaymentMode] = useState<"CASH_BANK" | "CREDIT">("CASH_BANK");
  const [cashBankAccountId, setCashBankAccountId] = useState("");

  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    const qs = statusFilter === "ALL" ? "" : `?status=${statusFilter}`;
    const [jData, pData, iData, aData] = await Promise.all([
      fetch(`/api/repairs${qs}`).then((r) => r.json()),
      fetch("/api/parties").then((r) => r.json()),
      fetch("/api/items?itemType=ACCESSORY").then((r) => r.json()),
      fetch("/api/accounts").then((r) => r.json()),
    ]);
    setJobs(jData.jobs ?? []);
    setCustomers(
      (pData.parties ?? []).filter(
        (p: Party) => p.partyType === "CUSTOMER" || p.partyType === "CUSTOMER_SUPPLIER"
      )
    );
    setParts(iData.items ?? []);
    const cb = (aData.accounts ?? []).filter(
      (a: Account) => a.subGroup === "CASH" || a.subGroup === "BANK"
    );
    setCashBank(cb);
    if (cb.length > 0 && !cashBankAccountId) setCashBankAccountId(cb[0].id);
  }, [statusFilter, cashBankAccountId]);

  useEffect(() => {
    setToday(new Date().toISOString().slice(0, 10));
    loadAll();
  }, [loadAll]);

  async function handleCreateJob(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/repairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: customerId || undefined,
          customerName,
          customerPhone,
          deviceModel,
          imei,
          issueDescription,
          estimatedRupees,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create job card");
      } else {
        setMsg(`Created Job Card ${data.job.jobNumber}`);
        setCustomerId("");
        setCustomerName("");
        setCustomerPhone("");
        setDeviceModel("");
        setImei("");
        setIssueDescription("");
        setEstimatedRupees("");
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    setError(null);
    setMsg(null);
    const res = await fetch(`/api/repairs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "STATUS", status }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error);
    else await loadAll();
  }

  async function handleConsumePart(e: React.FormEvent) {
    e.preventDefault();
    if (!activeJobId) return;
    setError(null);
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/repairs/${activeJobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CONSUME_PART",
          itemMasterId: partItemId,
          quantity: Number(partQty),
          voucherDate: today,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error);
      } else {
        setMsg(`Part consumed & posted (${data.voucher.voucherNumber}).`);
        setActiveJobId(null);
        setActionMode(null);
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeliver(e: React.FormEvent) {
    e.preventDefault();
    if (!activeJobId) return;
    setError(null);
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/repairs/${activeJobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "DELIVER",
          voucherDate: today,
          serviceChargeRupees,
          paymentMode,
          cashBankAccountId: paymentMode === "CASH_BANK" ? cashBankAccountId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error);
      } else {
        setMsg(`Delivered & Service Invoice ${data.voucher.voucherNumber} posted!`);
        setActiveJobId(null);
        setActionMode(null);
        setServiceChargeRupees("");
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Repair Job Cards</h1>
        <p className="text-sm text-slate-600">
          Track phone repairs from intake to delivery, consume parts from stock, and auto-bill GST.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}
      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 font-medium">
          {msg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New Repair Intake</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateJob} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label>Saved Customer (optional)</Label>
              <Select
                value={customerId || "__walkin__"}
                onValueChange={(val) => {
                  const id = val === "__walkin__" || val == null ? "" : val;
                  setCustomerId(id);
                  const c = customers.find((x) => x.id === id);
                  if (c) {
                    setCustomerName(c.name);
                    if (c.phone) setCustomerPhone(c.phone);
                  }
                }}
              >
                <SelectTrigger className="w-full h-10!">
                  <SelectValue>
                    {customers.find((c) => c.id === customerId)?.name ?? "Walk-in Customer"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__walkin__">Walk-in Customer</SelectItem>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Customer Name</Label>
              <Input
                className="h-10"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required
              />
            </div>
            <div>
              <Label>Phone Number</Label>
              <Input
                className="h-10"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                required
              />
            </div>
            <div>
              <Label>Device Model</Label>
              <Input
                className="h-10"
                placeholder="e.g. iPhone 14 Pro"
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                required
              />
            </div>
            <div>
              <Label>IMEI (optional)</Label>
              <Input
                className="h-10 font-mono"
                value={imei}
                onChange={(e) => setImei(e.target.value)}
              />
            </div>
            <div>
              <Label>Estimate (₹, optional)</Label>
              <Input
                type="number"
                step="0.01"
                className="h-10"
                value={estimatedRupees}
                onChange={(e) => setEstimatedRupees(e.target.value)}
              />
            </div>
            <div className="md:col-span-3">
              <Label>Problem / Issue Description</Label>
              <Textarea
                rows={2}
                placeholder="Cracked screen, battery drain, charging port..."
                value={issueDescription}
                onChange={(e) => setIssueDescription(e.target.value)}
                required
              />
            </div>
            <div className="md:col-span-3">
              <Button type="submit" className="h-10" disabled={busy}>
                Create Job Card
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="flex gap-1.5 flex-wrap">
        {["ALL", "RECEIVED", "IN_REPAIR", "READY", "DELIVERED"].map((s) => (
          <Button
            key={s}
            type="button"
            size="sm"
            variant={statusFilter === s ? "default" : "outline"}
            onClick={() => setStatusFilter(s)}
          >
            {formatEnumLabel(s)}
          </Button>
        ))}
      </div>

      <div className="space-y-3">
        {jobs.map((job) => (
          <Card key={job.id}>
            <CardContent className="pt-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm">{job.jobNumber}</span>
                    <Badge
                      variant={
                        (
                          {
                            DELIVERED: "success",
                            READY: "info",
                            IN_REPAIR: "warning",
                            RECEIVED: "neutral",
                          } as const
                        )[job.status] ?? "neutral"
                      }
                    >
                      {formatEnumLabel(job.status)}
                    </Badge>
                    {job.deliveryVoucher && (
                      <Badge variant="outline" className="font-mono text-xs">
                        Bill: {job.deliveryVoucher.voucherNumber} ({fmt(job.serviceChargePaise)})
                      </Badge>
                    )}
                  </div>
                  <div className="font-semibold mt-1">
                    {job.deviceModel} — {job.customerName} ({job.customerPhone})
                  </div>
                  <div className="text-sm text-slate-600">{job.issueDescription}</div>
                </div>

                {job.status !== "DELIVERED" && (
                  <div className="flex flex-wrap gap-2">
                    {job.status === "RECEIVED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateStatus(job.id, "IN_REPAIR")}
                      >
                        Start Repair
                      </Button>
                    )}
                    {job.status === "IN_REPAIR" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateStatus(job.id, "READY")}
                      >
                        Mark Ready
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setActiveJobId(job.id);
                        setActionMode("PART");
                      }}
                    >
                      + Use Part
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setActiveJobId(job.id);
                        setActionMode("DELIVER");
                        if (Number(job.estimatedPaise) > 0) {
                          setServiceChargeRupees(
                            (Number(job.estimatedPaise) / 100).toFixed(2)
                          );
                        }
                      }}
                    >
                      Deliver &amp; Bill
                    </Button>
                  </div>
                )}
              </div>

              {job.partsUsed.length > 0 && (
                <div className="text-xs bg-slate-50 rounded p-2 border">
                  <strong>Parts Consumed:</strong>{" "}
                  {job.partsUsed
                    .map((p) => `${p.itemMaster.name} × ${p.quantity} (${fmt(p.totalCostPaise)})`)
                    .join(", ")}
                </div>
              )}

              {activeJobId === job.id && actionMode === "PART" && (
                <form
                  onSubmit={handleConsumePart}
                  className="p-3 bg-sky-50 border border-sky-200 rounded-lg grid grid-cols-1 md:grid-cols-4 gap-2 items-end"
                >
                  <div className="md:col-span-2">
                    <Label className="text-xs">Part from Stock</Label>
                    <SearchableSelect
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
                    <Label className="text-xs">Qty</Label>
                    <Input
                      type="number"
                      min="1"
                      className="h-9 bg-white"
                      value={partQty}
                      onChange={(e) => setPartQty(e.target.value)}
                      required
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={busy}>
                      Consume
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setActiveJobId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              )}

              {activeJobId === job.id && actionMode === "DELIVER" && (
                <form
                  onSubmit={handleDeliver}
                  className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg grid grid-cols-1 md:grid-cols-4 gap-2 items-end"
                >
                  <div>
                    <Label className="text-xs">Total Bill Incl. GST (₹)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="1"
                      className="h-9 bg-white"
                      value={serviceChargeRupees}
                      onChange={(e) => setServiceChargeRupees(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Payment</Label>
                    <Select
                      value={paymentMode}
                      onValueChange={(v) =>
                        setPaymentMode((v as "CASH_BANK" | "CREDIT") ?? "CASH_BANK")
                      }
                    >
                      <SelectTrigger className="w-full h-9! bg-background">
                        <SelectValue>
                          {paymentMode === "CASH_BANK"
                            ? "Paid Now (Cash/UPI/Bank)"
                            : "Credit (Customer Udhaar)"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="CASH_BANK">Paid Now (Cash/UPI/Bank)</SelectItem>
                        <SelectItem value="CREDIT">Credit (Customer Udhaar)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {paymentMode === "CASH_BANK" && (
                    <div>
                      <Label className="text-xs">Received Into</Label>
                      <Select
                        value={cashBankAccountId}
                        onValueChange={(v) => setCashBankAccountId(v ?? "")}
                      >
                        <SelectTrigger className="w-full h-9! bg-background">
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
                  )}
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={busy}>
                      Post Service Bill
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setActiveJobId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
