import React, { useState, useMemo } from 'react';
import {
  X,
  BookOpen,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Wallet,
  Clock,
  CheckCircle,
  FileText,
  Printer,
  Download,
  Trash2,
  FileCheck2,
  Edit2
} from 'lucide-react';
import { Party, PartyLedgerEntry, AcknowledgementReceipt, Invoice } from '../../types';
import { partyService } from '../../services/partyService';
import { salesService } from '../../services/salesService';
import { settingsService } from '../../services/settingsService';
import { dialogService } from '../../services/dialogService';
import { formatCurrency } from '../../utils/formatters';
import {
  AcknowledgementReceiptModal,
  printReceiptViaIsolatedIframe
} from '../sales/AcknowledgementReceiptModal';

interface PartyLedgerModalProps {
  party: Party;
  ledger: PartyLedgerEntry[];
  onClose: () => void;
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onEditInvoice?: (invoice: Invoice) => void;
}

interface SplitPaymentRow {
  id: string;
  mode: string;
  amount: number | '';
  notes: string;
}

export const PartyLedgerModal: React.FC<PartyLedgerModalProps> = ({
  party,
  ledger,
  onClose,
  onRefresh,
  onToast,
  onEditInvoice,
}) => {
  const [showPaymentEntry, setShowPaymentEntry] = useState(false);
  const [paymentType, setPaymentType] = useState<'PAYMENT_RECEIVED' | 'PAYMENT_GIVEN'>('PAYMENT_RECEIVED');
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().slice(0, 10));

  // Multi-Mode Split Payments state
  const [splitRows, setSplitRows] = useState<SplitPaymentRow[]>([
    { id: '1', mode: 'Cash', amount: '', notes: '' },
  ]);

  // Selected ledger payment entries for consolidated receipt
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(new Set());

  // Receipt Modal state
  const [activeReceipt, setActiveReceipt] = useState<AcknowledgementReceipt | null>(null);

  // Reminder settings
  const [reminderDays, setReminderDays] = useState<number>(party.payment_reminder_days || 7);

  const settings = useMemo(() => settingsService.getSettings(), []);

  // Compute total amount from split rows
  const totalSplitAmount = useMemo(() => {
    return splitRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  }, [splitRows]);

  const handleAddSplitRow = () => {
    setSplitRows((prev) => [
      ...prev,
      { id: 'split_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5), mode: 'UPI', amount: '', notes: '' },
    ]);
  };

  const handleRemoveSplitRow = (id: string) => {
    if (splitRows.length <= 1) return;
    setSplitRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateSplitRow = (id: string, field: keyof SplitPaymentRow, value: any) => {
    setSplitRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (totalSplitAmount <= 0) {
      await dialogService.alert('Please enter a valid payment amount greater than 0');
      return;
    }

    const validPayments = splitRows
      .filter((r) => Number(r.amount) > 0)
      .map((r) => ({
        amount: Number(r.amount),
        payment_mode: r.mode,
        notes: r.notes.trim(),
      }));

    if (validPayments.length === 0) {
      await dialogService.alert('Please enter at least one valid payment amount');
      return;
    }

    partyService.recordPartyPayment({
      party_id: party.id,
      amount: totalSplitAmount,
      type: paymentType,
      payment_mode: validPayments[0]?.payment_mode || 'Cash',
      payment_date: paymentDate,
      payments: validPayments,
      notes: validPayments.map((p) => p.notes).filter(Boolean).join('; ') || undefined,
    });

    onToast('Khata ledger payment recorded & synced successfully!', 'success');
    setShowPaymentEntry(false);
    setSplitRows([{ id: '1', mode: 'Cash', amount: '', notes: '' }]);
    onRefresh();
  };

  const handleUpdateReminder = () => {
    partyService.setPaymentReminder(party.id, reminderDays);
    onToast(`Payment reminder set for ${reminderDays} days`, 'success');
    onRefresh();
  };

  // Toggle selection of a ledger payment row
  const toggleSelectEntry = (id: string) => {
    setSelectedEntryIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Select all or deselect all eligible payment entries
  const eligiblePaymentEntries = useMemo(() => {
    return ledger.filter((l) => l.type === 'PAYMENT_RECEIVED' && l.credit > 0);
  }, [ledger]);

  const toggleSelectAll = () => {
    if (selectedEntryIds.size === eligiblePaymentEntries.length && eligiblePaymentEntries.length > 0) {
      setSelectedEntryIds(new Set());
    } else {
      setSelectedEntryIds(new Set(eligiblePaymentEntries.map((e) => e.id)));
    }
  };

  // Build receipt for an individual entry
  const buildReceiptForEntry = (entry: PartyLedgerEntry): AcknowledgementReceipt => {
    return {
      receipt_number: `REC-${(entry.date || '').replace(/-/g, '')}-${(entry.reference_no || entry.id).slice(-4)}`,
      payment_date: entry.date,
      party_name: party.name,
      party_phone: party.phone,
      party_address: party.address,
      party_gstin: party.gstin,
      payment_mode: entry.payment_mode || 'Cash',
      amount_received: entry.credit,
      remaining_balance: entry.balance,
      notes: entry.notes,
      receipt_type: 'DUE_COLLECTION',
    };
  };

  // Build consolidated receipt for selected entries
  const handleOpenConsolidatedReceipt = () => {
    const selectedList = ledger.filter((l) => selectedEntryIds.has(l.id));
    if (selectedList.length === 0) return;

    const totalAmt = selectedList.reduce((sum, it) => sum + (it.credit || 0), 0);
    const modes = Array.from(new Set(selectedList.map((it) => it.payment_mode || 'Cash'))).join(', ');
    const latestDate = selectedList[selectedList.length - 1]?.date || new Date().toISOString().slice(0, 10);

    const rec: AcknowledgementReceipt = {
      receipt_number: `CON-REC-${Date.now().toString().slice(-6)}`,
      payment_date: latestDate,
      party_name: party.name,
      party_phone: party.phone,
      party_address: party.address,
      party_gstin: party.gstin,
      payment_mode: modes,
      amount_received: totalAmt,
      remaining_balance: party.current_balance,
      is_consolidated: true,
      receipt_type: 'CONSOLIDATED_RECEIPT',
      payments_breakdown: selectedList.map((item) => ({
        id: item.id,
        mode: item.payment_mode || 'Cash',
        amount: item.credit,
        date: item.date,
        reference_no: item.reference_no,
        notes: item.notes,
      })),
    };

    setActiveReceipt(rec);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
          {/* Header */}
          <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                    {party.name}
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                    {party.party_type}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Phone: {party.phone} {party.gstin ? `| GSTIN: ${party.gstin}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowPaymentEntry(!showPaymentEntry)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Record Payment</span>
              </button>
              <button
                onClick={onClose}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Khata Balance Summary Cards */}
          <div className="p-6 bg-slate-50/60 dark:bg-slate-800/20 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-400 block mb-1">Opening Balance</span>
              <span className="text-base font-extrabold text-slate-700 dark:text-slate-300">
                {formatCurrency(party.opening_balance)}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-400 block mb-1 font-bold uppercase text-[10px] tracking-wider">
                {party.party_type === 'Supplier' ? 'Current Supplier Ledger Status' : 'Current Khata Status'}
              </span>
              {Math.abs(party.current_balance) <= 0.01 ? (
                <span className="text-lg font-black text-slate-600 dark:text-slate-400">
                  Settled / ₹0
                </span>
              ) : party.party_type === 'Supplier' ? (
                party.current_balance < -0.01 ? (
                  <div>
                    <span className="text-xl font-black text-amber-600 dark:text-amber-400">
                      {formatCurrency(Math.abs(party.current_balance))} Payment Due / I Owe (দোকানের বাকি)
                    </span>
                    <span className="text-[10px] text-amber-700 dark:text-amber-300 font-semibold block mt-0.5">
                      (Pending payment the shop owes to this supplier)
                    </span>
                  </div>
                ) : (
                  <div>
                    <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(party.current_balance)} Advance Paid
                    </span>
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold block mt-0.5">
                      (Advance credit available with supplier against future inward bills)
                    </span>
                  </div>
                )
              ) : party.current_balance > 0.01 ? (
                <div>
                  <span className="text-xl font-black text-rose-600 dark:text-rose-400">
                    {formatCurrency(party.current_balance)} Due (কাস্টমারের বাকি)
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    (Pending payment customer owes to shop)
                  </span>
                </div>
              ) : (
                <div>
                  <span className="text-xl font-black text-emerald-600 dark:text-emerald-400" style={{ color: '#16a34a' }}>
                    {formatCurrency(Math.abs(party.current_balance))} Advance (জমা)
                  </span>
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold block mt-0.5">
                    (Party advance credit available to adjust on new bills)
                  </span>
                </div>
              )}
            </div>

            {/* Payment Reminder Widget */}
            <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Payment Reminder
                </span>
                {party.reminder_due_date && (
                  <span className="text-[10px] text-amber-700 font-mono">
                    Due: {party.reminder_due_date}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-2">
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={reminderDays}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setReminderDays(Number(e.target.value) || 7)}
                  className="w-16 px-2 py-1 rounded-lg border border-amber-300 dark:border-amber-700 text-center font-bold text-xs bg-white dark:bg-slate-900"
                />
                <span className="text-[11px] text-slate-500">days</span>
                <button
                  type="button"
                  onClick={handleUpdateReminder}
                  className="ml-auto px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] transition cursor-pointer"
                >
                  Set Alert
                </button>
              </div>
            </div>
          </div>

          {/* Quick Payment Entry Form Accordion with Multi-Payment Split & Non-Clipped Button */}
          {showPaymentEntry && (
            <form
              onSubmit={handleRecordPayment}
              className="p-5 bg-emerald-50/60 dark:bg-emerald-950/30 border-b border-emerald-200 dark:border-emerald-800/60 text-xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-emerald-200/60 dark:border-emerald-800/40">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <label className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 uppercase">
                      Type:
                    </label>
                    <select
                      value={paymentType}
                      onChange={(e) => setPaymentType(e.target.value as any)}
                      className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 font-bold text-xs"
                    >
                      {party.party_type === 'Supplier' ? (
                        <>
                          <option value="PAYMENT_GIVEN">Payment Given (Pay Supplier)</option>
                          <option value="PAYMENT_RECEIVED">Payment Received (Refund from Supplier)</option>
                        </>
                      ) : (
                        <>
                          <option value="PAYMENT_RECEIVED">Payment Received (Deposit / Collection)</option>
                          <option value="PAYMENT_GIVEN">Payment Given (Outward / Refund)</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 uppercase">
                      Date:
                    </label>
                    <input
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="px-2 py-1 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 font-medium">Total Settlement:</span>
                  <span className="font-mono font-black text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-100/70 dark:bg-emerald-900/40 px-2.5 py-1 rounded-lg">
                    ₹{formatCurrency(totalSplitAmount)}
                  </span>
                </div>
              </div>

              {/* Split Payment Rows */}
              <div className="space-y-2">
                {splitRows.map((row, idx) => (
                  <div key={row.id} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <div className="w-32 flex-shrink-0">
                      <select
                        value={row.mode}
                        onChange={(e) => handleUpdateSplitRow(row.id, 'mode', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 font-bold text-xs"
                      >
                        <option value="Cash">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="Bank">Bank Transfer</option>
                        <option value="Cheque">Cheque</option>
                      </select>
                    </div>

                    <div className="flex-1 min-w-[110px]">
                      <input
                        type="number"
                        step="any"
                        placeholder="Amount (₹)"
                        value={row.amount}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          handleUpdateSplitRow(
                            row.id,
                            'amount',
                            e.target.value === '' ? '' : Number(e.target.value)
                          )
                        }
                        className="w-full px-3 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 font-mono font-bold text-xs text-emerald-700 dark:text-emerald-300"
                      />
                    </div>

                    <div className="flex-1 min-w-[110px]">
                      <input
                        type="text"
                        placeholder="Remarks / Note..."
                        value={row.notes}
                        onChange={(e) => handleUpdateSplitRow(row.id, 'notes', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 text-xs"
                      />
                    </div>

                    {splitRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSplitRow(row.id)}
                        className="p-1.5 text-rose-500 hover:text-rose-700 rounded-lg cursor-pointer flex-shrink-0"
                        title="Remove mode"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Bottom Control Bar with explicit flex-shrink: 0 on Save button */}
              <div className="flex items-center justify-between pt-2 border-t border-emerald-200/50 dark:border-emerald-800/30">
                <button
                  type="button"
                  onClick={handleAddSplitRow}
                  className="px-3 py-1.5 rounded-lg border border-dashed border-emerald-400 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/60 font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Split Payment Mode</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPaymentEntry(false)}
                    className="px-3.5 py-1.5 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-shrink-0 px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-extrabold text-xs shadow-md transition cursor-pointer"
                  >
                    Save Payment
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Consolidated Receipt Action Bar (visible when multiple entries selected) */}
          {selectedEntryIds.size > 0 && (
            <div className="px-6 py-2.5 bg-indigo-50 dark:bg-indigo-950/60 border-b border-indigo-200 dark:border-indigo-800 flex items-center justify-between animate-in fade-in">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                  {selectedEntryIds.size} Payment{selectedEntryIds.size > 1 ? 's' : ''} Selected
                </span>
                <span className="text-xs font-mono font-black text-indigo-700 dark:text-indigo-300 ml-2">
                  Total: ₹
                  {formatCurrency(
                    ledger
                      .filter((l) => selectedEntryIds.has(l.id))
                      .reduce((sum, it) => sum + (it.credit || 0), 0)
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedEntryIds(new Set())}
                  className="px-2.5 py-1 rounded-lg text-slate-500 hover:text-slate-800 text-[11px] font-semibold cursor-pointer"
                >
                  Deselect All
                </button>
                <button
                  type="button"
                  onClick={handleOpenConsolidatedReceipt}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Consolidated Receipt / PDF</span>
                </button>
              </div>
            </div>
          )}

          {/* Ledger Transaction Book Table */}
          <div className="p-6 overflow-y-auto flex-1">
            {ledger.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                No transactions recorded in Khata yet.
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-3 text-center w-10">
                        {eligiblePaymentEntries.length > 0 && (
                          <input
                            type="checkbox"
                            checked={
                              selectedEntryIds.size === eligiblePaymentEntries.length &&
                              eligiblePaymentEntries.length > 0
                            }
                            onChange={toggleSelectAll}
                            className="rounded text-indigo-600 cursor-pointer"
                            title="Select all payment entries"
                          />
                        )}
                      </th>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3">Type / Mode</th>
                      <th className="py-3 px-3">Ref #</th>
                      <th className="py-3 px-3 text-right">Debit (Owed)</th>
                      <th className="py-3 px-3 text-right">Credit (Paid)</th>
                      <th className="py-3 px-3 text-right">Running Balance</th>
                      <th className="py-3 px-3 text-center w-28">Action / Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {ledger.map((entry) => {
                      const isPayment = entry.type === 'PAYMENT_RECEIVED' && entry.credit > 0;
                      const isBill = entry.type === 'BILL' || Boolean(entry.reference_no);
                      const isSelected = selectedEntryIds.has(entry.id);

                      return (
                        <tr
                          key={entry.id}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                            isSelected ? 'bg-indigo-50/40 dark:bg-indigo-950/30' : ''
                          }`}
                        >
                          <td className="py-3 px-3 text-center">
                            {isPayment && (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectEntry(entry.id)}
                                className="rounded text-indigo-600 cursor-pointer"
                              />
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400">
                            {entry.date}
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-bold text-slate-800 dark:text-slate-200 block">
                              {entry.type.replace('_', ' ')}
                            </span>
                            {entry.payment_mode && (
                              <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold inline-block mr-1">
                                {entry.payment_mode}
                              </span>
                            )}
                            {entry.notes && (
                              <span className="text-[11px] text-slate-400 block">{entry.notes}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-500">
                            {entry.reference_no || '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-rose-600">
                            {entry.debit > 0 ? formatCurrency(entry.debit) : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-emerald-600">
                            {entry.credit > 0 ? formatCurrency(entry.credit) : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-black text-slate-900 dark:text-white">
                            {formatCurrency(entry.balance)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              {isBill && entry.reference_no && onEditInvoice && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const all = salesService.getInvoices();
                                    const match = all.find((inv) => inv.invoice_number === entry.reference_no);
                                    if (match) {
                                      onClose();
                                      onEditInvoice(match);
                                    }
                                  }}
                                  className="p-1.5 rounded-lg text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-slate-800 transition cursor-pointer"
                                  title={`Edit Bill #${entry.reference_no} in Billing Screen`}
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {isPayment && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setActiveReceipt(buildReceiptForEntry(entry))}
                                    className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-slate-800 transition cursor-pointer"
                                    title="View & Print Payment Receipt"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setActiveReceipt(buildReceiptForEntry(entry))}
                                    className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800 transition cursor-pointer"
                                    title="Save as PDF"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Standalone Receipt Modal with 100% Isolated Print & PDF */}
      {activeReceipt && (
        <AcknowledgementReceiptModal
          receipt={activeReceipt}
          settings={settings}
          onClose={() => setActiveReceipt(null)}
          onToast={onToast}
        />
      )}
    </>
  );
};
