import { NextRequest, NextResponse } from "next/server";
import { createDatabaseSnapshot } from "@/lib/backup";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.get("authorization");
    const user = await getSessionUser();

    const authorizedByCron = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);
    const authorizedByOwner = user?.role === "OWNER" && Boolean(user.tenantId);
    if (!authorizedByCron && !authorizedByOwner) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let tenantId = user?.tenantId ?? req.nextUrl.searchParams.get("tenantId");
    let slug = user?.tenantSlug ?? "mobibooks";
    if (!tenantId) {
      const firstTenant = await prisma.tenant.findFirst({ orderBy: { createdAt: "asc" } });
      if (!firstTenant) {
        return NextResponse.json({ error: "No tenant found" }, { status: 404 });
      }
      tenantId = firstTenant.id;
      slug = firstTenant.slug;
    }

    const snapshot = await createDatabaseSnapshot(tenantId);
    const filename = `${slug}-backup-${new Date().toISOString().slice(0, 10)}.json`;

    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backup failed" },
      { status: 500 }
    );
  }
}
