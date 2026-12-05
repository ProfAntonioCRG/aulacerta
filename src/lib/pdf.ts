import PDFDocument from "pdfkit";

import { BRAND } from "@/lib/brand";
import { getBrandPdfImage } from "@/lib/brand-server";

export type PdfCell = { label: string; color: string | null };
export type PdfGrid = {
  title: string;
  subtitle?: string;
  rows: { label: string; sub: string; cells: (PdfCell | null)[] }[];
};
export type PdfInput = {
  schoolName: string;
  year: string;
  title: string;
  footer: string;
  weekdayLabels: string[];
  summary: string[];
  grids: PdfGrid[];
};

export async function buildPdf(input: PdfInput): Promise<Buffer> {
  const logo = await getBrandPdfImage();
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 28,
    bufferPages: true,
    info: {
      Title: `${BRAND.name} — ${input.title}`,
      Author: input.schoolName,
      Creator: `${BRAND.name} · ${BRAND.credits}`,
      Subject: BRAND.slogan,
    },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const width = doc.page.width;
  const height = doc.page.height;
  const margin = 28;
  const tableWidth = width - margin * 2;

  // Capa com a identidade do aplicativo e os dados da escola preservados.
  doc.rect(0, 0, width, height).fill("#071a33");
  doc.image(logo, (width - 290) / 2, 40, { fit: [290, 160], align: "center", valign: "center" });
  doc.fillColor("#a7db8b").font("Helvetica-Bold").fontSize(10).text("HORÁRIOS ESCOLARES", 60, 223, {
    width: width - 120, align: "center", characterSpacing: 2,
  });
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(27).text(input.schoolName, 60, 254, {
    width: width - 120, height: 66, align: "center", ellipsis: true,
  });
  doc.fillColor("#cad7e8").font("Helvetica").fontSize(13).text(input.title, 70, 327, {
    width: width - 140, height: 45, align: "center", ellipsis: true,
  });
  doc.fontSize(11).fillColor("#94a3b8").text(`Ano letivo ${input.year}`, 60, 378, {
    width: width - 120, align: "center",
  });
  let summaryY = 414;
  for (const line of input.summary) {
    doc.fontSize(9).fillColor("#bdcce0").text(line, 60, summaryY, { width: width - 120, align: "center" });
    summaryY += 18;
  }
  doc.fillColor("#a7db8b").fontSize(10).text(BRAND.slogan, 60, 497, { width: width - 120, align: "center" });

  const firstCol = 96;
  const colWidth = (tableWidth - firstCol) / Math.max(1, input.weekdayLabels.length);
  const rowHeight = 35;
  const headHeight = 24;

  function pageHeader(grid: PdfGrid) {
    doc.image(logo, width - 160, 16, { fit: [125, 61], align: "right", valign: "center" });
    doc.font("Helvetica-Bold").fontSize(11).fillColor("#082a59").text(input.schoolName, margin, 27, { width: tableWidth - 150, height: 20, ellipsis: true });
    doc.font("Helvetica").fontSize(8).fillColor("#64748b").text(`Ano letivo ${input.year} · ${BRAND.name}`, margin, 46, { width: tableWidth - 150 });
    doc.moveTo(margin, 80).lineTo(width - margin, 80).lineWidth(0.8).strokeColor("#dce5ee").stroke();
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#0f172a").text(grid.title, margin, 93, { width: tableWidth, height: 18, ellipsis: true });
    if (grid.subtitle) doc.font("Helvetica").fontSize(9).fillColor("#64748b").text(grid.subtitle, margin, 114, { width: tableWidth, height: 14, ellipsis: true });
    return 140;
  }

  function tableHeader(top: number) {
    doc.rect(margin, top, tableWidth, headHeight).fill("#082a59");
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#ffffff").text("Horário", margin + 7, top + 8, { width: firstCol - 14, height: 13 });
    input.weekdayLabels.forEach((label, i) => {
      doc.text(label, margin + firstCol + i * colWidth + 5, top + 8, { width: colWidth - 10, height: 13, align: "center" });
    });
    return top + headHeight;
  }

  for (const grid of input.grids) {
    doc.addPage();
    let top = tableHeader(pageHeader(grid));
    for (const [index, row] of grid.rows.entries()) {
      if (top + rowHeight > height - 65) {
        doc.addPage();
        top = tableHeader(pageHeader(grid));
      }
      doc.rect(margin, top, tableWidth, rowHeight).fill(index % 2 === 0 ? "#f4f7fa" : "#ffffff");
      doc.rect(margin, top, tableWidth, rowHeight).lineWidth(0.5).strokeColor("#d5dee8").stroke();
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#0f172a").text(row.label, margin + 6, top + 7, { width: firstCol - 12, height: 12, ellipsis: true });
      doc.font("Helvetica").fontSize(7.5).fillColor("#64748b").text(row.sub, margin + 6, top + 20, { width: firstCol - 12, height: 10, ellipsis: true });
      row.cells.forEach((cell, i) => {
        const x = margin + firstCol + i * colWidth;
        doc.rect(x, top, colWidth, rowHeight).lineWidth(0.5).strokeColor("#d5dee8").stroke();
        if (!cell) return;
        if (cell.color) doc.rect(x + 2, top + 3, 3, rowHeight - 6).fill(cell.color);
        doc.font("Helvetica").fontSize(8).fillColor("#0f172a").text(cell.label, x + 9, top + 7, {
          width: colWidth - 15, height: rowHeight - 12, align: "center", ellipsis: true,
        });
      });
      top += rowHeight;
    }
  }

  // Carimba os créditos em todas as páginas sem afetar a paginação da grade.
  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index++) {
    doc.switchToPage(index);
    const originalBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    if (index === 0) {
      doc.font("Helvetica").fontSize(8).fillColor("#94a3b8").text(BRAND.credits, margin, height - 41, { width: tableWidth, height: 12, align: "center" });
    } else {
      doc.moveTo(margin, height - 45).lineTo(width - margin, height - 45).lineWidth(0.5).strokeColor("#dce5ee").stroke();
      doc.font("Helvetica").fontSize(7.5).fillColor("#64748b").text(`${BRAND.name} · ${BRAND.credits}`, margin, height - 34, { width: tableWidth - 72, height: 12 });
      doc.text(`${index + 1} / ${range.count}`, width - margin - 60, height - 34, { width: 60, height: 12, align: "right" });
    }
    doc.page.margins.bottom = originalBottom;
  }

  doc.end();
  return finished;
}
