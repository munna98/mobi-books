import { PrismaClient, RepairStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { postVoucher } from "./voucher-engine";
import { postSalesInvoice } from "./sales-engine";

export interface CreateRepairJobInput {
  tenantId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  imei?: string;
  issueDescription: string;
  estimatedPaise?: bigint;
}

export interface ConsumeRepairPartInput {
  tenantId: string;
  jobCardId: string;
  itemMasterId: string;
  quantity: number;
  voucherDate: Date;
}

export interface DeliverRepairJobInput {
  tenantId: string;
  jobCardId: string;
  voucherDate: Date;
  serviceChargePaise: bigint; // GST-inclusive service bill amount
  paymentMode: "CASH_BANK" | "CREDIT";
  cashBankAccountId?: string;
  serviceItemMasterId?: string;
  narration?: string;
}

export interface AddRefurbCostInput {
  tenantId: string;
  phoneUnitId: string;
  voucherDate: Date;
  mode: "CASH_BANK" | "STOCK_PART";
  cashBankAccountId?: string;
  costPaise?: bigint;
  partItemId?: string;
  partQuantity?: number;
  description: string;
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

export async function createRepairJobCard(
  input: CreateRepairJobInput,
  client: PrismaClient = prisma
) {
  if (!input.customerName.trim() || !input.customerPhone.trim()) {
    throw new Error("Customer name and phone are required.");
  }
  if (!input.deviceModel.trim() || !input.issueDescription.trim()) {
    throw new Error("Device model and issue description are required.");
  }

  const count = await client.repairJobCard.count({
    where: { tenantId: input.tenantId },
  });
  const jobNumber = `JOB-${String(count + 1).padStart(4, "0")}`;

  return client.repairJobCard.create({
    data: {
      tenantId: input.tenantId,
      jobNumber,
      customerId: input.customerId || null,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      deviceModel: input.deviceModel.trim(),
      imei: input.imei?.trim() || null,
      issueDescription: input.issueDescription.trim(),
      estimatedPaise: input.estimatedPaise ?? 0n,
      status: "RECEIVED",
    },
  });
}

export async function updateRepairStatus(
  tenantId: string,
  jobCardId: string,
  nextStatus: RepairStatus,
  client: PrismaClient = prisma
) {
  if (nextStatus === "DELIVERED") {
    throw new Error("Use deliverRepairJobCard() to mark DELIVERED and post service invoice.");
  }
  const job = await client.repairJobCard.findUnique({ where: { id: jobCardId } });
  if (!job || job.tenantId !== tenantId) throw new Error("Repair job card not found.");
  if (job.status === "DELIVERED") {
    throw new Error("Delivered job cards cannot be moved back.");
  }
  return client.repairJobCard.update({
    where: { id: jobCardId },
    data: { status: nextStatus },
  });
}

export async function consumeRepairPart(
  input: ConsumeRepairPartInput,
  client: PrismaClient = prisma
) {
  if (input.quantity <= 0) throw new Error("Quantity must be greater than zero.");

  return client.$transaction(async (tx) => {
    const job = await tx.repairJobCard.findUnique({ where: { id: input.jobCardId } });
    if (!job || job.tenantId !== input.tenantId) throw new Error("Repair job card not found.");
    if (job.status === "DELIVERED") {
      throw new Error("Cannot consume parts on an already delivered job card.");
    }

    const item = await tx.itemMaster.findUnique({ where: { id: input.itemMasterId } });
    if (!item || item.tenantId !== input.tenantId || item.itemType !== "ACCESSORY") {
      throw new Error("Repair part must be an ACCESSORY stock item.");
    }
    if (item.stockQty < input.quantity) {
      throw new Error(`Insufficient stock for "${item.name}" (available: ${item.stockQty}).`);
    }
    if (item.avgCostPaise <= 0n) {
      throw new Error(`Item "${item.name}" has zero average cost; purchase it first.`);
    }

    const unitCostPaise = item.avgCostPaise;
    const totalCostPaise = unitCostPaise * BigInt(input.quantity);

    const partsConsumedAcc = await getAccountByCode(tx, input.tenantId, "5004");
    const accessoryStockAcc = await getAccountByCode(tx, input.tenantId, "1203");

    const voucher = await postVoucher(
      {
        tenantId: input.tenantId,
        voucherType: "JOURNAL",
        voucherDate: input.voucherDate,
        referenceNo: job.jobNumber,
        narration: `Parts consumed for ${job.jobNumber}: ${item.name} x ${input.quantity}`,
        lines: [
          {
            accountId: partsConsumedAcc.id,
            debitPaise: totalCostPaise,
            creditPaise: 0n,
          },
          {
            accountId: accessoryStockAcc.id,
            debitPaise: 0n,
            creditPaise: totalCostPaise,
          },
        ],
      },
      tx
    );

    await tx.itemMaster.update({
      where: { id: item.id },
      data: { stockQty: { decrement: input.quantity } },
    });

    await tx.stockMovement.create({
      data: {
        tenantId: input.tenantId,
        voucherId: voucher.id,
        itemMasterId: item.id,
        itemType: "ACCESSORY",
        qtyDelta: -input.quantity,
        unitCostPaise,
        totalCostPaise,
      },
    });

    const usage = await tx.repairPartUsage.create({
      data: {
        tenantId: input.tenantId,
        jobCardId: job.id,
        itemMasterId: item.id,
        voucherId: voucher.id,
        quantity: input.quantity,
        unitCostPaise,
        totalCostPaise,
      },
    });

    if (job.status === "RECEIVED") {
      await tx.repairJobCard.update({
        where: { id: job.id },
        data: { status: "IN_REPAIR" },
      });
    }

    return { usage, voucher };
  });
}

export async function deliverRepairJobCard(
  input: DeliverRepairJobInput,
  client: PrismaClient = prisma
) {
  if (input.serviceChargePaise <= 0n) {
    throw new Error("Service charge must be greater than zero.");
  }

  const job = await client.repairJobCard.findUnique({ where: { id: input.jobCardId } });
  if (!job || job.tenantId !== input.tenantId) throw new Error("Repair job card not found.");
  if (job.status === "DELIVERED") {
    throw new Error("Job card is already delivered.");
  }

  if (input.paymentMode === "CREDIT" && !job.customerId) {
    throw new Error("Customer party must be linked to the job card for credit billing.");
  }

  let serviceItemId = input.serviceItemMasterId;
  if (!serviceItemId) {
    let svc = await client.itemMaster.findFirst({
      where: { tenantId: input.tenantId, itemType: "SERVICE" },
    });
    if (!svc) {
      const defaultSlab = await client.taxSlab.findUnique({
        where: { tenantId_code: { tenantId: input.tenantId, code: "GST_18" } },
      });
      svc = await client.itemMaster.create({
        data: {
          tenantId: input.tenantId,
          name: "Mobile Repair Service",
          itemType: "SERVICE",
          hsnSacCode: "9987",
          taxSlabId: defaultSlab?.id ?? null,
          gstRateBps: defaultSlab?.rateBps ?? 1800,
        },
      });
    }
    serviceItemId = svc.id;
  }

  const saleVoucher = await postSalesInvoice(
    {
      tenantId: input.tenantId,
      invoiceType: "SERVICE",
      voucherDate: input.voucherDate,
      customerId: job.customerId ?? undefined,
      referenceNo: job.jobNumber,
      narration:
        input.narration ??
        `Repair delivery ${job.jobNumber} — ${job.deviceModel} (${job.customerName})`,
      lines: [
        {
          itemMasterId: serviceItemId,
          quantity: 1,
          unitPricePaise: input.serviceChargePaise,
          priceIncludesGst: true,
        },
      ],
      cashBankPayments:
        input.paymentMode === "CASH_BANK" && input.cashBankAccountId
          ? [{ accountId: input.cashBankAccountId, amountPaise: input.serviceChargePaise }]
          : [],
      creditCustomerPaise:
        input.paymentMode === "CREDIT" ? input.serviceChargePaise : 0n,
    },
    client
  );

  const updatedJob = await client.repairJobCard.update({
    where: { id: job.id },
    data: {
      status: "DELIVERED",
      serviceChargePaise: input.serviceChargePaise,
      deliveryVoucherId: saleVoucher.id,
      deliveredAt: input.voucherDate,
    },
  });

  return { job: updatedJob, voucher: saleVoucher };
}

export async function addUsedPhoneRefurbCost(
  input: AddRefurbCostInput,
  client: PrismaClient = prisma
) {
  if (!input.description.trim()) {
    throw new Error("Refurb description is required.");
  }

  return client.$transaction(async (tx) => {
    const unit = await tx.phoneUnit.findUnique({ where: { id: input.phoneUnitId } });
    if (!unit || unit.tenantId !== input.tenantId) throw new Error("Phone unit not found.");
    if (unit.itemType !== "USED_PHONE") {
      throw new Error("Refurb cost can only be added to USED_PHONE units.");
    }
    if (unit.status !== "IN_STOCK") {
      throw new Error(`Phone IMEI ${unit.imei} is ${unit.status}, not IN_STOCK.`);
    }

    const usedStockAcc = await getAccountByCode(tx, input.tenantId, "1202");
    let costPaise = input.costPaise ?? 0n;
    let partQty = 0;

    if (input.mode === "STOCK_PART") {
      if (!input.partItemId || !input.partQuantity || input.partQuantity <= 0) {
        throw new Error("Part item and positive quantity are required.");
      }
      const part = await tx.itemMaster.findUnique({ where: { id: input.partItemId } });
      if (!part || part.tenantId !== input.tenantId || part.itemType !== "ACCESSORY") {
        throw new Error("Refurb part must be an ACCESSORY item.");
      }
      if (part.stockQty < input.partQuantity) {
        throw new Error(`Insufficient stock for "${part.name}".`);
      }
      if (part.avgCostPaise <= 0n) {
        throw new Error(`Part "${part.name}" has zero average cost.`);
      }
      partQty = input.partQuantity;
      costPaise = part.avgCostPaise * BigInt(partQty);

      const accessoryStockAcc = await getAccountByCode(tx, input.tenantId, "1203");
      const voucher = await postVoucher(
        {
          tenantId: input.tenantId,
          voucherType: "JOURNAL",
          voucherDate: input.voucherDate,
          narration: `Refurb (${unit.imei}): ${input.description}`,
          lines: [
            { accountId: usedStockAcc.id, debitPaise: costPaise, creditPaise: 0n },
            { accountId: accessoryStockAcc.id, debitPaise: 0n, creditPaise: costPaise },
          ],
        },
        tx
      );

      await tx.itemMaster.update({
        where: { id: part.id },
        data: { stockQty: { decrement: partQty } },
      });

      await tx.stockMovement.create({
        data: {
          tenantId: input.tenantId,
          voucherId: voucher.id,
          itemMasterId: part.id,
          itemType: "ACCESSORY",
          qtyDelta: -partQty,
          unitCostPaise: part.avgCostPaise,
          totalCostPaise: costPaise,
        },
      });

      await tx.phoneUnit.update({
        where: { id: unit.id },
        data: { refurbCostPaise: { increment: costPaise } },
      });

      const entry = await tx.refurbEntry.create({
        data: {
          tenantId: input.tenantId,
          phoneUnitId: unit.id,
          voucherId: voucher.id,
          partItemId: part.id,
          partQuantity: partQty,
          costPaise,
          description: input.description.trim(),
        },
      });

      return { entry, voucher };
    } else {
      if (!input.cashBankAccountId || costPaise <= 0n) {
        throw new Error("Cash/Bank account and positive refurb cost are required.");
      }
      const voucher = await postVoucher(
        {
          tenantId: input.tenantId,
          voucherType: "PAYMENT",
          voucherDate: input.voucherDate,
          narration: `Refurb (${unit.imei}): ${input.description}`,
          lines: [
            { accountId: usedStockAcc.id, debitPaise: costPaise, creditPaise: 0n },
            { accountId: input.cashBankAccountId, debitPaise: 0n, creditPaise: costPaise },
          ],
        },
        tx
      );

      await tx.phoneUnit.update({
        where: { id: unit.id },
        data: { refurbCostPaise: { increment: costPaise } },
      });

      const entry = await tx.refurbEntry.create({
        data: {
          tenantId: input.tenantId,
          phoneUnitId: unit.id,
          voucherId: voucher.id,
          costPaise,
          description: input.description.trim(),
        },
      });

      return { entry, voucher };
    }
  });
}
