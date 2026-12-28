'use client';

import React, { useRef, useState } from 'react';
import { Printer, Download, Image as ImageIcon, Share2, X, FileText } from 'lucide-react';
import { toPng } from 'html-to-image';
import jsPDF from 'jspdf';
import { COMPANY_INFO, DEVELOPER_CREDIT, formatDateDisplay, formatPKR } from '@/lib/constants';

export interface RoznamchaReceiptData {
  id: string;
  receipt_no: string;
  trip_number: string;
  date: string;
  vehicle_no: string;
  vehicle_ownership: string;
  driver_name: string;
  project_name?: string;
  loading_location?: string;
  unloading_location?: string;
  material_name: string;
  quantity_tons: number;
  rate: number;
  base_trip_amount: number;
  diesel_litres: number;
  diesel_rate: number;
  diesel_expense: number;
  driver_expense: number;
  food_expense: number;
  toll_tax: number;
  loading_unloading_expense: number;
  other_expenses: number;
  total_expenses: number;
  total_chargeable_expenses: number;
  total_internal_expenses: number;
  discount: number;
  receipt_net_total: number;
  customer_type: string;
  customer_name: string;
  customer_phone?: string;
  payment_method: string;
  amount_received: number;
  remaining_due: number;
  advance_amount: number;
  payment_status: string;
  remarks?: string;
  created_at?: string;
}

interface ThermalReceiptModalProps {
  receipt: RoznamchaReceiptData | null;
  logoUrl: string;
  companyName: string;
  companyLocation: string;
  companyPhone: string;
  defaultPaperWidth?: '80mm' | '58mm' | 'A4';
  onClose: () => void;
}

export default function ThermalReceiptModal({
  receipt,
  logoUrl,
  companyName,
  companyLocation,
  companyPhone,
  defaultPaperWidth = '80mm',
  onClose,
}: ThermalReceiptModalProps) {
  const [paperSize, setPaperSize] = useState<'80mm' | '58mm' | 'A4'>(defaultPaperWidth);
  const [busy, setBusy] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);

  if (!receipt) return null;

  const cName = companyName || COMPANY_INFO.name;
  const cLoc = companyLocation || COMPANY_INFO.shortLocation;
  const cPhone = companyPhone || COMPANY_INFO.phone;
  const cLogo = logoUrl || COMPANY_INFO.defaultLogoPath;

  const widthClass =
    paperSize === '58mm'
      ? 'w-[225px] text-[10.5px]'
      : paperSize === '80mm'
      ? 'w-[305px] text-[12px]'
      : 'w-full max-w-[640px] text-sm';

  const expenseRows = [
    {
      label: receipt.diesel_litres > 0 ? `Diesel (${receipt.diesel_litres}L)` : 'Diesel',
      amount: Number(receipt.diesel_expense || 0),
    },
    { label: 'Driver', amount: Number(receipt.driver_expense || 0) },
    { label: 'Food', amount: Number(receipt.food_expense || 0) },
    { label: 'Toll', amount: Number(receipt.toll_tax || 0) },
    { label: 'Loading/Unloading', amount: Number(receipt.loading_unloading_expense || 0) },
    { label: 'Other', amount: Number(receipt.other_expenses || 0) },
  ].filter((e) => e.amount > 0);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPNG = async () => {
    if (!receiptRef.current) return;
    setBusy(true);
    try {
      const dataUrl = await toPng(receiptRef.current, {
        cacheBust: true,
        backgroundColor: '#ffffff',
        pixelRatio: 2,
      });
      const link = document.createElement('a');
      link.download = `${receipt.receipt_no}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPDF = async () => {
    setBusy(true);
    try {
      const isA4 = paperSize === 'A4';
      const pdfWidth = isA4 ? 210 : paperSize === '58mm' ? 58 : 80;
      const pdfHeight = isA4 ? 297 : 220;
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [pdfWidth, pdfHeight],
      });

      const margin = isA4 ? 15 : 4;
      const centerX = pdfWidth / 2;
      let y = isA4 ? 16 : 8;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isA4 ? 16 : paperSize === '58mm' ? 9 : 11);
      doc.text(cName, centerX, y, { align: 'center' });
      y += isA4 ? 6 : 4.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isA4 ? 10 : 7.5);
      doc.text(cLoc, centerX, y, { align: 'center' });
      y += 4;
      doc.text(`Phone: ${cPhone}`, centerX, y, { align: 'center' });
      y += 5;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isA4 ? 12 : 9);
      doc.text('DAILY ROZNAMCHA', centerX, y, { align: 'center' });
      y += 4;
      doc.line(margin, y, pdfWidth - margin, y);
      y += 4.5;

      const addKV = (k: string, v: string, bold = false) => {
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(isA4 ? 10 : paperSize === '58mm' ? 7 : 8);
        doc.text(k, margin, y);
        doc.text(v, pdfWidth - margin, y, { align: 'right' });
        y += isA4 ? 5.5 : 4.2;
      };

      addKV('Receipt No:', receipt.receipt_no, true);
      addKV('Trip No:', receipt.trip_number);
      addKV('Date:', formatDateDisplay(receipt.date));
      doc.line(margin, y - 1.5, pdfWidth - margin, y - 1.5);
      y += 2;

      addKV('Vehicle No:', `${receipt.vehicle_no} (${receipt.vehicle_ownership})`);
      addKV('Driver:', receipt.driver_name);
      addKV('Customer:', receipt.customer_name || 'Walk-in Customer');
      addKV('Customer Type:', receipt.customer_type);
      addKV('Material:', receipt.material_name);
      addKV('Quantity:', `${receipt.quantity_tons} Tons`);
      doc.line(margin, y - 1.5, pdfWidth - margin, y - 1.5);
      y += 2;

      addKV('Base Trip Amount', formatPKR(receipt.base_trip_amount), true);

      if (expenseRows.length > 0) {
        y += 1;
        doc.setFont('helvetica', 'bold');
        doc.text('Expenses:', margin, y);
        y += isA4 ? 5 : 4;
        for (const exp of expenseRows) {
          addKV(`  ${exp.label}`, formatPKR(exp.amount));
        }
      }

      doc.line(margin, y - 1.5, pdfWidth - margin, y - 1.5);
      y += 2;
      addKV('Total Expenses', formatPKR(receipt.total_expenses), true);
      if (Number(receipt.discount || 0) > 0) {
        addKV('Discount', `- ${formatPKR(receipt.discount)}`);
      }
      addKV('RECEIPT NET TOTAL', formatPKR(receipt.receipt_net_total), true);
      y += 1;
      addKV('Payment Method:', receipt.payment_method);
      addKV('Amount Received', formatPKR(receipt.amount_received));
      if (Number(receipt.remaining_due || 0) > 0) {
        addKV('REMAINING DUE', formatPKR(receipt.remaining_due), true);
      } else if (Number(receipt.advance_amount || 0) > 0) {
        addKV('ADVANCE', formatPKR(receipt.advance_amount), true);
      } else {
        addKV('REMAINING DUE', 'Rs. 0', true);
      }
      addKV('Payment Status:', String(receipt.payment_status).toUpperCase(), true);

      y += 4;
      doc.line(margin, y, pdfWidth - margin, y);
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isA4 ? 9 : 7);
      doc.text('Customer Signature', margin, y);
      doc.text('Authorized Signature', pdfWidth - margin, y, { align: 'right' });
      y += 6;
      doc.line(margin, y, pdfWidth - margin, y);
      y += 4.5;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isA4 ? 9 : 6.8);
      doc.text(DEVELOPER_CREDIT.fullLine, centerX, y, { align: 'center' });

      doc.save(`${receipt.receipt_no}-${paperSize}.pdf`);
    } finally {
      setBusy(false);
    }
  };

  const handleWhatsAppShare = () => {
    const expLines = expenseRows.map((e) => `  • ${e.label}: ${formatPKR(e.amount)}`).join('\n');
    const dueOrAdv =
      Number(receipt.remaining_due) > 0
        ? `REMAINING DUE: ${formatPKR(receipt.remaining_due)}`
        : Number(receipt.advance_amount) > 0
        ? `ADVANCE: ${formatPKR(receipt.advance_amount)}`
        : `REMAINING DUE: Rs. 0`;

    const msg = [
      `*${cName}*`,
      `${cLoc} | ${cPhone}`,
      `----------------------------`,
      `*DAILY ROZNAMCHA*`,
      `Receipt No: ${receipt.receipt_no}`,
      `Date: ${formatDateDisplay(receipt.date)}`,
      `Vehicle: ${receipt.vehicle_no} | Driver: ${receipt.driver_name}`,
      `Customer: ${receipt.customer_name} (${receipt.customer_type})`,
      `Material: ${receipt.material_name} (${receipt.quantity_tons} Tons)`,
      `----------------------------`,
      `Base Trip Amount: ${formatPKR(receipt.base_trip_amount)}`,
      expLines ? `Expenses:\n${expLines}` : '',
      `Total Expenses: ${formatPKR(receipt.total_expenses)}`,
      `*RECEIPT NET TOTAL: ${formatPKR(receipt.receipt_net_total)}*`,
      `Payment Method: ${receipt.payment_method}`,
      `Amount Received: ${formatPKR(receipt.amount_received)}`,
      `*${dueOrAdv}*`,
      `Payment Status: ${String(receipt.payment_status).toUpperCase()}`,
      `----------------------------`,
      DEVELOPER_CREDIT.fullLine,
    ]
      .filter(Boolean)
      .join('\n');

    const phone = (receipt.customer_phone || '').replace(/[^0-9]/g, '');
    const waUrl = phone
      ? `https://wa.me/${phone.startsWith('0') ? '92' + phone.slice(1) : phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[95vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="bg-navy-800 text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-gold-400 shrink-0" />
            <div className="truncate">
              <h3 className="font-bold text-sm truncate">Thermal Receipt — {receipt.receipt_no}</h3>
              <p className="text-[11px] text-navy-200">Ready for 80mm, 58mm & A4 Printing</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-navy-700 text-navy-200 hover:text-white"
            aria-label="Close receipt preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Paper Width Selector & Action Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
            {(['80mm', '58mm', 'A4'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setPaperSize(sz)}
                className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                  paperSize === sz
                    ? 'bg-navy-800 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-navy-800 hover:bg-navy-700 text-white text-xs font-bold rounded-lg"
            >
              <Printer className="w-3.5 h-3.5 text-gold-400" />
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gold-500 hover:bg-gold-600 text-navy-950 text-xs font-bold rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadPNG}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-lg"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              PNG
            </button>
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg"
            >
              <Share2 className="w-3.5 h-3.5" />
              WhatsApp
            </button>
          </div>
        </div>

        {/* Printable Receipt Body */}
        <div className="flex-1 overflow-y-auto p-4 bg-slate-200/70 flex justify-center">
          <div
            id="thermal-print-area"
            ref={receiptRef}
            className={`${widthClass} bg-white text-black font-mono p-4 shadow-md border border-slate-300 mx-auto`}
          >
            {/* Company Logo & Header */}
            <div className="text-center border-b border-dashed border-slate-400 pb-2.5 mb-2.5">
              <img
                src={cLogo}
                alt={cName}
                className="w-16 h-16 mx-auto mb-1.5 object-contain"
              />
              <div className="font-sans font-black text-sm tracking-wide leading-tight uppercase">
                {cName}
              </div>
              <div className="text-[11px]">{cLoc}</div>
              <div className="text-[11px] font-bold">{cPhone}</div>
              <div className="mt-2 py-0.5 bg-navy-800 text-white font-sans font-bold text-xs tracking-widest uppercase">
                DAILY ROZNAMCHA
              </div>
            </div>

            {/* Receipt Metadata */}
            <div className="space-y-0.5 border-b border-dashed border-slate-400 pb-2 mb-2">
              <div className="flex justify-between">
                <span>Receipt No:</span>
                <span className="font-bold">{receipt.receipt_no}</span>
              </div>
              <div className="flex justify-between">
                <span>Trip No:</span>
                <span>{receipt.trip_number}</span>
              </div>
              <div className="flex justify-between">
                <span>Date:</span>
                <span>{formatDateDisplay(receipt.date)}</span>
              </div>
              {receipt.created_at && (
                <div className="flex justify-between">
                  <span>Time:</span>
                  <span>{new Date(receipt.created_at).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              )}
            </div>

            {/* Vehicle, Driver, Customer & Material */}
            <div className="space-y-0.5 border-b border-dashed border-slate-400 pb-2 mb-2">
              <div className="flex justify-between">
                <span>Vehicle No:</span>
                <span className="font-bold">{receipt.vehicle_no} ({receipt.vehicle_ownership})</span>
              </div>
              <div className="flex justify-between">
                <span>Driver:</span>
                <span>{receipt.driver_name}</span>
              </div>
              <div className="flex justify-between">
                <span>Customer:</span>
                <span className="font-bold">{receipt.customer_name || 'Walk-in Customer'}</span>
              </div>
              <div className="flex justify-between">
                <span>Customer Type:</span>
                <span>{receipt.customer_type}</span>
              </div>
              <div className="flex justify-between">
                <span>Material:</span>
                <span>{receipt.material_name}</span>
              </div>
              <div className="flex justify-between">
                <span>Quantity:</span>
                <span>{receipt.quantity_tons} Tons</span>
              </div>
              {receipt.project_name && (
                <div className="flex justify-between">
                  <span>Project:</span>
                  <span>{receipt.project_name}</span>
                </div>
              )}
            </div>

            {/* Base Trip & Full Expense Breakdown */}
            <div className="space-y-1 border-b border-dashed border-slate-400 pb-2 mb-2">
              <div className="flex justify-between font-bold">
                <span>Base Trip Amount</span>
                <span>{formatPKR(receipt.base_trip_amount)}</span>
              </div>

              {expenseRows.length > 0 && (
                <div className="pt-1">
                  <div className="font-bold underline text-[11px] mb-0.5">Expenses:</div>
                  {expenseRows.map((exp) => (
                    <div key={exp.label} className="flex justify-between pl-2">
                      <span>{exp.label}</span>
                      <span>{formatPKR(exp.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Totals & Payment */}
            <div className="space-y-1 border-b border-dashed border-slate-400 pb-2 mb-2">
              <div className="flex justify-between font-bold">
                <span>Total Expenses</span>
                <span>{formatPKR(receipt.total_expenses)}</span>
              </div>
              {Number(receipt.total_internal_expenses || 0) > 0 && (
                <div className="flex justify-between text-[10px] text-slate-600">
                  <span>(Internal Non-Billable)</span>
                  <span>-{formatPKR(receipt.total_internal_expenses)}</span>
                </div>
              )}
              {Number(receipt.discount || 0) > 0 && (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>-{formatPKR(receipt.discount)}</span>
                </div>
              )}
              <div className="flex justify-between font-black text-sm pt-1 border-t border-slate-300">
                <span>RECEIPT NET TOTAL</span>
                <span>{formatPKR(receipt.receipt_net_total)}</span>
              </div>
              <div className="flex justify-between pt-1">
                <span>Payment Method:</span>
                <span className="font-bold">{receipt.payment_method}</span>
              </div>
              <div className="flex justify-between">
                <span>Amount Received</span>
                <span className="font-bold">{formatPKR(receipt.amount_received)}</span>
              </div>

              {Number(receipt.remaining_due || 0) > 0 ? (
                <div className="flex justify-between font-black text-sm">
                  <span>REMAINING DUE</span>
                  <span>{formatPKR(receipt.remaining_due)}</span>
                </div>
              ) : Number(receipt.advance_amount || 0) > 0 ? (
                <div className="flex justify-between font-black text-sm">
                  <span>ADVANCE</span>
                  <span>{formatPKR(receipt.advance_amount)}</span>
                </div>
              ) : (
                <div className="flex justify-between font-bold">
                  <span>REMAINING DUE</span>
                  <span>Rs. 0</span>
                </div>
              )}

              <div className="flex justify-between pt-0.5 font-bold">
                <span>Payment Status:</span>
                <span className="uppercase px-1.5 py-0.5 border border-black">
                  {receipt.payment_status}
                </span>
              </div>
            </div>

            {/* Signatures */}
            <div className="flex justify-between pt-5 pb-2 border-b border-dashed border-slate-400 text-[10px]">
              <div className="border-t border-black pt-0.5">Customer Signature</div>
              <div className="border-t border-black pt-0.5">Authorized Signature</div>
            </div>

            {/* Mandatory Developer Credit */}
            <div className="pt-2 text-center font-sans font-bold text-[10px] leading-snug">
              {DEVELOPER_CREDIT.fullLine}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
