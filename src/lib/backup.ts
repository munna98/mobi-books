import { PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { serializeBigInts } from "./serialize";

export async function createDatabaseSnapshot(
  tenantId: string,
  client: PrismaClient = prisma
) {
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
    client.ledgerAccount.findMany({ where: { tenantId }, orderBy: { code: "asc" } }),
    client.party.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
    client.itemMaster.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
    client.phoneUnit.findMany({ where: { tenantId }, orderBy: { createdAt: "asc" } }),
    client.voucher.findMany({
      where: { tenantId },
      include: {
        ledgerEntries: true,
        allocationsMade: true,
        purchaseLines: true,
        saleLines: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    client.repairJobCard.findMany({
      where: { tenantId },
      include: { partsUsed: true },
      orderBy: { createdAt: "asc" },
    }),
    client.emiRecord.findMany({ where: { tenantId }, orderBy: { createdAt: "asc" } }),
    client.refurbEntry.findMany({ where: { tenantId }, orderBy: { createdAt: "asc" } }),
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
