"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import { formatEnumLabel } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  fmtPaise,
  ReportPageHeader,
  useBusinessReport,
} from "@/components/reports/BusinessReportShell";
import { ExportButtons } from "@/components/ExportButtons";
import {
  ExportDocument,
  fmtBalancePdf,
  fmtPaisePdf,
  paiseToNumber,
} from "@/lib/export-utils";

interface OutstandingRow {
  voucherId: string;
  partyName: string;
  voucherNumber: string;
  ageBucket: string;
  pendingPaise: string;
}

interface PartyWiseRow {
  partyId: string;
  partyName: string;
  partyType: string;
  phone: string | null;
  accountId: string;
  totalDebitPaise: string;
  totalCreditPaise: string;
  netBalancePaise: string;
  entryCount: number;
  lastVoucherDate: string | null;
}

interface LedgerEntryRow {
  entryId: string;
  voucherId: string;
  voucherNumber: string;
  voucherType: string;
  voucherDate: string;
  narration: string | null;
  debitPaise: string;
  creditPaise: string;
  runningBalancePaise: string;
  counterPaidPaise?: string | null;
}

interface OutstandingReportData {
  pendingEmi: Array<{
    id: string;
    principalPaise: string;
    financeCompany: { name: string };
    saleVoucher: { voucherNumber: string; voucherDate: string };
  }>;
  outstanding: {
    receivables: OutstandingRow[];
    payables: OutstandingRow[];
    partyWise: PartyWiseRow[];
    partySummary?: {
      customerReceivablePaise: string;
      customerReceivableCount: number;
      customerAdvancePaise: string;
      supplierPayablePaise: string;
      supplierPayableCount: number;
      supplierAdvancePaise: string;
    };
  };
}

function fmtBalance(paiseStr: string): string {
  const n = BigInt(paiseStr);
  if (n === 0n) return "₹0.00";
  const abs = n < 0n ? -n : n;
  return `${fmtPaise(abs.toString())} ${n > 0n ? "Dr" : "Cr"}`;
}

export default function OutstandingReportPage() {
  const { data, loading, load } = useBusinessReport<OutstandingReportData>("outstanding");
  const [partySearch, setPartySearch] = useState("");
  const [partySide, setPartySide] = useState<"ALL" | "DR" | "CR">("ALL");
  const [includeSettled, setIncludeSettled] = useState(false);
  const [expandedPartyId, setExpandedPartyId] = useState<string | null>(null);
  const [partyStatements, setPartyStatements] = useState<Record<string, LedgerEntryRow[]>>({});
  const [loadingPartyId, setLoadingPartyId] = useState<string | null>(null);

  const partyRows = useMemo(() => data?.outstanding.partyWise ?? [], [data]);

  const partySummary = useMemo(() => {
    const s = data?.outstanding.partySummary;
    if (s) {
      const custRecv = BigInt(s.customerReceivablePaise);
      const suppPay = BigInt(s.supplierPayablePaise);
      const custAdv = BigInt(s.customerAdvancePaise);
      const suppAdv = BigInt(s.supplierAdvancePaise);
      return {
        customerReceivable: custRecv,
        customerReceivableCount: s.customerReceivableCount,
        customerAdvance: custAdv,
        supplierPayable: suppPay,
        supplierPayableCount: s.supplierPayableCount,
        supplierAdvance: suppAdv,
        net: custRecv + suppAdv - suppPay - custAdv,
      };
    }
    let customerReceivable = 0n;
    let customerReceivableCount = 0;
    let customerAdvance = 0n;
    let supplierPayable = 0n;
    let supplierPayableCount = 0;
    let supplierAdvance = 0n;
    for (const p of partyRows) {
      const net = BigInt(p.netBalancePaise);
      if (net === 0n) continue;
      if (p.partyType === "CUSTOMER") {
        if (net > 0n) {
          customerReceivable += net;
          customerReceivableCount += 1;
        } else {
          customerAdvance += -net;
        }
      } else if (p.partyType === "SUPPLIER") {
        if (net < 0n) {
          supplierPayable += -net;
          supplierPayableCount += 1;
        } else {
          supplierAdvance += net;
        }
      } else if (p.partyType === "CUSTOMER_SUPPLIER") {
        if (net > 0n) {
          customerReceivable += net;
          customerReceivableCount += 1;
        } else {
          supplierPayable += -net;
          supplierPayableCount += 1;
        }
      }
    }
    return {
      customerReceivable,
      customerReceivableCount,
      customerAdvance,
      supplierPayable,
      supplierPayableCount,
      supplierAdvance,
      net: customerReceivable + supplierAdvance - supplierPayable - customerAdvance,
    };
  }, [data, partyRows]);

  const filteredParties = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    return partyRows.filter((p) => {
      const net = BigInt(p.netBalancePaise);
      if (!includeSettled && net === 0n) return false;
      if (partySide === "DR" && net <= 0n) return false;
      if (partySide === "CR" && net >= 0n) return false;
      if (!q) return true;
      return (
        p.partyName.toLowerCase().includes(q) ||
        (p.phone?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [partyRows, partySearch, partySide, includeSettled]);

  async function togglePartyEntries(party: PartyWiseRow) {
    if (expandedPartyId === party.partyId) {
      setExpandedPartyId(null);
      return;
    }
    setExpandedPartyId(party.partyId);
    if (partyStatements[party.partyId]) return;

    setLoadingPartyId(party.partyId);
    try {
      const res = await fetch(
        `/api/reports/ledger?accountId=${encodeURIComponent(party.accountId)}&partyId=${encodeURIComponent(party.partyId)}&includeCounterVouchers=1`
      );
      const json = await res.json();
      if (res.ok && json.statement?.rows) {
        setPartyStatements((prev) => ({
          ...prev,
          [party.partyId]: json.statement.rows,
        }));
      }
    } finally {
      setLoadingPartyId(null);
    }
  }

  function buildExportDoc(): ExportDocument | null {
    if (!data) return null;
    return {
      title: "Outstanding & EMI Report",
      subtitle: "Pending EMI payouts from financiers and bill-wise receivables/payables ageing",
      filename: "outstanding-emi-report",
      meta: [
        { label: "Pending EMI Bills", value: String(data.pendingEmi.length) },
        { label: "Receivables", value: String(data.outstanding.receivables.length) },
        { label: "Payables", value: String(data.outstanding.payables.length) },
      ],
      sections: [
        {
          title: "Pending EMI from Financiers",
          sheetName: "Pending EMI",
          headers: ["Bill No.", "Date", "Finance Company", "Pending Amount"],
          columnAligns: ["left", "left", "left", "right"],
          rows: data.pendingEmi.map((e) => [
            e.saleVoucher.voucherNumber,
            e.saleVoucher.voucherDate.slice(0, 10),
            e.financeCompany.name,
            fmtPaisePdf(e.principalPaise),
          ]),
          excelRows: data.pendingEmi.map((e) => [
            e.saleVoucher.voucherNumber,
            e.saleVoucher.voucherDate.slice(0, 10),
            e.financeCompany.name,
            paiseToNumber(e.principalPaise),
          ]),
          emptyMessage: "No pending EMI payouts.",
        },
        {
          title: "Party-wise Outstanding (Net Ledger Balance)",
          sheetName: "Party-wise",
          headers: ["Party", "Type", "Phone", "Total Debit", "Total Credit", "Net Balance"],
          columnAligns: ["left", "left", "left", "right", "right", "right"],
          rows: filteredParties.map((p) => [
            p.partyName,
            formatEnumLabel(p.partyType),
            p.phone || "-",
            fmtPaisePdf(p.totalDebitPaise),
            fmtPaisePdf(p.totalCreditPaise),
            fmtBalancePdf(p.netBalancePaise),
          ]),
          excelRows: filteredParties.map((p) => [
            p.partyName,
            formatEnumLabel(p.partyType),
            p.phone || "-",
            paiseToNumber(p.totalDebitPaise),
            paiseToNumber(p.totalCreditPaise),
            paiseToNumber(p.netBalancePaise),
          ]),
          emptyMessage: "No party balances.",
        },
        {
          title: "Receivables (Bill-wise Ageing)",
          sheetName: "Receivables",
          headers: ["Party", "Bill No.", "Age Bucket", "Pending"],
          columnAligns: ["left", "left", "left", "right"],
          rows: data.outstanding.receivables.map((r) => [
            r.partyName,
            r.voucherNumber,
            r.ageBucket,
            fmtPaisePdf(r.pendingPaise),
          ]),
          excelRows: data.outstanding.receivables.map((r) => [
            r.partyName,
            r.voucherNumber,
            r.ageBucket,
            paiseToNumber(r.pendingPaise),
          ]),
          emptyMessage: "No pending receivables.",
        },
        {
          title: "Payables (Bill-wise Ageing)",
          sheetName: "Payables",
          headers: ["Supplier", "Bill No.", "Age Bucket", "Pending"],
          columnAligns: ["left", "left", "left", "right"],
          rows: data.outstanding.payables.map((r) => [
            r.partyName,
            r.voucherNumber,
            r.ageBucket,
            fmtPaisePdf(r.pendingPaise),
          ]),
          excelRows: data.outstanding.payables.map((r) => [
            r.partyName,
            r.voucherNumber,
            r.ageBucket,
            paiseToNumber(r.pendingPaise),
          ]),
          emptyMessage: "No pending payables.",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      <ReportPageHeader
        title="Outstanding & EMI"
        description="Party-wise balances with payment/receipt history, bill-wise ageing, and pending EMI payouts."
        onApply={load}
        loading={loading}
        actions={<ExportButtons getDocument={buildExportDoc} disabled={!data || loading} />}
      />

      {data && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pending EMI from Financiers</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Bill No.</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Finance Company</TableHead>
                    <TableHead className="text-right">Pending Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.pendingEmi.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-mono text-xs">{e.saleVoucher.voucherNumber}</TableCell>
                      <TableCell>{e.saleVoucher.voucherDate.slice(0, 10)}</TableCell>
                      <TableCell>{e.financeCompany.name}</TableCell>
                      <TableCell className="text-right font-semibold">
                        {fmtPaise(e.principalPaise)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Tabs defaultValue="party-wise" className="space-y-4">
            <TabsList>
              <TabsTrigger value="party-wise">
                Party-wise ({filteredParties.length})
              </TabsTrigger>
              <TabsTrigger value="bill-wise">
                Bill-wise Ageing ({data.outstanding.receivables.length + data.outstanding.payables.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="party-wise" className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card>
                  <CardHeader className="pb-1">
                    <CardTitle className="text-xs font-medium text-muted-foreground">
                      Customer Receivables ({partySummary.customerReceivableCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                      {fmtPaise(partySummary.customerReceivable.toString())}
                    </div>
                    {partySummary.supplierAdvance > 0n && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Supplier Advances (Dr): {fmtPaise(partySummary.supplierAdvance.toString())}
                      </p>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-1">
                    <CardTitle className="text-xs font-medium text-muted-foreground">
                      Supplier Payables ({partySummary.supplierPayableCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-xl font-bold text-amber-700 dark:text-amber-400">
                      {fmtPaise(partySummary.supplierPayable.toString())}
                    </div>
                    {partySummary.customerAdvance > 0n && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Customer Advances (Cr): {fmtPaise(partySummary.customerAdvance.toString())}
                      </p>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-1">
                    <CardTitle className="text-xs font-medium text-muted-foreground">
                      Net Party Position
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-xl font-bold">
                      {fmtBalance(partySummary.net.toString())}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">
                        Party-wise Outstanding ({filteredParties.length})
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Net ledger balance per party including sales, purchases, receipts, payments, and notes. Click any party to view entries.
                      </p>
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                      {(["ALL", "DR", "CR"] as const).map((s) => (
                        <Button
                          key={s}
                          type="button"
                          size="sm"
                          variant={partySide === s ? "default" : "outline"}
                          onClick={() => setPartySide(s)}
                        >
                          {s === "ALL" ? "All" : s === "DR" ? "Receivable (Dr)" : "Payable (Cr)"}
                        </Button>
                      ))}
                      <Button
                        type="button"
                        size="sm"
                        variant={includeSettled ? "default" : "outline"}
                        onClick={() => setIncludeSettled((v) => !v)}
                      >
                        {includeSettled ? "Hiding Settled Off" : "Show Settled (₹0)"}
                      </Button>
                    </div>
                  </div>
                  <Input
                    value={partySearch}
                    onChange={(e) => setPartySearch(e.target.value)}
                    placeholder="Search party by name or phone..."
                    className="sm:max-w-xs"
                  />
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-8"></TableHead>
                        <TableHead>Party</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">Entries</TableHead>
                        <TableHead className="text-right">Total Dr</TableHead>
                        <TableHead className="text-right">Total Cr</TableHead>
                        <TableHead className="text-right">Net Balance</TableHead>
                        <TableHead className="text-right">Ledger</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredParties.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={8} className="text-center text-muted-foreground py-6">
                            No parties matching filter.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredParties.map((p) => {
                          const net = BigInt(p.netBalancePaise);
                          const isExpanded = expandedPartyId === p.partyId;
                          const entries = partyStatements[p.partyId];
                          const isLoadingEntries = loadingPartyId === p.partyId;

                          return (
                            <Fragment key={p.partyId}>
                              <TableRow
                                className="cursor-pointer hover:bg-muted/40"
                                onClick={() => togglePartyEntries(p)}
                              >
                                <TableCell className="pr-0">
                                  {isExpanded ? (
                                    <ChevronDown className="w-4 h-4 text-muted-foreground" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                                  )}
                                </TableCell>
                                <TableCell>
                                  <div className="font-medium">{p.partyName}</div>
                                  {p.phone && (
                                    <div className="text-xs text-muted-foreground">{p.phone}</div>
                                  )}
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline">{formatEnumLabel(p.partyType)}</Badge>
                                </TableCell>
                                <TableCell className="text-right text-xs text-muted-foreground">
                                  {p.entryCount}
                                </TableCell>
                                <TableCell className="text-right text-xs">
                                  {fmtPaise(p.totalDebitPaise)}
                                </TableCell>
                                <TableCell className="text-right text-xs">
                                  {fmtPaise(p.totalCreditPaise)}
                                </TableCell>
                                <TableCell className="text-right font-semibold">
                                  <Badge
                                    variant={
                                      net > 0n
                                        ? "success"
                                        : net < 0n
                                          ? "warning"
                                          : "neutral"
                                    }
                                  >
                                    {fmtBalance(p.netBalancePaise)}
                                  </Badge>
                                </TableCell>
                                <TableCell
                                  className="text-right"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Link
                                    href={`/reports/ledger?accountId=${encodeURIComponent(p.accountId)}&partyId=${encodeURIComponent(p.partyId)}`}
                                    className="inline-flex items-center gap-1 text-xs text-sky-700 hover:underline"
                                    title="Open in full Ledger Statement"
                                  >
                                    Statement
                                    <ExternalLink className="w-3 h-3" />
                                  </Link>
                                </TableCell>
                              </TableRow>

                              {isExpanded && (
                                <TableRow className="bg-muted/20 hover:bg-muted/20">
                                  <TableCell colSpan={8} className="p-3">
                                    {isLoadingEntries ? (
                                      <div className="text-xs text-muted-foreground py-3 text-center">
                                        Loading party entries...
                                      </div>
                                    ) : !entries || entries.length === 0 ? (
                                      <div className="text-xs text-muted-foreground py-3 text-center">
                                        No ledger entries found.
                                      </div>
                                    ) : (
                                      <div className="rounded-md border bg-background overflow-x-auto">
                                        <Table>
                                          <TableHeader>
                                            <TableRow>
                                              <TableHead className="text-xs">Date</TableHead>
                                              <TableHead className="text-xs">Voucher</TableHead>
                                              <TableHead className="text-xs">Type</TableHead>
                                              <TableHead className="text-xs">Narration</TableHead>
                                              <TableHead className="text-xs text-right">Debit</TableHead>
                                              <TableHead className="text-xs text-right">Credit</TableHead>
                                              <TableHead className="text-xs text-right">Balance</TableHead>
                                            </TableRow>
                                          </TableHeader>
                                          <TableBody>
                                            {entries.map((row) => (
                                              <TableRow key={row.entryId}>
                                                <TableCell className="text-xs whitespace-nowrap">
                                                  {row.voucherDate.slice(0, 10)}
                                                </TableCell>
                                                <TableCell className="font-mono text-xs whitespace-nowrap">
                                                  <Link
                                                    href={`/vouchers/${encodeURIComponent(row.voucherNumber)}`}
                                                    className="text-sky-700 hover:underline"
                                                  >
                                                    {row.voucherNumber}
                                                  </Link>
                                                </TableCell>
                                                <TableCell>
                                                  <Badge variant="outline" className="text-[10px]">
                                                    {formatEnumLabel(row.voucherType)}
                                                  </Badge>
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                                                  <div className="flex items-center gap-1.5">
                                                    <span className="truncate">{row.narration || "—"}</span>
                                                    {row.counterPaidPaise && (
                                                      <Badge variant="neutral" className="text-[10px] shrink-0">
                                                        Paid at Counter: {fmtPaise(row.counterPaidPaise)}
                                                      </Badge>
                                                    )}
                                                  </div>
                                                </TableCell>
                                                <TableCell className="text-xs text-right">
                                                  {BigInt(row.debitPaise) > 0n
                                                    ? fmtPaise(row.debitPaise)
                                                    : "—"}
                                                </TableCell>
                                                <TableCell className="text-xs text-right">
                                                  {BigInt(row.creditPaise) > 0n
                                                    ? fmtPaise(row.creditPaise)
                                                    : "—"}
                                                </TableCell>
                                                <TableCell className="text-xs text-right font-semibold whitespace-nowrap">
                                                  {fmtBalance(row.runningBalancePaise)}
                                                </TableCell>
                                              </TableRow>
                                            ))}
                                          </TableBody>
                                        </Table>
                                      </div>
                                    )}
                                  </TableCell>
                                </TableRow>
                              )}
                            </Fragment>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="bill-wise">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Receivables (Bill-wise Ageing)</CardTitle>
                  </CardHeader>
                  <CardContent className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Bill / Party</TableHead>
                          <TableHead>Age</TableHead>
                          <TableHead className="text-right">Pending</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.outstanding.receivables.map((r) => (
                          <TableRow key={r.voucherId}>
                            <TableCell>
                              <div className="font-medium">{r.partyName}</div>
                              <div className="font-mono text-xs text-muted-foreground">
                                <Link
                                  href={`/vouchers/${encodeURIComponent(r.voucherNumber)}`}
                                  className="text-sky-700 hover:underline"
                                >
                                  {r.voucherNumber}
                                </Link>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">{r.ageBucket}</Badge>
                            </TableCell>
                            <TableCell className="text-right font-semibold">
                              {fmtPaise(r.pendingPaise)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Payables (Bill-wise Ageing)</CardTitle>
                  </CardHeader>
                  <CardContent className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Bill / Supplier</TableHead>
                          <TableHead>Age</TableHead>
                          <TableHead className="text-right">Pending</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.outstanding.payables.map((r) => (
                          <TableRow key={r.voucherId}>
                            <TableCell>
                              <div className="font-medium">{r.partyName}</div>
                              <div className="font-mono text-xs text-muted-foreground">
                                <Link
                                  href={`/vouchers/${encodeURIComponent(r.voucherNumber)}`}
                                  className="text-sky-700 hover:underline"
                                >
                                  {r.voucherNumber}
                                </Link>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">{r.ageBucket}</Badge>
                            </TableCell>
                            <TableCell className="text-right font-semibold">
                              {fmtPaise(r.pendingPaise)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      )}
    </div>
  );
}
