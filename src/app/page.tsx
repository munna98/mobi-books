import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { getTrialBalance } from "@/lib/accounting-reports";
import { getOutstandingReport, getSalesByItemType } from "@/lib/business-reports";
import { formatPaise } from "@/lib/money";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ItemTypeSalesSummary,
  type ItemTypeSaleRow,
} from "@/components/ItemTypeSalesSummary";
import {
  Receipt,
  ShoppingBag,
  ArrowDownLeft,
  ArrowUpRight,
  Smartphone,
  CreditCard,
  Undo2,
  FileSpreadsheet,
  Download,
} from "lucide-react";

function serializeSalesRows(
  rows: Awaited<ReturnType<typeof getSalesByItemType>>
): ItemTypeSaleRow[] {
  return rows.map((r) => ({
    itemType: r.itemType,
    qty: r.qty,
    taxablePaise: r.taxablePaise.toString(),
    gstPaise: r.gstPaise.toString(),
    grossPaise: r.grossPaise.toString(),
    costPaise: r.costPaise.toString(),
    profitPaise: r.profitPaise.toString(),
  }));
}

async function OwnerHeaderActions() {
  await connection();
  const session = await getSessionUser();
  const isOwner = session?.role === "OWNER";
  if (!isOwner) return null;

  return (
    <a href="/api/cron/backup" download>
      <Button size="sm" variant="outline">
        <Download className="w-4 h-4 mr-1" /> Backup Now
      </Button>
    </a>
  );
}

async function ShopSnapshot() {
  await connection();
  const session = await getSessionUser();
  if (!session) {
    return (
      <Card>
        <CardContent className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="font-semibold text-base">Welcome to MobiBooks</div>
            <p className="text-sm text-muted-foreground">
              Sign in with your shop username and password to view your dashboard, stock, and accounts.
            </p>
          </div>
          <Link href="/login">
            <Button>Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }
  if (!session.tenantId) {
    return (
      <Card>
        <CardContent className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="font-semibold text-base">Platform Super Admin</div>
            <p className="text-sm text-muted-foreground">
              Create and manage mobile shop clients (like Mobi Home) from the Client Management portal.
            </p>
          </div>
          <Link href="/admin">
            <Button>Open Manage Clients</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const tid = session.tenantId;
  const showOwnerSections = session.role === "OWNER";
  const showBooksAndCash =
    session.role === "OWNER" || session.role === "ACCOUNTANT";

  let newPhonesInStock = 0;
  let usedPhonesInStock = 0;
  let accessoryUnits = 0;
  let pendingEmiCount = 0;
  let pendingEmiPaise = 0n;
  let receivablesPaise = 0n;
  let receivablesCount = 0;
  let payablesPaise = 0n;
  let payablesCount = 0;
  let partyCount = 0;
  let openRepairsCount = 0;
  let readyRepairsCount = 0;
  let tbNet = 0n;
  let cashBankTotalPaise = 0n;
  let cashBankList: Array<{ id: string; code: string; name: string; balancePaise: bigint }> = [];
  let todaySales: ItemTypeSaleRow[] = [];
  let monthSales: ItemTypeSaleRow[] = [];
  let allTimeSales: ItemTypeSaleRow[] = [];
  let recentSales: Array<{
    id: string;
    voucherNumber: string;
    voucherDate: Date;
    totalPaise: bigint;
    party: { name: string } | null;
  }> = [];
  let dbError: string | null = null;

  try {
    const todayStr = new Date().toISOString().slice(0, 10);
    const today = new Date(`${todayStr}T00:00:00.000Z`);
    const monthStart = new Date(`${todayStr.slice(0, 7)}-01T00:00:00.000Z`);

    const [
      newPhones,
      usedPhones,
      accessoriesAgg,
      emiAgg,
      parties,
      openRepairs,
      readyRepairs,
      tb,
      todayRaw,
      monthRaw,
      allRaw,
      cashBankAccounts,
      recent,
      outstanding,
    ] = await Promise.all([
      prisma.phoneUnit.count({ where: { tenantId: tid, status: "IN_STOCK", itemType: "NEW_PHONE" } }),
      prisma.phoneUnit.count({ where: { tenantId: tid, status: "IN_STOCK", itemType: "USED_PHONE" } }),
      prisma.itemMaster.aggregate({
        where: { tenantId: tid, itemType: "ACCESSORY", isActive: true },
        _sum: { stockQty: true },
      }),
      prisma.emiRecord.aggregate({
        where: { tenantId: tid, isSettled: false },
        _count: { id: true },
        _sum: { principalPaise: true },
      }),
      prisma.party.count({ where: { tenantId: tid, isActive: true } }),
      prisma.repairJobCard.count({
        where: { tenantId: tid, status: { in: ["RECEIVED", "IN_REPAIR", "READY"] } },
      }),
      prisma.repairJobCard.count({ where: { tenantId: tid, status: "READY" } }),
      showBooksAndCash ? getTrialBalance(tid) : Promise.resolve({ netDifferencePaise: 0n }),
      getSalesByItemType(tid, today, today),
      getSalesByItemType(tid, monthStart, today),
      getSalesByItemType(tid),
      showBooksAndCash
        ? prisma.ledgerAccount.findMany({
            where: { tenantId: tid, subGroup: { in: ["CASH", "BANK"] }, isActive: true },
            orderBy: { code: "asc" },
          })
        : Promise.resolve([]),
      prisma.voucher.findMany({
        where: { tenantId: tid, voucherType: "SALES" },
        orderBy: [{ voucherDate: "desc" }, { createdAt: "desc" }],
        take: 5,
        select: {
          id: true,
          voucherNumber: true,
          voucherDate: true,
          totalPaise: true,
          party: { select: { name: true } },
        },
      }),
      showOwnerSections
        ? getOutstandingReport(tid, today)
        : Promise.resolve({ receivables: [], payables: [] }),
    ]);

    if (showBooksAndCash) {
      cashBankList = await Promise.all(
        cashBankAccounts.map(async (acc) => {
          const agg = await prisma.ledgerEntry.aggregate({
            where: { tenantId: tid, accountId: acc.id },
            _sum: { debitPaise: true, creditPaise: true },
          });
          return {
            id: acc.id,
            code: acc.code,
            name: acc.name,
            balancePaise: (agg._sum.debitPaise ?? 0n) - (agg._sum.creditPaise ?? 0n),
          };
        })
      );
      cashBankTotalPaise = cashBankList.reduce((s, a) => s + a.balancePaise, 0n);
    }

    if (showOwnerSections) {
      receivablesCount = outstanding.receivables.length;
      receivablesPaise = outstanding.receivables.reduce(
        (s, r) => s + r.pendingPaise,
        0n
      );
      payablesCount = outstanding.payables.length;
      payablesPaise = outstanding.payables.reduce((s, r) => s + r.pendingPaise, 0n);
    }

    newPhonesInStock = newPhones;
    usedPhonesInStock = usedPhones;
    accessoryUnits = accessoriesAgg._sum.stockQty ?? 0;
    pendingEmiCount = emiAgg._count.id;
    pendingEmiPaise = emiAgg._sum.principalPaise ?? 0n;
    partyCount = parties;
    openRepairsCount = openRepairs;
    readyRepairsCount = readyRepairs;
    tbNet = tb.netDifferencePaise;
    todaySales = serializeSalesRows(todayRaw);
    monthSales = serializeSalesRows(monthRaw);
    allTimeSales = serializeSalesRows(allRaw);
    recentSales = recent;
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database not connected yet.";
  }

  const totalPhonesInStock = newPhonesInStock + usedPhonesInStock;

  return (
    <div className="space-y-6">
      {dbError && (
        <Card>
          <CardContent className="pt-6 text-sm text-destructive">
            Database connection pending: {dbError}
          </CardContent>
        </Card>
      )}

      {/* Key Shop Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <Link href="/stock/imeis" className="block">
          <Card className="h-full">
            <CardHeader className="pb-1">
              <CardDescription>Phones in Stock</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{totalPhonesInStock}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {newPhonesInStock} new • {usedPhonesInStock} used
            </CardContent>
          </Card>
        </Link>

        <Link href="/items" className="block">
          <Card className="h-full">
            <CardHeader className="pb-1">
              <CardDescription>Accessory Stock</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{accessoryUnits}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Units in inventory
            </CardContent>
          </Card>
        </Link>

        <Link href="/emi" className="block">
          <Card className="h-full">
            <CardHeader className="pb-1">
              <CardDescription>Pending EMI</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {formatPaise(pendingEmiPaise)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {pendingEmiCount} bill{pendingEmiCount === 1 ? "" : "s"} pending
            </CardContent>
          </Card>
        </Link>

        <Link href="/repairs" className="block">
          <Card className="h-full">
            <CardHeader className="pb-1">
              <CardDescription>Repair Jobs</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{openRepairsCount}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {readyRepairsCount} ready for pickup
            </CardContent>
          </Card>
        </Link>

        <Link href="/parties" className="block">
          <Card className="h-full">
            <CardHeader className="pb-1">
              <CardDescription>Parties</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{partyCount}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Customers &amp; suppliers
            </CardContent>
          </Card>
        </Link>

        {showBooksAndCash && (
          <Link href="/reports/trial-balance" className="block">
            <Card className="h-full">
              <CardHeader className="pb-1">
                <CardDescription>Cash &amp; Books</CardDescription>
                <CardTitle className="text-lg tabular-nums">
                  {formatPaise(cashBankTotalPaise)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Badge variant={tbNet === 0n ? "success" : "destructive"}>
                  {tbNet === 0n ? "Books Balanced" : "Mismatch"}
                </Badge>
              </CardContent>
            </Card>
          </Link>
        )}
      </div>

      {/* Owner Outstanding Summary */}
      {!dbError && showOwnerSections && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link href="/reports/outstanding" className="block">
            <Card className="h-full">
              <CardHeader className="pb-1">
                <CardDescription>
                  Customer Receivables ({receivablesCount})
                </CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {formatPaise(receivablesPaise)}
                </CardTitle>
              </CardHeader>
            </Card>
          </Link>

          <Link href="/emi" className="block">
            <Card className="h-full">
              <CardHeader className="pb-1">
                <CardDescription>
                  EMI Pending ({pendingEmiCount})
                </CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {formatPaise(pendingEmiPaise)}
                </CardTitle>
              </CardHeader>
            </Card>
          </Link>

          <Link href="/reports/outstanding" className="block">
            <Card className="h-full">
              <CardHeader className="pb-1">
                <CardDescription>
                  Supplier Payables ({payablesCount})
                </CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {formatPaise(payablesPaise)}
                </CardTitle>
              </CardHeader>
            </Card>
          </Link>
        </div>
      )}

      {/* Item-Type Sales Summary */}
      {!dbError && (
        <ItemTypeSalesSummary
          todaySales={todaySales}
          monthSales={monthSales}
          allTimeSales={allTimeSales}
          title="Sales Summary by Item Type"
        />
      )}

      {/* Recent Sales & Cash/Bank Position */}
      {!dbError && (
        <div
          className={`grid grid-cols-1 ${
            showBooksAndCash ? "lg:grid-cols-2" : ""
          } gap-4`}
        >
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Recent Sales Bills</CardTitle>
              <Link href="/reports/day-book">
                <Button variant="link" size="sm" className="px-0">
                  Day Book
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {recentSales.length === 0 ? (
                <p className="text-sm text-muted-foreground">No sales recorded yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Party / Bill</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentSales.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell>
                          <div className="font-medium">
                            {s.party?.name ?? "Walk-in Customer"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            <span className="font-mono">{s.voucherNumber}</span> •{" "}
                            {s.voucherDate.toISOString().slice(0, 10)}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatPaise(s.totalPaise)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {showBooksAndCash && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Cash &amp; Bank Balances</CardTitle>
                <Link href="/reports/trial-balance">
                  <Button variant="link" size="sm" className="px-0">
                    Trial Balance
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                {cashBankList.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No cash/bank accounts found.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Account</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cashBankList.map((cb) => (
                        <TableRow key={cb.id}>
                          <TableCell>
                            <span className="font-mono text-xs text-muted-foreground mr-2">
                              {cb.code}
                            </span>
                            <span className="font-medium">{cb.name}</span>
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatPaise(cb.balancePaise)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

const PRIMARY_ACTIONS = [
  {
    title: "Sale",
    subtitle: "New, used, accessories, exchange & EMI",
    href: "/sales/new",
    icon: Receipt,
  },
  {
    title: "Buy Stock",
    subtitle: "Supplier bill or walk-in old phone",
    href: "/purchases/new",
    icon: ShoppingBag,
  },
  {
    title: "Money In",
    subtitle: "Customer payment or cash received",
    href: "/vouchers/receipt",
    icon: ArrowDownLeft,
  },
  {
    title: "Money Out",
    subtitle: "Pay supplier or shop expense",
    href: "/vouchers/payment",
    icon: ArrowUpRight,
  },
];

const SECONDARY_ACTIONS = [
  { title: "Phone Stock", href: "/stock/imeis", icon: Smartphone },
  { title: "EMI Payouts", href: "/emi", icon: CreditCard },
  { title: "Customer Return", href: "/vouchers/credit-note", icon: Undo2 },
  { title: "Day Book", href: "/reports/day-book", icon: FileSpreadsheet },
];

export default function HomePage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Shop Counter</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Tap an action below to bill a customer, add stock, or record a payment.
          </p>
        </div>
        <Suspense fallback={null}>
          <OwnerHeaderActions />
        </Suspense>
      </div>

      {/* Counter Actions */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {PRIMARY_ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <Link key={action.href} href={action.href} className="block active:scale-[0.98] transition-transform">
              <Card className="h-full hover:bg-muted/50 transition-colors">
                <CardHeader className="flex flex-col sm:flex-row items-start gap-2 sm:gap-3 space-y-0">
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-primary/10 text-primary shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="space-y-0.5 sm:space-y-1">
                    <CardTitle className="text-sm sm:text-base">{action.title}</CardTitle>
                    <CardDescription className="text-[11px] sm:text-xs line-clamp-2">{action.subtitle}</CardDescription>
                  </div>
                </CardHeader>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Live Snapshot */}
      <Suspense
        fallback={
          <div className="text-sm text-muted-foreground">Loading shop snapshot...</div>
        }
      >
        <ShopSnapshot />
      </Suspense>

      {/* Secondary Shortcuts */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Quick Shortcuts
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {SECONDARY_ACTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className="block active:scale-[0.98] transition-transform">
                <Card className="hover:bg-muted/50 transition-colors">
                  <CardContent className="flex items-center gap-2.5 py-3 text-sm font-medium">
                    <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
                    <span>{item.title}</span>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
