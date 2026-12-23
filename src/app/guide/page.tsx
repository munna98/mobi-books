"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  BookOpen,
  HelpCircle,
  Lightbulb,
  Search,
  ShieldCheck,
} from "lucide-react";

type GuideCategory =
  | "ALL"
  | "GETTING_STARTED"
  | "DAILY_COUNTER"
  | "STOCK_PARTIES"
  | "RETURNS_BOOKS";

interface GuideSection {
  id: string;
  category: Exclude<GuideCategory, "ALL">;
  title: string;
  route: string;
  access: "All Roles" | "Owner & Accountant" | "Owner Only";
  summary: string;
  steps: string[];
  tips?: string[];
  keywords: string;
}

interface DoubtItem {
  question: string;
  answer: string;
  relatedRoute?: string;
  relatedLabel?: string;
}

const CATEGORY_TABS: Array<{ id: GuideCategory; label: string }> = [
  { id: "ALL", label: "All Screens" },
  { id: "GETTING_STARTED", label: "Getting Started" },
  { id: "DAILY_COUNTER", label: "Daily Counter" },
  { id: "STOCK_PARTIES", label: "Stock & Parties" },
  { id: "RETURNS_BOOKS", label: "Returns & Books" },
];

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "login",
    category: "GETTING_STARTED",
    title: "Sign In & User Roles",
    route: "/login",
    access: "All Roles",
    summary: "Lock the app to your role using your username and 4-digit PIN.",
    steps: [
      "Open the Login screen from the sidebar (Switch / Login) and enter your Username and 4-digit PIN.",
      "Owner (username: owner, PIN: 1111): Full access to all screens, Owner metrics, and database backups.",
      "Accountant (username: accountant, PIN: 2222): Access to billing, stock, tax slabs, EMI payouts, returns, vouchers, and reports.",
      "Counter Staff (username: counter, PIN: 3333): Focused access to Daily Counter (Sale, Buy Stock, Repairs, Money In/Out) and Stock & Parties.",
    ],
    tips: [
      "Sessions stay signed in for 7 days. Use Switch in the sidebar anytime to change users.",
    ],
    keywords: "login pin role owner accountant counter staff guest switch user",
  },
  {
    id: "home",
    category: "DAILY_COUNTER",
    title: "Home — Shop Counter",
    route: "/",
    access: "All Roles",
    summary: "Your live shop dashboard with one-tap counter actions and stock/cash snapshots.",
    steps: [
      "Tap Sale, Buy Stock, Money In, or Money Out at the top for fast counter billing.",
      "Check Live Snapshot cards: Phones in Stock (New vs. Used), Accessory Stock, Pending EMI, Repair Jobs, and Parties.",
      "Owner & Accountant also see Cash & Books (live Cash/Bank total and Books Balanced status) plus Cash & Bank Balances.",
      "Owner sees Customer Receivables, EMI Pending, Supplier Payables, and the Backup Now button in the top-right.",
    ],
    keywords: "home dashboard counter snapshot backup receivables payables cash bank",
  },
  {
    id: "sale",
    category: "DAILY_COUNTER",
    title: "Sale (Billing & POS)",
    route: "/sales/new",
    access: "All Roles",
    summary: "Bill New Phones, Used Phones, Accessories, and Services with auto-detected GST.",
    steps: [
      "Quick Add by IMEI: Type the last 4+ digits of an IMEI or tap the Camera Scanner button, then click the matching phone chip.",
      "Select Bill Date and Customer (leave as Walk-in Customer for cash/UPI/card; select a named customer for Credit sales).",
      "Add or adjust items using the category pills (All, New, Used, Accessory, Service). Bill type is auto-detected: Standard GST, Margin Scheme (Used Phone), or Service.",
      "Set Payment Legs so Remaining is ₹0.00: combine Cash/UPI/Card/Bank Transfer, Credit (Udhaar), Exchange (old phone trade-in with IMEI & valuation), and EMI (select Finance Company & principal).",
    ],
    tips: [
      "Used Phones (Margin Scheme) cannot be mixed with New Phones, Accessories, or Services on the same bill — save or clear the bill first.",
      "Prices on Standard GST bills are GST-inclusive; Margin Scheme GST is calculated internally on profit margin only.",
    ],
    keywords: "sale bill pos invoice imei scanner camera gst margin scheme exchange trade-in emi credit udhaar upi card cash",
  },
  {
    id: "buy-stock",
    category: "DAILY_COUNTER",
    title: "Buy Stock (Purchases)",
    route: "/purchases/new",
    access: "All Roles",
    summary: "Record stock bought from GST dealers/suppliers or old phones bought from walk-in sellers.",
    steps: [
      "Choose Buying From: select a Supplier / Dealer or Walk-in Seller (Old Phone + KYC).",
      "For Supplier / Dealer: pick Credit (Supplier Bill) or Paid Now (Cash / Bank), then add lines. Use Quick Add Model from Catalog to create missing models, or Bulk Paste IMEIs to add many IMEIs at one unit price.",
      "For Walk-in Seller: add one or more used phones (Model, IMEI, Purchase Cost, Condition Notes), select the Paid From Cash/Bank account, fill Seller Name, Phone, ID Proof (e.g., Aadhaar), Address, and tick Declaration Signed.",
    ],
    tips: [
      "New phones & accessories from suppliers record Normal Input GST. Used phones (dealer or walk-in) record 0% Input GST.",
    ],
    keywords: "purchase buy stock supplier dealer walkin walk-in old phone kyc aadhaar bulk imei catalog itc",
  },
  {
    id: "repairs",
    category: "DAILY_COUNTER",
    title: "Repair Jobs",
    route: "/repairs",
    access: "All Roles",
    summary: "Track phone repairs from intake to parts consumption and GST service billing.",
    steps: [
      "Create Job Card: select a Customer (or type Walk-in Name & Phone), Device Model, optional IMEI, Issue Description, and Estimated Cost.",
      "Filter jobs by status (ALL, RECEIVED, IN_REPAIR, READY, DELIVERED) and update status buttons as repair progresses.",
      "Click Use Part on an active job to consume spare parts/accessories from stock and attach their cost to the job.",
      "Click Deliver, enter the Service Charge (₹), choose Cash/Bank or Credit, and post to generate the Service GST invoice.",
    ],
    keywords: "repair job card service part consume deliver ready intake",
  },
  {
    id: "receipt-payment",
    category: "DAILY_COUNTER",
    title: "Money In (Receipt) & Money Out (Payment)",
    route: "/vouchers/receipt",
    access: "All Roles",
    summary: "Record customer collections, supplier payments, or direct shop expenses/income.",
    steps: [
      "Open Money In (/vouchers/receipt) for cash/bank received, or Money Out (/vouchers/payment) for cash/bank paid.",
      "Choose Target Kind: Party (Customer, Supplier, or Finance Company) or Ledger (e.g., Rent, Electricity, Salary).",
      "When Party is selected, open Pending Bills appear so you can allocate the amount Against Bill, or leave unallocated on-account.",
      "Select the Cash/Bank Account, enter Date, Amount (₹), optional Reference No. & Narration, and post.",
    ],
    tips: [
      "Use Money Out (/vouchers/payment) for shop expenses like rent, tea/snacks, or staff salary.",
    ],
    keywords: "money in out receipt payment pending bills allocate udhaar expense salary rent",
  },
  {
    id: "stock",
    category: "STOCK_PARTIES",
    title: "Phone Stock & Accessories",
    route: "/stock",
    access: "All Roles",
    summary: "Inspect serialized IMEI phones and quantity-tracked accessories with stock values.",
    steps: [
      "View top summary cards for New Phones (serialized), Used Phones (serialized), and Accessories (pcs).",
      "On the Phones tab, filter by status (IN_STOCK, SOLD, RETURNED, ALL) and type, or search by IMEI / IMEI 2 / Model.",
      "On the Accessories tab, search by Name, Brand, SKU, or Barcode, or toggle In-Stock Only.",
    ],
    keywords: "stock imei inventory serialized accessories pcs valuation",
  },
  {
    id: "refurb",
    category: "STOCK_PARTIES",
    title: "Used Phone Refurb",
    route: "/refurb",
    access: "All Roles",
    summary: "Add battery, display, or repair costs to an in-stock used phone.",
    steps: [
      "Select the In-Stock Used Phone (by IMEI) and Date.",
      "Choose Mode: Cash / Bank Expense (enter Cost in ₹) or Stock Part (pick an Accessory/Part and Quantity to deduct from stock).",
      "Enter a short Description and submit — the phone's Refurb Cost increases automatically, reducing taxable Margin on resale.",
    ],
    keywords: "refurb refurbishment used phone margin cost battery display part",
  },
  {
    id: "items",
    category: "STOCK_PARTIES",
    title: "Products & Prices",
    route: "/items",
    access: "All Roles",
    summary: "Manage New Phones, Used Phones, Accessories, and Services in your catalog.",
    steps: [
      "Pick the Item Type tab (New Phone, Used Phone, Accessory, or Service).",
      "Enter Name, Brand/Model (phones) or SKU/Barcode (accessories, with Camera Scanner), HSN/SAC Code, Tax Slab, and Default Sale Price (₹).",
      "Use the search bar and type filter below to find items and edit prices, HSN/SAC codes, or Tax Slabs inline.",
    ],
    keywords: "items products prices catalog hsn sac barcode sku add edit",
  },
  {
    id: "tax-slabs",
    category: "STOCK_PARTIES",
    title: "Tax Slabs",
    route: "/tax-slabs",
    access: "Owner & Accountant",
    summary: "Configure GST rates and tax schemes, and bulk-migrate items between slabs.",
    steps: [
      "Create a new Tax Slab with a unique Code, Name, Scheme (NORMAL, MARGIN_SCHEME, or EXEMPT), and Rate (%).",
      "Edit any slab inline to update its rate for all linked items and future invoices (past invoices remain unchanged).",
      "Use Bulk Migrate Items at the bottom to move items from one slab to another in one click.",
    ],
    keywords: "tax slab gst rate normal margin scheme exempt migrate",
  },
  {
    id: "parties",
    category: "STOCK_PARTIES",
    title: "Customers & Suppliers",
    route: "/parties",
    access: "All Roles",
    summary: "Directory of Customers, Suppliers, EMI Finance Companies, and dual Customer & Suppliers.",
    steps: [
      "Fill in Party Name, Type (Customer, Supplier, Finance Company, or Customer & Supplier), Phone, optional GSTIN, GST State Code, and Address.",
      "Each party automatically gets a linked ledger under Sundry Debtors / Sundry Creditors.",
    ],
    keywords: "parties customers suppliers finance company bajaj gstin state code",
  },
  {
    id: "emi",
    category: "STOCK_PARTIES",
    title: "EMI Payouts",
    route: "/emi",
    access: "Owner & Accountant",
    summary: "Settle pending Finance Company EMI bills and auto-book processing charges.",
    steps: [
      "Select a Pending EMI Bill (principal amount fills automatically).",
      "Choose the Bank / Cash Account receiving the payout and enter the actual Amount Received (₹).",
      "Any shortfall (Principal − Received) is automatically booked to EMI Processing Charges expense.",
      "Enter optional UTR / Reference No. and submit. View Pending and Settled records in the table below.",
    ],
    keywords: "emi payout settlement finance company processing charges bajaj",
  },
  {
    id: "credit-note",
    category: "RETURNS_BOOKS",
    title: "Customer Return (Credit Note)",
    route: "/vouchers/credit-note",
    access: "All Roles",
    summary: "Reverse a sales invoice and restore phone/accessory stock.",
    steps: [
      "Select Return Date and the Original Sales Invoice.",
      "Choose Refund / Reversal Mode: Reverse Original Split (reverses Cash/EMI/Exchange legs), Refund via Cash / Bank, or Credit Customer Account.",
      "Add optional Narration and post to restore stock and reverse GST.",
    ],
    keywords: "credit note customer return sales return refund restore stock",
  },
  {
    id: "debit-note",
    category: "RETURNS_BOOKS",
    title: "Return to Supplier (Debit Note)",
    route: "/vouchers/debit-note",
    access: "Owner & Accountant",
    summary: "Return in-stock New Phones or Accessories to a supplier and reverse Input GST.",
    steps: [
      "Select Date, Supplier, and Return Kind (New Phone by IMEI or Accessory by quantity).",
      "Add Narration and post to deduct stock, reverse Input GST, and adjust the supplier's payable balance.",
    ],
    keywords: "debit note supplier return purchase return reverse input gst",
  },
  {
    id: "contra",
    category: "RETURNS_BOOKS",
    title: "Cash ↔ Bank (Contra)",
    route: "/vouchers/contra",
    access: "Owner & Accountant",
    summary: "Transfer funds between Cash, Bank, and UPI/Card Clearing accounts.",
    steps: [
      "Select Date, Amount (₹), From Account (Source), and To Account (Destination).",
      "Add optional Reference No. / Narration and post (e.g., depositing cash from counter into Bank).",
    ],
    keywords: "contra cash bank transfer deposit withdraw clearing",
  },
  {
    id: "journal",
    category: "RETURNS_BOOKS",
    title: "Journal (Dr / Cr)",
    route: "/vouchers/journal",
    access: "Owner & Accountant",
    summary: "Post manual double-entry accounting vouchers where Total Debit equals Total Credit.",
    steps: [
      "Set Date and optional Reference No. / Narration.",
      "Add two or more lines, choosing Account, optional Party (required for party control accounts), and Debit (₹) or Credit (₹).",
      "Verify the header badge shows Balanced before posting.",
    ],
    keywords: "journal voucher dr cr debit credit manual entry adjustment",
  },
  {
    id: "reports",
    category: "RETURNS_BOOKS",
    title: "Business & GST Reports",
    route: "/reports",
    access: "Owner & Accountant",
    summary: "Dedicated report pages for Sales & Margins, Stock & Ageing, Outstanding & EMI, P&L & Balance Sheet, GSTR-1/3B, and Repairs & Returns.",
    steps: [
      "Open any report directly from the Reports section in the sidebar or from the All Reports hub at /reports.",
      "Use From and To date filters on Sales & Margins (/reports/sales) and GSTR-1 & GSTR-3B (/reports/gst) and click Apply.",
    ],
    keywords: "reports business gst gstr1 gstr3b profit loss p&l balance sheet ageing margin",
  },
  {
    id: "day-book",
    category: "RETURNS_BOOKS",
    title: "Day Book",
    route: "/reports/day-book",
    access: "Owner & Accountant",
    summary: "Chronological register of all posted vouchers and their Debit/Credit lines.",
    steps: [
      "Filter by From Date, To Date, and Voucher Type (Sales, Purchase, Receipt, Payment, Contra, Journal, Credit/Debit Note).",
      "Review every voucher's party, total amount, and underlying ledger entries.",
    ],
    keywords: "day book voucher register daily transactions",
  },
  {
    id: "ledger",
    category: "RETURNS_BOOKS",
    title: "Ledger Statement",
    route: "/reports/ledger",
    access: "Owner & Accountant",
    summary: "Account-wise or Party-wise transaction history with running Dr/Cr balance.",
    steps: [
      "Select an Account (and a Party if the account is a party control ledger).",
      "Optionally filter by From and To dates to view Opening Balance, Debit/Credit rows, Running Balance, and Closing Balance.",
    ],
    keywords: "ledger statement account party running balance opening closing",
  },
  {
    id: "trial-balance",
    category: "RETURNS_BOOKS",
    title: "Trial Balance",
    route: "/reports/trial-balance",
    access: "Owner & Accountant",
    summary: "Verify closing Debit and Credit balances across all active accounts.",
    steps: [
      "Optionally pick an As of Date and click Refresh.",
      "Confirm the status badge shows Net Difference: ₹0.00 (Balanced).",
    ],
    keywords: "trial balance debit credit balanced mismatch",
  },
  {
    id: "accounts",
    category: "RETURNS_BOOKS",
    title: "Chart of Accounts",
    route: "/accounts",
    access: "Owner & Accountant",
    summary: "View seeded system ledgers and create custom expense, income, asset, or liability ledgers.",
    steps: [
      "Filter existing accounts by type (ASSET, LIABILITY, EQUITY, INCOME, EXPENSE).",
      "Use Add Ledger Account at the top with a unique Code, Account Name, Account Type, and Sub-Group.",
    ],
    keywords: "chart of accounts ledgers add custom account",
  },
  {
    id: "opening-balances",
    category: "RETURNS_BOOKS",
    title: "Import Opening Balances",
    route: "/opening-balances",
    access: "Owner & Accountant",
    summary: "Bulk-import ledgers, parties, and opening balances from Tally-style XML.",
    steps: [
      "Upload an .xml file or paste <ENVELOPE> XML content.",
      "Set the Opening Balance Date and click Import Opening Balances.",
    ],
    keywords: "import opening balances xml tally migration",
  },
];

const COMMON_DOUBTS: DoubtItem[] = [
  {
    question: "Why can't I mix a Used Phone and a New Phone on the same Sale bill?",
    answer:
      "Used Phones use the GST Margin Scheme (taxed only on profit margin with no tax line on the customer bill), whereas New Phones and Accessories use Standard GST. Save or clear the current bill before billing the other type.",
    relatedRoute: "/sales/new",
    relatedLabel: "Open Sale",
  },
  {
    question: "How do I record a customer paying off an old Credit (Udhaar) bill?",
    answer:
      "Go to Money In (/vouchers/receipt), select Target Kind = Party, pick the Customer, and allocate the received amount against their pending bill(s) in the table.",
    relatedRoute: "/vouchers/receipt",
    relatedLabel: "Open Money In",
  },
  {
    question: "What happens when a Finance Company deducts EMI processing charges?",
    answer:
      "In EMI Payouts (/emi), enter the actual amount received in your bank. Mobi Home automatically books the difference (Principal − Received) to EMI Processing Charges expense.",
    relatedRoute: "/emi",
    relatedLabel: "Open EMI Payouts",
  },
  {
    question: "How do I add battery or screen repair cost to a Used Phone in stock?",
    answer:
      "Use Used Phone Refurb (/refurb). You can log either a Cash/Bank expense or consume a Stock Part from accessories. This increases the phone's cost basis for Margin Scheme GST.",
    relatedRoute: "/refurb",
    relatedLabel: "Open Refurb",
  },
  {
    question: "Where do I record daily shop expenses like Rent, Electricity, or Salary?",
    answer:
      "Go to Money Out (/vouchers/payment), set Target Kind = Ledger, pick the expense account (e.g., Rent or Indirect Expense), and enter the amount paid from Cash or Bank.",
    relatedRoute: "/vouchers/payment",
    relatedLabel: "Open Money Out",
  },
];

export default function UserGuidePage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GuideCategory>("ALL");

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    return GUIDE_SECTIONS.filter((s) => {
      if (category !== "ALL" && s.category !== category) return false;
      if (!normalizedQuery) return true;
      const haystack = `${s.title} ${s.route} ${s.summary} ${s.steps.join(" ")} ${
        s.tips?.join(" ") ?? ""
      } ${s.keywords}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [category, normalizedQuery]);

  const filteredDoubts = useMemo(() => {
    if (!normalizedQuery) return COMMON_DOUBTS;
    return COMMON_DOUBTS.filter((d) =>
      `${d.question} ${d.answer}`.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-primary" />
            Mobi Home User Guide
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Step-by-step help for every screen, workflow, and common counter doubt.
          </p>
        </div>
        <Link href="/sales/new">
          <Button variant="outline" size="sm">
            Back to Sale Counter
          </Button>
        </Link>
      </div>

      {/* Search & Category Filters */}
      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
            <Input
              className="pl-9 h-10"
              placeholder="Search any screen or doubt (e.g. IMEI, EMI, Margin, Credit Note, KYC, PIN)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  category === tab.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Common Doubts / Quick Answers */}
      {filteredDoubts.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4" />
            Common Doubts &amp; Quick Answers
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredDoubts.map((d) => (
              <Card key={d.question} className="bg-muted/30">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold leading-snug">
                    {d.question}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  <p className="leading-relaxed">{d.answer}</p>
                  {d.relatedRoute && d.relatedLabel && (
                    <Link
                      href={d.relatedRoute}
                      className="inline-flex items-center gap-1 text-primary font-medium hover:underline"
                    >
                      {d.relatedLabel} <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Screen-by-Screen Guide */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Screen-by-Screen Guide ({filteredSections.length})
          </h2>
        </div>

        {filteredSections.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No guide sections matched &ldquo;{query}&rdquo;. Try clearing the search or switching tabs.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredSections.map((section) => (
              <Card key={section.id} className="flex flex-col justify-between">
                <div>
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">{section.title}</CardTitle>
                        <div className="text-xs font-mono text-muted-foreground mt-0.5">
                          {section.route}
                        </div>
                      </div>
                      <Badge
                        variant={
                          section.access === "All Roles" ? "secondary" : "outline"
                        }
                        className="text-[11px] flex items-center gap-1"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        {section.access}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground pt-1">
                      {section.summary}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <ol className="list-decimal list-inside space-y-1.5 text-xs text-foreground/90 leading-relaxed">
                      {section.steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                    {section.tips && section.tips.length > 0 && (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 space-y-1">
                        {section.tips.map((tip, i) => (
                          <div
                            key={i}
                            className="text-xs text-amber-900 flex items-start gap-1.5"
                          >
                            <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                            <span>{tip}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </div>
                <div className="px-6 pb-4 pt-1">
                  <Link href={section.route}>
                    <Button variant="outline" size="sm" className="w-full justify-between">
                      <span>Open {section.title}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
