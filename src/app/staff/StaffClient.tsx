"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toaster";
import {
  CalendarCheck,
  IndianRupee,
  Plus,
  UserCheck,
  Users,
  Wallet,
  CheckCircle2,
  Edit3,
} from "lucide-react";

type SalaryType = "MONTHLY" | "DAILY";
type AttendanceStatus = "PRESENT" | "HALF_DAY" | "ABSENT" | "LEAVE" | "HOLIDAY";
type PaymentMethod = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER";

interface StaffRow {
  id: string;
  name: string;
  phone: string | null;
  designation: string;
  salaryType: SalaryType;
  baseSalaryPaise: string;
  joiningDate: string;
  isActive: boolean;
  notes: string | null;
  pendingAdvancePaise: string;
}

interface AttendanceRecord {
  id: string;
  staffId: string;
  date: string;
  status: AttendanceStatus;
  overtimeMinutes: number;
  note: string | null;
}

interface AdvanceRecord {
  id: string;
  staffId: string;
  date: string;
  amountPaise: string;
  paymentMethod: string;
  isSettled: boolean;
  note: string | null;
  staff: { id: string; name: string; designation: string };
  voucher: { voucherNumber: string } | null;
}

interface PayrollRecord {
  id: string;
  staffId: string;
  month: number;
  year: number;
  workingDays: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  leaveDays: number;
  holidayDays: number;
  overtimeMinutes: number;
  baseSalaryPaise: string;
  earnedSalaryPaise: string;
  bonusPaise: string;
  deductionPaise: string;
  advanceDeductedPaise: string;
  netPayablePaise: string;
  paidPaise: string;
  status: "GENERATED" | "PAID";
  paymentMethod: string | null;
  paymentDate: string | null;
  note: string | null;
  staff: { id: string; name: string; designation: string; salaryType: SalaryType };
  voucher: { voucherNumber: string } | null;
}

interface CashBankAccount {
  id: string;
  name: string;
  subGroup: string;
}

export interface StaffInitialData {
  staff: StaffRow[];
  todayAttendance: AttendanceRecord[];
  monthAttendance: AttendanceRecord[];
  advances: AdvanceRecord[];
  payrolls: PayrollRecord[];
  cashBank: CashBankAccount[];
  defaultYear: number;
  defaultMonth: number;
  defaultWorkingDays: number;
  todayStr: string;
}

const MONTH_OPTIONS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

const ATTENDANCE_OPTIONS: Array<{
  value: AttendanceStatus;
  label: string;
  short: string;
  activeClass: string;
}> = [
  {
    value: "PRESENT",
    label: "Present",
    short: "P",
    activeClass: "bg-emerald-600 text-white border-emerald-600",
  },
  {
    value: "HALF_DAY",
    label: "Half Day",
    short: "HD",
    activeClass: "bg-amber-500 text-white border-amber-500",
  },
  {
    value: "ABSENT",
    label: "Absent",
    short: "A",
    activeClass: "bg-rose-600 text-white border-rose-600",
  },
  {
    value: "LEAVE",
    label: "Leave",
    short: "L",
    activeClass: "bg-sky-600 text-white border-sky-600",
  },
  {
    value: "HOLIDAY",
    label: "Holiday",
    short: "H",
    activeClass: "bg-violet-600 text-white border-violet-600",
  },
];

function fmtPaise(p: string | bigint): string {
  const n = typeof p === "bigint" ? p : BigInt(p || "0");
  const neg = n < 0n;
  const abs = neg ? -n : n;
  return `${neg ? "-" : ""}₹${Number(abs / 100n).toLocaleString("en-IN")}.${(abs % 100n)
    .toString()
    .padStart(2, "0")}`;
}

function paiseToRupeesInput(p: string): string {
  const n = BigInt(p || "0");
  return `${(n / 100n).toString()}.${(n % 100n).toString().padStart(2, "0")}`;
}

export function StaffClient({ initialData }: { initialData?: StaffInitialData }) {
  const [staff, setStaff] = useState<StaffRow[]>(initialData?.staff ?? []);
  const [advances, setAdvances] = useState<AdvanceRecord[]>(
    initialData?.advances ?? []
  );
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>(
    initialData?.payrolls ?? []
  );
  const [cashBank] = useState<CashBankAccount[]>(initialData?.cashBank ?? []);
  const [monthAttendance, setMonthAttendance] = useState<AttendanceRecord[]>(
    initialData?.monthAttendance ?? []
  );

  // Daily attendance state
  const [attDate, setAttDate] = useState(
    initialData?.todayStr ?? new Date().toISOString().slice(0, 10)
  );
  const [attDraft, setAttDraft] = useState<
    Record<string, { status: AttendanceStatus; overtimeMinutes: number; note: string }>
  >(() => {
    const map: Record<
      string,
      { status: AttendanceStatus; overtimeMinutes: number; note: string }
    > = {};
    for (const rec of initialData?.todayAttendance ?? []) {
      map[rec.staffId] = {
        status: rec.status,
        overtimeMinutes: rec.overtimeMinutes,
        note: rec.note ?? "",
      };
    }
    return map;
  });

  // Payroll state
  const [payYear, setPayYear] = useState(
    initialData?.defaultYear ?? new Date().getUTCFullYear()
  );
  const [payMonth, setPayMonth] = useState(
    initialData?.defaultMonth ?? new Date().getUTCMonth() + 1
  );
  const [workingDays, setWorkingDays] = useState(
    String(initialData?.defaultWorkingDays ?? 30)
  );
  const [editingPayrollId, setEditingPayrollId] = useState<string | null>(null);
  const [editBonus, setEditBonus] = useState("0");
  const [editDeduction, setEditDeduction] = useState("0");
  const [editNote, setEditNote] = useState("");
  const [payingPayrollId, setPayingPayrollId] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payAccountId, setPayAccountId] = useState(
    initialData?.cashBank[0]?.id ?? ""
  );
  const [payDate, setPayDate] = useState(
    initialData?.todayStr ?? new Date().toISOString().slice(0, 10)
  );
  const [payPostToAccounts, setPayPostToAccounts] = useState(true);

  // Advance form state
  const [advStaffId, setAdvStaffId] = useState(
    initialData?.staff.find((s) => s.isActive)?.id ?? ""
  );
  const [advDate, setAdvDate] = useState(
    initialData?.todayStr ?? new Date().toISOString().slice(0, 10)
  );
  const [advAmount, setAdvAmount] = useState("");
  const [advMethod, setAdvMethod] = useState<PaymentMethod>("CASH");
  const [advAccountId, setAdvAccountId] = useState(
    initialData?.cashBank[0]?.id ?? ""
  );
  const [advNote, setAdvNote] = useState("");
  const [advPostToAccounts, setAdvPostToAccounts] = useState(true);

  // Staff directory form state
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffName, setStaffName] = useState("");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffDesignation, setStaffDesignation] = useState("Sales Executive");
  const [staffSalaryType, setStaffSalaryType] = useState<SalaryType>("MONTHLY");
  const [staffBaseSalary, setStaffBaseSalary] = useState("");
  const [staffJoiningDate, setStaffJoiningDate] = useState(
    initialData?.todayStr ?? new Date().toISOString().slice(0, 10)
  );
  const [staffNotes, setStaffNotes] = useState("");

  const [busy, setBusy] = useState(false);

  const activeStaff = useMemo(() => staff.filter((s) => s.isActive), [staff]);

  const refreshStaffAndAdvances = useCallback(async () => {
    const [sRes, aRes] = await Promise.all([
      fetch("/api/staff").then((r) => r.json()),
      fetch("/api/staff/advances").then((r) => r.json()),
    ]);
    if (sRes.staff) setStaff(sRes.staff);
    if (aRes.advances) setAdvances(aRes.advances);
  }, []);

  const loadAttendanceForDate = useCallback(async (dateStr: string) => {
    setAttDate(dateStr);
    const res = await fetch(`/api/staff/attendance?date=${dateStr}`);
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to load attendance");
      return;
    }
    const map: Record<
      string,
      { status: AttendanceStatus; overtimeMinutes: number; note: string }
    > = {};
    for (const rec of data.records ?? []) {
      map[rec.staffId] = {
        status: rec.status,
        overtimeMinutes: rec.overtimeMinutes ?? 0,
        note: rec.note ?? "",
      };
    }
    setAttDraft(map);
  }, []);

  const loadPayrollAndMonthAtt = useCallback(async (year: number, month: number) => {
    setPayYear(year);
    setPayMonth(month);
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    setWorkingDays(String(days));

    const [pRes, mRes] = await Promise.all([
      fetch(`/api/staff/payroll?year=${year}&month=${month}`).then((r) => r.json()),
      fetch(`/api/staff/attendance?year=${year}&month=${month}`).then((r) => r.json()),
    ]);
    if (pRes.payrolls) setPayrolls(pRes.payrolls);
    if (mRes.records) setMonthAttendance(mRes.records);
  }, []);

  const markAllPresent = () => {
    const next: typeof attDraft = { ...attDraft };
    for (const s of activeStaff) {
      next[s.id] = {
        status: "PRESENT",
        overtimeMinutes: next[s.id]?.overtimeMinutes ?? 0,
        note: next[s.id]?.note ?? "",
      };
    }
    setAttDraft(next);
  };

  const saveAttendance = async () => {
    const entries = activeStaff
      .filter((s) => attDraft[s.id]?.status)
      .map((s) => ({
        staffId: s.id,
        status: attDraft[s.id].status,
        overtimeMinutes: attDraft[s.id].overtimeMinutes || 0,
        note: attDraft[s.id].note || "",
      }));

    if (entries.length === 0) {
      toast.error("Select attendance for at least one staff member");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/staff/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: attDate, entries }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save attendance");
      toast.success(`Saved attendance for ${attDate}`);
      await loadPayrollAndMonthAtt(payYear, payMonth);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save attendance"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGeneratePayroll = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/staff/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: payYear,
          month: payMonth,
          workingDays: Number(workingDays) || 30,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate payroll");
      setPayrolls(data.payrolls ?? []);
      toast.success("Payroll calculated from attendance & advances");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate payroll"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSavePayrollAdjustments = async (payrollId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/staff/payroll/${payrollId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bonusRupees: editBonus || "0",
          deductionRupees: editDeduction || "0",
          note: editNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update payroll");
      setPayrolls((prev) =>
        prev.map((p) => (p.id === payrollId ? data.payroll : p))
      );
      setEditingPayrollId(null);
      toast.success("Salary adjustments updated");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update payroll"
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePaySalary = async (payrollId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/staff/payroll/${payrollId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PAY",
          paymentMethod: payMethod,
          paymentAccountId: payAccountId || null,
          paymentDate: payDate,
          postToAccounts: payPostToAccounts,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to pay salary");
      setPayrolls((prev) =>
        prev.map((p) => (p.id === payrollId ? data.payroll : p))
      );
      setPayingPayrollId(null);
      await refreshStaffAndAdvances();
      toast.success(
        data.payroll?.voucher?.voucherNumber
          ? `Salary paid & posted (${data.payroll.voucher.voucherNumber})`
          : "Salary marked as paid"
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to pay salary"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRecordAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advStaffId || !advAmount) {
      toast.error("Select staff and enter advance amount");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/staff/advances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staffId: advStaffId,
          date: advDate,
          amountRupees: advAmount,
          paymentMethod: advMethod,
          paymentAccountId: advAccountId || null,
          note: advNote,
          postToAccounts: advPostToAccounts,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to record advance");
      setAdvAmount("");
      setAdvNote("");
      await refreshStaffAndAdvances();
      toast.success(
        data.advance?.voucher?.voucherNumber
          ? `Advance recorded (${data.advance.voucher.voucherNumber})`
          : "Advance recorded"
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to record advance"
      );
    } finally {
      setBusy(false);
    }
  };

  const resetStaffForm = () => {
    setEditingStaffId(null);
    setStaffName("");
    setStaffPhone("");
    setStaffDesignation("Sales Executive");
    setStaffSalaryType("MONTHLY");
    setStaffBaseSalary("");
    setStaffNotes("");
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || !staffBaseSalary) {
      toast.error("Name and base salary are required");
      return;
    }
    setBusy(true);
    try {
      const url = editingStaffId ? `/api/staff/${editingStaffId}` : "/api/staff";
      const method = editingStaffId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: staffName,
          phone: staffPhone,
          designation: staffDesignation,
          salaryType: staffSalaryType,
          baseSalaryRupees: staffBaseSalary,
          joiningDate: staffJoiningDate,
          notes: staffNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save staff");
      resetStaffForm();
      await refreshStaffAndAdvances();
      toast.success(editingStaffId ? "Staff updated" : "Staff member added");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save staff"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStaffActive = async (member: StaffRow) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/staff/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status");
      await refreshStaffAndAdvances();
      toast.success(
        member.isActive
          ? `${member.name} marked inactive`
          : `${member.name} reactivated`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update status"
      );
    } finally {
      setBusy(false);
    }
  };

  const monthSummaryByStaff = useMemo(() => {
    const map = new Map<
      string,
      { p: number; hd: number; a: number; l: number; h: number }
    >();
    for (const r of monthAttendance) {
      const cur = map.get(r.staffId) ?? { p: 0, hd: 0, a: 0, l: 0, h: 0 };
      if (r.status === "PRESENT") cur.p += 1;
      else if (r.status === "HALF_DAY") cur.hd += 1;
      else if (r.status === "ABSENT") cur.a += 1;
      else if (r.status === "LEAVE") cur.l += 1;
      else if (r.status === "HOLIDAY") cur.h += 1;
      map.set(r.staffId, cur);
    }
    return map;
  }, [monthAttendance]);

  const payrollTotals = useMemo(() => {
    return payrolls.reduce(
      (acc, p) => ({
        earned: acc.earned + BigInt(p.earnedSalaryPaise),
        advances: acc.advances + BigInt(p.advanceDeductedPaise),
        net: acc.net + BigInt(p.netPayablePaise),
        paid: acc.paid + BigInt(p.paidPaise),
      }),
      { earned: 0n, advances: 0n, net: 0n, paid: 0n }
    );
  }, [payrolls]);

  const totalPendingAdvances = useMemo(
    () =>
      staff.reduce((sum, s) => sum + BigInt(s.pendingAdvancePaise || "0"), 0n),
    [staff]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Staff, Attendance & Salary
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage shop staff, daily attendance, salary advances, and monthly payroll with automatic ledger posting.
          </p>
        </div>
      </div>

      {/* Top KPI Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Active Staff</span>
              <Users className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-1 text-2xl font-bold">{activeStaff.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Present ({attDate})</span>
              <UserCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">
              {
                activeStaff.filter(
                  (s) =>
                    attDraft[s.id]?.status === "PRESENT" ||
                    attDraft[s.id]?.status === "HALF_DAY"
                ).length
              }
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                / {activeStaff.length}
              </span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Pending Advances</span>
              <Wallet className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">
              {fmtPaise(totalPendingAdvances)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Net Payroll ({MONTH_OPTIONS[payMonth - 1]?.label.slice(0, 3)}{" "}
                {payYear})
              </span>
              <IndianRupee className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">
              {fmtPaise(payrollTotals.net)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="attendance" className="space-y-4">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="attendance">
            <CalendarCheck className="mr-1.5 h-4 w-4" />
            Daily Attendance
          </TabsTrigger>
          <TabsTrigger value="payroll">
            <IndianRupee className="mr-1.5 h-4 w-4" />
            Salary & Payroll
          </TabsTrigger>
          <TabsTrigger value="advances">
            <Wallet className="mr-1.5 h-4 w-4" />
            Advances
          </TabsTrigger>
          <TabsTrigger value="directory">
            <Users className="mr-1.5 h-4 w-4" />
            Staff Directory
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: DAILY ATTENDANCE */}
        <TabsContent value="attendance" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-base">Mark Daily Attendance</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="date"
                  value={attDate}
                  onChange={(e) => loadAttendanceForDate(e.target.value)}
                  className="w-40"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={markAllPresent}
                  disabled={activeStaff.length === 0 || busy}
                >
                  Mark All Present
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={saveAttendance}
                  disabled={activeStaff.length === 0 || busy}
                >
                  Save Attendance
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {activeStaff.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No active staff members yet. Add staff in the Staff Directory tab.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Staff Member</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="w-28">OT (mins)</TableHead>
                        <TableHead>Note</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {activeStaff.map((s) => {
                        const cur = attDraft[s.id] ?? {
                          status: undefined,
                          overtimeMinutes: 0,
                          note: "",
                        };
                        return (
                          <TableRow key={s.id}>
                            <TableCell>
                              <div className="font-medium">{s.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {s.designation}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1.5">
                                {ATTENDANCE_OPTIONS.map((opt) => {
                                  const isSelected = cur.status === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() =>
                                        setAttDraft((prev) => ({
                                          ...prev,
                                          [s.id]: {
                                            status: opt.value,
                                            overtimeMinutes:
                                              prev[s.id]?.overtimeMinutes ?? 0,
                                            note: prev[s.id]?.note ?? "",
                                          },
                                        }))
                                      }
                                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                                        isSelected
                                          ? opt.activeClass
                                          : "border-input bg-background hover:bg-muted"
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                min={0}
                                value={cur.overtimeMinutes || ""}
                                placeholder="0"
                                onChange={(e) =>
                                  setAttDraft((prev) => ({
                                    ...prev,
                                    [s.id]: {
                                      status: prev[s.id]?.status ?? "PRESENT",
                                      overtimeMinutes: Number(e.target.value) || 0,
                                      note: prev[s.id]?.note ?? "",
                                    },
                                  }))
                                }
                                className="h-8 w-24"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                value={cur.note}
                                placeholder="Optional note"
                                onChange={(e) =>
                                  setAttDraft((prev) => ({
                                    ...prev,
                                    [s.id]: {
                                      status: prev[s.id]?.status ?? "PRESENT",
                                      overtimeMinutes:
                                        prev[s.id]?.overtimeMinutes ?? 0,
                                      note: e.target.value,
                                    },
                                  }))
                                }
                                className="h-8 min-w-40"
                              />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Monthly Attendance Summary */}
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">
                Monthly Attendance Summary ({MONTH_OPTIONS[payMonth - 1]?.label}{" "}
                {payYear})
              </CardTitle>
              <div className="flex items-center gap-2">
                <select
                  value={payMonth}
                  onChange={(e) =>
                    loadPayrollAndMonthAtt(payYear, Number(e.target.value))
                  }
                  className="h-8 rounded-md border border-input bg-background px-2 text-sm"
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  value={payYear}
                  onChange={(e) =>
                    loadPayrollAndMonthAtt(
                      Number(e.target.value) || payYear,
                      payMonth
                    )
                  }
                  className="h-8 w-24"
                />
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Staff</TableHead>
                      <TableHead className="text-right">Present</TableHead>
                      <TableHead className="text-right">Half Day</TableHead>
                      <TableHead className="text-right">Absent</TableHead>
                      <TableHead className="text-right">Leave</TableHead>
                      <TableHead className="text-right">Holiday</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeStaff.map((s) => {
                      const sum = monthSummaryByStaff.get(s.id) ?? {
                        p: 0,
                        hd: 0,
                        a: 0,
                        l: 0,
                        h: 0,
                      };
                      return (
                        <TableRow key={s.id}>
                          <TableCell className="font-medium">{s.name}</TableCell>
                          <TableCell className="text-right text-emerald-600 font-medium">
                            {sum.p}
                          </TableCell>
                          <TableCell className="text-right text-amber-600 font-medium">
                            {sum.hd}
                          </TableCell>
                          <TableCell className="text-right text-rose-600 font-medium">
                            {sum.a}
                          </TableCell>
                          <TableCell className="text-right">{sum.l}</TableCell>
                          <TableCell className="text-right">{sum.h}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: SALARY & PAYROLL */}
        <TabsContent value="payroll" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">Monthly Payroll</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Calculates earned salary from attendance, deducts unsettled advances, and posts PAYMENT vouchers on payout.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={payMonth}
                  onChange={(e) =>
                    loadPayrollAndMonthAtt(payYear, Number(e.target.value))
                  }
                  className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  value={payYear}
                  onChange={(e) =>
                    loadPayrollAndMonthAtt(
                      Number(e.target.value) || payYear,
                      payMonth
                    )
                  }
                  className="h-9 w-24"
                />
                <div className="flex items-center gap-1.5">
                  <Label className="text-xs whitespace-nowrap">
                    Working Days
                  </Label>
                  <Input
                    type="number"
                    min={1}
                    max={31}
                    value={workingDays}
                    onChange={(e) => setWorkingDays(e.target.value)}
                    className="h-9 w-20"
                  />
                </div>
                <Button
                  type="button"
                  onClick={handleGeneratePayroll}
                  disabled={busy}
                >
                  Generate / Refresh Payroll
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {payrolls.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No payroll generated for {MONTH_OPTIONS[payMonth - 1]?.label}{" "}
                  {payYear}. Click &ldquo;Generate / Refresh Payroll&rdquo; to calculate salaries from attendance.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Staff</TableHead>
                        <TableHead>Attendance</TableHead>
                        <TableHead className="text-right">Earned</TableHead>
                        <TableHead className="text-right">Bonus</TableHead>
                        <TableHead className="text-right">Deduction</TableHead>
                        <TableHead className="text-right">Advance</TableHead>
                        <TableHead className="text-right">Net Payable</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payrolls.map((p) => {
                        const isEditing = editingPayrollId === p.id;
                        const isPaying = payingPayrollId === p.id;
                        return (
                          <TableRow key={p.id}>
                            <TableCell>
                              <div className="font-medium">{p.staff.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {p.staff.designation} ({p.staff.salaryType})
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              <div>
                                P: {p.presentDays} · HD: {p.halfDays} · A:{" "}
                                {p.absentDays}
                              </div>
                              <div className="text-muted-foreground">
                                L: {p.leaveDays} · H: {p.holidayDays} /{" "}
                                {p.workingDays}d
                              </div>
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {fmtPaise(p.earnedSalaryPaise)}
                            </TableCell>
                            <TableCell className="text-right text-emerald-600">
                              {fmtPaise(p.bonusPaise)}
                            </TableCell>
                            <TableCell className="text-right text-rose-600">
                              {fmtPaise(p.deductionPaise)}
                            </TableCell>
                            <TableCell className="text-right text-amber-600">
                              {fmtPaise(p.advanceDeductedPaise)}
                            </TableCell>
                            <TableCell className="text-right font-bold">
                              {fmtPaise(p.netPayablePaise)}
                            </TableCell>
                            <TableCell>
                              {p.status === "PAID" ? (
                                <div className="space-y-1">
                                  <Badge className="bg-emerald-600 text-white">
                                    <CheckCircle2 className="mr-1 h-3 w-3" />
                                    Paid
                                  </Badge>
                                  {p.voucher?.voucherNumber && (
                                    <div>
                                      <Link
                                        href={`/vouchers/${encodeURIComponent(
                                          p.voucher.voucherNumber
                                        )}`}
                                        className="text-xs text-primary underline"
                                      >
                                        {p.voucher.voucherNumber}
                                      </Link>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <Badge variant="outline">Pending</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              {p.status !== "PAID" && (
                                <div className="flex flex-col items-end gap-2">
                                  <div className="flex gap-1.5">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setPayingPayrollId(null);
                                        setEditingPayrollId(
                                          isEditing ? null : p.id
                                        );
                                        setEditBonus(
                                          paiseToRupeesInput(p.bonusPaise)
                                        );
                                        setEditDeduction(
                                          paiseToRupeesInput(p.deductionPaise)
                                        );
                                        setEditNote(p.note ?? "");
                                      }}
                                    >
                                      <Edit3 className="mr-1 h-3 w-3" />
                                      Adjust
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      onClick={() => {
                                        setEditingPayrollId(null);
                                        setPayingPayrollId(
                                          isPaying ? null : p.id
                                        );
                                      }}
                                    >
                                      Pay
                                    </Button>
                                  </div>

                                  {isEditing && (
                                    <div className="mt-2 w-64 rounded-md border bg-muted/40 p-3 text-left space-y-2">
                                      <div>
                                        <Label className="text-xs">Bonus (₹)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          value={editBonus}
                                          onChange={(e) =>
                                            setEditBonus(e.target.value)
                                          }
                                          className="h-8"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs">
                                          Deduction (₹)
                                        </Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          value={editDeduction}
                                          onChange={(e) =>
                                            setEditDeduction(e.target.value)
                                          }
                                          className="h-8"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs">Note</Label>
                                        <Input
                                          value={editNote}
                                          onChange={(e) =>
                                            setEditNote(e.target.value)
                                          }
                                          className="h-8"
                                        />
                                      </div>
                                      <Button
                                        type="button"
                                        size="sm"
                                        className="w-full"
                                        disabled={busy}
                                        onClick={() =>
                                          handleSavePayrollAdjustments(p.id)
                                        }
                                      >
                                        Save Adjustments
                                      </Button>
                                    </div>
                                  )}

                                  {isPaying && (
                                    <div className="mt-2 w-64 rounded-md border bg-muted/40 p-3 text-left space-y-2">
                                      <div>
                                        <Label className="text-xs">
                                          Payment Method
                                        </Label>
                                        <select
                                          value={payMethod}
                                          onChange={(e) =>
                                            setPayMethod(
                                              e.target.value as PaymentMethod
                                            )
                                          }
                                          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                                        >
                                          <option value="CASH">Cash</option>
                                          <option value="UPI">UPI</option>
                                          <option value="BANK_TRANSFER">
                                            Bank Transfer
                                          </option>
                                          <option value="CARD">Card</option>
                                        </select>
                                      </div>
                                      <div>
                                        <Label className="text-xs">
                                          Cash / Bank Account
                                        </Label>
                                        <select
                                          value={payAccountId}
                                          onChange={(e) =>
                                            setPayAccountId(e.target.value)
                                          }
                                          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                                        >
                                          {cashBank.map((a) => (
                                            <option key={a.id} value={a.id}>
                                              {a.name}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                      <div>
                                        <Label className="text-xs">
                                          Payment Date
                                        </Label>
                                        <Input
                                          type="date"
                                          value={payDate}
                                          onChange={(e) =>
                                            setPayDate(e.target.value)
                                          }
                                          className="h-8"
                                        />
                                      </div>
                                      <label className="flex items-center gap-2 text-xs">
                                        <input
                                          type="checkbox"
                                          checked={payPostToAccounts}
                                          onChange={(e) =>
                                            setPayPostToAccounts(e.target.checked)
                                          }
                                        />
                                        Post PAYMENT voucher to Books
                                      </label>
                                      <Button
                                        type="button"
                                        size="sm"
                                        className="w-full"
                                        disabled={busy}
                                        onClick={() => handlePaySalary(p.id)}
                                      >
                                        Confirm Pay {fmtPaise(p.netPayablePaise)}
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: ADVANCES */}
        <TabsContent value="advances" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Give Salary Advance</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRecordAdvance} className="space-y-3">
                  <div>
                    <Label>Staff Member</Label>
                    <select
                      value={advStaffId}
                      onChange={(e) => setAdvStaffId(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                    >
                      <option value="">Select staff...</option>
                      {activeStaff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.designation})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label>Date</Label>
                      <Input
                        type="date"
                        value={advDate}
                        onChange={(e) => setAdvDate(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Amount (₹)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={advAmount}
                        onChange={(e) => setAdvAmount(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label>Payment Method</Label>
                      <select
                        value={advMethod}
                        onChange={(e) =>
                          setAdvMethod(e.target.value as PaymentMethod)
                        }
                        className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                      >
                        <option value="CASH">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="BANK_TRANSFER">Bank Transfer</option>
                        <option value="CARD">Card</option>
                      </select>
                    </div>
                    <div>
                      <Label>Account</Label>
                      <select
                        value={advAccountId}
                        onChange={(e) => setAdvAccountId(e.target.value)}
                        className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                      >
                        {cashBank.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <Label>Note</Label>
                    <Input
                      value={advNote}
                      onChange={(e) => setAdvNote(e.target.value)}
                      placeholder="Reason / remark"
                      className="mt-1"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={advPostToAccounts}
                      onChange={(e) => setAdvPostToAccounts(e.target.checked)}
                    />
                    Post PAYMENT voucher to Books (Dr Staff Salaries)
                  </label>
                  <Button type="submit" className="w-full" disabled={busy}>
                    <Plus className="mr-1.5 h-4 w-4" />
                    Record Advance
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Advance History</CardTitle>
              </CardHeader>
              <CardContent>
                {advances.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No salary advances recorded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Staff</TableHead>
                          <TableHead className="text-right">Amount</TableHead>
                          <TableHead>Mode</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Voucher</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {advances.map((a) => (
                          <TableRow key={a.id}>
                            <TableCell className="text-xs">
                              {a.date.slice(0, 10)}
                            </TableCell>
                            <TableCell>
                              <div className="font-medium">{a.staff.name}</div>
                              {a.note && (
                                <div className="text-xs text-muted-foreground">
                                  {a.note}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {fmtPaise(a.amountPaise)}
                            </TableCell>
                            <TableCell className="text-xs">
                              {a.paymentMethod}
                            </TableCell>
                            <TableCell>
                              {a.isSettled ? (
                                <Badge variant="secondary">Deducted</Badge>
                              ) : (
                                <Badge className="bg-amber-500 text-white">
                                  Pending
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-xs">
                              {a.voucher?.voucherNumber ? (
                                <Link
                                  href={`/vouchers/${encodeURIComponent(
                                    a.voucher.voucherNumber
                                  )}`}
                                  className="text-primary underline"
                                >
                                  {a.voucher.voucherNumber}
                                </Link>
                              ) : (
                                "—"
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 4: STAFF DIRECTORY */}
        <TabsContent value="directory" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {editingStaffId ? "Edit Staff Member" : "Add Staff Member"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveStaff} className="space-y-3">
                  <div>
                    <Label>Full Name</Label>
                    <Input
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      placeholder="e.g. Rahul Kumar"
                      className="mt-1"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label>Phone</Label>
                      <Input
                        value={staffPhone}
                        onChange={(e) => setStaffPhone(e.target.value)}
                        placeholder="Mobile number"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Designation</Label>
                      <Input
                        value={staffDesignation}
                        onChange={(e) => setStaffDesignation(e.target.value)}
                        placeholder="Technician / Sales"
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label>Salary Type</Label>
                      <select
                        value={staffSalaryType}
                        onChange={(e) =>
                          setStaffSalaryType(e.target.value as SalaryType)
                        }
                        className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                      >
                        <option value="MONTHLY">Monthly Fixed</option>
                        <option value="DAILY">Daily Wage</option>
                      </select>
                    </div>
                    <div>
                      <Label>
                        {staffSalaryType === "MONTHLY"
                          ? "Monthly Salary (₹)"
                          : "Daily Rate (₹)"}
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="15000"
                        value={staffBaseSalary}
                        onChange={(e) => setStaffBaseSalary(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Joining Date</Label>
                    <Input
                      type="date"
                      value={staffJoiningDate}
                      onChange={(e) => setStaffJoiningDate(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Notes</Label>
                    <Input
                      value={staffNotes}
                      onChange={(e) => setStaffNotes(e.target.value)}
                      placeholder="Optional notes (ID, shift, etc.)"
                      className="mt-1"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" className="flex-1" disabled={busy}>
                      {editingStaffId ? "Update Staff" : "Add Staff"}
                    </Button>
                    {editingStaffId && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={resetStaffForm}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">All Staff Members</CardTitle>
              </CardHeader>
              <CardContent>
                {staff.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No staff members added yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead className="text-right">Base Rate</TableHead>
                          <TableHead className="text-right">
                            Pending Advance
                          </TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {staff.map((s) => (
                          <TableRow key={s.id}>
                            <TableCell>
                              <div className="font-medium">{s.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {s.phone || "No phone"} · Joined{" "}
                                {s.joiningDate.slice(0, 10)}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              {s.designation}
                            </TableCell>
                            <TableCell className="text-right text-sm">
                              {fmtPaise(s.baseSalaryPaise)}
                              <span className="text-xs text-muted-foreground">
                                /{s.salaryType === "MONTHLY" ? "mo" : "day"}
                              </span>
                            </TableCell>
                            <TableCell className="text-right text-amber-600">
                              {fmtPaise(s.pendingAdvancePaise)}
                            </TableCell>
                            <TableCell>
                              {s.isActive ? (
                                <Badge className="bg-emerald-600 text-white">
                                  Active
                                </Badge>
                              ) : (
                                <Badge variant="secondary">Inactive</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setEditingStaffId(s.id);
                                    setStaffName(s.name);
                                    setStaffPhone(s.phone ?? "");
                                    setStaffDesignation(s.designation);
                                    setStaffSalaryType(s.salaryType);
                                    setStaffBaseSalary(
                                      paiseToRupeesInput(s.baseSalaryPaise)
                                    );
                                    setStaffJoiningDate(
                                      s.joiningDate.slice(0, 10)
                                    );
                                    setStaffNotes(s.notes ?? "");
                                  }}
                                >
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={busy}
                                  onClick={() => handleToggleStaffActive(s)}
                                >
                                  {s.isActive ? "Deactivate" : "Activate"}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
