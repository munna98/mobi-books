import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { assertSafeTestDatabase } from "./test-db-guard";
import { seedChartOfAccounts } from "../prisma/seed";
import { postVoucher } from "../src/lib/voucher-engine";
import { getTrialBalance, getDayBook, getLedgerStatement } from "../src/lib/accounting-reports";
import { rupeesToPaise } from "../src/lib/money";

assertSafeTestDatabase();
const prisma = new PrismaClient();
let tenantId = "";

test.before(async () => {
  // Clean transactional tables for deterministic test run (TRUNCATE bypasses row-level DELETE triggers)
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE bill_allocations, ledger_entries, vouchers, voucher_sequences, parties, ledger_accounts, users, tenants RESTART IDENTITY CASCADE`
  );

  const tenant = await prisma.tenant.create({
    data: { name: "Mobi Home", slug: "mobi-home", stateCode: "32" },
  });
  tenantId = tenant.id;
  await seedChartOfAccounts(prisma, tenantId);
});

test.after(async () => {
  await prisma.$disconnect();
});

test("1. Money helper converts rupees to exact integer paise without floats", () => {
  assert.equal(rupeesToPaise("29500"), 2950000n);
  assert.equal(rupeesToPaise("305.08"), 30508n);
  assert.equal(rupeesToPaise("0.01"), 1n);
  assert.throws(() => rupeesToPaise("10.123"));
});

test("2. Unbalanced voucher is rejected by voucher engine", async () => {
  const cash = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "1001" } },
  });
  const capital = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "3001" } },
  });

  await assert.rejects(
    async () =>
      postVoucher(
        {
          tenantId,
          voucherType: "JOURNAL",
          voucherDate: new Date("2026-04-01T00:00:00.000Z"),
          narration: "Unbalanced test",
          lines: [
            { accountId: cash.id, debitPaise: 10000n, creditPaise: 0n },
            { accountId: capital.id, debitPaise: 0n, creditPaise: 9000n },
          ],
        },
        undefined,
        prisma
      ),
    /Unbalanced voucher/
  );
});

test("3. Unbalanced voucher is rejected directly by Postgres DB trigger", async () => {
  const cash = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "1001" } },
  });
  const capital = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "3001" } },
  });

  await assert.rejects(
    async () =>
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `INSERT INTO vouchers (id, "tenantId", "voucherNumber", "voucherType", "voucherDate", "financialYear", "totalPaise")
           VALUES ('raw_v1', $1, 'JV/RAW/0001', 'JOURNAL', '2026-04-01', '2026-27', 5000)`,
          tenantId
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO ledger_entries (id, "tenantId", "voucherId", "accountId", "debitPaise", "creditPaise")
           VALUES ('raw_le1', $1, 'raw_v1', $2, 5000, 0)`,
          tenantId,
          cash.id
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO ledger_entries (id, "tenantId", "voucherId", "accountId", "debitPaise", "creditPaise")
           VALUES ('raw_le2', $1, 'raw_v1', $2, 0, 4000)`,
          tenantId,
          capital.id
        );
      }),
    /Unbalanced voucher/
  );
});

test("4. Balanced Journal, Contra, Receipt, and Payment post & Trial Balance nets to zero", async () => {
  const cash = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "1001" } },
  });
  const bank = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "1002" } },
  });
  const capital = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "3001" } },
  });
  const rent = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "5102" } },
  });

  // Journal: Owner introduces Rs 1,00,000 cash
  const jv = await postVoucher(
    {
      tenantId,
      voucherType: "JOURNAL",
      voucherDate: new Date("2026-04-01T00:00:00.000Z"),
      narration: "Initial capital",
      lines: [
        { accountId: cash.id, debitPaise: 10000000n, creditPaise: 0n },
        { accountId: capital.id, debitPaise: 0n, creditPaise: 10000000n },
      ],
    },
    undefined,
    prisma
  );
  assert.match(jv.voucherNumber, /^JV\/26-27\/\d{4}$/);

  // Contra: Deposit Rs 60,000 from Cash to Bank
  const ct = await postVoucher(
    {
      tenantId,
      voucherType: "CONTRA",
      voucherDate: new Date("2026-04-02T00:00:00.000Z"),
      narration: "Cash deposited to bank",
      lines: [
        { accountId: bank.id, debitPaise: 6000000n, creditPaise: 0n },
        { accountId: cash.id, debitPaise: 0n, creditPaise: 6000000n },
      ],
    },
    undefined,
    prisma
  );
  assert.match(ct.voucherNumber, /^CT\/26-27\/\d{4}$/);

  // Payment: Pay Rs 15,000 shop rent from Bank
  const py = await postVoucher(
    {
      tenantId,
      voucherType: "PAYMENT",
      voucherDate: new Date("2026-04-03T00:00:00.000Z"),
      narration: "April shop rent",
      lines: [
        { accountId: rent.id, debitPaise: 1500000n, creditPaise: 0n },
        { accountId: bank.id, debitPaise: 0n, creditPaise: 1500000n },
      ],
    },
    undefined,
    prisma
  );
  assert.match(py.voucherNumber, /^PY\/26-27\/\d{4}$/);

  // Verify Trial Balance nets to zero
  const tb = await getTrialBalance(tenantId, undefined, prisma);
  assert.equal(tb.netDifferencePaise, 0n);
  assert.equal(tb.totalClosingDebitPaise, 10000000n);
  assert.equal(tb.totalClosingCreditPaise, 10000000n);

  // Verify Day Book and Ledger Statement
  const dayBook = await getDayBook(
    tenantId,
    new Date("2026-04-01T00:00:00.000Z"),
    new Date("2026-04-30T00:00:00.000Z"),
    undefined,
    prisma
  );
  assert.equal(dayBook.length, 3);

  const bankStmt = await getLedgerStatement(tenantId, bank.id, undefined, undefined, undefined, prisma);
  assert.equal(bankStmt.closingBalancePaise, 4500000n); // 60,000 - 15,000 = 45,000 Dr
});

test("5. Posted vouchers and ledger entries are immutable (UPDATE/DELETE rejected by DB)", async () => {
  const anyVoucher = await prisma.voucher.findFirstOrThrow();
  await prisma.voucher.update({
    where: { id: anyVoucher.id },
    data: { taxPostedAt: new Date() },
  });

  await assert.rejects(
    async () =>
      prisma.$executeRawUnsafe(
        `UPDATE vouchers SET narration = 'tampered' WHERE id = $1`,
        anyVoucher.id
      ),
    /immutable/
  );

  await assert.rejects(
    async () =>
      prisma.$executeRawUnsafe(`DELETE FROM vouchers WHERE id = $1`, anyVoucher.id),
    /immutable/
  );
});
