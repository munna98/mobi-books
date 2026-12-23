"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Upload } from "lucide-react";

export default function OpeningBalancesPage() {
  const [openingDate, setOpeningDate] = useState("");
  const [xmlContent, setXmlContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  useEffect(() => {
    setOpeningDate(new Date().toISOString().slice(0, 10));
  }, []);

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResultMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/opening-balances/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ xmlContent, openingDate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Import failed");
      } else {
        setResultMsg(
          `Imported ${data.accountsCreated} ledgers, ${data.partiesCreated} parties` +
            (data.openingVoucherNumber
              ? `, and posted Opening Balance voucher ${data.openingVoucherNumber}.`
              : ".")
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setXmlContent(text);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Import Opening Balances</h1>
        <p className="text-sm text-slate-600">
          Import ledger masters, parties, and opening balances from XML.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Upload or Paste Opening Masters XML</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleImport} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Upload XML File</Label>
                <Input type="file" accept=".xml,text/xml" onChange={handleFileUpload} />
              </div>
              <div>
                <Label>Opening Balance Date</Label>
                <Input
                  type="date"
                  value={openingDate}
                  onChange={(e) => setOpeningDate(e.target.value)}
                  required
                />
              </div>
            </div>
            <div>
              <Label>Or Paste XML</Label>
              <Textarea
                rows={8}
                className="font-mono text-xs"
                placeholder='<ENVELOPE>...<LEDGER NAME="Rajesh Mobile"><PARENT>Sundry Debtors</PARENT><OPENINGBALANCE>-15000.00</OPENINGBALANCE></LEDGER>...</ENVELOPE>'
                value={xmlContent}
                onChange={(e) => setXmlContent(e.target.value)}
                required
              />
            </div>
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={busy}>
                <Upload className="w-4 h-4 mr-1.5" />
                {busy ? "Importing..." : "Import Opening Balances"}
              </Button>
              {error && <span className="text-sm text-red-600">{error}</span>}
              {resultMsg && (
                <span className="text-sm text-emerald-700 font-medium">{resultMsg}</span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
