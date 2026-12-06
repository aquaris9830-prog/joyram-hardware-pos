import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  Printer,
  FileDown,
  Share2,
  Mail,
  CheckCircle2,
  QrCode,
  Store,
  Layers,
  Landmark,
  ArrowRight,
  Edit2
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { AppSettings, Invoice, InvoiceItem } from '../../types';
import { partyService } from '../../services/partyService';
import {
  formatCurrency,
  generateMailToLink,
  generateWhatsAppLink,
  numberToIndianWords,
  formatChargeableWords,
  calculateLineItemTax
} from '../../utils/formatters';

interface InvoicePrintModalProps {
  invoice: Invoice;
  settings: AppSettings;
  onClose: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onEditInvoice?: (invoice: Invoice) => void;
}

/**
 * Extract active document styles and construct a pristine standalone HTML document
 * containing only the invoice sheet for 100% clean white A4 print/PDF.
 */
export function generateFullInvoiceHtml(
  element: HTMLElement,
  title: string,
  format: 'A4' | 'A5' | 'Thermal' = 'A4'
): string {
  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((el) => el.outerHTML)
    .join('\n');

  const pageRule =
    format === 'Thermal'
      ? '@page { size: 80mm auto; margin: 2mm; }'
      : format === 'A5'
      ? '@page { size: A5 portrait; margin: 5mm; }'
      : '@page { size: A4 portrait; margin: 8mm; }';

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${styles}
    <style>
      ${pageRule}
      *, *::before, *::after {
        box-sizing: border-box !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        text-shadow: none !important;
        box-shadow: none !important;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        background-color: #ffffff !important;
        color: #111827 !important;
        width: 100% !important;
        height: auto !important;
        overflow: visible !important;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif !important;
        -webkit-font-smoothing: antialiased !important;
        -moz-osx-font-smoothing: grayscale !important;
        text-rendering: optimizeLegibility !important;
        font-variant-numeric: tabular-nums !important;
      }
      #print-root {
        width: 100% !important;
        margin: 0 auto !important;
        padding: 0 !important;
        background: #ffffff !important;
        overflow: visible !important;
      }
      .page-break-before {
        page-break-before: always !important;
        break-before: page !important;
      }
      .page-break-avoid {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      .gst-invoice-sheet {
        width: 100% !important;
        max-width: 100% !important;
        margin: 0 auto !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #111827 !important;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif !important;
        -webkit-font-smoothing: antialiased !important;
        -moz-osx-font-smoothing: grayscale !important;
        text-rendering: optimizeLegibility !important;
        font-size: 8.5pt !important;
        line-height: 1.35 !important;
        font-variant-numeric: tabular-nums !important;
      }
      .gst-box-frame {
        border: 1.5px solid #1f2937 !important;
        width: 100% !important;
        box-sizing: border-box !important;
        background: #ffffff !important;
      }
      /* 1. Company Header */
      .gst-header-block {
        padding: 8px 12px !important;
        text-align: center !important;
        border-bottom: 1.5px solid #1f2937 !important;
        background: #ffffff !important;
      }
      .gst-company-title {
        font-size: 15pt !important;
        font-weight: 800 !important;
        text-transform: uppercase !important;
        letter-spacing: 0.5px !important;
        color: #0f172a !important;
        margin: 0 !important;
        line-height: 1.2 !important;
      }
      .gst-company-details {
        font-size: 8pt !important;
        color: #4b5563 !important;
        line-height: 1.35 !important;
        margin-top: 2px !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .gst-company-tax-id {
        font-size: 8.5pt !important;
        color: #0f172a !important;
        margin-top: 3px !important;
        display: flex !important;
        justify-content: center !important;
        gap: 16px !important;
        font-weight: 600 !important;
      }
      .gst-tax-invoice-banner {
        font-size: 10.5pt !important;
        font-weight: 800 !important;
        letter-spacing: 2px !important;
        text-transform: uppercase !important;
        color: #1e40af !important;
        margin-top: 3px !important;
        padding-top: 3px !important;
        border-top: 1px solid #e2e8f0 !important;
      }

      /* 2. Metadata Grid (4 Columns) */
      .gst-meta-grid-bar {
        display: grid !important;
        grid-template-columns: repeat(4, 1fr) !important;
        border-bottom: 1.5px solid #1f2937 !important;
        background-color: #f8fafc !important;
      }
      .gst-meta-item {
        padding: 5px 8px !important;
        border-right: 1px solid #1f2937 !important;
        font-size: 8pt !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: center !important;
      }
      .gst-meta-item:last-child {
        border-right: none !important;
      }
      .gst-meta-lbl {
        font-size: 7pt !important;
        font-weight: 700 !important;
        text-transform: uppercase !important;
        color: #64748b !important;
        letter-spacing: 0.5px !important;
        margin-bottom: 1px !important;
      }
      .gst-meta-val {
        font-size: 8.5pt !important;
        font-weight: 700 !important;
        color: #0f172a !important;
      }

      /* 3. Party Details (Bill To & Ship To Side-by-Side) */
      .gst-party-grid {
        display: grid !important;
        grid-template-columns: 1fr 1fr !important;
        border-bottom: 1.5px solid #1f2937 !important;
        background: #ffffff !important;
      }
      .gst-party-box {
        padding: 8px 10px !important;
        overflow-wrap: break-word !important;
        word-break: break-word !important;
      }
      .gst-party-box.gst-bill-to {
        border-right: 1.5px solid #1f2937 !important;
      }
      .gst-box-tag {
        font-size: 7.5pt !important;
        font-weight: 700 !important;
        text-transform: uppercase !important;
        color: #475569 !important;
        letter-spacing: 0.5px !important;
        margin-bottom: 2px !important;
      }
      .gst-party-title {
        font-size: 10pt !important;
        font-weight: 800 !important;
        color: #0f172a !important;
        margin-bottom: 2px !important;
        overflow-wrap: break-word !important;
        word-break: break-word !important;
      }
      .gst-party-info {
        font-size: 8pt !important;
        color: #334155 !important;
        line-height: 1.35 !important;
      }

      /* Continuation Header */
      .gst-continuation-header {
        display: flex !important;
        justify-content: space-between !important;
        align-items: center !important;
        padding: 6px 10px !important;
        border-bottom: 1.5px solid #1f2937 !important;
        background: #f8fafc !important;
        font-size: 8pt !important;
      }

      /* 4. Line Items Table (table-layout: fixed) */
      .gst-items-table {
        width: 100% !important;
        table-layout: fixed !important;
        border-collapse: collapse !important;
        border-bottom: 1.5px solid #1f2937 !important;
      }
      .gst-items-table th {
        background-color: #f1f5f9 !important;
        color: #0f172a !important;
        font-size: 7.5pt !important;
        font-weight: 700 !important;
        text-transform: uppercase !important;
        padding: 5px 4px !important;
        border-bottom: 1.5px solid #1f2937 !important;
        border-right: 1px solid #1f2937 !important;
        text-align: left !important;
        overflow-wrap: break-word !important;
        word-break: break-word !important;
      }
      .gst-items-table td {
        padding: 5px 4px !important;
        border-right: 1px solid #1f2937 !important;
        border-bottom: 1px solid #e2e8f0 !important;
        font-size: 8pt !important;
        vertical-align: top !important;
        overflow-wrap: break-word !important;
        word-break: break-word !important;
      }
      .gst-items-table th:last-child,
      .gst-items-table td:last-child {
        border-right: none !important;
      }
      .text-right { text-align: right !important; }
      .text-center { text-align: center !important; }
      .font-bold { font-weight: 700 !important; }

      /* 5. Full-Row HSN/SAC Tax Summary Table (100% Width) */
      .gst-hsn-full-row {
        width: 100% !important;
        border-bottom: 1.5px solid #1f2937 !important;
        background: #ffffff !important;
      }
      .gst-hsn-header {
        background: #f8fafc !important;
        padding: 3px 8px !important;
        font-weight: 700 !important;
        font-size: 7pt !important;
        border-bottom: 1px solid #1f2937 !important;
        text-transform: uppercase !important;
        letter-spacing: 0.5px !important;
        color: #1e293b !important;
      }
      .gst-hsn-breakdown-table {
        width: 100% !important;
        table-layout: fixed !important;
        border-collapse: collapse !important;
        font-size: 7.5pt !important;
      }
      .gst-hsn-breakdown-table th,
      .gst-hsn-breakdown-table td {
        border-bottom: 1px solid #e2e8f0 !important;
        border-right: 1px solid #1f2937 !important;
        padding: 3px 6px !important;
      }
      .gst-hsn-breakdown-table th {
        background: #f1f5f9 !important;
        font-weight: 700 !important;
        color: #1e293b !important;
        border-bottom: 1px solid #1f2937 !important;
        text-transform: uppercase !important;
        font-size: 7pt !important;
      }
      .gst-hsn-breakdown-table th:last-child,
      .gst-hsn-breakdown-table td:last-child {
        border-right: none !important;
      }
      .gst-hsn-total-row {
        background: #f8fafc !important;
        font-weight: 700 !important;
        border-top: 1px solid #1f2937 !important;
      }

      /* 6. Side-by-Side Bank Remittance Details & Final Bill Summary */
      .gst-middle-summary-grid {
        display: grid !important;
        grid-template-columns: 52% 48% !important;
        border-bottom: 1.5px solid #1f2937 !important;
        background: #ffffff !important;
      }
      .gst-mid-col-left {
        border-right: 1.5px solid #1f2937 !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: space-between !important;
        font-size: 7.5pt !important;
      }
      .gst-bank-upi-wrap {
        display: flex !important;
        gap: 8px !important;
        padding: 6px 8px !important;
      }
      .gst-bank-info-box {
        flex: 1 !important;
      }
      .gst-footer-heading {
        font-size: 7.5pt !important;
        font-weight: 700 !important;
        text-transform: uppercase !important;
        color: #0f172a !important;
        letter-spacing: 0.5px !important;
        margin-bottom: 2px !important;
      }
      .gst-bank-details {
        line-height: 1.35 !important;
        color: #334155 !important;
      }
      .gst-upi-qr-box {
        width: 82px !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: center !important;
        text-align: center !important;
        border-left: 1px solid #e2e8f0 !important;
        padding-left: 6px !important;
      }
      .gst-terms-wrap {
        border-top: 1px solid #e2e8f0 !important;
        padding: 3.5px 8px !important;
        font-size: 6.5pt !important;
        color: #475569 !important;
        line-height: 1.25 !important;
      }
      .gst-words-container {
        padding: 4px 8px !important;
        border-top: 1px solid #1f2937 !important;
        background: #f8fafc !important;
      }
      .gst-words-lbl {
        font-size: 6.5pt !important;
        font-weight: 700 !important;
        text-transform: uppercase !important;
        color: #64748b !important;
        letter-spacing: 0.5px !important;
        display: block !important;
      }
      .gst-words-val {
        font-size: 7.5pt !important;
        font-weight: 700 !important;
        font-style: italic !important;
        color: #0f172a !important;
        line-height: 1.25 !important;
      }

      .gst-mid-col-right {
        padding: 6px 10px !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: center !important;
        font-size: 8pt !important;
      }
      .gst-sum-line {
        display: flex !important;
        justify-content: space-between !important;
        padding: 2px 0 !important;
        font-size: 8pt !important;
      }
      .gst-grand-total-line {
        border-top: 1.5px solid #1f2937 !important;
        border-bottom: 1.5px solid #1f2937 !important;
        padding: 4px 0 !important;
        margin: 3px 0 !important;
        font-size: 10.5pt !important;
        font-weight: 800 !important;
        color: #0f172a !important;
      }

      /* 7. Single Straight-Line Footer Declaration & Notice */
      .gst-single-line-declaration {
        width: 100% !important;
        padding: 5.5px 8px !important;
        background-color: #f8fafc !important;
        text-align: center !important;
        font-size: 7.5pt !important;
        font-weight: 700 !important;
        color: #1e293b !important;
        letter-spacing: 0.3px !important;
        text-transform: uppercase !important;
        box-sizing: border-box !important;
      }
    </style>
  </head>
  <body>
    <div id="print-root">
      ${element.innerHTML}
    </div>
  </body>
</html>`;
}

/**
 * Print directly via a clean, hidden iframe isolated from the dark application shell.
 */
export function printElementViaIsolatedIframe(
  element: HTMLElement,
  title: string,
  format: 'A4' | 'A5' | 'Thermal' = 'A4'
): void {
  const invoiceHtml = generateFullInvoiceHtml(element, title, format);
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
  doc.write(invoiceHtml);
  doc.close();

  const doPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.error('Error triggering iframe print:', err);
      window.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 2000);
    }
  };

  setTimeout(doPrint, 350);
}

export const InvoicePrintModal: React.FC<InvoicePrintModalProps> = ({
  invoice,
  settings,
  onClose,
  onToast,
  onEditInvoice,
}) => {
  const [printFormat, setPrintFormat] = useState<'A4' | 'A5' | 'Thermal'>('A4');
  const [copyType, setCopyType] = useState<'ORIGINAL' | 'DUPLICATE' | 'TRIPLICATE'>('ORIGINAL');
  const [includeAuthorizedSignatory, setIncludeAuthorizedSignatory] = useState<boolean>(false);
  const printRef = useRef<HTMLDivElement>(null);

  const isTaxInvoice = invoice.invoice_type === 'TAX_INVOICE';
  const isEstimate = invoice.invoice_type === 'ESTIMATE';
  const isOrder = invoice.invoice_type === 'ORDER';

  const documentTitle = isTaxInvoice
    ? 'TAX INVOICE'
    : isEstimate
    ? 'ESTIMATE / QUOTATION'
    : isOrder
    ? 'SALES ORDER'
    : 'RETAIL SALES INVOICE';

  const copyLabel =
    copyType === 'ORIGINAL'
      ? 'Original for Recipient'
      : copyType === 'DUPLICATE'
      ? 'Duplicate for Transporter'
      : 'Triplicate for Supplier';

  // Construct UPI QR string using standard format: upi://pay?pa=<UPI_ID>&pn=<COMPANY_NAME>&am=<GRAND_TOTAL>&cu=INR
  const upiPayUrl = settings.upi_id
    ? `upi://pay?pa=${encodeURIComponent(settings.upi_id)}&pn=${encodeURIComponent(
        settings.shop_name || 'JOYRAM HARDWARE'
      )}&am=${(invoice.grand_total || 0).toFixed(2)}&cu=INR`
    : '';

  const linkedParty = invoice.party_id ? partyService.getPartyById(invoice.party_id) : null;
  const rawPartyName = invoice.party_name?.trim() || '';
  const displayPartyName = (rawPartyName && rawPartyName !== 'Cash Customer')
    ? rawPartyName
    : (linkedParty?.name || (rawPartyName ? rawPartyName : 'Cash Customer'));

  const displayPartyPhone = invoice.party_phone?.trim() || linkedParty?.phone || '';
  const displayPartyAddress = invoice.party_address?.trim() || linkedParty?.address || '';
  const displayPartyGstin = invoice.party_gstin?.trim() || linkedParty?.gstin || (isTaxInvoice ? 'Unregistered' : '');

  const hasSeparateShipping = Boolean(
    invoice.shipping_name?.trim() ||
    invoice.shipping_phone?.trim() ||
    (invoice.shipping_address?.trim() &&
     invoice.shipping_address.trim() !== 'Same as Billing Address' &&
     invoice.shipping_address.trim() !== displayPartyAddress)
  );

  const displayShippingName = invoice.shipping_name?.trim() || displayPartyName;
  const displayShippingPhone = invoice.shipping_phone?.trim() || displayPartyPhone;
  const displayShippingAddress = hasSeparateShipping
    ? (invoice.shipping_address?.trim() || displayPartyAddress)
    : 'Same as Billing Address';

  const handlePrint = () => {
    if (printRef.current) {
      const invoiceTitle = `${documentTitle} - #${invoice.invoice_number}`;
      printElementViaIsolatedIframe(printRef.current, invoiceTitle, printFormat);
    } else {
      window.print();
    }
  };

  const handleSavePdf = async () => {
    try {
      if (!printRef.current) return;
      const invoiceTitle = `${documentTitle} - #${invoice.invoice_number}`;
      printElementViaIsolatedIframe(printRef.current, invoiceTitle, printFormat);
      onToast('Select "Save as PDF" in your browser print destination.', 'success');
    } catch (err: any) {
      onToast('Error generating PDF: ' + err.message, 'error');
    }
  };

  // Close on Escape & Intercept Ctrl+P / Cmd+P
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        e.stopPropagation();
        handlePrint();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, printFormat, copyType, invoice, settings]);

  const invoiceItems: InvoiceItem[] = invoice.items || [];

  const handleWhatsApp = () => {
    const phone = displayPartyPhone || '';
    const itemsSummary = invoiceItems
      .map(
        (it) =>
          `• ${it.product_name} (${it.pack_size || it.unit}${it.color_code ? ` - ${it.color_code}` : ''}) x ${
            it.quantity
          } = ₹${(it.total || 0).toFixed(2)}`
      )
      .join('\n');

    const msg = `*${settings.shop_name}*\n${documentTitle}: *#${invoice.invoice_number}*\nDate: ${
      invoice.date
    }\n\n*Items:*\n${itemsSummary}\n\n*Total Amount:* ₹${(invoice.grand_total || 0).toFixed(
      2
    )}\n*Paid:* ₹${(invoice.amount_paid || 0).toFixed(2)}\n*Balance Due:* ₹${(invoice.balance_due || 0).toFixed(
      2
    )}\n\nThank you for choosing ${settings.shop_name}!`;

    const url = generateWhatsAppLink(phone, msg);
    window.open(url, '_blank');
  };

  const handleEmail = () => {
    const subject = `${documentTitle} #${invoice.invoice_number} from ${settings.shop_name}`;
    const body = `Dear ${displayPartyName},\n\nPlease find attached the details for ${documentTitle} #${
      invoice.invoice_number
    }.\nTotal Amount: ${formatCurrency(invoice.grand_total)}\nBalance Due: ${formatCurrency(
      invoice.balance_due
    )}\n\nRegards,\n${settings.shop_name}\n${settings.phone1}`;
    const url = generateMailToLink('', subject, body);
    window.location.href = url;
  };

  // Group items by HSN code for Rule 46 Boxed HSN Summary Table
  const hsnSummaryMap: Record<
    string,
    {
      taxableValue: number;
      cgstRate: number;
      cgstAmount: number;
      sgstRate: number;
      sgstAmount: number;
      totalTax: number;
    }
  > = {};

  let totalCalculatedTaxable = 0;
  let totalCalculatedQty = 0;
  let totalCalculatedCgst = 0;
  let totalCalculatedSgst = 0;
  let totalCalculatedTax = 0;

  invoiceItems.forEach((it) => {
    const hsn = it.hsn_code ? it.hsn_code.trim() : '3208';
    const qty = it.quantity || 1;
    totalCalculatedQty += qty;

    const rate = it.bundled_rate || it.rate || 0;
    const discount = it.discount || 0;
    const isInclusive = it.tax_inclusive !== false;
    const gstRate = it.gst_rate || 18;

    const calc = calculateLineItemTax(qty, rate, discount, gstRate, isInclusive, isTaxInvoice);

    totalCalculatedTaxable = Number((totalCalculatedTaxable + calc.taxableAmount).toFixed(2));
    totalCalculatedCgst = Number((totalCalculatedCgst + calc.cgstAmount).toFixed(2));
    totalCalculatedSgst = Number((totalCalculatedSgst + calc.sgstAmount).toFixed(2));
    totalCalculatedTax = Number((totalCalculatedTax + calc.totalGstAmount).toFixed(2));

    if (!hsnSummaryMap[hsn]) {
      hsnSummaryMap[hsn] = {
        taxableValue: 0,
        cgstRate: calc.cgstRate,
        cgstAmount: 0,
        sgstRate: calc.sgstRate,
        sgstAmount: 0,
        totalTax: 0,
      };
    }
    hsnSummaryMap[hsn].taxableValue = Number((hsnSummaryMap[hsn].taxableValue + calc.taxableAmount).toFixed(2));
    hsnSummaryMap[hsn].cgstAmount = Number((hsnSummaryMap[hsn].cgstAmount + calc.cgstAmount).toFixed(2));
    hsnSummaryMap[hsn].sgstAmount = Number((hsnSummaryMap[hsn].sgstAmount + calc.sgstAmount).toFixed(2));
    hsnSummaryMap[hsn].totalTax = Number((hsnSummaryMap[hsn].totalTax + calc.totalGstAmount).toFixed(2));
  });

  const hsnSummaryList = Object.entries(hsnSummaryMap).map(([hsn, data]) => ({
    hsn,
    ...data,
  }));

  // Multi-Page A4 Pagination Slicing:
  // With the full-row HSN table and side-by-side Bank/Totals layout, vertical space is highly optimized.
  // Single-page limit: If items <= 10 (or Thermal), all fit on 1 page with HSN/Bank/declaration.
  // Multi-page: Page 1 holds up to 12 items. Intermediate pages hold up to 18 items.
  // Final page holds remaining items + HSN + Bank/Totals + declaration (if remaining <= 10).
  const pages: { items: InvoiceItem[]; startIdx: number }[] = [];
  if (invoiceItems.length <= 10 || printFormat === 'Thermal') {
    pages.push({ items: invoiceItems, startIdx: 0 });
  } else {
    pages.push({ items: invoiceItems.slice(0, 12), startIdx: 0 });
    let curr = 12;
    while (curr < invoiceItems.length) {
      const remainingCount = invoiceItems.length - curr;
      if (remainingCount <= 10) {
        pages.push({ items: invoiceItems.slice(curr), startIdx: curr });
        curr = invoiceItems.length;
      } else {
        const chunkSize = remainingCount > 18 ? 18 : remainingCount;
        pages.push({ items: invoiceItems.slice(curr, curr + chunkSize), startIdx: curr });
        curr += chunkSize;
      }
    }
  }
  const totalPages = pages.length;

  return (
    <div className="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in">
      <div className="modal-content bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[95vh]">
        {/* Top Action Bar (No Print) */}
        <div className="modal-header no-print px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <span className="font-extrabold text-sm text-slate-800 dark:text-white">
              {documentTitle} #{invoice.invoice_number}
            </span>

            {/* Multi-Page Indicator Badge */}
            {totalPages > 1 && (
              <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                Multi-Page A4 ({totalPages} Pages)
              </span>
            )}

            {/* Format Selector */}
            <div className="flex rounded-xl bg-slate-200 dark:bg-slate-700 p-0.5 text-xs font-semibold">
              {(['A4', 'A5', 'Thermal'] as const).map((fmt) => (
                <button
                  key={fmt}
                  onClick={() => setPrintFormat(fmt)}
                  className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                    printFormat === fmt
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>

            {/* GST Invoice Copy Selector (Original / Duplicate / Triplicate) */}
            {isTaxInvoice && (
              <div className="hidden sm:flex rounded-xl bg-slate-200 dark:bg-slate-700 p-0.5 text-[11px] font-semibold">
                {(['ORIGINAL', 'DUPLICATE', 'TRIPLICATE'] as const).map((cp) => (
                  <button
                    key={cp}
                    onClick={() => setCopyType(cp)}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      copyType === cp
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cp}
                  </button>
                ))}
              </div>
            )}
            {/* Authorized Signatory Toggle Checkbox */}
            <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-300 select-none bg-slate-200/70 dark:bg-slate-700/60 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 hover:bg-slate-200 transition">
              <input
                type="checkbox"
                checked={includeAuthorizedSignatory}
                onChange={(e) => setIncludeAuthorizedSignatory(e.target.checked)}
                className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
              />
              <span>Generate Bill with Authorized Signatory</span>
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {onEditInvoice && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditInvoice(invoice);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-md transition cursor-pointer"
                title="Edit this bill in Sale & Billing (In-Place Update)"
              >
                <Edit2 className="w-4 h-4" />
                <span>Edit Bill</span>
              </button>
            )}
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print (Ctrl+P)</span>
            </button>
            <button
              onClick={handleSavePdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold shadow-md transition cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-emerald-400" />
              <span>Save PDF</span>
            </button>
            <button
              onClick={handleWhatsApp}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>WhatsApp</span>
            </button>
            <button
              onClick={handleEmail}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              <span>Email</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable View Area */}
        <div className="invoice-preview-container p-4 sm:p-6 overflow-y-auto bg-slate-200/50 dark:bg-slate-950/70 flex justify-center items-start scrollbar-thin">
          <div
            id="printable-invoice"
            ref={printRef}
            className={`invoice-print-sheet bg-white text-black transition-all ${
              printFormat === 'Thermal'
                ? 'w-[78mm] max-w-[78mm] p-2 text-[10px] shadow-lg'
                : printFormat === 'A5'
                ? 'w-[148mm] max-w-[148mm] p-4 text-[11px] shadow-xl'
                : 'w-[210mm] max-w-[210mm] shadow-2xl p-0'
            }`}
          >
            {/* ============================================================== */}
            {/* CASE 1: CLEAN OPEN-SOURCE STANDARD GST TAX INVOICE */}
            {/* MODERN SANS-SERIF TYPOGRAPHY ('Inter', 'Segoe UI', Roboto) */}
            {/* ============================================================== */}
            {isTaxInvoice && printFormat !== 'Thermal' ? (
              <div className="gst-invoice-sheet">
                {pages.map((pageData, pIdx) => {
                  const isFirstPage = pIdx === 0;
                  const isLastPage = pIdx === totalPages - 1;

                  return (
                    <div
                      key={pIdx}
                      className={`gst-box-frame bg-white text-slate-900 ${
                        pIdx > 0 ? 'mt-6 page-break-before' : ''
                      }`}
                      style={{
                        minHeight: printFormat === 'A4' ? '280mm' : 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        {/* Header: First Page shows full banner & meta; Continuation pages show compact header */}
                        {isFirstPage ? (
                          <>
                            {/* 1. Company Header (Seller Details & TAX INVOICE banner) */}
                            <div className="gst-header-block">
                              <h1 className="gst-company-title">{settings.shop_name || 'JOYRAM HARDWARE'}</h1>
                              <div className="gst-company-details">
                                <span>{settings.address}</span>
                                {settings.phone1 && (
                                  <span> • Phone: {settings.phone1}{settings.phone2 ? `, ${settings.phone2}` : ''}</span>
                                )}
                                {settings.email && <span> • Email: {settings.email}</span>}
                              </div>
                              <div className="gst-company-tax-id">
                                <span><strong>GSTIN / UIN:</strong> <span className="font-mono">{settings.gstin || '19AAAAA0000A1Z5'}</span></span>
                                <span><strong>State:</strong> {settings.state_name || 'West Bengal'} (Code: <span className="font-mono">{settings.state_code || '19'}</span>)</span>
                              </div>
                              <div className="gst-tax-invoice-banner">TAX INVOICE</div>
                            </div>

                            {/* 2. Metadata Grid Bar (4 Columns) */}
                            <div className="gst-meta-grid-bar">
                              <div className="gst-meta-item">
                                <span className="gst-meta-lbl">Invoice Number</span>
                                <span className="gst-meta-val font-mono">#{invoice.invoice_number}</span>
                              </div>
                              <div className="gst-meta-item">
                                <span className="gst-meta-lbl">Invoice Date</span>
                                <span className="gst-meta-val font-mono">{invoice.date}</span>
                              </div>
                              <div className="gst-meta-item">
                                <span className="gst-meta-lbl">Place of Supply</span>
                                <span className="gst-meta-val">{invoice.place_of_supply || `${settings.state_name || 'West Bengal'} (${settings.state_code || '19'})`}</span>
                              </div>
                              <div className="gst-meta-item">
                                <span className="gst-meta-lbl">Payment Mode</span>
                                <span className="gst-meta-val">{invoice.payment_mode || 'Cash'}</span>
                              </div>
                            </div>

                            {/* 3. Party Details (Bill To & Ship To Side-by-Side Grid) */}
                            <div className="gst-party-grid">
                              {/* Bill To Box */}
                              <div className="gst-party-box gst-bill-to">
                                <div className="gst-box-tag">Details of Receiver / Billed To:</div>
                                <div className="gst-party-title">{displayPartyName}</div>
                                <div className="gst-party-info space-y-0.5">
                                  {displayPartyPhone && <div><strong>Phone:</strong> {displayPartyPhone}</div>}
                                  <div><strong>Address:</strong> {displayPartyAddress || 'Local Customer Sale'}</div>
                                  <div><strong>GSTIN / UIN:</strong> <span className="font-mono font-bold">{displayPartyGstin || 'Unregistered'}</span></div>
                                  <div><strong>State:</strong> {settings.state_name || 'West Bengal'} (State Code: <span className="font-mono">{settings.state_code || '19'}</span>)</div>
                                </div>
                              </div>

                              {/* Ship To Box */}
                              <div className="gst-party-box gst-ship-to flex flex-col justify-between">
                                <div>
                                  <div className="gst-box-tag">Details of Consignee / Shipped To:</div>
                                  {hasSeparateShipping ? (
                                    <>
                                      <div className="gst-party-title">{displayShippingName}</div>
                                      <div className="gst-party-info space-y-0.5">
                                        {(displayShippingPhone || displayPartyPhone) && (
                                          <div><strong>Phone:</strong> {displayShippingPhone || displayPartyPhone}</div>
                                        )}
                                        <div><strong>Address:</strong> {displayShippingAddress}</div>
                                        <div><strong>State:</strong> {settings.state_name || 'West Bengal'} (State Code: <span className="font-mono">{settings.state_code || '19'}</span>)</div>
                                      </div>
                                    </>
                                  ) : (
                                    <>
                                      <div className="gst-party-title">{displayPartyName}</div>
                                      <div className="gst-party-info space-y-0.5">
                                        {displayPartyPhone && <div><strong>Phone:</strong> {displayPartyPhone}</div>}
                                        <div className="italic text-slate-600">
                                          <strong>Address:</strong> Same as Billing Address ({displayPartyAddress || 'Counter Delivery'})
                                        </div>
                                        <div><strong>State:</strong> {settings.state_name || 'West Bengal'} (State Code: <span className="font-mono">{settings.state_code || '19'}</span>)</div>
                                      </div>
                                    </>
                                  )}
                                </div>

                                <div className="flex justify-end pt-1">
                                  {invoice.balance_due <= 0.01 || invoice.payment_status === 'PAID' ? (
                                    <span className="border border-emerald-600 bg-emerald-50 text-emerald-700 px-2 py-0.2 rounded font-extrabold text-[7.5pt] uppercase tracking-wider">
                                      PAID IN FULL
                                    </span>
                                  ) : (
                                    <span className="border border-amber-600 bg-amber-50 text-amber-800 px-2 py-0.2 rounded font-bold text-[7.5pt]">
                                      Balance Due: {formatCurrency(invoice.balance_due)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </>
                        ) : (
                          /* Continuation Page Compact Header */
                          <div className="gst-continuation-header">
                            <div>
                              <span className="font-bold uppercase text-slate-900">{settings.shop_name}</span>
                              <span className="text-slate-600 ml-2 font-mono">
                                GSTIN: {settings.gstin || '19AAAAA0000A1Z5'}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="font-bold">TAX INVOICE #{invoice.invoice_number}</span>
                              <span className="ml-2 font-mono">{invoice.date}</span>
                              <span className="ml-2 font-bold">(Page {pIdx + 1} of {totalPages})</span>
                            </div>
                          </div>
                        )}

                        {/* Main Items Table (table-layout: fixed with exact percentage widths) */}
                        <table className="gst-items-table">
                          <thead>
                            <tr>
                              <th className="text-center" style={{ width: '5%' }}>Sl No</th>
                              <th style={{ width: '27%' }}>Item Description</th>
                              <th className="text-center" style={{ width: '8%' }}>HSN/SAC</th>
                              <th className="text-center" style={{ width: '7%' }}>Qty</th>
                              <th className="text-right" style={{ width: '10%' }}>Rate (₹)</th>
                              <th className="text-right" style={{ width: '11%' }}>Taxable Value</th>
                              <th className="text-right" style={{ width: '10%' }}>CGST @ 9% (Amt)</th>
                              <th className="text-right" style={{ width: '10%' }}>SGST @ 9% (Amt)</th>
                              <th className="text-right" style={{ width: '12%' }}>Line Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pageData.items.map((it, idx) => {
                              const globalIdx = pageData.startIdx + idx + 1;
                              const qty = it.quantity || 1;
                              const rate = it.bundled_rate || it.rate || 0;
                              const discount = it.discount || 0;
                              const gstRate = it.gst_rate || 18;
                              const isInclusive = it.tax_inclusive !== false;

                              const calc = calculateLineItemTax(
                                qty,
                                rate,
                                discount,
                                gstRate,
                                isInclusive,
                                isTaxInvoice
                              );

                              return (
                                <tr key={idx}>
                                  <td className="text-center font-mono" style={{ width: '5%' }}>{globalIdx}</td>
                                  <td style={{ width: '27%' }}>
                                    <span className="font-bold block leading-tight">{it.product_name}</span>
                                    <div className="flex flex-wrap gap-1 text-[7pt] text-slate-500 leading-none mt-0.5">
                                      <span>Pack: {it.pack_size || it.unit}</span>
                                      {it.color_code && (
                                        <span className="font-semibold text-slate-700">
                                          • Shade: {it.color_code}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="text-center font-mono" style={{ width: '8%' }}>{it.hsn_code || '3208'}</td>
                                  <td className="text-center font-bold font-mono" style={{ width: '7%' }}>{it.quantity}</td>
                                  <td className="text-right font-mono" style={{ width: '10%' }}>{calc.taxableUnitRate.toFixed(2)}</td>
                                  <td className="text-right font-mono font-bold" style={{ width: '11%' }}>{calc.taxableAmount.toFixed(2)}</td>
                                  <td className="text-right font-mono" style={{ width: '10%' }}>{calc.cgstAmount.toFixed(2)}</td>
                                  <td className="text-right font-mono" style={{ width: '10%' }}>{calc.sgstAmount.toFixed(2)}</td>
                                  <td className="text-right font-mono font-bold" style={{ width: '12%' }}>{calc.finalLineTotal.toFixed(2)}</td>
                                </tr>
                              );
                            })}

                            {/* On Final Page: Show Line Items Total Row */}
                            {isLastPage && (
                              <tr style={{ backgroundColor: '#f1f5f9', fontWeight: 700 }}>
                                <td colSpan={3} className="text-right font-bold uppercase" style={{ width: '40%' }}>Total:</td>
                                <td className="text-center font-mono font-bold" style={{ width: '7%' }}>{totalCalculatedQty}</td>
                                <td className="text-center" style={{ width: '10%' }}>-</td>
                                <td className="text-right font-mono font-bold" style={{ width: '11%' }}>{totalCalculatedTaxable.toFixed(2)}</td>
                                <td className="text-right font-mono font-bold" style={{ width: '10%' }}>
                                  {(invoice.cgst_amount !== undefined && invoice.cgst_amount > 0 ? invoice.cgst_amount : totalCalculatedCgst).toFixed(2)}
                                </td>
                                <td className="text-right font-mono font-bold" style={{ width: '10%' }}>
                                  {(invoice.sgst_amount !== undefined && invoice.sgst_amount > 0 ? invoice.sgst_amount : totalCalculatedSgst).toFixed(2)}
                                </td>
                                <td className="text-right font-mono font-bold" style={{ width: '12%' }}>{(invoice.grand_total || 0).toFixed(2)}</td>
                              </tr>
                            )}
                          </tbody>
                        </table>

                        {/* Continuation Notice if more pages follow */}
                        {!isLastPage && (
                          <div className="py-2 text-center text-[8pt] italic text-slate-500 border-b border-slate-700">
                            (Continued on Page {pIdx + 2}...)
                          </div>
                        )}

                        {/* Final Page Sections: Full-Width HSN Table, Side-by-Side Bank & Summary, Single Straight-Line Notice */}
                        {isLastPage && (
                          <>
                            {/* 1. Full-Row HSN/SAC Tax Breakdown Table (100% Width) */}
                            <div className="gst-hsn-full-row">
                              <div className="gst-hsn-header">
                                HSN / SAC Tax Breakdown
                              </div>
                              <table className="gst-hsn-breakdown-table">
                                <thead>
                                  <tr>
                                    <th className="text-center" style={{ width: '14%' }}>HSN/SAC</th>
                                    <th className="text-right" style={{ width: '16%' }}>Taxable Value (₹)</th>
                                    <th className="text-center" style={{ width: '12%' }}>CGST Rate</th>
                                    <th className="text-right" style={{ width: '15%' }}>CGST (₹)</th>
                                    <th className="text-center" style={{ width: '12%' }}>SGST Rate</th>
                                    <th className="text-right" style={{ width: '15%' }}>SGST (₹)</th>
                                    <th className="text-right" style={{ width: '16%' }}>Total Tax (₹)</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {hsnSummaryList.map((row, i) => (
                                    <tr key={i}>
                                      <td className="text-center font-mono font-bold">{row.hsn}</td>
                                      <td className="text-right font-mono">{row.taxableValue.toFixed(2)}</td>
                                      <td className="text-center font-mono">{row.cgstRate}%</td>
                                      <td className="text-right font-mono">{row.cgstAmount.toFixed(2)}</td>
                                      <td className="text-center font-mono">{row.sgstRate}%</td>
                                      <td className="text-right font-mono">{row.sgstAmount.toFixed(2)}</td>
                                      <td className="text-right font-mono font-bold">{row.totalTax.toFixed(2)}</td>
                                    </tr>
                                  ))}
                                  <tr className="gst-hsn-total-row" style={{ background: '#f8fafc', fontWeight: 700 }}>
                                    <td className="text-center uppercase font-bold">Total</td>
                                    <td className="text-right font-mono font-bold">{totalCalculatedTaxable.toFixed(2)}</td>
                                    <td></td>
                                    <td className="text-right font-mono font-bold">
                                      {(invoice.cgst_amount !== undefined && invoice.cgst_amount > 0 ? invoice.cgst_amount : totalCalculatedCgst).toFixed(2)}
                                    </td>
                                    <td></td>
                                    <td className="text-right font-mono font-bold">
                                      {(invoice.sgst_amount !== undefined && invoice.sgst_amount > 0 ? invoice.sgst_amount : totalCalculatedSgst).toFixed(2)}
                                    </td>
                                    <td className="text-right font-mono font-bold">
                                      {(invoice.total_tax !== undefined && invoice.total_tax > 0 ? invoice.total_tax : totalCalculatedTax).toFixed(2)}
                                    </td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>

                            {/* 2. Side-by-Side Placement: Bank Details & Final Bill Summary */}
                            <div className="gst-middle-summary-grid">
                              {/* Left Column: Bank Details, Terms & Conditions & Amount in Words */}
                              <div className="gst-mid-col-left">
                                <div className="gst-bank-upi-wrap">
                                  <div className="gst-bank-info-box">
                                    <div className="gst-footer-heading flex items-center gap-1">
                                      <Landmark className="w-3.5 h-3.5 text-blue-700" />
                                      <span>Bank Remittance Details:</span>
                                    </div>
                                    <div className="gst-bank-details space-y-0.5 mt-0.5">
                                      <div><strong>Bank:</strong> {settings.bank_name || 'HDFC Bank'}</div>
                                      <div><strong>A/C Holder:</strong> {settings.shop_name || 'JOYRAM HARDWARE'}</div>
                                      <div><strong>A/C No:</strong> <span className="font-mono font-bold">{settings.bank_account_no || '50200012345678'}</span></div>
                                      <div><strong>IFSC Code:</strong> <span className="font-mono font-bold uppercase">{settings.bank_ifsc || 'HDFC0001234'}</span></div>
                                      <div><strong>Branch:</strong> {settings.bank_branch || 'Main Branch'}</div>
                                    </div>
                                  </div>

                                  {settings.upi_id && upiPayUrl && (
                                    <div className="gst-upi-qr-box">
                                      <QRCodeSVG value={upiPayUrl} size={62} />
                                      <div className="text-[6.5pt] font-extrabold uppercase mt-1 tracking-wider text-slate-800">
                                        Scan & Pay
                                      </div>
                                      <div className="text-[6pt] font-mono text-slate-600 mt-0.5 truncate max-w-[78px]">
                                        {settings.upi_id}
                                      </div>
                                    </div>
                                  )}
                                </div>

                                <div className="gst-terms-wrap">
                                  <span className="font-bold uppercase text-[6.5pt] text-slate-700">Terms & Conditions: </span>
                                  <span>
                                    {(settings.terms || '1. Goods once sold will not be taken back. 2. All disputes subject to local jurisdiction.').replace(/\\n|\n/g, ' ')}
                                  </span>
                                </div>

                                <div className="gst-words-container">
                                  <span className="gst-words-lbl">Invoice Amount in Words:</span>
                                  <div className="gst-words-val">
                                    {formatChargeableWords(invoice.grand_total)}
                                  </div>
                                </div>
                              </div>

                              {/* Right Column: Final Bill Summary Metrics */}
                              <div className="gst-mid-col-right">
                                <div className="gst-sum-line">
                                  <span>Total Taxable Value:</span>
                                  <span className="font-mono font-bold">{formatCurrency(totalCalculatedTaxable)}</span>
                                </div>
                                {invoice.discount_amount > 0 && (
                                  <div className="gst-sum-line">
                                    <span>Discount Applied:</span>
                                    <span className="font-mono text-emerald-700">-{formatCurrency(invoice.discount_amount)}</span>
                                  </div>
                                )}
                                {invoice.return_amount && invoice.return_amount > 0 ? (
                                  <div className="gst-sum-line">
                                    <span>Less: Returned Goods / Adjustment:</span>
                                    <span className="font-mono text-rose-700 font-bold">-{formatCurrency(invoice.return_amount)}</span>
                                  </div>
                                ) : null}
                                <div className="gst-sum-line">
                                  <span>Total CGST (9%):</span>
                                  <span className="font-mono">+{formatCurrency(invoice.cgst_amount !== undefined && invoice.cgst_amount > 0 ? invoice.cgst_amount : totalCalculatedCgst)}</span>
                                </div>
                                <div className="gst-sum-line">
                                  <span>Total SGST (9%):</span>
                                  <span className="font-mono">+{formatCurrency(invoice.sgst_amount !== undefined && invoice.sgst_amount > 0 ? invoice.sgst_amount : totalCalculatedSgst)}</span>
                                </div>
                                <div className="gst-sum-line font-bold">
                                  <span>Total GST Amount (18%):</span>
                                  <span className="font-mono">+{formatCurrency(invoice.total_tax !== undefined && invoice.total_tax > 0 ? invoice.total_tax : totalCalculatedTax)}</span>
                                </div>
                                {invoice.round_off !== 0 && (
                                  <div className="gst-sum-line">
                                    <span>Round Off:</span>
                                    <span className="font-mono">{invoice.round_off > 0 ? `+${invoice.round_off.toFixed(2)}` : invoice.round_off.toFixed(2)}</span>
                                  </div>
                                )}
                                <div className="gst-sum-line gst-grand-total-line">
                                  <span>Final Payable Grand Total:</span>
                                  <span className="font-mono">{formatCurrency(invoice.grand_total)}</span>
                                </div>
                                {invoice.previous_due_added && invoice.previous_due_added > 0 ? (
                                  <div className="gst-sum-line">
                                    <span>+ Previous Due Added:</span>
                                    <span className="font-mono font-bold">+{formatCurrency(invoice.previous_due_added)}</span>
                                  </div>
                                ) : null}
                              </div>
                            </div>

                            {/* 3. Conditional Footer: Authorized Signatory Box OR Single Straight-Line Declaration */}
                            {includeAuthorizedSignatory ? (
                              <div style={{ textAlign: 'right', marginTop: '12px', paddingRight: '16px' }}>
                                <p style={{ fontWeight: 700, fontSize: '11px', color: '#1e293b' }}>
                                  For {settings.shop_name?.toUpperCase() || 'JOYRAM HARDWARE'}
                                </p>
                                <div style={{ height: '42px' }}></div>
                                <p style={{ fontSize: '11px', fontWeight: 600, borderTop: '1px solid #334155', display: 'inline-block', paddingTop: '2px', color: '#334155' }}>
                                  Authorized Signatory
                                </p>
                              </div>
                            ) : (
                              <div className="gst-single-line-declaration">
                                FOR {settings.shop_name?.toUpperCase() || 'JOYRAM HARDWARE'} — This is a computer-generated tax invoice and does not require a physical or authorized signature.
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Clean Page Footer Bar */}
                      <div className="px-3 py-1 border-t border-slate-700 bg-slate-50 flex items-center justify-between text-[7.5pt] text-slate-700 font-semibold">
                        <span>{settings.shop_name} | GST Tax Invoice #{invoice.invoice_number}</span>
                        <span>Page {pIdx + 1} of {totalPages}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* ============================================================== */
              /* CASE 2: CLEAN RETAIL INVOICE / ESTIMATE / ORDER / THERMAL */
              /* ============================================================== */
              <div>
                {pages.map((pageData, pIdx) => {
                  const isFirstPage = pIdx === 0;
                  const isLastPage = pIdx === totalPages - 1;

                  return (
                    <div
                      key={pIdx}
                      className={`space-y-4 bg-white text-black p-4 sm:p-6 ${
                        pIdx > 0 ? 'mt-6 page-break-before' : ''
                      }`}
                      style={{
                        minHeight: printFormat === 'A4' ? '275mm' : 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div className="space-y-4">
                        {/* Header: Shop Details */}
                        {isFirstPage ? (
                          <>
                            <div className="flex justify-between items-start pb-4 border-b-2 border-slate-900">
                              <div className="space-y-1">
                                <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
                                  {settings.shop_name}
                                </h1>
                                <p className="text-slate-600 max-w-sm leading-relaxed text-xs">{settings.address}</p>
                                <p className="text-slate-600 font-medium text-xs">
                                  Phone: {settings.phone1} {settings.phone2 ? `| ${settings.phone2}` : ''}
                                </p>
                                {isTaxInvoice && settings.gstin && (
                                  <p className="font-mono font-bold text-slate-900 text-xs">
                                    GSTIN: <span className="bg-slate-100 px-1.5 py-0.5 rounded">{settings.gstin}</span>
                                  </p>
                                )}
                              </div>

                              <div className="text-right space-y-1">
                                <span className="inline-block px-3 py-1 rounded-md bg-slate-900 text-white font-black text-xs uppercase tracking-wider">
                                  {documentTitle}
                                </span>
                                <p className="font-mono font-bold text-sm text-slate-900 pt-1">
                                  #{invoice.invoice_number}
                                </p>
                                <p className="text-slate-600 font-medium text-xs">Date: {invoice.date}</p>
                              </div>
                            </div>

                            {/* Bill To Customer Section */}
                            <div className="grid grid-cols-2 gap-4 py-3 border-b border-slate-200">
                              <div>
                                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                                  Billed To / Customer Details:
                                </span>
                                <h3 className="font-bold text-sm text-slate-900">{displayPartyName}</h3>
                                {displayPartyPhone && (
                                  <p className="text-slate-600 text-xs">Phone: {displayPartyPhone}</p>
                                )}
                                {displayPartyAddress && (
                                  <p className="text-slate-600 text-xs">{displayPartyAddress}</p>
                                )}
                                {isTaxInvoice && displayPartyGstin && (
                                  <p className="text-slate-600 text-xs font-mono font-semibold">GSTIN: {displayPartyGstin}</p>
                                )}
                              </div>

                              <div className="text-right flex flex-col justify-end items-end">
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="flex justify-between items-center pb-2 border-b border-slate-300 text-xs">
                            <span className="font-bold text-slate-900 uppercase">{settings.shop_name}</span>
                            <span className="font-mono font-bold">
                              {documentTitle} #{invoice.invoice_number} (Page {pIdx + 1} of {totalPages})
                            </span>
                          </div>
                        )}

                        {/* Items Table */}
                        <div className="py-2">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-800 text-[11px] uppercase font-bold text-slate-700">
                              <tr>
                                <th className="py-2 px-1 w-8">#</th>
                                <th className="py-2 px-2">Description of Goods</th>
                                <th className="py-2 px-2 text-center w-16">Qty</th>
                                <th className="py-2 px-2 text-right w-24">Rate (₹)</th>
                                <th className="py-2 px-2 text-right w-24">Total (₹)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {pageData.items.map((it, idx) => (
                                <tr key={idx} className="align-top">
                                  <td className="py-2 px-1 font-mono text-slate-400">
                                    {pageData.startIdx + idx + 1}
                                  </td>
                                  <td className="py-2 px-2">
                                    <span className="font-bold text-slate-900 block">
                                      {it.product_name}
                                    </span>
                                    <span className="text-[11px] text-slate-500 font-medium">
                                      Pack: {it.pack_size || it.unit}
                                      {it.color_code && (
                                        <span className="ml-2 font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded">
                                          Shade: {it.color_code}
                                        </span>
                                      )}
                                    </span>
                                  </td>
                                  <td className="py-2 px-2 text-center font-bold">
                                    {it.quantity} {it.unit}
                                  </td>
                                  <td className="py-2 px-2 text-right font-bold">
                                    {(it.bundled_rate || it.rate || 0).toFixed(2)}
                                  </td>
                                  <td className="py-2 px-2 text-right font-black text-slate-900">
                                    {(it.total || 0).toFixed(2)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {!isLastPage && (
                          <div className="py-2 text-center text-xs italic text-slate-500 border-b border-slate-200">
                            (Continued on Page {pIdx + 2}...)
                          </div>
                        )}

                        {/* Invoice Footer Breakdown & UPI QR (On Final Page) */}
                        {isLastPage && (
                          <div className="pt-4 border-t-2 border-slate-900 grid grid-cols-2 gap-6">
                            {/* Left Side: Total in Words & Payment QR */}
                            <div className="space-y-3">
                              <div>
                                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                                  Amount in Words:
                                </span>
                                <p className="font-bold text-slate-900 italic text-xs leading-tight">
                                  {formatChargeableWords(invoice.grand_total)}
                                </p>
                              </div>

                              {/* Bank Details */}
                              {settings.bank_name && (
                                <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-[10px] space-y-0.5">
                                  <span className="font-bold text-slate-800 block">Bank Details:</span>
                                  <p className="text-slate-600">
                                    {settings.bank_name} | A/C: <span className="font-mono font-bold">{settings.bank_account_no}</span>
                                  </p>
                                  <p className="text-slate-600">
                                    IFSC: <span className="font-mono font-bold uppercase">{settings.bank_ifsc}</span> | {settings.bank_branch}
                                  </p>
                                </div>
                              )}

                              {/* UPI QR Code */}
                              {settings.upi_id && upiPayUrl && (
                                <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200 inline-flex">
                                  <QRCodeSVG value={upiPayUrl} size={55} />
                                  <div className="text-[10px]">
                                    <span className="font-bold uppercase tracking-wider block text-slate-800">
                                      Scan & Pay via UPI
                                    </span>
                                    <span className="font-mono text-slate-500 block truncate max-w-[150px]">
                                      {settings.upi_id}
                                    </span>
                                    <span className="text-emerald-600 font-bold block mt-0.5">
                                      Amount: {formatCurrency(invoice.balance_due > 0 ? invoice.balance_due : invoice.grand_total)}
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* Terms */}
                              {settings.terms && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                                    Terms & Conditions:
                                  </span>
                                  <p className="text-[10px] text-slate-500 leading-relaxed max-w-sm">
                                    {(settings.terms || '').split(/\\n|\n/).map((line, idx, arr) => (
                                      <React.Fragment key={idx}>
                                        {line}
                                        {idx < arr.length - 1 && <br />}
                                      </React.Fragment>
                                    ))}
                                  </p>
                                </div>
                              )}
                            </div>

                            {/* Right Side: Totals calculation */}
                            <div className="space-y-2 text-xs">
                              <div className="flex justify-between text-slate-600">
                                <span>Subtotal:</span>
                                <span className="font-semibold text-slate-900">
                                  {formatCurrency(invoice.subtotal)}
                                </span>
                              </div>

                              {invoice.discount_amount > 0 && (
                                <div className="flex justify-between text-rose-600 font-semibold">
                                  <span>Discount:</span>
                                  <span>-{formatCurrency(invoice.discount_amount)}</span>
                                </div>
                              )}

                              {invoice.return_amount && invoice.return_amount > 0 ? (
                                <div className="flex justify-between text-rose-600 font-semibold">
                                  <span>Less: Returned Goods / Adjustment:</span>
                                  <span>-{formatCurrency(invoice.return_amount)}</span>
                                </div>
                              ) : null}

                              {invoice.round_off !== 0 && (
                                <div className="flex justify-between text-slate-500 text-[11px]">
                                  <span>Round Off:</span>
                                  <span>
                                    {invoice.round_off > 0
                                      ? `+${invoice.round_off.toFixed(2)}`
                                      : invoice.round_off.toFixed(2)}
                                  </span>
                                </div>
                              )}

                              <div className="pt-2 border-t-2 border-slate-900 flex justify-between font-black text-base text-slate-900">
                                <span>Current Bill Total:</span>
                                <span className="text-lg">{formatCurrency(invoice.grand_total)}</span>
                              </div>

                              {invoice.previous_due_added && invoice.previous_due_added > 0 ? (
                                <>
                                  <div className="flex justify-between text-slate-700 text-xs">
                                    <span>+ Previous Due Added:</span>
                                    <span className="font-mono font-bold">+{formatCurrency(invoice.previous_due_added)}</span>
                                  </div>
                                  <div className="pt-1 border-t border-slate-300 flex justify-between font-black text-sm text-slate-900">
                                    <span>Combined Total Payable:</span>
                                    <span className="font-mono">{formatCurrency(invoice.grand_total + invoice.previous_due_added)}</span>
                                  </div>
                                </>
                              ) : null}

                              {/* Conditional Footer: Authorized Signatory Box OR Single Straight-Line Declaration */}
                              {includeAuthorizedSignatory ? (
                                <div style={{ textAlign: 'right', marginTop: '16px' }}>
                                  <p style={{ fontWeight: 700, fontSize: '11px', color: '#1e293b' }}>
                                    For {settings.shop_name?.toUpperCase() || 'JOYRAM HARDWARE'}
                                  </p>
                                  <div style={{ height: '42px' }}></div>
                                  <p style={{ fontSize: '11px', fontWeight: 600, borderTop: '1px solid #334155', display: 'inline-block', paddingTop: '2px', color: '#334155' }}>
                                    Authorized Signatory
                                  </p>
                                </div>
                              ) : (
                                <div className="pt-4 text-center">
                                  <p className="text-[10px] font-bold text-slate-700 italic">
                                    FOR {settings.shop_name?.toUpperCase() || 'JOYRAM HARDWARE'} — This is a computer-generated bill and does not require a physical or authorized signature.
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Footer */}
                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
                        <span>{settings.shop_name} | {documentTitle} #{invoice.invoice_number}</span>
                        <span>Page {pIdx + 1} of {totalPages}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
