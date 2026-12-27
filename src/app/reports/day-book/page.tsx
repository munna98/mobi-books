"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { formatEnumLabel } from "@/lib/utils";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { ExportButtons } from "@/components/ExportButtons";
import { ExportDocument, fmtPaisePdf, paiseToNumber } from "@/lib/export-utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface LedgerEntryItem {
  id: string;
  debitPaise: string;
  creditPaise: string;
  account: { code: string; name: string };
  party: { name: string } | null;
}

interface DayBookVoucher {
  id: string;
  voucherNumber: string;
  voucherType: string;
  voucherDate: string;
  narration: string | null;
  totalPaise: string;
  party: { name: string } | null;
  ledgerEntries: LedgerEntryItem[];
}

function fmt(paiseStr: string): string {
  const n = BigInt(paiseStr);
  if (n === 0n) return "—";
  const rupees = Number(n / 100n).toLocaleString("en-IN");
  const rem = (n % 100n).toString().padStart(2, "0");
  return `₹${rupees}.${rem}`;
}

export default function DayBookPage() {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [voucherType, setVoucherType] = useState("");
  const [vouchers, setVouchers] = useState<DayBookVoucher[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    setFromDate(today);
    setToDate(today);
  }, []);

  const load = useCallback(async () => {
    if (!fromDate || !toDate) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ from: fromDate, to: toDate });
      if (voucherType) params.set("voucherType", voucherType);
      const res = await fetch(`/api/reports/day-book?${params.toString()}`);
      const data = await res.json();
      if (res.ok) setVouchers(data.vouchers ?? []);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, voucherType]);

  useEffect(() => {
    load();
  }, [load]);

  function buildExportDoc(): ExportDocument | null {
    const period =
      fromDate || toDate ? `${fromDate || "Start"} to ${toDate || "Today"}` : "All Dates";
    const pdfRows: (string | number)[][] = [];
    const excelRows: (string | number)[][] = [];

    for (const v of vouchers) {
      for (const le of v.ledgerEntries) {
        pdfRows.push([
          v.voucherDate.slice(0, 10),
          v.voucherNumber,
          formatEnumLabel(v.voucherType),
          `${le.account.code} ${le.account.name}`,
          le.party?.name || v.party?.name || "-",
          fmtPaisePdf(le.debitPaise, true),
          fmtPaisePdf(le.creditPaise, true),
          v.narration || "-",
        ]);
        excelRows.push([
          v.voucherDate.slice(0, 10),
          v.voucherNumber,
          formatEnumLabel(v.voucherType),
          `${le.account.code} ${le.account.name}`,
          le.party?.name || v.party?.name || "-",
          paiseToNumber(le.debitPaise),
          paiseToNumber(le.creditPaise),
          v.narration || "-",
        ]);
      }
    }

    return {
      title: "Day Book",
      subtitle: "Chronological register of posted vouchers and their Debit/Credit lines",
      filename: `day-book-${fromDate || "all"}-to-${toDate || "all"}`,
      orientation: "landscape",
      meta: [
        { label: "Period", value: period },
        { label: "Voucher Type", value: voucherType ? formatEnumLabel(voucherType) : "All Types" },
        { label: "Vouchers", value: String(vouchers.length) },
      ],
      sections: [
        {
          title: `Day Book Entries (${vouchers.length} vouchers)`,
          sheetName: "Day Book",
          headers: [
            "Date",
            "Voucher No.",
            "Type",
            "Account",
            "Party",
            "Debit",
            "Credit",
            "Narration",
          ],
          columnAligns: ["left", "left", "left", "left", "left", "right", "right", "left"],
          rows: pdfRows,
          excelRows,
          emptyMessage: "No vouchers found in this date range.",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Day Book</h1>
        <ExportButtons getDocument={buildExportDoc} disabled={loading || vouchers.length === 0} />
      </div>

      <Card>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <Label htmlFor="from">From Date</Label>
              <Input
                id="from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="to">To Date</Label>
              <Input
                id="to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="type">Voucher Type</Label>
              <SearchableSelect
                id="type"
                value={voucherType}
                onValueChange={(v) => setVoucherType(v)}
                options={[
                  { value: "", label: "All Types" },
                  { value: "RECEIPT", label: "Receipt" },
                  { value: "PAYMENT", label: "Payment" },
                  { value: "CONTRA", label: "Contra" },
                  { value: "JOURNAL", label: "Journal" },
                  { value: "SALES", label: "Sales" },
                  { value: "PURCHASE", label: "Purchase" },
                  { value: "CREDIT_NOTE", label: "Credit Note" },
                  { value: "DEBIT_NOTE", label: "Debit Note" },
                ]}
                minDropdownWidth={240}
                searchPlaceholder="Search voucher type..."
              />
            </div>
            <Button type="button" onClick={load} disabled={loading}>
              {loading ? "Loading..." : "Refresh"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Vouchers ({vouchers.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {vouchers.length === 0 ? (
            <div className="text-sm text-muted-foreground py-6 text-center">
              No vouchers found in this date range.
            </div>
          ) : (
            vouchers.map((v) => (
              <div key={v.id} className="border rounded-md overflow-hidden">
                <div className="bg-muted px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/vouchers/${encodeURIComponent(v.voucherNumber)}`}
                      className="font-mono font-semibold text-sky-700 hover:underline"
                    >
                      {v.voucherNumber}
                    </Link>
                    <Badge variant="outline">{formatEnumLabel(v.voucherType)}</Badge>
                    <span className="text-muted-foreground">{v.voucherDate.slice(0, 10)}</span>
                    {v.party && <span className="font-medium">• {v.party.name}</span>}
                  </div>
                  <div className="font-semibold">{fmt(v.totalPaise)}</div>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account</TableHead>
                      <TableHead>Party</TableHead>
                      <TableHead className="text-right">Debit</TableHead>
                      <TableHead className="text-right">Credit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {v.ledgerEntries.map((le) => (
                      <TableRow key={le.id}>
                        <TableCell>
                          <span className="font-mono text-xs text-muted-foreground mr-1.5">
                            {le.account.code}
                          </span>
                          {le.account.name}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {le.party?.name ?? "—"}
                        </TableCell>
                        <TableCell className="text-right">{fmt(le.debitPaise)}</TableCell>
                        <TableCell className="text-right">{fmt(le.creditPaise)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {v.narration && (
                  <div className="px-4 py-1.5 text-xs text-muted-foreground bg-muted/50 border-t">
                    Narration: {v.narration}
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
