import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { assertSafeTestDatabase } from "./test-db-guard";
import { seedChartOfAccounts, seedTaxSlabs } from "../prisma/seed";
import { postSupplierPurchase } from "../src/lib/purchase-engine";
import { postSalesInvoice } from "../src/lib/sales-engine";

assertSafeTestDatabase();
const prisma = new PrismaClient();

async function resetDb() {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE repair_part_usages, repair_job_cards, refurb_entries, emi_records, exchange_trade_ins, sale_lines, stock_movements, walk_in_seller_details, purchase_lines, phone_units, item_masters, tax_slabs, bill_allocations, ledger_entries, vouchers, voucher_sequences, parties, ledger_accounts, users, tenants RESTART IDENTITY CASCADE`
  );
  const tenant = await prisma.tenant.create({
    data: { name: "Test Shop", slug: "test-shop", stateCode: "27", gstin: "27AABCM1234A1Z5" },
  });
  await seedChartOfAccounts(prisma, tenant.id);
  await seedTaxSlabs(prisma, tenant.id);
  return tenant.id;
}

test("Tax Slabs: policy rate change & bulk migration preserve historical invoices and update future ones", async () => {
  const tenantId = await resetDb();

  const creditors = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "2001" } },
  });
  const debtors = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "1101" } },
  });

  const supplier = await prisma.party.create({
    data: { tenantId, name: "Slab Test Distributor", partyType: "SUPPLIER", stateCode: "27", accountId: creditors.id },
  });
  const customer = await prisma.party.create({
    data: { tenantId, name: "Slab Test Customer", partyType: "CUSTOMER", stateCode: "27", accountId: debtors.id },
  });

  const slab18 = await prisma.taxSlab.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "GST_18" } },
  });
  const slab5 = await prisma.taxSlab.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "GST_5" } },
  });

  // Create item linked to GST_18 (18%)
  const phone = await prisma.itemMaster.create({
    data: {
      tenantId,
      name: "Test Phone Slab",
      itemType: "NEW_PHONE",
      taxSlabId: slab18.id,
      gstRateBps: slab18.rateBps,
    },
  });

  // Purchase 2 units at Rs 10,000 + 18% GST = Rs 11,800 each
  await postSupplierPurchase(
    {
      tenantId,
      supplierId: supplier.id,
      voucherDate: new Date("2026-04-01"),
      paymentMode: "CREDIT",
      lines: [
        { itemMasterId: phone.id, quantity: 1, unitPricePaise: 1000000n, imei: "SLAB_IMEI_001" },
        { itemMasterId: phone.id, quantity: 1, unitPricePaise: 1000000n, imei: "SLAB_IMEI_002" },
      ],
    },
    prisma
  );

  // Sale 1 at Rs 11,800 incl 18% GST -> taxable 10,000, GST 1,800 (900 CGST + 900 SGST)
  const sale1 = await postSalesInvoice(
    {
      tenantId,
      invoiceType: "NORMAL_GST",
      voucherDate: new Date("2026-04-02"),
      customerId: customer.id,
      lines: [
        {
          itemMasterId: phone.id,
          quantity: 1,
          unitPricePaise: 1180000n,
          priceIncludesGst: true,
          imei: "SLAB_IMEI_001",
        },
      ],
      creditCustomerPaise: 1180000n,
    },
    prisma
  );

  const line1 = await prisma.saleLine.findFirstOrThrow({ where: { voucherId: sale1.id } });
  assert.equal(line1.gstRateBps, 1800);
  assert.equal(line1.taxSlabId, slab18.id);
  assert.equal(line1.taxablePaise, 1000000n);
  assert.equal(line1.cgstPaise, 90000n);
  assert.equal(line1.sgstPaise, 90000n);

  // Policy change: migrate item from GST_18 to GST_5 (5%)
  await prisma.itemMaster.updateMany({
    where: { taxSlabId: slab18.id },
    data: { taxSlabId: slab5.id, gstRateBps: slab5.rateBps },
  });

  // Sale 2 at Rs 10,500 incl 5% GST -> taxable 10,000, GST 500 (250 CGST + 250 SGST)
  const sale2 = await postSalesInvoice(
    {
      tenantId,
      invoiceType: "NORMAL_GST",
      voucherDate: new Date("2026-04-03"),
      customerId: customer.id,
      lines: [
        {
          itemMasterId: phone.id,
          quantity: 1,
          unitPricePaise: 1050000n,
          priceIncludesGst: true,
          imei: "SLAB_IMEI_002",
        },
      ],
      creditCustomerPaise: 1050000n,
    },
    prisma
  );

  const line2 = await prisma.saleLine.findFirstOrThrow({ where: { voucherId: sale2.id } });
  assert.equal(line2.gstRateBps, 500);
  assert.equal(line2.taxSlabId, slab5.id);
  assert.equal(line2.taxablePaise, 1000000n);
  assert.equal(line2.cgstPaise, 25000n);
  assert.equal(line2.sgstPaise, 25000n);

  // Historical Sale 1 must remain locked at 18% (1800 bps)
  const line1After = await prisma.saleLine.findUniqueOrThrow({ where: { id: line1.id } });
  assert.equal(line1After.gstRateBps, 1800);
  assert.equal(line1After.cgstPaise, 90000n);

  await prisma.$disconnect();
});
