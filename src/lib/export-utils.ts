"use client";

import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export function exportToExcel(
  filename: string,
  sheetName: string,
  rows: Record<string, string | number>[]
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  Object.keys(worksheet).forEach((addr) => {
    if (addr[0] === "!") return;
    const cell = worksheet[addr] as XLSX.CellObject | undefined;
    if (cell && cell.t === "s" && /^\d+$/.test(String(cell.v))) {
      cell.z = "@";
    }
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export function exportToPdf(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  bodyRows: (string | number)[][]
): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  doc.setFillColor(11, 17, 32);
  doc.rect(0, 0, 297, 26, "F");

  doc.setTextColor(248, 250, 252);
  doc.setFontSize(14);
  doc.text("PRODUCTION REPORT MONITORING SYSTEM (PRMS)", 14, 11);

  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(`${title}  |  ${subtitle}`, 14, 19);

  autoTable(doc, {
    startY: 32,
    head: [headers],
    body: bodyRows,
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [241, 245, 249],
    },
  });

  doc.save(`${filename}.pdf`);
}
