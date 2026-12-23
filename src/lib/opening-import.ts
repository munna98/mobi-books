import { AccountSubGroup, AccountType, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { rupeesToPaise } from "./money";
import { postVoucher, LedgerLineInput } from "./voucher-engine";

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? m[1].trim() : "";
}

function mapGroupParent(parent: string): {
  accountType: AccountType;
  subGroup: AccountSubGroup;
} {
  const p = parent.toLowerCase();
  if (p.includes("cash")) return { accountType: "ASSET", subGroup: "CASH" };
  if (p.includes("bank")) return { accountType: "ASSET", subGroup: "BANK" };
  if (p.includes("fixed asset")) return { accountType: "ASSET", subGroup: "FIXED_ASSET" };
  if (p.includes("stock")) return { accountType: "ASSET", subGroup: "STOCK" };
  if (p.includes("capital")) return { accountType: "EQUITY", subGroup: "CAPITAL" };
  if (p.includes("sales")) return { accountType: "INCOME", subGroup: "SALES" };
  if (p.includes("indirect income")) return { accountType: "INCOME", subGroup: "INDIRECT_INCOME" };
  if (p.includes("purchase")) return { accountType: "EXPENSE", subGroup: "PURCHASE" };
  if (p.includes("direct expense")) return { accountType: "EXPENSE", subGroup: "DIRECT_EXPENSE" };
  if (p.includes("expense")) return { accountType: "EXPENSE", subGroup: "INDIRECT_EXPENSE" };
  if (p.includes("duties") || p.includes("tax")) return { accountType: "LIABILITY", subGroup: "CURRENT_LIABILITY" };
  if (p.includes("liabilit") || p.includes("loan")) return { accountType: "LIABILITY", subGroup: "CURRENT_LIABILITY" };
  return { accountType: "ASSET", subGroup: "FIXED_ASSET" };
}

export interface OpeningImportResult {
  accountsCreated: number;
  partiesCreated: number;
  openingVoucherNumber: string | null;
}

export async function importOpeningMastersXml(
  tenantId: string,
  xmlContent: string,
  openingDate: Date,
  client: PrismaClient = prisma
): Promise<OpeningImportResult> {
  const ledgerBlocks = xmlContent.match(/<LEDGER\b[\s\S]*?<\/LEDGER>/gi) ?? [];
  if (ledgerBlocks.length === 0) {
    throw new Error("No <LEDGER> entries found in XML.");
  }

  let accountsCreated = 0;
  let partiesCreated = 0;

  const debtorsAcc = await client.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "1101" } },
  });
  const creditorsAcc = await client.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "2001" } },
  });
  const openingEqAcc = await client.ledgerAccount.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: "3003" } },
  });

  const openingLines: LedgerLineInput[] = [];

  for (const block of ledgerBlocks) {
    const nameAttrMatch = block.match(/<LEDGER\b[^>]*NAME="([^"]+)"/i);
    const name = (nameAttrMatch?.[1] || extractTag(block, "NAME")).trim();
    if (!name) continue;

    const parent = extractTag(block, "PARENT");
    const opStr = extractTag(block, "OPENINGBALANCE");
    const gstin = extractTag(block, "PARTYGSTIN") || null;
    const phone = extractTag(block, "LEDGERPHONE") || null;

    // Negative opening balance = Debit, positive = Credit
    let signedPaise = 0n;
    if (opStr) {
      const cleaned = opStr.replace(/[^0-9.\-]/g, "");
      if (cleaned && cleaned !== "-") {
        signedPaise = rupeesToPaise(cleaned);
      }
    }

    const parentLower = parent.toLowerCase();
    if (parentLower.includes("sundry debtor") || parentLower.includes("sundry creditor")) {
      const isDebtor = parentLower.includes("debtor");
      let party = await client.party.findFirst({ where: { tenantId, name } });
      if (!party) {
        party = await client.party.create({
          data: {
            tenantId,
            name,
            partyType: isDebtor ? "CUSTOMER" : "SUPPLIER",
            phone,
            gstin,
            stateCode: gstin && gstin.length >= 2 ? gstin.slice(0, 2) : "32",
            accountId: isDebtor ? debtorsAcc.id : creditorsAcc.id,
          },
        });
        partiesCreated++;
      }

      if (signedPaise < 0n) {
        openingLines.push({
          accountId: party.accountId,
          partyId: party.id,
          debitPaise: -signedPaise,
          creditPaise: 0n,
        });
      } else if (signedPaise > 0n) {
        openingLines.push({
          accountId: party.accountId,
          partyId: party.id,
          debitPaise: 0n,
          creditPaise: signedPaise,
        });
      }
    } else {
      let acc = await client.ledgerAccount.findUnique({
        where: { tenantId_name: { tenantId, name } },
      });
      if (!acc) {
        const mapped = mapGroupParent(parent);
        const code = `OP${String(Math.floor(1000 + Math.random() * 8999))}-${accountsCreated + 1}`;
        acc = await client.ledgerAccount.create({
          data: {
            tenantId,
            code,
            name,
            accountType: mapped.accountType,
            subGroup: mapped.subGroup,
            isSystem: false,
          },
        });
        accountsCreated++;
      }

      if (signedPaise < 0n) {
        openingLines.push({
          accountId: acc.id,
          debitPaise: -signedPaise,
          creditPaise: 0n,
        });
      } else if (signedPaise > 0n) {
        openingLines.push({
          accountId: acc.id,
          debitPaise: 0n,
          creditPaise: signedPaise,
        });
      }
    }
  }

  let openingVoucherNumber: string | null = null;
  if (openingLines.length > 0) {
    const totalDr = openingLines.reduce((s, l) => s + l.debitPaise, 0n);
    const totalCr = openingLines.reduce((s, l) => s + l.creditPaise, 0n);
    const diff = totalDr - totalCr;
    if (diff > 0n) {
      openingLines.push({
        accountId: openingEqAcc.id,
        debitPaise: 0n,
        creditPaise: diff,
      });
    } else if (diff < 0n) {
      openingLines.push({
        accountId: openingEqAcc.id,
        debitPaise: -diff,
        creditPaise: 0n,
      });
    }

    const v = await postVoucher(
      {
        tenantId,
        voucherType: "JOURNAL",
        voucherDate: openingDate,
        narration: "Opening Balances Import",
        lines: openingLines,
      },
      undefined,
      client
    );
    openingVoucherNumber = v.voucherNumber;
  }

  return { accountsCreated, partiesCreated, openingVoucherNumber };
}
