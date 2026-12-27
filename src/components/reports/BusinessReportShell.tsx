"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type ReportSection =
  | "sales"
  | "stock"
  | "outstanding"
  | "financials"
  | "gst"
  | "repairs";

export function fmtPaise(paiseStr: string): string {
  const n = BigInt(paiseStr);
  const neg = n < 0n;
  const abs = neg ? -n : n;
  return `${neg ? "-" : ""}₹${Number(abs / 100n).toLocaleString("en-IN")}.${(
    abs % 100n
  )
    .toString()
    .padStart(2, "0")}`;
}

export function useBusinessReport<T>(section: ReportSection) {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchReport = useCallback(
    async (from: string, to: string) => {
      const p = new URLSearchParams();
      p.set("section", section);
      if (from) p.set("from", from);
      if (to) p.set("to", to);
      const res = await fetch(`/api/reports/business?${p.toString()}`);
      if (!res.ok) return null;
      return (await res.json()) as T;
    },
    [section]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const json = await fetchReport(fromDate, toDate);
      if (json) setData(json);
    } finally {
      setLoading(false);
    }
  }, [fetchReport, fromDate, toDate]);

  useEffect(() => {
    let cancelled = false;
    fetchReport(fromDate, toDate)
      .then((json) => {
        if (!cancelled && json) setData(json);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [fetchReport, fromDate, toDate]);

  return { data, loading, fromDate, setFromDate, toDate, setToDate, load };
}

interface ReportPageHeaderProps {
  title: string;
  description?: string;
  showDateFilter?: boolean;
  fromDate?: string;
  toDate?: string;
  onFromDateChange?: (v: string) => void;
  onToDateChange?: (v: string) => void;
  onApply?: () => void;
  loading?: boolean;
  actions?: React.ReactNode;
}

export function ReportPageHeader({
  title,
  showDateFilter = false,
  fromDate = "",
  toDate = "",
  onFromDateChange,
  onToDateChange,
  onApply,
  loading = false,
  actions,
}: ReportPageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-1">
        <Link
          href="/reports"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Reports
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      </div>
      <div className="flex flex-wrap gap-2 items-end">
        {showDateFilter ? (
          <>
            <div>
              <Label className="text-xs">From</Label>
              <Input
                type="date"
                className="h-9"
                value={fromDate}
                onChange={(e) => onFromDateChange?.(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">To</Label>
              <Input
                type="date"
                className="h-9"
                value={toDate}
                onChange={(e) => onToDateChange?.(e.target.value)}
              />
            </div>
            <Button size="sm" className="h-9" onClick={onApply} disabled={loading}>
              {loading ? "Loading..." : "Apply"}
            </Button>
          </>
        ) : (
          onApply && (
            <Button size="sm" className="h-9" onClick={onApply} disabled={loading}>
              {loading ? "Loading..." : "Refresh"}
            </Button>
          )
        )}
        {actions}
      </div>
    </div>
  );
}
