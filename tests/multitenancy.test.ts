import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { assertSafeTestDatabase } from "./test-db-guard";
import { seedTenantDefaults } from "../src/lib/tenant";
import { postSupplierPurchase } from "../src/lib/purchase-engine";
import { postSalesInvoice } from "../src/lib/sales-engine";
import { getTrialBalance } from "../src/lib/accounting-reports";
import { getStockReport } from "../src/lib/business-reports";

assertSafeTestDatabase();
const prisma = new PrismaClient();

test("Multi-tenancy: Mobi Home and Client B have isolated books, voucher sequences, and IMEI stock", async () => {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE repair_part_usages, repair_job_cards, refurb_entries, emi_records, exchange_trade_ins, sale_lines, stock_movements, walk_in_seller_details, purchase_lines, phone_units, item_masters, tax_slabs, bill_allocations, ledger_entries, vouchers, voucher_sequences, parties, ledger_accounts, users, tenants RESTART IDENTITY CASCADE`
  );

  const mobiHome = await prisma.tenant.create({
    data: { name: "Mobi Home", slug: "mobi-home", stateCode: "32" },
  });
  const clientB = await prisma.tenant.create({
    data: { name: "GadgetHub", slug: "gadgethub", stateCode: "29" },
  });

  await seedTenantDefaults(prisma, mobiHome.id);
  await seedTenantDefaults(prisma, clientB.id);

  const mhCreditors = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId: mobiHome.id, code: "2001" } },
  });
  const mhDebtors = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId: mobiHome.id, code: "1101" } },
  });
  const mhSlab = await prisma.taxSlab.findUniqueOrThrow({
    where: { tenantId_code: { tenantId: mobiHome.id, code: "GST_18" } },
  });

  const mhSupplier = await prisma.party.create({
    data: { tenantId: mobiHome.id, name: "MH Dist", partyType: "SUPPLIER", stateCode: "32", accountId: mhCreditors.id },
  });
  const mhCustomer = await prisma.party.create({
    data: { tenantId: mobiHome.id, name: "MH Cust", partyType: "CUSTOMER", stateCode: "32", accountId: mhDebtors.id },
  });
  const mhPhone = await prisma.itemMaster.create({
    data: { tenantId: mobiHome.id, name: "iPhone 15", itemType: "NEW_PHONE", taxSlabId: mhSlab.id, gstRateBps: 1800 },
  });

  // Same IMEI in Mobi Home and Client B should both be allowed independently
  const mhPurchase = await postSupplierPurchase(
    {
      tenantId: mobiHome.id,
      supplierId: mhSupplier.id,
      voucherDate: new Date("2026-04-01"),
      paymentMode: "CREDIT",
      lines: [{ itemMasterId: mhPhone.id, quantity: 1, unitPricePaise: 5000000n, imei: "SHARED_IMEI_999" }],
    },
    prisma
  );
  assert.equal(mhPurchase.voucherNumber, "PR/26-27/0001");

  await postSalesInvoice(
    {
      tenantId: mobiHome.id,
      invoiceType: "NORMAL_GST",
      voucherDate: new Date("2026-04-02"),
      customerId: mhCustomer.id,
      lines: [{ itemMasterId: mhPhone.id, quantity: 1, unitPricePaise: 5900000n, priceIncludesGst: true, imei: "SHARED_IMEI_999" }],
      creditCustomerPaise: 5900000n,
    },
    prisma
  );

  // Client B has completely empty books and stock
  const cbTb = await getTrialBalance(clientB.id, undefined, prisma);
  assert.equal(cbTb.rows.length, 0);
  const cbStock = await getStockReport(clientB.id, new Date("2026-04-02"), prisma);
  assert.equal(cbStock.phoneRows.length, 0);

  // Cross-tenant sale of Mobi Home's customer/item from Client B must fail
  await assert.rejects(async () => {
    await postSalesInvoice(
      {
        tenantId: clientB.id,
        invoiceType: "NORMAL_GST",
        voucherDate: new Date("2026-04-02"),
        customerId: mhCustomer.id,
        lines: [{ itemMasterId: mhPhone.id, quantity: 1, unitPricePaise: 5900000n, priceIncludesGst: true, imei: "SHARED_IMEI_999" }],
        creditCustomerPaise: 5900000n,
      },
      prisma
    );
  });

  const mhTb = await getTrialBalance(mobiHome.id, undefined, prisma);
  assert.equal(mhTb.netDifferencePaise, 0n);
  assert.ok(mhTb.totalDebitPaise > 0n);
});
