import React, { useState, useMemo } from 'react';
import {
  ShoppingBag,
  Plus,
  Search,
  Calendar,
  Building,
  ChevronDown,
  ChevronRight,
  Trash2,
  Receipt,
  Layers,
  RefreshCw,
  Edit2,
  TrendingUp,
  TrendingDown,
  Minus,
  Clock,
  ArrowRight
} from 'lucide-react';
import { Purchase } from '../../types';
import { purchaseService } from '../../services/purchaseService';
import { formatCurrency } from '../../utils/formatters';
import { dialogService } from '../../services/dialogService';
import { undoService } from '../../services/undoService';

interface PurchaseListProps {
  purchases: Purchase[];
  onNewPurchase: () => void;
  onEditPurchase?: (p: Purchase) => void;
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type TabType = 'bills' | 'product_history';
type DateFilterType = 'all' | 'this_week' | 'this_month' | 'last_month' | 'custom';

export const PurchaseList: React.FC<PurchaseListProps> = ({
  purchases,
  onNewPurchase,
  onEditPurchase,
  onRefresh,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('bills');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Product History Tab Filters
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<DateFilterType>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  const filteredPurchases = purchases.filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      p.bill_no.toLowerCase().includes(q) ||
      p.supplier_name.toLowerCase().includes(q) ||
      (p.supplier_gstin && p.supplier_gstin.toLowerCase().includes(q))
    );
  });

  const totalPurchasesValue = purchases.reduce((sum, p) => sum + (p.grand_total || 0), 0);
  const totalGstInputClaimed = purchases.reduce((sum, p) => sum + (p.total_gst_input || 0), 0);

  // Flattened Product Purchase History with Chronological Rate Change Detection
  const allPurchasedItems = useMemo(() => {
    const list: Array<{
      id: string;
      purchaseId: string;
      bill_no: string;
      date: string;
      supplier_name: string;
      product_id: string;
      product_name: string;
      pack_size: string;
      quantity: number;
      unit: string;
      rate: number;
      selling_rate?: number;
      total: number;
      purchase: Purchase;
      prevRate?: number;
      rateDiff?: number;
      ratePct?: number;
    }> = [];

    // Chronological order (oldest to newest) to track rate evolution
    const sortedPurchases = [...purchases].sort((a, b) => a.date.localeCompare(b.date));
    const lastRateMap: Record<string, number> = {};

    sortedPurchases.forEach((p) => {
      (p.items || []).forEach((it) => {
        const key = `${(it.product_name || '').trim().toLowerCase()}__${(it.pack_size || '').trim().toLowerCase()}`;
        const prev = lastRateMap[key];
        const currentRate = it.rate || 0;
        let rateDiff: number | undefined;
        let ratePct: number | undefined;

        if (prev !== undefined && prev > 0) {
          rateDiff = currentRate - prev;
          ratePct = ((currentRate - prev) / prev) * 100;
        }

        lastRateMap[key] = currentRate;

        list.push({
          id: `${p.id}_${it.id || Math.random()}`,
          purchaseId: p.id,
          bill_no: p.bill_no,
          date: p.date,
          supplier_name: p.supplier_name,
          product_id: it.product_id,
          product_name: it.product_name,
          pack_size: it.pack_size,
          quantity: it.quantity,
          unit: it.unit,
          rate: currentRate,
          selling_rate: it.selling_rate,
          total: it.total || (it.quantity * currentRate),
          purchase: p,
          prevRate: prev,
          rateDiff,
          ratePct,
        });
      });
    });

    // Newest first for list display
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [purchases]);

  // Filtered Product History
  const filteredItemHistory = useMemo(() => {
    return allPurchasedItems.filter((item) => {
      // Date filter
      if (dateFilter === 'this_week') {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        const past7Days = d.toISOString().slice(0, 10);
        if (item.date < past7Days) return false;
      } else if (dateFilter === 'this_month') {
        const curMonth = new Date().toISOString().slice(0, 7);
        if (!item.date.startsWith(curMonth)) return false;
      } else if (dateFilter === 'last_month') {
        const d = new Date();
        d.setMonth(d.getMonth() - 1);
        const lastMonth = d.toISOString().slice(0, 7);
        if (!item.date.startsWith(lastMonth)) return false;
      } else if (dateFilter === 'custom') {
        if (customStartDate && item.date < customStartDate) return false;
        if (customEndDate && item.date > customEndDate) return false;
      }

      // Search filter
      if (historySearchQuery.trim()) {
        const q = historySearchQuery.toLowerCase();
        const matchName = item.product_name.toLowerCase().includes(q);
        const matchPack = item.pack_size.toLowerCase().includes(q);
        const matchSupp = item.supplier_name.toLowerCase().includes(q);
        const matchBill = item.bill_no.toLowerCase().includes(q);
        if (!matchName && !matchPack && !matchSupp && !matchBill) return false;
      }

      return true;
    });
  }, [allPurchasedItems, dateFilter, customStartDate, customEndDate, historySearchQuery]);

  // Aggregate stats for Product Purchase History
  const historyMetrics = useMemo(() => {
    let totalSpend = 0;
    let totalQty = 0;
    const uniqueBills = new Set<string>();

    filteredItemHistory.forEach((it) => {
      totalSpend += it.total;
      totalQty += it.quantity;
      uniqueBills.add(it.bill_no);
    });

    let earliestRate: number | null = null;
    let latestRate: number | null = null;
    let netRateDiff: number | null = null;

    if (filteredItemHistory.length > 0) {
      latestRate = filteredItemHistory[0].rate;
      earliestRate = filteredItemHistory[filteredItemHistory.length - 1].rate;
      netRateDiff = latestRate - earliestRate;
    }

    return {
      totalSpend,
      totalQty,
      uniqueBillsCount: uniqueBills.size,
      earliestRate,
      latestRate,
      netRateDiff,
    };
  }, [filteredItemHistory]);

  return (
    <div className="h-full min-h-0 flex-1 flex flex-col overflow-hidden bg-slate-50/50 dark:bg-slate-950 p-6 space-y-4 pb-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-emerald-600" />
            <span>Purchase Management & Inward Bills</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Record stock purchases, compare rate history & track ITC claimed
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              onRefresh();
              onToast('Purchases refreshed from SQLite', 'success');
            }}
            title="Refresh Purchases"
            className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60 text-slate-600 dark:text-slate-300 transition cursor-pointer shadow-sm"
          >
            <RefreshCw className="w-4 h-4 text-emerald-500" />
          </button>

          <button
            onClick={onNewPurchase}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Record Inward Purchase Bill</span>
          </button>
        </div>
      </div>

      {/* View Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('bills')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'bills'
              ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Inward Bills List ({purchases.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('product_history')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'product_history'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Product Purchase History & Rates</span>
        </button>
      </div>

      {/* TAB 1: INWARD BILLS LIST */}
      {activeTab === 'bills' && (
        <div className="flex-1 min-h-0 flex flex-col space-y-4 overflow-hidden">
          {/* Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs text-slate-400 font-medium block mb-1">
                Total Purchase Invoices
              </span>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {purchases.length}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-xs text-slate-400 font-medium block mb-1">
                Total Purchases Amount
              </span>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {formatCurrency(totalPurchasesValue)}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 shadow-sm">
              <span className="text-xs text-emerald-700 dark:text-emerald-300 font-medium block mb-1">
                Total GST Input (ITC Claimed)
              </span>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {formatCurrency(totalGstInputClaimed)}
              </div>
            </div>
          </div>

          {/* Search */}
          <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Bill #, Supplier name, GSTIN..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Purchase Bills List */}
          <div className="flex-1 overflow-y-auto scrollbar-thin rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
            {filteredPurchases.length === 0 ? (
              <div className="p-16 text-center text-slate-400 dark:text-slate-500">
                <ShoppingBag className="w-12 h-12 mx-auto mb-3 opacity-30 text-emerald-500" />
                <p className="text-sm font-semibold">No purchase bills found</p>
                <p className="text-xs mt-1">Click "Record Inward Purchase Bill" to log incoming stock</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredPurchases.map((p) => {
                  const isExpanded = expandedId === p.id;
                  const isNonGst = p.purchase_mode === 'NON_GST' || (p.total_gst_input === 0 && !p.total_gst_input);

                  return (
                    <div key={p.id} className="p-4 transition-colors hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <div className="flex items-center justify-between cursor-pointer" onClick={() => setExpandedId(isExpanded ? null : p.id)}>
                        <div className="flex items-center gap-3">
                          <button className="p-1 text-slate-400 hover:text-slate-600 rounded">
                            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </button>
                          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950 flex items-center justify-center text-emerald-600 dark:text-emerald-400 font-bold text-xs">
                            {p.bill_no.slice(-4)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                                Bill #{p.bill_no}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-mono">
                                {p.date}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-medium">
                                {p.payment_mode}
                              </span>
                              {isNonGst && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                                  Non-GST
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                              <Building className="w-3.5 h-3.5 text-slate-400" />
                              <span>{p.supplier_name}</span>
                              {p.supplier_gstin && (
                                <span className="font-mono text-[10px] text-slate-400">
                                  ({p.supplier_gstin})
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 sm:gap-6">
                          {/* Dedicated GST Input Field display */}
                          <div className="text-right">
                            <span className="text-[10px] text-slate-400 block">GST Input (ITC)</span>
                            <span className="font-bold text-xs text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(p.total_gst_input || 0)}
                            </span>
                          </div>

                          {/* Total Amount */}
                          <div className="text-right">
                            <span className="text-[10px] text-slate-400 block">Total Bill</span>
                            <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                              {formatCurrency(p.grand_total)}
                            </span>
                          </div>

                          {/* In-Place Edit Action Button */}
                          {onEditPurchase && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditPurchase(p);
                              }}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition cursor-pointer"
                              title="Edit Purchase Bill In-Place"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}

                          {/* Delete Action Button */}
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              const confirmed = await dialogService.confirm({
                                title: 'Delete Purchase Bill',
                                message: `Delete Purchase Bill #${p.bill_no} and roll back added stock?`,
                                variant: 'danger',
                                confirmLabel: 'Delete Bill & Roll Back',
                              });
                              if (!confirmed) return;

                              const snapshot = purchaseService.getPurchaseSnapshot(p.id);
                              purchaseService.deletePurchase(p.id);
                              if (snapshot) {
                                undoService.push({
                                  type: 'DELETE_PURCHASE',
                                  description: `Deleted Purchase Bill #${p.bill_no}`,
                                  undo: () => {
                                    purchaseService.restorePurchase(snapshot);
                                    onRefresh();
                                  },
                                });
                              }
                              onRefresh();
                              onToast('Purchase bill deleted and stock rolled back. (Press Ctrl+Z to undo)', 'success');
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg transition cursor-pointer"
                            title="Delete bill & roll back stock"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Expanded Items */}
                      {isExpanded && (
                        <div className="mt-3 pl-11 pr-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                            Items Purchased ({p.items.length})
                          </span>
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden text-xs">
                            <table className="w-full text-left">
                              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-semibold">
                                <tr>
                                  <th className="py-2 px-3">Item</th>
                                  <th className="py-2 px-3">Pack Variant</th>
                                  <th className="py-2 px-3">Location</th>
                                  <th className="py-2 px-3">Quantity</th>
                                  <th className="py-2 px-3">Purchase Rate</th>
                                  <th className="py-2 px-3 text-right">Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                {p.items.map((it, idx) => (
                                  <tr key={idx}>
                                    <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">
                                      {it.product_name}
                                    </td>
                                    <td className="py-2 px-3 text-indigo-600 dark:text-indigo-400 font-medium">
                                      {it.pack_size}
                                    </td>
                                    <td className="py-2 px-3 text-slate-500">{it.location_name}</td>
                                    <td className="py-2 px-3 font-bold">
                                      {it.quantity} {it.unit}
                                    </td>
                                    <td className="py-2 px-3">{formatCurrency(it.rate)}</td>
                                    <td className="py-2 px-3 text-right font-bold text-slate-900 dark:text-white">
                                      {formatCurrency(it.total)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCT PURCHASE HISTORY SEARCH WITH RATE COMPARISON & VOLUME TOTALS */}
      {activeTab === 'product_history' && (
        <div className="flex-1 min-h-0 flex flex-col space-y-3.5 overflow-hidden">
          {/* Summary Bar */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50/80 via-blue-50/50 to-slate-50 dark:from-indigo-950/40 dark:via-blue-950/30 dark:to-slate-900 border border-indigo-200/80 dark:border-indigo-800/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                  Total Volume / Quantity
                </span>
                <span className="text-lg font-black text-slate-900 dark:text-white font-mono">
                  {historyMetrics.totalQty.toLocaleString()} units
                </span>
                <span className="text-[11px] text-slate-500 block">
                  across {historyMetrics.uniqueBillsCount} inward bills
                </span>
              </div>

              <div className="h-8 w-px bg-slate-300 dark:bg-slate-700" />

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                  Total Purchase Spend
                </span>
                <span className="text-lg font-black text-indigo-700 dark:text-indigo-300 font-mono">
                  {formatCurrency(historyMetrics.totalSpend)}
                </span>
                <span className="text-[11px] text-slate-500 block">
                  {filteredItemHistory.length} line entries
                </span>
              </div>
            </div>

            {historyMetrics.earliestRate !== null && historyMetrics.latestRate !== null && (
              <div className="flex items-center gap-3 bg-white dark:bg-slate-800/80 p-2.5 px-3.5 rounded-xl border border-indigo-100 dark:border-indigo-900 shadow-2xs">
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block">First/Oldest Rate</span>
                  <span className="font-bold text-xs text-slate-700 dark:text-slate-300 font-mono">
                    {formatCurrency(historyMetrics.earliestRate)}
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400" />
                <div>
                  <span className="text-[10px] text-slate-400 block">Latest Rate</span>
                  <span className="font-extrabold text-xs text-indigo-600 dark:text-indigo-400 font-mono">
                    {formatCurrency(historyMetrics.latestRate)}
                  </span>
                </div>
                {historyMetrics.netRateDiff !== 0 && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      historyMetrics.netRateDiff! > 0
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    }`}
                  >
                    {historyMetrics.netRateDiff! > 0 ? '▲ +' : '▼ -'}
                    {formatCurrency(Math.abs(historyMetrics.netRateDiff!))}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Filter Strip: Search + Quick Date Windows */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={historySearchQuery}
                onChange={(e) => setHistorySearchQuery(e.target.value)}
                placeholder="Search purchased product name, pack size, supplier, or bill #..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Quick Date Windows */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'all', label: 'All Time' },
                  { id: 'this_week', label: 'This Week' },
                  { id: 'this_month', label: 'This Month' },
                  { id: 'last_month', label: 'Last Month' },
                  { id: 'custom', label: 'Custom' },
                ] as const
              ).map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setDateFilter(w.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    dateFilter === w.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {w.label}
                </button>
              ))}

              {dateFilter === 'custom' && (
                <div className="flex items-center gap-1.5 ml-1">
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                  <span className="text-slate-400 text-xs">to</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Product Purchase History Table */}
          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
            {filteredItemHistory.length === 0 ? (
              <div className="p-16 text-center text-slate-400 dark:text-slate-500">
                <Layers className="w-12 h-12 mx-auto mb-3 opacity-30 text-indigo-500" />
                <p className="text-sm font-semibold">No purchase history records found</p>
                <p className="text-xs mt-1">Try adjusting the search query or date range</p>
              </div>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-semibold sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Bill #</th>
                    <th className="py-2.5 px-3">Supplier</th>
                    <th className="py-2.5 px-3">Product Name</th>
                    <th className="py-2.5 px-3">Pack & Qty</th>
                    <th className="py-2.5 px-3 text-right">Purchase Rate (₹)</th>
                    <th className="py-2.5 px-3 text-center">Rate Trend</th>
                    <th className="py-2.5 px-3 text-right">Line Total</th>
                    <th className="py-2.5 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredItemHistory.map((rec) => {
                    const hasDiff = rec.rateDiff !== undefined && rec.rateDiff !== 0;
                    const isIncreased = hasDiff && rec.rateDiff! > 0;
                    const isDecreased = hasDiff && rec.rateDiff! < 0;

                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-2 px-3 font-mono text-slate-500 text-[11px]">
                          {rec.date}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {rec.bill_no}
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-300 font-medium">
                          {rec.supplier_name}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-900 dark:text-white">
                          {rec.product_name}
                        </td>
                        <td className="py-2 px-3">
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">
                            {rec.quantity} {rec.unit}
                          </span>
                          {rec.pack_size && (
                            <span className="text-[10px] text-slate-400 block font-mono">
                              ({rec.pack_size})
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-black font-mono text-slate-900 dark:text-white">
                          {formatCurrency(rec.rate)}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {isIncreased && (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 text-[10px] font-bold border border-rose-200 dark:border-rose-900">
                              <TrendingUp className="w-3 h-3" />
                              <span>+{formatCurrency(rec.rateDiff!)} ({rec.ratePct?.toFixed(1)}%)</span>
                            </span>
                          )}
                          {isDecreased && (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-200 dark:border-emerald-900">
                              <TrendingDown className="w-3 h-3" />
                              <span>-{formatCurrency(Math.abs(rec.rateDiff!))} ({rec.ratePct?.toFixed(1)}%)</span>
                            </span>
                          )}
                          {!hasDiff && rec.prevRate !== undefined && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 text-[10px] font-medium">
                              <Minus className="w-3 h-3" />
                              <span>Same</span>
                            </span>
                          )}
                          {rec.prevRate === undefined && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 text-[10px] font-bold">
                              Base
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-slate-900 dark:text-white font-mono">
                          {formatCurrency(rec.total)}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {onEditPurchase && (
                            <button
                              type="button"
                              onClick={() => onEditPurchase(rec.purchase)}
                              className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 text-[10px] font-bold transition cursor-pointer"
                              title="Edit this purchase bill"
                            >
                              Edit Bill
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};