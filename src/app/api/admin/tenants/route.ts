import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireSuperAdmin } from "@/lib/auth";
import { seedTenantDefaults } from "@/lib/tenant";

export async function GET() {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      users: {
        select: {
          id: true,
          username: true,
          name: true,
          role: true,
          isActive: true,
        },
        orderBy: { createdAt: "asc" },
      },
      _count: {
        select: {
          vouchers: true,
          parties: true,
          phoneUnits: true,
        },
      },
    },
  });

  return NextResponse.json({ tenants });
}

export async function POST(req: NextRequest) {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const rawSlug = String(body.slug ?? name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const stateCode = String(body.stateCode ?? "32").trim() || "32";
    const gstin = body.gstin ? String(body.gstin).trim() : null;
    const phone = body.phone ? String(body.phone).trim() : null;
    const address = body.address ? String(body.address).trim() : null;
    const ownerUsername = String(body.ownerUsername ?? "")
      .trim()
      .toLowerCase();
    const ownerName = String(body.ownerName ?? `${name} Owner`).trim();
    const ownerPassword = String(body.ownerPassword ?? "").trim();

    if (!name || !rawSlug) {
      return NextResponse.json(
        { error: "Shop name and slug are required." },
        { status: 400 }
      );
    }
    if (!ownerUsername || !ownerPassword) {
      return NextResponse.json(
        { error: "Owner username and password are required." },
        { status: 400 }
      );
    }
    if (ownerPassword.length < 4) {
      return NextResponse.json(
        { error: "Owner password must be at least 4 characters." },
        { status: 400 }
      );
    }

    const existingSlug = await prisma.tenant.findUnique({ where: { slug: rawSlug } });
    if (existingSlug) {
      return NextResponse.json(
        { error: `Slug "${rawSlug}" is already in use.` },
        { status: 409 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { username: ownerUsername },
    });
    if (existingUser) {
      return NextResponse.json(
        { error: `Username "${ownerUsername}" is already taken.` },
        { status: 409 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name,
          slug: rawSlug,
          stateCode,
          gstin,
          phone,
          address,
        },
      });

      await seedTenantDefaults(tx, tenant.id);

      const owner = await tx.user.create({
        data: {
          tenantId: tenant.id,
          username: ownerUsername,
          name: ownerName,
          role: "OWNER",
          passwordHash: hashPassword(ownerPassword),
        },
        select: {
          id: true,
          username: true,
          name: true,
          role: true,
          isActive: true,
        },
      });

      return { tenant, owner };
    },
    { timeout: 20000 }
    );

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create tenant" },
      { status: 400 }
    );
  }
}
