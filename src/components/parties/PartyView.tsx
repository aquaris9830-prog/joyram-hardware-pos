import React, { useState, useRef, useEffect } from 'react';
import {
  Users,
  Plus,
  Search,
  BookOpen,
  Clock,
  Phone,
  Trash2,
  Edit2,
  AlertTriangle,
  Building,
  UserCheck,
  Wallet,
  RefreshCw,
  Zap,
  CheckCircle2
} from 'lucide-react';
import { Party, PartyLedgerEntry, Invoice } from '../../types';
import { partyService } from '../../services/partyService';
import { gstinService } from '../../services/gstinService';
import { settingsService } from '../../services/settingsService';
import { formatCurrency } from '../../utils/formatters';
import { PartyLedgerModal } from './PartyLedgerModal';
import { NumericInput } from '../common/NumericInput';
import { dialogService } from '../../services/dialogService';
import { undoService } from '../../services/undoService';

interface PartyViewProps {
  parties: Party[];
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  filterDueOnlyInitial?: boolean;
  onEditInvoice?: (invoice: Invoice) => void;
}

export const PartyView: React.FC<PartyViewProps> = ({
  parties,
  onRefresh,
  onToast,
  filterDueOnlyInitial = false,
  onEditInvoice,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [showDueOnly, setShowDueOnly] = useState<boolean>(filterDueOnlyInitial);

  // Selected party for digital Khata Ledger modal
  const [selectedLedgerParty, setSelectedLedgerParty] = useState<Party | null>(null);
  const [partyLedgerEntries, setPartyLedgerEntries] = useState<PartyLedgerEntry[]>([]);

  // Add / Edit Party Modal state
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<Party | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [partyType, setPartyType] = useState('Customer');
  const [customType, setCustomType] = useState('');
  const [openingBalance, setOpeningBalance] = useState<number | ''>(0);
  const [reminderDays, setReminderDays] = useState<number>(0);
  const [targetDueDate, setTargetDueDate] = useState<string>('');
  const [scheduledPayAmount, setScheduledPayAmount] = useState<number | ''>(0);
  const [notes, setNotes] = useState('');
  const [description, setDescription] = useState('');
  const [openingBalanceType, setOpeningBalanceType] = useState<'DUE' | 'ADVANCE'>('DUE');
  const [isFetchingGstin, setIsFetchingGstin] = useState(false);
  const [gstFetchBadge, setGstFetchBadge] = useState<{
    source: string;
    state?: string;
    stateCode?: string;
    pan?: string;
    status?: string;
    city?: string;
    pincode?: string;
  } | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Supplier quick payment modal
  const [payingSupplier, setPayingSupplier] = useState<Party | null>(null);
  const [supplierPayAmount, setSupplierPayAmount] = useState<number | ''>('');
  const [supplierPayDate, setSupplierPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [supplierPayMode, setSupplierPayMode] = useState('Bank Transfer');
  const [supplierPayNotes, setSupplierPayNotes] = useState('');

  // Manage Categories Modal State
  const [manageCategoriesModalOpen, setManageCategoriesModalOpen] = useState(false);
  const [newCatInput, setNewCatInput] = useState('');
  const [partyCategories, setPartyCategories] = useState<string[]>(() =>
    partyService.getPartyCategories().filter((c) => c !== 'Painter (রং মিস্ত্রি)')
  );

  const refreshCategories = () => {
    const cats = partyService.getPartyCategories().filter((c) => c !== 'Painter (রং মিস্ত্রি)');
    setPartyCategories(cats);
  };

  const handleAddCategory = () => {
    if (!newCatInput.trim()) return;
    try {
      partyService.addPartyCategory(newCatInput.trim());
      setNewCatInput('');
      refreshCategories();
      onToast(`Category "${newCatInput.trim()}" added`, 'success');
    } catch (e: any) {
      dialogService.alert(e.message);
    }
  };

  const handleDeleteCategory = async (catName: string) => {
    const ok = await dialogService.confirm({
      title: 'Delete Category',
      message: `Delete party category "${catName}"? Any parties in this category will be moved to "Customer".`,
      variant: 'danger',
    });
    if (!ok) return;
    try {
      partyService.deletePartyCategory(catName);
      refreshCategories();
      onRefresh();
      onToast(`Category "${catName}" deleted`, 'success');
    } catch (e: any) {
      dialogService.alert(e.message);
    }
  };

  useEffect(() => {
    if (partyModalOpen) {
      setTimeout(() => {
        nameInputRef.current?.focus();
      }, 50);
    }
  }, [partyModalOpen]);

  const openAddParty = () => {
    setEditingParty(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setGstin('');
    setPartyType('Customer');
    setCustomType('');
    setOpeningBalance(0);
    setOpeningBalanceType('DUE');
    setReminderDays(0);
    setTargetDueDate('');
    setScheduledPayAmount(0);
    setNotes('');
    setDescription('');
    setGstFetchBadge(null);
    setPartyModalOpen(true);
  };

  const openEditParty = (p: Party) => {
    setEditingParty(p);
    setName(p.name);
    setPhone(p.phone);
    setEmail(p.email || '');
    setAddress(p.address || '');
    setGstin(p.gstin || '');
    setPartyType(p.party_type);
    if (p.opening_balance < 0) {
      setOpeningBalanceType('ADVANCE');
      setOpeningBalance(Math.abs(p.opening_balance));
    } else {
      setOpeningBalanceType('DUE');
      setOpeningBalance(p.opening_balance);
    }
    setReminderDays(p.payment_reminder_days || 0);
    setTargetDueDate(p.reminder_due_date || '');
    setScheduledPayAmount(p.scheduled_pay_amount || 0);
    setNotes(p.notes || '');
    setDescription(p.description || p.notes || '');
    setGstFetchBadge(null);
    setPartyModalOpen(true);
  };

  const handleFetchPartyGstin = async () => {
    const clean = gstin.trim().toUpperCase();
    if (!clean) {
      onToast('Please enter a 15-character GSTIN number first.', 'error');
      return;
    }
    setIsFetchingGstin(true);
    try {
      const settings = settingsService.getSettings();
      const res = await gstinService.fetchGstinDetails(clean, settings?.gstin_api_key);
      setGstin(clean);
      if (res.success) {
        if (res.name) setName(res.name);
        if (res.address) setAddress(res.address);
        if (res.phone && !phone) setPhone(res.phone);
        setGstFetchBadge({
          source: res.source,
          state: res.state_name,
          stateCode: res.state_code,
          pan: res.pan,
          status: res.status || 'Active',
          city: res.city,
          pincode: res.pincode,
        });
        onToast(res.message || 'GSTIN details auto-populated!', 'success');
      } else if (res.state_name) {
        setGstFetchBadge({
          source: 'state_detected',
          state: res.state_name,
          stateCode: res.state_code,
          pan: res.pan,
          status: res.status || 'Format Valid',
        });
        if (!address && res.state_name) {
          setAddress(`${res.state_name}`);
        }
        onToast(res.message || `State auto-detected: ${res.state_name} (${res.state_code})`, 'error');
      } else {
        onToast(res.message || 'Invalid 15-digit GSTIN format.', 'error');
      }
    } catch (err: any) {
      onToast(err?.message || 'Failed to fetch GSTIN details.', 'error');
    } finally {
      setIsFetchingGstin(false);
    }
  };

  const handleSaveParty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const finalType = partyType === 'CUSTOM' ? (customType.trim() || 'Customer') : partyType;
    const rawBal = Number(openingBalance) || 0;
    const finalOpeningBal = openingBalanceType === 'ADVANCE' ? -Math.abs(rawBal) : Math.abs(rawBal);

    partyService.saveParty({
      id: editingParty?.id,
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      gstin: gstin.trim(),
      party_type: finalType,
      opening_balance: finalOpeningBal,
      payment_reminder_days: Number(reminderDays) || 0,
      reminder_due_date: targetDueDate || undefined,
      scheduled_pay_amount: Number(scheduledPayAmount) || 0,
      notes: description.trim() || notes.trim(),
      description: description.trim(),
    });

    onToast(editingParty ? 'Party details updated' : 'New Party added to Khata', 'success');
    setPartyModalOpen(false);
    onRefresh();
  };

  const handleRecordSupplierPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingSupplier) return;
    const amount = Number(supplierPayAmount);
    if (!amount || amount <= 0) {
      await dialogService.alert('Please enter a valid payment amount');
      return;
    }

    try {
      partyService.recordSupplierPayment({
        supplier_id: payingSupplier.id,
        amount,
        payment_mode: supplierPayMode,
        payment_date: supplierPayDate,
        notes: supplierPayNotes || `Payment to ${payingSupplier.name}`
      });
      onToast(`Payment of ₹${amount.toFixed(2)} recorded to supplier ${payingSupplier.name}!`, 'success');
      setPayingSupplier(null);
      setSupplierPayAmount('');
      setSupplierPayNotes('');
      onRefresh();
    } catch (err: any) {
      onToast('Error: ' + err.message, 'error');
    }
  };

  const openKhataLedger = (party: Party) => {
    setSelectedLedgerParty(party);
    const ledger = partyService.getPartyLedger(party.id);
    setPartyLedgerEntries(ledger);
  };

  // Filtered list
  const filteredParties = parties.filter((p) => {
    if (selectedType !== 'ALL' && p.party_type !== selectedType) return false;
    if (showDueOnly && p.current_balance <= 0) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        (p.address && p.address.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        (p.notes && p.notes.toLowerCase().includes(q)) ||
        (p.gstin && p.gstin.toLowerCase().includes(q))
      );
    }
    return true;
  });

  // Aggregates
  const totalReceivables = parties
    .filter((p) => p.current_balance > 0)
    .reduce((sum, p) => sum + p.current_balance, 0);

  const totalPayables = parties
    .filter((p) => p.current_balance < 0)
    .reduce((sum, p) => sum + Math.abs(p.current_balance), 0);

  const dueReminders = partyService.getDuePaymentReminders();

  return (
    <div className="h-full min-h-0 flex-1 flex flex-col overflow-hidden bg-slate-50/50 dark:bg-slate-950 p-6 space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-sky-600" />
            <span>Parties (Khata / Ledger & CRM)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Digital Ledger Book for Customers, Painters, and Wholesale Dealers with Payment Reminders
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              onRefresh();
              onToast('Parties & ledger refreshed from SQLite', 'success');
            }}
            title="Refresh Parties Ledger"
            className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60 text-slate-600 dark:text-slate-300 transition cursor-pointer shadow-sm"
          >
            <RefreshCw className="w-4 h-4 text-sky-500" />
          </button>

          <button
            onClick={openAddParty}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-md shadow-sky-600/20 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Party</span>
          </button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs text-slate-400 font-medium block mb-1">
            Total Parties / Accounts
          </span>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {parties.length}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 shadow-sm">
          <span className="text-xs text-rose-700 dark:text-rose-400 font-medium block mb-1">
            Net Receivables (You Will Receive)
          </span>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">
            {formatCurrency(totalReceivables)}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 shadow-sm">
          <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium block mb-1">
            Net Payables (You Owe Dealers)
          </span>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {formatCurrency(totalPayables)}
          </div>
        </div>
      </div>

      {/* Due Reminders Notification Bar */}
      {dueReminders.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold">
            <Clock className="w-4 h-4 text-amber-500 animate-pulse" />
            <span>
              {dueReminders.length} Payment Reminders Due Today ({dueReminders.map(p => p.name).join(', ')})
            </span>
          </div>
          <button
            onClick={() => setShowDueOnly(!showDueOnly)}
            className="px-3 py-1 rounded-xl bg-amber-600 text-white font-bold text-[11px] hover:bg-amber-700 transition cursor-pointer"
          >
            {showDueOnly ? 'Show All Parties' : 'Filter Due Parties'}
          </button>
        </div>
      )}

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold flex-wrap gap-1">
            <button
              onClick={() => setSelectedType('ALL')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                selectedType === 'ALL'
                  ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All Parties
            </button>
            {partyCategories.map((type) => (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  selectedType === type
                    ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {type}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setManageCategoriesModalOpen(true)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold transition cursor-pointer shadow-xs"
            title="Manage Party Categories (+ / 🗑️)"
          >
            Manage Categories (+ / 🗑️)
          </button>
        </div>

        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search party by name, phone, GSTIN, description, notes..."
            className="w-full pl-9 pr-4 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Parties Table */}
      <div className="flex-1 overflow-y-auto scrollbar-thin rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        {filteredParties.length === 0 ? (
          <div className="p-16 text-center text-slate-400">No parties found.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredParties.map((p) => (
              <div
                key={p.id}
                className="p-4 flex items-center justify-between hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-50 to-indigo-100 dark:from-sky-950 dark:to-slate-800 flex items-center justify-center font-bold text-sky-600 dark:text-sky-400 text-sm">
                    {p.name.charAt(0)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {p.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                        {p.party_type}
                      </span>
                      {p.reminder_due_date && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-400 text-[10px] font-mono">
                          Due: {p.reminder_due_date}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                      <span>Phone: {p.phone || '—'}</span>
                      {p.gstin && <span>• GSTIN: {p.gstin}</span>}
                    </p>
                    {(p.description || p.notes) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-md truncate italic">
                        {p.description || p.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {/* Balance / Advance Status */}
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 block mb-0.5 font-bold uppercase tracking-wider">
                      {p.party_type === 'Supplier'
                        ? (p.current_balance < -0.01 ? 'Shop Owes Supplier (দোকানের দেনা)' : 'Supplier Advance')
                        : 'Khata Balance'}
                    </span>
                    {Math.abs(p.current_balance) <= 0.01 ? (
                      <span className="inline-block px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold">
                        Settled / ₹0
                      </span>
                    ) : p.party_type === 'Supplier' ? (
                      p.current_balance < -0.01 ? (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-black shadow-xs"
                          title="Payment Due / I Owe (আমি দেবো / দোকানের বাকি)"
                        >
                          {formatCurrency(Math.abs(p.current_balance))} Payment Due / I Owe (দোকানের বাকি)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 text-xs font-black">
                          {formatCurrency(p.current_balance)} Advance Paid
                        </span>
                      )
                    ) : p.current_balance > 0.01 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-black">
                        {formatCurrency(p.current_balance)} Due (কাস্টমারের বাকি)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 text-xs font-black shadow-xs" style={{ color: '#16a34a' }}>
                        {formatCurrency(Math.abs(p.current_balance))} Customer Advance (জমা)
                      </span>
                    )}
                    {p.party_type === 'Supplier' && p.scheduled_pay_amount && p.scheduled_pay_amount > 0 && (
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold block mt-0.5">
                        Scheduled: {formatCurrency(p.scheduled_pay_amount)}
                      </span>
                    )}
                  </div>

                  {/* Supplier Pay Button */}
                  {p.party_type === 'Supplier' && p.current_balance < 0 && (
                    <button
                      onClick={() => {
                        setPayingSupplier(p);
                        setSupplierPayAmount(Math.abs(p.current_balance));
                        setSupplierPayDate(new Date().toISOString().slice(0, 10));
                        setSupplierPayNotes('');
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer shadow-sm"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      <span>Pay Supplier</span>
                    </button>
                  )}

                  {/* Open Digital Khata Button */}
                  <button
                    onClick={() => openKhataLedger(p)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 text-sky-700 dark:text-sky-300 text-xs font-bold transition cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Digital Khata</span>
                  </button>

                  {/* Edit / Delete */}
                  <button
                    onClick={() => openEditParty(p)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={async () => {
                      const confirmed = await dialogService.confirm({
                        title: 'Delete Party & Khata',
                        message: `Delete party "${p.name}" and all linked ledger history?`,
                        variant: 'danger',
                        confirmLabel: 'Delete Party',
                      });
                      if (!confirmed) return;

                      const snapshot = partyService.getPartySnapshot(p.id);
                      partyService.deleteParty(p.id);
                      if (snapshot) {
                        undoService.push({
                          type: 'DELETE_PARTY',
                          description: `Deleted party "${p.name}"`,
                          undo: () => {
                            partyService.restoreParty(snapshot);
                            onRefresh();
                          },
                        });
                      }
                      onRefresh();
                      onToast(`Party "${p.name}" deleted. (Press Ctrl+Z to undo)`, 'success');
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg cursor-pointer"
                    title="Delete Party"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Party Modal */}
      {partyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md p-6 space-y-4">
            <h4 className="font-bold text-base text-slate-900 dark:text-white">
              {editingParty ? 'Edit Party Profile' : 'Add New Party / Account'}
            </h4>
            <form onSubmit={handleSaveParty} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Party / Company Name *
                </label>
                <input
                  ref={nameInputRef}
                  type="text"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Master Painter Vikram, Asian Hardware"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-600 dark:text-slate-400 text-xs">
                    Party Category
                  </label>
                  <button
                    type="button"
                    onClick={() => setManageCategoriesModalOpen(true)}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Manage Categories (+ / 🗑️)
                  </button>
                </div>
                <select
                  value={partyType}
                  onChange={(e) => setPartyType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {partyCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value="CUSTOM">+ Add Custom Category...</option>
                </select>
                {partyType === 'CUSTOM' && (
                  <input
                    type="text"
                    value={customType}
                    onChange={(e) => setCustomType(e.target.value)}
                    placeholder="Enter custom category name..."
                    className="w-full px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 mt-1"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-400">
                      GSTIN (15 Digits)
                    </label>
                    <span className="text-[10px] text-slate-400">Auto-Fill Details</span>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={gstin}
                      maxLength={15}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setGstin(val);
                        if (val.length < 15) setGstFetchBadge(null);
                      }}
                      placeholder="e.g. 19AAACA6436E1ZC"
                      className="w-full pl-3 pr-20 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono uppercase text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleFetchPartyGstin}
                      disabled={isFetchingGstin || !gstin.trim()}
                      title="Verify GSTIN & auto-fill Legal Name, Address & State"
                      className="absolute right-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-[11px] shadow-xs flex items-center gap-1 cursor-pointer transition-all"
                    >
                      {isFetchingGstin ? (
                        <>
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          <span>...</span>
                        </>
                      ) : (
                        <>
                          <Zap className="w-3 h-3" />
                          <span>FETCH</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {gstFetchBadge && (
                <div
                  className={`p-2.5 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                    gstFetchBadge.source === 'online' || gstFetchBadge.source === 'local'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="font-bold">
                      {gstFetchBadge.state} ({gstFetchBadge.stateCode})
                    </span>
                    {gstFetchBadge.pan && (
                      <span className="font-mono bg-white/70 dark:bg-slate-800/70 px-1.5 py-0.5 rounded text-[10px]">
                        PAN: {gstFetchBadge.pan}
                      </span>
                    )}
                    {gstFetchBadge.status && (
                      <span className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800/70 font-bold text-[10px]">
                        Status: {gstFetchBadge.status}
                      </span>
                    )}
                    {(gstFetchBadge.city || gstFetchBadge.pincode) && (
                      <span className="text-[10px] opacity-85">
                        {[gstFetchBadge.city, gstFetchBadge.pincode].filter(Boolean).join(' - ')}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Upgraded Opening Balance Direction Selector & Clearable Numeric Input */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="font-bold text-xs text-slate-700 dark:text-slate-300">
                    Opening Balance Direction:
                  </label>
                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900 text-xs">
                    <button
                      type="button"
                      onClick={() => setOpeningBalanceType('DUE')}
                      className={`px-2.5 py-1 rounded-md font-bold transition flex items-center gap-1 cursor-pointer ${
                        openingBalanceType === 'DUE'
                          ? 'bg-rose-500 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>🔴 Party Owes Me (Due)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpeningBalanceType('ADVANCE')}
                      className={`px-2.5 py-1 rounded-md font-bold transition flex items-center gap-1 cursor-pointer ${
                        openingBalanceType === 'ADVANCE'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>🟢 Party Paid Advance (Extra)</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                      Opening Amount (₹)
                    </label>
                    <NumericInput
                      value={openingBalance}
                      fallbackOnBlur={0}
                      onChange={(val) => {
                        if (typeof val === 'string' && val.includes('-')) {
                          setOpeningBalanceType('DUE');
                          const clean = val.replace('-', '');
                          setOpeningBalance(clean === '' ? '' : Number(clean) || 0);
                        } else {
                          setOpeningBalance(val);
                        }
                      }}
                      placeholder="0.00"
                      className={`w-full px-3 py-2 rounded-xl border text-sm font-extrabold focus:ring-2 focus:ring-indigo-500 ${
                        openingBalanceType === 'DUE'
                          ? 'border-rose-300 dark:border-rose-900/60 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400'
                          : 'border-emerald-300 dark:border-emerald-900/60 bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                      Payment Reminder (Days)
                    </label>
                    <NumericInput
                      value={reminderDays}
                      fallbackOnBlur={0}
                      min={0}
                      onChange={(val) => setReminderDays(val === '' ? 0 : Number(val))}
                      placeholder="e.g. 15"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold"
                    />
                  </div>
                </div>

                <p className="text-[11px] font-bold">
                  {openingBalanceType === 'DUE' ? (
                    <span className="text-rose-600 dark:text-rose-400">
                      🔴 Party owes ₹{Number(openingBalance) || 0} to the shop (Receivable Due)
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      🟢 Party has deposited ₹{Number(openingBalance) || 0} advance with shop (Advance Credit / Extra)
                    </span>
                  )}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    {partyType === 'Supplier' ? 'Payment Due Date (Target)' : 'Target Due Date'}
                  </label>
                  <input
                    type="date"
                    value={targetDueDate}
                    onChange={(e) => setTargetDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Scheduled Amount (₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={scheduledPayAmount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setScheduledPayAmount(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Address..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-600 dark:text-slate-400 block">
                    Description & Keywords (Searchable)
                  </label>
                  <span className="text-[10px] text-slate-400">Custom notes, site info, painter remarks</span>
                </div>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Add custom notes, site details, painter remarks, or searchable keywords..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPartyModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold shadow-md"
                >
                  Save Party
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Digital Khata Ledger Modal */}
      {selectedLedgerParty && (
        <PartyLedgerModal
          party={selectedLedgerParty}
          ledger={partyLedgerEntries}
          onClose={() => setSelectedLedgerParty(null)}
          onEditInvoice={onEditInvoice}
          onRefresh={() => {
            onRefresh();
            const updated = partyService.getPartyById(selectedLedgerParty.id);
            if (updated) setSelectedLedgerParty(updated);
            setPartyLedgerEntries(partyService.getPartyLedger(selectedLedgerParty.id));
          }}
          onToast={onToast}
        />
      )}

      {/* Pay Supplier Modal */}
      {payingSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl max-w-md w-full space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  Pay Supplier
                </h3>
                <span className="text-xs text-slate-500">{payingSupplier.name}</span>
              </div>
              <button
                onClick={() => setPayingSupplier(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs space-y-1">
              <div className="flex justify-between font-bold text-amber-800 dark:text-amber-300">
                <span>Current Pending Due We Owe:</span>
                <span className="text-base font-black text-rose-600 dark:text-rose-400">
                  {formatCurrency(Math.abs(payingSupplier.current_balance))}
                </span>
              </div>
              {payingSupplier.reminder_due_date && (
                <div className="flex justify-between text-slate-600 dark:text-slate-400 pt-1">
                  <span>Target Due Date:</span>
                  <span className="font-mono font-bold">{payingSupplier.reminder_due_date}</span>
                </div>
              )}
            </div>

            <form onSubmit={handleRecordSupplierPaymentSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Amount (₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  autoFocus
                  value={supplierPayAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setSupplierPayAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20 font-black text-base text-emerald-700 dark:text-emerald-300"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Date *
                </label>
                <input
                  type="date"
                  value={supplierPayDate}
                  onChange={(e) => setSupplierPayDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Mode
                </label>
                <select
                  value={supplierPayMode}
                  onChange={(e) => setSupplierPayMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                >
                  <option value="Bank Transfer">Bank Transfer / NEFT / RTGS</option>
                  <option value="UPI">UPI / GPay / PhonePe</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Reference / Remarks
                </label>
                <input
                  type="text"
                  value={supplierPayNotes}
                  onChange={(e) => setSupplierPayNotes(e.target.value)}
                  placeholder="e.g. UTR # or Cheque No..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingSupplier(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md cursor-pointer"
                >
                  Confirm Supplier Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Party Categories Modal */}
      {manageCategoriesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl w-full max-w-md space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-500" />
                <span>Manage Party Categories</span>
              </h4>
              <button
                type="button"
                onClick={() => setManageCategoriesModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Add New Category Input */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCatInput}
                onChange={(e) => setNewCatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCategory();
                  }
                }}
                placeholder="New category name (e.g. Contractor)..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
              />
              <button
                type="button"
                onClick={handleAddCategory}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>

            {/* Category List with Delete */}
            <div className="space-y-1.5 max-h-60 overflow-y-auto scrollbar-thin divide-y divide-slate-100 dark:divide-slate-800">
              {partyCategories.map((cat) => (
                <div
                  key={cat}
                  className="pt-2 pb-2 flex items-center justify-between px-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl"
                >
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {cat}
                  </span>
                  {cat !== 'Customer' ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat)}
                      title={`Delete category "${cat}"`}
                      className="p-1 text-slate-400 hover:text-rose-500 transition cursor-pointer rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-400 font-mono">Default</span>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setManageCategoriesModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
