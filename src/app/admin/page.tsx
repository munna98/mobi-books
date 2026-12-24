"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Skeleton } from "@/components/ui/skeleton";

interface TenantUser {
  id: string;
  username: string;
  name: string;
  role: string;
  isActive: boolean;
}

interface TenantRecord {
  id: string;
  name: string;
  slug: string;
  stateCode: string;
  gstin: string | null;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  users: TenantUser[];
  _count: {
    vouchers: number;
    parties: number;
    phoneUnits: number;
  };
}

export default function SuperAdminPage() {
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Create Tenant form
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [stateCode, setStateCode] = useState("32");
  const [gstin, setGstin] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [ownerUsername, setOwnerUsername] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Add user modal/inline state
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [newUsername, setNewUsername] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"OWNER" | "ACCOUNTANT" | "COUNTER_STAFF">("COUNTER_STAFF");

  async function loadTenants() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/tenants");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load clients");
      } else {
        setTenants(data.tenants ?? []);
      }
    } catch {
      setError("Failed to load clients");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadTenants();
  }, []);

  async function handleCreateTenant(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug: slug || undefined,
          stateCode,
          gstin: gstin || undefined,
          phone: phone || undefined,
          address: address || undefined,
          ownerUsername,
          ownerName: ownerName || undefined,
          ownerPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create client");
      } else {
        setMessage(`Created client "${data.tenant.name}" with owner "${data.owner.username}".`);
        setName("");
        setSlug("");
        setGstin("");
        setPhone("");
        setAddress("");
        setOwnerUsername("");
        setOwnerName("");
        setOwnerPassword("");
        await loadTenants();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleActive(t: TenantRecord) {
    setError(null);
    const res = await fetch(`/api/admin/tenants/${t.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !t.isActive }),
    });
    if (res.ok) {
      await loadTenants();
    } else {
      const d = await res.json();
      setError(d.error || "Failed to update status");
    }
  }

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTenantId) return;
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/admin/tenants/${selectedTenantId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        addUser: {
          username: newUsername,
          name: newName,
          password: newPassword,
          role: newRole,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to add user");
    } else {
      setMessage(`Added user "${data.user.username}" (${data.user.role}).`);
      setSelectedTenantId(null);
      setNewUsername("");
      setNewName("");
      setNewPassword("");
      await loadTenants();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">MobiBooks — Client Management</h1>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-400">
          {message}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Onboard New Client</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateTenant} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="t-name">Shop / Business Name *</Label>
              <Input
                id="t-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mobi Home"
                required
              />
            </div>
            <div>
              <Label htmlFor="t-slug">Slug (auto if blank)</Label>
              <Input
                id="t-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="e.g. mobi-home"
              />
            </div>
            <div>
              <Label htmlFor="t-state">GST State Code *</Label>
              <Input
                id="t-state"
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
                placeholder="32"
                required
              />
            </div>
            <div>
              <Label htmlFor="t-gstin">GSTIN (leave blank for Non-GST)</Label>
              <Input
                id="t-gstin"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="32ABCDE1234F1Z5 (optional)"
              />
            </div>
            <div>
              <Label htmlFor="t-phone">Phone</Label>
              <Input
                id="t-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>
            <div>
              <Label htmlFor="t-addr">Address</Label>
              <Input
                id="t-addr"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="City / Branch address"
              />
            </div>
            <div>
              <Label htmlFor="o-user">Owner Username *</Label>
              <Input
                id="o-user"
                value={ownerUsername}
                onChange={(e) => setOwnerUsername(e.target.value)}
                placeholder="e.g. mobihome_owner"
                required
              />
            </div>
            <div>
              <Label htmlFor="o-name">Owner Display Name</Label>
              <Input
                id="o-name"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Mobi Home Owner"
              />
            </div>
            <div>
              <Label htmlFor="o-pass">Owner Password *</Label>
              <Input
                id="o-pass"
                type="password"
                value={ownerPassword}
                onChange={(e) => setOwnerPassword(e.target.value)}
                placeholder="Min 4 characters"
                required
              />
            </div>
            <div className="md:col-span-3">
              <Button type="submit" disabled={submitting}>
                {submitting ? "Creating Client..." : "Create Client & Seed Accounts"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Registered Clients ({tenants.length})</h2>
        {loading ? (
          <div className="grid grid-cols-1 gap-4" aria-busy="true" aria-label="Loading clients">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="pt-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-2">
                      <Skeleton className="h-5 w-44" />
                      <Skeleton className="h-3.5 w-64" />
                    </div>
                    <Skeleton className="h-8 w-24 rounded-md" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {tenants.map((t) => (
              <Card key={t.id}>
                <CardContent className="pt-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-lg">{t.name}</span>
                        <Badge variant={t.isActive ? "default" : "secondary"}>
                          {t.isActive ? "Active" : "Suspended"}
                        </Badge>
                        {!t.gstin && (
                          <Badge variant="outline">Non-GST</Badge>
                        )}
                        <span className="text-xs text-muted-foreground font-mono">
                          /{t.slug}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        State: {t.stateCode} {t.gstin ? `· GSTIN: ${t.gstin}` : ""}{" "}
                        {t.phone ? `· ${t.phone}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setSelectedTenantId(selectedTenantId === t.id ? null : t.id)
                        }
                      >
                        + Add User
                      </Button>
                      <Button
                        size="sm"
                        variant={t.isActive ? "destructive" : "default"}
                        onClick={() => toggleActive(t)}
                      >
                        {t.isActive ? "Suspend" : "Activate"}
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                    <span>Vouchers: <strong>{t._count.vouchers}</strong></span>
                    <span>Parties: <strong>{t._count.parties}</strong></span>
                    <span>Phones (IMEIs): <strong>{t._count.phoneUnits}</strong></span>
                  </div>

                  <div className="border-t pt-2">
                    <div className="text-xs font-semibold text-muted-foreground mb-1.5">
                      Users ({t.users.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {t.users.map((u) => (
                        <div
                          key={u.id}
                          className="text-xs px-2.5 py-1 rounded-md bg-muted border flex items-center gap-1.5"
                        >
                          <span className="font-mono font-semibold">{u.username}</span>
                          <span className="text-muted-foreground">({u.role})</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {selectedTenantId === t.id && (
                    <form
                      onSubmit={handleAddUser}
                      className="border-t pt-3 grid grid-cols-1 sm:grid-cols-5 gap-2 items-end"
                    >
                      <div>
                        <Label className="text-xs">Username</Label>
                        <Input
                          value={newUsername}
                          onChange={(e) => setNewUsername(e.target.value)}
                          placeholder="username"
                          required
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Name</Label>
                        <Input
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          placeholder="Full Name"
                          required
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Role</Label>
                        <SearchableSelect
                          value={newRole}
                          onValueChange={(v) =>
                            setNewRole(
                              v as "OWNER" | "ACCOUNTANT" | "COUNTER_STAFF"
                            )
                          }
                          options={[
                            { value: "OWNER", label: "OWNER" },
                            { value: "ACCOUNTANT", label: "ACCOUNTANT" },
                            { value: "COUNTER_STAFF", label: "COUNTER_STAFF" },
                          ]}
                          clearable={false}
                          minDropdownWidth={220}
                          searchPlaceholder="Search role..."
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Password</Label>
                        <Input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Password"
                          required
                        />
                      </div>
                      <Button type="submit" size="sm" className="h-9">
                        Save User
                      </Button>
                    </form>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
