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
  createRepairJobCard,
  updateRepairStatus,
  consumeRepairPart,
  deliverRepairJobCard,
  addUsedPhoneRefurbCost,
} from "../src/lib/repair-engine";
import { getTrialBalance } from "../src/lib/accounting-reports";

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

test("1. Repair job card lifecycle: intake, part consumed from stock, ready, and service invoice on delivery", async () => {
  const creditors = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "2001" } } });
  const cashAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1001" } } });
  const partsConsumedAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "5004" } } });
  const serviceIncAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "4004" } } });

  const supplier = await prisma.party.create({
    data: { tenantId, name: "Spare Parts Hub", partyType: "SUPPLIER", stateCode: "27", accountId: creditors.id },
  });

  const screenPart = await prisma.itemMaster.create({
    data: { tenantId, name: "iPhone 13 OLED Screen", itemType: "ACCESSORY", gstRateBps: 1800 },
  });

  // Buy 2 screens at Rs 1,000 + GST each
  await postSupplierPurchase(
    {
      tenantId,
      voucherDate: new Date("2026-04-20T00:00:00.000Z"),
      supplierId: supplier.id,
      paymentMode: "CREDIT",
      lines: [{ itemMasterId: screenPart.id, quantity: 2, unitPricePaise: 100000n }],
    },
    prisma
  );

  // Create repair job card
  const job = await createRepairJobCard(
    {
      tenantId,
      customerName: "Amit Sharma",
      customerPhone: "9811112222",
      deviceModel: "iPhone 13",
      issueDescription: "Broken display",
      estimatedPaise: 236000n,
    },
    prisma
  );
  assert.equal(job.status, "RECEIVED");

  // Consume 1 screen from stock
  const partRes = await consumeRepairPart(
    {
      tenantId,
      jobCardId: job.id,
      itemMasterId: screenPart.id,
      quantity: 1,
      voucherDate: new Date("2026-04-20T00:00:00.000Z"),
    },
    prisma
  );
  const updatedPart = await prisma.itemMaster.findUniqueOrThrow({ where: { id: screenPart.id } });
  assert.equal(updatedPart.stockQty, 1);

  const partEntries = await prisma.ledgerEntry.findMany({
    where: { voucherId: partRes.voucher.id },
  });
  assert.equal(
    partEntries.find((e) => e.accountId === partsConsumedAcc.id)?.debitPaise,
    100000n
  );

  // Mark READY
  const readyJob = await updateRepairStatus(tenantId, job.id, "READY", prisma);
  assert.equal(readyJob.status, "READY");

  // Deliver & post Service Invoice Rs 2,360 incl. 18% GST
  const delivery = await deliverRepairJobCard(
    {
      tenantId,
      jobCardId: job.id,
      voucherDate: new Date("2026-04-21T00:00:00.000Z"),
      serviceChargePaise: 236000n,
      paymentMode: "CASH_BANK",
      cashBankAccountId: cashAcc.id,
    },
    prisma
  );
  assert.equal(delivery.job.status, "DELIVERED");

  const saleEntries = await prisma.ledgerEntry.findMany({
    where: { voucherId: delivery.voucher.id },
  });
  assert.equal(
    saleEntries.find((e) => e.accountId === serviceIncAcc.id)?.creditPaise,
    200000n // Rs 2,000 service income + Rs 360 GST
  );
});

test("2. Used-phone refurb cost adds to phone cost and reduces Margin Scheme GST", async () => {
  const cashAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1001" } } });
  const outCgst = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "2101" } } });
  const outSgst = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "2102" } } });

  const usedItem = await prisma.itemMaster.create({
    data: { tenantId, name: "Used Pixel 7", itemType: "USED_PHONE", gstRateBps: 0 },
  });

  // Buy used phone at Rs 8,000
  await postWalkInUsedPhonePurchase(
    {
      tenantId,
      voucherDate: new Date("2026-04-21T00:00:00.000Z"),
      itemMasterId: usedItem.id,
      imei: "358888888888881",
      purchaseCostPaise: 800000n,
      paymentAccountId: cashAcc.id,
      sellerName: "Kiran",
      sellerPhone: "9822223333",
      idProofType: "Aadhaar",
      idProofNumber: "5555-6666-7777",
      declarationSigned: true,
    },
    prisma
  );

  const unit = await prisma.phoneUnit.findUniqueOrThrow({
    where: { tenantId_imei: { tenantId, imei: "358888888888881" } },
  });

  // Add Rs 1,000 refurb cost
  await addUsedPhoneRefurbCost(
    {
      tenantId,
      phoneUnitId: unit.id,
      voucherDate: new Date("2026-04-22T00:00:00.000Z"),
      mode: "CASH_BANK",
      cashBankAccountId: cashAcc.id,
      costPaise: 100000n,
      description: "New battery replacement",
    },
    prisma
  );

  const updatedUnit = await prisma.phoneUnit.findUniqueOrThrow({
    where: { id: unit.id },
  });
  assert.equal(updatedUnit.purchaseCostPaise, 800000n);
  assert.equal(updatedUnit.refurbCostPaise, 100000n);

  // Sell at Rs 10,000 -> total cost = 9,000 -> margin = 1,000 -> GST = 152.54 (15254 paise)
  const sale = await postSalesInvoice(
    {
      tenantId,
      invoiceType: "MARGIN_SCHEME",
      voucherDate: new Date("2026-04-23T00:00:00.000Z"),
      lines: [
        {
          itemMasterId: usedItem.id,
          quantity: 1,
          unitPricePaise: 1000000n,
          imei: "358888888888881",
        },
      ],
      cashBankPayments: [{ accountId: cashAcc.id, amountPaise: 1000000n }],
    },
    prisma
  );

  const saleEntries = await prisma.ledgerEntry.findMany({
    where: { voucherId: sale.id },
  });
  const gst = saleEntries
    .filter((e) => e.accountId === outCgst.id || e.accountId === outSgst.id)
    .reduce((s, e) => s + e.creditPaise, 0n);
  assert.equal(gst, 15254n);

  const tb = await getTrialBalance(tenantId, undefined, prisma);
  assert.equal(tb.netDifferencePaise, 0n);
});
