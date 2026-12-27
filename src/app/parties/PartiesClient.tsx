"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { formatEnumLabel } from "@/lib/utils";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BookOpen, Check, Pencil, Trash2, X } from "lucide-react";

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

export function PartiesClient({
  initialParties,
}: {
  initialParties?: Party[];
}) {
  const [parties, setParties] = useState<Party[]>(initialParties ?? []);
  const [name, setName] = useState("");
  const [partyType, setPartyType] = useState("CUSTOMER");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [stateCode, setStateCode] = useState("32");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPartyType, setEditPartyType] = useState("CUSTOMER");
  const [editPhone, setEditPhone] = useState("");
  const [editGstin, setEditGstin] = useState("");
  const [editStateCode, setEditStateCode] = useState("32");
  const [editAddress, setEditAddress] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  // Inline delete confirmation state
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

  async function loadParties() {
    const res = await fetch("/api/parties");
    const data = await res.json();
    if (res.ok) setParties(data.parties);
  }

  useEffect(() => {
    if (initialParties) return;
    loadParties();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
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
        setSuccess(`Added party: ${data.party.name}`);
        await loadParties();
      }
    } finally {
      setSaving(false);
    }
  }

  function startEdit(p: Party) {
    setDeletingId(null);
    setEditingId(p.id);
    setEditName(p.name);
    setEditPartyType(p.partyType);
    setEditPhone(p.phone ?? "");
    setEditGstin(p.gstin ?? "");
    setEditStateCode(p.stateCode || "32");
    setEditAddress(p.address ?? "");
  }

  async function saveEdit(id: string) {
    setEditSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/parties/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          partyType: editPartyType,
          phone: editPhone,
          gstin: editGstin,
          stateCode: editStateCode,
          address: editAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update party");
      } else {
        setEditingId(null);
        setSuccess(`Updated ${data.party.name}`);
        await loadParties();
      }
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeleteSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/parties/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete party");
      } else {
        setDeletingId(null);
        setSuccess(data.message || "Party deleted.");
        await loadParties();
      }
    } finally {
      setDeleteSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Parties</h1>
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
              <SearchableSelect
                id="partyType"
                value={partyType}
                onValueChange={(v) => setPartyType(v || "CUSTOMER")}
                options={[
                  { value: "CUSTOMER", label: "Customer" },
                  { value: "SUPPLIER", label: "Supplier" },
                  { value: "FINANCE_COMPANY", label: "Finance Company (EMI)" },
                  { value: "CUSTOMER_SUPPLIER", label: "Customer & Supplier" },
                ]}
                clearable={false}
                minDropdownWidth={260}
                searchPlaceholder="Search party type..."
              />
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
              {success && <span className="text-sm text-emerald-700">{success}</span>}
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
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {parties.map((p) => {
                const isEditing = editingId === p.id;
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">
                      {isEditing ? (
                        <div className="space-y-1">
                          <Input
                            className="h-8 min-w-[160px]"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="Party name"
                          />
                          <Input
                            className="h-7 min-w-[160px] text-xs"
                            value={editAddress}
                            onChange={(e) => setEditAddress(e.target.value)}
                            placeholder="Address (optional)"
                          />
                        </div>
                      ) : (
                        <div>
                          <div>{p.name}</div>
                          {p.address && (
                            <div className="text-xs text-muted-foreground">{p.address}</div>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {isEditing ? (
                        <SearchableSelect
                          className="h-8 md:h-8 text-xs min-w-[140px]"
                          value={editPartyType}
                          onValueChange={(v) => setEditPartyType(v)}
                          options={[
                            { value: "CUSTOMER", label: "Customer" },
                            { value: "SUPPLIER", label: "Supplier" },
                            { value: "FINANCE_COMPANY", label: "Finance Company" },
                            { value: "CUSTOMER_SUPPLIER", label: "Customer & Supplier" },
                          ]}
                          clearable={false}
                          minDropdownWidth={240}
                          searchPlaceholder="Search type..."
                        />
                      ) : (
                        <Badge variant="outline">{formatEnumLabel(p.partyType)}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.account.name}</TableCell>
                    <TableCell>
                      {isEditing ? (
                        <Input
                          className="h-8 w-32"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          placeholder="Phone"
                        />
                      ) : (
                        p.phone || "—"
                      )}
                    </TableCell>
                    <TableCell className="text-xs font-mono">
                      {isEditing ? (
                        <div className="flex gap-1">
                          <Input
                            className="h-8 w-36 font-mono text-xs"
                            value={editGstin}
                            onChange={(e) => setEditGstin(e.target.value)}
                            placeholder="GSTIN"
                          />
                          <Input
                            className="h-8 w-14 font-mono text-xs"
                            value={editStateCode}
                            onChange={(e) => setEditStateCode(e.target.value)}
                            placeholder="32"
                          />
                        </div>
                      ) : p.gstin ? (
                        `${p.gstin} (${p.stateCode})`
                      ) : (
                        `State ${p.stateCode}`
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {isEditing ? (
                        <div className="inline-flex gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={editSaving}
                            onClick={() => saveEdit(p.id)}
                            title="Save"
                          >
                            <Check className="w-4 h-4 text-emerald-600" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => setEditingId(null)}
                            title="Cancel"
                          >
                            <X className="w-4 h-4 text-muted-foreground" />
                          </Button>
                        </div>
                      ) : deletingId === p.id ? (
                        <div className="inline-flex items-center gap-1">
                          <span className="text-xs text-red-600 font-medium mr-1">
                            Delete?
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={deleteSaving}
                            onClick={() => handleDelete(p.id)}
                            title="Confirm delete"
                          >
                            <Check className="w-4 h-4 text-red-600" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={deleteSaving}
                            onClick={() => setDeletingId(null)}
                            title="Cancel"
                          >
                            <X className="w-4 h-4 text-muted-foreground" />
                          </Button>
                        </div>
                      ) : (
                        <div className="inline-flex gap-1">
                          <Link
                            href={`/reports/ledger?partyId=${encodeURIComponent(p.id)}`}
                            className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"
                            title="View Party Ledger Statement"
                          >
                            <BookOpen className="w-4 h-4" />
                          </Link>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => startEdit(p)}
                            title="Edit party"
                          >
                            <Pencil className="w-4 h-4 text-muted-foreground" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              setEditingId(null);
                              setDeletingId(p.id);
                            }}
                            title="Delete party"
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
