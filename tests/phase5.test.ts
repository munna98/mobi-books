import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { assertSafeTestDatabase } from "./test-db-guard";
import { seedChartOfAccounts } from "../prisma/seed";
import {
  postSupplierPurchase,
  postWalkInUsedPhonePurchase,
} from "../src/lib/purchase-engine";
import { postSalesInvoice } from "../src/lib/sales-engine";
import {
  getGstSummary,
  getItemMarginReport,
  getOutstandingReport,
  getPnlAndBalanceSheet,
  getSalesByItemType,
  getStockReport,
  getUsedPhoneMarginReport,
} from "../src/lib/business-reports";

assertSafeTestDatabase();
const prisma = new PrismaClient();
let tenantId = "";

test.before(async () => {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE refurb_entries, repair_part_usages, repair_job_cards, emi_records, exchange_trade_ins, sale_lines, stock_movements, walk_in_seller_details, purchase_lines, phone_units, item_masters, bill_allocations, ledger_entries, vouchers, voucher_sequences, parties, ledger_accounts, users, tenants RESTART IDENTITY CASCADE`
  );
  const tenant = await prisma.tenant.create({
    data: { name: "Mobi Home", slug: "mobi-home", stateCode: "32", gstin: "32AABCM1234A1Z5" },
  });
  tenantId = tenant.id;
  await seedChartOfAccounts(prisma, tenantId);
});

test.after(async () => {
  await prisma.$disconnect();
});

test("Phase 5 Reports: Sales by item_type, Margin per IMEI, Stock ageing, Outstanding, P&L/BS, GSTR-1/3B", async () => {
  const creditors = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "2001" } } });
  const debtors = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1101" } } });
  const cashAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1001" } } });

  const supplier = await prisma.party.create({
    data: { tenantId, name: "Dist MH", partyType: "SUPPLIER", stateCode: "27", accountId: creditors.id },
  });
  const customer = await prisma.party.create({
    data: { tenantId, name: "Credit Customer", partyType: "CUSTOMER", stateCode: "27", accountId: debtors.id },
  });

  const newPhone = await prisma.itemMaster.create({
    data: { tenantId, name: "OnePlus 12", itemType: "NEW_PHONE", gstRateBps: 1800 },
  });
  const usedPhone = await prisma.itemMaster.create({
    data: { tenantId, name: "Used iPhone 12", itemType: "USED_PHONE", gstRateBps: 0 },
  });

  // 1. Purchase 2 new phones (one sold, one remains in stock for ageing)
  await postSupplierPurchase(
    {
      tenantId,
      voucherDate: new Date("2026-01-15T00:00:00.000Z"),
      supplierId: supplier.id,
      paymentMode: "CREDIT",
      lines: [
        { itemMasterId: newPhone.id, quantity: 1, unitPricePaise: 4000000n, imei: "351000000000001" },
        { itemMasterId: newPhone.id, quantity: 1, unitPricePaise: 4000000n, imei: "351000000000002" },
      ],
    },
    prisma
  );

  // 2. Credit sale of 1 new phone
  await postSalesInvoice(
    {
      tenantId,
      invoiceType: "NORMAL_GST",
      voucherDate: new Date("2026-04-01T00:00:00.000Z"),
      customerId: customer.id,
      lines: [
        { itemMasterId: newPhone.id, quantity: 1, unitPricePaise: 5900000n, imei: "351000000000001" },
      ],
      creditCustomerPaise: 5900000n,
    },
    prisma
  );

  // 3. Used phone bought at 8,000, sold at 10,000
  await postWalkInUsedPhonePurchase(
    {
      tenantId,
      voucherDate: new Date("2026-04-02T00:00:00.000Z"),
      itemMasterId: usedPhone.id,
      imei: "352000000000001",
      purchaseCostPaise: 800000n,
      paymentAccountId: cashAcc.id,
      sellerName: "Seller A",
      sellerPhone: "9000000001",
      idProofType: "Aadhaar",
      idProofNumber: "1111",
      declarationSigned: true,
    },
    prisma
  );

  await postSalesInvoice(
    {
      tenantId,
      invoiceType: "MARGIN_SCHEME",
      voucherDate: new Date("2026-04-03T00:00:00.000Z"),
      lines: [
        { itemMasterId: usedPhone.id, quantity: 1, unitPricePaise: 1000000n, imei: "352000000000001" },
      ],
      cashBankPayments: [{ accountId: cashAcc.id, amountPaise: 1000000n }],
    },
    prisma
  );

  // Verify Sales by item_type
  const salesByType = await getSalesByItemType(tenantId, undefined, undefined, prisma);
  const newRow = salesByType.find((r) => r.itemType === "NEW_PHONE")!;
  const usedRow = salesByType.find((r) => r.itemType === "USED_PHONE")!;
  assert.equal(newRow.qty, 1);
  assert.equal(newRow.taxablePaise, 5000000n);
  assert.equal(usedRow.qty, 1);
  assert.equal(usedRow.grossPaise, 1000000n);

  // Verify Used Phone Margin per IMEI
  const margins = await getUsedPhoneMarginReport(tenantId, prisma);
  assert.equal(margins.length, 1);
  assert.equal(margins[0].marginPaise, 200000n);
  assert.equal(margins[0].gstPaise, 30508n);

  // Verify All-Items Margin Report includes both New Phone & Used Phone and respects date filters
  const allMargins = await getItemMarginReport(
    tenantId,
    new Date("2026-04-01T00:00:00.000Z"),
    new Date("2026-04-30T00:00:00.000Z"),
    prisma
  );
  assert.equal(allMargins.length, 2);
  const newPhoneMargin = allMargins.find((m) => m.itemType === "NEW_PHONE")!;
  assert.equal(newPhoneMargin.imei, "351000000000001");
  assert.equal(newPhoneMargin.netProfitPaise, 1000000n);

  // Verify Stock Ageing (2026-01-15 to 2026-04-10 = 85 days -> "61-90")
  const stock = await getStockReport(tenantId, new Date("2026-04-10T00:00:00.000Z"), prisma);
  assert.equal(stock.phoneRows.length, 1);
  assert.equal(stock.phoneRows[0].ageBucket, "61-90");

  // Verify Outstanding Receivables & Payables
  const outstanding = await getOutstandingReport(tenantId, new Date("2026-04-10T00:00:00.000Z"), prisma);
  assert.equal(outstanding.receivables.length, 1);
  assert.equal(outstanding.payables.length, 1);

  // Verify Balance Sheet balances to 0
  const financials = await getPnlAndBalanceSheet(tenantId, prisma);
  assert.equal(financials.balanceSheet.differencePaise, 0n);

  // Verify GSTR-1 / GSTR-3B separates Margin Scheme
  const gst = await getGstSummary(tenantId, undefined, undefined, prisma);
  assert.equal(gst.gstr1.marginSchemeSeparate.count, 1);
  assert.equal(gst.gstr1.marginSchemeSeparate.grossPaise, 1000000n);
  assert.equal(gst.gstr1.b2c.taxablePaise, 5000000n);
});
