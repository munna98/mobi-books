import { Suspense } from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCachedAccounts } from "@/lib/cached-queries";
import { getDaysInMonth, getMonthDateRange } from "@/lib/staff-engine";
import { serializeBigInts } from "@/lib/serialize";
import { StaffClient, type StaffInitialData } from "./StaffClient";
import { TablePageSkeleton } from "@/components/RouteLoadingSkeletons";

async function StaffLoader() {
  await connection();
  const session = await getSessionUser();
  if (!session?.tenantId) {
    return <StaffClient />;
  }

  const tid = session.tenantId;
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const todayStr = now.toISOString().slice(0, 10);
  const { startDate, endDate } = getMonthDateRange(year, month);

  const [staffRaw, todayAttendance, monthAttendance, advances, payrolls, accounts] =
    await Promise.all([
      prisma.staffMember.findMany({
        where: { tenantId: tid },
        include: {
          advances: {
            where: { isSettled: false },
            select: { id: true, amountPaise: true },
          },
        },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      }),
      prisma.staffAttendance.findMany({
        where: {
          tenantId: tid,
          date: new Date(`${todayStr}T00:00:00.000Z`),
        },
      }),
      prisma.staffAttendance.findMany({
        where: {
          tenantId: tid,
          date: { gte: startDate, lte: endDate },
        },
      }),
      prisma.staffAdvance.findMany({
        where: { tenantId: tid },
        include: {
          staff: { select: { id: true, name: true, designation: true } },
          voucher: { select: { voucherNumber: true } },
        },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 100,
      }),
      prisma.staffPayroll.findMany({
        where: { tenantId: tid, year, month },
        include: {
          staff: {
            select: { id: true, name: true, designation: true, salaryType: true },
          },
          voucher: { select: { voucherNumber: true } },
        },
        orderBy: { staff: { name: "asc" } },
      }),
      getCachedAccounts(tid),
    ]);

  const staff = staffRaw.map((s) => ({
    ...s,
    pendingAdvancePaise: s.advances.reduce((acc, a) => acc + a.amountPaise, 0n),
  }));

  const initialData: StaffInitialData = serializeBigInts({
    staff,
    todayAttendance,
    monthAttendance,
    advances,
    payrolls,
    cashBank: accounts.filter(
      (a) => a.subGroup === "CASH" || a.subGroup === "BANK"
    ),
    defaultYear: year,
    defaultMonth: month,
    defaultWorkingDays: getDaysInMonth(year, month),
    todayStr,
  }) as unknown as StaffInitialData;

  return <StaffClient initialData={initialData} />;
}

export default function StaffPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <StaffLoader />
    </Suspense>
  );
}
