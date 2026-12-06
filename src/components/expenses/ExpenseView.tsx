import React, { useState } from 'react';
import {
  Wallet,
  Plus,
  Search,
  Calendar,
  Filter,
  Trash2,
  Edit2,
  DollarSign,
  TrendingDown,
  RefreshCw
} from 'lucide-react';
import { Expense } from '../../types';
import { expenseService } from '../../services/expenseService';
import { formatCurrency } from '../../utils/formatters';
import { NumericInput } from '../common/NumericInput';
import { dialogService } from '../../services/dialogService';
import { undoService } from '../../services/undoService';

interface ExpenseViewProps {
  expenses: Expense[];
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export const ExpenseView: React.FC<ExpenseViewProps> = ({
  expenses,
  onRefresh,
  onToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState('Electricity Bill');
  const [customCat, setCustomCat] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [amount, setAmount] = useState<number | ''>('');
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'UPI' | 'Bank'>('Cash');
  const [notes, setNotes] = useState('');

  const categories = expenseService.getCategories();

  const openAdd = () => {
    setEditingExpense(null);
    setDate(new Date().toISOString().slice(0, 10));
    setCategory(categories[0] || 'Electricity Bill');
    setCustomCat('');
    setPaidTo('');
    setAmount('');
    setPaymentMode('Cash');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (exp: Expense) => {
    setEditingExpense(exp);
    setDate(exp.date);
    setCategory(exp.category);
    setPaidTo(exp.paid_to);
    setAmount(exp.amount);
    setPaymentMode(exp.payment_mode as any);
    setNotes(exp.notes || '');
    setModalOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) {
      await dialogService.alert('Please enter a valid expense amount');
      return;
    }
    if (!paidTo.trim()) {
      await dialogService.alert('Please specify who was paid');
      return;
    }

    const finalCat = category === 'CUSTOM' ? (customCat.trim() || 'Miscellaneous') : category;

    if (editingExpense) {
      expenseService.updateExpense(editingExpense.id, {
        date,
        category: finalCat,
        paid_to: paidTo.trim(),
        amount: Number(amount),
        payment_mode: paymentMode,
        notes: notes.trim(),
      });
      onToast('Expense updated', 'success');
    } else {
      expenseService.createExpense({
        date,
        category: finalCat,
        paid_to: paidTo.trim(),
        amount: Number(amount),
        payment_mode: paymentMode,
        notes: notes.trim(),
      });
      onToast('Expense recorded', 'success');
    }

    setModalOpen(false);
    onRefresh();
  };

  const filteredExpenses = expenses.filter((exp) => {
    if (selectedCategory !== 'ALL' && exp.category !== selectedCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        exp.paid_to.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        (exp.notes && exp.notes.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const totalExpenseSum = filteredExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  return (
    <div className="h-full min-h-0 flex-1 flex flex-col overflow-hidden bg-slate-50/50 dark:bg-slate-950 p-6 space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Wallet className="w-6 h-6 text-rose-600" />
            <span>Business Expenses Tracker</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Log daily shop electricity, labor, transport, refreshments, and store maintenance
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              onRefresh();
              onToast('Expenses refreshed from SQLite', 'success');
            }}
            title="Refresh Expenses"
            className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60 text-slate-600 dark:text-slate-300 transition cursor-pointer shadow-sm"
          >
            <RefreshCw className="w-4 h-4 text-rose-500" />
          </button>

          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Record Daily Expense</span>
          </button>
        </div>
      </div>

      {/* Summary Card */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-slate-400 font-medium block mb-1">
            Total Logged Expenses
          </span>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {expenses.length}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-rose-50/60 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 shadow-sm">
          <span className="text-xs text-rose-700 dark:text-rose-400 font-medium block mb-1">
            Total Expense Outflow
          </span>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">
            {formatCurrency(totalExpenseSum)}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-slate-400 font-medium block mb-1">
            Active Categories
          </span>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {categories.length}
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
          <button
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            All Categories
          </button>
          {categories.slice(0, 6).map((c) => (
            <button
              key={c}
              onClick={() => setSelectedCategory(c)}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                selectedCategory === c
                  ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by payee, category or note..."
            className="w-full pl-9 pr-4 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Expenses Table */}
      <div className="flex-1 overflow-y-auto scrollbar-thin rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        {filteredExpenses.length === 0 ? (
          <div className="p-16 text-center text-slate-400">No expenses recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredExpenses.map((exp) => (
              <div
                key={exp.id}
                className="p-4 flex items-center justify-between hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors text-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950 flex items-center justify-center font-bold text-rose-600 dark:text-rose-400 text-sm">
                    ₹
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {exp.category}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono text-[10px]">
                        {exp.date}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 font-medium text-[10px]">
                        {exp.payment_mode}
                      </span>
                    </div>
                    <p className="text-slate-400 mt-0.5">
                      Paid to: <span className="text-slate-700 dark:text-slate-300 font-medium">{exp.paid_to}</span>
                      {exp.notes && <span className="ml-2 italic text-slate-400">({exp.notes})</span>}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <span className="font-black text-base text-rose-600 dark:text-rose-400">
                    -{formatCurrency(exp.amount)}
                  </span>
                  <button
                    onClick={() => openEdit(exp)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={async () => {
                      const confirmed = await dialogService.confirm({
                        title: 'Delete Expense',
                        message: `Delete expense "${exp.category}" of ₹${exp.amount}?`,
                        variant: 'danger',
                        confirmLabel: 'Delete Expense',
                      });
                      if (!confirmed) return;

                      const snapshot = expenseService.getExpenseSnapshot(exp.id);
                      expenseService.deleteExpense(exp.id);
                      if (snapshot) {
                        undoService.push({
                          type: 'DELETE_EXPENSE',
                          description: `Deleted expense "${exp.category}" (₹${exp.amount})`,
                          undo: () => {
                            expenseService.restoreExpense(snapshot);
                            onRefresh();
                          },
                        });
                      }
                      onRefresh();
                      onToast('Expense deleted. (Press Ctrl+Z to undo)', 'success');
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg cursor-pointer"
                    title="Delete Expense"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md p-6 space-y-4">
            <h4 className="font-bold text-base text-slate-900 dark:text-white">
              {editingExpense ? 'Edit Expense Record' : 'Record Business Expense'}
            </h4>
            <form onSubmit={handleSaveExpense} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Amount (₹) *
                  </label>
                  <NumericInput
                    value={amount}
                    fallbackOnBlur={0}
                    onChange={(val) => setAmount(val)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-extrabold text-sm text-rose-600"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Expense Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="CUSTOM">+ Add Custom Expense Category...</option>
                </select>
                {category === 'CUSTOM' && (
                  <input
                    type="text"
                    value={customCat}
                    onChange={(e) => setCustomCat(e.target.value)}
                    placeholder="Enter custom category name..."
                    className="w-full px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 mt-1"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Paid To / Person *
                  </label>
                  <input
                    type="text"
                    value={paidTo}
                    onChange={(e) => setPaidTo(e.target.value)}
                    placeholder="e.g. Electric Board, Helper"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank">Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Description / Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Monthly meter bill for godown..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold shadow-md"
                >
                  Save Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
