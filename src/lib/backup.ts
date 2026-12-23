import { PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { serializeBigInts } from "./serialize";

export async function createDatabaseSnapshot(client: PrismaClient = prisma) {
  const [
    ledgerAccounts,
    parties,
    itemMasters,
    phoneUnits,
    vouchers,
    repairJobCards,
    emiRecords,
    refurbEntries,
  ] = await Promise.all([
    client.ledgerAccount.findMany({ orderBy: { code: "asc" } }),
    client.party.findMany({ orderBy: { name: "asc" } }),
    client.itemMaster.findMany({ orderBy: { name: "asc" } }),
    client.phoneUnit.findMany({ orderBy: { createdAt: "asc" } }),
    client.voucher.findMany({
      include: {
        ledgerEntries: true,
        allocationsMade: true,
        purchaseLines: true,
        saleLines: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    client.repairJobCard.findMany({
      include: { partsUsed: true },
      orderBy: { createdAt: "asc" },
    }),
    client.emiRecord.findMany({ orderBy: { createdAt: "asc" } }),
    client.refurbEntry.findMany({ orderBy: { createdAt: "asc" } }),
  ]);

  return serializeBigInts({
    schemaVersion: "1.0",
    generatedAt: new Date().toISOString(),
    counts: {
      ledgerAccounts: ledgerAccounts.length,
      parties: parties.length,
      itemMasters: itemMasters.length,
      phoneUnits: phoneUnits.length,
      vouchers: vouchers.length,
      repairJobCards: repairJobCards.length,
      emiRecords: emiRecords.length,
      refurbEntries: refurbEntries.length,
    },
    data: {
      ledgerAccounts,
      parties,
      itemMasters,
      phoneUnits,
      vouchers,
      repairJobCards,
      emiRecords,
      refurbEntries,
    },
  });
}
