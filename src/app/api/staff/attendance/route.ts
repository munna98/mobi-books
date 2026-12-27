import { NextRequest } from "next/server";
import { AttendanceStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { getMonthDateRange, parseUtcDate } from "@/lib/staff-engine";
import { jsonError, jsonOk } from "@/lib/serialize";

const VALID_STATUSES = new Set<AttendanceStatus>([
  "PRESENT",
  "HALF_DAY",
  "ABSENT",
  "LEAVE",
  "HOLIDAY",
]);

export async function GET(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const dateParam = req.nextUrl.searchParams.get("date");
    const yearParam = req.nextUrl.searchParams.get("year");
    const monthParam = req.nextUrl.searchParams.get("month");

    if (dateParam) {
      const date = parseUtcDate(dateParam);
      const records = await prisma.staffAttendance.findMany({
        where: { tenantId: session.tenantId, date },
        include: {
          staff: { select: { id: true, name: true, designation: true } },
        },
        orderBy: { staff: { name: "asc" } },
      });
      return jsonOk({ records });
    }

    if (yearParam && monthParam) {
      const year = Number(yearParam);
      const month = Number(monthParam);
      if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
        return jsonError("Invalid year or month.");
      }
      const { startDate, endDate } = getMonthDateRange(year, month);
      const records = await prisma.staffAttendance.findMany({
        where: {
          tenantId: session.tenantId,
          date: { gte: startDate, lte: endDate },
        },
        include: {
          staff: { select: { id: true, name: true, designation: true } },
        },
        orderBy: [{ date: "asc" }, { staff: { name: "asc" } }],
      });
      return jsonOk({ records });
    }

    return jsonError("Provide either date=YYYY-MM-DD or year & month.");
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to load attendance",
      400
    );
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER", "ACCOUNTANT"]);
  if (error) return error;

  try {
    const body = await req.json();
    const date = parseUtcDate(String(body.date ?? ""));
    const entries: Array<{
      staffId: string;
      status: AttendanceStatus;
      overtimeMinutes?: number;
      note?: string;
    }> = Array.isArray(body.entries)
      ? body.entries
      : [
          {
            staffId: String(body.staffId ?? ""),
            status: body.status as AttendanceStatus,
            overtimeMinutes: Number(body.overtimeMinutes ?? 0),
            note: body.note ? String(body.note) : undefined,
          },
        ];

    if (entries.length === 0) {
      return jsonError("No attendance entries provided.");
    }

    for (const entry of entries) {
      if (!entry.staffId) return jsonError("staffId is required.");
      if (!VALID_STATUSES.has(entry.status)) {
        return jsonError(`Invalid attendance status: ${entry.status}`);
      }
    }

    const staffIds = entries.map((e) => e.staffId);
    const validStaff = await prisma.staffMember.findMany({
      where: { tenantId: session.tenantId, id: { in: staffIds } },
      select: { id: true },
    });
    const validSet = new Set(validStaff.map((s) => s.id));
    for (const id of staffIds) {
      if (!validSet.has(id)) {
        return jsonError("One or more staff members were not found.");
      }
    }

    const saved = await prisma.$transaction(
      entries.map((entry) =>
        prisma.staffAttendance.upsert({
          where: {
            tenantId_staffId_date: {
              tenantId: session.tenantId,
              staffId: entry.staffId,
              date,
            },
          },
          update: {
            status: entry.status,
            overtimeMinutes: Math.max(0, Math.round(Number(entry.overtimeMinutes ?? 0))),
            note: entry.note?.trim() || null,
          },
          create: {
            tenantId: session.tenantId,
            staffId: entry.staffId,
            date,
            status: entry.status,
            overtimeMinutes: Math.max(0, Math.round(Number(entry.overtimeMinutes ?? 0))),
            note: entry.note?.trim() || null,
          },
        })
      )
    );

    return jsonOk({ records: saved });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to save attendance",
      400
    );
  }
}
