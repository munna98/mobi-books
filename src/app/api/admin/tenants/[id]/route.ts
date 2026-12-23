import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireSuperAdmin } from "@/lib/auth";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await req.json();

    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) {
      return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
    }

    // Optional action to add a user to this tenant
    if (body.addUser) {
      const u = body.addUser;
      const username = String(u.username ?? "").trim().toLowerCase();
      const name = String(u.name ?? "").trim();
      const password = String(u.password ?? "").trim();
      const role = u.role as UserRole;
      if (!username || !name || !password || !["OWNER", "ACCOUNTANT", "COUNTER_STAFF"].includes(role)) {
        return NextResponse.json(
          { error: "Valid username, name, password, and role are required." },
          { status: 400 }
        );
      }
      const exists = await prisma.user.findUnique({ where: { username } });
      if (exists) {
        return NextResponse.json(
          { error: `Username "${username}" already exists.` },
          { status: 409 }
        );
      }
      const createdUser = await prisma.user.create({
        data: {
          tenantId: id,
          username,
          name,
          role,
          passwordHash: hashPassword(password),
        },
        select: { id: true, username: true, name: true, role: true, isActive: true },
      });
      return NextResponse.json({ user: createdUser });
    }

    const updated = await prisma.tenant.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
        ...(body.stateCode !== undefined ? { stateCode: String(body.stateCode).trim() } : {}),
        ...(body.gstin !== undefined ? { gstin: body.gstin ? String(body.gstin).trim() : null } : {}),
        ...(body.phone !== undefined ? { phone: body.phone ? String(body.phone).trim() : null } : {}),
        ...(body.address !== undefined ? { address: body.address ? String(body.address).trim() : null } : {}),
        ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
        ...(body.marginGstRateBps !== undefined
          ? { marginGstRateBps: Number(body.marginGstRateBps) }
          : {}),
      },
    });

    return NextResponse.json({ tenant: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update tenant" },
      { status: 400 }
    );
  }
}
