"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, X } from "lucide-react";
import { toast } from "@/components/ui/toaster";

export interface CreatedParty {
  id: string;
  name: string;
  partyType: string;
  phone: string | null;
  gstin: string | null;
  stateCode: string;
  address: string | null;
}

interface QuickCreatePartyModalProps {
  partyType: "CUSTOMER" | "SUPPLIER";
  buttonLabel?: string;
  onCreated: (party: CreatedParty) => void;
}

export function QuickCreatePartyModal({
  partyType,
  buttonLabel,
  onCreated,
}: QuickCreatePartyModalProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [stateCode, setStateCode] = useState("32");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entityLabel = partyType === "CUSTOMER" ? "Customer" : "Supplier";

  function resetForm() {
    setName("");
    setPhone("");
    setGstin("");
    setStateCode("32");
    setAddress("");
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!name.trim()) {
      setError(`${entityLabel} name is required.`);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/parties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          partyType,
          phone: phone.trim() || undefined,
          gstin: gstin.trim() || undefined,
          stateCode: stateCode.trim() || "32",
          address: address.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || `Failed to create ${entityLabel.toLowerCase()}`;
        setError(msg);
        toast.error(`Could not create ${entityLabel.toLowerCase()}`, msg);
        return;
      }
      toast.success(`${entityLabel} "${data.party.name}" added`);
      onCreated(data.party);
      resetForm();
      setOpen(false);
    } catch {
      setError("Network error while creating party.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-10 shrink-0 gap-1.5"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <UserPlus className="w-4 h-4" />
        {buttonLabel ?? `New ${entityLabel}`}
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => !saving && setOpen(false)}
          >
            <div
              className="w-full max-w-md rounded-xl bg-card text-card-foreground border border-border p-5 shadow-xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">
                  Add New {entityLabel}
                </h2>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setOpen(false)}
                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {error && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <Label className="text-xs">{entityLabel} Name *</Label>
                  <Input
                    autoFocus
                    className="h-9"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      partyType === "CUSTOMER"
                        ? "e.g. Rahul Sharma"
                        : "e.g. Metro Telecom Distributors"
                    }
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Phone</Label>
                    <Input
                      className="h-9"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit mobile"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">State Code</Label>
                    <Input
                      className="h-9"
                      value={stateCode}
                      onChange={(e) => setStateCode(e.target.value)}
                      placeholder="32"
                    />
                  </div>
                </div>

                <div>
                  <Label className="text-xs">GSTIN (optional)</Label>
                  <Input
                    className="h-9 uppercase font-mono"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="e.g. 27AABCU9603R1ZM"
                  />
                </div>

                <div>
                  <Label className="text-xs">Address (optional)</Label>
                  <Input
                    className="h-9"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="City / Shop address"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : `Save ${entityLabel}`}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
