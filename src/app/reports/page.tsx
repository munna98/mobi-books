import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { getCachedTenantConfig } from "@/lib/cached-queries";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  Package,
  Receipt,
  Scale,
  Wrench,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const REPORT_CARDS = [
  {
    href: "/reports/sales",
    title: "Sales & Margins",
    description: "Sales by item stream and per-item / per-IMEI margin breakdown across all items.",
    icon: BarChart3,
  },
  {
    href: "/reports/stock",
    title: "Stock & Ageing",
    description: "Phone stock ageing buckets and quantity-wise accessory inventory valuation.",
    icon: Package,
  },
  {
    href: "/reports/outstanding",
    title: "Outstanding & EMI",
    description: "Pending EMI payouts from financiers and bill-wise customer receivables / supplier payables.",
    icon: CreditCard,
  },
  {
    href: "/reports/financials",
    title: "P&L & Balance Sheet",
    description: "Profit & Loss statement and Balance Sheet from posted ledger balances.",
    icon: Landmark,
  },
  {
    href: "/reports/gst",
    title: "GSTR-1 & GSTR-3B",
    description: "B2B, B2C, margin scheme sales summary, Input Tax Credit, and net GST payable.",
    icon: Receipt,
  },
  {
    href: "/reports/repairs",
    title: "Repairs & Returns",
    description: "Repair job register and customer/supplier return vouchers.",
    icon: Wrench,
  },
  {
    href: "/reports/day-book",
    title: "Day Book",
    description: "Chronological register of all posted vouchers and their Debit/Credit lines.",
    icon: FileSpreadsheet,
  },
  {
    href: "/reports/ledger",
    title: "Ledger Statement",
    description: "Account-wise or Party-wise transaction history with running Dr/Cr balance.",
    icon: BookOpen,
  },
  {
    href: "/reports/trial-balance",
    title: "Trial Balance",
    description: "Verify closing Debit and Credit balances across all active accounts.",
    icon: Scale,
  },
];

async function ReportsHubContent() {
  await connection();
  const session = await getSessionUser();
  const isGstRegistered = session?.tenantId
    ? (await getCachedTenantConfig(session.tenantId)).isGstRegistered
    : true;
  const visibleCards = REPORT_CARDS.filter(
    (card) => isGstRegistered || card.href !== "/reports/gst"
  );

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {visibleCards.map((report) => {
          const Icon = report.icon;
          return (
            <Link key={report.href} href={report.href} className="block group">
              <Card className="h-full transition-colors group-hover:border-primary/50">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="p-2 rounded-lg bg-muted text-foreground/85 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <CardTitle className="text-base pt-2">{report.title}</CardTitle>
                  <CardDescription>{report.description}</CardDescription>
                </CardHeader>
                <CardContent className="pt-0 text-xs font-medium text-primary">
                  Open report
                </CardContent>
              </Card>
            </Link>
          );
        })}
    </div>
  );
}

export default function ReportsHubPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
      </div>

      <Suspense
        fallback={
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-36 rounded-xl bg-muted/50 animate-pulse" />
            ))}
          </div>
        }
      >
        <ReportsHubContent />
      </Suspense>
    </div>
  );
}
