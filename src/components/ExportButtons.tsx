"use client";

import { useState } from "react";
import { FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExportDocument, exportToExcel, exportToPdf } from "@/lib/export-utils";

interface ExportButtonsProps {
  getDocument: () => ExportDocument | null;
  disabled?: boolean;
  size?: "sm" | "default";
}

export function ExportButtons({
  getDocument,
  disabled = false,
  size = "sm",
}: ExportButtonsProps) {
  const [exporting, setExporting] = useState<"pdf" | "excel" | null>(null);

  async function handleExport(type: "pdf" | "excel") {
    const doc = getDocument();
    if (!doc) return;
    setExporting(type);
    try {
      if (type === "pdf") {
        await exportToPdf(doc);
      } else {
        await exportToExcel(doc);
      }
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="inline-flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size={size}
        disabled={disabled || exporting !== null}
        onClick={() => handleExport("pdf")}
        title="Export as PDF"
      >
        <FileText className="w-4 h-4 mr-1.5 text-rose-600" />
        {exporting === "pdf" ? "Exporting..." : "PDF"}
      </Button>
      <Button
        type="button"
        variant="outline"
        size={size}
        disabled={disabled || exporting !== null}
        onClick={() => handleExport("excel")}
        title="Export as Excel (.xlsx)"
      >
        <FileSpreadsheet className="w-4 h-4 mr-1.5 text-emerald-600" />
        {exporting === "excel" ? "Exporting..." : "Excel"}
      </Button>
    </div>
  );
}
