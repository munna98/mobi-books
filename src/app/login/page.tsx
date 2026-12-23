"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
      } else {
        if (data.user.role === "SUPER_ADMIN") router.push("/admin");
        else if (data.user.role === "OWNER") router.push("/owner");
        else if (data.user.role === "COUNTER_STAFF") router.push("/sales/new");
        else router.push("/reports");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto py-8 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Sign In — MobiBooks</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                className="h-10"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                autoComplete="username"
                required
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                className="h-10"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete="current-password"
                required
              />
            </div>
            {error && <div className="text-sm text-red-600">{error}</div>}
            <Button type="submit" className="w-full h-11" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="bg-slate-50">
        <CardContent className="pt-4 text-xs text-slate-600 space-y-1.5">
          <div className="font-semibold text-slate-800">Seeded Accounts:</div>
          <div>
            • <strong>superadmin</strong> / <code>admin1234</code> — Platform Super Admin (Manage Clients)
          </div>
          <div className="pt-1 font-semibold text-slate-700">Mobi Home (Client 1):</div>
          <div>• <strong>mobihome_owner</strong> / <code>1111</code> — Owner</div>
          <div>• <strong>mobihome_accountant</strong> / <code>2222</code> — Accountant</div>
          <div>• <strong>mobihome_counter</strong> / <code>3333</code> — Counter Staff</div>
          <div className="pt-1 font-semibold text-slate-700">GadgetHub (Client 2 Demo):</div>
          <div>• <strong>gadgethub_owner</strong> / <code>1111</code> — Owner</div>
        </CardContent>
      </Card>
    </div>
  );
}
