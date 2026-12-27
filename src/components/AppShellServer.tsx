import { getSessionUser } from "@/lib/auth";
import { getCachedTenantConfig } from "@/lib/cached-queries";
import { AppShell, type AppShellUser } from "./AppShell";

export async function AppShellServer({ children }: { children: React.ReactNode }) {
  const session = await getSessionUser();
  const isGstRegistered = session?.tenantId
    ? (await getCachedTenantConfig(session.tenantId)).isGstRegistered
    : true;
  const initialUser: AppShellUser | null = session
    ? {
        name: session.name,
        role: session.role,
        tenantName: session.tenantName,
        isGstRegistered,
      }
    : null;

  return <AppShell initialUser={initialUser}>{children}</AppShell>;
}
