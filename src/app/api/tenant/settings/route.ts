import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession } from "@/lib/auth";
import { revalidateTenantTags } from "@/lib/cache-invalidation";
import { getCachedTenantConfig } from "@/lib/cached-queries";

export async function GET() {
  const { session, error } = await requireTenantSession();
  if (error) return error;

  const config = await getCachedTenantConfig(session.tenantId);
  return NextResponse.json({ tenant: config });
}

export async function PATCH(req: NextRequest) {
  const { session, error } = await requireTenantSession(["OWNER"]);
  if (error) return error;

  try {
    const body = await req.json();
    const updated = await prisma.tenant.update({
      where: { id: session.tenantId },
      data: {
        ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
        ...(body.stateCode !== undefined ? { stateCode: String(body.stateCode).trim() } : {}),
        ...(body.gstin !== undefined ? { gstin: body.gstin ? String(body.gstin).trim() : null } : {}),
        ...(body.phone !== undefined ? { phone: body.phone ? String(body.phone).trim() : null } : {}),
        ...(body.address !== undefined ? { address: body.address ? String(body.address).trim() : null } : {}),
        ...(body.marginGstRateBps !== undefined
          ? { marginGstRateBps: Number(body.marginGstRateBps) }
          : {}),
      },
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
    revalidateTenantTags(session.tenantId, ["tenant-config", "reports"]);
    return NextResponse.json({ tenant: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update shop settings" },
      { status: 400 }
    );
  }
}
