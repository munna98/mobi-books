import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { assertSafeTestDatabase } from "./test-db-guard";
import { seedChartOfAccounts } from "../prisma/seed";
import {
  postSupplierPurchase,
  postWalkInUsedPhonePurchase,
} from "../src/lib/purchase-engine";
import {
  postSalesInvoice,
  postSalesCreditNote,
  settleEmiReceivable,
} from "../src/lib/sales-engine";
import { getTrialBalance } from "../src/lib/accounting-reports";

assertSafeTestDatabase();
const prisma = new PrismaClient();

let tenantId = "";
let saleTestAId = "";

test.before(async () => {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE emi_records, exchange_trade_ins, sale_lines, stock_movements, walk_in_seller_details, purchase_lines, phone_units, item_masters, bill_allocations, ledger_entries, vouchers, voucher_sequences, parties, ledger_accounts, users, tenants RESTART IDENTITY CASCADE`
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

test("GOLDEN TEST A: New phone sale Rs 29,500 incl 18% GST with Rs 8,000 exchange, Rs 3,000 cash, Rs 18,500 EMI", async () => {
  const creditors = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "2001" } } });
  const financeAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1102" } } });
  const cashAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1001" } } });
  const usedStockAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1202" } } });
  const salesNewAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "4001" } } });
  const outCgstAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "2101" } } });
  const outSgstAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "2102" } } });

  const supplier = await prisma.party.create({
    data: { tenantId, name: "Samsung Dist", partyType: "SUPPLIER", stateCode: "27", accountId: creditors.id },
  });
  const bajaj = await prisma.party.create({
    data: {
      tenantId,
      name: "Bajaj Finserv",
      partyType: "FINANCE_COMPANY",
      stateCode: "27",
      accountId: financeAcc.id,
    },
  });

  const newPhoneItem = await prisma.itemMaster.create({
    data: { tenantId, name: "Samsung Galaxy A55", itemType: "NEW_PHONE", gstRateBps: 1800 },
  });
  const usedPhoneItem = await prisma.itemMaster.create({
    data: { tenantId, name: "Old Exchange Phone", itemType: "USED_PHONE", gstRateBps: 0 },
  });

  // Purchase new phone into stock
  await postSupplierPurchase(
    {
      tenantId,
      voucherDate: new Date("2026-04-10T00:00:00.000Z"),
      supplierId: supplier.id,
      paymentMode: "CREDIT",
      lines: [
        {
          itemMasterId: newPhoneItem.id,
          quantity: 1,
          unitPricePaise: 2200000n,
          imei: "359000000000001",
        },
      ],
    },
    prisma
  );

  const saleVoucher = await postSalesInvoice(
    {
      tenantId,
      invoiceType: "NORMAL_GST",
      voucherDate: new Date("2026-04-11T00:00:00.000Z"),
      lines: [
        {
          itemMasterId: newPhoneItem.id,
          quantity: 1,
          unitPricePaise: 2950000n, // Rs 29,500 incl 18% GST
          priceIncludesGst: true,
          imei: "359000000000001",
        },
      ],
      cashBankPayments: [{ accountId: cashAcc.id, amountPaise: 300000n }], // Rs 3,000
      exchange: {
        itemMasterId: usedPhoneItem.id,
        imei: "359000000000002",
        valuationPaise: 800000n, // Rs 8,000
      },
      emi: {
        financeCompanyId: bajaj.id,
        amountPaise: 1850000n, // Rs 18,500
      },
    },
    prisma
  );

  saleTestAId = saleVoucher.id;

  const entries = await prisma.ledgerEntry.findMany({
    where: { voucherId: saleVoucher.id },
  });

  const getDr = (accId: string) =>
    entries.filter((e) => e.accountId === accId).reduce((s, e) => s + e.debitPaise, 0n);
  const getCr = (accId: string) =>
    entries.filter((e) => e.accountId === accId).reduce((s, e) => s + e.creditPaise, 0n);

  assert.equal(getDr(cashAcc.id), 300000n); // Dr Cash 3,000
  assert.equal(getDr(usedStockAcc.id), 800000n); // Dr Used Phone Stock 8,000
  assert.equal(getDr(financeAcc.id), 1850000n); // Dr Finance Co Receivable 18,500
  assert.equal(getCr(salesNewAcc.id), 2500000n); // Cr Sales New Phones 25,000
  assert.equal(getCr(outCgstAcc.id), 225000n); // Cr Output CGST 2,250
  assert.equal(getCr(outSgstAcc.id), 225000n); // Cr Output SGST 2,250

  // Verify sold phone is SOLD and exchange phone is IN_STOCK
  const soldUnit = await prisma.phoneUnit.findUniqueOrThrow({ where: { tenantId_imei: { tenantId, imei: "359000000000001" } } });
  assert.equal(soldUnit.status, "SOLD");

  const exUnit = await prisma.phoneUnit.findUniqueOrThrow({ where: { tenantId_imei: { tenantId, imei: "359000000000002" } } });
  assert.equal(exUnit.status, "IN_STOCK");
  assert.equal(exUnit.itemType, "USED_PHONE");
  assert.equal(exUnit.purchaseCostPaise, 800000n);
});

test("GOLDEN TEST B: Used phone bought at 8,000, sold at 10,000 gives GST 305.08; sold at loss gives GST 0", async () => {
  const cashAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1001" } } });
  const outCgstAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "2101" } } });
  const outSgstAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "2102" } } });
  const outIgstAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "2103" } } });
  const usedItem = await prisma.itemMaster.findFirstOrThrow({ where: { tenantId, itemType: "USED_PHONE" } });

  // Buy 2 used phones at Rs 8,000 each
  for (const imei of ["359000000000010", "359000000000011"]) {
    await postWalkInUsedPhonePurchase(
      {
        tenantId,
        voucherDate: new Date("2026-04-12T00:00:00.000Z"),
        itemMasterId: usedItem.id,
        imei,
        purchaseCostPaise: 800000n,
        paymentAccountId: cashAcc.id,
        sellerName: "Walk-in Seller",
        sellerPhone: "9999999999",
        idProofType: "Aadhaar",
        idProofNumber: "1111-2222-3333",
        declarationSigned: true,
      },
      prisma
    );
  }

  // Sell 1st at Rs 10,000 -> Margin 2,000 -> GST = 305.08 (30508 paise)
  const profitSale = await postSalesInvoice(
    {
      tenantId,
      invoiceType: "MARGIN_SCHEME",
      voucherDate: new Date("2026-04-13T00:00:00.000Z"),
      lines: [
        {
          itemMasterId: usedItem.id,
          quantity: 1,
          unitPricePaise: 1000000n,
          imei: "359000000000010",
        },
      ],
      cashBankPayments: [{ accountId: cashAcc.id, amountPaise: 1000000n }],
    },
    prisma
  );

  const profitEntries = await prisma.ledgerEntry.findMany({
    where: { voucherId: profitSale.id },
  });
  const totalGstProfit = profitEntries
    .filter((e) => [outCgstAcc.id, outSgstAcc.id, outIgstAcc.id].includes(e.accountId))
    .reduce((s, e) => s + e.creditPaise, 0n);
  assert.equal(totalGstProfit, 30508n); // Rs 305.08

  // Sell 2nd at a loss (Rs 7,500) -> GST = 0
  const lossSale = await postSalesInvoice(
    {
      tenantId,
      invoiceType: "MARGIN_SCHEME",
      voucherDate: new Date("2026-04-13T00:00:00.000Z"),
      lines: [
        {
          itemMasterId: usedItem.id,
          quantity: 1,
          unitPricePaise: 750000n,
          imei: "359000000000011",
        },
      ],
      cashBankPayments: [{ accountId: cashAcc.id, amountPaise: 750000n }],
    },
    prisma
  );

  const lossEntries = await prisma.ledgerEntry.findMany({
    where: { voucherId: lossSale.id },
  });
  const totalGstLoss = lossEntries
    .filter((e) => [outCgstAcc.id, outSgstAcc.id, outIgstAcc.id].includes(e.accountId))
    .reduce((s, e) => s + e.creditPaise, 0n);
  assert.equal(totalGstLoss, 0n);
});

test("GOLDEN TEST C: Returning phone from Test A reverses sale, restores IMEI status, and Trial Balance nets to zero", async () => {
  await postSalesCreditNote(
    {
      tenantId,
      voucherDate: new Date("2026-04-14T00:00:00.000Z"),
      originalSaleVoucherId: saleTestAId,
      refundMode: "REVERSAL_SPLIT",
      narration: "Customer returned phone from Test A",
    },
    prisma
  );

  const unit = await prisma.phoneUnit.findUniqueOrThrow({
    where: { tenantId_imei: { tenantId, imei: "359000000000001" } },
  });
  assert.equal(unit.status, "RETURNED_BY_CUSTOMER");

  const tb = await getTrialBalance(tenantId, undefined, prisma);
  assert.equal(tb.netDifferencePaise, 0n);
});

test("EMI Settlement: finance company pays net of processing charges, difference books to expense", async () => {
  const bankAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1002" } } });
  const emiChargesAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "5101" } } });
  const supplier = await prisma.party.findFirstOrThrow({ where: { tenantId, partyType: "SUPPLIER" } });
  const bajaj = await prisma.party.findFirstOrThrow({ where: { tenantId, partyType: "FINANCE_COMPANY" } });
  const newPhoneItem = await prisma.itemMaster.findFirstOrThrow({ where: { tenantId, itemType: "NEW_PHONE" } });

  await postSupplierPurchase(
    {
      tenantId,
      voucherDate: new Date("2026-04-15T00:00:00.000Z"),
      supplierId: supplier.id,
      paymentMode: "CREDIT",
      lines: [
        {
          itemMasterId: newPhoneItem.id,
          quantity: 1,
          unitPricePaise: 1500000n,
          imei: "359000000000099",
        },
      ],
    },
    prisma
  );

  const sale = await postSalesInvoice(
    {
      tenantId,
      invoiceType: "NORMAL_GST",
      voucherDate: new Date("2026-04-15T00:00:00.000Z"),
      lines: [
        {
          itemMasterId: newPhoneItem.id,
          quantity: 1,
          unitPricePaise: 2000000n, // Rs 20,000
          imei: "359000000000099",
        },
      ],
      emi: { financeCompanyId: bajaj.id, amountPaise: 2000000n },
    },
    prisma
  );

  const emiRec = await prisma.emiRecord.findUniqueOrThrow({
    where: { saleVoucherId: sale.id },
  });

  const settlementVoucher = await settleEmiReceivable(
    {
      tenantId,
      emiRecordId: emiRec.id,
      voucherDate: new Date("2026-04-18T00:00:00.000Z"),
      bankAccountId: bankAcc.id,
      receivedPaise: 1950000n, // Rs 19,500 received, Rs 500 charges
    },
    prisma
  );

  const entries = await prisma.ledgerEntry.findMany({
    where: { voucherId: settlementVoucher.id },
  });
  const chargeEntry = entries.find((e) => e.accountId === emiChargesAcc.id);
  assert.equal(chargeEntry?.debitPaise, 50000n);

  const updatedEmi = await prisma.emiRecord.findUniqueOrThrow({
    where: { id: emiRec.id },
  });
  assert.equal(updatedEmi.isSettled, true);
  assert.equal(updatedEmi.chargesPaise, 50000n);

  const tb = await getTrialBalance(tenantId, undefined, prisma);
  assert.equal(tb.netDifferencePaise, 0n);
});
