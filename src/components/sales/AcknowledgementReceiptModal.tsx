import React, { useRef } from 'react';
import { Printer, X, CheckCircle2, Share2, Receipt, Download } from 'lucide-react';
import { AppSettings, AcknowledgementReceipt } from '../../types';
import { formatCurrency, formatChargeableWords, generateWhatsAppLink } from '../../utils/formatters';

interface AcknowledgementReceiptModalProps {
  receipt: AcknowledgementReceipt;
  settings: AppSettings;
  onClose: () => void;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}

/**
 * Builds a pristine, borderless, pure white single-page HTML receipt
 * strictly isolated from application UI and dark overlays.
 * NOTE: Omits GST number per user instructions for payment receipts.
 */
export function generateReceiptStandaloneHtml(
  receipt: AcknowledgementReceipt,
  settings: AppSettings
): string {
  const shopName = (settings.shop_name || 'JOYRAM HARDWARE').trim();
  const address = settings.address || '';
  const phone = settings.phone1 ? `Phone: ${settings.phone1}${settings.phone2 ? ` | ${settings.phone2}` : ''}` : '';
  const isConsolidated = receipt.is_consolidated || (receipt.payments_breakdown && receipt.payments_breakdown.length > 1);
  const remainingDue = receipt.remaining_balance !== undefined ? receipt.remaining_balance : 0;
  const isFullyPaid = remainingDue <= 0.01;

  const breakdownRows = (receipt.payments_breakdown && receipt.payments_breakdown.length > 0)
    ? receipt.payments_breakdown.map((p) => `
        <tr>
          <td style="padding: 6px 10px; border-bottom: 1px dashed #e2e8f0; font-size: 11px; color: #334155;">
            <strong style="color: #0f172a;">${p.mode || 'Cash'}</strong>
            ${p.reference_no ? `<span style="font-family: monospace; color: #64748b; margin-left: 6px;">[${p.reference_no}]</span>` : ''}
            ${p.date ? `<span style="color: #64748b; margin-left: 6px;">(${p.date})</span>` : ''}
            ${p.notes ? `<div style="font-size: 10px; color: #64748b; margin-top: 2px;">${p.notes}</div>` : ''}
          </td>
          <td style="padding: 6px 10px; border-bottom: 1px dashed #e2e8f0; text-align: right; font-family: monospace; font-size: 11px; font-weight: 700; color: #0f172a;">
            ₹${formatCurrency(p.amount)}
          </td>
        </tr>
      `).join('')
    : `
        <tr>
          <td style="padding: 6px 10px; border-bottom: 1px dashed #e2e8f0; font-size: 11px; color: #334155;">
            <strong style="color: #0f172a;">${receipt.payment_mode || 'Cash'}</strong>
            ${receipt.notes ? `<div style="font-size: 10px; color: #64748b; margin-top: 2px;">${receipt.notes}</div>` : ''}
          </td>
          <td style="padding: 6px 10px; border-bottom: 1px dashed #e2e8f0; text-align: right; font-family: monospace; font-size: 11px; font-weight: 700; color: #0f172a;">
            ₹${formatCurrency(receipt.amount_received)}
          </td>
        </tr>
      `;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Payment Receipt - ${receipt.receipt_number}</title>
  <style>
    @page {
      size: auto;
      margin: 10mm 12mm;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff !important;
      color: #0f172a !important;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 11px;
      line-height: 1.4;
      overflow: visible;
      -webkit-font-smoothing: antialiased;
    }
    .receipt-container {
      width: 100%;
      max-width: 650px;
      margin: 0 auto;
      padding: 16px;
      background: #ffffff;
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      page-break-inside: avoid;
    }
    .header-bar {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .shop-title {
      font-size: 17px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #0f172a;
      margin: 0 0 3px 0;
    }
    .shop-info {
      font-size: 10.5px;
      color: #475569;
      line-height: 1.35;
      margin: 0;
      max-width: 380px;
    }
    .receipt-badge {
      text-align: right;
    }
    .badge-label {
      display: inline-block;
      padding: 3px 8px;
      background: #0f172a;
      color: #ffffff;
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      border-radius: 4px;
    }
    .receipt-no {
      font-family: monospace;
      font-size: 11.5px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 4px;
    }
    .receipt-date {
      font-size: 10px;
      color: #475569;
      margin-top: 2px;
    }
    .party-grid {
      display: flex;
      justify-content: space-between;
      padding: 8px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      margin-bottom: 12px;
    }
    .party-label {
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.5px;
      margin-bottom: 2px;
    }
    .party-name {
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 2px 0;
    }
    .party-details {
      font-size: 10px;
      color: #475569;
      line-height: 1.3;
    }
    .status-pill {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }
    .status-paid {
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #a7f3d0;
    }
    .status-partial {
      background: #fffbeb;
      color: #92400e;
      border: 1px solid #fde68a;
    }
    table.breakdown-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      overflow: hidden;
    }
    table.breakdown-table th {
      background: #f1f5f9;
      padding: 7px 10px;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      color: #334155;
      border-bottom: 1.5px solid #cbd5e1;
    }
    .totals-summary {
      width: 100%;
      border-top: 1.5px solid #cbd5e1;
      margin-top: 4px;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 5px 10px;
      font-size: 11px;
    }
    .total-highlight {
      background: #ecfdf5;
      font-weight: 900;
      font-size: 12.5px;
      color: #065f46;
      border-radius: 4px;
      margin: 4px 0;
    }
    .total-due {
      font-weight: 800;
      color: #b91c1c;
      font-size: 11.5px;
    }
    .words-box {
      padding: 8px 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      margin-bottom: 12px;
    }
    .words-label {
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      color: #64748b;
      margin-bottom: 2px;
    }
    .words-text {
      font-size: 11px;
      font-weight: 700;
      font-style: italic;
      color: #0f172a;
      margin: 0;
    }
    .footer-note {
      text-align: center;
      border-top: 1px dashed #cbd5e1;
      padding-top: 8px;
      font-size: 9.5px;
      color: #475569;
      line-height: 1.35;
    }
  </style>
</head>
<body>
  <div class="receipt-container">
    <!-- Header -->
    <div class="header-bar">
      <div>
        <h1 class="shop-title">${shopName}</h1>
        ${address ? `<p class="shop-info">${address}</p>` : ''}
        ${phone ? `<p class="shop-info" style="font-weight: 600; margin-top: 2px;">${phone}</p>` : ''}
      </div>
      <div class="receipt-badge">
        <span class="badge-label">${isConsolidated ? 'Consolidated Receipt' : 'Payment Receipt'}</span>
        <div class="receipt-no">#${receipt.receipt_number}</div>
        <div class="receipt-date"><strong>Date:</strong> ${receipt.payment_date}</div>
      </div>
    </div>

    <!-- Party Info & Status -->
    <div class="party-grid">
      <div>
        <div class="party-label">Received With Thanks From:</div>
        <h2 class="party-name">${receipt.party_name}</h2>
        ${receipt.party_phone ? `<div class="party-details">Phone: ${receipt.party_phone}</div>` : ''}
        ${receipt.party_address ? `<div class="party-details">${receipt.party_address}</div>` : ''}
      </div>
      <div style="text-align: right; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end;">
        <div>
          <div class="party-label">Settlement Type</div>
          <span style="font-weight: 800; font-size: 10.5px; color: #0f172a;">
            ${receipt.invoice_number && receipt.invoice_number !== 'OPENING-DUE'
              ? `Bill #${receipt.invoice_number}`
              : isConsolidated
              ? 'Multi-Payment Settlement'
              : 'Digital Khata / Due Collection'}
          </span>
        </div>
        <span class="status-pill ${isFullyPaid ? 'status-paid' : 'status-partial'}">
          ${isFullyPaid ? '✓ Paid in Full' : 'Partial Payment'}
        </span>
      </div>
    </div>

    <!-- Payments Breakdown Table -->
    <table class="breakdown-table">
      <thead>
        <tr>
          <th style="text-align: left;">Payment Particulars / Mode</th>
          <th style="text-align: right;">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${breakdownRows}
      </tbody>
    </table>

    <!-- Totals Summary Grid -->
    <div class="totals-summary">
      ${receipt.previous_balance !== undefined && receipt.previous_balance > 0 ? `
        <div class="total-row">
          <span style="color: #64748b;">Previous Pending Due / Balance:</span>
          <span style="font-family: monospace; font-weight: 700;">₹${formatCurrency(receipt.previous_balance)}</span>
        </div>
      ` : ''}
      <div class="total-row total-highlight">
        <span>Total Amount Received Now:</span>
        <span style="font-family: monospace;">₹${formatCurrency(receipt.amount_received)}</span>
      </div>
      ${receipt.remaining_balance !== undefined ? `
        <div class="total-row total-due">
          <span>Remaining Balance Due:</span>
          <span style="font-family: monospace;">₹${formatCurrency(remainingDue)}</span>
        </div>
      ` : ''}
    </div>

    <!-- Amount in Words -->
    <div class="words-box">
      <div class="words-label">Amount Received in Words:</div>
      <p class="words-text">${formatChargeableWords(receipt.amount_received)}</p>
    </div>

    <!-- Footer Straight-Line Note -->
    <div class="footer-note">
      <p style="margin: 0 0 2px 0; font-weight: 700; font-style: italic;">
        FOR ${shopName.toUpperCase()} — This is a computer-generated money receipt and does not require a physical signature.
      </p>
      <p style="margin: 0; color: #94a3b8; font-size: 9px;">Thank you for your prompt payment!</p>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Print receipt using an isolated hidden iframe, ensuring zero background UI bleed
 */
export function printReceiptViaIsolatedIframe(receipt: AcknowledgementReceipt, settings: AppSettings): void {
  const html = generateReceiptStandaloneHtml(receipt, settings);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.error('Iframe print failed, falling back:', err);
      window.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1000);
    }
  };

  if (iframe.contentWindow) {
    iframe.contentWindow.onload = triggerPrint;
    setTimeout(triggerPrint, 300);
  } else {
    triggerPrint();
  }
}

export const AcknowledgementReceiptModal: React.FC<AcknowledgementReceiptModalProps> = ({
  receipt,
  settings,
  onClose,
  onToast,
}) => {
  const modalContentRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    printReceiptViaIsolatedIframe(receipt, settings);
  };

  const handleSavePdf = async () => {
    try {
      printReceiptViaIsolatedIframe(receipt, settings);
      if (onToast) onToast('Select "Save as PDF" in your browser print destination.', 'success');
    } catch (err: any) {
      if (onToast) onToast('Error saving PDF: ' + err.message, 'error');
    }
  };

  const handleWhatsAppShare = () => {
    if (!receipt.party_phone) {
      if (onToast) onToast('Party phone number not available for WhatsApp', 'error');
      return;
    }
    const isConsolidated = receipt.is_consolidated || (receipt.payments_breakdown && receipt.payments_breakdown.length > 1);
    const msg =
      `*PAYMENT ACKNOWLEDGEMENT RECEIPT*\n` +
      `From: ${settings.shop_name || 'JOYRAM HARDWARE'}\n` +
      `Receipt No: ${receipt.receipt_number}\n` +
      `Date: ${receipt.payment_date}\n` +
      `Received From: ${receipt.party_name}\n` +
      `Amount Received: ${formatCurrency(receipt.amount_received)} (${receipt.payment_mode || 'Cash'})\n` +
      (receipt.invoice_number ? `Settlement For: Bill #${receipt.invoice_number}\n` : '') +
      (receipt.remaining_balance !== undefined ? `Remaining Due: ${formatCurrency(receipt.remaining_balance)}\n` : '') +
      `Thank you for your payment!`;
    const link = generateWhatsAppLink(receipt.party_phone, msg);
    window.open(link, '_blank');
  };

  const isConsolidated = receipt.is_consolidated || (receipt.payments_breakdown && receipt.payments_breakdown.length > 1);
  const remainingDue = receipt.remaining_balance !== undefined ? receipt.remaining_balance : 0;
  const isFullyPaid = remainingDue <= 0.01;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col my-auto max-h-[95vh]">
        {/* Modal Controls Bar */}
        <div className="no-print px-6 py-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                {isConsolidated ? 'Consolidated Payment Receipt' : 'Payment Acknowledgement Receipt'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Formal Money Receipt for Customer Dues & Advance Collections
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {receipt.party_phone && (
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs border border-emerald-200 dark:border-emerald-800 transition cursor-pointer"
                title="Send Receipt via WhatsApp"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSavePdf}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shadow-md transition cursor-pointer"
              title="Save as PDF (Native Electron PDF)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save as PDF</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/20 transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Receipt</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              title="Close Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Visual Preview */}
        <div className="overflow-y-auto p-6 flex justify-center bg-slate-100/50 dark:bg-slate-950/50">
          <div
            ref={modalContentRef}
            className="bg-white text-slate-900 p-7 rounded-2xl shadow-sm border border-slate-200 w-full max-w-xl text-xs space-y-4"
            style={{
              fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
              color: '#0f172a',
            }}
          >
            {/* Header: Shop Info (NO GSTIN) */}
            <div className="flex justify-between items-start pb-4 border-b-2 border-slate-900">
              <div className="space-y-1">
                <h1 className="text-lg font-black uppercase tracking-tight text-slate-900">
                  {settings.shop_name || 'JOYRAM HARDWARE'}
                </h1>
                <p className="text-slate-600 max-w-xs leading-relaxed text-[11px]">{settings.address}</p>
                <p className="text-slate-600 font-medium text-[11px]">
                  Phone: {settings.phone1} {settings.phone2 ? `| ${settings.phone2}` : ''}
                </p>
              </div>

              <div className="text-right space-y-1">
                <span className="inline-block px-2.5 py-1 rounded bg-slate-900 text-white font-black text-[10px] uppercase tracking-wider">
                  {isConsolidated ? 'Consolidated Receipt' : 'Payment Receipt'}
                </span>
                <p className="font-mono font-bold text-xs text-slate-900 pt-1">
                  #{receipt.receipt_number}
                </p>
                <p className="text-slate-600 text-[11px]">
                  <strong>Date:</strong> {receipt.payment_date}
                </p>
              </div>
            </div>

            {/* Received With Thanks From */}
            <div className="grid grid-cols-2 gap-4 py-2 border-b border-slate-200">
              <div className="space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                  Received With Thanks From:
                </span>
                <h3 className="font-bold text-sm text-slate-900">{receipt.party_name}</h3>
                {receipt.party_phone && (
                  <p className="text-slate-600 text-[11px]">Phone: {receipt.party_phone}</p>
                )}
                {receipt.party_address && (
                  <p className="text-slate-600 text-[11px]">{receipt.party_address}</p>
                )}
              </div>

              <div className="text-right flex flex-col justify-between items-end">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider mb-0.5">
                    Payment Method
                  </span>
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-300 font-black text-xs uppercase tracking-wider">
                    {receipt.payment_mode || 'Cash'}
                  </span>
                </div>

                {isFullyPaid ? (
                  <div className="border border-emerald-600 text-emerald-700 px-2.5 py-1 rounded-lg font-black text-[10px] uppercase tracking-wider inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>PAID IN FULL</span>
                  </div>
                ) : (
                  <div className="border border-amber-500 text-amber-700 px-2 py-0.5 rounded-lg font-bold text-[10px] uppercase tracking-wider">
                    PARTIAL PAYMENT
                  </div>
                )}
              </div>
            </div>

            {/* Payment & Settlement Breakdown Table */}
            <div className="py-1">
              <table className="w-full text-left text-xs border border-slate-300">
                <thead className="bg-slate-100 border-b border-slate-300 text-[10px] uppercase font-bold text-slate-700">
                  <tr>
                    <th className="py-2 px-3">Particulars / Payment Breakdown</th>
                    <th className="py-2 px-3 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {receipt.payments_breakdown && receipt.payments_breakdown.length > 0 ? (
                    receipt.payments_breakdown.map((p, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3">
                          <span className="font-bold text-slate-900 inline-block mr-2">
                            {p.mode || 'Cash'}
                          </span>
                          {p.reference_no && (
                            <span className="font-mono text-[10px] text-slate-500">[{p.reference_no}]</span>
                          )}
                          {p.date && (
                            <span className="text-[10px] text-slate-400 ml-2">({p.date})</span>
                          )}
                          {p.notes && (
                            <span className="text-[10px] text-slate-500 block italic">{p.notes}</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                          {formatCurrency(p.amount)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="py-2 px-3">
                        <span className="font-bold text-slate-900 block">
                          {receipt.receipt_type === 'ADVANCE_DEPOSIT'
                            ? 'Advance Payment Deposit'
                            : receipt.invoice_number && receipt.invoice_number !== 'OPENING-DUE'
                            ? `Payment Settlement for Bill #${receipt.invoice_number}`
                            : 'Digital Khata / Due Balance Settlement'}
                        </span>
                        {receipt.notes && (
                          <span className="text-[10px] text-slate-500 block italic">
                            Remarks: {receipt.notes}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                        {formatCurrency(receipt.amount_received)}
                      </td>
                    </tr>
                  )}

                  {/* Previous context */}
                  {receipt.previous_balance !== undefined && receipt.previous_balance > 0 && (
                    <tr className="bg-slate-50/70">
                      <td className="py-1.5 px-3 text-slate-600 font-medium">
                        Previous Pending Due / Balance:
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono font-semibold text-slate-700">
                        {formatCurrency(receipt.previous_balance)}
                      </td>
                    </tr>
                  )}

                  {/* Amount Received Now */}
                  <tr className="bg-emerald-50/60 font-black text-slate-900">
                    <td className="py-2.5 px-3 text-emerald-900 font-bold">
                      Total Amount Received Now ({receipt.payment_mode}):
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-black text-sm">
                      {formatCurrency(receipt.amount_received)}
                    </td>
                  </tr>

                  {/* Remaining Due / Credit */}
                  {receipt.remaining_balance !== undefined && (
                    <tr>
                      <td className="py-2 px-3 font-bold text-slate-700">
                        {receipt.remaining_balance > 0.01
                          ? 'Remaining Balance Due:'
                          : 'Net Balance Remaining:'}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono font-black ${
                          receipt.remaining_balance > 0.01 ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {formatCurrency(receipt.remaining_balance)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Amount in Words */}
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">
                Amount Received in Words:
              </span>
              <p className="font-bold text-slate-900 text-[11px] italic mt-0.5">
                {formatChargeableWords(receipt.amount_received)}
              </p>
            </div>

            {/* Single Straight-Line Notice & Sign-off */}
            <div className="pt-2 text-center border-t border-slate-200 space-y-1">
              <p className="text-[10px] font-bold text-slate-700 italic">
                FOR {(settings.shop_name || 'JOYRAM HARDWARE').toUpperCase()} — This is a computer-generated money receipt and does not require a physical signature.
              </p>
              <p className="text-[9px] text-slate-400">
                Thank you for your business!
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
