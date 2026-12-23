import { PrismaClient, UserRole } from "@prisma/client";
import { hashPassword } from "../src/lib/auth";
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_TAX_SLABS,
  seedTenantChartOfAccounts,
  seedTenantTaxSlabs,
  seedTenantDefaults,
} from "../src/lib/tenant";

const prisma = new PrismaClient();

export { DEFAULT_ACCOUNTS, DEFAULT_TAX_SLABS };

export async function seedChartOfAccounts(
  client: PrismaClient = prisma,
  tenantId?: string
) {
  let tid = tenantId;
  if (!tid) {
    const t = await client.tenant.findFirst({ orderBy: { createdAt: "asc" } });
    if (!t) throw new Error("No tenant found to seed accounts.");
    tid = t.id;
  }
  await seedTenantChartOfAccounts(client, tid);
}

export async function seedTaxSlabs(
  client: PrismaClient = prisma,
  tenantId?: string
) {
  let tid = tenantId;
  if (!tid) {
    const t = await client.tenant.findFirst({ orderBy: { createdAt: "asc" } });
    if (!t) throw new Error("No tenant found to seed tax slabs.");
    tid = t.id;
  }
  await seedTenantTaxSlabs(client, tid);
}

async function seedTenantWithUsers(
  data: {
    name: string;
    slug: string;
    stateCode: string;
    gstin?: string;
    phone?: string;
    address?: string;
  },
  users: Array<{ username: string; name: string; role: UserRole; password: string }>
) {
  const tenant = await prisma.tenant.upsert({
    where: { slug: data.slug },
    update: {
      name: data.name,
      stateCode: data.stateCode,
      gstin: data.gstin ?? null,
      phone: data.phone ?? null,
      address: data.address ?? null,
      isActive: true,
    },
    create: {
      name: data.name,
      slug: data.slug,
      stateCode: data.stateCode,
      gstin: data.gstin ?? null,
      phone: data.phone ?? null,
      address: data.address ?? null,
    },
  });

  await seedTenantDefaults(prisma, tenant.id);

  for (const u of users) {
    await prisma.user.upsert({
      where: { username: u.username },
      update: {
        tenantId: tenant.id,
        name: u.name,
        role: u.role,
        isActive: true,
      },
      create: {
        tenantId: tenant.id,
        username: u.username,
        name: u.name,
        role: u.role,
        passwordHash: hashPassword(u.password),
      },
    });
  }

  return tenant;
}

async function main() {
  // 1. Platform Super Admin
  await prisma.user.upsert({
    where: { username: "superadmin" },
    update: {
      tenantId: null,
      name: "MobiBooks Super Admin",
      role: "SUPER_ADMIN",
      isActive: true,
    },
    create: {
      tenantId: null,
      username: "superadmin",
      name: "MobiBooks Super Admin",
      role: "SUPER_ADMIN",
      passwordHash: hashPassword("admin1234"),
    },
  });

  // 2. Client 1: Mobi Home
  const mobiHome = await seedTenantWithUsers(
    {
      name: "Mobi Home",
      slug: "mobi-home",
      stateCode: "32",
      address: "Kerala",
    },
    [
      { username: "mobihome_owner", name: "Mobi Home Owner", role: "OWNER", password: "1111" },
      { username: "mobihome_accountant", name: "Mobi Home Accountant", role: "ACCOUNTANT", password: "2222" },
      { username: "mobihome_counter", name: "Mobi Home Counter", role: "COUNTER_STAFF", password: "3333" },
    ]
  );

  // 3. Client 2: GadgetHub Mobile (Demo second tenant)
  const gadgetHub = await seedTenantWithUsers(
    {
      name: "GadgetHub Mobile",
      slug: "gadgethub",
      stateCode: "29",
      address: "Bengaluru",
    },
    [
      { username: "gadgethub_owner", name: "GadgetHub Owner", role: "OWNER", password: "1111" },
    ]
  );

  console.log(
    `Seeded MobiBooks platform: superadmin, "${mobiHome.name}" (${mobiHome.slug}), and "${gadgetHub.name}" (${gadgetHub.slug}).`
  );
}

if (require.main === module) {
  main()
    .catch((e) => {
      console.error("Seed failed:", e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
