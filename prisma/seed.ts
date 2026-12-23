import { PrismaClient, AccountType, AccountSubGroup, UserRole, TaxScheme } from "@prisma/client";
import { hashPin } from "../src/lib/auth";

const prisma = new PrismaClient();

export interface SeedAccount {
  code: string;
  name: string;
  accountType: AccountType;
  subGroup: AccountSubGroup;
  isSystem: boolean;
  isPartyControl?: boolean;
}

export const DEFAULT_ACCOUNTS: SeedAccount[] = [
  // ASSETS
  { code: "1001", name: "Cash in Hand", accountType: "ASSET", subGroup: "CASH", isSystem: true },
  { code: "1002", name: "Bank Account", accountType: "ASSET", subGroup: "BANK", isSystem: true },
  { code: "1101", name: "Sundry Debtors", accountType: "ASSET", subGroup: "RECEIVABLE", isSystem: true, isPartyControl: true },
  { code: "1102", name: "Finance Co Receivable", accountType: "ASSET", subGroup: "RECEIVABLE", isSystem: true, isPartyControl: true },
  { code: "1201", name: "New Phone Stock", accountType: "ASSET", subGroup: "STOCK", isSystem: true },
  { code: "1202", name: "Used Phone Stock", accountType: "ASSET", subGroup: "STOCK", isSystem: true },
  { code: "1203", name: "Accessories Stock", accountType: "ASSET", subGroup: "STOCK", isSystem: true },
  { code: "1204", name: "Spare Parts Stock", accountType: "ASSET", subGroup: "STOCK", isSystem: true },
  { code: "1301", name: "Input CGST", accountType: "ASSET", subGroup: "GST_INPUT", isSystem: true },
  { code: "1302", name: "Input SGST", accountType: "ASSET", subGroup: "GST_INPUT", isSystem: true },
  { code: "1303", name: "Input IGST", accountType: "ASSET", subGroup: "GST_INPUT", isSystem: true },
  { code: "1501", name: "Shop Furniture & Fixtures", accountType: "ASSET", subGroup: "FIXED_ASSET", isSystem: false },
  { code: "1502", name: "Tools & Repair Equipment", accountType: "ASSET", subGroup: "FIXED_ASSET", isSystem: false },

  // LIABILITIES
  { code: "2001", name: "Sundry Creditors", accountType: "LIABILITY", subGroup: "PAYABLE", isSystem: true, isPartyControl: true },
  { code: "2101", name: "Output CGST", accountType: "LIABILITY", subGroup: "GST_OUTPUT", isSystem: true },
  { code: "2102", name: "Output SGST", accountType: "LIABILITY", subGroup: "GST_OUTPUT", isSystem: true },
  { code: "2103", name: "Output IGST", accountType: "LIABILITY", subGroup: "GST_OUTPUT", isSystem: true },
  { code: "2201", name: "Customer Advances", accountType: "LIABILITY", subGroup: "CURRENT_LIABILITY", isSystem: true },
  { code: "2202", name: "Expenses Payable", accountType: "LIABILITY", subGroup: "CURRENT_LIABILITY", isSystem: false },

  // EQUITY
  { code: "3001", name: "Owner's Capital", accountType: "EQUITY", subGroup: "CAPITAL", isSystem: true },
  { code: "3002", name: "Owner's Drawings", accountType: "EQUITY", subGroup: "CAPITAL", isSystem: true },
  { code: "3003", name: "Opening Balance Equity", accountType: "EQUITY", subGroup: "CAPITAL", isSystem: true },

  // INCOME
  { code: "4001", name: "Sales — New Phones", accountType: "INCOME", subGroup: "SALES", isSystem: true },
  { code: "4002", name: "Sales — Used Phones", accountType: "INCOME", subGroup: "SALES", isSystem: true },
  { code: "4003", name: "Sales — Accessories", accountType: "INCOME", subGroup: "SALES", isSystem: true },
  { code: "4004", name: "Service Income — Repairs", accountType: "INCOME", subGroup: "SALES", isSystem: true },
  { code: "4101", name: "Discount Received", accountType: "INCOME", subGroup: "INDIRECT_INCOME", isSystem: true },
  { code: "4102", name: "Other Income / Round Off", accountType: "INCOME", subGroup: "INDIRECT_INCOME", isSystem: true },

  // EXPENSES
  { code: "5001", name: "Purchase — New Phones", accountType: "EXPENSE", subGroup: "PURCHASE", isSystem: true },
  { code: "5002", name: "Purchase — Used Phones", accountType: "EXPENSE", subGroup: "PURCHASE", isSystem: true },
  { code: "5003", name: "Purchase — Accessories", accountType: "EXPENSE", subGroup: "PURCHASE", isSystem: true },
  { code: "5004", name: "Parts Consumed — Repairs", accountType: "EXPENSE", subGroup: "DIRECT_EXPENSE", isSystem: true },
  { code: "5005", name: "Refurbishment Expense", accountType: "EXPENSE", subGroup: "DIRECT_EXPENSE", isSystem: true },
  { code: "5101", name: "EMI Processing & Finance Charges", accountType: "EXPENSE", subGroup: "INDIRECT_EXPENSE", isSystem: true },
  { code: "5102", name: "Shop Rent", accountType: "EXPENSE", subGroup: "INDIRECT_EXPENSE", isSystem: false },
  { code: "5103", name: "Staff Salaries", accountType: "EXPENSE", subGroup: "INDIRECT_EXPENSE", isSystem: false },
  { code: "5104", name: "Electricity & Internet", accountType: "EXPENSE", subGroup: "INDIRECT_EXPENSE", isSystem: false },
  { code: "5105", name: "Discount Allowed", accountType: "EXPENSE", subGroup: "INDIRECT_EXPENSE", isSystem: true },
  { code: "5106", name: "Bank Charges", accountType: "EXPENSE", subGroup: "INDIRECT_EXPENSE", isSystem: false },
  { code: "5107", name: "Misc / Round Off Expense", accountType: "EXPENSE", subGroup: "INDIRECT_EXPENSE", isSystem: true },
];

export async function seedChartOfAccounts(client: PrismaClient = prisma) {
  // Deactivate legacy 1003 UPI / Card Clearing if it was seeded previously (UPI/Card are payment methods, not accounts)
  await client.ledgerAccount.updateMany({
    where: { code: "1003" },
    data: { isActive: false },
  });

  for (const acc of DEFAULT_ACCOUNTS) {
    await client.ledgerAccount.upsert({
      where: { code: acc.code },
      update: {
        name: acc.name,
        accountType: acc.accountType,
        subGroup: acc.subGroup,
        isSystem: acc.isSystem,
        isPartyControl: acc.isPartyControl ?? false,
      },
      create: {
        code: acc.code,
        name: acc.name,
        accountType: acc.accountType,
        subGroup: acc.subGroup,
        isSystem: acc.isSystem,
        isPartyControl: acc.isPartyControl ?? false,
      },
    });
  }
}

export interface SeedTaxSlab {
  code: string;
  name: string;
  scheme: TaxScheme;
  rateBps: number;
  isSystem: boolean;
  description: string;
}

export const DEFAULT_TAX_SLABS: SeedTaxSlab[] = [
  {
    code: "GST_18",
    name: "GST 18%",
    scheme: "NORMAL",
    rateBps: 1800,
    isSystem: true,
    description: "Standard 18% GST for new mobile phones, accessories & repair services",
  },
  {
    code: "GST_5",
    name: "GST 5%",
    scheme: "NORMAL",
    rateBps: 500,
    isSystem: true,
    description: "5% GST slab",
  },
  {
    code: "GST_0",
    name: "GST 0%",
    scheme: "EXEMPT",
    rateBps: 0,
    isSystem: true,
    description: "Zero-rated or GST exempt items",
  },
];

export async function seedTaxSlabs(client: PrismaClient = prisma) {
  // Remove deprecated slabs if unused (otherwise deactivate)
  for (const deprecatedCode of ["GST_12", "GST_28", "MARGIN_18"]) {
    const dep = await client.taxSlab.findUnique({
      where: { code: deprecatedCode },
      include: { _count: { select: { items: true, purchaseLines: true, saleLines: true } } },
    });
    if (dep) {
      if (deprecatedCode === "MARGIN_18" && dep._count.items > 0) {
        const exempt = await client.taxSlab.findUnique({ where: { code: "GST_0" } });
        await client.itemMaster.updateMany({
          where: { taxSlabId: dep.id },
          data: { taxSlabId: exempt?.id ?? null, gstRateBps: 0 },
        });
      }
      const inUse = dep._count.purchaseLines + dep._count.saleLines > 0;
      if (inUse) {
        await client.taxSlab.update({ where: { id: dep.id }, data: { isActive: false } });
      } else {
        await client.taxSlab.delete({ where: { id: dep.id } });
      }
    }
  }

  for (const slab of DEFAULT_TAX_SLABS) {
    await client.taxSlab.upsert({
      where: { code: slab.code },
      update: {
        name: slab.name,
        isSystem: slab.isSystem,
        description: slab.description,
      },
      create: {
        code: slab.code,
        name: slab.name,
        scheme: slab.scheme,
        rateBps: slab.rateBps,
        isSystem: slab.isSystem,
        description: slab.description,
      },
    });
  }

  // Backfill any legacy ItemMaster rows without a taxSlabId
  const slabs = await client.taxSlab.findMany();
  const byRate = new Map<number, string>();
  let exemptSlabId: string | undefined;
  for (const s of slabs) {
    if (s.scheme === "EXEMPT") exemptSlabId = s.id;
    else if (!byRate.has(s.rateBps)) byRate.set(s.rateBps, s.id);
  }

  const unlinked = await client.itemMaster.findMany({ where: { taxSlabId: null } });
  for (const item of unlinked) {
    let targetId: string | undefined;
    if (item.itemType === "USED_PHONE" || item.gstRateBps === 0) {
      targetId = exemptSlabId;
    } else {
      targetId = byRate.get(item.gstRateBps);
    }
    if (targetId) {
      await client.itemMaster.update({
        where: { id: item.id },
        data: { taxSlabId: targetId },
      });
    }
  }
}

async function main() {
  await seedChartOfAccounts(prisma);
  await seedTaxSlabs(prisma);
  await seedDefaultUsers(prisma);
  console.log(
    `Seeded ${DEFAULT_ACCOUNTS.length} ledger accounts, ${DEFAULT_TAX_SLABS.length} tax slabs, and default users.`
  );
}

export async function seedDefaultUsers(client: PrismaClient = prisma) {
  const defaults: Array<{ username: string; name: string; role: UserRole; pin: string }> = [
    { username: "owner", name: "Shop Owner", role: "OWNER", pin: "1111" },
    { username: "accountant", name: "Shop Accountant", role: "ACCOUNTANT", pin: "2222" },
    { username: "counter", name: "Counter Staff", role: "COUNTER_STAFF", pin: "3333" },
  ];

  for (const u of defaults) {
    await client.user.upsert({
      where: { username: u.username },
      update: { name: u.name, role: u.role },
      create: {
        username: u.username,
        name: u.name,
        role: u.role,
        pinHash: hashPin(u.pin),
      },
    });
  }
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
