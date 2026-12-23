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

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [filterType, setFilterType] = useState<string>("ALL");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState("EXPENSE");
  const [subGroup, setSubGroup] = useState("INDIRECT_EXPENSE");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function loadAccounts() {
    const res = await fetch("/api/accounts");
    const data = await res.json();
    if (res.ok) setAccounts(data.accounts);
  }

  useEffect(() => {
    loadAccounts();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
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
        await loadAccounts();
      }
    } finally {
      setSaving(false);
    }
  }

  const filtered =
    filterType === "ALL"
      ? accounts
      : accounts.filter((a) => a.accountType === filterType);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Ledgers</h1>
        <p className="text-sm text-slate-600">
          Seeded shop accounts plus any custom ledgers.
        </p>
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
              <Select
                value={accountType}
                onValueChange={(nextType) => {
                  if (!nextType) return;
                  setAccountType(nextType);
                  setSubGroup(SUB_GROUPS[nextType][0]);
                }}
              >
                <SelectTrigger id="accountType" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(SUB_GROUPS).map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="subGroup">Sub-Group</Label>
              <Select
                value={subGroup}
                onValueChange={(v) => setSubGroup(v ?? "")}
              >
                <SelectTrigger id="subGroup" className="w-full">
                  <SelectValue>{formatEnumLabel(subGroup)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {SUB_GROUPS[accountType].map((sg) => (
                    <SelectItem key={sg} value={sg}>
                      {formatEnumLabel(sg)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-5 flex items-center gap-3">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Add Account"}
              </Button>
              {error && <span className="text-sm text-red-600">{error}</span>}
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
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((acc) => (
                <TableRow key={acc.id}>
                  <TableCell className="font-mono text-xs">{acc.code}</TableCell>
                  <TableCell className="font-medium">{acc.name}</TableCell>
                  <TableCell>{acc.accountType}</TableCell>
                  <TableCell className="text-xs text-slate-600">
                    {formatEnumLabel(acc.subGroup)}
                  </TableCell>
                  <TableCell className="space-x-1">
                    {acc.isSystem && <Badge variant="secondary">System</Badge>}
                    {acc.isPartyControl && <Badge variant="outline">Party Control</Badge>}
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
