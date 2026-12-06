import React, { useState, useMemo, useEffect } from 'react';
import {
  CreditCard,
  Plus,
  Search,
  Calendar,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Filter,
  RefreshCw,
  Building,
  Factory,
  Briefcase,
  ChevronRight,
  Wallet,
  Edit2,
  Trash2,
  History,
  X,
  Check,
  ArrowRight,
  FileText
} from 'lucide-react';
import { Party, Payable, PayableEntityType, PayablePayment, PayableStatus } from '../../types';
import { payablesService, PayableTimeframe } from '../../services/payablesService';
import { formatCurrency } from '../../utils/formatters';
import { NumericInput } from '../common/NumericInput';
import { dialogService } from '../../services/dialogService';

interface PaymentsDueDashboardProps {
  parties: Party[];
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export const PaymentsDueDashboard: React.FC<PaymentsDueDashboardProps> = ({
  parties,
  onRefresh,
  onToast,
}) => {
  const [payables, setPayables] = useState<Payable[]>([]);
  const [selectedTimeframe, setSelectedTimeframe] = useState<PayableTimeframe>('ALL_PENDING');
  const [selectedEntityType, setSelectedEntityType] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Custom date range state
  const todayStr = new Date().toISOString().slice(0, 10);
  const [customDays, setCustomDays] = useState<number>(30);
  const [customStartDate, setCustomStartDate] = useState(todayStr);
  const [customEndDate, setCustomEndDate] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingPayable, setEditingPayable] = useState<Payable | null>(null);

  // Add / Edit form fields
  const [entityName, setEntityName] = useState('');
  const [entityType, setEntityType] = useState<PayableEntityType>('Supplier');
  const [amountToPay, setAmountToPay] = useState<number | ''>('');
  const [dueDate, setDueDate] = useState(todayStr);
  const [dueDaysOption, setDueDaysOption] = useState<number>(7);
  const [billReference, setBillReference] = useState('');
  const [notes, setNotes] = useState('');

  // Payment Recording Modal
  const [payingPayable, setPayingPayable] = useState<Payable | null>(null);
  const [payAmount, setPayAmount] = useState<number | ''>('');
  const [payDate, setPayDate] = useState(todayStr);
  const [payMode, setPayMode] = useState('Bank Transfer');
  const [payNotes, setPayNotes] = useState('');

  // History Modal
  const [historyPayable, setHistoryPayable] = useState<Payable | null>(null);
  const [paymentLogs, setPaymentLogs] = useState<PayablePayment[]>([]);

  const loadPayables = () => {
    const list = payablesService.getPayables();
    setPayables(list);
  };

  useEffect(() => {
    loadPayables();
  }, []);

  const openAddModal = () => {
    setEditingPayable(null);
    setEntityName('');
    setEntityType('Supplier');
    setAmountToPay('');
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setDueDate(d.toISOString().slice(0, 10));
    setDueDaysOption(7);
    setBillReference('');
    setNotes('');
    setAddModalOpen(true);
  };

  const openEditModal = (p: Payable) => {
    setEditingPayable(p);
    setEntityName(p.entity_name);
    setEntityType(p.entity_type);
    setAmountToPay(p.amount_to_pay);
    setDueDate(p.due_date);
    setBillReference(p.bill_reference || '');
    setNotes(p.notes || '');
    setAddModalOpen(true);
  };

  const handleDueDaysChange = (days: number) => {
    setDueDaysOption(days);
    const d = new Date();
    d.setDate(d.getDate() + days);
    setDueDate(d.toISOString().slice(0, 10));
  };

  const handleSavePayable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityName.trim()) {
      await dialogService.alert('Please enter an entity name (Supplier, Manufacturer, or Company)');
      return;
    }
    const amt = Number(amountToPay);
    if (!amt || amt <= 0) {
      await dialogService.alert('Please enter a valid amount to pay');
      return;
    }

    try {
      if (editingPayable) {
        payablesService.updatePayable(editingPayable.id, {
          entity_name: entityName.trim(),
          entity_type: entityType,
          amount_to_pay: amt,
          due_date: dueDate,
          bill_reference: billReference.trim(),
          notes: notes.trim(),
        });
        onToast(`Payable schedule for ${entityName} updated!`, 'success');
      } else {
        payablesService.addPayable({
          entity_name: entityName.trim(),
          entity_type: entityType,
          amount_to_pay: amt,
          due_date: dueDate,
          bill_reference: billReference.trim(),
          notes: notes.trim(),
        });
        onToast(`New payable schedule for ${entityName} recorded!`, 'success');
      }

      setAddModalOpen(false);
      loadPayables();
      onRefresh();
    } catch (err: any) {
      onToast(`Error: ${err.message}`, 'error');
    }
  };

  const handleDeletePayable = async (id: string, name: string) => {
    const confirmed = await dialogService.confirm({
      title: 'Delete Payable Schedule',
      message: `Delete payable schedule for "${name}"?`,
      variant: 'danger',
      confirmLabel: 'Delete Schedule',
    });
    if (!confirmed) return;

    payablesService.deletePayable(id);
    onToast('Payable schedule deleted', 'success');
    loadPayables();
    onRefresh();
  };

  const openRecordPaymentModal = (p: Payable) => {
    setPayingPayable(p);
    setPayAmount(p.balance_due);
    setPayDate(todayStr);
    setPayMode('Bank Transfer');
    setPayNotes(p.bill_reference ? `Payment for Bill #${p.bill_reference}` : '');
  };

  const handleRecordPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingPayable) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      await dialogService.alert('Please enter a valid payment amount');
      return;
    }

    try {
      payablesService.recordPayment({
        payable_id: payingPayable.id,
        amount: amt,
        payment_date: payDate,
        payment_mode: payMode,
        notes: payNotes,
      });

      onToast(`Recorded payment of ₹${amt.toFixed(2)} to ${payingPayable.entity_name}!`, 'success');
      setPayingPayable(null);
      loadPayables();
      onRefresh();
    } catch (err: any) {
      onToast(`Error: ${err.message}`, 'error');
    }
  };

  const openHistoryModal = (p: Payable) => {
    setHistoryPayable(p);
    const logs = payablesService.getPayablePayments(p.id);
    setPaymentLogs(logs);
  };

  // Filter Computation
  const filteredPayables = useMemo(() => {
    const nowTime = new Date(todayStr).getTime();

    return payables.filter((p) => {
      // Entity type filter
      if (selectedEntityType !== 'ALL' && p.entity_type !== selectedEntityType) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.entity_name.toLowerCase().includes(q);
        const matchRef = p.bill_reference?.toLowerCase().includes(q) || false;
        const matchNotes = p.notes?.toLowerCase().includes(q) || false;
        if (!matchName && !matchRef && !matchNotes) return false;
      }

      // Days difference from today
      const dueTime = new Date(p.due_date).getTime();
      const daysDiff = Math.round((dueTime - nowTime) / (1000 * 3600 * 24));

      // Timeframe filter
      switch (selectedTimeframe) {
        case 'ALL':
          return true;
        case 'ALL_PENDING':
          return p.balance_due > 0.01;
        case 'OVERDUE_TODAY':
          return daysDiff <= 0 && p.balance_due > 0.01;
        case 'NEXT_1_DAY':
          return daysDiff >= 0 && daysDiff <= 1 && p.balance_due > 0.01;
        case 'NEXT_3_DAYS':
          return daysDiff >= 0 && daysDiff <= 3 && p.balance_due > 0.01;
        case 'NEXT_7_DAYS':
          return daysDiff >= 0 && daysDiff <= 7 && p.balance_due > 0.01;
        case 'NEXT_14_DAYS':
          return daysDiff >= 0 && daysDiff <= 14 && p.balance_due > 0.01;
        case 'LAST_7_DAYS':
          return daysDiff < 0 && daysDiff >= -7;
        case 'PAID_HISTORY':
          return p.status === 'PAID' || p.amount_paid > 0;
        case 'CUSTOM': {
          const startTime = new Date(customStartDate).getTime();
          const endTime = new Date(customEndDate).getTime();
          return dueTime >= startTime && dueTime <= endTime;
        }
        default:
          return true;
      }
    });
  }, [
    payables,
    selectedTimeframe,
    selectedEntityType,
    searchQuery,
    todayStr,
    customStartDate,
    customEndDate,
  ]);

  // Financial Metrics
  const totalPeriodPayable = useMemo(() => {
    return filteredPayables.reduce((sum, p) => sum + (p.balance_due || 0), 0);
  }, [filteredPayables]);

  const totalOverallPending = useMemo(() => {
    return payables.reduce((sum, p) => sum + (p.balance_due || 0), 0);
  }, [payables]);

  const totalOverallPaid = useMemo(() => {
    return payables.reduce((sum, p) => sum + (p.amount_paid || 0), 0);
  }, [payables]);

  const getEntityIcon = (type: PayableEntityType) => {
    switch (type) {
      case 'Manufacturer':
        return <Factory className="w-4 h-4 text-purple-600" />;
      case 'Company':
        return <Building className="w-4 h-4 text-blue-600" />;
      case 'Supplier':
      default:
        return <Briefcase className="w-4 h-4 text-emerald-600" />;
    }
  };

  const getDueBadge = (dueDateStr: string, balanceDue: number) => {
    if (balanceDue <= 0.01) {
      return (
        <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase tracking-wider">
          Fully Paid
        </span>
      );
    }

    const nowTime = new Date(todayStr).getTime();
    const dueTime = new Date(dueDateStr).getTime();
    const days = Math.round((dueTime - nowTime) / (1000 * 3600 * 24));

    if (days < 0) {
      return (
        <span className="px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[10px] font-black tracking-wider flex items-center gap-1 animate-pulse">
          <AlertTriangle className="w-3 h-3" />
          {Math.abs(days)} Days Overdue
        </span>
      );
    }
    if (days === 0) {
      return (
        <span className="px-2.5 py-1 rounded-full bg-amber-500 text-white text-[10px] font-black tracking-wider flex items-center gap-1">
          <Clock className="w-3 h-3" />
          Due Today
        </span>
      );
    }
    if (days === 1) {
      return (
        <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
          Due Tomorrow (1 Day)
        </span>
      );
    }
    if (days <= 3) {
      return (
        <span className="px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-200 text-[10px] font-bold">
          Due in {days} Days
        </span>
      );
    }
    if (days <= 7) {
      return (
        <span className="px-2.5 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[10px] font-semibold">
          Due in {days} Days
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-medium">
        Due in {days} Days
      </span>
    );
  };

  return (
    <div className="h-full min-h-0 flex-1 overflow-y-auto scrollbar-thin bg-slate-50/50 dark:bg-slate-950 p-6 space-y-6 pb-20">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-emerald-600" />
            <span>Module #6: Outgoing Payables & Supplier/Manufacturer Dues</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track outgoing payments to Suppliers, Manufacturers & Companies with upcoming schedule filters
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              loadPayables();
              onRefresh();
              onToast('Payables data refreshed from SQLite database!', 'success');
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 text-emerald-500" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Payable Schedule</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Card 1: Total Payable in Selected Period */}
        <div className="bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-transparent dark:from-emerald-950/40 dark:via-teal-950/20 p-5 rounded-3xl border border-emerald-300 dark:border-emerald-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block mb-1">
              Total Payable (Selected Filter Period)
            </span>
            <span className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
              {formatCurrency(totalPeriodPayable)}
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1">
              {filteredPayables.filter((p) => p.balance_due > 0).length} schedules pending in current filter
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/60 flex items-center justify-center text-emerald-700 dark:text-emerald-300">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Total Overall Pending Payables */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-500 block mb-1">
              Total Overall Pending Payables
            </span>
            <span className="text-2xl font-black text-rose-600 dark:text-rose-400">
              {formatCurrency(totalOverallPending)}
            </span>
            <span className="text-[10px] text-slate-400 block mt-1">
              Cumulative balance we owe external companies
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 flex items-center justify-center text-rose-600">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Total Paid Disbursements Logged */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
              Total Disbursements Paid
            </span>
            <span className="text-2xl font-black text-slate-800 dark:text-slate-200">
              {formatCurrency(totalOverallPaid)}
            </span>
            <span className="text-[10px] text-slate-400 block mt-1">
              Completed payouts to vendors
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 1-Click Timeframe Filter Tabs (Crucial Feature) */}
      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5 flex-wrap text-xs font-bold">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'ALL_PENDING', label: 'All Pending' },
                { id: 'OVERDUE_TODAY', label: '🚨 Overdue / Today' },
                { id: 'NEXT_1_DAY', label: 'Next Day' },
                { id: 'NEXT_3_DAYS', label: 'Next 3 Days' },
                { id: 'NEXT_7_DAYS', label: 'Next 7 Days' },
                { id: 'NEXT_14_DAYS', label: 'Next 14 Days' },
                { id: 'LAST_7_DAYS', label: 'Last 7 Days' },
                { id: 'CUSTOM', label: 'Custom Range' },
                { id: 'PAID_HISTORY', label: '✓ Paid History' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedTimeframe(tab.id)}
                className={`px-3 py-1.5 rounded-xl transition cursor-pointer ${
                  selectedTimeframe === tab.id
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Range Picker */}
        {selectedTimeframe === 'CUSTOM' && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3 text-xs flex-wrap">
            <span className="font-semibold text-slate-500">From Due Date:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <span className="font-semibold text-slate-500">To:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        )}

        {/* Sub-Filters: Entity Type & Search Bar */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-semibold">Entity Type:</span>
            <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
              {(['ALL', 'Supplier', 'Manufacturer', 'Company'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSelectedEntityType(t)}
                  className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                    selectedEntityType === t
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm font-bold'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t === 'ALL' ? 'All Types' : t}
                </button>
              ))}
            </div>
          </div>

          <div className="relative min-w-[280px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by vendor, reference #, notes..."
              className="w-full pl-9 pr-4 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Payables List / Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {filteredPayables.length === 0 ? (
          <div className="p-16 text-center text-slate-400">
            <CreditCard className="w-12 h-12 mx-auto mb-3 opacity-30 text-emerald-500" />
            <p className="text-sm font-semibold">No payables found in the selected filter</p>
            <p className="text-xs mt-1">
              Click "+ Add Payable Schedule" to schedule a payment to a Supplier, Manufacturer or Company.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredPayables.map((p) => (
              <div
                key={p.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                {/* Left: Entity Name & Metadata */}
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 mt-0.5">
                    {getEntityIcon(p.entity_type)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {p.entity_name}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                        {p.entity_type}
                      </span>
                      {getDueBadge(p.due_date, p.balance_due)}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap">
                      <span>Target Due Date: <strong className="text-slate-700 dark:text-slate-300 font-mono">{p.due_date}</strong></span>
                      {p.bill_reference && (
                        <span>• Ref: <strong className="text-slate-600 dark:text-slate-400 font-mono">{p.bill_reference}</strong></span>
                      )}
                      {p.notes && <span>• Note: {p.notes}</span>}
                    </div>
                  </div>
                </div>

                {/* Right: Amounts & Action Buttons */}
                <div className="flex items-center justify-between sm:justify-end gap-5">
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 block">Balance Payable</span>
                    <span
                      className={`text-base font-black ${
                        p.balance_due > 0.01
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatCurrency(p.balance_due)}
                    </span>
                    <span className="text-[10px] text-slate-400 block font-medium">
                      Total: {formatCurrency(p.amount_to_pay)} | Paid: {formatCurrency(p.amount_paid)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {p.balance_due > 0.01 && (
                      <button
                        type="button"
                        onClick={() => openRecordPaymentModal(p)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Pay</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openHistoryModal(p)}
                      title="View Payment Logs"
                      className="p-2 rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      <History className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      title="Edit Schedule"
                      className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeletePayable(p.id, p.entity_name)}
                      title="Delete Schedule"
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Payable Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-600" />
                <span>{editingPayable ? 'Edit Payable Schedule' : 'Add New Outgoing Payable'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePayable} className="p-6 space-y-4 text-xs">
              {/* Entity Name */}
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payee Entity Name *
                </label>
                <input
                  type="text"
                  required
                  value={entityName}
                  onChange={(e) => setEntityName(e.target.value)}
                  placeholder="e.g. Asian Paints Ltd, Berger Paints, Sri Sai Hardware"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-xs"
                />
              </div>

              {/* 3 Selectable Categories: Supplier, Manufacturer, Company */}
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Select Entity Category *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Supplier', 'Manufacturer', 'Company'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setEntityType(t)}
                      className={`py-2 px-3 rounded-xl border text-center font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        entityType === t
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shadow-sm'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {getEntityIcon(t)}
                      <span>{t}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount to Pay (Directly typable via keyboard) */}
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Amount to Pay (₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={amountToPay}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setAmountToPay(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Enter exact payable amount (e.g. 25000)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-black text-sm"
                />
              </div>

              {/* Quick Due Days Selector & Target Date */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Target Payment Due Date *
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 3, 7, 14, 30].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handleDueDaysChange(d)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition ${
                          dueDaysOption === d
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        +{d}d
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => {
                    setDueDate(e.target.value);
                    setDueDaysOption(-1);
                  }}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
              </div>

              {/* Bill Reference */}
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Bill / Invoice Reference # (Optional)
                </label>
                <input
                  type="text"
                  value={billReference}
                  onChange={(e) => setBillReference(e.target.value)}
                  placeholder="e.g. INV-9042, PO-102"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Remarks / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Paint base consignment balance"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingPayable ? 'Update Payable' : 'Save Payable'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {payingPayable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-emerald-50/50 dark:bg-emerald-950/30">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  Record Payout / Disbursement
                </h3>
                <p className="text-xs text-slate-500">
                  Paying to: <strong className="text-emerald-700 dark:text-emerald-300">{payingPayable.entity_name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingPayable(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPaymentSubmit} className="p-6 space-y-4 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between">
                <span className="text-slate-500">Total Balance Due:</span>
                <span className="text-base font-black text-rose-600">
                  {formatCurrency(payingPayable.balance_due)}
                </span>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Amount (₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={payAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setPayAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Enter amount paid"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-black text-sm"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Date *
                </label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Mode *
                </label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                >
                  <option value="Bank Transfer">Bank Transfer / NEFT / RTGS</option>
                  <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Transaction Notes / Cheque #
                </label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="e.g. UTR #123456 or Cheque No 90812"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingPayable(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Confirm Payout</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment History Log Modal */}
      {historyPayable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[80vh]">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  Payment History & Disbursements
                </h3>
                <p className="text-xs text-slate-500">
                  {historyPayable.entity_name} ({historyPayable.entity_type})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryPayable(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 flex justify-between">
                <span>Total Scheduled: <strong>{formatCurrency(historyPayable.amount_to_pay)}</strong></span>
                <span>Paid: <strong className="text-emerald-600">{formatCurrency(historyPayable.amount_paid)}</strong></span>
                <span>Balance: <strong className="text-rose-600">{formatCurrency(historyPayable.balance_due)}</strong></span>
              </div>

              {paymentLogs.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  No payment disbursements recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                  {paymentLogs.map((log) => (
                    <div key={log.id} className="p-3 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {log.payment_date}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                            {log.payment_mode}
                          </span>
                        </div>
                        {log.notes && (
                          <p className="text-[11px] text-slate-400 mt-0.5">{log.notes}</p>
                        )}
                      </div>
                      <span className="font-black text-sm text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(log.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
