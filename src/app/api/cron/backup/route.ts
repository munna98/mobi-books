import { NextRequest, NextResponse } from "next/server";
import { createDatabaseSnapshot } from "@/lib/backup";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.get("authorization");
    const user = await getSessionUser();

    const authorizedByCron = cronSecret && authHeader === `Bearer ${cronSecret}`;
    const authorizedByOwner = user?.role === "OWNER";
    if (cronSecret && !authorizedByCron && !authorizedByOwner) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const snapshot = await createDatabaseSnapshot();
    const filename = `mobi-home-backup-${new Date().toISOString().slice(0, 10)}.json`;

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
