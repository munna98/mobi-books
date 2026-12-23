"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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

interface Party {
  id: string;
  name: string;
  partyType: string;
  phone: string | null;
  gstin: string | null;
  stateCode: string;
  address: string | null;
  account: { name: string };
}

export default function PartiesPage() {
  const [parties, setParties] = useState<Party[]>([]);
  const [name, setName] = useState("");
  const [partyType, setPartyType] = useState("CUSTOMER");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [stateCode, setStateCode] = useState("27");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function loadParties() {
    const res = await fetch("/api/parties");
    const data = await res.json();
    if (res.ok) setParties(data.parties);
  }

  useEffect(() => {
    loadParties();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/parties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, partyType, phone, gstin, stateCode, address }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create party");
      } else {
        setName("");
        setPhone("");
        setGstin("");
        setAddress("");
        await loadParties();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Parties</h1>
        <p className="text-sm text-slate-600">
          Customers, suppliers, and EMI finance companies.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Party</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="name">Party Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Bajaj Finserv / Rajesh Mobile"
                required
              />
            </div>
            <div>
              <Label htmlFor="partyType">Type</Label>
              <Select
                value={partyType}
                onValueChange={(v) => setPartyType(v ?? "CUSTOMER")}
              >
                <SelectTrigger id="partyType" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CUSTOMER">Customer</SelectItem>
                  <SelectItem value="SUPPLIER">Supplier</SelectItem>
                  <SelectItem value="FINANCE_COMPANY">Finance Company (EMI)</SelectItem>
                  <SelectItem value="CUSTOMER_SUPPLIER">Customer & Supplier</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile"
              />
            </div>
            <div>
              <Label htmlFor="gstin">GSTIN (optional)</Label>
              <Input
                id="gstin"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="27AAAAA0000A1Z5"
              />
            </div>
            <div>
              <Label htmlFor="stateCode">GST State Code</Label>
              <Input
                id="stateCode"
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
                placeholder="27"
              />
            </div>
            <div>
              <Label htmlFor="address">Address (optional)</Label>
              <Input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-3">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Add Party"}
              </Button>
              {error && <span className="text-sm text-red-600">{error}</span>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Party Directory ({parties.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Control Ledger</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>GSTIN / State</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {parties.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{formatEnumLabel(p.partyType)}</Badge>
                  </TableCell>
                  <TableCell className="text-sm text-slate-600">{p.account.name}</TableCell>
                  <TableCell>{p.phone || "—"}</TableCell>
                  <TableCell className="text-xs font-mono">
                    {p.gstin ? `${p.gstin} (${p.stateCode})` : `State ${p.stateCode}`}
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
