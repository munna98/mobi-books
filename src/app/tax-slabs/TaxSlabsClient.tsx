"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ArrowRightLeft, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { formatEnumLabel } from "@/lib/utils";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { ExportButtons } from "@/components/ExportButtons";
import { ExportDocument } from "@/lib/export-utils";

type TaxScheme = "NORMAL" | "MARGIN_SCHEME" | "EXEMPT";

interface TaxSlab {
  id: string;
  code: string;
  name: string;
  scheme: TaxScheme;
  rateBps: number;
  isSystem: boolean;
  isActive: boolean;
  description: string | null;
  _count: { items: number };
}

export function TaxSlabsClient({
  initialSlabs,
}: {
  initialSlabs?: TaxSlab[];
}) {
  const [slabs, setSlabs] = useState<TaxSlab[]>(initialSlabs ?? []);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create form
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [scheme, setScheme] = useState<TaxScheme>("NORMAL");
  const [ratePercent, setRatePercent] = useState("18");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  // Inline edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editScheme, setEditScheme] = useState<TaxScheme>("NORMAL");
  const [editRatePercent, setEditRatePercent] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  // Inline delete confirmation
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

  // Bulk migrate
  const [fromSlabId, setFromSlabId] = useState(
    initialSlabs && initialSlabs.length >= 2 ? initialSlabs[0].id : ""
  );
  const [toSlabId, setToSlabId] = useState(
    initialSlabs && initialSlabs.length >= 2 ? initialSlabs[1].id : ""
  );
  const [migrateItemType, setMigrateItemType] = useState<string>("ALL");
  const [migrating, setMigrating] = useState(false);

  async function loadSlabs() {
    const res = await fetch("/api/tax-slabs?includeInactive=true");
    const data = await res.json();
    if (res.ok) {
      const list: TaxSlab[] = data.slabs ?? [];
      setSlabs(list);
      if (!fromSlabId && list.length >= 2) {
        setFromSlabId(list[0].id);
        setToSlabId(list[1].id);
      }
    }
  }

  useEffect(() => {
    if (initialSlabs) return;
    loadSlabs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await fetch("/api/tax-slabs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          name,
          scheme,
          ratePercent: scheme === "EXEMPT" ? 0 : Number(ratePercent),
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create tax slab");
      } else {
        setSuccess(`Created tax slab: ${data.slab.name}`);
        setCode("");
        setName("");
        setDescription("");
        await loadSlabs();
      }
    } finally {
      setSaving(false);
    }
  }

  function startEdit(slab: TaxSlab) {
    setDeletingId(null);
    setEditingId(slab.id);
    setEditName(slab.name);
    setEditScheme(slab.scheme);
    setEditRatePercent((slab.rateBps / 100).toString());
  }

  async function saveEdit(id: string) {
    setEditSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/tax-slabs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          name: editName,
          scheme: editScheme,
          ratePercent: editScheme === "EXEMPT" ? 0 : Number(editRatePercent),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update tax slab");
      } else {
        setEditingId(null);
        setSuccess(
          `Updated slab "${data.slab.name}" — all linked items & future invoices now use ${(data.slab.rateBps / 100).toFixed(2)}%. Historical invoices remain unchanged.`
        );
        await loadSlabs();
      }
    } finally {
      setEditSaving(false);
    }
  }

  async function toggleActive(slab: TaxSlab) {
    setError(null);
    setSuccess(null);
    const res = await fetch("/api/tax-slabs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: slab.id, isActive: !slab.isActive }),
    });
    if (res.ok) {
      await loadSlabs();
    }
  }

  async function handleDelete(id: string) {
    setDeleteSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/tax-slabs?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete tax slab");
      } else {
        setDeletingId(null);
        setSuccess(data.message || "Tax slab deleted.");
        await loadSlabs();
      }
    } finally {
      setDeleteSaving(false);
    }
  }

  async function handleMigrate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setMigrating(true);
    try {
      const res = await fetch("/api/tax-slabs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "migrate",
          fromSlabId,
          toSlabId,
          itemType: migrateItemType === "ALL" ? undefined : migrateItemType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to migrate items");
      } else {
        setSuccess(
          `Migrated ${data.migratedCount} item(s) to "${data.targetSlab.name}" (${(data.targetSlab.rateBps / 100).toFixed(2)}%).`
        );
        await loadSlabs();
      }
    } finally {
      setMigrating(false);
    }
  }

  function buildExportDoc(): ExportDocument {
    return {
      title: "Tax Slabs & GST Rules",
      subtitle: "Configured GST rates, schemes, and linked item counts",
      filename: "tax-slabs",
      meta: [{ label: "Total Slabs", value: String(slabs.length) }],
      sections: [
        {
          title: "Configured Tax Slabs",
          sheetName: "Tax Slabs",
          headers: ["Code", "Name", "Scheme", "Rate (%)", "Linked Items", "Status", "Notes"],
          columnAligns: ["left", "left", "left", "right", "right", "left", "left"],
          rows: slabs.map((s) => [
            s.code,
            s.name,
            formatEnumLabel(s.scheme),
            `${(s.rateBps / 100).toFixed(2)}%`,
            s._count.items,
            s.isActive ? "Active" : "Inactive",
            s.description || "-",
          ]),
          excelRows: slabs.map((s) => [
            s.code,
            s.name,
            formatEnumLabel(s.scheme),
            Number((s.rateBps / 100).toFixed(2)),
            s._count.items,
            s.isActive ? "Active" : "Inactive",
            s.description || "-",
          ]),
          emptyMessage: "No tax slabs configured.",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Tax Slabs &amp; Policy Migration</h1>
        <ExportButtons getDocument={buildExportDoc} disabled={slabs.length === 0} />
      </div>

      {(error || success) && (
        <div
          className={`rounded-md border px-4 py-2.5 text-sm ${
            error
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          }`}
        >
          {error || success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="w-4 h-4" />
              Create New Tax Slab
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="slab-code">Code *</Label>
                  <Input
                    id="slab-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. GST_12_MOBILE"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="slab-name">Display Name *</Label>
                  <Input
                    id="slab-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. GST 12% (Budget 2027)"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="slab-scheme">Tax Scheme</Label>
                  <SearchableSelect
                    id="slab-scheme"
                    value={scheme}
                    onValueChange={(v) => setScheme(v as TaxScheme)}
                    options={[
                      { value: "NORMAL", label: "Normal GST (CGST+SGST / IGST)" },
                      { value: "MARGIN_SCHEME", label: "Margin Scheme (Used Phones)" },
                      { value: "EXEMPT", label: "Exempt / 0% GST" },
                    ]}
                    clearable={false}
                    minDropdownWidth={280}
                    searchPlaceholder="Search tax scheme..."
                  />
                </div>
                <div>
                  <Label htmlFor="slab-rate">Rate (%)</Label>
                  <Input
                    id="slab-rate"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    disabled={scheme === "EXEMPT"}
                    value={scheme === "EXEMPT" ? "0" : ratePercent}
                    onChange={(e) => setRatePercent(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="slab-desc">Notes (optional)</Label>
                <Input
                  id="slab-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Revised GST Council rate for smartphones"
                />
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? "Creating..." : "Create Tax Slab"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4" />
              Bulk Migrate Items Between Slabs
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleMigrate} className="space-y-3">
              <p className="text-xs text-muted-foreground">
                When a tax policy or scheme changes (for example, moving New Phones from 18% to
                12%), move all matching products in one click.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="from-slab">From Slab</Label>
                  <SearchableSelect
                    id="from-slab"
                    value={fromSlabId}
                    onValueChange={(v) => setFromSlabId(v)}
                    options={slabs.map((s) => ({
                      value: s.id,
                      label: `${s.name} (${s._count.items} items)`,
                    }))}
                    clearable={false}
                    minDropdownWidth={260}
                    searchPlaceholder="Search slab..."
                  />
                </div>
                <div>
                  <Label htmlFor="to-slab">To Slab</Label>
                  <SearchableSelect
                    id="to-slab"
                    value={toSlabId}
                    onValueChange={(v) => setToSlabId(v)}
                    options={slabs.map((s) => ({
                      value: s.id,
                      label: `${s.name} (${(s.rateBps / 100).toFixed(2)}%)`,
                    }))}
                    clearable={false}
                    minDropdownWidth={260}
                    searchPlaceholder="Search slab..."
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="migrate-type">Filter by Item Type</Label>
                <SearchableSelect
                  id="migrate-type"
                  value={migrateItemType}
                  onValueChange={(v) => setMigrateItemType(v)}
                  options={[
                    { value: "ALL", label: "All Item Types" },
                    { value: "NEW_PHONE", label: "New Phones Only" },
                    { value: "USED_PHONE", label: "Used Phones Only" },
                    { value: "ACCESSORY", label: "Accessories Only" },
                    { value: "SERVICE", label: "Services Only" },
                  ]}
                  clearable={false}
                  minDropdownWidth={240}
                  searchPlaceholder="Search item type..."
                />
              </div>
              <Button type="submit" variant="secondary" disabled={migrating || slabs.length < 2}>
                {migrating ? "Migrating..." : "Migrate Items"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configured Tax Slabs ({slabs.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Scheme</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">Linked Items</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {slabs.map((slab) => {
                const isEditing = editingId === slab.id;
                return (
                  <TableRow key={slab.id}>
                    <TableCell className="font-mono text-xs">{slab.code}</TableCell>
                    <TableCell className="font-medium">
                      {isEditing ? (
                        <Input
                          className="h-8 min-w-[180px]"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                        />
                      ) : (
                        <div>
                          <div>{slab.name}</div>
                          {slab.description && (
                            <div className="text-xs text-muted-foreground">{slab.description}</div>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {isEditing ? (
                        <SearchableSelect
                          className="h-8 md:h-8 text-xs min-w-[130px]"
                          value={editScheme}
                          onValueChange={(v) => setEditScheme(v as TaxScheme)}
                          options={[
                            { value: "NORMAL", label: "Normal" },
                            { value: "MARGIN_SCHEME", label: "Margin Scheme" },
                            { value: "EXEMPT", label: "Exempt" },
                          ]}
                          clearable={false}
                          minDropdownWidth={220}
                          searchPlaceholder="Search scheme..."
                        />
                      ) : (
                        <Badge variant="outline">{formatEnumLabel(slab.scheme)}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {isEditing ? (
                        <Input
                          type="number"
                          step="0.01"
                          className="h-8 w-20 ml-auto text-right"
                          disabled={editScheme === "EXEMPT"}
                          value={editScheme === "EXEMPT" ? "0" : editRatePercent}
                          onChange={(e) => setEditRatePercent(e.target.value)}
                        />
                      ) : (
                        `${(slab.rateBps / 100).toFixed(2)}%`
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {slab._count.items}
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => toggleActive(slab)}
                        className="cursor-pointer"
                        title="Click to toggle active status"
                      >
                        <Badge variant={slab.isActive ? "success" : "neutral"}>
                          {slab.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </button>
                    </TableCell>
                    <TableCell className="text-right">
                      {isEditing ? (
                        <div className="inline-flex gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={editSaving}
                            onClick={() => saveEdit(slab.id)}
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
                      ) : deletingId === slab.id ? (
                        <div className="inline-flex items-center gap-1">
                          <span className="text-xs text-red-600 font-medium mr-1">
                            Delete?
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={deleteSaving}
                            onClick={() => handleDelete(slab.id)}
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
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => startEdit(slab)}
                            title="Edit slab rate or scheme"
                          >
                            <Pencil className="w-4 h-4 text-muted-foreground" />
                          </Button>
                          {!slab.isSystem && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => {
                                setEditingId(null);
                                setDeletingId(slab.id);
                              }}
                              title="Delete slab"
                            >
                              <Trash2 className="w-4 h-4 text-red-500" />
                            </Button>
                          )}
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
