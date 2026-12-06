import React, { useState } from 'react';
import {
  Package,
  ShoppingBag,
  Receipt,
  Users,
  Wallet,
  BarChart3,
  Settings,
  ChevronDown,
  ChevronRight,
  FileText,
  FileCheck2,
  ClipboardList,
  Calculator,
  Paintbrush,
  TrendingUp,
  CreditCard,
  History
} from 'lucide-react';
import { BillingMode } from '../../types';

export type MainTab =
  | 'inventory'
  | 'purchase'
  | 'sales'
  | 'sales_report'
  | 'sales_history'
  | 'parties'
  | 'payments'
  | 'expenses'
  | 'analytics'
  | 'settings';

interface SidebarProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  billingSubMode: BillingMode;
  onSelectBillingSubMode: (mode: BillingMode) => void;
  dueRemindersCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  billingSubMode,
  onSelectBillingSubMode,
  dueRemindersCount
}) => {
  const [salesExpanded, setSalesExpanded] = useState(true);

  const billingModes: Array<{ id: BillingMode; label: string; icon: any; color: string; badge?: string }> = [
    { id: 'SALES_INVOICE', label: 'Sales Invoice', icon: FileText, color: 'text-indigo-500', badge: 'Non-GST' },
    { id: 'TAX_INVOICE', label: 'Tax Invoice', icon: FileCheck2, color: 'text-emerald-500', badge: 'GST' },
    { id: 'ORDER', label: 'Order', icon: ClipboardList, color: 'text-amber-500' },
    { id: 'ESTIMATE', label: 'Estimate', icon: Calculator, color: 'text-purple-500', badge: 'Quote' },
  ];

  return (
    <aside className="w-64 flex-shrink-0 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-screen select-none transition-colors">
      {/* Brand Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
          <Paintbrush className="w-5 h-5" />
        </div>
        <div>
          <h1 className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white leading-tight">
            ColorCraft POS
          </h1>
          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            Paint & Hardware
          </p>
        </div>
      </div>

      {/* Main Toolbox Menu - Exact Order 1 to 7 */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1.5 scrollbar-thin">
        {/* 1. Inventory */}
        <button
          onClick={() => onSelectTab('inventory')}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all cursor-pointer ${
            activeTab === 'inventory'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <Package className="w-5 h-5 text-indigo-400" />
            <span>1. Inventory</span>
          </div>
        </button>

        {/* 2. Purchase */}
        <button
          onClick={() => onSelectTab('purchase')}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all cursor-pointer ${
            activeTab === 'purchase'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <ShoppingBag className="w-5 h-5 text-emerald-400" />
            <span>2. Purchase</span>
          </div>
          <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
            ITC
          </span>
        </button>

        {/* 3. Sales & Billing (with 4 sub-modes) */}
        <div>
          <button
            onClick={() => {
              onSelectTab('sales');
              setSalesExpanded(!salesExpanded);
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all cursor-pointer ${
              activeTab === 'sales'
                ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 font-semibold border border-indigo-200 dark:border-indigo-800'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <div className="flex items-center gap-3">
              <Receipt className="w-5 h-5 text-amber-500" />
              <span>3. Sales & Billing</span>
            </div>
            {salesExpanded ? (
              <ChevronDown className="w-4 h-4 opacity-70" />
            ) : (
              <ChevronRight className="w-4 h-4 opacity-70" />
            )}
          </button>

          {/* Sub-modes Accordion */}
          {salesExpanded && (
            <div className="pl-6 pr-1 pt-1.5 space-y-1">
              {billingModes.map((bm) => {
                const IconComponent = bm.icon;
                const isSelected = activeTab === 'sales' && billingSubMode === bm.id;
                return (
                  <button
                    key={bm.id}
                    onClick={() => {
                      onSelectTab('sales');
                      onSelectBillingSubMode(bm.id);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <IconComponent className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : bm.color}`} />
                      <span>{bm.label}</span>
                    </div>
                    {bm.badge && (
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded font-bold ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {bm.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. Billing / Sales History (Orders, Invoices, Profit & Settlements) */}
        <button
          onClick={() => onSelectTab('sales_history')}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all cursor-pointer ${
            activeTab === 'sales_history'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <History className="w-5 h-5 text-indigo-400" />
            <span>4. Billing & Sales History</span>
          </div>
          <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
            Profit
          </span>
        </button>

        {/* 5. Sales Report (Daily Cash Inflow & Customer Credit Breakdown) */}
        <button
          onClick={() => onSelectTab('sales_report')}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all cursor-pointer ${
            activeTab === 'sales_report'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <TrendingUp className="w-5 h-5 text-indigo-400" />
            <span>5. Sales Report</span>
          </div>
          <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
            Daily
          </span>
        </button>

        {/* 6. Parties (Khata / Ledger) */}
        <button
          onClick={() => onSelectTab('parties')}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all cursor-pointer ${
            activeTab === 'parties'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-sky-400" />
            <span>6. Parties (Khata)</span>
          </div>
        </button>

        {/* 7. Payments (Due Ledger & Reminders Dashboard) */}
        <button
          onClick={() => onSelectTab('payments')}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all cursor-pointer ${
            activeTab === 'payments'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <CreditCard className="w-5 h-5 text-emerald-400" />
            <span>7. Payments & Dues</span>
          </div>
          {dueRemindersCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center animate-pulse">
              {dueRemindersCount} Due
            </span>
          )}
        </button>

        {/* 8. Expenses */}
        <button
          onClick={() => onSelectTab('expenses')}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all cursor-pointer ${
            activeTab === 'expenses'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <Wallet className="w-5 h-5 text-rose-400" />
            <span>8. Expenses</span>
          </div>
        </button>

        {/* 9. Total History & Analytics (Reports) */}
        <button
          onClick={() => onSelectTab('analytics')}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all cursor-pointer ${
            activeTab === 'analytics'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <BarChart3 className="w-5 h-5 text-purple-400" />
            <span>9. History & Analytics</span>
          </div>
          <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
            GST
          </span>
        </button>

        {/* 10. Settings */}
        <button
          onClick={() => onSelectTab('settings')}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <Settings className="w-5 h-5 text-slate-400" />
            <span>10. Settings</span>
          </div>
        </button>
      </nav>

      {/* Offline Status Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50" />
          <span className="font-semibold text-slate-700 dark:text-slate-300">100% Offline SQLite</span>
        </div>
        <span className="font-mono text-[10px] text-slate-400">v1.0.0</span>
      </div>
    </aside>
  );
};
