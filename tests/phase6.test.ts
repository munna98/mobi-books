import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { seedChartOfAccounts, seedDefaultUsers } from "../prisma/seed";
import { verifyPin, signSession, verifySession } from "../src/lib/auth";
import { importOpeningMastersXml } from "../src/lib/opening-import";
import { createDatabaseSnapshot } from "../src/lib/backup";
import { getTrialBalance } from "../src/lib/accounting-reports";

const prisma = new PrismaClient();

test.before(async () => {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE users, refurb_entries, repair_part_usages, repair_job_cards, emi_records, exchange_trade_ins, sale_lines, stock_movements, walk_in_seller_details, purchase_lines, phone_units, item_masters, bill_allocations, ledger_entries, vouchers, voucher_sequences, parties RESTART IDENTITY CASCADE`
  );
  await seedChartOfAccounts(prisma);
  await seedDefaultUsers(prisma);
});

test.after(async () => {
  await prisma.$disconnect();
});

test("1. Role-based PIN auth and signed session tokens", async () => {
  const owner = await prisma.user.findUniqueOrThrow({ where: { username: "owner" } });
  const counter = await prisma.user.findUniqueOrThrow({ where: { username: "counter" } });

  assert.equal(owner.role, "OWNER");
  assert.equal(counter.role, "COUNTER_STAFF");
  assert.equal(verifyPin("1111", owner.pinHash), true);
  assert.equal(verifyPin("9999", owner.pinHash), false);

  const token = signSession({
    userId: owner.id,
    username: owner.username,
    name: owner.name,
    role: owner.role,
  });
  const decoded = verifySession(token);
  assert.equal(decoded?.role, "OWNER");
  assert.equal(verifySession(token + "tamper"), null);
});

test("2. Opening Balances XML Import (parties + ledgers + balanced opening voucher)", async () => {
  const sampleXml = `
    <ENVELOPE>
      <BODY>
        <IMPORTDATA>
          <REQUESTDATA>
            <TALLYMESSAGE>
              <LEDGER NAME="Rajesh Mobile">
                <PARENT>Sundry Debtors</PARENT>
                <OPENINGBALANCE>-15000.00</OPENINGBALANCE>
                <LEDGERPHONE>9876543210</LEDGERPHONE>
              </LEDGER>
            </TALLYMESSAGE>
            <TALLYMESSAGE>
              <LEDGER NAME="Metro Distributors">
                <PARENT>Sundry Creditors</PARENT>
                <OPENINGBALANCE>25000.00</OPENINGBALANCE>
                <PARTYGSTIN>27AABCM1234A1Z5</PARTYGSTIN>
              </LEDGER>
            </TALLYMESSAGE>
            <TALLYMESSAGE>
              <LEDGER NAME="Cash in Hand">
                <PARENT>Cash-in-Hand</PARENT>
                <OPENINGBALANCE>-50000.00</OPENINGBALANCE>
              </LEDGER>
            </TALLYMESSAGE>
          </REQUESTDATA>
        </IMPORTDATA>
      </BODY>
    </ENVELOPE>
  `;

  const res = await importOpeningMastersXml(
    sampleXml,
    new Date("2026-04-01T00:00:00.000Z"),
    prisma
  );
  assert.equal(res.partiesCreated, 2);
  assert.ok(res.openingVoucherNumber);

  const tb = await getTrialBalance(undefined, prisma);
  assert.equal(tb.netDifferencePaise, 0n);
});

test("3. Daily backup snapshot exports JSON without BigInt errors", async () => {
  const snapshot = await createDatabaseSnapshot(prisma);
  assert.ok(snapshot.counts.ledgerAccounts >= 41);
  assert.ok(snapshot.counts.vouchers >= 1);
  const serialized = JSON.stringify(snapshot);
  assert.ok(serialized.length > 500);
});
