import { InvoiceType, ItemType, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { postVoucher, validateVoucherLines, LedgerLineInput } from "./voucher-engine";
import {
  computeMarginSchemeGst,
  resolveItemTaxFromData,
  splitInclusiveNormalGst,
  splitNormalGst,
} from "./shop-config";
import { getTenantConfig } from "./tenant";
import { getFinancialYear } from "./money";

export interface SaleLineInput {
  itemMasterId: string;
  quantity: number;
  unitPricePaise: bigint; // GST-inclusive by default (unless priceIncludesGst = false)
  priceIncludesGst?: boolean;
  imei?: string;
}

export interface ExchangeInput {
  itemMasterId: string; // USED_PHONE item master
  imei: string;
  imei2?: string;
  color?: string;
  valuationPaise: bigint;
  conditionNotes?: string;
}

export interface EmiPaymentInput {
  financeCompanyId: string;
  amountPaise: bigint;
}

export interface SalesInvoiceInput {
  tenantId: string;
  invoiceType: InvoiceType;
  voucherDate: Date;
  customerId?: string; // Optional for walk-in cash sales; required for credit sales
  isInterState?: boolean; // Derived from customer.stateCode if customerId provided
  referenceNo?: string;
  narration?: string;
  lines: SaleLineInput[];
  exchange?: ExchangeInput;
  cashBankPayments?: Array<{ accountId: string; amountPaise: bigint }>;
  creditCustomerPaise?: bigint;
  emi?: EmiPaymentInput;
}

export interface CreditNoteInput {
  tenantId: string;
  voucherDate: Date;
  originalSaleVoucherId: string;
  refundMode: "REVERSAL_SPLIT" | "CASH_BANK" | "PARTY";
  cashBankAccountId?: string;
  narration?: string;
}

export interface EmiSettlementInput {
  tenantId: string;
  emiRecordId: string;
  voucherDate: Date;
  bankAccountId: string;
  receivedPaise: bigint;
  referenceNo?: string;
  narration?: string;
}

const SALES_ACCOUNT_CODE: Record<ItemType, string> = {
  NEW_PHONE: "4001",
  USED_PHONE: "4002",
  ACCESSORY: "4003",
  SERVICE: "4004",
};

async function getAccountByCode(
  tx: Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0],
  tenantId: string,
  code: string
) {
  const acc = await tx.ledgerAccount.findUnique({
    where: { tenantId_code: { tenantId, code } },
  });
  if (!acc) throw new Error(`System account ${code} not found.`);
  return acc;
}

export async function postSalesInvoice(
  input: SalesInvoiceInput,
  client: PrismaClient = prisma
) {
  if (!input.lines || input.lines.length === 0) {
    throw new Error("Sales invoice must have at least one line.");
  }

  return client.$transaction(async (tx) => {
    const tenantConfig = await getTenantConfig(input.tenantId, tx as unknown as PrismaClient);

    let customer = null;
    if (input.customerId) {
      customer = await tx.party.findUnique({ where: { id: input.customerId } });
      if (!customer || customer.tenantId !== input.tenantId) {
        throw new Error("Customer not found.");
      }
    }

    const isInterState =
      input.isInterState ??
      (customer ? customer.stateCode !== tenantConfig.stateCode : false);

    if ((input.creditCustomerPaise ?? 0n) > 0n && !customer) {
      throw new Error("Customer must be selected for credit sales.");
    }

    const systemCodes = [
      "1202",
      "1102",
      "2101",
      "2102",
      "2103",
      ...Object.values(SALES_ACCOUNT_CODE),
    ];
    const systemAccounts = await tx.ledgerAccount.findMany({
      where: { tenantId: input.tenantId, code: { in: systemCodes } },
    });
    const accountByCode = new Map(systemAccounts.map((a) => [a.code, a]));
    const requireSystemAccount = (code: string) => {
      const acc = accountByCode.get(code);
      if (!acc) throw new Error(`System account ${code} not found.`);
      return acc;
    };

    const usedStockAcc = requireSystemAccount("1202");
    const financeRecvAcc = requireSystemAccount("1102");
    const outputCgstAcc = requireSystemAccount("2101");
    const outputSgstAcc = requireSystemAccount("2102");
    const outputIgstAcc = requireSystemAccount("2103");

    const revenueByCode = new Map<string, bigint>();
    let totalCgst = 0n;
    let totalSgst = 0n;
    let totalIgst = 0n;
    let grandTotal = 0n;

    const defaultMarginSlab = await tx.taxSlab.findFirst({
      where: { tenantId: input.tenantId, scheme: "MARGIN_SCHEME", isActive: true },
      orderBy: { createdAt: "asc" },
    });

    const uniqueItemIds = Array.from(
      new Set([
        ...input.lines.map((l) => l.itemMasterId),
        ...(input.exchange ? [input.exchange.itemMasterId] : []),
      ])
    );
    const items = await tx.itemMaster.findMany({
      where: { id: { in: uniqueItemIds } },
      include: { taxSlab: true },
    });
    const itemById = new Map(items.map((it) => [it.id, it]));

    const candidateImeis = Array.from(
      new Set(
        input.lines
          .map((l) => l.imei?.trim())
          .filter((v): v is string => Boolean(v))
      )
    );
    const phoneUnits =
      candidateImeis.length > 0
        ? await tx.phoneUnit.findMany({
            where: { tenantId: input.tenantId, imei: { in: candidateImeis } },
          })
        : [];
    const phoneUnitByImei = new Map(phoneUnits.map((u) => [u.imei, u]));
    const seenImeis = new Set<string>();
    const remainingStockByItemId = new Map<string, number>();

    const preparedLines: Array<{
      itemMasterId: string;
      itemType: ItemType;
      invoiceType: InvoiceType;
      description: string;
      quantity: number;
      unitPricePaise: bigint;
      taxablePaise: bigint;
      taxSlabId: string | null;
      gstRateBps: number;
      cgstPaise: bigint;
      sgstPaise: bigint;
      igstPaise: bigint;
      totalPaise: bigint;
      costPaise: bigint;
      marginPaise: bigint;
      imei?: string;
      phoneUnitId?: string;
    }> = [];

    for (const line of input.lines) {
      const item = itemById.get(line.itemMasterId);
      if (!item || item.tenantId !== input.tenantId) {
        throw new Error(`Item ${line.itemMasterId} not found.`);
      }
      if (line.unitPricePaise <= 0n) {
        throw new Error("Selling price must be greater than zero.");
      }

      if (input.invoiceType === "MARGIN_SCHEME" && item.itemType !== "USED_PHONE") {
        throw new Error("Margin Scheme invoice is only for USED_PHONE items.");
      }
      if (input.invoiceType === "SERVICE" && item.itemType !== "SERVICE" && item.itemType !== "ACCESSORY") {
        throw new Error("Service invoice supports SERVICE or ACCESSORY items.");
      }

      let costPaise = 0n;
      let phoneUnitId: string | undefined;

      if (item.itemType === "NEW_PHONE" || item.itemType === "USED_PHONE") {
        const trimmedImei = line.imei?.trim();
        if (!trimmedImei) {
          throw new Error(`IMEI is required to sell "${item.name}".`);
        }
        if (line.quantity !== 1) {
          throw new Error("Phone sale lines must have quantity = 1 per IMEI.");
        }
        if (seenImeis.has(trimmedImei)) {
          throw new Error(`Duplicate IMEI ${trimmedImei} in the same invoice.`);
        }
        seenImeis.add(trimmedImei);
        const unit = phoneUnitByImei.get(trimmedImei);
        if (!unit) throw new Error(`IMEI ${line.imei} not found in stock.`);
        if (unit.status !== "IN_STOCK") {
          throw new Error(`IMEI ${line.imei} is ${unit.status} and cannot be sold.`);
        }
        if (unit.itemType !== item.itemType) {
          throw new Error(`IMEI ${line.imei} is ${unit.itemType}, not ${item.itemType}.`);
        }
        costPaise = unit.purchaseCostPaise + unit.refurbCostPaise;
        phoneUnitId = unit.id;
      } else if (item.itemType === "ACCESSORY") {
        if (line.quantity <= 0) throw new Error("Quantity must be > 0.");
        const available = remainingStockByItemId.get(item.id) ?? item.stockQty;
        if (available < line.quantity) {
          throw new Error(`Insufficient stock for "${item.name}" (available: ${available}).`);
        }
        remainingStockByItemId.set(item.id, available - line.quantity);
        costPaise = item.avgCostPaise * BigInt(line.quantity);
      }

      const resolvedTax = resolveItemTaxFromData(
        item,
        defaultMarginSlab ?? {
          id: "",
          rateBps: tenantConfig.marginGstRateBps,
          scheme: "MARGIN_SCHEME",
        }
      );
      const effectiveTaxSlabId = tenantConfig.isGstRegistered
        ? resolvedTax.taxSlabId || null
        : null;
      const lineGrossOrBase = line.unitPricePaise * BigInt(line.quantity);
      let taxablePaise = 0n;
      let cgstPaise = 0n;
      let sgstPaise = 0n;
      let igstPaise = 0n;
      let lineTotal = 0n;
      let marginPaise = 0n;
      const gstRateBps = tenantConfig.isGstRegistered ? resolvedTax.rateBps : 0;
      const taxSlabId = effectiveTaxSlabId;

      if (!tenantConfig.isGstRegistered) {
        // Non-GST (unregistered) tenant: never charge output GST
        taxablePaise = lineGrossOrBase;
        lineTotal = lineGrossOrBase;
        if (resolvedTax.scheme === "MARGIN_SCHEME") {
          marginPaise = lineGrossOrBase - costPaise;
        }
      } else if (resolvedTax.scheme === "MARGIN_SCHEME") {
        const marginRes = computeMarginSchemeGst(
          lineGrossOrBase,
          costPaise,
          gstRateBps,
          isInterState
        );
        marginPaise = marginRes.marginPaise;
        taxablePaise = marginRes.netRevenuePaise;
        cgstPaise = marginRes.cgstPaise;
        sgstPaise = marginRes.sgstPaise;
        igstPaise = marginRes.igstPaise;
        lineTotal = lineGrossOrBase;
      } else {
        const includesGst = line.priceIncludesGst ?? true;
        if (includesGst) {
          const split = splitInclusiveNormalGst(
            lineGrossOrBase,
            gstRateBps,
            isInterState
          );
          taxablePaise = split.taxablePaise;
          cgstPaise = split.cgstPaise;
          sgstPaise = split.sgstPaise;
          igstPaise = split.igstPaise;
          lineTotal = lineGrossOrBase;
        } else {
          const split = splitNormalGst(lineGrossOrBase, gstRateBps, isInterState);
          taxablePaise = lineGrossOrBase;
          cgstPaise = split.cgstPaise;
          sgstPaise = split.sgstPaise;
          igstPaise = split.igstPaise;
          lineTotal = lineGrossOrBase + split.totalGstPaise;
        }
      }

      const salesCode = SALES_ACCOUNT_CODE[item.itemType];
      revenueByCode.set(salesCode, (revenueByCode.get(salesCode) ?? 0n) + taxablePaise);
      totalCgst += cgstPaise;
      totalSgst += sgstPaise;
      totalIgst += igstPaise;
      grandTotal += lineTotal;

      preparedLines.push({
        itemMasterId: item.id,
        itemType: item.itemType,
        invoiceType: input.invoiceType,
        description: item.name,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        taxablePaise,
        taxSlabId,
        gstRateBps,
        cgstPaise,
        sgstPaise,
        igstPaise,
        totalPaise: lineTotal,
        costPaise,
        marginPaise,
        imei: line.imei?.trim(),
        phoneUnitId,
      });
    }

    // Validate settlement legs sum exactly to grandTotal
    const cashBankSum = (input.cashBankPayments ?? []).reduce(
      (s, p) => s + p.amountPaise,
      0n
    );
    const exchangeVal = input.exchange?.valuationPaise ?? 0n;
    const creditVal = input.creditCustomerPaise ?? 0n;
    const emiVal = input.emi?.amountPaise ?? 0n;

    const totalSettlement = cashBankSum + exchangeVal + creditVal + emiVal;
    if (totalSettlement !== grandTotal) {
      throw new Error(
        `Settlement total (${totalSettlement} paise) must equal invoice total (${grandTotal} paise).`
      );
    }

    const ledgerLines: LedgerLineInput[] = [];

    // Debit legs (Cash/Bank for walk-ins, Customer Receivable for named customers, Exchange, Finance Co)
    if (!customer) {
      for (const p of input.cashBankPayments ?? []) {
        if (p.amountPaise > 0n) {
          ledgerLines.push({
            accountId: p.accountId,
            debitPaise: p.amountPaise,
            creditPaise: 0n,
          });
        }
      }
    }

    if (input.exchange && exchangeVal > 0n) {
      const exItem = itemById.get(input.exchange.itemMasterId);
      if (!exItem || exItem.tenantId !== input.tenantId || exItem.itemType !== "USED_PHONE") {
        throw new Error("Exchange item master must be of type USED_PHONE.");
      }
      ledgerLines.push({
        accountId: usedStockAcc.id,
        debitPaise: exchangeVal,
        creditPaise: 0n,
      });
    }

    if (input.emi && emiVal > 0n) {
      const finCo = await tx.party.findUnique({
        where: { id: input.emi.financeCompanyId },
      });
      if (!finCo || finCo.tenantId !== input.tenantId || finCo.partyType !== "FINANCE_COMPANY") {
        throw new Error("Valid Finance Company party is required for EMI.");
      }
      ledgerLines.push({
        accountId: financeRecvAcc.id,
        partyId: finCo.id,
        debitPaise: emiVal,
        creditPaise: 0n,
      });
    }

    const customerBillDebit = customer ? cashBankSum + creditVal : 0n;
    if (customerBillDebit > 0n && customer) {
      ledgerLines.push({
        accountId: customer.accountId,
        partyId: customer.id,
        debitPaise: customerBillDebit,
        creditPaise: 0n,
      });
    }

    // Credit legs (Sales accounts + Output GST)
    for (const [code, amount] of revenueByCode.entries()) {
      if (amount > 0n) {
        const salesAcc = requireSystemAccount(code);
        ledgerLines.push({
          accountId: salesAcc.id,
          debitPaise: 0n,
          creditPaise: amount,
        });
      }
    }
    if (totalCgst > 0n) {
      ledgerLines.push({
        accountId: outputCgstAcc.id,
        debitPaise: 0n,
        creditPaise: totalCgst,
      });
    }
    if (totalSgst > 0n) {
      ledgerLines.push({
        accountId: outputSgstAcc.id,
        debitPaise: 0n,
        creditPaise: totalSgst,
      });
    }
    if (totalIgst > 0n) {
      ledgerLines.push({
        accountId: outputIgstAcc.id,
        debitPaise: 0n,
        creditPaise: totalIgst,
      });
    }

    const voucher = await postVoucher(
      {
        tenantId: input.tenantId,
        voucherType: "SALES",
        voucherDate: input.voucherDate,
        partyId: customer?.id ?? input.emi?.financeCompanyId ?? null,
        referenceNo: input.referenceNo,
        narration:
          input.narration ??
          `${input.invoiceType} Sale${customer ? ` to ${customer.name}` : ""}`,
        lines: ledgerLines,
      },
      tx
    );

    // Record SaleLines & update stock in batches
    await tx.saleLine.createMany({
      data: preparedLines.map((sl) => ({
        tenantId: input.tenantId,
        voucherId: voucher.id,
        itemMasterId: sl.itemMasterId,
        itemType: sl.itemType,
        invoiceType: sl.invoiceType,
        description: sl.description,
        quantity: sl.quantity,
        unitPricePaise: sl.unitPricePaise,
        taxablePaise: sl.taxablePaise,
        taxSlabId: sl.taxSlabId,
        gstRateBps: sl.gstRateBps,
        cgstPaise: sl.cgstPaise,
        sgstPaise: sl.sgstPaise,
        igstPaise: sl.igstPaise,
        totalPaise: sl.totalPaise,
        costPaise: sl.costPaise,
        marginPaise: sl.marginPaise,
        imei: sl.imei ?? null,
      })),
    });

    const soldPhoneIds = preparedLines
      .map((sl) => sl.phoneUnitId)
      .filter((id): id is string => Boolean(id));
    if (soldPhoneIds.length > 0) {
      await tx.phoneUnit.updateMany({
        where: { id: { in: soldPhoneIds } },
        data: { status: "SOLD", saleVoucherId: voucher.id },
      });
    }

    const accessoryQtyByItemId = new Map<string, number>();
    const stockMovements: Prisma.StockMovementCreateManyInput[] = [];
    for (const sl of preparedLines) {
      if (sl.phoneUnitId) {
        stockMovements.push({
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: sl.itemMasterId,
          phoneUnitId: sl.phoneUnitId,
          itemType: sl.itemType,
          qtyDelta: -1,
          unitCostPaise: sl.costPaise,
          totalCostPaise: sl.costPaise,
        });
      } else if (sl.itemType === "ACCESSORY") {
        accessoryQtyByItemId.set(
          sl.itemMasterId,
          (accessoryQtyByItemId.get(sl.itemMasterId) ?? 0) + sl.quantity
        );
        stockMovements.push({
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: sl.itemMasterId,
          itemType: "ACCESSORY",
          qtyDelta: -sl.quantity,
          unitCostPaise: sl.costPaise / BigInt(sl.quantity),
          totalCostPaise: sl.costPaise,
        });
      }
    }

    for (const [itemMasterId, qty] of accessoryQtyByItemId.entries()) {
      await tx.itemMaster.update({
        where: { id: itemMasterId },
        data: { stockQty: { decrement: qty } },
      });
    }

    if (stockMovements.length > 0) {
      await tx.stockMovement.createMany({ data: stockMovements });
    }

    // Record Exchange old phone into Used Phone Stock
    if (input.exchange && exchangeVal > 0n) {
      const exUnit = await tx.phoneUnit.create({
        data: {
          tenantId: input.tenantId,
          imei: input.exchange.imei.trim(),
          imei2: input.exchange.imei2?.trim() || null,
          color: input.exchange.color?.trim() || null,
          itemMasterId: input.exchange.itemMasterId,
          itemType: "USED_PHONE",
          status: "IN_STOCK",
          purchaseCostPaise: exchangeVal,
          purchaseVoucherId: voucher.id,
          conditionNotes: input.exchange.conditionNotes?.trim() || "Exchange trade-in",
        },
      });
      await tx.exchangeTradeIn.create({
        data: {
          tenantId: input.tenantId,
          voucherId: voucher.id,
          phoneUnitId: exUnit.id,
          imei: exUnit.imei,
          itemMasterId: input.exchange.itemMasterId,
          valuationPaise: exchangeVal,
        },
      });
      await tx.stockMovement.create({
        data: {
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: input.exchange.itemMasterId,
          phoneUnitId: exUnit.id,
          itemType: "USED_PHONE",
          qtyDelta: 1,
          unitCostPaise: exchangeVal,
          totalCostPaise: exchangeVal,
        },
      });
    }

    // Record EMI Receivable
    if (input.emi && emiVal > 0n) {
      await tx.emiRecord.create({
        data: {
          tenantId: input.tenantId,
          saleVoucherId: voucher.id,
          financeCompanyId: input.emi.financeCompanyId,
          principalPaise: emiVal,
        },
      });
    }

    // Auto-post counter RECEIPT against this sale when a named customer pays Cash/Bank at counter
    if (customer && cashBankSum > 0n) {
      const receiptLines: LedgerLineInput[] = [];
      for (const p of input.cashBankPayments ?? []) {
        if (p.amountPaise > 0n) {
          receiptLines.push({
            accountId: p.accountId,
            debitPaise: p.amountPaise,
            creditPaise: 0n,
          });
        }
      }
      receiptLines.push({
        accountId: customer.accountId,
        partyId: customer.id,
        debitPaise: 0n,
        creditPaise: cashBankSum,
      });
      await postVoucher(
        {
          tenantId: input.tenantId,
          voucherType: "RECEIPT",
          voucherDate: input.voucherDate,
          partyId: customer.id,
          referenceNo: input.referenceNo,
          narration: `Counter receipt against ${voucher.voucherNumber}`,
          lines: receiptLines,
          allocations: [
            {
              targetVoucherId: voucher.id,
              partyId: customer.id,
              allocationType: "AGAINST_BILL",
              amountPaise: cashBankSum,
            },
          ],
        },
        tx
      );
    }

    return voucher;
  }, { maxWait: 10_000, timeout: 30_000 });
}

export async function updateSalesInvoice(
  voucherIdOrNumber: string,
  input: SalesInvoiceInput,
  client: PrismaClient = prisma
) {
  if (!input.lines || input.lines.length === 0) {
    throw new Error("Sales invoice must have at least one line.");
  }

  return client.$transaction(async (tx: Prisma.TransactionClient) => {
    const key = decodeURIComponent(voucherIdOrNumber).trim();
    const existing = await tx.voucher.findFirst({
      where: {
        tenantId: input.tenantId,
        voucherType: "SALES",
        OR: [{ id: key }, { voucherNumber: { equals: key, mode: "insensitive" } }],
      },
      include: {
        saleLines: true,
        soldPhones: true,
        exchangeTradeIns: true,
        emiRecord: true,
        allocationsReceived: {
          include: {
            sourceVoucher: { select: { id: true, narration: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new Error("Sales voucher not found.");
    }
    if (existing.taxPostedAt) {
      throw new Error("This voucher has already been posted for tax and cannot be edited.");
    }
    if (existing.emiRecord?.isSettled) {
      throw new Error("Cannot edit a sale whose EMI has already been settled.");
    }

    const counterNarration = `Counter receipt against ${existing.voucherNumber}`;
    const counterVoucherIds = Array.from(
      new Set(
        existing.allocationsReceived
          .filter((a) => a.sourceVoucher.narration === counterNarration)
          .map((a) => a.sourceVoucher.id)
      )
    );
    const manualAllocations = existing.allocationsReceived.filter(
      (a) => a.sourceVoucher.narration !== counterNarration
    );

    if (manualAllocations.length > 0) {
      const nextPartyId = input.customerId ?? input.emi?.financeCompanyId ?? null;
      if (nextPartyId !== existing.partyId) {
        throw new Error(
          "Cannot change customer because receipts are already allocated against this sale."
        );
      }
      const allocatedSum = manualAllocations.reduce(
        (s, a) => s + a.amountPaise,
        0n
      );
      if ((input.creditCustomerPaise ?? 0n) < allocatedSum) {
        throw new Error(
          "Credit amount cannot be less than existing bill allocations."
        );
      }
    }

    if (counterVoucherIds.length > 0) {
      await tx.billAllocation.deleteMany({
        where: { sourceVoucherId: { in: counterVoucherIds } },
      });
      await tx.ledgerEntry.deleteMany({
        where: { voucherId: { in: counterVoucherIds } },
      });
      await tx.voucher.deleteMany({
        where: { id: { in: counterVoucherIds } },
      });
    }

    let preservedExchangePhoneId: string | null = null;
    for (const ex of existing.exchangeTradeIns) {
      const exUnit = await tx.phoneUnit.findUnique({ where: { id: ex.phoneUnitId } });
      if (exUnit && exUnit.status !== "IN_STOCK") {
        if (
          !input.exchange ||
          input.exchange.imei.trim() !== ex.imei ||
          input.exchange.itemMasterId !== ex.itemMasterId ||
          input.exchange.valuationPaise !== ex.valuationPaise
        ) {
          throw new Error(
            `Traded-in phone IMEI ${ex.imei} is already ${exUnit.status} and cannot be removed or modified.`
          );
        }
        preservedExchangePhoneId = exUnit.id;
      }
    }

    // Reverse old stock before validating new lines
    for (const sp of existing.soldPhones) {
      await tx.phoneUnit.update({
        where: { id: sp.id },
        data: { status: "IN_STOCK", saleVoucherId: null },
      });
    }
    for (const sl of existing.saleLines) {
      if (sl.itemType === "ACCESSORY") {
        await tx.itemMaster.update({
          where: { id: sl.itemMasterId },
          data: { stockQty: { increment: sl.quantity } },
        });
      }
    }

    await tx.stockMovement.deleteMany({ where: { voucherId: existing.id } });
    await tx.saleLine.deleteMany({ where: { voucherId: existing.id } });
    await tx.ledgerEntry.deleteMany({ where: { voucherId: existing.id } });
    await tx.emiRecord.deleteMany({ where: { saleVoucherId: existing.id } });
    await tx.exchangeTradeIn.deleteMany({ where: { voucherId: existing.id } });

    for (const ex of existing.exchangeTradeIns) {
      if (ex.phoneUnitId !== preservedExchangePhoneId) {
        await tx.phoneUnit.deleteMany({ where: { id: ex.phoneUnitId } });
      }
    }

    // Re-validate and re-post
    const tenantConfig = await getTenantConfig(input.tenantId, tx as unknown as PrismaClient);

    let customer = null;
    if (input.customerId) {
      customer = await tx.party.findUnique({ where: { id: input.customerId } });
      if (!customer || customer.tenantId !== input.tenantId) {
        throw new Error("Customer not found.");
      }
    }

    const isInterState =
      input.isInterState ??
      (customer ? customer.stateCode !== tenantConfig.stateCode : false);

    if ((input.creditCustomerPaise ?? 0n) > 0n && !customer) {
      throw new Error("Customer must be selected for credit sales.");
    }

    const usedStockAcc = await getAccountByCode(tx, input.tenantId, "1202");
    const financeRecvAcc = await getAccountByCode(tx, input.tenantId, "1102");
    const outputCgstAcc = await getAccountByCode(tx, input.tenantId, "2101");
    const outputSgstAcc = await getAccountByCode(tx, input.tenantId, "2102");
    const outputIgstAcc = await getAccountByCode(tx, input.tenantId, "2103");

    const revenueByCode = new Map<string, bigint>();
    let totalCgst = 0n;
    let totalSgst = 0n;
    let totalIgst = 0n;
    let grandTotal = 0n;

    const defaultMarginSlab = await tx.taxSlab.findFirst({
      where: { tenantId: input.tenantId, scheme: "MARGIN_SCHEME", isActive: true },
      orderBy: { createdAt: "asc" },
    });

    const preparedLines: Array<{
      itemMasterId: string;
      itemType: ItemType;
      invoiceType: InvoiceType;
      description: string;
      quantity: number;
      unitPricePaise: bigint;
      taxablePaise: bigint;
      taxSlabId: string | null;
      gstRateBps: number;
      cgstPaise: bigint;
      sgstPaise: bigint;
      igstPaise: bigint;
      totalPaise: bigint;
      costPaise: bigint;
      marginPaise: bigint;
      imei?: string;
      phoneUnitId?: string;
    }> = [];

    for (const line of input.lines) {
      const item = await tx.itemMaster.findUnique({
        where: { id: line.itemMasterId },
        include: { taxSlab: true },
      });
      if (!item || item.tenantId !== input.tenantId) {
        throw new Error(`Item ${line.itemMasterId} not found.`);
      }
      if (line.unitPricePaise <= 0n) {
        throw new Error("Selling price must be greater than zero.");
      }
      if (input.invoiceType === "MARGIN_SCHEME" && item.itemType !== "USED_PHONE") {
        throw new Error("Margin Scheme invoice is only for USED_PHONE items.");
      }
      if (
        input.invoiceType === "SERVICE" &&
        item.itemType !== "SERVICE" &&
        item.itemType !== "ACCESSORY"
      ) {
        throw new Error("Service invoice supports SERVICE or ACCESSORY items.");
      }

      let costPaise = 0n;
      let phoneUnitId: string | undefined;

      if (item.itemType === "NEW_PHONE" || item.itemType === "USED_PHONE") {
        if (!line.imei || !line.imei.trim()) {
          throw new Error(`IMEI is required to sell "${item.name}".`);
        }
        if (line.quantity !== 1) {
          throw new Error("Phone sale lines must have quantity = 1 per IMEI.");
        }
        const unit = await tx.phoneUnit.findUnique({
          where: {
            tenantId_imei: { tenantId: input.tenantId, imei: line.imei.trim() },
          },
        });
        if (!unit) throw new Error(`IMEI ${line.imei} not found in stock.`);
        if (unit.status !== "IN_STOCK") {
          throw new Error(`IMEI ${line.imei} is ${unit.status} and cannot be sold.`);
        }
        if (unit.itemType !== item.itemType) {
          throw new Error(`IMEI ${line.imei} is ${unit.itemType}, not ${item.itemType}.`);
        }
        costPaise = unit.purchaseCostPaise + unit.refurbCostPaise;
        phoneUnitId = unit.id;
      } else if (item.itemType === "ACCESSORY") {
        if (line.quantity <= 0) throw new Error("Quantity must be > 0.");
        if (item.stockQty < line.quantity) {
          throw new Error(
            `Insufficient stock for "${item.name}" (available: ${item.stockQty}).`
          );
        }
        costPaise = item.avgCostPaise * BigInt(line.quantity);
      }

      const resolvedTax = resolveItemTaxFromData(
        item,
        defaultMarginSlab ?? {
          id: "",
          rateBps: tenantConfig.marginGstRateBps,
          scheme: "MARGIN_SCHEME",
        }
      );
      const effectiveTaxSlabId = tenantConfig.isGstRegistered
        ? resolvedTax.taxSlabId || null
        : null;
      const lineGrossOrBase = line.unitPricePaise * BigInt(line.quantity);
      let taxablePaise = 0n;
      let cgstPaise = 0n;
      let sgstPaise = 0n;
      let igstPaise = 0n;
      let lineTotal = 0n;
      let marginPaise = 0n;
      const gstRateBps = tenantConfig.isGstRegistered ? resolvedTax.rateBps : 0;
      const taxSlabId = effectiveTaxSlabId;

      if (!tenantConfig.isGstRegistered) {
        taxablePaise = lineGrossOrBase;
        lineTotal = lineGrossOrBase;
        if (resolvedTax.scheme === "MARGIN_SCHEME") {
          marginPaise = lineGrossOrBase - costPaise;
        }
      } else if (resolvedTax.scheme === "MARGIN_SCHEME") {
        const marginRes = computeMarginSchemeGst(
          lineGrossOrBase,
          costPaise,
          gstRateBps,
          isInterState
        );
        marginPaise = marginRes.marginPaise;
        taxablePaise = marginRes.netRevenuePaise;
        cgstPaise = marginRes.cgstPaise;
        sgstPaise = marginRes.sgstPaise;
        igstPaise = marginRes.igstPaise;
        lineTotal = lineGrossOrBase;
      } else {
        const includesGst = line.priceIncludesGst ?? true;
        if (includesGst) {
          const split = splitInclusiveNormalGst(lineGrossOrBase, gstRateBps, isInterState);
          taxablePaise = split.taxablePaise;
          cgstPaise = split.cgstPaise;
          sgstPaise = split.sgstPaise;
          igstPaise = split.igstPaise;
          lineTotal = lineGrossOrBase;
        } else {
          const split = splitNormalGst(lineGrossOrBase, gstRateBps, isInterState);
          taxablePaise = lineGrossOrBase;
          cgstPaise = split.cgstPaise;
          sgstPaise = split.sgstPaise;
          igstPaise = split.igstPaise;
          lineTotal = lineGrossOrBase + split.totalGstPaise;
        }
      }

      const salesCode = SALES_ACCOUNT_CODE[item.itemType];
      revenueByCode.set(salesCode, (revenueByCode.get(salesCode) ?? 0n) + taxablePaise);
      totalCgst += cgstPaise;
      totalSgst += sgstPaise;
      totalIgst += igstPaise;
      grandTotal += lineTotal;

      preparedLines.push({
        itemMasterId: item.id,
        itemType: item.itemType,
        invoiceType: input.invoiceType,
        description: item.name,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        taxablePaise,
        taxSlabId,
        gstRateBps,
        cgstPaise,
        sgstPaise,
        igstPaise,
        totalPaise: lineTotal,
        costPaise,
        marginPaise,
        imei: line.imei?.trim(),
        phoneUnitId,
      });
    }

    const cashBankSum = (input.cashBankPayments ?? []).reduce(
      (s, p) => s + p.amountPaise,
      0n
    );
    const exchangeVal = input.exchange?.valuationPaise ?? 0n;
    const creditVal = input.creditCustomerPaise ?? 0n;
    const emiVal = input.emi?.amountPaise ?? 0n;

    const totalSettlement = cashBankSum + exchangeVal + creditVal + emiVal;
    if (totalSettlement !== grandTotal) {
      throw new Error(
        `Settlement total (${totalSettlement} paise) must equal invoice total (${grandTotal} paise).`
      );
    }

    const ledgerLines: LedgerLineInput[] = [];
    if (!customer) {
      for (const p of input.cashBankPayments ?? []) {
        if (p.amountPaise > 0n) {
          ledgerLines.push({ accountId: p.accountId, debitPaise: p.amountPaise, creditPaise: 0n });
        }
      }
    }
    if (input.exchange && exchangeVal > 0n) {
      const exItem = await tx.itemMaster.findUnique({
        where: { id: input.exchange.itemMasterId },
      });
      if (!exItem || exItem.tenantId !== input.tenantId || exItem.itemType !== "USED_PHONE") {
        throw new Error("Exchange item master must be of type USED_PHONE.");
      }
      ledgerLines.push({ accountId: usedStockAcc.id, debitPaise: exchangeVal, creditPaise: 0n });
    }
    if (input.emi && emiVal > 0n) {
      const finCo = await tx.party.findUnique({ where: { id: input.emi.financeCompanyId } });
      if (!finCo || finCo.tenantId !== input.tenantId || finCo.partyType !== "FINANCE_COMPANY") {
        throw new Error("Valid Finance Company party is required for EMI.");
      }
      ledgerLines.push({
        accountId: financeRecvAcc.id,
        partyId: finCo.id,
        debitPaise: emiVal,
        creditPaise: 0n,
      });
    }
    const customerBillDebit = customer ? cashBankSum + creditVal : 0n;
    if (customerBillDebit > 0n && customer) {
      ledgerLines.push({
        accountId: customer.accountId,
        partyId: customer.id,
        debitPaise: customerBillDebit,
        creditPaise: 0n,
      });
    }

    for (const [code, amount] of revenueByCode.entries()) {
      if (amount > 0n) {
        const salesAcc = await getAccountByCode(tx, input.tenantId, code);
        ledgerLines.push({ accountId: salesAcc.id, debitPaise: 0n, creditPaise: amount });
      }
    }
    if (totalCgst > 0n) {
      ledgerLines.push({ accountId: outputCgstAcc.id, debitPaise: 0n, creditPaise: totalCgst });
    }
    if (totalSgst > 0n) {
      ledgerLines.push({ accountId: outputSgstAcc.id, debitPaise: 0n, creditPaise: totalSgst });
    }
    if (totalIgst > 0n) {
      ledgerLines.push({ accountId: outputIgstAcc.id, debitPaise: 0n, creditPaise: totalIgst });
    }

    const totalPaise = validateVoucherLines(ledgerLines);
    const voucher = await tx.voucher.update({
      where: { id: existing.id },
      data: {
        voucherDate: input.voucherDate,
        financialYear: getFinancialYear(input.voucherDate),
        partyId: customer?.id ?? input.emi?.financeCompanyId ?? null,
        referenceNo: input.referenceNo?.trim() || null,
        narration:
          input.narration?.trim() ||
          `${input.invoiceType} Sale${customer ? ` to ${customer.name}` : ""}`,
        totalPaise,
      },
    });

    await tx.ledgerEntry.createMany({
      data: ledgerLines.map((l) => ({
        tenantId: input.tenantId,
        voucherId: voucher.id,
        accountId: l.accountId,
        partyId: l.partyId ?? null,
        debitPaise: l.debitPaise,
        creditPaise: l.creditPaise,
        narration: l.narration ?? null,
      })),
    });

    for (const sl of preparedLines) {
      await tx.saleLine.create({
        data: {
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: sl.itemMasterId,
          itemType: sl.itemType,
          invoiceType: sl.invoiceType,
          description: sl.description,
          quantity: sl.quantity,
          unitPricePaise: sl.unitPricePaise,
          taxablePaise: sl.taxablePaise,
          taxSlabId: sl.taxSlabId,
          gstRateBps: sl.gstRateBps,
          cgstPaise: sl.cgstPaise,
          sgstPaise: sl.sgstPaise,
          igstPaise: sl.igstPaise,
          totalPaise: sl.totalPaise,
          costPaise: sl.costPaise,
          marginPaise: sl.marginPaise,
          imei: sl.imei ?? null,
        },
      });

      if (sl.phoneUnitId) {
        await tx.phoneUnit.update({
          where: { id: sl.phoneUnitId },
          data: { status: "SOLD", saleVoucherId: voucher.id },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: input.tenantId,
            voucherId: voucher.id,
            itemMasterId: sl.itemMasterId,
            phoneUnitId: sl.phoneUnitId,
            itemType: sl.itemType,
            qtyDelta: -1,
            unitCostPaise: sl.costPaise,
            totalCostPaise: sl.costPaise,
          },
        });
      } else if (sl.itemType === "ACCESSORY") {
        await tx.itemMaster.update({
          where: { id: sl.itemMasterId },
          data: { stockQty: { decrement: sl.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: input.tenantId,
            voucherId: voucher.id,
            itemMasterId: sl.itemMasterId,
            itemType: "ACCESSORY",
            qtyDelta: -sl.quantity,
            unitCostPaise: sl.costPaise / BigInt(sl.quantity),
            totalCostPaise: sl.costPaise,
          },
        });
      }
    }

    if (input.exchange && exchangeVal > 0n) {
      const exUnit = preservedExchangePhoneId
        ? await tx.phoneUnit.findUniqueOrThrow({ where: { id: preservedExchangePhoneId } })
        : await tx.phoneUnit.create({
            data: {
              tenantId: input.tenantId,
              imei: input.exchange.imei.trim(),
              imei2: input.exchange.imei2?.trim() || null,
              color: input.exchange.color?.trim() || null,
              itemMasterId: input.exchange.itemMasterId,
              itemType: "USED_PHONE",
              status: "IN_STOCK",
              purchaseCostPaise: exchangeVal,
              purchaseVoucherId: voucher.id,
              conditionNotes:
                input.exchange.conditionNotes?.trim() || "Exchange trade-in",
            },
          });
      await tx.exchangeTradeIn.create({
        data: {
          tenantId: input.tenantId,
          voucherId: voucher.id,
          phoneUnitId: exUnit.id,
          imei: exUnit.imei,
          itemMasterId: input.exchange.itemMasterId,
          valuationPaise: exchangeVal,
        },
      });
      await tx.stockMovement.create({
        data: {
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: input.exchange.itemMasterId,
          phoneUnitId: exUnit.id,
          itemType: "USED_PHONE",
          qtyDelta: 1,
          unitCostPaise: exchangeVal,
          totalCostPaise: exchangeVal,
        },
      });
    }

    if (input.emi && emiVal > 0n) {
      await tx.emiRecord.create({
        data: {
          tenantId: input.tenantId,
          saleVoucherId: voucher.id,
          financeCompanyId: input.emi.financeCompanyId,
          principalPaise: emiVal,
        },
      });
    }

    if (customer && cashBankSum > 0n) {
      const receiptLines: LedgerLineInput[] = [];
      for (const p of input.cashBankPayments ?? []) {
        if (p.amountPaise > 0n) {
          receiptLines.push({
            accountId: p.accountId,
            debitPaise: p.amountPaise,
            creditPaise: 0n,
          });
        }
      }
      receiptLines.push({
        accountId: customer.accountId,
        partyId: customer.id,
        debitPaise: 0n,
        creditPaise: cashBankSum,
      });
      await postVoucher(
        {
          tenantId: input.tenantId,
          voucherType: "RECEIPT",
          voucherDate: input.voucherDate,
          partyId: customer.id,
          referenceNo: input.referenceNo,
          narration: `Counter receipt against ${voucher.voucherNumber}`,
          lines: receiptLines,
          allocations: [
            {
              targetVoucherId: voucher.id,
              partyId: customer.id,
              allocationType: "AGAINST_BILL",
              amountPaise: cashBankSum,
            },
          ],
        },
        tx
      );
    }

    return voucher;
  }, { maxWait: 10_000, timeout: 30_000 });
}

export async function postSalesCreditNote(
  input: CreditNoteInput,
  client: PrismaClient = prisma
) {
  return client.$transaction(async (tx) => {
    const orig = await tx.voucher.findUnique({
      where: { id: input.originalSaleVoucherId },
      include: {
        ledgerEntries: true,
        saleLines: true,
        soldPhones: true,
        emiRecord: true,
      },
    });
    if (!orig || orig.tenantId !== input.tenantId || orig.voucherType !== "SALES") {
      throw new Error("Original SALES voucher not found.");
    }

    let lines: LedgerLineInput[];
    if (input.refundMode === "REVERSAL_SPLIT") {
      // Exact mirror reversal of all original debit/credit legs
      lines = orig.ledgerEntries.map((le) => ({
        accountId: le.accountId,
        partyId: le.partyId,
        debitPaise: le.creditPaise,
        creditPaise: le.debitPaise,
      }));
    } else {
      // Reverse all credit legs (Sales + Output GST) as debits, and credit Cash/Bank or Customer
      const creditLegs = orig.ledgerEntries.filter((le) => le.creditPaise > 0n);
      const debitReversals: LedgerLineInput[] = creditLegs.map((le) => ({
        accountId: le.accountId,
        partyId: le.partyId,
        debitPaise: le.creditPaise,
        creditPaise: 0n,
      }));
      if (input.refundMode === "CASH_BANK") {
        if (!input.cashBankAccountId) {
          throw new Error("cashBankAccountId is required for cash/bank refund.");
        }
        lines = [
          ...debitReversals,
          {
            accountId: input.cashBankAccountId,
            debitPaise: 0n,
            creditPaise: orig.totalPaise,
          },
        ];
      } else {
        if (!orig.partyId) {
          throw new Error("Original sale has no party for customer credit.");
        }
        const party = await tx.party.findUniqueOrThrow({ where: { id: orig.partyId } });
        lines = [
          ...debitReversals,
          {
            accountId: party.accountId,
            partyId: party.id,
            debitPaise: 0n,
            creditPaise: orig.totalPaise,
          },
        ];
      }
    }

    const cn = await postVoucher(
      {
        tenantId: input.tenantId,
        voucherType: "CREDIT_NOTE",
        voucherDate: input.voucherDate,
        partyId: orig.partyId,
        referenceNo: orig.voucherNumber,
        narration:
          input.narration ?? `Sales return against ${orig.voucherNumber}`,
        lines,
      },
      tx
    );

    // Restore sold IMEIs -> RETURNED_BY_CUSTOMER
    for (const unit of orig.soldPhones) {
      await tx.phoneUnit.update({
        where: { id: unit.id },
        data: { status: "RETURNED_BY_CUSTOMER" },
      });
      await tx.stockMovement.create({
        data: {
          tenantId: input.tenantId,
          voucherId: cn.id,
          itemMasterId: unit.itemMasterId,
          phoneUnitId: unit.id,
          itemType: unit.itemType,
          qtyDelta: 1,
          unitCostPaise: unit.purchaseCostPaise + unit.refurbCostPaise,
          totalCostPaise: unit.purchaseCostPaise + unit.refurbCostPaise,
        },
      });
    }

    // Restore accessory quantities
    for (const sl of orig.saleLines) {
      if (sl.itemType === "ACCESSORY") {
        await tx.itemMaster.update({
          where: { id: sl.itemMasterId },
          data: { stockQty: { increment: sl.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: input.tenantId,
            voucherId: cn.id,
            itemMasterId: sl.itemMasterId,
            itemType: "ACCESSORY",
            qtyDelta: sl.quantity,
            unitCostPaise: sl.costPaise / BigInt(sl.quantity),
            totalCostPaise: sl.costPaise,
          },
        });
      }
    }

    // If EMI record existed and was reversed in full, mark settled
    if (orig.emiRecord && input.refundMode === "REVERSAL_SPLIT") {
      await tx.emiRecord.update({
        where: { id: orig.emiRecord.id },
        data: {
          isSettled: true,
          settlementVoucherId: cn.id,
          settledAt: input.voucherDate,
        },
      });
    }

    return cn;
  });
}

export async function settleEmiReceivable(
  input: EmiSettlementInput,
  client: PrismaClient = prisma
) {
  return client.$transaction(async (tx) => {
    const emi = await tx.emiRecord.findUnique({
      where: { id: input.emiRecordId },
      include: { financeCompany: true, saleVoucher: true },
    });
    if (!emi || emi.tenantId !== input.tenantId) throw new Error("EMI record not found.");
    if (emi.isSettled) throw new Error("EMI record is already settled.");
    if (input.receivedPaise <= 0n || input.receivedPaise > emi.principalPaise) {
      throw new Error(
        `Received amount must be between 0 and ${emi.principalPaise} paise.`
      );
    }

    const chargesPaise = emi.principalPaise - input.receivedPaise;
    const financeRecvAcc = await getAccountByCode(tx, input.tenantId, "1102");
    const emiChargesAcc = await getAccountByCode(tx, input.tenantId, "5101");

    const lines: LedgerLineInput[] = [
      {
        accountId: input.bankAccountId,
        debitPaise: input.receivedPaise,
        creditPaise: 0n,
      },
      ...(chargesPaise > 0n
        ? [
            {
              accountId: emiChargesAcc.id,
              debitPaise: chargesPaise,
              creditPaise: 0n,
            },
          ]
        : []),
      {
        accountId: financeRecvAcc.id,
        partyId: emi.financeCompanyId,
        debitPaise: 0n,
        creditPaise: emi.principalPaise,
      },
    ];

    const voucher = await postVoucher(
      {
        tenantId: input.tenantId,
        voucherType: "RECEIPT",
        voucherDate: input.voucherDate,
        partyId: emi.financeCompanyId,
        referenceNo: input.referenceNo ?? emi.saleVoucher.voucherNumber,
        narration:
          input.narration ??
          `EMI settlement from ${emi.financeCompany.name} against ${emi.saleVoucher.voucherNumber}`,
        lines,
        allocations: [
          {
            targetVoucherId: emi.saleVoucherId,
            partyId: emi.financeCompanyId,
            allocationType: "AGAINST_BILL",
            amountPaise: emi.principalPaise,
          },
        ],
      },
      tx
    );

    await tx.emiRecord.update({
      where: { id: emi.id },
      data: {
        isSettled: true,
        settlementVoucherId: voucher.id,
        receivedPaise: input.receivedPaise,
        chargesPaise,
        settledAt: input.voucherDate,
      },
    });

    return voucher;
  });
}
