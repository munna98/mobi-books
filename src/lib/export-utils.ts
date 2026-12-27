export interface ExportSection {
  title: string;
  sheetName?: string;
  headers: string[];
  columnAligns?: ("left" | "right" | "center")[];
  rows: (string | number)[][];
  excelRows?: (string | number)[][];
  summary?: { label: string; value: string }[];
  emptyMessage?: string;
}

export interface ExportDocument {
  title: string;
  subtitle?: string;
  filename: string;
  orientation?: "portrait" | "landscape";
  meta?: { label: string; value: string }[];
  sections: ExportSection[];
}

export function paiseToNumber(paiseStr: string): number {
  const n = BigInt(paiseStr || "0");
  const neg = n < 0n;
  const abs = neg ? -n : n;
  const whole = Number(abs / 100n);
  const frac = Number(abs % 100n) / 100;
  const val = whole + frac;
  return neg ? -val : val;
}

export function fmtPaisePdf(paiseStr: string, zeroAsDash = false): string {
  const n = BigInt(paiseStr || "0");
  if (zeroAsDash && n === 0n) return "-";
  const neg = n < 0n;
  const abs = neg ? -n : n;
  const rupees = Number(abs / 100n).toLocaleString("en-IN");
  const rem = (abs % 100n).toString().padStart(2, "0");
  return `${neg ? "-" : ""}Rs. ${rupees}.${rem}`;
}

export function fmtBalancePdf(paiseStr: string): string {
  const n = BigInt(paiseStr || "0");
  if (n === 0n) return "Rs. 0.00";
  const side = n > 0n ? "Dr" : "Cr";
  const abs = n < 0n ? -n : n;
  const rupees = Number(abs / 100n).toLocaleString("en-IN");
  const rem = (abs % 100n).toString().padStart(2, "0");
  return `Rs. ${rupees}.${rem} ${side}`;
}

function sanitizeSheetName(raw: string, usedNames: Set<string>): string {
  const cleaned = raw.replace(/[\\/?*\[\]:]/g, " ").trim().slice(0, 31) || "Sheet";
  let candidate = cleaned;
  let idx = 2;
  while (usedNames.has(candidate)) {
    const suffix = ` (${idx})`;
    candidate = cleaned.slice(0, 31 - suffix.length) + suffix;
    idx++;
  }
  usedNames.add(candidate);
  return candidate;
}

export async function exportToExcel(doc: ExportDocument): Promise<void> {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  for (const section of doc.sections) {
    const sheetName = sanitizeSheetName(section.sheetName || section.title, usedNames);
    const aoa: (string | number)[][] = [];

    aoa.push([doc.title]);
    if (doc.subtitle) aoa.push([doc.subtitle]);
    if (doc.meta && doc.meta.length > 0) {
      for (const m of doc.meta) {
        aoa.push([m.label, m.value]);
      }
    }
    aoa.push(["Generated On", new Date().toLocaleString("en-IN")]);
    aoa.push([]);
    aoa.push([section.title]);
    aoa.push(section.headers);

    const dataRows = section.excelRows ?? section.rows;
    if (dataRows.length === 0) {
      aoa.push([section.emptyMessage || "No records"]);
    } else {
      for (const row of dataRows) {
        aoa.push(row);
      }
    }

    if (section.summary && section.summary.length > 0) {
      aoa.push([]);
      for (const s of section.summary) {
        aoa.push([s.label, s.value]);
      }
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const colCount = Math.max(
      section.headers.length,
      ...dataRows.map((r) => r.length),
      2
    );
    ws["!cols"] = Array.from({ length: colCount }, (_, colIdx) => {
      let maxLen = 12;
      for (const row of aoa) {
        const cell = row[colIdx];
        if (cell !== undefined && cell !== null) {
          const len = String(cell).length + 2;
          if (len > maxLen) maxLen = Math.min(len, 45);
        }
      }
      return { wch: maxLen };
    });

    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  const file = doc.filename.endsWith(".xlsx") ? doc.filename : `${doc.filename}.xlsx`;
  XLSX.writeFile(wb, file);
}

export async function exportToPdf(doc: ExportDocument): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const autoTableModule = await import("jspdf-autotable");
  const autoTable = autoTableModule.default;

  const pdf = new jsPDF({
    orientation: doc.orientation || "portrait",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 36;
  let y = 40;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text(doc.title, margin, y);
  y += 18;

  if (doc.subtitle) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    pdf.setTextColor(90, 95, 105);
    const lines = pdf.splitTextToSize(doc.subtitle, pageWidth - margin * 2);
    pdf.text(lines, margin, y);
    y += lines.length * 12 + 4;
  }

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(100, 105, 115);
  const metaParts: string[] = [];
  if (doc.meta) {
    for (const m of doc.meta) {
      metaParts.push(`${m.label}: ${m.value}`);
    }
  }
  metaParts.push(`Generated: ${new Date().toLocaleString("en-IN")}`);
  const metaLines = pdf.splitTextToSize(metaParts.join("   |   "), pageWidth - margin * 2);
  pdf.text(metaLines, margin, y);
  y += metaLines.length * 11 + 8;

  pdf.setDrawColor(210, 214, 220);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 14;

  for (let sIdx = 0; sIdx < doc.sections.length; sIdx++) {
    const section = doc.sections[sIdx];
    const pageHeight = pdf.internal.pageSize.getHeight();
    if (y > pageHeight - 90) {
      pdf.addPage();
      y = 40;
    }

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(20, 25, 35);
    pdf.text(section.title, margin, y);
    y += 8;

    const columnStyles: Record<number, { halign: "left" | "right" | "center" }> = {};
    if (section.columnAligns) {
      section.columnAligns.forEach((align, idx) => {
        columnStyles[idx] = { halign: align };
      });
    }

    const bodyRows =
      section.rows.length > 0
        ? section.rows.map((r) => r.map((c) => String(c)))
        : [[section.emptyMessage || "No records"]];

    autoTable(pdf, {
      startY: y,
      head: [section.headers],
      body: bodyRows,
      margin: { left: margin, right: margin },
      styles: {
        font: "helvetica",
        fontSize: 8.5,
        cellPadding: 5,
        textColor: [30, 35, 45],
        lineColor: [225, 228, 234],
        lineWidth: 0.4,
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8.5,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles,
      didDrawPage: () => {
        // Footer page number added below after all sections
      },
    });

    const lastTable = (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
    y = (lastTable?.finalY ?? y + 20) + 12;

    if (section.summary && section.summary.length > 0) {
      if (y > pdf.internal.pageSize.getHeight() - 50) {
        pdf.addPage();
        y = 40;
      }
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.setTextColor(30, 41, 59);
      for (const item of section.summary) {
        pdf.text(`${item.label}: ${item.value}`, margin, y);
        y += 13;
      }
      y += 6;
    }

    if (sIdx < doc.sections.length - 1) {
      y += 6;
    }
  }

  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(130, 135, 145);
    const pHeight = pdf.internal.pageSize.getHeight();
    pdf.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pHeight - 18, {
      align: "right",
    });
  }

  const file = doc.filename.endsWith(".pdf") ? doc.filename : `${doc.filename}.pdf`;
  pdf.save(file);
}
