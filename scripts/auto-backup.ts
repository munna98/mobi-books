import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { createDatabaseSnapshot } from "../src/lib/backup";

const prisma = new PrismaClient();
const BACKUP_DIR = path.resolve(process.cwd(), "backups");
const MAX_BACKUPS_TO_KEEP = 30;

async function main() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      stateCode: true,
      gstin: true,
      phone: true,
      address: true,
      isActive: true,
      createdAt: true,
    },
  });

  const tenantSnapshots = [];
  for (const tenant of tenants) {
    const snapshot = await createDatabaseSnapshot(tenant.id, prisma);
    tenantSnapshots.push({
      tenant,
      snapshot,
    });
  }

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .slice(0, 19);
  const filename = `mobibooks-backup-${timestamp}.json`;
  const filePath = path.join(BACKUP_DIR, filename);

  const payload = {
    schemaVersion: "1.0",
    generatedAt: new Date().toISOString(),
    tenantCount: tenants.length,
    tenants: tenantSnapshots,
  };

  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), "utf8");
  console.log(`Backup written: ${filePath} (${tenants.length} tenants)`);

  // Prune old backups beyond MAX_BACKUPS_TO_KEEP
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.startsWith("mobibooks-backup-") && f.endsWith(".json"))
    .sort()
    .reverse();

  for (const oldFile of files.slice(MAX_BACKUPS_TO_KEEP)) {
    fs.unlinkSync(path.join(BACKUP_DIR, oldFile));
  }
}

main()
  .catch((err) => {
    console.error("Auto-backup failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
