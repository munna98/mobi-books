"use client";

import { useEffect, useState } from "react";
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
import { Check, Pencil, Trash2, X } from "lucide-react";
import { ExportButtons } from "@/components/ExportButtons";
import { ExportDocument } from "@/lib/export-utils";

interface Account {
  id: string;
  code: string;
  name: string;
  accountType: string;
  subGroup: string;
  isSystem: boolean;
  isPartyControl: boolean;
}

const SUB_GROUPS: Record<string, string[]> = {
  ASSET: ["CASH", "BANK", "RECEIVABLE", "STOCK", "GST_INPUT", "FIXED_ASSET"],
  LIABILITY: ["PAYABLE", "GST_OUTPUT", "CURRENT_LIABILITY"],
  EQUITY: ["CAPITAL"],
  INCOME: ["SALES", "INDIRECT_INCOME"],
  EXPENSE: ["PURCHASE", "DIRECT_EXPENSE", "INDIRECT_EXPENSE"],
};

export function AccountsClient({
  initialAccounts,
}: {
  initialAccounts?: Account[];
}) {
  const [accounts, setAccounts] = useState<Account[]>(initialAccounts ?? []);
  const [filterType, setFilterType] = useState<string>("ALL");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState("EXPENSE");
  const [subGroup, setSubGroup] = useState("INDIRECT_EXPENSE");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editAccountType, setEditAccountType] = useState("EXPENSE");
  const [editSubGroup, setEditSubGroup] = useState("INDIRECT_EXPENSE");
  const [editSaving, setEditSaving] = useState(false);

  // Inline delete confirmation state
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

  async function loadAccounts() {
    const res = await fetch("/api/accounts");
    const data = await res.json();
    if (res.ok) setAccounts(data.accounts);
  }

  useEffect(() => {
    if (initialAccounts) return;
    loadAccounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, name, accountType, subGroup }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create account");
      } else {
        setCode("");
        setName("");
        setSuccess(`Added account: ${data.account.name}`);
        await loadAccounts();
      }
    } finally {
      setSaving(false);
    }
  }

  function startEdit(acc: Account) {
    setDeletingId(null);
    setEditingId(acc.id);
    setEditCode(acc.code);
    setEditName(acc.name);
    setEditAccountType(acc.accountType);
    setEditSubGroup(acc.subGroup);
  }

  async function saveEdit(id: string) {
    setEditSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/accounts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: editCode,
          name: editName,
          accountType: editAccountType,
          subGroup: editSubGroup,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update account");
      } else {
        setEditingId(null);
        setSuccess(`Updated ${data.account.name}`);
        await loadAccounts();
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
      const res = await fetch(`/api/accounts/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete account");
      } else {
        setDeletingId(null);
        setSuccess(data.message || "Account deleted.");
        await loadAccounts();
      }
    } finally {
      setDeleteSaving(false);
    }
  }

  const filtered =
    filterType === "ALL"
      ? accounts
      : accounts.filter((a) => a.accountType === filterType);

  function buildExportDoc(): ExportDocument {
    return {
      title: "Chart of Accounts (Ledgers)",
      subtitle: "All configured ledger accounts and sub-groups",
      filename: `accounts-${filterType.toLowerCase()}`,
      meta: [
        { label: "Filter", value: filterType },
        { label: "Total Accounts", value: String(filtered.length) },
      ],
      sections: [
        {
          title: `Ledger Accounts (${filterType})`,
          sheetName: "Accounts",
          headers: ["Code", "Account Name", "Type", "Sub-Group", "Flags"],
          rows: filtered.map((acc) => {
            const flags = [
              acc.isSystem ? "System" : "",
              acc.isPartyControl ? "Party Control" : "",
            ]
              .filter(Boolean)
              .join(", ") || "Custom";
            return [
              acc.code,
              acc.name,
              acc.accountType,
              formatEnumLabel(acc.subGroup),
              flags,
            ];
          }),
          emptyMessage: "No accounts found.",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Ledgers</h1>
        <ExportButtons getDocument={buildExportDoc} disabled={filtered.length === 0} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Ledger Account</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div>
              <Label htmlFor="code">Code</Label>
              <Input
                id="code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. 5108"
                required
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="name">Account Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Courier & Freight"
                required
              />
            </div>
            <div>
              <Label htmlFor="accountType">Type</Label>
              <SearchableSelect
                id="accountType"
                value={accountType}
                onValueChange={(nextType) => {
                  if (!nextType) return;
                  setAccountType(nextType);
                  setSubGroup(SUB_GROUPS[nextType][0]);
                }}
                options={Object.keys(SUB_GROUPS).map((t) => ({
                  value: t,
                  label: t,
                }))}
                clearable={false}
                minDropdownWidth={240}
                searchPlaceholder="Search account type..."
              />
            </div>
            <div>
              <Label htmlFor="subGroup">Sub-Group</Label>
              <SearchableSelect
                id="subGroup"
                value={subGroup}
                onValueChange={(v) => setSubGroup(v)}
                options={SUB_GROUPS[accountType].map((sg) => ({
                  value: sg,
                  label: formatEnumLabel(sg),
                }))}
                clearable={false}
                minDropdownWidth={260}
                searchPlaceholder="Search sub-group..."
              />
            </div>
            <div className="md:col-span-5 flex items-center gap-3">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Add Account"}
              </Button>
              {error && <span className="text-sm text-red-600">{error}</span>}
              {success && <span className="text-sm text-emerald-700">{success}</span>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-base">All Accounts ({filtered.length})</CardTitle>
          <div className="flex gap-1.5 flex-wrap">
            {["ALL", "ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"].map((t) => (
              <Button
                key={t}
                type="button"
                size="sm"
                variant={filterType === t ? "default" : "outline"}
                onClick={() => setFilterType(t)}
              >
                {t}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Sub-Group</TableHead>
                <TableHead>Flags</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((acc) => {
                const isLocked = acc.isSystem || acc.isPartyControl;
                const isEditing = editingId === acc.id;
                return (
                  <TableRow key={acc.id}>
                    <TableCell className="font-mono text-xs">
                      {isEditing ? (
                        <Input
                          className="h-8 w-24 font-mono text-xs"
                          value={editCode}
                          onChange={(e) => setEditCode(e.target.value)}
                        />
                      ) : (
                        acc.code
                      )}
                    </TableCell>
                    <TableCell className="font-medium">
                      {isEditing ? (
                        <Input
                          className="h-8 min-w-[160px]"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                        />
                      ) : (
                        acc.name
                      )}
                    </TableCell>
                    <TableCell>
                      {isEditing ? (
                        <SearchableSelect
                          className="h-8 md:h-8 text-xs min-w-[120px]"
                          value={editAccountType}
                          onValueChange={(nextType) => {
                            if (!nextType) return;
                            setEditAccountType(nextType);
                            setEditSubGroup(SUB_GROUPS[nextType][0]);
                          }}
                          options={Object.keys(SUB_GROUPS).map((t) => ({
                            value: t,
                            label: t,
                          }))}
                          clearable={false}
                          minDropdownWidth={220}
                          searchPlaceholder="Search type..."
                        />
                      ) : (
                        acc.accountType
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {isEditing ? (
                        <SearchableSelect
                          className="h-8 md:h-8 text-xs min-w-[150px]"
                          value={editSubGroup}
                          onValueChange={(v) => setEditSubGroup(v)}
                          options={(SUB_GROUPS[editAccountType] ?? []).map((sg) => ({
                            value: sg,
                            label: formatEnumLabel(sg),
                          }))}
                          clearable={false}
                          minDropdownWidth={240}
                          searchPlaceholder="Search sub-group..."
                        />
                      ) : (
                        formatEnumLabel(acc.subGroup)
                      )}
                    </TableCell>
                    <TableCell className="space-x-1">
                      {acc.isSystem && <Badge variant="secondary">System</Badge>}
                      {acc.isPartyControl && <Badge variant="outline">Party Control</Badge>}
                    </TableCell>
                    <TableCell className="text-right">
                      {isLocked ? (
                        <span className="text-xs text-muted-foreground">Locked</span>
                      ) : isEditing ? (
                        <div className="inline-flex gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={editSaving}
                            onClick={() => saveEdit(acc.id)}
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
                      ) : deletingId === acc.id ? (
                        <div className="inline-flex items-center gap-1">
                          <span className="text-xs text-red-600 font-medium mr-1">
                            Delete?
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={deleteSaving}
                            onClick={() => handleDelete(acc.id)}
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
                            onClick={() => startEdit(acc)}
                            title="Edit account"
                          >
                            <Pencil className="w-4 h-4 text-muted-foreground" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              setEditingId(null);
                              setDeletingId(acc.id);
                            }}
                            title="Delete account"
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
