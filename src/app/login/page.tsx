"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("owner");
  const [pin, setPin] = useState("");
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
        body: JSON.stringify({ username, pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
      } else {
        if (data.user.role === "OWNER") router.push("/owner");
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
          <CardTitle className="text-xl">Sign In — Mobi Home</CardTitle>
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
                required
              />
            </div>
            <div>
              <Label htmlFor="pin">PIN</Label>
              <Input
                id="pin"
                type="password"
                inputMode="numeric"
                className="h-10"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="4-digit PIN"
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
        <CardContent className="pt-4 text-xs text-slate-600 space-y-1">
          <div className="font-semibold text-slate-800">Default Seeded Roles:</div>
          <div>• <strong>owner</strong> (PIN: <code>1111</code>) — Full access + Owner Dashboard + Backups</div>
          <div>• <strong>accountant</strong> (PIN: <code>2222</code>) — Accounting, GST, Opening Import, Reports</div>
          <div>• <strong>counter</strong> (PIN: <code>3333</code>) — Quick Sale, Buy Stock, Repairs, Phone Stock</div>
        </CardContent>
      </Card>
    </div>
  );
}
