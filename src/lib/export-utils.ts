'use client';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { COMPANY_INFO, DEVELOPER_CREDIT } from './constants';

export async function exportTableToPDF(params: {
  title: string;
  subtitle?: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  filename: string;
  companyName?: string;
  companyPhone?: string;
  companyLocation?: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const cName = params.companyName || COMPANY_INFO.name;
  const cLoc = params.companyLocation || COMPANY_INFO.location;
  const cPhone = params.companyPhone || COMPANY_INFO.phone;

  // Navy Header Banner
  doc.setFillColor(15, 37, 68);
  doc.rect(0, 0, 297, 26, 'F');
  doc.setTextColor(245, 184, 46);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(cName, 14, 11);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${cLoc}  |  Phone: ${cPhone}`, 14, 17);
  doc.text(`Report: ${params.title}${params.subtitle ? ` — ${params.subtitle}` : ''}`, 14, 22.5);

  doc.setFontSize(8.5);
  doc.text(`Printed: ${new Date().toLocaleString('en-PK')}`, 283, 22.5, { align: 'right' });

  autoTable(doc, {
    startY: 30,
    head: [params.columns],
    body: params.rows,
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 37, 68], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didDrawPage: (data) => {
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(80, 90, 105);
      doc.text(DEVELOPER_CREDIT.fullLine, 14, pageHeight - 6);
      doc.text(`Page ${data.pageNumber}`, 283, pageHeight - 6, { align: 'right' });
    },
  });

  doc.save(params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`);
}

export async function exportTableToExcel(params: {
  sheetName: string;
  title: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  filename: string;
  companyName?: string;
  companyPhone?: string;
}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(params.sheetName.slice(0, 31));

  ws.addRow([params.companyName || COMPANY_INFO.name]);
  ws.addRow([`${COMPANY_INFO.location} | Phone: ${params.companyPhone || COMPANY_INFO.phone}`]);
  ws.addRow([params.title]);
  ws.addRow([]);

  const headerRow = ws.addRow(params.columns);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2544' } };
  });

  params.rows.forEach((r) => ws.addRow(r));
  ws.addRow([]);
  ws.addRow([DEVELOPER_CREDIT.fullLine]);

  ws.columns.forEach((col) => {
    col.width = 18;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = params.filename.endsWith('.xlsx') ? params.filename : `${params.filename}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
