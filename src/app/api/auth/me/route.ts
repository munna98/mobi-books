import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getCachedTenantConfig } from "@/lib/cached-queries";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null });
  }
  const isGstRegistered = user.tenantId
    ? (await getCachedTenantConfig(user.tenantId)).isGstRegistered
    : true;
  return NextResponse.json({ user: { ...user, isGstRegistered } });
}
