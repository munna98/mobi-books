import { AttendanceStatus, Prisma, StaffSalaryType } from "@prisma/client";
import { prisma } from "./prisma";
import { postVoucher } from "./voucher-engine";
import { PaymentMethod, resolvePaymentAccountId } from "./payment-methods";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getMonthDateRange(year: number, month: number): {
  startDate: Date;
  endDate: Date;
} {
  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const endDate = new Date(Date.UTC(year, month, 0));
  return { startDate, endDate };
}

export function parseUtcDate(dateStr: string): Date {
  const trimmed = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }
  return new Date(`${trimmed}T00:00:00.000Z`);
}

export async function ensureStaffSalaryAccount(
  tx: Prisma.TransactionClient,
  tenantId: string
): Promise<string> {
  const byCode = await tx.ledgerAccount.findFirst({
    where: { tenantId, code: "5103", isActive: true },
    select: { id: true },
  });
  if (byCode) return byCode.id;

  const byName = await tx.ledgerAccount.findFirst({
    where: { tenantId, name: "Staff Salaries", isActive: true },
    select: { id: true },
  });
  if (byName) return byName.id;

  const created = await tx.ledgerAccount.create({
    data: {
      tenantId,
      code: "5103",
      name: "Staff Salaries",
      accountType: "EXPENSE",
      subGroup: "INDIRECT_EXPENSE",
      isSystem: false,
    },
    select: { id: true },
  });
  return created.id;
}

export async function resolveStaffPaymentAccountId(
  tx: Prisma.TransactionClient,
  tenantId: string,
  paymentMethod: PaymentMethod,
  explicitAccountId?: string | null
): Promise<string> {
  if (explicitAccountId) {
    const acc = await tx.ledgerAccount.findFirst({
      where: {
        id: explicitAccountId,
        tenantId,
        isActive: true,
        subGroup: { in: ["CASH", "BANK"] },
      },
      select: { id: true },
    });
    if (!acc) {
      throw new Error("Selected Cash/Bank account not found.");
    }
    return acc.id;
  }

  const cashBank = await tx.ledgerAccount.findMany({
    where: {
      tenantId,
      isActive: true,
      subGroup: { in: ["CASH", "BANK"] },
    },
    select: { id: true, code: true, subGroup: true },
    orderBy: { code: "asc" },
  });
  const resolved = resolvePaymentAccountId(cashBank, paymentMethod);
  if (!resolved) {
    throw new Error("No Cash or Bank account configured in Chart of Accounts.");
  }
  return resolved;
}

export interface AttendanceSummary {
  presentDays: number;
  halfDays: number;
  absentDays: number;
  leaveDays: number;
  holidayDays: number;
  overtimeMinutes: number;
}

export function summarizeAttendance(
  records: Array<{ status: AttendanceStatus; overtimeMinutes: number }>
): AttendanceSummary {
  const summary: AttendanceSummary = {
    presentDays: 0,
    halfDays: 0,
    absentDays: 0,
    leaveDays: 0,
    holidayDays: 0,
    overtimeMinutes: 0,
  };

  for (const r of records) {
    summary.overtimeMinutes += r.overtimeMinutes ?? 0;
    switch (r.status) {
      case "PRESENT":
        summary.presentDays += 1;
        break;
      case "HALF_DAY":
        summary.halfDays += 1;
        break;
      case "ABSENT":
        summary.absentDays += 1;
        break;
      case "LEAVE":
        summary.leaveDays += 1;
        break;
      case "HOLIDAY":
        summary.holidayDays += 1;
        break;
    }
  }
  return summary;
}

export function calculateEarnedSalaryPaise(
  salaryType: StaffSalaryType,
  baseSalaryPaise: bigint,
  summary: AttendanceSummary,
  workingDays: number
): bigint {
  const paidHalfUnits =
    (summary.presentDays + summary.leaveDays + summary.holidayDays) * 2 +
    summary.halfDays;

  if (paidHalfUnits <= 0) return 0n;

  if (salaryType === "DAILY") {
    return (baseSalaryPaise * BigInt(paidHalfUnits)) / 2n;
  }

  if (workingDays <= 0) return 0n;
  const denom = BigInt(workingDays * 2);
  return (baseSalaryPaise * BigInt(paidHalfUnits) + BigInt(workingDays)) / denom;
}

export async function recordStaffAdvance(input: {
  tenantId: string;
  staffId: string;
  date: Date;
  amountPaise: bigint;
  paymentMethod: PaymentMethod;
  paymentAccountId?: string | null;
  note?: string | null;
  postToAccounts?: boolean;
}) {
  if (input.amountPaise <= 0n) {
    throw new Error("Advance amount must be greater than zero.");
  }

  return prisma.$transaction(async (tx) => {
    const staff = await tx.staffMember.findFirst({
      where: { id: input.staffId, tenantId: input.tenantId },
      select: { id: true, name: true },
    });
    if (!staff) {
      throw new Error("Staff member not found.");
    }

    let voucherId: string | null = null;
    if (input.postToAccounts !== false) {
      const salaryAccountId = await ensureStaffSalaryAccount(tx, input.tenantId);
      const cashBankId = await resolveStaffPaymentAccountId(
        tx,
        input.tenantId,
        input.paymentMethod,
        input.paymentAccountId
      );

      const voucher = await postVoucher(
        {
          tenantId: input.tenantId,
          voucherType: "PAYMENT",
          voucherDate: input.date,
          narration: `Staff advance to ${staff.name}${input.note ? ` — ${input.note}` : ""}`,
          lines: [
            {
              accountId: salaryAccountId,
              debitPaise: input.amountPaise,
              creditPaise: 0n,
              narration: `Salary advance: ${staff.name}`,
            },
            {
              accountId: cashBankId,
              debitPaise: 0n,
              creditPaise: input.amountPaise,
              narration: `Paid via ${input.paymentMethod}`,
            },
          ],
        },
        tx
      );
      voucherId = voucher.id;
    }

    return tx.staffAdvance.create({
      data: {
        tenantId: input.tenantId,
        staffId: staff.id,
        date: input.date,
        amountPaise: input.amountPaise,
        paymentMethod: input.paymentMethod,
        voucherId,
        note: input.note?.trim() || null,
      },
      include: {
        staff: { select: { id: true, name: true, designation: true } },
        voucher: { select: { voucherNumber: true } },
      },
    });
  });
}

export async function generateMonthlyPayroll(input: {
  tenantId: string;
  year: number;
  month: number;
  workingDays?: number;
  staffId?: string;
}) {
  const { startDate, endDate } = getMonthDateRange(input.year, input.month);
  const defaultWorkingDays = getDaysInMonth(input.year, input.month);
  const workingDays =
    input.workingDays && input.workingDays > 0
      ? input.workingDays
      : defaultWorkingDays;

  return prisma.$transaction(async (tx) => {
    const staffList = await tx.staffMember.findMany({
      where: {
        tenantId: input.tenantId,
        isActive: true,
        ...(input.staffId ? { id: input.staffId } : {}),
      },
      orderBy: { name: "asc" },
    });

    const results = [];

    for (const staff of staffList) {
      const existing = await tx.staffPayroll.findUnique({
        where: {
          tenantId_staffId_year_month: {
            tenantId: input.tenantId,
            staffId: staff.id,
            year: input.year,
            month: input.month,
          },
        },
      });

      if (existing?.status === "PAID") {
        results.push(existing);
        continue;
      }

      const attendance = await tx.staffAttendance.findMany({
        where: {
          tenantId: input.tenantId,
          staffId: staff.id,
          date: { gte: startDate, lte: endDate },
        },
        select: { status: true, overtimeMinutes: true },
      });

      const summary = summarizeAttendance(attendance);
      const earnedSalaryPaise = calculateEarnedSalaryPaise(
        staff.salaryType,
        staff.baseSalaryPaise,
        summary,
        workingDays
      );

      const unsettledAdvances = await tx.staffAdvance.findMany({
        where: {
          tenantId: input.tenantId,
          staffId: staff.id,
          isSettled: false,
          date: { lte: endDate },
        },
        select: { amountPaise: true },
      });

      const advanceDeductedPaise = unsettledAdvances.reduce(
        (sum, a) => sum + a.amountPaise,
        0n
      );
      const bonusPaise = existing?.bonusPaise ?? 0n;
      const deductionPaise = existing?.deductionPaise ?? 0n;
      const netPayablePaise =
        earnedSalaryPaise + bonusPaise - deductionPaise - advanceDeductedPaise;

      const saved = await tx.staffPayroll.upsert({
        where: {
          tenantId_staffId_year_month: {
            tenantId: input.tenantId,
            staffId: staff.id,
            year: input.year,
            month: input.month,
          },
        },
        update: {
          workingDays,
          presentDays: summary.presentDays,
          halfDays: summary.halfDays,
          absentDays: summary.absentDays,
          leaveDays: summary.leaveDays,
          holidayDays: summary.holidayDays,
          overtimeMinutes: summary.overtimeMinutes,
          baseSalaryPaise: staff.baseSalaryPaise,
          earnedSalaryPaise,
          advanceDeductedPaise,
          netPayablePaise,
        },
        create: {
          tenantId: input.tenantId,
          staffId: staff.id,
          year: input.year,
          month: input.month,
          workingDays,
          presentDays: summary.presentDays,
          halfDays: summary.halfDays,
          absentDays: summary.absentDays,
          leaveDays: summary.leaveDays,
          holidayDays: summary.holidayDays,
          overtimeMinutes: summary.overtimeMinutes,
          baseSalaryPaise: staff.baseSalaryPaise,
          earnedSalaryPaise,
          bonusPaise: 0n,
          deductionPaise: 0n,
          advanceDeductedPaise,
          netPayablePaise,
        },
      });
      results.push(saved);
    }

    return results;
  });
}

export async function payStaffPayroll(input: {
  tenantId: string;
  payrollId: string;
  paymentMethod: PaymentMethod;
  paymentAccountId?: string | null;
  paymentDate: Date;
  postToAccounts?: boolean;
  note?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const payroll = await tx.staffPayroll.findFirst({
      where: { id: input.payrollId, tenantId: input.tenantId },
      include: { staff: { select: { id: true, name: true } } },
    });
    if (!payroll) {
      throw new Error("Payroll record not found.");
    }
    if (payroll.status === "PAID") {
      throw new Error("Salary for this month is already marked as paid.");
    }

    const { endDate } = getMonthDateRange(payroll.year, payroll.month);
    const monthLabel = MONTH_NAMES[payroll.month - 1] ?? String(payroll.month);

    let voucherId: string | null = null;
    if (payroll.netPayablePaise > 0n && input.postToAccounts !== false) {
      const salaryAccountId = await ensureStaffSalaryAccount(tx, input.tenantId);
      const cashBankId = await resolveStaffPaymentAccountId(
        tx,
        input.tenantId,
        input.paymentMethod,
        input.paymentAccountId
      );

      const voucher = await postVoucher(
        {
          tenantId: input.tenantId,
          voucherType: "PAYMENT",
          voucherDate: input.paymentDate,
          narration: `Salary ${monthLabel} ${payroll.year} — ${payroll.staff.name}${
            input.note ? ` (${input.note})` : ""
          }`,
          lines: [
            {
              accountId: salaryAccountId,
              debitPaise: payroll.netPayablePaise,
              creditPaise: 0n,
              narration: `Salary payout: ${payroll.staff.name}`,
            },
            {
              accountId: cashBankId,
              debitPaise: 0n,
              creditPaise: payroll.netPayablePaise,
              narration: `Paid via ${input.paymentMethod}`,
            },
          ],
        },
        tx
      );
      voucherId = voucher.id;
    }

    await tx.staffAdvance.updateMany({
      where: {
        tenantId: input.tenantId,
        staffId: payroll.staffId,
        isSettled: false,
        date: { lte: endDate },
      },
      data: {
        isSettled: true,
        settledPayrollId: payroll.id,
      },
    });

    return tx.staffPayroll.update({
      where: { id: payroll.id },
      data: {
        status: "PAID",
        paidPaise: payroll.netPayablePaise > 0n ? payroll.netPayablePaise : 0n,
        paymentMethod: input.paymentMethod,
        paymentDate: input.paymentDate,
        voucherId,
        ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
      },
      include: {
        staff: { select: { id: true, name: true, designation: true, salaryType: true } },
        voucher: { select: { voucherNumber: true } },
      },
    });
  });
}
