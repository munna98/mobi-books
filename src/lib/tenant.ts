import {
  AccountSubGroup,
  AccountType,
  Prisma,
  PrismaClient,
  TaxScheme,
} from "@prisma/client";
import { prisma } from "./prisma";
import { SHOP_STATE_CODE, USED_PHONE_MARGIN_GST_RATE_BPS } from "./shop-config";

type DbClient = PrismaClient | Prisma.TransactionClient;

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

export async function seedTenantChartOfAccounts(
  client: DbClient,
  tenantId: string
) {
  for (const acc of DEFAULT_ACCOUNTS) {
    await client.ledgerAccount.upsert({
      where: { tenantId_code: { tenantId, code: acc.code } },
      update: {
        name: acc.name,
        accountType: acc.accountType,
        subGroup: acc.subGroup,
        isSystem: acc.isSystem,
        isPartyControl: acc.isPartyControl ?? false,
      },
      create: {
        tenantId,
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

export async function seedTenantTaxSlabs(client: DbClient, tenantId: string) {
  for (const slab of DEFAULT_TAX_SLABS) {
    await client.taxSlab.upsert({
      where: { tenantId_code: { tenantId, code: slab.code } },
      update: {
        name: slab.name,
        isSystem: slab.isSystem,
        description: slab.description,
      },
      create: {
        tenantId,
        code: slab.code,
        name: slab.name,
        scheme: slab.scheme,
        rateBps: slab.rateBps,
        isSystem: slab.isSystem,
        description: slab.description,
      },
    });
  }
}

export async function seedTenantDefaults(client: DbClient, tenantId: string) {
  await seedTenantChartOfAccounts(client, tenantId);
  await seedTenantTaxSlabs(client, tenantId);
}

export async function getTenantConfig(tenantId: string, client: DbClient = prisma) {
  const tenant = await client.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      name: true,
      slug: true,
      stateCode: true,
      gstin: true,
      phone: true,
      address: true,
      marginGstRateBps: true,
      isActive: true,
    },
  });
  const gstin = tenant?.gstin?.trim() || null;
  return {
    id: tenant?.id ?? tenantId,
    name: tenant?.name ?? "MobiBooks Shop",
    slug: tenant?.slug ?? "shop",
    stateCode: tenant?.stateCode || SHOP_STATE_CODE,
    gstin,
    isGstRegistered: Boolean(gstin),
    phone: tenant?.phone ?? null,
    address: tenant?.address ?? null,
    marginGstRateBps: tenant?.marginGstRateBps ?? USED_PHONE_MARGIN_GST_RATE_BPS,
    isActive: tenant?.isActive ?? true,
  };
}
