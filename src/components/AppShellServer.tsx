import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { AppShell, type AppShellUser } from "./AppShell";

export async function AppShellServer({ children }: { children: React.ReactNode }) {
  await connection();
  const session = await getSessionUser();
  const initialUser: AppShellUser | null = session
    ? {
        name: session.name,
        role: session.role,
        tenantName: session.tenantName,
      }
    : null;

  return <AppShell initialUser={initialUser}>{children}</AppShell>;
}
