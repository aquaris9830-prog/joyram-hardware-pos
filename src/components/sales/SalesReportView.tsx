import React, { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp,
  Calendar,
  DollarSign,
  CreditCard,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  Receipt,
  FileCheck2,
  Clock,
  CheckCircle2,
  AlertCircle,
  Eye,
  PlusCircle,
  Wallet,
  RefreshCw,
  Trash2,
  EyeOff,
  Search,
  Printer,
  Download,
  FileText,
  Edit2
} from 'lucide-react';
import { AppSettings, Invoice, Party, AcknowledgementReceipt } from '../../types';
import { salesService } from '../../services/salesService';
import { settingsService } from '../../services/settingsService';
import { partyService } from '../../services/partyService';
import { formatCurrency } from '../../utils/formatters';
import { InvoicePrintModal } from './InvoicePrintModal';
import { AcknowledgementReceiptModal } from './AcknowledgementReceiptModal';
import { dialogService } from '../../services/dialogService';
import { undoService } from '../../services/undoService';
import { usePrivacy } from '../../services/privacyService';

interface SalesReportViewProps {
  settings: AppSettings;
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  initialTab?: 'invoices' | 'collections' | 'credits';
  onEditInvoice?: (invoice: Invoice) => void;
  hideTaxSummary?: boolean;
}

type PeriodPreset = 'today' | 'yesterday' | 'week' | 'month' | 'custom';

export const SalesReportView: React.FC<SalesReportViewProps> = ({
  settings,
  onRefresh,
  onToast,
  initialTab = 'invoices',
  onEditInvoice,
  hideTaxSummary = false
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('today');
  const [customStartDate, setCustomStartDate] = useState(todayStr);
  const [customEndDate, setCustomEndDate] = useState(todayStr);

  const [activeTab, setActiveTab] = useState<'invoices' | 'collections' | 'credits'>(initialTab);
  const [transactionTypeFilter, setTransactionTypeFilter] = useState<'ALL' | 'SI' | 'TAX_INVOICE'>('ALL');
  const { isMasked, togglePrivacy } = usePrivacy();

  // Party Search & Group Category Filter States
  const [partySearchQuery, setPartySearchQuery] = useState('');
  const [debouncedPartySearchQuery, setDebouncedPartySearchQuery] = useState('');
  const [selectedPartyCategory, setSelectedPartyCategory] = useState<string>('ALL');
  const [partyCategories, setPartyCategories] = useState<string[]>(() => partyService.getPartyCategories());
  const [parties, setParties] = useState<Party[]>(() => partyService.getParties());

  // Debounce party search input for smooth performance on large invoice lists
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPartySearchQuery(partySearchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [partySearchQuery]);

  // Payment methods list
  const [paymentMethods, setPaymentMethods] = useState<string[]>(() => settingsService.getPaymentMethods());

  // Modal for collecting due or viewing invoice
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<Invoice | null>(null);
  const [dueCollectAmount, setDueCollectAmount] = useState<number | ''>('');
  const [dueCollectDate, setDueCollectDate] = useState(todayStr);
  const [dueCollectMode, setDueCollectMode] = useState<string>('Cash');
  const [dueCollectNotes, setDueCollectNotes] = useState('');

  // Modals (Invoice Print & Payment Acknowledgement Receipt)
  const [printedInvoice, setPrintedInvoice] = useState<Invoice | null>(null);
  const [printedReceipt, setPrintedReceipt] = useState<AcknowledgementReceipt | null>(null);

  // Selected collections for consolidated receipt
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<Set<string>>(new Set());

  // Invoice Delete Safety Modal
  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Reactive listener for any billing or due collection changes across the app
  React.useEffect(() => {
    const handleSalesChanged = () => {
      setRefreshTick((t) => t + 1);
      setParties(partyService.getParties());
      setPartyCategories(partyService.getPartyCategories());
    };
    window.addEventListener('sales-data-changed', handleSalesChanged);
    return () => window.removeEventListener('sales-data-changed', handleSalesChanged);
  }, []);

  // Compute date range based on preset
  const { startDate, endDate } = useMemo(() => {
    const now = new Date();
    if (periodPreset === 'today') {
      return { startDate: todayStr, endDate: todayStr };
    }
    if (periodPreset === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const yStr = y.toISOString().slice(0, 10);
      return { startDate: yStr, endDate: yStr };
    }
    if (periodPreset === 'week') {
      const w = new Date(now);
      w.setDate(w.getDate() - 7);
      return { startDate: w.toISOString().slice(0, 10), endDate: todayStr };
    }
    if (periodPreset === 'month') {
      const m = new Date(now.getFullYear(), now.getMonth(), 1);
      return { startDate: m.toISOString().slice(0, 10), endDate: todayStr };
    }
    // Custom
    return { startDate: customStartDate, endDate: customEndDate };
  }, [periodPreset, todayStr, customStartDate, customEndDate]);

  // Fetch report data
  const report = useMemo(() => {
    return salesService.getSalesReport(startDate, endDate);
  }, [startDate, endDate, refreshTick]);

  // Lookup map for fast party group & keywords match
  const partyLookup = useMemo(() => {
    const map: { [key: string]: Party } = {};
    parties.forEach((p) => {
      if (p.id) map[p.id] = p;
      if (p.name) map[p.name.toLowerCase().trim()] = p;
    });
    return map;
  }, [parties, refreshTick]);

  // Filtered Invoices based on search query, group category, and transaction type filter
  const filteredInvoices = useMemo(() => {
    return report.invoices.filter((inv) => {
      if (transactionTypeFilter === 'SI' && inv.invoice_type !== 'SALES_INVOICE') {
        return false;
      }
      if (transactionTypeFilter === 'TAX_INVOICE' && inv.invoice_type !== 'TAX_INVOICE') {
        return false;
      }

      const linkedParty = (inv.party_id && partyLookup[inv.party_id]) || (inv.party_name && partyLookup[inv.party_name.toLowerCase().trim()]);

      if (selectedPartyCategory !== 'ALL') {
        const pType = linkedParty?.party_type || 'Customer';
        if (pType !== selectedPartyCategory) return false;
      }

      if (debouncedPartySearchQuery.trim()) {
        const q = debouncedPartySearchQuery.toLowerCase().trim();
        const matchName = inv.party_name?.toLowerCase().includes(q);
        const matchPhone = inv.party_phone?.toLowerCase().includes(q);
        const matchInvNo = inv.invoice_number?.toLowerCase().includes(q);
        const matchMode = inv.payment_mode?.toLowerCase().includes(q);
        const matchDesc = linkedParty?.description?.toLowerCase().includes(q);
        const matchNotes = linkedParty?.notes?.toLowerCase().includes(q);
        const matchAddress = linkedParty?.address?.toLowerCase().includes(q);
        const matchGstin = (inv.party_gstin || linkedParty?.gstin)?.toLowerCase().includes(q);
        if (!matchName && !matchPhone && !matchInvNo && !matchMode && !matchDesc && !matchNotes && !matchAddress && !matchGstin) {
          return false;
        }
      }

      return true;
    });
  }, [report.invoices, partyLookup, selectedPartyCategory, debouncedPartySearchQuery, transactionTypeFilter]);

  // Filtered Collections based on search query and group category
  const filteredCollections = useMemo(() => {
    return report.collections.filter((col) => {
      const linkedParty = (col.party_id && partyLookup[col.party_id]) || (col.party_name && partyLookup[col.party_name.toLowerCase().trim()]);

      if (selectedPartyCategory !== 'ALL') {
        const pType = linkedParty?.party_type || 'Customer';
        if (pType !== selectedPartyCategory) return false;
      }

      if (debouncedPartySearchQuery.trim()) {
        const q = debouncedPartySearchQuery.toLowerCase().trim();
        const matchName = col.party_name?.toLowerCase().includes(q);
        const matchInvNo = col.invoice_number?.toLowerCase().includes(q);
        const matchNotes = col.notes?.toLowerCase().includes(q);
        const matchMode = col.payment_mode?.toLowerCase().includes(q);
        const matchDesc = linkedParty?.description?.toLowerCase().includes(q);
        const matchPartyNotes = linkedParty?.notes?.toLowerCase().includes(q);
        if (!matchName && !matchInvNo && !matchNotes && !matchMode && !matchDesc && !matchPartyNotes) {
          return false;
        }
      }

      return true;
    });
  }, [report.collections, partyLookup, selectedPartyCategory, debouncedPartySearchQuery]);

  // Filtered Customer Credits based on search query and group category
  const filteredCredits = useMemo(() => {
    return report.creditByParty.filter((cp) => {
      const linkedParty = partyLookup[cp.party_name.toLowerCase().trim()];

      if (selectedPartyCategory !== 'ALL') {
        const pType = linkedParty?.party_type || 'Customer';
        if (pType !== selectedPartyCategory) return false;
      }

      if (partySearchQuery.trim()) {
        const q = partySearchQuery.toLowerCase().trim();
        const matchName = cp.party_name?.toLowerCase().includes(q);
        const matchPhone = cp.party_phone?.toLowerCase().includes(q);
        const matchDesc = linkedParty?.description?.toLowerCase().includes(q);
        const matchNotes = linkedParty?.notes?.toLowerCase().includes(q);
        if (!matchName && !matchPhone && !matchDesc && !matchNotes) {
          return false;
        }
      }

      return true;
    });
  }, [report.creditByParty, partyLookup, selectedPartyCategory, partySearchQuery]);

  const handleRecordDuePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceForPayment) return;
    const amount = Number(dueCollectAmount);
    if (!amount || amount <= 0) {
      await dialogService.alert('Please enter a valid payment amount');
      return;
    }

    try {
      const updatedInv = salesService.recordInvoiceDuePayment({
        invoice_id: selectedInvoiceForPayment.id,
        amount,
        payment_date: dueCollectDate,
        payment_mode: dueCollectMode,
        notes: dueCollectNotes || 'Collected via Sales Report'
      });
      const prevBal = selectedInvoiceForPayment.balance_due;
      const remBal = Math.max(0, Number((prevBal - amount).toFixed(2)));
      onToast(`Recorded ₹${amount.toFixed(2)} due payment successfully for Bill #${selectedInvoiceForPayment.invoice_number}!`, 'success');
      setSelectedInvoiceForPayment(null);
      setDueCollectAmount('');
      setDueCollectNotes('');
      setRefreshTick((t) => t + 1);
      onRefresh();

      // Open Acknowledgement Receipt Modal
      const rec: AcknowledgementReceipt = {
        receipt_number: `REC-${dueCollectDate.replace(/-/g, '')}-${updatedInv.invoice_number}`,
        payment_date: dueCollectDate,
        party_name: updatedInv.party_name,
        party_phone: updatedInv.party_phone,
        party_address: updatedInv.party_address,
        party_gstin: updatedInv.party_gstin,
        invoice_number: updatedInv.invoice_number,
        invoice_date: updatedInv.date,
        payment_mode: dueCollectMode,
        amount_received: amount,
        total_bill_amount: updatedInv.grand_total,
        previous_balance: prevBal,
        remaining_balance: remBal,
        payment_status: remBal <= 0.01 ? 'PAID' : 'PARTIAL',
        notes: dueCollectNotes || 'Collected via Sales Report',
        receipt_type: 'DUE_COLLECTION'
      };
      setPrintedReceipt(rec);
    } catch (err: any) {
      onToast('Error recording payment: ' + err.message, 'error');
    }
  };

  return (
    <div className="h-full min-h-0 flex-1 overflow-y-auto scrollbar-thin bg-slate-50/50 dark:bg-slate-950 p-6 space-y-6 pb-20">
      {/* Header & Title */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            <span>Sales & Daily Collection Inflow Report</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track daily direct sales, customer credit given (Udhaar), previous due collections & net cash flow
          </p>
        </div>

        {/* Quick Period Presets & Refresh */}
        <div className="flex items-center gap-2">
          {/* Privacy Eye Toggle */}
          <button
            onClick={() => {
              const masked = togglePrivacy();
              onToast(masked ? 'Privacy Mode Enabled (Numbers masked)' : 'Privacy Mode Disabled (Metrics visible)', 'success');
            }}
            title={isMasked ? 'Click to Reveal Profit & Sales' : 'Click to Mask Sensitive Numbers (Privacy Mode)'}
            className={`p-2.5 rounded-2xl border transition cursor-pointer shadow-sm ${
              isMasked
                ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {isMasked ? <EyeOff className="w-4 h-4 text-amber-600" /> : <Eye className="w-4 h-4 text-indigo-500" />}
          </button>

          <button
            onClick={() => {
              onRefresh();
              onToast('Sales report data refreshed from SQLite', 'success');
            }}
            title="Refresh Report Data"
            className="p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer shadow-sm"
          >
            <RefreshCw className="w-4 h-4 text-indigo-500" />
          </button>

          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm text-xs font-semibold">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'week', label: 'Last 7 Days' },
                { id: 'month', label: 'This Month' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriodPreset(p.id)}
                className={`px-3 py-1.5 rounded-xl transition cursor-pointer ${
                  periodPreset === p.id
                    ? 'bg-indigo-600 text-white shadow-sm font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Custom Date Range Picker (shown when preset === 'custom') */}
      {periodPreset === 'custom' && (
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-500">From Date:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-500">To Date:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
            />
          </div>
        </div>
      )}

      {/* 6 Core Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {/* 1. Total Realized Sales Inflow */}
        <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <span className="text-[11px] text-slate-400 font-medium block">
            1. Realized Sales / Revenue
          </span>
          <div className="text-xl font-black text-slate-900 dark:text-white">
            {isMasked ? '₹ ••••••' : formatCurrency(report.totalNetCollection)}
          </div>
          <span className="text-[10px] text-slate-500 block truncate" title={`Gross Billed: ${formatCurrency(report.totalBilled)} (${report.invoices.length} bills)`}>
            Gross Billed: {isMasked ? '₹ •••' : formatCurrency(report.totalBilled)} ({report.invoices.length} bills)
          </span>
        </div>

        {/* 2. Direct Sales Received */}
        <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <span className="text-[11px] text-slate-400 font-medium block">
            2. Direct Sales Payments
          </span>
          <div className="text-xl font-black text-indigo-600 dark:text-indigo-400">
            {isMasked ? '₹ ••••••' : formatCurrency(report.directSalesCash)}
          </div>
          <span className="text-[10px] text-slate-500 block">
            Paid at bill creation
          </span>
        </div>

        {/* 3. Total Credit Given */}
        <div className="p-4 rounded-3xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 shadow-sm space-y-1">
          <span className="text-[11px] text-rose-600 dark:text-rose-400 font-medium block">
            3. Credit Given (New Udhaar)
          </span>
          <div className="text-xl font-black text-rose-700 dark:text-rose-400">
            {isMasked ? '₹ ••••••' : formatCurrency(report.totalCreditGiven)}
          </div>
          <span className="text-[10px] text-rose-500 block">
            Pending credit from period bills
          </span>
        </div>

        {/* 4. Previous Due Collected */}
        <div className="p-4 rounded-3xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 shadow-sm space-y-1">
          <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium block">
            4. Previous Dues Collected
          </span>
          <div className="text-xl font-black text-amber-600 dark:text-amber-400">
            {isMasked ? '₹ ••••••' : formatCurrency(report.previousDuesCollected)}
          </div>
          <span className="text-[10px] text-amber-600 block">
            +{isMasked ? '₹ •••' : formatCurrency(report.previousDuesRealizedProfit || 0)} Realized Profit
          </span>
        </div>

        {/* 5. Total Net Inflow */}
        <div className="p-4 rounded-3xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-emerald-800 dark:text-emerald-300 font-bold uppercase tracking-wider block">
              5. Net Inflow of Period
            </span>
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
            {isMasked ? '₹ ••••••' : formatCurrency(report.totalNetCollection)}
          </div>
          <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 block">
            Direct ({isMasked ? '••' : `₹${report.directSalesCash.toFixed(0)}`}) + Due ({isMasked ? '••' : `₹${report.previousDuesCollected.toFixed(0)}`})
          </span>
        </div>

        {/* 6. Total Realized Gross Profit */}
        <div className="p-4 rounded-3xl bg-gradient-to-tr from-violet-600 to-indigo-600 text-white shadow-lg shadow-indigo-500/20 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-indigo-100 font-bold uppercase tracking-wider block">
              6. Realized Gross Profit
            </span>
            <button
              type="button"
              onClick={togglePrivacy}
              title="Toggle Profit Privacy"
              className="text-indigo-200 hover:text-white transition cursor-pointer"
            >
              {isMasked ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <div className="text-2xl font-black">
            {isMasked ? '₹ ••••••' : formatCurrency(report.totalRealizedProfit || 0)}
          </div>
          <span className="text-[10px] text-indigo-100 block">
            Direct: {isMasked ? '••' : `₹${(report.directSalesProfit || 0).toFixed(0)}`} + Dues: {isMasked ? '••' : `₹${(report.previousDuesRealizedProfit || 0).toFixed(0)}`}
          </span>
        </div>
      </div>

      {/* Dedicated GST Output Tax & Billing Breakdown Strip (Module #5 Sales Report only; hidden in Module #4 Billing History) */}
      {!hideTaxSummary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 p-4 rounded-3xl bg-slate-900 text-white shadow-sm border border-slate-800">
          <div className="flex flex-col justify-center">
            <div className="flex items-center gap-1.5 text-xs text-indigo-300 font-bold uppercase tracking-wider">
              <span>GST Output Tax / Liability</span>
              <span className="text-[10px] text-amber-400 font-normal">(Tax Invoices Only)</span>
            </div>
            <div className="text-2xl font-black text-amber-400 mt-1 font-mono">
              ₹{formatCurrency(report.outputTaxCollected || 0)}
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5">
              CGST: ₹{formatCurrency(report.cgstCollected || 0)} • SGST: ₹{formatCurrency(report.sgstCollected || 0)} • Non-GST Bills & Collections = ₹0.00
            </span>
          </div>

          <div className="flex flex-col justify-center border-t sm:border-t-0 sm:border-l border-slate-800 sm:pl-4">
            <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">
              Tax Invoices (GST) Billed
            </span>
            <div className="text-xl font-black text-white mt-1 font-mono">
              ₹{formatCurrency(report.totalTaxInvoiceBilled || 0)}
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5">
              Eligible for GST output tax liability & official tax compliance
            </span>
          </div>

          <div className="flex flex-col justify-center border-t sm:border-t-0 sm:border-l border-slate-800 sm:pl-4">
            <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">
              Sales Invoices (Non-GST) Billed
            </span>
            <div className="text-xl font-black text-white mt-1 font-mono">
              ₹{formatCurrency(report.totalSalesInvoiceBilled || 0)}
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5">
              Local counter sales without tax (GST Output = ₹0.00)
            </span>
          </div>
        </div>
      )}

      {/* Dedicated Party Search Bar & Group Sort Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[280px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={partySearchQuery}
              onChange={(e) => setPartySearchQuery(e.target.value)}
              placeholder="Search by customer name, phone, bill #, keywords..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-medium"
            />
            {partySearchQuery && (
              <button
                onClick={() => setPartySearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 font-bold">
            <Users className="w-4 h-4 text-indigo-500" />
            <span>Party Group:</span>
          </div>
          <select
            value={selectedPartyCategory}
            onChange={(e) => setSelectedPartyCategory(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer text-xs"
          >
            <option value="ALL">All Party Groups</option>
            {partyCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabs for Detailed Breakdown */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-4 pt-3 gap-2 bg-slate-50/50 dark:bg-slate-800/40 text-xs font-bold">
          <button
            onClick={() => setActiveTab('invoices')}
            className={`px-4 py-2.5 rounded-t-2xl border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'invoices'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Period Invoices ({filteredInvoices.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('collections')}
            className={`px-4 py-2.5 rounded-t-2xl border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'collections'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
            <span>Collections Received ({filteredCollections.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('credits')}
            className={`px-4 py-2.5 rounded-t-2xl border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'credits'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Users className="w-4 h-4 text-rose-500" />
            <span>Credit Given by Customer ({filteredCredits.length})</span>
          </button>
        </div>

        {/* Tab 1: Invoices Generated in Period */}
        {activeTab === 'invoices' && (
          <>
            {/* Sub-Filters for Transaction Types */}
            <div className="flex flex-wrap items-center gap-1.5 p-3 px-4 bg-slate-100/60 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
              <span className="text-slate-500 text-[11px] mr-1 uppercase font-bold tracking-wider">Transaction Type:</span>
              <button
                type="button"
                onClick={() => setTransactionTypeFilter('ALL')}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                  transactionTypeFilter === 'ALL'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                }`}
              >
                All Bills ({report.invoices.length})
              </button>
              <button
                type="button"
                onClick={() => setTransactionTypeFilter('SI')}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                  transactionTypeFilter === 'SI'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                }`}
              >
                Sales Invoices (SI) ({report.invoices.filter((i) => i.invoice_type === 'SALES_INVOICE').length})
              </button>
              <button
                type="button"
                onClick={() => setTransactionTypeFilter('TAX_INVOICE')}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                  transactionTypeFilter === 'TAX_INVOICE'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                }`}
              >
                Tax Invoices (GST) ({report.invoices.filter((i) => i.invoice_type === 'TAX_INVOICE').length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('collections')}
                className="px-3 py-1 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-50 transition cursor-pointer ml-auto"
              >
                View Collections ({report.collections.length})
              </button>
            </div>

            <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="py-3 px-4">Bill No & Type</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Payment Mode</th>
                  <th className="py-3 px-4 text-right">Bill Total (₹)</th>
                  <th className="py-3 px-4 text-right">Paid (₹)</th>
                  <th className="py-3 px-4 text-right">Balance Due (₹)</th>
                  <th className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <span>Realized Profit (₹)</span>
                      <button
                        type="button"
                        onClick={togglePrivacy}
                        title="Toggle Profit Privacy"
                        className="hover:text-indigo-600 transition cursor-pointer"
                      >
                        {isMasked ? <EyeOff className="w-3 h-3 text-amber-500" /> : <Eye className="w-3 h-3 opacity-60" />}
                      </button>
                    </div>
                  </th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-400">
                      No matching invoices found in this period.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-slate-900 dark:text-white block">
                          #{inv.invoice_number}
                        </span>
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          <span className="text-[10px] text-slate-500">
                            {inv.invoice_type === 'TAX_INVOICE' ? 'GST Tax Invoice' : 'Sales Invoice'}
                          </span>
                          {((inv.return_amount && inv.return_amount > 0) || inv.grand_total < 0) && (
                            <span className="px-1.5 py-0.2 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-bold text-[9px]">
                              ↩ Return {inv.return_amount ? `-₹${formatCurrency(inv.return_amount)}` : ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 font-mono">
                        {inv.date}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 dark:text-white block">
                          {inv.party_name}
                        </span>
                        {inv.party_phone && (
                          <span className="text-[10px] text-slate-400">{inv.party_phone}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[11px] border border-slate-200 dark:border-slate-700 whitespace-nowrap">
                          {inv.payment_mode || 'Cash'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(inv.grand_total)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-600 font-bold">
                        {formatCurrency(inv.amount_paid)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black">
                        <span className={inv.balance_due > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}>
                          {formatCurrency(inv.balance_due)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold">
                        {isMasked ? (
                          <span className="text-slate-400">₹ ••••••</span>
                        ) : (
                          <div>
                            <span
                              className={
                                (inv.realized_profit !== undefined ? inv.realized_profit : (inv.profit || 0)) >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }
                            >
                              {(inv.realized_profit !== undefined ? inv.realized_profit : (inv.profit || 0)) >= 0
                                ? `+${formatCurrency(inv.realized_profit !== undefined ? inv.realized_profit : (inv.profit || 0))}`
                                : formatCurrency(inv.realized_profit !== undefined ? inv.realized_profit : (inv.profit || 0))}
                            </span>
                            {inv.balance_due > 0 && (
                              <span className="block text-[10px] text-slate-400 font-normal">
                                of {formatCurrency(inv.potential_profit || inv.profit || 0)}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            inv.payment_status === 'PAID'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : inv.payment_status === 'PARTIAL'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {inv.payment_status === 'PAID'
                            ? 'Fully Paid'
                            : inv.payment_status === 'PARTIAL'
                            ? 'Partially Paid'
                            : 'Unpaid'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {inv.balance_due > 0 && (
                            <button
                              onClick={() => {
                                setSelectedInvoiceForPayment(inv);
                                setDueCollectAmount(inv.balance_due);
                                setDueCollectDate(todayStr);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition cursor-pointer"
                            >
                              Collect Due
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const rec: AcknowledgementReceipt = {
                                receipt_number: `REC-${inv.date.replace(/-/g, '')}-${inv.invoice_number}`,
                                payment_date: inv.date,
                                party_name: inv.party_name,
                                party_phone: inv.party_phone,
                                party_address: inv.party_address,
                                party_gstin: inv.party_gstin,
                                invoice_number: inv.invoice_number,
                                invoice_date: inv.date,
                                payment_mode: inv.payment_mode || 'Cash',
                                amount_received: inv.amount_paid,
                                total_bill_amount: inv.grand_total,
                                remaining_balance: inv.balance_due,
                                payment_status: inv.payment_status,
                                notes: 'Payment Acknowledgement',
                                receipt_type: 'BILL_PAYMENT'
                              };
                              setPrintedReceipt(rec);
                            }}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-slate-800 transition cursor-pointer"
                            title="View & Print Payment Acknowledgement Receipt"
                          >
                            <FileCheck2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const full = salesService.getInvoiceById(inv.id) || inv;
                              setPrintedInvoice(full);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800 transition cursor-pointer"
                            title="View / Print Invoice Preview"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {onEditInvoice && (
                            <button
                              type="button"
                              onClick={() => {
                                const full = salesService.getInvoiceById(inv.id) || inv;
                                onEditInvoice(full);
                              }}
                              className="p-1.5 rounded-lg text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="Edit Bill In-Place (Updates stock delta & khata balance)"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setInvoiceToDelete(inv)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            title="Delete Invoice (Reverses stock & ledger)"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Tab 2: Collections Received in Period */}
        {activeTab === 'collections' && (
          <div className="overflow-x-auto">
            {/* Consolidated Receipt Action Bar for Multi-Selected Collections */}
            {selectedCollectionIds.size > 0 && (
              <div className="px-4 py-2.5 bg-indigo-50 dark:bg-indigo-950/60 border-b border-indigo-200 dark:border-indigo-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                    {selectedCollectionIds.size} Collection{selectedCollectionIds.size > 1 ? 's' : ''} Selected
                  </span>
                  <span className="text-xs font-mono font-black text-indigo-700 dark:text-indigo-300 ml-2">
                    Total: ₹
                    {formatCurrency(
                      filteredCollections
                        .filter((c) => selectedCollectionIds.has(c.id))
                        .reduce((sum, c) => sum + (Number(c.amount) || 0), 0)
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCollectionIds(new Set())}
                    className="px-2.5 py-1 rounded-lg text-slate-500 hover:text-slate-800 text-[11px] font-semibold cursor-pointer"
                  >
                    Deselect All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const selectedList = filteredCollections.filter((c) => selectedCollectionIds.has(c.id));
                      if (selectedList.length === 0) return;
                      const totalAmt = selectedList.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
                      const modes = Array.from(new Set(selectedList.map((c) => c.payment_mode || 'Cash'))).join(', ');
                      const latestDate = selectedList[0]?.payment_date || new Date().toISOString().slice(0, 10);
                      const partyName = selectedList.length === 1 ? selectedList[0].party_name : `${selectedList[0].party_name} & Others`;

                      const rec: AcknowledgementReceipt = {
                        receipt_number: `CON-COL-${Date.now().toString().slice(-6)}`,
                        payment_date: latestDate,
                        party_name: partyName,
                        payment_mode: modes,
                        amount_received: totalAmt,
                        is_consolidated: true,
                        receipt_type: 'CONSOLIDATED_RECEIPT',
                        payments_breakdown: selectedList.map((c) => ({
                          id: c.id,
                          mode: c.payment_mode || 'Cash',
                          amount: c.amount,
                          date: c.payment_date,
                          reference_no: c.invoice_number,
                          notes: c.notes,
                        })),
                      };
                      setPrintedReceipt(rec);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Consolidated Receipt / PDF</span>
                  </button>
                </div>
              </div>
            )}

            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="py-3 px-3 text-center w-10">
                    {filteredCollections.length > 0 && (
                      <input
                        type="checkbox"
                        checked={
                          selectedCollectionIds.size === filteredCollections.length &&
                          filteredCollections.length > 0
                        }
                        onChange={() => {
                          if (selectedCollectionIds.size === filteredCollections.length) {
                            setSelectedCollectionIds(new Set());
                          } else {
                            setSelectedCollectionIds(new Set(filteredCollections.map((c) => c.id)));
                          }
                        }}
                        className="rounded text-indigo-600 cursor-pointer"
                        title="Select all collections"
                      />
                    )}
                  </th>
                  <th className="py-3 px-4">Receipt Date</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Invoice Date</th>
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4">Payment Mode</th>
                  <th className="py-3 px-4">Type / Remarks</th>
                  <th className="py-3 px-4 text-right">Realized Profit (₹)</th>
                  <th className="py-3 px-4 text-right">Amount Received (₹)</th>
                  <th className="py-3 px-4 text-center">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredCollections.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-400">
                      No matching collections found in this period.
                    </td>
                  </tr>
                ) : (
                  filteredCollections.map((col) => {
                    const isDueCollection =
                      col.is_previous_due_recovery === 1 ||
                      col.is_previous_due_recovery === true ||
                      (col.notes && col.notes !== 'Initial Bill Payment') ||
                      (col.invoice_original_date && col.invoice_original_date < startDate);

                    const isSelected = selectedCollectionIds.has(col.id);

                    const buildReceiptForCol = (): AcknowledgementReceipt => ({
                      receipt_number: `REC-${col.payment_date.replace(/-/g, '')}-${col.invoice_number}`,
                      payment_date: col.payment_date,
                      party_name: col.party_name,
                      invoice_number: col.invoice_number,
                      invoice_date: col.invoice_original_date,
                      payment_mode: col.payment_mode || 'Cash',
                      amount_received: col.amount,
                      notes: col.notes,
                      receipt_type: isDueCollection ? 'DUE_COLLECTION' : 'BILL_PAYMENT'
                    });

                    return (
                      <tr
                        key={col.id}
                        className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                          isSelected ? 'bg-indigo-50/40 dark:bg-indigo-950/30' : ''
                        }`}
                      >
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              setSelectedCollectionIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(col.id)) next.delete(col.id);
                                else next.add(col.id);
                                return next;
                              });
                            }}
                            className="rounded text-indigo-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                          {col.payment_date}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          #{col.invoice_number}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500">
                          {col.invoice_original_date || '-'}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200">
                          {col.party_name}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-[11px]">
                            {col.payment_mode || 'Cash'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-bold text-[10px] uppercase tracking-wider ${
                              isDueCollection
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            }`}
                          >
                            {isDueCollection ? 'Previous Due Recovery' : 'Direct Bill Sale'}
                          </span>
                          {col.notes && col.notes !== 'Initial Bill Payment' && (
                            <span className="text-[10px] text-slate-400 block mt-0.5">
                              {col.notes}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {isMasked ? '₹ ••••••' : `+${formatCurrency(col.realized_profit || 0)}`}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-slate-900 dark:text-white text-sm">
                          {isMasked ? '₹ ••••••' : formatCurrency(col.amount)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPrintedReceipt(buildReceiptForCol())}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="Print Payment Receipt"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintedReceipt(buildReceiptForCol())}
                              className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="Save Receipt as PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const confirmed = await dialogService.confirm({
                                  title: 'Delete Payment Collection?',
                                  message: `Delete recorded collection of ₹${formatCurrency(col.amount)} for ${col.party_name}? This will restore ₹${formatCurrency(col.amount)} back to the customer's pending due in Digital Khata.`,
                                  confirmLabel: 'Delete & Restore Due',
                                  variant: 'danger'
                                });
                                if (!confirmed) return;

                                try {
                                  salesService.deletePaymentCollection(col.id);
                                  onRefresh();
                                  onToast(`Collection of ₹${formatCurrency(col.amount)} deleted. Due balance restored in Digital Khata.`, 'success');
                                } catch (e: any) {
                                  onToast('Failed to delete collection: ' + e.message, 'error');
                                }
                              }}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                              title="Delete Collection & Restore Due"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Credit Given by Customer */}
        {activeTab === 'credits' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="py-3 px-4">Customer / Party Name</th>
                  <th className="py-3 px-4">Contact Phone</th>
                  <th className="py-3 px-4 text-center">Unpaid Invoices Count</th>
                  <th className="py-3 px-4 text-right">New Credit Given in Period (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredCredits.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      No matching customer credit / Udhaar found in this period.
                    </td>
                  </tr>
                ) : (
                  filteredCredits.map((cp, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        {cp.party_name}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {cp.party_phone || 'N/A'}
                      </td>
                      <td className="py-3 px-4 text-center font-bold">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
                          {cp.invoice_count}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-rose-600 dark:text-rose-400 text-sm">
                        {formatCurrency(cp.credit_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Collect Due Payment Modal */}
      {selectedInvoiceForPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl max-w-md w-full space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  Record Due Payment
                </h3>
                <span className="text-xs text-slate-500">
                  Bill #{selectedInvoiceForPayment.invoice_number} ({selectedInvoiceForPayment.party_name})
                </span>
              </div>
              <button
                onClick={() => setSelectedInvoiceForPayment(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Bill Total:</span>
                <span className="font-bold">{formatCurrency(selectedInvoiceForPayment.grand_total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Already Paid:</span>
                <span className="font-bold text-emerald-600">{formatCurrency(selectedInvoiceForPayment.amount_paid)}</span>
              </div>
              <div className="flex justify-between font-black text-rose-600">
                <span>Current Balance Due:</span>
                <span>{formatCurrency(selectedInvoiceForPayment.balance_due)}</span>
              </div>
            </div>

            <form onSubmit={handleRecordDuePayment} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Amount Received Now (₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  autoFocus
                  value={dueCollectAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setDueCollectAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20 font-black text-base text-emerald-700 dark:text-emerald-300"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Received Date *
                </label>
                <input
                  type="date"
                  value={dueCollectDate}
                  onChange={(e) => setDueCollectDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Mode
                </label>
                <select
                  value={dueCollectMode}
                  onChange={async (e) => {
                    if (e.target.value === '__ADD_NEW__') {
                      const custom = await dialogService.prompt('Enter new custom payment method (e.g. Google Pay, NEFT, Cheque):');
                      if (custom && custom.trim()) {
                        const updated = settingsService.addPaymentMethod(custom.trim());
                        setPaymentMethods(updated);
                        setDueCollectMode(custom.trim());
                        onToast(`Added payment method: ${custom.trim()}`, 'success');
                      }
                    } else {
                      setDueCollectMode(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                >
                  {paymentMethods.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  <option value="__ADD_NEW__" className="text-indigo-600 font-bold">
                    + Add Custom Method...
                  </option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Remarks / Notes
                </label>
                <input
                  type="text"
                  value={dueCollectNotes}
                  onChange={(e) => setDueCollectNotes(e.target.value)}
                  placeholder="e.g. Paid via GPay installment..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceForPayment(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md cursor-pointer"
                >
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Print Modal */}
      {printedInvoice && (
        <InvoicePrintModal
          invoice={printedInvoice}
          settings={settings}
          onClose={() => setPrintedInvoice(null)}
          onToast={onToast}
          onEditInvoice={onEditInvoice}
        />
      )}

      {/* Payment Acknowledgement Receipt Modal */}
      {printedReceipt && (
        <AcknowledgementReceiptModal
          receipt={printedReceipt}
          settings={settings}
          onClose={() => setPrintedReceipt(null)}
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
                          setRefreshTick((t) => t + 1);
                          onRefresh();
                        },
                      });
                    }
                    setRefreshTick((t) => t + 1);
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