import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { assertSafeTestDatabase } from "./test-db-guard";
import { seedChartOfAccounts } from "../prisma/seed";
import {
  postSupplierPurchase,
  postWalkInUsedPhonePurchase,
  postDebitNote,
} from "../src/lib/purchase-engine";
import { getTrialBalance } from "../src/lib/accounting-reports";

assertSafeTestDatabase();
const prisma = new PrismaClient();
let tenantId = "";

test.before(async () => {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE stock_movements, walk_in_seller_details, purchase_lines, phone_units, item_masters, bill_allocations, ledger_entries, vouchers, voucher_sequences, parties, ledger_accounts, users, tenants RESTART IDENTITY CASCADE`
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

test("1. Supplier purchase posts New Phone IMEI, Accessory qty, Input CGST/SGST & balanced ledger", async () => {
  const creditorsAcc = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "2001" } },
  });
  const supplier = await prisma.party.create({
    data: {
      tenantId,
      name: "Apple Distributor MH",
      partyType: "SUPPLIER",
      stateCode: "27",
      accountId: creditorsAcc.id,
    },
  });

  const phoneItem = await prisma.itemMaster.create({
    data: { tenantId, name: "iPhone 15 128GB", itemType: "NEW_PHONE", gstRateBps: 1800 },
  });
  const accItem = await prisma.itemMaster.create({
    data: { tenantId, name: "20W USB-C Adapter", itemType: "ACCESSORY", gstRateBps: 1800 },
  });

  const voucher = await postSupplierPurchase(
    {
      tenantId,
      voucherDate: new Date("2026-04-05T00:00:00.000Z"),
      supplierId: supplier.id,
      paymentMode: "CREDIT",
      referenceNo: "SUP-101",
      lines: [
        {
          itemMasterId: phoneItem.id,
          quantity: 1,
          unitPricePaise: 5000000n, // Rs 50,000
          imei: "351111111111111",
        },
        {
          itemMasterId: accItem.id,
          quantity: 5,
          unitPricePaise: 100000n, // Rs 1,000 x 5 = Rs 5,000
        },
      ],
    },
    prisma
  );

  // Total taxable = 55,000; CGST 9% = 4,950; SGST 9% = 4,950; Grand = 64,900
  assert.equal(voucher.totalPaise, 6490000n);

  const unit = await prisma.phoneUnit.findUniqueOrThrow({
    where: { tenantId_imei: { tenantId, imei: "351111111111111" } },
  });
  assert.equal(unit.status, "IN_STOCK");
  assert.equal(unit.purchaseCostPaise, 5000000n);

  const updatedAcc = await prisma.itemMaster.findUniqueOrThrow({
    where: { id: accItem.id },
  });
  assert.equal(updatedAcc.stockQty, 5);

  const tb = await getTrialBalance(tenantId, undefined, prisma);
  assert.equal(tb.netDifferencePaise, 0n);
});

test("2. IMEI cannot be sold twice (and duplicate IMEI purchase is rejected)", async () => {
  const supplier = await prisma.party.findFirstOrThrow({ where: { tenantId, partyType: "SUPPLIER" } });
  const phoneItem = await prisma.itemMaster.findFirstOrThrow({ where: { tenantId, itemType: "NEW_PHONE" } });

  // Duplicate IMEI purchase rejected
  await assert.rejects(async () =>
    postSupplierPurchase(
      {
        tenantId,
        voucherDate: new Date("2026-04-06T00:00:00.000Z"),
        supplierId: supplier.id,
        paymentMode: "CREDIT",
        lines: [
          {
            itemMasterId: phoneItem.id,
            quantity: 1,
            unitPricePaise: 5000000n,
            imei: "351111111111111",
          },
        ],
      },
      prisma
    )
  );

  // Mark unit SOLD, then attempt to sell it a second time -> rejected by DB trigger
  await prisma.phoneUnit.update({
    where: { tenantId_imei: { tenantId, imei: "351111111111111" } },
    data: { status: "SOLD" },
  });

  await assert.rejects(
    async () =>
      prisma.phoneUnit.update({
        where: { tenantId_imei: { tenantId, imei: "351111111111111" } },
        data: { status: "SOLD" },
      }),
    /cannot be sold twice/
  );
});

test("3. Walk-in used phone purchase posts NO Input GST and requires declaration", async () => {
  const cashAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1001" } } });
  const usedStockAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1202" } } });
  const inputCgst = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1301" } } });
  const inputSgst = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1302" } } });
  const inputIgst = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1303" } } });

  const usedItem = await prisma.itemMaster.create({
    data: { tenantId, name: "Used iPhone 13 128GB", itemType: "USED_PHONE", gstRateBps: 0 },
  });

  // Unsigned declaration rejected
  await assert.rejects(
    async () =>
      postWalkInUsedPhonePurchase(
        {
          tenantId,
          voucherDate: new Date("2026-04-06T00:00:00.000Z"),
          itemMasterId: usedItem.id,
          imei: "352222222222222",
          purchaseCostPaise: 800000n,
          paymentAccountId: cashAcc.id,
          sellerName: "Ramesh Kumar",
          sellerPhone: "9876543210",
          idProofType: "Aadhaar",
          idProofNumber: "1234-5678-9012",
          declarationSigned: false,
        },
        prisma
      ),
    /declaration must be signed/
  );

  const voucher = await postWalkInUsedPhonePurchase(
    {
      tenantId,
      voucherDate: new Date("2026-04-06T00:00:00.000Z"),
      itemMasterId: usedItem.id,
      imei: "352222222222222",
      purchaseCostPaise: 800000n, // Rs 8,000
      paymentAccountId: cashAcc.id,
      sellerName: "Ramesh Kumar",
      sellerPhone: "9876543210",
      idProofType: "Aadhaar",
      idProofNumber: "1234-5678-9012",
      declarationSigned: true,
    },
    prisma
  );

  const entries = await prisma.ledgerEntry.findMany({
    where: { voucherId: voucher.id },
  });

  // Must have ZERO entries on Input CGST/SGST/IGST
  const gstEntries = entries.filter((e) =>
    [inputCgst.id, inputSgst.id, inputIgst.id].includes(e.accountId)
  );
  assert.equal(gstEntries.length, 0);

  const stockEntry = entries.find((e) => e.accountId === usedStockAcc.id);
  assert.equal(stockEntry?.debitPaise, 800000n);

  const unit = await prisma.phoneUnit.findUniqueOrThrow({
    where: { tenantId_imei: { tenantId, imei: "352222222222222" } },
  });
  assert.equal(unit.status, "IN_STOCK");
  assert.equal(unit.itemType, "USED_PHONE");
});

test("4. Debit Note returns in-stock phone to supplier and reverses Input GST", async () => {
  const supplier = await prisma.party.findFirstOrThrow({ where: { tenantId, partyType: "SUPPLIER" } });
  const phoneItem = await prisma.itemMaster.findFirstOrThrow({ where: { tenantId, itemType: "NEW_PHONE" } });

  // Buy another new phone in stock
  await postSupplierPurchase(
    {
      tenantId,
      voucherDate: new Date("2026-04-07T00:00:00.000Z"),
      supplierId: supplier.id,
      paymentMode: "CREDIT",
      lines: [
        {
          itemMasterId: phoneItem.id,
          quantity: 1,
          unitPricePaise: 2000000n, // Rs 20,000
          imei: "353333333333333",
        },
      ],
    },
    prisma
  );

  // Return it via Debit Note
  const dn = await postDebitNote(
    {
      tenantId,
      voucherDate: new Date("2026-04-08T00:00:00.000Z"),
      supplierId: supplier.id,
      settlementMode: "PARTY",
      lines: [
        {
          itemMasterId: phoneItem.id,
          quantity: 1,
          unitPricePaise: 2000000n,
          gstRateBps: 1800,
          imei: "353333333333333",
        },
      ],
    },
    prisma
  );

  assert.equal(dn.totalPaise, 2360000n); // 20,000 + 3,600 GST
  const returnedUnit = await prisma.phoneUnit.findUniqueOrThrow({
    where: { tenantId_imei: { tenantId, imei: "353333333333333" } },
  });
  assert.equal(returnedUnit.status, "RETURNED_TO_SUPPLIER");

  const tb = await getTrialBalance(tenantId, undefined, prisma);
  assert.equal(tb.netDifferencePaise, 0n);
});

test("5. Bulk used-phone purchase from dealer/supplier posts NO Input GST and adds all IMEIs", async () => {
  const supplier = await prisma.party.findFirstOrThrow({ where: { tenantId, partyType: "SUPPLIER" } });
  const usedItem = await prisma.itemMaster.findFirstOrThrow({ where: { tenantId, itemType: "USED_PHONE" } });
  const usedStockAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1202" } } });
  const inputCgst = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1301" } } });

  const voucher = await postSupplierPurchase(
    {
      tenantId,
      voucherDate: new Date("2026-04-09T00:00:00.000Z"),
      supplierId: supplier.id,
      paymentMode: "CREDIT",
      lines: [
        { itemMasterId: usedItem.id, quantity: 1, unitPricePaise: 700000n, imei: "354444444444441" },
        { itemMasterId: usedItem.id, quantity: 1, unitPricePaise: 800000n, imei: "354444444444442" },
        { itemMasterId: usedItem.id, quantity: 1, unitPricePaise: 900000n, imei: "354444444444443" },
      ],
    },
    prisma
  );

  assert.equal(voucher.totalPaise, 2400000n); // 7k + 8k + 9k = 24k, zero GST
  const entries = await prisma.ledgerEntry.findMany({ where: { voucherId: voucher.id } });
  assert.equal(entries.filter((e) => e.accountId === inputCgst.id).length, 0);
  assert.equal(entries.find((e) => e.accountId === usedStockAcc.id)?.debitPaise, 2400000n);

  const count = await prisma.phoneUnit.count({
    where: { tenantId, imei: { in: ["354444444444441", "354444444444442", "354444444444443"] }, status: "IN_STOCK" },
  });
  assert.equal(count, 3);
});

test("6. Bulk walk-in lot used-phone purchase adds all IMEIs with NO Input GST", async () => {
  const cashAcc = await prisma.ledgerAccount.findUniqueOrThrow({ where: { tenantId_code: { tenantId, code: "1001" } } });
  const usedItem = await prisma.itemMaster.findFirstOrThrow({ where: { tenantId, itemType: "USED_PHONE" } });

  const voucher = await postWalkInUsedPhonePurchase(
    {
      tenantId,
      voucherDate: new Date("2026-04-09T00:00:00.000Z"),
      paymentAccountId: cashAcc.id,
      sellerName: "Lot Seller",
      sellerPhone: "9876500000",
      idProofType: "Aadhaar",
      idProofNumber: "9999-8888-7777",
      declarationSigned: true,
      phones: [
        { itemMasterId: usedItem.id, imei: "355555555555551", purchaseCostPaise: 600000n },
        { itemMasterId: usedItem.id, imei: "355555555555552", purchaseCostPaise: 650000n },
      ],
    },
    prisma
  );

  assert.equal(voucher.totalPaise, 1250000n);
  const count = await prisma.phoneUnit.count({
    where: { tenantId, imei: { in: ["355555555555551", "355555555555552"] }, status: "IN_STOCK" },
  });
  assert.equal(count, 2);

  const tb = await getTrialBalance(tenantId, undefined, prisma);
  assert.equal(tb.netDifferencePaise, 0n);
});
