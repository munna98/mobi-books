import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "./prisma";
import { getTenantConfig } from "./tenant";

export async function getCachedTenantConfig(tenantId: string) {
  "use cache";
  cacheTag(`tenant-config:${tenantId}`);
  cacheLife("minutes");
  return getTenantConfig(tenantId);
}

export async function getCachedAccounts(tenantId: string) {
  "use cache";
  cacheTag(`accounts:${tenantId}`);
  cacheLife("minutes");
  return prisma.ledgerAccount.findMany({
    where: { tenantId, isActive: true },
    select: {
      id: true,
      code: true,
      name: true,
      accountType: true,
      subGroup: true,
      isSystem: true,
      isPartyControl: true,
    },
    orderBy: { code: "asc" },
  });
}

export async function getCachedItemsForBilling(tenantId: string) {
  "use cache";
  cacheTag(`items:${tenantId}`);
  cacheLife("minutes");
  const rows = await prisma.itemMaster.findMany({
    where: { tenantId, isActive: true },
    select: {
      id: true,
      name: true,
      itemType: true,
      gstRateBps: true,
      defaultSalePaise: true,
    },
    orderBy: [{ itemType: "asc" }, { name: "asc" }],
  });
  return rows.map((r) => ({
    ...r,
    defaultSalePaise: r.defaultSalePaise !== null ? r.defaultSalePaise.toString() : null,
  }));
}

export async function getCachedPartiesForBilling(tenantId: string) {
  "use cache";
  cacheTag(`parties:${tenantId}`);
  cacheLife("minutes");
  return prisma.party.findMany({
    where: { tenantId, isActive: true },
    select: {
      id: true,
      name: true,
      partyType: true,
      stateCode: true,
    },
    orderBy: { name: "asc" },
  });
}
