import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  Calendar,
  TrendingUp,
  TrendingDown,
  ShoppingBag,
  Wallet,
  Receipt,
  FileCheck2,
  FileText,
  DollarSign,
  Filter,
  Eye,
  ArrowRight,
  ShieldAlert,
  Sparkles,
  RefreshCw,
  Trash2
} from 'lucide-react';
import { analyticsService } from '../../services/analyticsService';
import { salesService } from '../../services/salesService';
import { inventoryService } from '../../services/inventoryService';
import { formatCurrency } from '../../utils/formatters';
import { Invoice } from '../../types';
import { InvoicePrintModal } from '../sales/InvoicePrintModal';
import { AppSettings } from '../../types';
import { undoService } from '../../services/undoService';

interface HistoryAnalyticsViewProps {
  settings: AppSettings;
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type DateQuickFilter = 'today' | '7days' | '1month' | 'custom';

export const HistoryAnalyticsView: React.FC<HistoryAnalyticsViewProps> = ({
  settings,
  onRefresh,
  onToast,
}) => {
  const [quickFilter, setQuickFilter] = useState<DateQuickFilter>('1month');

  // Dates
  const todayStr = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(todayStr);

  const applyQuickFilter = (qf: DateQuickFilter) => {
    setQuickFilter(qf);
    const end = new Date().toISOString().slice(0, 10);
    setEndDate(end);

    const d = new Date();
    if (qf === 'today') {
      setStartDate(end);
    } else if (qf === '7days') {
      d.setDate(d.getDate() - 7);
      setStartDate(d.toISOString().slice(0, 10));
    } else if (qf === '1month') {
      d.setDate(d.getDate() - 30);
      setStartDate(d.toISOString().slice(0, 10));
    }
  };

  // Transaction history tab
  const [activeTab, setActiveTab] = useState<'sales' | 'purchases' | 'expenses'>('sales');

  // Preview invoice modal
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);

  // Fetch summary and transactions
  const summary = useMemo(() => {
    return analyticsService.getSummary(startDate, endDate);
  }, [startDate, endDate]);

  const transactions = useMemo(() => {
    return analyticsService.getTransactions(startDate, endDate);
  }, [startDate, endDate]);

  const inventoryValuation = useMemo(() => {
    return inventoryService.getTotalInventoryValuation();
  }, []);

  return (
    <div className="h-full min-h-0 flex-1 flex flex-col overflow-hidden bg-slate-50/50 dark:bg-slate-950 p-6 space-y-5 pb-6">
      {/* Header & Date Range Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-purple-600" />
            <span>Total History & GST Analytics Dashboard</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time financial performance, Output vs. Input GST calculation & audit trail
          </p>
        </div>

        {/* Date Filter & Refresh Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              onRefresh();
              onToast('Analytics data refreshed from SQLite', 'success');
            }}
            title="Refresh Analytics Metrics"
            className="p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer shadow-sm"
          >
            <RefreshCw className="w-4 h-4 text-purple-500" />
          </button>

          <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm text-xs font-semibold">
            <button
              onClick={() => applyQuickFilter('today')}
              className={`px-3 py-1.5 rounded-xl transition cursor-pointer ${
                quickFilter === 'today'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => applyQuickFilter('7days')}
              className={`px-3 py-1.5 rounded-xl transition cursor-pointer ${
                quickFilter === '7days'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Last 7 Days
            </button>
            <button
              onClick={() => applyQuickFilter('1month')}
              className={`px-3 py-1.5 rounded-xl transition cursor-pointer ${
                quickFilter === '1month'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Last 1 Month
            </button>
            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-800">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setQuickFilter('custom');
                }}
                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setQuickFilter('custom');
                }}
                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* 1. Total Sales (Combined & Breakdown) */}
        <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">1. Total Sales</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center text-indigo-600">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
            {formatCurrency(summary.total_sales)}
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px]">
            <div className="flex justify-between text-slate-500">
              <span>Sales (Non-GST):</span>
              <span className="font-semibold">{formatCurrency(summary.sales_invoice_total)}</span>
            </div>
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
              <span>Tax (GST Bill):</span>
              <span className="font-bold">{formatCurrency(summary.tax_invoice_total)}</span>
            </div>
          </div>
        </div>

        {/* 2. Total Purchases */}
        <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">2. Total Purchases</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950 flex items-center justify-center text-emerald-600">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {formatCurrency(summary.total_purchases)}
          </div>
          <p className="text-[11px] text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800">
            Purchased from suppliers in period
          </p>
        </div>

        {/* 3. Total Operational Expenses */}
        <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">3. Shop Expenses</span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950 flex items-center justify-center text-rose-600">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">
            {formatCurrency(summary.total_expenses)}
          </div>
          <p className="text-[11px] text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800">
            Electricity, labor, rent (Strictly excludes inventory)
          </p>
        </div>

        {/* 4. Total Inventory Stock Valuation (Asset) */}
        <div className="p-4 rounded-3xl bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-transparent dark:from-emerald-950/40 dark:via-teal-950/20 border border-emerald-300 dark:border-emerald-800/80 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
              4. Inventory Stock Value
            </span>
            <span className="text-[9px] px-1.5 py-0.2 rounded font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
              Asset
            </span>
          </div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
            {formatCurrency(inventoryValuation)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-3 border-t border-emerald-200 dark:border-emerald-800/60 font-medium">
            Sum of (Stock Qty × Purchase Price) across all items
          </p>
        </div>

        {/* 5. GST Summary & Tax Liability Card */}
        <div className="p-4 rounded-3xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/80 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-purple-700 dark:text-purple-300">
              5. GST Tax Liability & ITC
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-200 dark:bg-purple-900 text-purple-800 dark:text-purple-200 font-bold">
              NET GST
            </span>
          </div>

          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Output GST:</span>
              <span className="font-bold">{formatCurrency(summary.output_gst_collected)}</span>
            </div>
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
              <span>Input Tax Credit (ITC):</span>
              <span className="font-bold">-{formatCurrency(summary.total_gst_input)}</span>
            </div>
          </div>

          <div className="pt-2 border-t border-purple-200 dark:border-purple-800/80">
            {summary.net_gst_payable > 0 ? (
              <div>
                <span className="text-[10px] text-purple-700 dark:text-purple-300 block font-semibold">
                  Net GST Payable:
                </span>
                <span className="text-lg font-black text-purple-700 dark:text-purple-300">
                  {formatCurrency(summary.net_gst_payable)}
                </span>
              </div>
            ) : (
              <div>
                <span className="text-[10px] text-emerald-700 dark:text-emerald-300 block font-bold">
                  ITC Carry-Forward:
                </span>
                <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(summary.itc_credit_carry_forward)}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Unified Transaction History Table */}
      <div className="flex-1 overflow-hidden bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col">
        {/* Tabs Bar */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
            <button
              onClick={() => setActiveTab('sales')}
              className={`px-4 py-1.5 rounded-lg transition cursor-pointer ${
                activeTab === 'sales'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All Sales Bills ({transactions.sales.length})
            </button>
            <button
              onClick={() => setActiveTab('purchases')}
              className={`px-4 py-1.5 rounded-lg transition cursor-pointer ${
                activeTab === 'purchases'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All Purchase Bills ({transactions.purchases.length})
            </button>
            <button
              onClick={() => setActiveTab('expenses')}
              className={`px-4 py-1.5 rounded-lg transition cursor-pointer ${
                activeTab === 'expenses'
                  ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All Expenses ({transactions.expenses.length})
            </button>
          </div>

          <span className="text-xs text-slate-400">
            Showing records between <strong className="text-slate-700 dark:text-slate-300">{startDate}</strong> and <strong className="text-slate-700 dark:text-slate-300">{endDate}</strong>
          </span>
        </div>

        {/* Tab Tables */}
        <div className="flex-1 overflow-y-auto scrollbar-thin">
          {activeTab === 'sales' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4 text-right">Tax (GST)</th>
                  <th className="py-3 px-4 text-right">Grand Total</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {transactions.sales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-slate-500">{s.date}</td>
                    <td className="py-3 px-4 font-bold font-mono text-slate-900 dark:text-white">
                      #{s.invoice_number}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 font-bold text-[10px]">
                        {s.invoice_type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">
                      {s.party_name}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600">
                      {formatCurrency(s.total_tax || 0)}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-slate-900 dark:text-white">
                      {formatCurrency(s.grand_total)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          s.payment_status === 'PAID'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700'
                            : s.payment_status === 'CONVERTED'
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-rose-100 dark:bg-rose-950 text-rose-700'
                        }`}
                      >
                        {s.payment_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            const full = s.items && s.items.length > 0 ? s : (salesService.getInvoiceById(s.id) || s);
                            setSelectedInvoice(full);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800 hover:text-indigo-600 transition cursor-pointer"
                        >
                          View / Print
                        </button>
                        <button
                          type="button"
                          onClick={() => setInvoiceToDelete(s)}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                          title="Delete Invoice (Reverses stock & ledger)"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'purchases' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Bill #</th>
                  <th className="py-3 px-4">Supplier Name</th>
                  <th className="py-3 px-4 text-right">GST Input (ITC)</th>
                  <th className="py-3 px-4 text-right">Bill Total</th>
                  <th className="py-3 px-4">Payment Mode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {transactions.purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-slate-500">{p.date}</td>
                    <td className="py-3 px-4 font-bold font-mono text-slate-900 dark:text-white">
                      #{p.bill_no}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">
                      {p.supplier_name}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(p.total_gst_input)}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-slate-900 dark:text-white">
                      {formatCurrency(p.grand_total)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-600 dark:text-slate-300">
                      {p.payment_mode}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'expenses' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Paid To</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {transactions.expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-slate-500">{e.date}</td>
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                      {e.category}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">
                      {e.paid_to}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{e.payment_mode}</td>
                    <td className="py-3 px-4 text-slate-500 italic">{e.notes || '—'}</td>
                    <td className="py-3 px-4 text-right font-black text-rose-600 dark:text-rose-400">
                      -{formatCurrency(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* View Selected Invoice Modal */}
      {selectedInvoice && (
        <InvoicePrintModal
          invoice={selectedInvoice}
          settings={settings}
          onClose={() => setSelectedInvoice(null)}
          onToast={onToast}
        />
      )}

      {/* Permanent Invoice Deletion Safety Confirmation Modal */}
      {invoiceToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center mb-1">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                Delete Invoice #{invoiceToDelete.invoice_number}?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                Are you sure you want to permanently delete Invoice <strong>#{invoiceToDelete.invoice_number}</strong>? Stock and party ledger balances associated with this bill will be reversed.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setInvoiceToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    const snapshot = salesService.getInvoiceSnapshot(invoiceToDelete.id);
                    const invNum = invoiceToDelete.invoice_number;
                    salesService.deleteInvoice(invoiceToDelete.id);
                    if (snapshot) {
                      undoService.push({
                        type: 'DELETE_INVOICE',
                        description: `Deleted Invoice #${invNum}`,
                        undo: () => {
                          salesService.restoreInvoice(snapshot);
                          onRefresh();
                        },
                      });
                    }
                    onRefresh();
                    onToast(`Invoice #${invNum} deleted. Stock & ledger reversed. (Press Ctrl+Z to undo)`, 'success');
                    setInvoiceToDelete(null);
                  } catch (err: any) {
                    onToast('Failed to delete invoice: ' + err.message, 'error');
                  }
                }}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
