"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatEnumLabel } from "@/lib/utils";
import { VoucherNav, VOUCHER_NAV_ITEMS } from "@/components/VoucherNav";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ArrowRight, Lock, Pencil, Search } from "lucide-react";

interface VoucherListItem {
  id: string;
  voucherNumber: string;
  voucherType: string;
  voucherDate: string;
  referenceNo: string | null;
  totalPaise: string;
  taxPostedAt: string | null;
  party: { id: string; name: string } | null;
}

function fmt(paiseStr: string): string {
  const n = BigInt(paiseStr);
  const rupees = Number(n / 100n).toLocaleString("en-IN");
  const rem = (n % 100n).toString().padStart(2, "0");
  return `₹${rupees}.${rem}`;
}

export default function VouchersLookupPage() {
  const router = useRouter();
  const [jumpNumber, setJumpNumber] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [taxFilter, setTaxFilter] = useState<"" | "UNPOSTED" | "POSTED">("");
  const [vouchers, setVouchers] = useState<VoucherListItem[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("type");
    if (t) {
      queueMicrotask(() => setTypeFilter(t));
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const paramsKey = `${debouncedQuery}|${typeFilter}|${taxFilter}`;
  const loading = loadedKey !== paramsKey;

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (typeFilter) params.set("voucherType", typeFilter);
    if (taxFilter) params.set("taxStatus", taxFilter);
    fetch(`/api/vouchers?${params.toString()}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ignore && ok) setVouchers(data.vouchers ?? []);
      })
      .finally(() => {
        if (!ignore) setLoadedKey(paramsKey);
      });
    return () => {
      ignore = true;
    };
  }, [debouncedQuery, typeFilter, taxFilter, paramsKey]);

  function handleJump(e: React.FormEvent) {
    e.preventDefault();
    const target = jumpNumber.trim();
    if (!target) return;
    router.push(`/vouchers/${encodeURIComponent(target)}`);
  }

  return (
    <div className="space-y-6">
      <VoucherNav hideLatestShortcut />

      <div>
        <h1 className="text-2xl font-bold tracking-tight">Vouchers</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Go to Voucher Number</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleJump} className="flex flex-col sm:flex-row gap-2">
            <Input
              className="h-10 font-mono sm:max-w-sm"
              value={jumpNumber}
              onChange={(e) => setJumpNumber(e.target.value)}
              placeholder="e.g. SL-2627-0001 or PR-2627-0001"
            />
            <Button type="submit" className="h-10 gap-1.5">
              Open Voucher <ArrowRight className="w-4 h-4" />
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <CardTitle className="text-base">Recent Vouchers ({vouchers.length})</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  className="h-9 pl-8 w-56"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search number or party..."
                />
              </div>
              {(
                [
                  { value: "", label: "All" },
                  { value: "UNPOSTED", label: "Not Posted" },
                  { value: "POSTED", label: "Posted for Tax" },
                ] as const
              ).map((opt) => (
                <Button
                  key={opt.label}
                  type="button"
                  size="sm"
                  variant={taxFilter === opt.value ? "default" : "outline"}
                  onClick={() => setTaxFilter(opt.value)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={typeFilter === "" ? "default" : "outline"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setTypeFilter("")}
            >
              All Types
            </Button>
            {VOUCHER_NAV_ITEMS.map((item) => (
              <Button
                key={item.type}
                type="button"
                size="sm"
                variant={typeFilter === item.type ? "default" : "outline"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setTypeFilter(item.type)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Voucher No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Party</TableHead>
                <TableHead>Tax Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && vouchers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-6 text-slate-500">
                    Loading vouchers...
                  </TableCell>
                </TableRow>
              ) : vouchers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-6 text-slate-500">
                    No matching vouchers found.
                  </TableCell>
                </TableRow>
              ) : (
                vouchers.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="font-mono font-semibold">
                      <Link
                        href={`/vouchers/${encodeURIComponent(v.voucherNumber)}`}
                        className="text-sky-700 hover:underline"
                      >
                        {v.voucherNumber}
                      </Link>
                    </TableCell>
                    <TableCell>{v.voucherDate.slice(0, 10)}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{formatEnumLabel(v.voucherType)}</Badge>
                    </TableCell>
                    <TableCell>{v.party?.name ?? "—"}</TableCell>
                    <TableCell>
                      {v.taxPostedAt ? (
                        <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 gap-1">
                          <Lock className="w-3 h-3" /> Posted for Tax
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-100 gap-1">
                          <Pencil className="w-3 h-3" /> Editable
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {fmt(v.totalPaise)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/vouchers/${encodeURIComponent(v.voucherNumber)}`}
                        className="text-xs font-medium text-sky-700 hover:underline"
                      >
                        {v.taxPostedAt ? "View" : "View / Edit"}
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
