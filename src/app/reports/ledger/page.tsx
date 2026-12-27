"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatEnumLabel } from "@/lib/utils";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { ExportButtons } from "@/components/ExportButtons";
import {
  ExportDocument,
  fmtBalancePdf,
  fmtPaisePdf,
  paiseToNumber,
} from "@/lib/export-utils";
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
  isPartyControl: boolean;
}

interface Party {
  id: string;
  name: string;
  accountId?: string;
}

interface StatementRow {
  entryId: string;
  voucherNumber: string;
  voucherType: string;
  voucherDate: string;
  partyName: string | null;
  narration: string | null;
  debitPaise: string;
  creditPaise: string;
  runningBalancePaise: string;
}

function fmtMoney(paiseStr: string): string {
  const n = BigInt(paiseStr);
  if (n === 0n) return "—";
  const abs = n < 0n ? -n : n;
  const rupees = Number(abs / 100n).toLocaleString("en-IN");
  const rem = (abs % 100n).toString().padStart(2, "0");
  return `₹${rupees}.${rem}`;
}

function fmtBalance(paiseStr: string): string {
  const n = BigInt(paiseStr);
  if (n === 0n) return "₹0.00";
  const side = n > 0n ? "Dr" : "Cr";
  return `${fmtMoney(paiseStr)} ${side}`;
}

export default function LedgerStatementPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [accountId, setAccountId] = useState("");
  const [partyId, setPartyId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [statement, setStatement] = useState<{
    openingBalancePaise: string;
    closingBalancePaise: string;
    rows: StatementRow[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const qAccountId = sp.get("accountId") || "";
    const qPartyId = sp.get("partyId") || "";

    Promise.all([
      fetch("/api/accounts").then((r) => r.json()),
      fetch("/api/parties").then((r) => r.json()),
    ]).then(([accData, partyData]) => {
      const accs: Account[] = accData.accounts ?? [];
      const partyList: Party[] = partyData.parties ?? [];
      setAccounts(accs);
      setParties(partyList);

      if (qPartyId) {
        const matchedParty = partyList.find((p) => p.id === qPartyId);
        const resolvedAccountId = qAccountId || matchedParty?.accountId || "";
        if (resolvedAccountId) setAccountId(resolvedAccountId);
        else if (accs.length > 0) setAccountId(accs[0].id);
        setPartyId(qPartyId);
      } else if (qAccountId) {
        setAccountId(qAccountId);
      } else if (accs.length > 0) {
        setAccountId(accs[0].id);
      }
    });
  }, []);

  const loadStatement = useCallback(async () => {
    if (!accountId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ accountId });
      if (partyId) params.set("partyId", partyId);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      const res = await fetch(`/api/reports/ledger?${params.toString()}`);
      const data = await res.json();
      if (res.ok) setStatement(data.statement);
    } finally {
      setLoading(false);
    }
  }, [accountId, partyId, fromDate, toDate]);

  useEffect(() => {
    loadStatement();
  }, [loadStatement]);

  const selectedAccount = accounts.find((a) => a.id === accountId);
  const selectedParty = parties.find((p) => p.id === partyId);

  function buildExportDoc(): ExportDocument | null {
    if (!statement || !selectedAccount) return null;
    const isParty = Boolean(selectedParty);
    const title = isParty
      ? `Party Ledger Statement — ${selectedParty!.name}`
      : `Ledger Statement — ${selectedAccount.code} ${selectedAccount.name}`;
    const safeName = (isParty ? selectedParty!.name : selectedAccount.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const period =
      fromDate || toDate ? `${fromDate || "Start"} to ${toDate || "Today"}` : "All Dates";

    return {
      title,
      subtitle: "Account & Party transaction history with running Dr/Cr balance",
      filename: `ledger-statement-${safeName || "report"}`,
      orientation: "landscape",
      meta: [
        { label: "Account", value: `${selectedAccount.code} — ${selectedAccount.name}` },
        ...(selectedParty ? [{ label: "Party", value: selectedParty.name }] : []),
        { label: "Period", value: period },
        { label: "Opening Balance", value: fmtBalancePdf(statement.openingBalancePaise) },
        { label: "Closing Balance", value: fmtBalancePdf(statement.closingBalancePaise) },
      ],
      sections: [
        {
          title: "Transactions",
          sheetName: "Ledger Statement",
          headers: ["Date", "Voucher No.", "Type", "Party / Narration", "Debit", "Credit", "Balance"],
          columnAligns: ["left", "left", "left", "left", "right", "right", "right"],
          rows: statement.rows.map((r) => [
            r.voucherDate.slice(0, 10),
            r.voucherNumber,
            formatEnumLabel(r.voucherType),
            `${r.partyName ? `${r.partyName} — ` : ""}${r.narration || "-"}`,
            fmtPaisePdf(r.debitPaise, true),
            fmtPaisePdf(r.creditPaise, true),
            fmtBalancePdf(r.runningBalancePaise),
          ]),
          excelRows: statement.rows.map((r) => [
            r.voucherDate.slice(0, 10),
            r.voucherNumber,
            formatEnumLabel(r.voucherType),
            `${r.partyName ? `${r.partyName} — ` : ""}${r.narration || "-"}`,
            paiseToNumber(r.debitPaise),
            paiseToNumber(r.creditPaise),
            fmtBalancePdf(r.runningBalancePaise),
          ]),
          summary: [
            { label: "Opening Balance", value: fmtBalancePdf(statement.openingBalancePaise) },
            { label: "Closing Balance", value: fmtBalancePdf(statement.closingBalancePaise) },
          ],
          emptyMessage: "No entries in this period.",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Ledger Statement</h1>
        <ExportButtons getDocument={buildExportDoc} disabled={!statement || loading} />
      </div>

      <Card>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div className="md:col-span-2">
              <Label htmlFor="account">Ledger Account</Label>
              <SearchableSelect
                id="account"
                value={accountId}
                onValueChange={(v) => {
                  setAccountId(v);
                  setPartyId("");
                }}
                placeholder="-- Select Account --"
                searchPlaceholder="Search account code or name..."
                options={accounts.map((a) => ({
                  value: a.id,
                  label: `${a.code} — ${a.name}`,
                }))}
                clearable={false}
              />
            </div>
            <div>
              <Label htmlFor="party">Party Filter</Label>
              <SearchableSelect
                id="party"
                value={partyId}
                disabled={!selectedAccount?.isPartyControl}
                onValueChange={(v) => setPartyId(v)}
                options={[
                  { value: "", label: "All Parties" },
                  ...parties.map((p) => ({
                    value: p.id,
                    label: p.name,
                  })),
                ]}
                minDropdownWidth={260}
                searchPlaceholder="Search party..."
              />
            </div>
            <div>
              <Label htmlFor="from">From</Label>
              <Input
                id="from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <Label htmlFor="to">To</Label>
                <Input
                  id="to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
              <Button type="button" onClick={loadStatement} disabled={loading}>
                Go
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {statement && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
            <CardTitle className="text-base">
              {selectedAccount?.code} — {selectedAccount?.name}
            </CardTitle>
            <div className="flex gap-4 text-sm">
              <span>
                Opening: <strong>{fmtBalance(statement.openingBalancePaise)}</strong>
              </span>
              <span>
                Closing: <strong>{fmtBalance(statement.closingBalancePaise)}</strong>
              </span>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Voucher No.</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Party / Narration</TableHead>
                  <TableHead className="text-right">Debit</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {statement.rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-6">
                      No entries in this period.
                    </TableCell>
                  </TableRow>
                ) : (
                  statement.rows.map((r) => (
                    <TableRow key={r.entryId}>
                      <TableCell>{r.voucherDate.slice(0, 10)}</TableCell>
                      <TableCell className="font-mono text-xs">{r.voucherNumber}</TableCell>
                      <TableCell className="text-xs">{formatEnumLabel(r.voucherType)}</TableCell>
                      <TableCell className="text-sm">
                        {r.partyName ? `${r.partyName} — ` : ""}
                        {r.narration || "—"}
                      </TableCell>
                      <TableCell className="text-right">{fmtMoney(r.debitPaise)}</TableCell>
                      <TableCell className="text-right">{fmtMoney(r.creditPaise)}</TableCell>
                      <TableCell className="text-right font-medium">
                        {fmtBalance(r.runningBalancePaise)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
