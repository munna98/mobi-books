import { ImeiStatus, ItemType, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { postVoucher, validateVoucherLines, LedgerLineInput } from "./voucher-engine";
import { resolveItemTaxFromData, splitNormalGst } from "./shop-config";
import { getTenantConfig } from "./tenant";
import { getFinancialYear } from "./money";

export interface SupplierPurchaseLineInput {
  itemMasterId: string;
  quantity: number;
  unitPricePaise: bigint; // Taxable base per unit
  salePricePaise?: bigint;
  imei?: string;
  imei2?: string;
  color?: string;
}

export interface SupplierPurchaseInput {
  tenantId: string;
  voucherDate: Date;
  supplierId: string;
  paymentMode: "CREDIT" | "CASH_BANK";
  cashBankAccountId?: string;
  referenceNo?: string;
  narration?: string;
  lines: SupplierPurchaseLineInput[];
}

export interface WalkInUsedPhoneLine {
  itemMasterId: string;
  imei: string;
  imei2?: string;
  color?: string;
  purchaseCostPaise: bigint;
  salePricePaise?: bigint;
  conditionNotes?: string;
}

export interface WalkInUsedPhoneInput {
  tenantId: string;
  voucherDate: Date;
  // Single-phone fields (optional if `phones` array is provided)
  itemMasterId?: string;
  imei?: string;
  imei2?: string;
  color?: string;
  purchaseCostPaise?: bigint;
  salePricePaise?: bigint;
  conditionNotes?: string;
  // Bulk lot field
  phones?: WalkInUsedPhoneLine[];
  paymentAccountId: string; // Cash or Bank
  sellerName: string;
  sellerPhone: string;
  idProofType: string;
  idProofNumber: string;
  sellerAddress?: string;
  declarationSigned: boolean;
  narration?: string;
}

export interface DebitNoteLineInput {
  itemMasterId: string;
  quantity: number;
  unitPricePaise: bigint;
  gstRateBps: number;
  imei?: string;
}

export interface DebitNoteInput {
  tenantId: string;
  voucherDate: Date;
  supplierId: string;
  settlementMode: "PARTY" | "CASH_BANK";
  cashBankAccountId?: string;
  targetPurchaseVoucherId?: string;
  referenceNo?: string;
  narration?: string;
  lines: DebitNoteLineInput[];
}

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

async function getAccountsByCodes(
  tx: Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0],
  tenantId: string,
  codes: string[]
) {
  const accounts = await tx.ledgerAccount.findMany({
    where: { tenantId, code: { in: codes } },
  });
  const map = new Map(accounts.map((a) => [a.code, a]));
  for (const code of codes) {
    if (!map.has(code)) {
      throw new Error(`System account ${code} not found.`);
    }
  }
  return map;
}

export async function postSupplierPurchase(
  input: SupplierPurchaseInput,
  client: PrismaClient = prisma
) {
  if (!input.lines || input.lines.length === 0) {
    throw new Error("Purchase must have at least one line.");
  }

  return client.$transaction(async (tx) => {
    const uniqueItemIds = Array.from(new Set(input.lines.map((l) => l.itemMasterId)));

    const [supplier, tenantConfig, accountMap, items] = await Promise.all([
      tx.party.findUnique({ where: { id: input.supplierId } }),
      getTenantConfig(input.tenantId, tx as unknown as PrismaClient),
      getAccountsByCodes(tx, input.tenantId, [
        "1201",
        "1202",
        "1203",
        "1301",
        "1302",
        "1303",
      ]),
      tx.itemMaster.findMany({
        where: { id: { in: uniqueItemIds }, tenantId: input.tenantId },
        include: { taxSlab: true },
      }),
    ]);

    if (!supplier || supplier.tenantId !== input.tenantId) {
      throw new Error("Supplier not found.");
    }

    const isInterState = supplier.stateCode !== tenantConfig.stateCode;
    const newPhoneStockAcc = accountMap.get("1201")!;
    const usedPhoneStockAcc = accountMap.get("1202")!;
    const accessoryStockAcc = accountMap.get("1203")!;
    const inputCgstAcc = accountMap.get("1301")!;
    const inputSgstAcc = accountMap.get("1302")!;
    const inputIgstAcc = accountMap.get("1303")!;
    const itemMap = new Map(items.map((item) => [item.id, item]));

    let newPhoneTotal = 0n;
    let usedPhoneTotal = 0n;
    let accessoryTotal = 0n;
    let totalCgst = 0n;
    let totalSgst = 0n;
    let totalIgst = 0n;

    const preparedLines: Array<{
      itemMasterId: string;
      itemType: ItemType;
      description: string;
      quantity: number;
      unitPricePaise: bigint;
      salePricePaise: bigint | null;
      taxablePaise: bigint;
      taxSlabId: string | null;
      gstRateBps: number;
      cgstPaise: bigint;
      sgstPaise: bigint;
      igstPaise: bigint;
      totalPaise: bigint;
      imei?: string;
      imei2?: string;
      color?: string;
    }> = [];

    for (const line of input.lines) {
      const item = itemMap.get(line.itemMasterId);
      if (!item) {
        throw new Error(`Item ${line.itemMasterId} not found.`);
      }
      if (
        item.itemType !== "NEW_PHONE" &&
        item.itemType !== "USED_PHONE" &&
        item.itemType !== "ACCESSORY"
      ) {
        throw new Error(
          `Supplier purchase only supports NEW_PHONE, USED_PHONE, or ACCESSORY (got ${item.itemType}).`
        );
      }
      if (line.unitPricePaise <= 0n) {
        throw new Error("Unit price must be greater than zero.");
      }
      if (line.salePricePaise !== undefined && line.salePricePaise <= 0n) {
        throw new Error("Sales rate must be greater than zero.");
      }
      if (item.itemType === "NEW_PHONE" || item.itemType === "USED_PHONE") {
        if (!line.imei || !line.imei.trim()) {
          throw new Error(`IMEI is required for phone "${item.name}".`);
        }
        if (line.quantity !== 1) {
          throw new Error("Phone lines must have quantity = 1 per IMEI.");
        }
      } else if (line.quantity <= 0) {
        throw new Error("Quantity must be greater than zero.");
      }

      const taxablePaise = line.unitPricePaise * BigInt(line.quantity);
      const resolvedTax = resolveItemTaxFromData(item);
      // Used phones and non-GST (unregistered) tenants never claim Input GST credit
      const effectiveGstBps =
        !tenantConfig.isGstRegistered ||
        item.itemType === "USED_PHONE" ||
        resolvedTax.scheme === "EXEMPT"
          ? 0
          : resolvedTax.rateBps;
      const gst = splitNormalGst(taxablePaise, effectiveGstBps, isInterState);
      const lineTotal = taxablePaise + gst.totalGstPaise;

      if (item.itemType === "NEW_PHONE") {
        newPhoneTotal += taxablePaise;
      } else if (item.itemType === "USED_PHONE") {
        usedPhoneTotal += taxablePaise;
      } else {
        accessoryTotal += taxablePaise;
      }
      totalCgst += gst.cgstPaise;
      totalSgst += gst.sgstPaise;
      totalIgst += gst.igstPaise;

      preparedLines.push({
        itemMasterId: item.id,
        itemType: item.itemType,
        description: item.name,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        salePricePaise: line.salePricePaise ?? null,
        taxablePaise,
        taxSlabId: !tenantConfig.isGstRegistered
          ? null
          : item.itemType === "USED_PHONE"
            ? (item.taxSlab?.id ?? null)
            : resolvedTax.taxSlabId,
        gstRateBps: effectiveGstBps,
        cgstPaise: gst.cgstPaise,
        sgstPaise: gst.sgstPaise,
        igstPaise: gst.igstPaise,
        totalPaise: lineTotal,
        imei: line.imei?.trim(),
        imei2: line.imei2?.trim(),
        color: line.color?.trim(),
      });
    }

    const grandTotal =
      newPhoneTotal + usedPhoneTotal + accessoryTotal + totalCgst + totalSgst + totalIgst;

    const ledgerLines: LedgerLineInput[] = [];
    if (newPhoneTotal > 0n) {
      ledgerLines.push({
        accountId: newPhoneStockAcc.id,
        debitPaise: newPhoneTotal,
        creditPaise: 0n,
      });
    }
    if (usedPhoneTotal > 0n) {
      ledgerLines.push({
        accountId: usedPhoneStockAcc.id,
        debitPaise: usedPhoneTotal,
        creditPaise: 0n,
      });
    }
    if (accessoryTotal > 0n) {
      ledgerLines.push({
        accountId: accessoryStockAcc.id,
        debitPaise: accessoryTotal,
        creditPaise: 0n,
      });
    }
    if (totalCgst > 0n) {
      ledgerLines.push({
        accountId: inputCgstAcc.id,
        debitPaise: totalCgst,
        creditPaise: 0n,
      });
    }
    if (totalSgst > 0n) {
      ledgerLines.push({
        accountId: inputSgstAcc.id,
        debitPaise: totalSgst,
        creditPaise: 0n,
      });
    }
    if (totalIgst > 0n) {
      ledgerLines.push({
        accountId: inputIgstAcc.id,
        debitPaise: totalIgst,
        creditPaise: 0n,
      });
    }

    if (input.paymentMode !== "CREDIT" && !input.cashBankAccountId) {
      throw new Error("Cash/Bank account is required for cash purchase.");
    }

    ledgerLines.push({
      accountId: supplier.accountId,
      partyId: supplier.id,
      debitPaise: 0n,
      creditPaise: grandTotal,
    });

    const voucher = await postVoucher(
      {
        tenantId: input.tenantId,
        voucherType: "PURCHASE",
        voucherDate: input.voucherDate,
        partyId: supplier.id,
        referenceNo: input.referenceNo,
        narration: input.narration ?? `Purchase from ${supplier.name}`,
        lines: ledgerLines,
      },
      tx
    );

    await tx.purchaseLine.createMany({
      data: preparedLines.map((pl) => ({
        tenantId: input.tenantId,
        voucherId: voucher.id,
        itemMasterId: pl.itemMasterId,
        itemType: pl.itemType,
        description: pl.description,
        quantity: pl.quantity,
        unitPricePaise: pl.unitPricePaise,
        salePricePaise: pl.salePricePaise,
        taxablePaise: pl.taxablePaise,
        taxSlabId: pl.taxSlabId,
        gstRateBps: pl.gstRateBps,
        cgstPaise: pl.cgstPaise,
        sgstPaise: pl.sgstPaise,
        igstPaise: pl.igstPaise,
        totalPaise: pl.totalPaise,
        imei: pl.imei ?? null,
      })),
    });

    const phoneLines = preparedLines.filter(
      (pl) => (pl.itemType === "NEW_PHONE" || pl.itemType === "USED_PHONE") && pl.imei
    );
    const accessoryLines = preparedLines.filter(
      (pl) => !((pl.itemType === "NEW_PHONE" || pl.itemType === "USED_PHONE") && pl.imei)
    );

    const stockMovements: Array<{
      tenantId: string;
      voucherId: string;
      itemMasterId: string;
      phoneUnitId?: string;
      itemType: ItemType;
      qtyDelta: number;
      unitCostPaise: bigint;
      totalCostPaise: bigint;
    }> = [];

    if (phoneLines.length > 0) {
      const createdUnits = await tx.phoneUnit.createManyAndReturn({
        data: phoneLines.map((pl) => ({
          tenantId: input.tenantId,
          imei: pl.imei!,
          imei2: pl.imei2 ?? null,
          color: pl.color || null,
          itemMasterId: pl.itemMasterId,
          itemType: pl.itemType,
          status: "IN_STOCK",
          purchaseCostPaise: pl.unitPricePaise,
          salePricePaise: pl.salePricePaise,
          purchaseVoucherId: voucher.id,
        })),
      });

      const newPhoneDefaultSaleUpdates = new Map<string, bigint>();
      for (let i = 0; i < phoneLines.length; i++) {
        const pl = phoneLines[i];
        const unit = createdUnits[i];
        if (pl.itemType === "NEW_PHONE" && pl.salePricePaise !== null) {
          newPhoneDefaultSaleUpdates.set(pl.itemMasterId, pl.salePricePaise);
        }
        stockMovements.push({
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: pl.itemMasterId,
          phoneUnitId: unit.id,
          itemType: pl.itemType,
          qtyDelta: 1,
          unitCostPaise: pl.unitPricePaise,
          totalCostPaise: pl.taxablePaise,
        });
      }

      if (newPhoneDefaultSaleUpdates.size > 0) {
        await Promise.all(
          Array.from(newPhoneDefaultSaleUpdates.entries()).map(([itemId, salePaise]) =>
            tx.itemMaster.update({
              where: { id: itemId },
              data: { defaultSalePaise: salePaise },
            })
          )
        );
      }
    }

    if (accessoryLines.length > 0) {
      const accessoryUpdates = new Map<
        string,
        { stockQty: number; addedQty: number; avgCostPaise: bigint; defaultSalePaise?: bigint }
      >();

      for (const pl of accessoryLines) {
        const prevUpd = accessoryUpdates.get(pl.itemMasterId);
        const base = prevUpd ?? {
          stockQty: itemMap.get(pl.itemMasterId)!.stockQty,
          addedQty: 0,
          avgCostPaise: itemMap.get(pl.itemMasterId)!.avgCostPaise,
        };
        const oldVal = BigInt(base.stockQty) * base.avgCostPaise;
        const newQty = base.stockQty + pl.quantity;
        const newAvg = newQty > 0 ? (oldVal + pl.taxablePaise) / BigInt(newQty) : 0n;
        accessoryUpdates.set(pl.itemMasterId, {
          stockQty: newQty,
          addedQty: base.addedQty + pl.quantity,
          avgCostPaise: newAvg,
          defaultSalePaise:
            pl.salePricePaise !== null ? pl.salePricePaise : prevUpd?.defaultSalePaise,
        });

        stockMovements.push({
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: pl.itemMasterId,
          itemType: "ACCESSORY",
          qtyDelta: pl.quantity,
          unitCostPaise: pl.unitPricePaise,
          totalCostPaise: pl.taxablePaise,
        });
      }

      await Promise.all(
        Array.from(accessoryUpdates.entries()).map(([itemId, upd]) =>
          tx.itemMaster.update({
            where: { id: itemId },
            data: {
              stockQty: { increment: upd.addedQty },
              avgCostPaise: upd.avgCostPaise,
              ...(upd.defaultSalePaise !== undefined
                ? { defaultSalePaise: upd.defaultSalePaise }
                : {}),
            },
          })
        )
      );
    }

    if (stockMovements.length > 0) {
      await tx.stockMovement.createMany({ data: stockMovements });
    }

    // Auto-post counter PAYMENT against this purchase when paid by Cash/Bank at counter
    if (input.paymentMode !== "CREDIT" && input.cashBankAccountId) {
      await postVoucher(
        {
          tenantId: input.tenantId,
          voucherType: "PAYMENT",
          voucherDate: input.voucherDate,
          partyId: supplier.id,
          referenceNo: input.referenceNo,
          narration: `Counter payment against ${voucher.voucherNumber}`,
          lines: [
            {
              accountId: supplier.accountId,
              partyId: supplier.id,
              debitPaise: grandTotal,
              creditPaise: 0n,
            },
            {
              accountId: input.cashBankAccountId,
              debitPaise: 0n,
              creditPaise: grandTotal,
            },
          ],
          allocations: [
            {
              targetVoucherId: voucher.id,
              partyId: supplier.id,
              allocationType: "AGAINST_BILL",
              amountPaise: grandTotal,
            },
          ],
        },
        tx
      );
    }

    return voucher;
  }, { maxWait: 10_000, timeout: 30_000 });
}

export async function postWalkInUsedPhonePurchase(
  input: WalkInUsedPhoneInput,
  client: PrismaClient = prisma
) {
  if (!input.declarationSigned) {
    throw new Error("Walk-in seller declaration must be signed.");
  }
  if (!input.sellerName.trim() || !input.sellerPhone.trim()) {
    throw new Error("Seller name and phone are required.");
  }
  if (!input.idProofType.trim() || !input.idProofNumber.trim()) {
    throw new Error("Seller ID proof type and number are required.");
  }

  const phones: WalkInUsedPhoneLine[] =
    input.phones && input.phones.length > 0
      ? input.phones
      : input.itemMasterId && input.imei && input.purchaseCostPaise
      ? [
          {
            itemMasterId: input.itemMasterId,
            imei: input.imei,
            imei2: input.imei2,
            color: input.color,
            purchaseCostPaise: input.purchaseCostPaise,
            salePricePaise: input.salePricePaise,
            conditionNotes: input.conditionNotes,
          },
        ]
      : [];

  if (phones.length === 0) {
    throw new Error("At least one used phone (with IMEI and cost) is required.");
  }

  let totalCostPaise = 0n;
  for (const p of phones) {
    if (!p.imei.trim()) throw new Error("IMEI is required for every used phone.");
    if (p.purchaseCostPaise <= 0n) {
      throw new Error("Purchase cost must be greater than zero for every phone.");
    }
    if (p.salePricePaise !== undefined && p.salePricePaise <= 0n) {
      throw new Error("Sales rate must be greater than zero for every phone.");
    }
    totalCostPaise += p.purchaseCostPaise;
  }

  return client.$transaction(async (tx) => {
    const uniqueItemIds = Array.from(new Set(phones.map((p) => p.itemMasterId)));
    const [usedStockAcc, items] = await Promise.all([
      getAccountByCode(tx, input.tenantId, "1202"),
      tx.itemMaster.findMany({
        where: { id: { in: uniqueItemIds }, tenantId: input.tenantId },
      }),
    ]);

    const itemMap = new Map<string, { id: string; name: string }>();
    for (const item of items) {
      if (item.itemType !== "USED_PHONE") {
        throw new Error("Selected item must be of type USED_PHONE.");
      }
      itemMap.set(item.id, { id: item.id, name: item.name });
    }
    for (const p of phones) {
      if (!itemMap.has(p.itemMasterId)) {
        throw new Error("Selected item must be of type USED_PHONE.");
      }
    }

    // NO Input GST posted on used phone purchase
    const voucher = await postVoucher(
      {
        tenantId: input.tenantId,
        voucherType: "PURCHASE",
        voucherDate: input.voucherDate,
        narration:
          input.narration ??
          `Used phone purchase (${phones.length} unit${phones.length > 1 ? "s" : ""}) from ${input.sellerName}`,
        lines: [
          {
            accountId: usedStockAcc.id,
            debitPaise: totalCostPaise,
            creditPaise: 0n,
          },
          {
            accountId: input.paymentAccountId,
            debitPaise: 0n,
            creditPaise: totalCostPaise,
          },
        ],
      },
      tx
    );

    await tx.walkInSellerDetail.create({
      data: {
        tenantId: input.tenantId,
        voucherId: voucher.id,
        sellerName: input.sellerName.trim(),
        sellerPhone: input.sellerPhone.trim(),
        idProofType: input.idProofType.trim(),
        idProofNumber: input.idProofNumber.trim(),
        sellerAddress: input.sellerAddress?.trim() || null,
        declarationSigned: true,
      },
    });

    await tx.purchaseLine.createMany({
      data: phones.map((p) => {
        const item = itemMap.get(p.itemMasterId)!;
        const imei = p.imei.trim();
        return {
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: item.id,
          itemType: "USED_PHONE",
          description: item.name,
          quantity: 1,
          unitPricePaise: p.purchaseCostPaise,
          salePricePaise: p.salePricePaise ?? null,
          taxablePaise: p.purchaseCostPaise,
          gstRateBps: 0,
          cgstPaise: 0n,
          sgstPaise: 0n,
          igstPaise: 0n,
          totalPaise: p.purchaseCostPaise,
          imei,
        };
      }),
    });

    const createdUnits = await tx.phoneUnit.createManyAndReturn({
      data: phones.map((p) => ({
        tenantId: input.tenantId,
        imei: p.imei.trim(),
        imei2: p.imei2?.trim() || null,
        color: p.color?.trim() || null,
        itemMasterId: p.itemMasterId,
        itemType: "USED_PHONE",
        status: "IN_STOCK",
        purchaseCostPaise: p.purchaseCostPaise,
        salePricePaise: p.salePricePaise ?? null,
        purchaseVoucherId: voucher.id,
        conditionNotes: p.conditionNotes?.trim() || null,
      })),
    });

    await tx.stockMovement.createMany({
      data: phones.map((p, idx) => ({
        tenantId: input.tenantId,
        voucherId: voucher.id,
        itemMasterId: p.itemMasterId,
        phoneUnitId: createdUnits[idx].id,
        itemType: "USED_PHONE",
        qtyDelta: 1,
        unitCostPaise: p.purchaseCostPaise,
        totalCostPaise: p.purchaseCostPaise,
      })),
    });

    return voucher;
  }, { maxWait: 10_000, timeout: 30_000 });
}

export async function postDebitNote(
  input: DebitNoteInput,
  client: PrismaClient = prisma
) {
  if (!input.lines || input.lines.length === 0) {
    throw new Error("Debit note must have at least one line.");
  }

  return client.$transaction(async (tx) => {
    const supplier = await tx.party.findUnique({
      where: { id: input.supplierId },
    });
    if (!supplier || supplier.tenantId !== input.tenantId) {
      throw new Error("Supplier not found.");
    }

    const tenantConfig = await getTenantConfig(input.tenantId, tx as unknown as PrismaClient);
    const isInterState = supplier.stateCode !== tenantConfig.stateCode;

    const newPhoneStockAcc = await getAccountByCode(tx, input.tenantId, "1201");
    const usedPhoneStockAcc = await getAccountByCode(tx, input.tenantId, "1202");
    const accessoryStockAcc = await getAccountByCode(tx, input.tenantId, "1203");
    const inputCgstAcc = await getAccountByCode(tx, input.tenantId, "1301");
    const inputSgstAcc = await getAccountByCode(tx, input.tenantId, "1302");
    const inputIgstAcc = await getAccountByCode(tx, input.tenantId, "1303");

    let newPhoneTotal = 0n;
    let usedPhoneTotal = 0n;
    let accessoryTotal = 0n;
    let totalCgst = 0n;
    let totalSgst = 0n;
    let totalIgst = 0n;

    const actions: Array<() => Promise<void>> = [];

    for (const line of input.lines) {
      const item = await tx.itemMaster.findUnique({
        where: { id: line.itemMasterId },
        include: { taxSlab: true },
      });
      if (!item || item.tenantId !== input.tenantId) throw new Error("Item not found.");

      const taxablePaise = line.unitPricePaise * BigInt(line.quantity);
      const effectiveGstBps = tenantConfig.isGstRegistered ? line.gstRateBps : 0;
      const gst = splitNormalGst(taxablePaise, effectiveGstBps, isInterState);

      if (item.itemType === "NEW_PHONE") {
        if (!line.imei) throw new Error("IMEI is required to return a phone.");
        const unit = await tx.phoneUnit.findUnique({
          where: {
            tenantId_imei: {
              tenantId: input.tenantId,
              imei: line.imei.trim(),
            },
          },
        });
        if (!unit) throw new Error(`IMEI ${line.imei} not found.`);
        if (unit.status !== "IN_STOCK") {
          throw new Error(`IMEI ${line.imei} is ${unit.status} and cannot be returned.`);
        }
        newPhoneTotal += taxablePaise;
        actions.push(async () => {
          await tx.phoneUnit.update({
            where: { id: unit.id },
            data: { status: "RETURNED_TO_SUPPLIER" },
          });
          await tx.stockMovement.create({
            data: {
              tenantId: input.tenantId,
              voucherId: "__VOUCHER_ID__",
              itemMasterId: item.id,
              phoneUnitId: unit.id,
              itemType: "NEW_PHONE",
              qtyDelta: -1,
              unitCostPaise: line.unitPricePaise,
              totalCostPaise: taxablePaise,
            },
          });
        });
      } else if (item.itemType === "ACCESSORY") {
        if (item.stockQty < line.quantity) {
          throw new Error(`Insufficient stock for "${item.name}".`);
        }
        accessoryTotal += taxablePaise;
        actions.push(async () => {
          await tx.itemMaster.update({
            where: { id: item.id },
            data: { stockQty: { decrement: line.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              tenantId: input.tenantId,
              voucherId: "__VOUCHER_ID__",
              itemMasterId: item.id,
              itemType: "ACCESSORY",
              qtyDelta: -line.quantity,
              unitCostPaise: line.unitPricePaise,
              totalCostPaise: taxablePaise,
            },
          });
        });
      } else {
        throw new Error(`Cannot return ${item.itemType} on a supplier debit note.`);
      }

      totalCgst += gst.cgstPaise;
      totalSgst += gst.sgstPaise;
      totalIgst += gst.igstPaise;
    }

    const grandTotal =
      newPhoneTotal + accessoryTotal + totalCgst + totalSgst + totalIgst;

    const ledgerLines: LedgerLineInput[] = [];
    if (input.settlementMode === "PARTY") {
      ledgerLines.push({
        accountId: supplier.accountId,
        partyId: supplier.id,
        debitPaise: grandTotal,
        creditPaise: 0n,
      });
    } else {
      if (!input.cashBankAccountId) {
        throw new Error("Cash/Bank account is required for cash refund.");
      }
      ledgerLines.push({
        accountId: input.cashBankAccountId,
        debitPaise: grandTotal,
        creditPaise: 0n,
      });
    }

    if (newPhoneTotal > 0n) {
      ledgerLines.push({
        accountId: newPhoneStockAcc.id,
        debitPaise: 0n,
        creditPaise: newPhoneTotal,
      });
    }
    if (accessoryTotal > 0n) {
      ledgerLines.push({
        accountId: accessoryStockAcc.id,
        debitPaise: 0n,
        creditPaise: accessoryTotal,
      });
    }
    if (totalCgst > 0n) {
      ledgerLines.push({
        accountId: inputCgstAcc.id,
        debitPaise: 0n,
        creditPaise: totalCgst,
      });
    }
    if (totalSgst > 0n) {
      ledgerLines.push({
        accountId: inputSgstAcc.id,
        debitPaise: 0n,
        creditPaise: totalSgst,
      });
    }
    if (totalIgst > 0n) {
      ledgerLines.push({
        accountId: inputIgstAcc.id,
        debitPaise: 0n,
        creditPaise: totalIgst,
      });
    }

    const voucher = await postVoucher(
      {
        tenantId: input.tenantId,
        voucherType: "DEBIT_NOTE",
        voucherDate: input.voucherDate,
        partyId: supplier.id,
        referenceNo: input.referenceNo,
        narration: input.narration ?? `Purchase return to ${supplier.name}`,
        lines: ledgerLines,
        allocations:
          input.settlementMode === "PARTY" && input.targetPurchaseVoucherId
            ? [
                {
                  targetVoucherId: input.targetPurchaseVoucherId,
                  partyId: supplier.id,
                  allocationType: "AGAINST_BILL",
                  amountPaise: grandTotal,
                },
              ]
            : undefined,
      },
      tx
    );

    // Execute stock updates and movements with real voucher.id
    for (const line of input.lines) {
      const item = await tx.itemMaster.findUniqueOrThrow({
        where: { id: line.itemMasterId },
      });
      const taxablePaise = line.unitPricePaise * BigInt(line.quantity);
      if (item.itemType === "NEW_PHONE" && line.imei) {
        const unit = await tx.phoneUnit.findUniqueOrThrow({
          where: {
            tenantId_imei: {
              tenantId: input.tenantId,
              imei: line.imei.trim(),
            },
          },
        });
        await tx.phoneUnit.update({
          where: { id: unit.id },
          data: { status: "RETURNED_TO_SUPPLIER" },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: input.tenantId,
            voucherId: voucher.id,
            itemMasterId: item.id,
            phoneUnitId: unit.id,
            itemType: "NEW_PHONE",
            qtyDelta: -1,
            unitCostPaise: line.unitPricePaise,
            totalCostPaise: taxablePaise,
          },
        });
      } else if (item.itemType === "ACCESSORY") {
        await tx.itemMaster.update({
          where: { id: item.id },
          data: { stockQty: { decrement: line.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: input.tenantId,
            voucherId: voucher.id,
            itemMasterId: item.id,
            itemType: "ACCESSORY",
            qtyDelta: -line.quantity,
            unitCostPaise: line.unitPricePaise,
            totalCostPaise: taxablePaise,
          },
        });
      }
    }

    void actions;
    return voucher;
  }, { maxWait: 10_000, timeout: 30_000 });
}

async function reversePurchaseVoucherForEdit(
  tx: Prisma.TransactionClient,
  tenantId: string,
  voucherIdOrNumber: string,
  newPhonesByImei: Map<string, { itemMasterId: string; unitPricePaise: bigint }>,
  newAccessoryQtyByItem: Map<string, number>,
  newPartyId: string | null,
  newGrandTotal: bigint,
  isCreditPayment = true
) {
  const key = decodeURIComponent(voucherIdOrNumber).trim();
  const existing = await tx.voucher.findFirst({
    where: {
      tenantId,
      voucherType: "PURCHASE",
      OR: [{ id: key }, { voucherNumber: { equals: key, mode: "insensitive" } }],
    },
    include: {
      purchaseLines: true,
      purchasedPhones: { include: { refurbEntries: { select: { id: true } } } },
      allocationsReceived: {
        include: {
          sourceVoucher: { select: { id: true, narration: true } },
        },
      },
    },
  });

  if (!existing) {
    throw new Error("Purchase voucher not found.");
  }
  if (existing.taxPostedAt) {
    throw new Error("This voucher has already been posted for tax and cannot be edited.");
  }

  const counterNarration = `Counter payment against ${existing.voucherNumber}`;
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
    if (newPartyId !== existing.partyId) {
      throw new Error(
        "Cannot change supplier because payments are already allocated against this purchase."
      );
    }
    if (!isCreditPayment) {
      throw new Error(
        "Cannot switch to Cash/Bank payment because payments are already allocated against this purchase."
      );
    }
    const allocatedSum = manualAllocations.reduce(
      (s, a) => s + a.amountPaise,
      0n
    );
    if (newGrandTotal < allocatedSum) {
      throw new Error(
        "New purchase total cannot be less than existing bill allocations."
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

  const preservedPhones = new Map<string, { id: string; status: ImeiStatus }>(); // imei -> { id, status }
  for (const pu of existing.purchasedPhones) {
    const isLocked = pu.status !== "IN_STOCK" || pu.refurbEntries.length > 0;
    if (isLocked) {
      const nextLine = newPhonesByImei.get(pu.imei);
      if (!nextLine) {
        throw new Error(
          `IMEI ${pu.imei} is ${pu.status} (or has refurb entries) and cannot be removed.`
        );
      }
      if (
        nextLine.itemMasterId !== pu.itemMasterId ||
        nextLine.unitPricePaise !== pu.purchaseCostPaise
      ) {
        throw new Error(
          `IMEI ${pu.imei} is ${pu.status}; its model and purchase cost cannot be changed.`
        );
      }
      preservedPhones.set(pu.imei, { id: pu.id, status: pu.status });
    }
  }

  for (const oldLine of existing.purchaseLines) {
    if (oldLine.itemType === "ACCESSORY") {
      const current = await tx.itemMaster.findUniqueOrThrow({
        where: { id: oldLine.itemMasterId },
      });
      const oldVal = BigInt(current.stockQty) * current.avgCostPaise;
      const revertedQty = current.stockQty - oldLine.quantity;
      const newQtyForItem = newAccessoryQtyByItem.get(oldLine.itemMasterId) ?? 0;
      if (revertedQty + newQtyForItem < 0) {
        throw new Error(
          `Cannot reduce "${oldLine.description}" below quantity already sold.`
        );
      }
      const revertedAvg =
        revertedQty > 0
          ? oldVal > oldLine.taxablePaise
            ? (oldVal - oldLine.taxablePaise) / BigInt(revertedQty)
            : 0n
          : 0n;
      await tx.itemMaster.update({
        where: { id: oldLine.itemMasterId },
        data: { stockQty: revertedQty, avgCostPaise: revertedAvg },
      });
    }
  }

  await tx.stockMovement.deleteMany({ where: { voucherId: existing.id } });
  await tx.purchaseLine.deleteMany({ where: { voucherId: existing.id } });
  await tx.ledgerEntry.deleteMany({ where: { voucherId: existing.id } });
  await tx.walkInSellerDetail.deleteMany({ where: { voucherId: existing.id } });

  const preservedIds = Array.from(preservedPhones.values()).map((p) => p.id);
  await tx.phoneUnit.deleteMany({
    where: {
      purchaseVoucherId: existing.id,
      ...(preservedIds.length > 0 ? { id: { notIn: preservedIds } } : {}),
    },
  });

  return { existing, preservedPhones };
}

export async function updateSupplierPurchase(
  voucherIdOrNumber: string,
  input: SupplierPurchaseInput,
  client: PrismaClient = prisma
) {
  if (!input.lines || input.lines.length === 0) {
    throw new Error("Purchase must have at least one line.");
  }

  return client.$transaction(async (tx) => {
    const supplier = await tx.party.findUnique({ where: { id: input.supplierId } });
    if (!supplier || supplier.tenantId !== input.tenantId) {
      throw new Error("Supplier not found.");
    }

    const tenantConfig = await getTenantConfig(input.tenantId, tx as unknown as PrismaClient);
    const isInterState = supplier.stateCode !== tenantConfig.stateCode;

    const newPhoneStockAcc = await getAccountByCode(tx, input.tenantId, "1201");
    const usedPhoneStockAcc = await getAccountByCode(tx, input.tenantId, "1202");
    const accessoryStockAcc = await getAccountByCode(tx, input.tenantId, "1203");
    const inputCgstAcc = await getAccountByCode(tx, input.tenantId, "1301");
    const inputSgstAcc = await getAccountByCode(tx, input.tenantId, "1302");
    const inputIgstAcc = await getAccountByCode(tx, input.tenantId, "1303");

    let newPhoneTotal = 0n;
    let usedPhoneTotal = 0n;
    let accessoryTotal = 0n;
    let totalCgst = 0n;
    let totalSgst = 0n;
    let totalIgst = 0n;

    const newPhonesByImei = new Map<string, { itemMasterId: string; unitPricePaise: bigint }>();
    const newAccessoryQtyByItem = new Map<string, number>();

    const preparedLines: Array<{
      itemMasterId: string;
      itemType: ItemType;
      description: string;
      quantity: number;
      unitPricePaise: bigint;
      salePricePaise: bigint | null;
      taxablePaise: bigint;
      taxSlabId: string | null;
      gstRateBps: number;
      cgstPaise: bigint;
      sgstPaise: bigint;
      igstPaise: bigint;
      totalPaise: bigint;
      imei?: string;
      imei2?: string;
      color?: string;
    }> = [];

    for (const line of input.lines) {
      const item = await tx.itemMaster.findUnique({
        where: { id: line.itemMasterId },
        include: { taxSlab: true },
      });
      if (!item || item.tenantId !== input.tenantId) {
        throw new Error(`Item ${line.itemMasterId} not found.`);
      }
      if (
        item.itemType !== "NEW_PHONE" &&
        item.itemType !== "USED_PHONE" &&
        item.itemType !== "ACCESSORY"
      ) {
        throw new Error(
          `Supplier purchase only supports NEW_PHONE, USED_PHONE, or ACCESSORY (got ${item.itemType}).`
        );
      }
      if (line.unitPricePaise <= 0n) {
        throw new Error("Unit price must be greater than zero.");
      }
      if (line.salePricePaise !== undefined && line.salePricePaise <= 0n) {
        throw new Error("Sales rate must be greater than zero.");
      }
      if (item.itemType === "NEW_PHONE" || item.itemType === "USED_PHONE") {
        if (!line.imei || !line.imei.trim()) {
          throw new Error(`IMEI is required for phone "${item.name}".`);
        }
        if (line.quantity !== 1) {
          throw new Error("Phone lines must have quantity = 1 per IMEI.");
        }
        newPhonesByImei.set(line.imei.trim(), {
          itemMasterId: item.id,
          unitPricePaise: line.unitPricePaise,
        });
      } else {
        if (line.quantity <= 0) throw new Error("Quantity must be greater than zero.");
        newAccessoryQtyByItem.set(
          item.id,
          (newAccessoryQtyByItem.get(item.id) ?? 0) + line.quantity
        );
      }

      const taxablePaise = line.unitPricePaise * BigInt(line.quantity);
      const resolvedTax = resolveItemTaxFromData(item);
      const effectiveGstBps =
        !tenantConfig.isGstRegistered ||
        item.itemType === "USED_PHONE" ||
        resolvedTax.scheme === "EXEMPT"
          ? 0
          : resolvedTax.rateBps;
      const gst = splitNormalGst(taxablePaise, effectiveGstBps, isInterState);
      const lineTotal = taxablePaise + gst.totalGstPaise;

      if (item.itemType === "NEW_PHONE") newPhoneTotal += taxablePaise;
      else if (item.itemType === "USED_PHONE") usedPhoneTotal += taxablePaise;
      else accessoryTotal += taxablePaise;

      totalCgst += gst.cgstPaise;
      totalSgst += gst.sgstPaise;
      totalIgst += gst.igstPaise;

      preparedLines.push({
        itemMasterId: item.id,
        itemType: item.itemType,
        description: item.name,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        salePricePaise: line.salePricePaise ?? null,
        taxablePaise,
        taxSlabId: !tenantConfig.isGstRegistered
          ? null
          : item.itemType === "USED_PHONE"
            ? (item.taxSlab?.id ?? null)
            : resolvedTax.taxSlabId,
        gstRateBps: effectiveGstBps,
        cgstPaise: gst.cgstPaise,
        sgstPaise: gst.sgstPaise,
        igstPaise: gst.igstPaise,
        totalPaise: lineTotal,
        imei: line.imei?.trim(),
        imei2: line.imei2?.trim(),
        color: line.color?.trim(),
      });
    }

    const grandTotal =
      newPhoneTotal + usedPhoneTotal + accessoryTotal + totalCgst + totalSgst + totalIgst;

    const { existing, preservedPhones } = await reversePurchaseVoucherForEdit(
      tx,
      input.tenantId,
      voucherIdOrNumber,
      newPhonesByImei,
      newAccessoryQtyByItem,
      supplier.id,
      grandTotal,
      input.paymentMode === "CREDIT"
    );

    const ledgerLines: LedgerLineInput[] = [];
    if (newPhoneTotal > 0n) {
      ledgerLines.push({ accountId: newPhoneStockAcc.id, debitPaise: newPhoneTotal, creditPaise: 0n });
    }
    if (usedPhoneTotal > 0n) {
      ledgerLines.push({ accountId: usedPhoneStockAcc.id, debitPaise: usedPhoneTotal, creditPaise: 0n });
    }
    if (accessoryTotal > 0n) {
      ledgerLines.push({ accountId: accessoryStockAcc.id, debitPaise: accessoryTotal, creditPaise: 0n });
    }
    if (totalCgst > 0n) {
      ledgerLines.push({ accountId: inputCgstAcc.id, debitPaise: totalCgst, creditPaise: 0n });
    }
    if (totalSgst > 0n) {
      ledgerLines.push({ accountId: inputSgstAcc.id, debitPaise: totalSgst, creditPaise: 0n });
    }
    if (totalIgst > 0n) {
      ledgerLines.push({ accountId: inputIgstAcc.id, debitPaise: totalIgst, creditPaise: 0n });
    }
    if (input.paymentMode !== "CREDIT" && !input.cashBankAccountId) {
      throw new Error("Cash/Bank account is required for cash purchase.");
    }
    ledgerLines.push({
      accountId: supplier.accountId,
      partyId: supplier.id,
      debitPaise: 0n,
      creditPaise: grandTotal,
    });

    const totalPaise = validateVoucherLines(ledgerLines);
    const voucher = await tx.voucher.update({
      where: { id: existing.id },
      data: {
        voucherDate: input.voucherDate,
        financialYear: getFinancialYear(input.voucherDate),
        partyId: supplier.id,
        referenceNo: input.referenceNo?.trim() || null,
        narration: input.narration?.trim() || `Purchase from ${supplier.name}`,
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

    for (const pl of preparedLines) {
      await tx.purchaseLine.create({
        data: {
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: pl.itemMasterId,
          itemType: pl.itemType,
          description: pl.description,
          quantity: pl.quantity,
          unitPricePaise: pl.unitPricePaise,
          salePricePaise: pl.salePricePaise,
          taxablePaise: pl.taxablePaise,
          taxSlabId: pl.taxSlabId,
          gstRateBps: pl.gstRateBps,
          cgstPaise: pl.cgstPaise,
          sgstPaise: pl.sgstPaise,
          igstPaise: pl.igstPaise,
          totalPaise: pl.totalPaise,
          imei: pl.imei ?? null,
        },
      });

      if ((pl.itemType === "NEW_PHONE" || pl.itemType === "USED_PHONE") && pl.imei) {
        const preserved = preservedPhones.get(pl.imei);
        const phoneUnit = preserved
          ? preserved.status === "IN_STOCK"
            ? await tx.phoneUnit.update({
                where: { id: preserved.id },
                data: {
                  imei2: pl.imei2 ?? null,
                  color: pl.color || null,
                  salePricePaise: pl.salePricePaise,
                },
              })
            : await tx.phoneUnit.findUniqueOrThrow({ where: { id: preserved.id } })
          : await tx.phoneUnit.create({
              data: {
                tenantId: input.tenantId,
                imei: pl.imei,
                imei2: pl.imei2 ?? null,
                color: pl.color || null,
                itemMasterId: pl.itemMasterId,
                itemType: pl.itemType,
                status: "IN_STOCK",
                purchaseCostPaise: pl.unitPricePaise,
                salePricePaise: pl.salePricePaise,
                purchaseVoucherId: voucher.id,
              },
            });
        if (pl.itemType === "NEW_PHONE" && pl.salePricePaise !== null) {
          await tx.itemMaster.update({
            where: { id: pl.itemMasterId },
            data: { defaultSalePaise: pl.salePricePaise },
          });
        }
        await tx.stockMovement.create({
          data: {
            tenantId: input.tenantId,
            voucherId: voucher.id,
            itemMasterId: pl.itemMasterId,
            phoneUnitId: phoneUnit.id,
            itemType: pl.itemType,
            qtyDelta: 1,
            unitCostPaise: pl.unitPricePaise,
            totalCostPaise: pl.taxablePaise,
          },
        });
      } else {
        const current = await tx.itemMaster.findUniqueOrThrow({
          where: { id: pl.itemMasterId },
        });
        const oldVal = BigInt(current.stockQty) * current.avgCostPaise;
        const newQty = current.stockQty + pl.quantity;
        const newAvg =
          newQty > 0 ? (oldVal + pl.taxablePaise) / BigInt(newQty) : 0n;

        await tx.itemMaster.update({
          where: { id: pl.itemMasterId },
          data: {
            stockQty: { increment: pl.quantity },
            avgCostPaise: newAvg,
            ...(pl.salePricePaise !== null ? { defaultSalePaise: pl.salePricePaise } : {}),
          },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: input.tenantId,
            voucherId: voucher.id,
            itemMasterId: pl.itemMasterId,
            itemType: "ACCESSORY",
            qtyDelta: pl.quantity,
            unitCostPaise: pl.unitPricePaise,
            totalCostPaise: pl.taxablePaise,
          },
        });
      }
    }

    if (input.paymentMode !== "CREDIT" && input.cashBankAccountId) {
      await postVoucher(
        {
          tenantId: input.tenantId,
          voucherType: "PAYMENT",
          voucherDate: input.voucherDate,
          partyId: supplier.id,
          referenceNo: input.referenceNo,
          narration: `Counter payment against ${voucher.voucherNumber}`,
          lines: [
            {
              accountId: supplier.accountId,
              partyId: supplier.id,
              debitPaise: grandTotal,
              creditPaise: 0n,
            },
            {
              accountId: input.cashBankAccountId,
              debitPaise: 0n,
              creditPaise: grandTotal,
            },
          ],
          allocations: [
            {
              targetVoucherId: voucher.id,
              partyId: supplier.id,
              allocationType: "AGAINST_BILL",
              amountPaise: grandTotal,
            },
          ],
        },
        tx
      );
    }

    return voucher;
  }, { maxWait: 10_000, timeout: 30_000 });
}

export async function updateWalkInUsedPhonePurchase(
  voucherIdOrNumber: string,
  input: WalkInUsedPhoneInput,
  client: PrismaClient = prisma
) {
  if (!input.declarationSigned) {
    throw new Error("Walk-in seller declaration must be signed.");
  }
  if (!input.sellerName.trim() || !input.sellerPhone.trim()) {
    throw new Error("Seller name and phone are required.");
  }
  if (!input.idProofType.trim() || !input.idProofNumber.trim()) {
    throw new Error("Seller ID proof type and number are required.");
  }

  const phones: WalkInUsedPhoneLine[] =
    input.phones && input.phones.length > 0
      ? input.phones
      : input.itemMasterId && input.imei && input.purchaseCostPaise
      ? [
          {
            itemMasterId: input.itemMasterId,
            imei: input.imei,
            imei2: input.imei2,
            color: input.color,
            purchaseCostPaise: input.purchaseCostPaise,
            salePricePaise: input.salePricePaise,
            conditionNotes: input.conditionNotes,
          },
        ]
      : [];

  if (phones.length === 0) {
    throw new Error("At least one used phone (with IMEI and cost) is required.");
  }

  let totalCostPaise = 0n;
  const newPhonesByImei = new Map<string, { itemMasterId: string; unitPricePaise: bigint }>();
  for (const p of phones) {
    if (!p.imei.trim()) throw new Error("IMEI is required for every used phone.");
    if (p.purchaseCostPaise <= 0n) {
      throw new Error("Purchase cost must be greater than zero for every phone.");
    }
    if (p.salePricePaise !== undefined && p.salePricePaise <= 0n) {
      throw new Error("Sales rate must be greater than zero for every phone.");
    }
    totalCostPaise += p.purchaseCostPaise;
    newPhonesByImei.set(p.imei.trim(), {
      itemMasterId: p.itemMasterId,
      unitPricePaise: p.purchaseCostPaise,
    });
  }

  return client.$transaction(async (tx) => {
    const usedStockAcc = await getAccountByCode(tx, input.tenantId, "1202");

    const itemMap = new Map<string, { id: string; name: string }>();
    for (const p of phones) {
      if (!itemMap.has(p.itemMasterId)) {
        const item = await tx.itemMaster.findUnique({ where: { id: p.itemMasterId } });
        if (!item || item.tenantId !== input.tenantId || item.itemType !== "USED_PHONE") {
          throw new Error("Selected item must be of type USED_PHONE.");
        }
        itemMap.set(p.itemMasterId, { id: item.id, name: item.name });
      }
    }

    const { existing, preservedPhones } = await reversePurchaseVoucherForEdit(
      tx,
      input.tenantId,
      voucherIdOrNumber,
      newPhonesByImei,
      new Map(),
      null,
      totalCostPaise
    );

    const ledgerLines: LedgerLineInput[] = [
      { accountId: usedStockAcc.id, debitPaise: totalCostPaise, creditPaise: 0n },
      { accountId: input.paymentAccountId, debitPaise: 0n, creditPaise: totalCostPaise },
    ];
    const totalPaise = validateVoucherLines(ledgerLines);

    const voucher = await tx.voucher.update({
      where: { id: existing.id },
      data: {
        voucherDate: input.voucherDate,
        financialYear: getFinancialYear(input.voucherDate),
        partyId: null,
        narration:
          input.narration?.trim() ||
          `Used phone purchase (${phones.length} unit${phones.length > 1 ? "s" : ""}) from ${input.sellerName}`,
        totalPaise,
      },
    });

    await tx.ledgerEntry.createMany({
      data: ledgerLines.map((l) => ({
        tenantId: input.tenantId,
        voucherId: voucher.id,
        accountId: l.accountId,
        partyId: null,
        debitPaise: l.debitPaise,
        creditPaise: l.creditPaise,
      })),
    });

    await tx.walkInSellerDetail.create({
      data: {
        tenantId: input.tenantId,
        voucherId: voucher.id,
        sellerName: input.sellerName.trim(),
        sellerPhone: input.sellerPhone.trim(),
        idProofType: input.idProofType.trim(),
        idProofNumber: input.idProofNumber.trim(),
        sellerAddress: input.sellerAddress?.trim() || null,
        declarationSigned: true,
      },
    });

    for (const p of phones) {
      const item = itemMap.get(p.itemMasterId)!;
      const imei = p.imei.trim();

      await tx.purchaseLine.create({
        data: {
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: item.id,
          itemType: "USED_PHONE",
          description: item.name,
          quantity: 1,
          unitPricePaise: p.purchaseCostPaise,
          salePricePaise: p.salePricePaise ?? null,
          taxablePaise: p.purchaseCostPaise,
          gstRateBps: 0,
          cgstPaise: 0n,
          sgstPaise: 0n,
          igstPaise: 0n,
          totalPaise: p.purchaseCostPaise,
          imei,
        },
      });

      const preserved = preservedPhones.get(imei);
      const phoneUnit = preserved
        ? preserved.status === "IN_STOCK"
          ? await tx.phoneUnit.update({
              where: { id: preserved.id },
              data: {
                imei2: p.imei2?.trim() || null,
                color: p.color?.trim() || null,
                salePricePaise: p.salePricePaise ?? null,
                conditionNotes: p.conditionNotes?.trim() || null,
              },
            })
          : await tx.phoneUnit.findUniqueOrThrow({ where: { id: preserved.id } })
        : await tx.phoneUnit.create({
            data: {
              tenantId: input.tenantId,
              imei,
              imei2: p.imei2?.trim() || null,
              color: p.color?.trim() || null,
              itemMasterId: item.id,
              itemType: "USED_PHONE",
              status: "IN_STOCK",
              purchaseCostPaise: p.purchaseCostPaise,
              salePricePaise: p.salePricePaise ?? null,
              purchaseVoucherId: voucher.id,
              conditionNotes: p.conditionNotes?.trim() || null,
            },
          });

      await tx.stockMovement.create({
        data: {
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: item.id,
          phoneUnitId: phoneUnit.id,
          itemType: "USED_PHONE",
          qtyDelta: 1,
          unitCostPaise: p.purchaseCostPaise,
          totalCostPaise: p.purchaseCostPaise,
        },
      });
    }

    return voucher;
  }, { maxWait: 10_000, timeout: 30_000 });
}
