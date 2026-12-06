import React, { useState, useEffect } from 'react';
import { dbService } from './database/db';
import { settingsService } from './services/settingsService';
import { inventoryService } from './services/inventoryService';
import { partyService } from './services/partyService';
import { purchaseService } from './services/purchaseService';
import { expenseService } from './services/expenseService';
import { payablesService } from './services/payablesService';
import {
  AppSettings,
  BillingMode,
  Category,
  Expense,
  Location,
  Party,
  Product,
  Purchase,
  Unit,
  Invoice
} from './types';
import { LoginModal } from './components/auth/LoginModal';
import { Sidebar, MainTab } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { InventoryView } from './components/inventory/InventoryView';
import { PurchaseList } from './components/purchase/PurchaseList';
import { PurchaseEntry } from './components/purchase/PurchaseEntry';
import { BillingScreen } from './components/sales/BillingScreen';
import { SalesReportView } from './components/sales/SalesReportView';
import { PaymentsDueDashboard } from './components/payments/PaymentsDueDashboard';
import { PartyView } from './components/parties/PartyView';
import { ExpenseView } from './components/expenses/ExpenseView';
import { HistoryAnalyticsView } from './components/analytics/HistoryAnalyticsView';
import { SettingsView } from './components/settings/SettingsView';
import { CheckCircle2, AlertCircle, Loader2, Undo2 } from 'lucide-react';
import { GlobalDialog } from './components/common/GlobalDialog';
import { undoService } from './services/undoService';
import { salesService } from './services/salesService';
import { InvoicePrintModal } from './components/sales/InvoicePrintModal';
import { EstimateRemindersModal } from './components/sales/EstimateRemindersModal';
import { ErrorBoundary } from './components/common/ErrorBoundary';

export const App: React.FC = () => {
  const [dbReady, setDbReady] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(() => {
    try {
      return sessionStorage.getItem('colorcraft_web_unlocked') === '1';
    } catch {
      return false;
    }
  });
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // Navigation state
  const [activeTab, setActiveTab] = useState<MainTab>('inventory');
  const [billingSubMode, setBillingSubMode] = useState<BillingMode>('SALES_INVOICE');
  const [purchaseSubView, setPurchaseSubView] = useState<'list' | 'entry'>('list');

  // Toast notifications
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // App Data State
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  // Filter flags from alerts
  const [filterLowStock, setFilterLowStock] = useState(false);
  const [filterDueParties, setFilterDueParties] = useState(false);
  const [showEstimateRemindersModal, setShowEstimateRemindersModal] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [estimateRemindersCount, setEstimateRemindersCount] = useState(0);
  const [dueRemindersCount, setDueRemindersCount] = useState(0);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);

  const handleEditInvoiceFromAnywhere = (inv: Invoice) => {
    setEditingInvoiceId(inv.id);
    setActiveTab('sales');
  };

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4500);
  };

  const handleGlobalUndo = async () => {
    try {
      const desc = await undoService.undo();
      if (desc) {
        refreshAllData();
        showToast(`Undone: ${desc}`, 'success');
      }
    } catch (err: any) {
      showToast(`Undo failed: ${err.message}`, 'error');
    }
  };

  // Global Ctrl + Z Undo Listener
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) {
        const target = e.target as HTMLElement;
        const isInputFocused =
          target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

        // Only trigger global undo stack when not editing text inside an input/textarea
        if (!isInputFocused && undoService.canUndo()) {
          e.preventDefault();
          handleGlobalUndo();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Initialize Web Cache + Supabase Cloud Sync Engine
  useEffect(() => {
    const initApp = async () => {
      try {
        await dbService.getDb();
        setDbReady(true);
        refreshAllData();
      } catch (err) {
        console.error('Failed to init DB:', err);
      }
    };
    initApp();

    const handleCloudSync = () => {
      refreshAllData();
    };
    window.addEventListener('colorcraft-cloud-sync', handleCloudSync);
    return () => window.removeEventListener('colorcraft-cloud-sync', handleCloudSync);
  }, []);

  const refreshAllData = () => {
    try {
      const s = settingsService.getSettings();
      setSettings(s);
      setTheme(s.theme || 'light');
      if (s.theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }

      setCategories(inventoryService.getCategories());
      setUnits(inventoryService.getUnits());
      setLocations(inventoryService.getLocations());
      setProducts(inventoryService.getProducts());
      setParties(partyService.getParties());
      setPurchases(purchaseService.getPurchases() || []);
      setExpenses(expenseService.getExpenses() || []);
      setEstimateRemindersCount((salesService.getDueEstimateReminders() || []).length);

      // Safely compute payables due reminders
      try {
        const today = new Date().toISOString().slice(0, 10);
        const payablesList = payablesService.getPayables() || [];
        const dueCount = payablesList.filter((p) => {
          if (!p || (p.balance_due || 0) <= 0.01) return false;
          return (p.due_date || '') <= today;
        }).length;
        setDueRemindersCount(dueCount);
      } catch (e) {
        setDueRemindersCount(0);
      }
    } catch (e) {
      console.error('Error refreshing app data:', e);
    }
  };

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (next === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    settingsService.updateSettings({ theme: next });
  };

  // Count low stock items safely
  const lowStockCount = (products || []).reduce((acc, p) => {
    return acc + (p?.variants || []).filter((v) => (v?.current_stock || 0) <= (v?.low_stock_threshold || 0)).length;
  }, 0);

  if (!dbReady || !settings) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-900 text-white space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
        <h2 className="text-lg font-bold">Connecting to Supabase Cloud & Initializing POS...</h2>
        <p className="text-xs text-slate-400">Syncing ColorCraft POS real-time store catalog & khata</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased font-sans transition-colors">
      {/* 2. Authentication Launch Lock Screen */}
      {!isUnlocked && (
        <LoginModal
          onUnlock={() => {
            try {
              sessionStorage.setItem('colorcraft_web_unlocked', '1');
            } catch {}
            setIsUnlocked(true);
            showToast('Store POS unlocked successfully', 'success');
          }}
        />
      )}

      {/* Main Left Sidebar Navigation (Toolbox Exact Order 1 to 7) */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'purchase') setPurchaseSubView('list');
        }}
        billingSubMode={billingSubMode}
        onSelectBillingSubMode={(bm) => {
          setActiveTab('sales');
          setBillingSubMode(bm);
        }}
        dueRemindersCount={dueRemindersCount}
      />

      {/* Main Workspace Frame */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Header Bar */}
        <Header
          settings={settings}
          theme={theme}
          onToggleTheme={toggleTheme}
          onLockApp={() => {
            try {
              sessionStorage.removeItem('colorcraft_web_unlocked');
            } catch {}
            setIsUnlocked(false);
          }}
          lowStockCount={lowStockCount}
          dueRemindersCount={dueRemindersCount}
          estimateRemindersCount={estimateRemindersCount}
          onOpenLowStock={() => {
            setActiveTab('inventory');
            setFilterLowStock(true);
          }}
          onOpenReminders={() => {
            setActiveTab('payments');
          }}
          onOpenEstimateReminders={() => {
            setShowEstimateRemindersModal(true);
          }}
          onRefresh={refreshAllData}
          onToast={showToast}
        />

        {/* View Router */}
        <main className="flex-1 overflow-hidden relative flex flex-col min-h-0">
          <ErrorBoundary fallbackTitle="Module View Error">
          {activeTab === 'inventory' && (
            <InventoryView
              products={products}
              categories={categories}
              units={units}
              locations={locations}
              onRefresh={refreshAllData}
              onToast={showToast}
              filterLowStockInitial={filterLowStock}
            />
          )}

          {activeTab === 'purchase' && (
            purchaseSubView === 'list' ? (
              <PurchaseList
                purchases={purchases}
                onNewPurchase={() => {
                  setEditingPurchaseId(null);
                  setPurchaseSubView('entry');
                }}
                onEditPurchase={(p) => {
                  setEditingPurchaseId(p.id);
                  setPurchaseSubView('entry');
                }}
                onRefresh={refreshAllData}
                onToast={showToast}
              />
            ) : (
              <PurchaseEntry
                products={products}
                locations={locations}
                parties={parties}
                categories={categories}
                units={units}
                editingPurchaseId={editingPurchaseId}
                onClearEditingPurchase={() => setEditingPurchaseId(null)}
                onRefresh={refreshAllData}
                onComplete={() => {
                  setEditingPurchaseId(null);
                  setPurchaseSubView('list');
                  refreshAllData();
                }}
                onCancel={() => {
                  setEditingPurchaseId(null);
                  setPurchaseSubView('list');
                }}
                onToast={showToast}
              />
            )
          )}

          {activeTab === 'sales' && (
            <BillingScreen
              initialMode={billingSubMode}
              products={products}
              parties={parties}
              settings={settings}
              categories={categories}
              units={units}
              locations={locations}
              onRefresh={refreshAllData}
              onToast={showToast}
              onNavigateToHistory={() => setActiveTab('sales_history')}
              editingInvoiceId={editingInvoiceId}
              onClearEditingInvoice={() => setEditingInvoiceId(null)}
            />
          )}

          {activeTab === 'sales_report' && (
            <SalesReportView
              settings={settings}
              onRefresh={refreshAllData}
              onToast={showToast}
              initialTab="collections"
              onEditInvoice={handleEditInvoiceFromAnywhere}
            />
          )}

          {activeTab === 'sales_history' && (
            <SalesReportView
              settings={settings}
              onRefresh={refreshAllData}
              onToast={showToast}
              initialTab="invoices"
              onEditInvoice={handleEditInvoiceFromAnywhere}
              hideTaxSummary={true}
            />
          )}

          {activeTab === 'parties' && (
            <PartyView
              parties={parties}
              onRefresh={refreshAllData}
              onToast={showToast}
              filterDueOnlyInitial={filterDueParties}
              onEditInvoice={handleEditInvoiceFromAnywhere}
            />
          )}

          {activeTab === 'payments' && (
            <PaymentsDueDashboard
              parties={parties}
              onRefresh={refreshAllData}
              onToast={showToast}
            />
          )}

          {activeTab === 'expenses' && (
            <ExpenseView
              expenses={expenses}
              onRefresh={refreshAllData}
              onToast={showToast}
            />
          )}

          {activeTab === 'analytics' && (
            <HistoryAnalyticsView
              settings={settings}
              onRefresh={refreshAllData}
              onToast={showToast}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              theme={theme}
              onToggleTheme={toggleTheme}
              onRefresh={refreshAllData}
              onToast={showToast}
            />
          )}
          </ErrorBoundary>
        </main>
      </div>

      {/* Global In-App Dialogs (Replaces native alert/confirm) */}
      <GlobalDialog />

      {/* Estimate Follow-Up Reminders Interactive Modal */}
      <EstimateRemindersModal
        isOpen={showEstimateRemindersModal}
        onClose={() => setShowEstimateRemindersModal(false)}
        onViewEstimate={(est) => setViewingInvoice(est)}
        onRefresh={refreshAllData}
        onToast={showToast}
      />

      {/* Universal View/Print Modal for Invoices & Estimates */}
      {viewingInvoice && (
        <InvoicePrintModal
          invoice={viewingInvoice}
          settings={settings}
          onClose={() => setViewingInvoice(null)}
          onToast={showToast}
        />
      )}

      {/* Global Toast Notification with 1-Click Undo */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl animate-in slide-in-from-bottom-5">
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
          )}
          <span className="text-xs font-semibold">{toast.msg}</span>
          {undoService.canUndo() && (
            <button
              onClick={handleGlobalUndo}
              className="ml-2 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1 transition shadow-xs cursor-pointer"
            >
              <Undo2 className="w-3 h-3" />
              <span>Undo</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
export default App;
