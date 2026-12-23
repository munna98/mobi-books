"use client";

import { useCallback, useEffect, useState } from "react";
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

interface TBRow {
  accountId: string;
  code: string;
  name: string;
  accountType: string;
  closingDebitPaise: string;
  closingCreditPaise: string;
}

interface TBData {
  rows: TBRow[];
  totalClosingDebitPaise: string;
  totalClosingCreditPaise: string;
  netDifferencePaise: string;
}

function fmt(paiseStr: string): string {
  const n = BigInt(paiseStr);
  if (n === 0n) return "—";
  const rupees = Number(n / 100n).toLocaleString("en-IN");
  const rem = (n % 100n).toString().padStart(2, "0");
  return `₹${rupees}.${rem}`;
}

export default function TrialBalancePage() {
  const [asOf, setAsOf] = useState("");
  const [tb, setTb] = useState<TBData | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const url = asOf
        ? `/api/reports/trial-balance?asOf=${asOf}`
        : "/api/reports/trial-balance";
      const res = await fetch(url);
      const data = await res.json();
      if (res.ok) setTb(data.trialBalance);
    } finally {
      setLoading(false);
    }
  }, [asOf]);

  useEffect(() => {
    load();
  }, [load]);

  const isZero = tb ? BigInt(tb.netDifferencePaise) === 0n : true;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Trial Balance</h1>
        <p className="text-sm text-slate-600">
          Closing debit and credit balances across all active accounts.
        </p>
      </div>

      <Card>
        <CardContent className="pt-4 flex flex-wrap gap-3 items-end">
          <div>
            <Label htmlFor="asOf">As of Date (optional)</Label>
            <Input
              id="asOf"
              type="date"
              value={asOf}
              onChange={(e) => setAsOf(e.target.value)}
            />
          </div>
          <Button type="button" onClick={load} disabled={loading}>
            {loading ? "Loading..." : "Refresh"}
          </Button>
          {tb && (
            <Badge variant={isZero ? "default" : "destructive"} className="ml-auto">
              {isZero ? "Net Difference: ₹0.00 (Balanced)" : "Mismatch Detected"}
            </Badge>
          )}
        </CardContent>
      </Card>

      {tb && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Account Balances</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Debit</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tb.rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-slate-500 py-6">
                      No posted transactions yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  tb.rows.map((r) => (
                    <TableRow key={r.accountId}>
                      <TableCell className="font-mono text-xs">{r.code}</TableCell>
                      <TableCell className="font-medium">{r.name}</TableCell>
                      <TableCell className="text-xs text-slate-600">{r.accountType}</TableCell>
                      <TableCell className="text-right">{fmt(r.closingDebitPaise)}</TableCell>
                      <TableCell className="text-right">{fmt(r.closingCreditPaise)}</TableCell>
                    </TableRow>
                  ))
                )}
                <TableRow className="bg-slate-100 font-bold">
                  <TableCell colSpan={3} className="text-right">
                    Total
                  </TableCell>
                  <TableCell className="text-right">
                    ₹{Number(BigInt(tb.totalClosingDebitPaise) / 100n).toLocaleString("en-IN")}.
                    {(BigInt(tb.totalClosingDebitPaise) % 100n).toString().padStart(2, "0")}
                  </TableCell>
                  <TableCell className="text-right">
                    ₹{Number(BigInt(tb.totalClosingCreditPaise) / 100n).toLocaleString("en-IN")}.
                    {(BigInt(tb.totalClosingCreditPaise) % 100n).toString().padStart(2, "0")}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
