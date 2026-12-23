"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { formatEnumLabel } from "@/lib/utils";
import {
  BookOpen,
  FileSpreadsheet,
  Home,
  ArrowLeftRight,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  Users,
  Landmark,
  Menu,
  X,
  Package,
  Smartphone,
  ShoppingBag,
  Undo2,
  Receipt,
  CreditCard,
  Wrench,
  Sparkles,
  ArrowUpDown,
  LogIn,
  Percent,
  HelpCircle,
} from "lucide-react";

type Role = "OWNER" | "ACCOUNTANT" | "COUNTER_STAFF";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: Role[];
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Daily Counter",
    items: [
      { href: "/", label: "Home", icon: Home },
      { href: "/sales/new", label: "Sale", icon: Receipt },
      { href: "/purchases/new", label: "Buy Stock", icon: ShoppingBag },
      { href: "/repairs", label: "Repair Jobs", icon: Wrench },
      { href: "/vouchers/receipt", label: "Money In", icon: ArrowDownLeft },
      { href: "/vouchers/payment", label: "Money Out", icon: ArrowUpRight },
    ],
  },
  {
    label: "Stock & Parties",
    items: [
      { href: "/stock/imeis", label: "Phone Stock", icon: Smartphone },
      { href: "/refurb", label: "Used Phone Refurb", icon: Sparkles },
      { href: "/items", label: "Products & Prices", icon: Package },
      { href: "/tax-slabs", label: "Tax Slabs", icon: Percent, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/parties", label: "Customers & Suppliers", icon: Users },
      { href: "/emi", label: "EMI Payouts", icon: CreditCard, roles: ["OWNER", "ACCOUNTANT"] },
    ],
  },
  {
    label: "Returns & Books",
    items: [
      { href: "/vouchers/credit-note", label: "Customer Return", icon: Undo2 },
      { href: "/vouchers/debit-note", label: "Return to Supplier", icon: Undo2, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/vouchers/contra", label: "Cash ↔ Bank", icon: ArrowLeftRight, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/vouchers/journal", label: "Journal (Dr/Cr)", icon: BookOpen, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports", label: "Business & GST Reports", icon: FileSpreadsheet, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/day-book", label: "Day Book", icon: FileSpreadsheet, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/ledger", label: "Ledger Statement", icon: BookOpen, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/trial-balance", label: "Trial Balance", icon: Scale, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/accounts", label: "Chart of Accounts", icon: Landmark, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/opening-balances", label: "Import Opening Balances", icon: ArrowUpDown, roles: ["OWNER", "ACCOUNTANT"] },
    ],
  },
  {
    label: "Help",
    items: [
      { href: "/guide", label: "User Guide", icon: HelpCircle },
    ],
  },
];

const MOBILE_DOCK = [
  { href: "/", label: "Home", icon: Home },
  { href: "/sales/new", label: "Sell", icon: Receipt },
  { href: "/purchases/new", label: "Buy", icon: ShoppingBag },
  { href: "/vouchers/receipt", label: "Money In", icon: ArrowDownLeft },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<{ name: string; role: Role } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user) setUser(d.user);
      })
      .catch(() => {});
  }, [pathname]);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background text-foreground">
      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 bg-sidebar text-sidebar-foreground border-b border-sidebar-border sticky top-0 z-30 shadow-sm">
        <Link href="/" className="font-bold tracking-tight text-base flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-sidebar-primary text-sidebar-primary-foreground font-extrabold text-sm">
            ₹
          </span>
          Mobi Home
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/guide"
            onClick={() => setMobileOpen(false)}
            className="p-2 rounded-lg bg-sidebar-accent hover:bg-sidebar-accent/80 text-sidebar-accent-foreground border border-sidebar-border"
            aria-label="User Guide"
          >
            <HelpCircle className="w-5 h-5" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="p-2 rounded-lg bg-sidebar-accent hover:bg-sidebar-accent/80 text-sidebar-accent-foreground border border-sidebar-border"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Sidebar (Desktop always visible; Mobile drawer when open) */}
      <aside
        className={`${
          mobileOpen ? "block" : "hidden"
        } md:block w-full md:w-64 bg-sidebar text-sidebar-foreground border-b md:border-b-0 md:border-r border-sidebar-border shrink-0 md:min-h-screen md:sticky md:top-0 md:h-screen md:overflow-y-auto z-20`}
      >
        <div className="hidden md:flex items-center gap-2.5 px-5 py-4 border-b border-sidebar-border">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-sidebar-primary text-sidebar-primary-foreground font-extrabold text-base">
            ₹
          </span>
          <div>
            <div className="font-bold text-base leading-tight tracking-tight">Mobi Home</div>
            <div className="text-[11px] text-muted-foreground">Shop Billing &amp; Accounts</div>
          </div>
        </div>

        <nav className="p-3 space-y-5 pb-24 md:pb-6">
          <div className="px-3 py-2 rounded-lg bg-sidebar-accent/50 border border-sidebar-border flex items-center justify-between text-xs">
            <div>
              <div className="font-semibold text-sidebar-foreground">
                {user ? user.name : "Guest Mode"}
              </div>
              <div className="text-muted-foreground">
                {user ? formatEnumLabel(user.role) : "Sign in for role lock"}
              </div>
            </div>
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="text-sidebar-primary hover:underline flex items-center gap-1 font-medium"
            >
              <LogIn className="w-3.5 h-3.5" />
              {user ? "Switch" : "Login"}
            </Link>
          </div>
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (item) => !item.roles || !user || item.roles.includes(user.role)
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.label}>
                <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.href === "/"
                        ? pathname === "/"
                        : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                          active
                            ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-sm"
                            : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-7 pb-24 md:pb-10 max-w-6xl w-full mx-auto">
        {children}
      </main>

      {/* Mobile Sticky Bottom Quick-Action Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-card border-t border-border z-30 grid grid-cols-5 h-16 shadow-[0_-2px_10px_rgba(0,0,0,0.06)]">
        {MOBILE_DOCK.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? "text-primary font-semibold" : "text-muted-foreground"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground"
        >
          <Menu className="w-5 h-5" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
