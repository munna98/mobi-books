"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatEnumLabel } from "@/lib/utils";
import { PwaInstallBanner, usePwaInstall } from "@/components/PwaRegistrar";
import { ThemeToggle } from "@/components/ThemeToggle";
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
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Building2,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  UserCheck,
} from "lucide-react";

type Role = "SUPER_ADMIN" | "OWNER" | "ACCOUNTANT" | "COUNTER_STAFF";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: Role[];
  gstOnly?: boolean;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Platform",
    items: [
      { href: "/admin", label: "Manage Clients", icon: Building2, roles: ["SUPER_ADMIN"] },
    ],
  },
  {
    label: "Daily Counter",
    items: [
      { href: "/", label: "Home", icon: Home, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
      { href: "/sales/new", label: "Sale", icon: Receipt, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
      { href: "/purchases/new", label: "Purchase", icon: ShoppingBag, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
      { href: "/repairs", label: "Repair Jobs", icon: Wrench, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
      { href: "/vouchers/receipt", label: "Money In", icon: ArrowDownLeft, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
      { href: "/vouchers/payment", label: "Money Out", icon: ArrowUpRight, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
    ],
  },
  {
    label: "Stock & Parties",
    items: [
      { href: "/stock/imeis", label: "Phone Stock", icon: Smartphone },
      { href: "/refurb", label: "Used Phone Refurb", icon: Sparkles },
      { href: "/items", label: "Products & Prices", icon: Package },
      { href: "/tax-slabs", label: "Tax Slabs", icon: Percent, roles: ["OWNER", "ACCOUNTANT"], gstOnly: true },
      { href: "/parties", label: "Customers & Suppliers", icon: Users },
      { href: "/staff", label: "Staff & Salary", icon: UserCheck, roles: ["OWNER", "ACCOUNTANT"] },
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
      { href: "/accounts", label: "Chart of Accounts", icon: Landmark, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/opening-balances", label: "Import Opening Balances", icon: ArrowUpDown, roles: ["OWNER", "ACCOUNTANT"] },
    ],
  },
  {
    label: "Reports",
    items: [
      { href: "/reports", label: "All Reports", icon: FileSpreadsheet, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/sales", label: "Sales & Margins", icon: BarChart3, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/stock", label: "Stock & Ageing", icon: Package, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/outstanding", label: "Outstanding & EMI", icon: CreditCard, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/financials", label: "P&L & Balance Sheet", icon: Landmark, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/gst", label: "GSTR-1 & GSTR-3B", icon: Receipt, roles: ["OWNER", "ACCOUNTANT"], gstOnly: true },
      { href: "/reports/repairs", label: "Repairs & Returns", icon: Wrench, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/day-book", label: "Day Book", icon: FileSpreadsheet, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/ledger", label: "Ledger Statement", icon: BookOpen, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/reports/trial-balance", label: "Trial Balance", icon: Scale, roles: ["OWNER", "ACCOUNTANT"] },
    ],
  },
  {
    label: "Help",
    items: [
      { href: "/guide", label: "User Guide", icon: HelpCircle },
    ],
  },
];

const EXTRA_ROUTE_TITLES: Record<string, string> = {
  "/login": "Sign In",
  "/admin": "Manage Clients",
  "/stock": "Phone Stock",
  "/owner": "Owner Dashboard",
};

const MOBILE_DOCK = [
  { href: "/", label: "Home", icon: Home },
  { href: "/sales/new", label: "Sell", icon: Receipt },
  { href: "/purchases/new", label: "Buy", icon: ShoppingBag },
  { href: "/vouchers/receipt", label: "Money In", icon: ArrowDownLeft },
];

function isItemActive(href: string, pathname: string): boolean {
  if (href === "/" || href === "/reports" || href === "/vouchers") {
    return pathname === href;
  }
  return pathname.startsWith(href);
}

const TOP_DIRECT_LINKS: NavItem[] = [
  { href: "/admin", label: "Manage Clients", icon: Building2, roles: ["SUPER_ADMIN"] },
  { href: "/sales/new", label: "Sale", icon: Receipt, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
  { href: "/purchases/new", label: "Purchase", icon: ShoppingBag, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
  { href: "/items", label: "Products", icon: Package, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
  { href: "/repairs", label: "Repairs", icon: Wrench, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
];

interface TopDropdownConfig {
  id: string;
  label: string;
  compactLabel?: string;
  columns?: 1 | 2;
  items: NavItem[];
}

const TOP_DROPDOWNS: TopDropdownConfig[] = [
  {
    id: "vouchers",
    label: "Vouchers",
    items: [
      { href: "/vouchers/receipt", label: "Money In", icon: ArrowDownLeft, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
      { href: "/vouchers/payment", label: "Money Out", icon: ArrowUpRight, roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"] },
      { href: "/vouchers/credit-note", label: "Customer Return", icon: Undo2 },
      { href: "/vouchers/debit-note", label: "Return to Supplier", icon: Undo2, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/vouchers/contra", label: "Cash ↔ Bank", icon: ArrowLeftRight, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/vouchers/journal", label: "Journal (Dr/Cr)", icon: BookOpen, roles: ["OWNER", "ACCOUNTANT"] },
    ],
  },
  {
    id: "stock",
    label: "Stock & Parties",
    compactLabel: "Stock",
    items: NAV_GROUPS.find((g) => g.label === "Stock & Parties")?.items ?? [],
  },
  {
    id: "books",
    label: "Books",
    items: [
      { href: "/accounts", label: "Chart of Accounts", icon: Landmark, roles: ["OWNER", "ACCOUNTANT"] },
      { href: "/opening-balances", label: "Import Opening Balances", icon: ArrowUpDown, roles: ["OWNER", "ACCOUNTANT"] },
    ],
  },
  {
    id: "reports",
    label: "Reports",
    columns: 2,
    items: NAV_GROUPS.find((g) => g.label === "Reports")?.items ?? [],
  },
];

const DEFAULT_COLLAPSED_GROUPS = new Set(["Reports", "Returns & Books"]);

export interface AppShellUser {
  name: string;
  role: Role;
  tenantName?: string | null;
  isGstRegistered?: boolean;
}

export function AppShell({
  children,
  initialUser,
}: {
  children: React.ReactNode;
  initialUser?: AppShellUser | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [menuState, setMenuState] = useState<{ id: string; pathname: string } | null>(null);
  const openMenu = menuState && menuState.pathname === pathname ? menuState.id : null;
  const setOpenMenu = (id: string | null) =>
    setMenuState(id ? { id, pathname } : null);
  const desktopNavRef = useRef<HTMLDivElement>(null);
  const [fetchedUser, setFetchedUser] = useState<AppShellUser | null>(null);
  const [logoutForInitial, setLogoutForInitial] = useState<AppShellUser | null | undefined>(undefined);
  const user =
    logoutForInitial !== undefined && logoutForInitial === initialUser
      ? null
      : initialUser !== undefined
        ? initialUser
        : fetchedUser;
  const { canInstall, triggerInstall } = usePwaInstall();

  const filterByRole = (items: NavItem[]) =>
    items.filter(
      (item) =>
        (!item.roles || !user || item.roles.includes(user.role)) &&
        (!item.gstOnly || user?.isGstRegistered !== false)
    );

  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (desktopNavRef.current && !desktopNavRef.current.contains(e.target as Node)) {
        setMenuState(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuState(null);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  const currentTitle = useMemo(() => {
    if (EXTRA_ROUTE_TITLES[pathname]) return EXTRA_ROUTE_TITLES[pathname];
    for (const group of NAV_GROUPS) {
      const exact = group.items.find((item) => item.href === pathname);
      if (exact) return exact.label;
    }
    for (const group of NAV_GROUPS) {
      const prefix = group.items.find(
        (item) => item.href !== "/" && pathname.startsWith(item.href)
      );
      if (prefix) return prefix.label;
    }
    return "MobiBooks";
  }, [pathname]);

  useEffect(() => {
    if (initialUser !== undefined) return;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setFetchedUser(d.user ?? null);
      })
      .catch(() => {});
  }, [initialUser]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setLogoutForInitial(initialUser);
    setFetchedUser(null);
    setMobileOpen(false);
    router.push("/login");
    router.refresh();
  }

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  const handleBack = () => {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  const renderNavContent = (isMobileSheet: boolean) => (
    <div className={isMobileSheet ? "space-y-5" : "space-y-5 pb-6"}>
      <div className="px-3 py-2.5 rounded-xl bg-sidebar-accent/50 border border-sidebar-border flex items-center justify-between text-xs">
        <div className="min-w-0">
          <div className="font-semibold text-sidebar-foreground truncate">
            {user ? user.name : "Not Signed In"}
          </div>
          <div className="text-muted-foreground truncate">
            {user
              ? `${user.tenantName ? `${user.tenantName}${user.isGstRegistered === false ? " (Non-GST)" : ""} · ` : ""}${formatEnumLabel(user.role)}`
              : "Sign in to access your shop"}
          </div>
        </div>
        <div className="shrink-0">
          {user ? (
            <button
              type="button"
              onClick={handleLogout}
              className="text-muted-foreground hover:text-destructive flex items-center gap-1 font-medium py-1 px-2 rounded-lg active:scale-95 transition-transform"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          ) : (
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="text-sidebar-primary hover:underline flex items-center gap-1 font-medium py-1 px-2 rounded-lg active:scale-95 transition-transform"
            >
              <LogIn className="w-3.5 h-3.5" />
              Login
            </Link>
          )}
        </div>
      </div>

      {isMobileSheet && canInstall && (
        <button
          type="button"
          onClick={() => {
            void triggerInstall();
            setMobileOpen(false);
          }}
          className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl bg-primary/10 text-primary border border-primary/20 text-sm font-semibold active:scale-[0.98] transition-transform"
        >
          <span className="flex items-center gap-2.5">
            <Download className="w-4 h-4 shrink-0" />
            Install MobiBooks App
          </span>
          <span className="text-xs font-medium opacity-80">Add</span>
        </button>
      )}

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
                const active = isItemActive(item.href, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 rounded-xl text-sm transition-all active:scale-[0.98] ${
                      isMobileSheet ? "min-h-11 py-2.5" : "py-2.5"
                    } ${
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
    </div>
  );

  const isHome = pathname === "/";

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Native-style Mobile Top App Bar */}
      <header className="md:hidden sticky top-0 z-30 bg-sidebar/90 backdrop-blur-lg text-sidebar-foreground border-b border-sidebar-border/80 pt-[env(safe-area-inset-top)] shadow-xs">
        <div className="flex items-center justify-between px-3 h-14">
          {isHome ? (
            <Link
              href="/"
              className="font-bold tracking-tight text-base flex items-center gap-2.5 pl-1 active:opacity-75 transition-opacity"
            >
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-sidebar-primary text-sidebar-primary-foreground font-extrabold text-sm shadow-xs">
                ₹
              </span>
              <span>{user?.tenantName || "MobiBooks"}</span>
            </Link>
          ) : (
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center justify-center w-10 h-10 -ml-1 rounded-xl text-sidebar-foreground hover:bg-sidebar-accent active:scale-95 transition-all"
                aria-label="Go Back"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <span className="font-semibold text-base tracking-tight truncate">
                {currentTitle}
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle className="w-10 h-10 bg-sidebar-accent/70 hover:bg-sidebar-accent text-sidebar-accent-foreground border border-sidebar-border/70" />
            <Link
              href="/guide"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-sidebar-accent/70 hover:bg-sidebar-accent text-sidebar-accent-foreground border border-sidebar-border/70 active:scale-95 transition-all"
              aria-label="User Guide"
            >
              <HelpCircle className="w-5 h-5" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-sidebar-accent/70 hover:bg-sidebar-accent text-sidebar-accent-foreground border border-sidebar-border/70 active:scale-95 transition-all"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Top Navigation Bar */}
      <header
        ref={desktopNavRef}
        className="hidden md:block sticky top-0 z-30 bg-sidebar/95 backdrop-blur-md text-sidebar-foreground border-b border-sidebar-border"
      >
        <div className="w-full px-3 lg:px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 lg:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!sidebarCollapsed}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors shrink-0"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <Link
              href={user?.role === "SUPER_ADMIN" ? "/admin" : "/"}
              onClick={() => setOpenMenu(null)}
              className="flex items-center gap-2.5 shrink-0 rounded-lg py-1 pr-1 hover:opacity-85 transition-opacity"
            >
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-sidebar-primary text-sidebar-primary-foreground font-extrabold text-sm shadow-xs">
                ₹
              </span>
              <div className="leading-tight">
                <div className="font-bold text-sm tracking-tight">MobiBooks</div>
                <div className="hidden xl:block text-[11px] text-muted-foreground truncate max-w-[140px]">
                  {user?.tenantName || (user?.role === "SUPER_ADMIN" ? "Platform Admin" : "Shop Billing & Accounts")}
                </div>
              </div>
            </Link>

            <nav className="flex items-center gap-0.5 lg:gap-1" aria-label="Primary">
              {filterByRole(TOP_DIRECT_LINKS).map((item) => {
                const Icon = item.icon;
                const active = isItemActive(item.href, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpenMenu(null)}
                    className={`inline-flex items-center gap-1.5 px-2 lg:px-2.5 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors ${
                      active
                        ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-xs"
                        : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground font-medium"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {TOP_DROPDOWNS.map((group) => {
                const visibleItems = filterByRole(group.items);
                if (visibleItems.length === 0) return null;
                const isOpen = openMenu === group.id;
                const hasActive = visibleItems.some((item) => isItemActive(item.href, pathname));
                const isTwoCol = group.columns === 2 && visibleItems.length > 4;

                return (
                  <div key={group.id} className="relative">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-haspopup="menu"
                      onClick={() => setOpenMenu(isOpen ? null : group.id)}
                      className={`inline-flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors ${
                        hasActive
                          ? "bg-sidebar-primary/12 text-sidebar-primary font-semibold"
                          : isOpen
                          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                          : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground font-medium"
                      }`}
                    >
                      {group.compactLabel ? (
                        <>
                          <span className="lg:hidden">{group.compactLabel}</span>
                          <span className="hidden lg:inline">{group.label}</span>
                        </>
                      ) : (
                        <span>{group.label}</span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 opacity-70 transition-transform duration-150 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div
                        role="menu"
                        className={`absolute left-0 top-full mt-1.5 rounded-xl bg-popover text-popover-foreground border border-border shadow-lg p-1.5 z-50 ${
                          isTwoCol
                            ? "w-[400px] grid grid-cols-2 gap-1"
                            : "w-60 space-y-0.5"
                        }`}
                      >
                        {visibleItems.map((item) => {
                          const Icon = item.icon;
                          const active = isItemActive(item.href, pathname);
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              role="menuitem"
                              onClick={() => setOpenMenu(null)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors ${
                                active
                                  ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold"
                                  : "text-popover-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                              }`}
                            >
                              <Icon className="w-4 h-4 shrink-0 opacity-85" />
                              <span className="truncate">{item.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle className="w-8 h-8 rounded-lg text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" />
            <Link
              href="/guide"
              onClick={() => setOpenMenu(null)}
              title="User Guide"
              aria-label="User Guide"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors ${
                pathname.startsWith("/guide")
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              }`}
            >
              <HelpCircle className="w-4 h-4" />
            </Link>

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={openMenu === "user"}
                  aria-haspopup="menu"
                  onClick={() => setOpenMenu(openMenu === "user" ? null : "user")}
                  className={`inline-flex items-center gap-1.5 pl-2 pr-2 py-1.5 rounded-lg text-[13px] border border-sidebar-border/80 transition-colors ${
                    openMenu === "user"
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "bg-sidebar-accent/40 hover:bg-sidebar-accent text-sidebar-foreground"
                  }`}
                >
                  <User className="w-3.5 h-3.5 shrink-0 opacity-75" />
                  <span className="font-medium max-w-[110px] truncate">{user.name}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 opacity-70 transition-transform duration-150 ${
                      openMenu === "user" ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {openMenu === "user" && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-popover text-popover-foreground border border-border shadow-lg p-1.5 z-50"
                  >
                    <div className="px-2.5 py-2 border-b border-border/70 mb-1">
                      <div className="text-xs font-semibold truncate">{user.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {user.tenantName ? `${user.tenantName} · ` : ""}
                        {formatEnumLabel(user.role)}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenu(null);
                        void handleLogout();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[13px] text-destructive hover:bg-destructive/10 font-medium transition-colors"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setOpenMenu(null)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium bg-sidebar-primary text-sidebar-primary-foreground hover:opacity-90 transition-opacity"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Native Slide-Up Bottom Sheet Menu */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/45 backdrop-blur-[2px] animate-in fade-in duration-150"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="bg-sidebar text-sidebar-foreground rounded-t-2xl border-t border-sidebar-border max-h-[85dvh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
            </div>
            <div className="flex items-center justify-between px-4 py-2 border-b border-sidebar-border">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-sidebar-primary text-sidebar-primary-foreground font-extrabold text-xs">
                  ₹
                </span>
                <span className="font-bold text-base">All Modules</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl hover:bg-sidebar-accent active:scale-95 transition-all"
                aria-label="Close Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="overflow-y-auto overscroll-contain p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              {renderNavContent(true)}
            </nav>
          </div>
        </div>
      )}

      {/* Desktop Body: Collapsible Sidebar + Main Content */}
      <div className="flex-1 flex min-w-0">
        <aside
          aria-label="Sidebar Navigation"
          className={`hidden md:flex md:flex-col shrink-0 bg-sidebar text-sidebar-foreground border-r border-sidebar-border sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto transition-[width] duration-200 z-20 ${
            sidebarCollapsed ? "w-16" : "w-60"
          }`}
        >
          <nav className={sidebarCollapsed ? "p-2 space-y-1.5" : "p-2.5 space-y-3 pb-6"}>
            {NAV_GROUPS.map((group, groupIdx) => {
              const visibleItems = filterByRole(group.items);
              if (visibleItems.length === 0) return null;

              const hasActiveItem = visibleItems.some((item) =>
                isItemActive(item.href, pathname)
              );
              const isOpen =
                collapsedGroups[group.label] !== undefined
                  ? !collapsedGroups[group.label]
                  : !DEFAULT_COLLAPSED_GROUPS.has(group.label) || hasActiveItem;

              if (sidebarCollapsed) {
                return (
                  <div
                    key={group.label}
                    className={
                      groupIdx > 0
                        ? "pt-1.5 border-t border-sidebar-border/60 space-y-1"
                        : "space-y-1"
                    }
                  >
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const active = isItemActive(item.href, pathname);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          title={item.label}
                          aria-label={item.label}
                          className={`flex items-center justify-center w-10 h-10 mx-auto rounded-xl transition-colors ${
                            active
                              ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-xs"
                              : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                        </Link>
                      );
                    })}
                  </div>
                );
              }

              return (
                <div key={group.label}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setCollapsedGroups((prev) => ({
                        ...prev,
                        [group.label]: isOpen,
                      }))
                    }
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors"
                  >
                    <span>{group.label}</span>
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        isOpen ? "rotate-90" : ""
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="mt-1 space-y-0.5">
                      {visibleItems.map((item) => {
                        const Icon = item.icon;
                        const active = isItemActive(item.href, pathname);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] transition-colors ${
                              active
                                ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-xs"
                                : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-3.5 sm:p-4 md:p-6 lg:p-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-10 max-w-7xl w-full mx-auto">
          <PwaInstallBanner />
          {children}
        </main>
      </div>

      {/* Mobile Native Sticky Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-card/90 backdrop-blur-lg border-t border-border/80 z-30 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="grid grid-cols-5 h-16">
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
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium active:scale-95 transition-transform ${
                  active ? "text-primary font-semibold" : "text-muted-foreground"
                }`}
              >
                <span
                  className={`flex items-center justify-center w-12 h-7 rounded-full transition-colors ${
                    active ? "bg-primary/12" : ""
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium active:scale-95 transition-transform ${
              mobileOpen ? "text-primary font-semibold" : "text-muted-foreground"
            }`}
          >
            <span
              className={`flex items-center justify-center w-12 h-7 rounded-full transition-colors ${
                mobileOpen ? "bg-primary/12" : ""
              }`}
            >
              <Menu className="w-5 h-5" />
            </span>
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
