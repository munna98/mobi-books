"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  History,
  ListFilter,
  Receipt,
  ShoppingBag,
  Undo2,
} from "lucide-react";

type Role = "SUPER_ADMIN" | "OWNER" | "ACCOUNTANT" | "COUNTER_STAFF";

export type VoucherTypeKey =
  | "SALES"
  | "PURCHASE"
  | "RECEIPT"
  | "PAYMENT"
  | "CONTRA"
  | "JOURNAL"
  | "CREDIT_NOTE"
  | "DEBIT_NOTE";

interface VoucherNavItem {
  href: string;
  label: string;
  type: VoucherTypeKey;
  icon: React.ComponentType<{ className?: string }>;
  roles?: Role[];
}

export const VOUCHER_NAV_ITEMS: VoucherNavItem[] = [
  {
    href: "/sales/new",
    label: "Sale",
    type: "SALES",
    icon: Receipt,
    roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"],
  },
  {
    href: "/purchases/new",
    label: "Buy Stock",
    type: "PURCHASE",
    icon: ShoppingBag,
    roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"],
  },
  {
    href: "/vouchers/receipt",
    label: "Money In",
    type: "RECEIPT",
    icon: ArrowDownLeft,
    roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"],
  },
  {
    href: "/vouchers/payment",
    label: "Money Out",
    type: "PAYMENT",
    icon: ArrowUpRight,
    roles: ["OWNER", "ACCOUNTANT", "COUNTER_STAFF"],
  },
  {
    href: "/vouchers/contra",
    label: "Cash ↔ Bank",
    type: "CONTRA",
    icon: ArrowLeftRight,
    roles: ["OWNER", "ACCOUNTANT"],
  },
  {
    href: "/vouchers/journal",
    label: "Journal",
    type: "JOURNAL",
    icon: BookOpen,
    roles: ["OWNER", "ACCOUNTANT"],
  },
  {
    href: "/vouchers/credit-note",
    label: "Customer Return",
    type: "CREDIT_NOTE",
    icon: Undo2,
  },
  {
    href: "/vouchers/debit-note",
    label: "Supplier Return",
    type: "DEBIT_NOTE",
    icon: Undo2,
    roles: ["OWNER", "ACCOUNTANT"],
  },
];

let cachedRolePromise: Promise<Role | null> | null = null;
function fetchUserRole(): Promise<Role | null> {
  if (!cachedRolePromise) {
    cachedRolePromise = fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d?.user?.role as Role) ?? null)
      .catch(() => null);
  }
  return cachedRolePromise;
}

interface VoucherNavProps {
  /** Current voucher type when on a creation or detail page */
  voucherType?: string | null;
  /** Optional newly posted voucher number to immediately reflect in the "Last" link */
  lastPostedNumber?: string | null;
  /** Hide the "Last: ..." shortcut when already viewing a voucher detail page */
  hideLatestShortcut?: boolean;
}

export function VoucherNav({
  voucherType,
  lastPostedNumber,
  hideLatestShortcut = false,
}: VoucherNavProps) {
  const pathname = usePathname();
  const [role, setRole] = useState<Role | null>(null);
  const [latestNumber, setLatestNumber] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    fetchUserRole().then((r) => {
      if (!ignore) setRole(r);
    });
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    if (hideLatestShortcut || !voucherType) {
      return;
    }
    let ignore = false;
    fetch(
      `/api/vouchers?voucherType=${encodeURIComponent(voucherType)}&limit=1&compact=1`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!ignore) {
          const first = data?.vouchers?.[0]?.voucherNumber ?? null;
          setLatestNumber(first);
        }
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [voucherType, hideLatestShortcut, lastPostedNumber]);

  const effectiveLatest =
    hideLatestShortcut || !voucherType ? null : lastPostedNumber || latestNumber;
  const currentItem = voucherType
    ? VOUCHER_NAV_ITEMS.find((item) => item.type === voucherType) ?? null
    : null;
  const visibleItems = VOUCHER_NAV_ITEMS.filter(
    (item) => !item.roles || !role || item.roles.includes(role)
  );
  const isAllVouchersActive = pathname === "/vouchers";

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/90 px-2.5 py-2 shadow-xs">
      <nav
        aria-label="Voucher navigation"
        className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0"
      >
        {currentItem ? (
          <>
            {(() => {
              const Icon = currentItem.icon;
              const active =
                pathname === currentItem.href ||
                pathname.startsWith(`${currentItem.href}/`);
              return (
                <Link
                  href={currentItem.href}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{currentItem.label}</span>
                </Link>
              );
            })()}

            <span className="mx-1 h-4 w-px shrink-0 bg-slate-200" aria-hidden="true" />

            <Link
              href={`/vouchers?type=${encodeURIComponent(currentItem.type)}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <ListFilter className="h-3.5 w-3.5" />
              <span>All {currentItem.label}</span>
            </Link>
          </>
        ) : (
          <>
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <span className="mx-1 h-4 w-px shrink-0 bg-slate-200" aria-hidden="true" />

            <Link
              href="/vouchers"
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isAllVouchersActive
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <ListFilter className="h-3.5 w-3.5" />
              <span>All Vouchers</span>
            </Link>
          </>
        )}
      </nav>

      {!hideLatestShortcut && effectiveLatest && (
        <Link
          href={`/vouchers/${encodeURIComponent(effectiveLatest)}`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100"
          title="Open latest voucher of this type"
        >
          <History className="h-3.5 w-3.5 text-slate-500" />
          <span>Last:</span>
          <span className="font-mono font-semibold text-slate-900">
            {effectiveLatest}
          </span>
          <ArrowRight className="h-3 w-3 text-slate-400" />
        </Link>
      )}
    </div>
  );
}
