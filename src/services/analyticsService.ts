import { dbService } from '../database/db';
import { GSTSummaryReport } from '../types';

export const analyticsService = {
  getSummary(startDate: string, endDate: string): GSTSummaryReport {
    // 1. Sales Invoices (Non-GST)
    const salesInvRows = dbService.query<any>(
      `SELECT COALESCE(SUM(grand_total), 0) as total FROM invoices 
       WHERE invoice_type = 'SALES_INVOICE' AND date >= ? AND date <= ?`,
      [startDate, endDate]
    );
    const salesInvoiceTotal = Number(salesInvRows[0]?.total) || 0;

    // 2. Tax Invoices (GST)
    const taxInvRows = dbService.query<any>(
      `SELECT 
        COALESCE(SUM(grand_total), 0) as total,
        COALESCE(SUM(subtotal - discount_amount), 0) as taxable_value,
        COALESCE(SUM(cgst_amount), 0) as cgst,
        COALESCE(SUM(sgst_amount), 0) as sgst,
        COALESCE(SUM(total_tax), 0) as total_tax
       FROM invoices 
       WHERE invoice_type = 'TAX_INVOICE' AND date >= ? AND date <= ?`,
      [startDate, endDate]
    );
    const taxInvoiceTotal = Number(taxInvRows[0]?.total) || 0;
    const taxableSalesGst = Number(taxInvRows[0]?.taxable_value) || 0;
    const cgstCollected = Number(taxInvRows[0]?.cgst) || 0;
    const sgstCollected = Number(taxInvRows[0]?.sgst) || 0;
    const outputGstCollected = Number(taxInvRows[0]?.total_tax) || 0;

    // Combined Total Sales
    const totalSales = salesInvoiceTotal + taxInvoiceTotal;

    // 3. Purchases & Dedicated GST Input Tracking
    const purRows = dbService.query<any>(
      `SELECT 
        COALESCE(SUM(grand_total), 0) as total,
        COALESCE(SUM(total_gst_input), 0) as gst_input
       FROM purchases 
       WHERE date >= ? AND date <= ?`,
      [startDate, endDate]
    );
    const totalPurchases = Number(purRows[0]?.total) || 0;
    const totalGstInput = Number(purRows[0]?.gst_input) || 0;

    // 4. Expenses
    const expRows = dbService.query<any>(
      `SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE date >= ? AND date <= ?`,
      [startDate, endDate]
    );
    const totalExpenses = Number(expRows[0]?.total) || 0;

    // 5. Net GST Payable vs ITC Carry Forward
    const diff = outputGstCollected - totalGstInput;
    const netGstPayable = diff > 0 ? diff : 0;
    const itcCreditCarryForward = diff < 0 ? Math.abs(diff) : 0;

    return {
      period_label: `${startDate} to ${endDate}`,
      total_sales: totalSales,
      sales_invoice_total: salesInvoiceTotal,
      tax_invoice_total: taxInvoiceTotal,
      total_purchases: totalPurchases,
      total_expenses: totalExpenses,
      taxable_sales_gst: taxableSalesGst,
      output_gst_collected: outputGstCollected,
      cgst_collected: cgstCollected,
      sgst_collected: sgstCollected,
      total_gst_input: totalGstInput,
      net_gst_payable: netGstPayable,
      itc_credit_carry_forward: itcCreditCarryForward
    };
  },

  getTransactions(startDate: string, endDate: string) {
    const allInvoices = dbService.query<any>(
      `SELECT * FROM invoices WHERE date >= ? AND date <= ? ORDER BY date DESC, created_at DESC`,
      [startDate, endDate]
    );

    const items = dbService.query<any>(
      `SELECT * FROM invoice_items WHERE invoice_id IN (
        SELECT id FROM invoices WHERE date >= ? AND date <= ?
      )`,
      [startDate, endDate]
    );

    const itemMap: Record<string, any[]> = {};
    items.forEach((it) => {
      if (!itemMap[it.invoice_id]) itemMap[it.invoice_id] = [];
      itemMap[it.invoice_id].push({
        ...it,
        is_paint_base: Boolean(it.is_paint_base),
      });
    });

    const sales = allInvoices.map((inv) => ({
      ...inv,
      items: itemMap[inv.id] || [],
    }));

    const purchases = dbService.query<any>(
      `SELECT * FROM purchases WHERE date >= ? AND date <= ? ORDER BY date DESC, created_at DESC`,
      [startDate, endDate]
    );

    const expenses = dbService.query<any>(
      `SELECT * FROM expenses WHERE date >= ? AND date <= ? ORDER BY date DESC, created_at DESC`,
      [startDate, endDate]
    );

    return { sales, purchases, expenses };
  }
};
