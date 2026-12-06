import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ShoppingBag,
  Plus,
  Trash2,
  Building,
  Calendar,
  Layers,
  Check,
  Search,
  X,
  ChevronRight,
  ChevronLeft,
  Receipt,
  RotateCcw,
  Tag,
  CreditCard,
  Percent,
  AlertCircle
} from 'lucide-react';
import { Category, Location, Party, Product, ProductVariant, PurchaseItem, Unit } from '../../types';
import { purchaseService } from '../../services/purchaseService';
import { partyService } from '../../services/partyService';
import { inventoryService } from '../../services/inventoryService';
import { formatCurrency } from '../../utils/formatters';
import { NumericInput } from '../common/NumericInput';
import { ProductModal } from '../inventory/ProductModal';
import { dialogService } from '../../services/dialogService';

interface PurchaseEntryProps {
  products: Product[];
  locations: Location[];
  parties: Party[];
  categories?: Category[];
  units?: Unit[];
  editingPurchaseId?: string | null;
  onClearEditingPurchase?: () => void;
  onComplete: () => void;
  onCancel: () => void;
  onRefresh?: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export const PurchaseEntry: React.FC<PurchaseEntryProps> = ({
  products,
  locations,
  parties,
  categories = [],
  units = [],
  editingPurchaseId,
  onClearEditingPurchase,
  onComplete,
  onCancel,
  onRefresh,
  onToast,
}) => {
  // Parties list synced from partyService
  const [partiesList, setPartiesList] = useState<Party[]>(() => {
    const fresh = partyService.getParties();
    return fresh.length > 0 ? fresh : parties;
  });

  // Top Bar Primary Header Fields
  const [billNo, setBillNo] = useState(`PUR-${Date.now().toString().slice(-4)}`);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [supplierId, setSupplierId] = useState(parties[0]?.id || '');
  const [paymentMode, setPaymentMode] = useState<'Bank' | 'UPI' | 'Cash' | 'Cheque' | 'Credit / Due (Khata)'>('Bank');
  const [notes, setNotes] = useState('');
  const [purchaseMode, setPurchaseMode] = useState<'GST' | 'NON_GST'>('GST');

  // Right-Side Summary Sidebar Toggle State
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Financial Inputs in Summary Sidebar
  const [manualGstInput, setManualGstInput] = useState<number | ''>('');
  const [discountInput, setDiscountInput] = useState<number | ''>('');
  const [extraChargesInput, setExtraChargesInput] = useState<number | ''>('');
  const [amountPaidInput, setAmountPaidInput] = useState<number | ''>('');
  const [dueDate, setDueDate] = useState<string>('');

  // Inline "+ Add New Product to Inventory" Modal State
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [addProductInitialName, setAddProductInitialName] = useState('');
  const [activeAddProductRowIdx, setActiveAddProductRowIdx] = useState<number | null>(null);

  // Inline "+ New Supplier / Party" Modal State
  const [inlineSupplierOpen, setInlineSupplierOpen] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');
  const [newSupplierGstin, setNewSupplierGstin] = useState('');
  const [newSupplierAddress, setNewSupplierAddress] = useState('');
  const [newSupplierType, setNewSupplierType] = useState('Supplier');
  const [newSupplierOpeningBal, setNewSupplierOpeningBal] = useState<number | ''>(0);

  // Sync parties list when parties prop updates
  useEffect(() => {
    const fresh = partyService.getParties();
    setPartiesList(fresh.length > 0 ? fresh : parties);
  }, [parties]);

  // Load existing purchase for in-place editing if editingPurchaseId is passed
  useEffect(() => {
    if (editingPurchaseId) {
      const existing = purchaseService.getPurchases().find((p) => p.id === editingPurchaseId);
      if (existing) {
        setBillNo(existing.bill_no);
        setDate(existing.date);
        setSupplierId(existing.supplier_id);
        setPaymentMode((existing.payment_mode as any) || 'Bank');
        setNotes(existing.notes || '');
        setPurchaseMode((existing.purchase_mode as any) || 'GST');
        setManualGstInput(existing.total_gst_input !== undefined && existing.total_gst_input !== null ? existing.total_gst_input : '');
        setDiscountInput(existing.discount || '');
        setExtraChargesInput(existing.extra_charges || '');
        setAmountPaidInput(existing.amount_paid !== undefined && existing.amount_paid !== null ? existing.amount_paid : '');
        setDueDate(existing.due_date || '');
        if (existing.items && existing.items.length > 0) {
          setItems(existing.items.map((it) => ({ ...it })));
        }
      }
    }
  }, [editingPurchaseId]);

  // Initial Item Row Generator
  const createEmptyRow = (): PurchaseItem => {
    const defaultLoc = locations[0] || { id: 'loc_shop', name: 'Shop' };
    return {
      id: 'pur_row_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      product_id: '',
      variant_id: '',
      product_name: '',
      category_name: '',
      hsn_code: '',
      pack_size: '',
      location_id: defaultLoc.id,
      location_name: defaultLoc.name,
      unit: 'Carton',
      quantity: 1,
      base_quantity: 1,
      rate: 0,
      selling_rate: 0,
      gst_rate: 18,
      gst_amount: 0,
      total: 0,
    };
  };

  // Line items state
  const [items, setItems] = useState<PurchaseItem[]>([createEmptyRow()]);

  // Live item autocomplete dropdown state
  const [activeSearchIdx, setActiveSearchIdx] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showItemDropdown, setShowItemDropdown] = useState<boolean>(false);
  const [highlightedSearchIndex, setHighlightedSearchIndex] = useState<number>(0);
  const searchDropdownRef = useRef<HTMLDivElement>(null);

  // Input refs for Enter/Tab sequential keyboard navigation
  const inputRefs = useRef<Record<string, any>>({});

  const focusField = (rowIndex: number, field: string) => {
    setTimeout(() => {
      const el = inputRefs.current[`${rowIndex}_${field}`];
      if (el) {
        el.focus();
        if (el.select) el.select();
      }
    }, 40);
  };

  // Selected supplier object
  const selectedSupplier = partiesList.find((p) => p.id === supplierId);

  // Financial calculations
  const calculatedTaxable = items.reduce((sum, it) => sum + (it.quantity * it.rate), 0);
  const autoCalculatedGst = purchaseMode === 'NON_GST'
    ? 0
    : items.reduce((sum, it) => {
        return sum + (it.quantity * it.rate * (it.gst_rate || 18)) / 100;
      }, 0);

  const finalGstInput = purchaseMode === 'NON_GST'
    ? 0
    : (manualGstInput === '' ? autoCalculatedGst : Number(manualGstInput));
  const discountVal = Number(discountInput) || 0;
  const extraChargesVal = Number(extraChargesInput) || 0;

  const rawGrandTotal = Math.max(0, calculatedTaxable + finalGstInput - discountVal + extraChargesVal);
  const roundedGrandTotal = Math.round(rawGrandTotal);
  const roundOff = roundedGrandTotal - rawGrandTotal;

  const finalPaid = amountPaidInput === ''
    ? (paymentMode === 'Credit / Due (Khata)' ? 0 : roundedGrandTotal)
    : Number(amountPaidInput);
  const balanceDue = Math.max(0, roundedGrandTotal - finalPaid);

  // Filter products by search query
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 30);
    return products.filter((p) => {
      const matchName = p.name.toLowerCase().includes(q);
      const matchCat = (p.category_name || '').toLowerCase().includes(q);
      const matchHsn = (p.hsn_code || '').toLowerCase().includes(q);
      const matchVar = p.variants.some(
        (v) => v.pack_size.toLowerCase().includes(q) || (v.sku_barcode && v.sku_barcode.toLowerCase().includes(q))
      );
      return matchName || matchCat || matchHsn || matchVar;
    }).slice(0, 35);
  }, [products, searchQuery]);

  // Handle product selection from autocomplete
  const handleSelectSearchResult = (idx: number, prod: Product, chosenVariant?: ProductVariant) => {
    const variant = chosenVariant || prod.variants[0];
    const loc = locations[0] || { id: 'loc_shop', name: 'Shop' };

    setItems((prev) => {
      const next = [...prev];
      const curItem = next[idx] || createEmptyRow();
      const qty = (curItem && Number(curItem.quantity) > 0) ? Number(curItem.quantity) : 1;
      const rate = variant ? variant.purchase_price : 0;
      const sellingRate = variant ? (variant.retail_price || 0) : 0;
      const gstRate = prod.gst_rate || 18;
      const total = qty * rate;
      const gstAmount = (total * gstRate) / 100;

      next[idx] = {
        ...next[idx],
        product_id: prod.id,
        variant_id: variant ? variant.id : '',
        product_name: prod.name,
        category_name: prod.category_name || '',
        hsn_code: prod.hsn_code || '',
        pack_size: variant ? variant.pack_size : '',
        unit: variant?.secondary_unit || 'Carton',
        rate: rate,
        selling_rate: sellingRate,
        gst_rate: gstRate,
        gst_amount: gstAmount,
        total: total,
        location_id: loc.id,
        location_name: loc.name,
      };
      return next;
    });

    setShowItemDropdown(false);
    setActiveSearchIdx(null);
    setSearchQuery('');

    // Smoothly focus next field in row (Pack / Unit or Qty)
    focusField(idx, 'qty');
  };

  // Handle changing variant pack size & unit choice within row
  const handleVariantChange = (idx: number, variantId: string, unitType?: 'carton' | 'loose') => {
    const prod = products.find((p) => p.id === items[idx].product_id);
    const variant = prod?.variants.find((v) => v.id === variantId);
    if (!variant) return;

    setItems((prev) => {
      const next = [...prev];
      const qty = next[idx].quantity;
      const rate = variant.purchase_price;
      const sellingRate = variant.retail_price || 0;
      const gstRate = purchaseMode === 'NON_GST' ? 0 : (items[idx].gst_rate || prod?.gst_rate || 18);
      const total = qty * rate;
      const gstAmount = (total * gstRate) / 100;

      let chosenUnit = variant.secondary_unit || 'Carton';
      if (unitType === 'loose' || variant.has_secondary_unit === false || (variant.conversion_factor || 1) <= 1) {
        chosenUnit = variant.base_unit || 'Pieces';
      }

      next[idx] = {
        ...next[idx],
        variant_id: variant.id,
        pack_size: variant.pack_size,
        unit: chosenUnit,
        rate: rate,
        selling_rate: sellingRate,
        total: total,
        gst_rate: gstRate,
        gst_amount: gstAmount,
      };
      return next;
    });
  };

  // Update item field
  const updateItem = (idx: number, field: keyof PurchaseItem, val: any) => {
    setItems((prev) => {
      const next = [...prev];
      const item = { ...next[idx], [field]: val };

      if (field === 'location_id') {
        const loc = locations.find((l) => l.id === val);
        item.location_name = loc ? loc.name : '';
      }

      const total = item.quantity * item.rate;
      const gstAmount = (total * (item.gst_rate || 18)) / 100;
      item.total = total;
      item.gst_amount = gstAmount;

      next[idx] = item;
      return next;
    });
  };

  // Add line item row
  const addItemRow = () => {
    const newIdx = items.length;
    setItems((prev) => [...prev, createEmptyRow()]);
    focusField(newIdx, 'name');
  };

  // Remove line item row
  const removeItemRow = (idx: number) => {
    if (items.length <= 1) {
      setItems([createEmptyRow()]);
      focusField(0, 'name');
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Clear bill
  const handleClearBill = async () => {
    const hasData = items.some((it) => it.product_name || it.rate > 0);
    if (hasData) {
      const confirmed = await dialogService.confirm({
        title: 'Clear Purchase Bill?',
        message: 'Are you sure you want to clear all entered items and start a new purchase bill?',
        confirmLabel: 'Yes, Clear All',
        variant: 'warning',
      });
      if (!confirmed) return;
    }
    setItems([createEmptyRow()]);
    setBillNo(`PUR-${Date.now().toString().slice(-4)}`);
    setManualGstInput('');
    setDiscountInput('');
    setExtraChargesInput('');
    setAmountPaidInput('');
    setNotes('');
    focusField(0, 'name');
  };

  // Open inline Add Product Modal
  const handleOpenProductModal = (typedName: string, rowIndex: number) => {
    setAddProductInitialName(typedName.trim());
    setActiveAddProductRowIdx(rowIndex);
    setShowAddProductModal(true);
    setShowItemDropdown(false);
  };

  // Save new product from modal into SQLite & insert into active purchase row
  const handleSaveNewProduct = (productData: any) => {
    try {
      const saved = inventoryService.saveProduct(productData);
      if (onRefresh) onRefresh();

      if (activeAddProductRowIdx !== null && saved.variants && saved.variants.length > 0) {
        handleSelectSearchResult(activeAddProductRowIdx, saved, saved.variants[0]);
      }
      setShowAddProductModal(false);
      setAddProductInitialName('');
      setActiveAddProductRowIdx(null);
      onToast(`Product "${saved.name}" saved to inventory and added to purchase!`, 'success');
    } catch (e: any) {
      onToast(`Failed to save product: ${e.message}`, 'error');
    }
  };

  // Save inline supplier modal
  const handleSaveInlineSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupplierName.trim()) return;

    const newParty = partyService.saveParty({
      name: newSupplierName.trim(),
      phone: newSupplierPhone.trim(),
      gstin: newSupplierGstin.trim(),
      address: newSupplierAddress.trim(),
      party_type: newSupplierType || 'Supplier',
      opening_balance: Number(newSupplierOpeningBal) || 0,
    });

    const refreshed = partyService.getParties();
    setPartiesList(refreshed);
    setSupplierId(newParty.id);
    if (onRefresh) onRefresh();

    setInlineSupplierOpen(false);
    setNewSupplierName('');
    setNewSupplierPhone('');
    setNewSupplierGstin('');
    setNewSupplierAddress('');
    setNewSupplierType('Supplier');
    setNewSupplierOpeningBal(0);
    onToast(`Supplier "${newParty.name}" added and selected for this purchase!`, 'success');
  };

  // Save purchase bill
  const handleSavePurchase = async () => {
    if (!billNo.trim()) {
      await dialogService.alert('Please enter a purchase bill or invoice number');
      return;
    }
    if (!supplierId) {
      await dialogService.alert('Please select or add a supplier');
      return;
    }
    const validItems = items.filter((it) => it.product_name && it.product_name.trim() !== '');
    if (validItems.length === 0) {
      await dialogService.alert('Please add at least one line item with a product name');
      return;
    }

    try {
      const purchasePayload = {
        bill_no: billNo.trim(),
        date,
        supplier_id: supplierId,
        supplier_name: selectedSupplier ? selectedSupplier.name : 'Unknown Supplier',
        supplier_gstin: selectedSupplier?.gstin || '',
        total_taxable: calculatedTaxable,
        total_gst_input: finalGstInput,
        discount: discountVal,
        extra_charges: extraChargesVal,
        round_off: roundOff,
        grand_total: roundedGrandTotal,
        amount_paid: finalPaid,
        balance_due: balanceDue,
        payment_status: (balanceDue <= 0.01 ? 'PAID' : (finalPaid > 0 ? 'PARTIAL' : 'UNPAID')) as any,
        due_date: dueDate || undefined,
        scheduled_pay_amount: balanceDue,
        payment_mode: paymentMode,
        purchase_mode: purchaseMode,
        notes,
        items: validItems,
      };

      if (editingPurchaseId) {
        purchaseService.updatePurchase(editingPurchaseId, purchasePayload);
        onToast(`Purchase Bill #${billNo} updated in-place! Stock & supplier ledger adjusted.`, 'success');
      } else {
        purchaseService.createPurchase(purchasePayload);
        onToast('Purchase bill saved! Stock, costs & supplier ledger auto-updated.', 'success');
      }

      onComplete();
    } catch (err: any) {
      onToast('Error saving purchase: ' + err.message, 'error');
    }
  };

  // Global Keyboard Shortcuts (Sale & Billing style: Ctrl+Q, Ctrl+I, Ctrl+S, Ctrl+B)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showAddProductModal || inlineSupplierOpen) {
        if (e.key === 'Escape') {
          setShowAddProductModal(false);
          setInlineSupplierOpen(false);
        }
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        addItemRow();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        const activeIdx = activeSearchIdx !== null ? activeSearchIdx : items.length - 1;
        handleOpenProductModal(searchQuery || '', activeIdx);
      } else if ((e.altKey && e.key.toLowerCase() === 'p') || (e.ctrlKey && e.key.toLowerCase() === 'u')) {
        e.preventDefault();
        setInlineSupplierOpen(true);
      } else if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSavePurchase();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setIsSidebarOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setShowItemDropdown(false);
        setActiveSearchIdx(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [items, showAddProductModal, inlineSupplierOpen, activeSearchIdx, searchQuery, billNo, supplierId, roundedGrandTotal, finalPaid]);

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-slate-100/70 dark:bg-slate-950">
      {/* Maximized Center Workspace: Compact Top Header Bar + Full-Viewport Purchased Products Grid */}
      <div className="flex-1 min-w-0 h-full flex flex-col p-2.5 sm:p-3 gap-2 overflow-hidden">
        
        {/* COMPACT TOP HEADER BAR (Single Horizontal Row) */}
        <div className="bg-white dark:bg-slate-900 p-2.5 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5 leading-tight">
                <span>Purchase Invoice</span>
                {editingPurchaseId ? (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 text-[9px] uppercase font-black tracking-wider border border-amber-300 dark:border-amber-700">
                    🔒 IN-PLACE EDIT
                  </span>
                ) : (
                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[9px] uppercase font-bold tracking-wider">
                    {purchaseMode === 'GST' ? 'ITC Enabled' : 'Non-GST'}
                  </span>
                )}
              </h3>
              <p className="text-[10px] text-slate-400">Stock inward & cost sync</p>
            </div>
          </div>

          {/* Mode Switcher: GST Tax Invoice vs. Without GST */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setPurchaseMode('GST')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                purchaseMode === 'GST'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              1. GST Purchase (ITC)
            </button>
            <button
              type="button"
              onClick={() => setPurchaseMode('NON_GST')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                purchaseMode === 'NON_GST'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              2. Without GST (Non-GST)
            </button>
          </div>

          {/* Core Invoice Inputs Strip */}
          <div className="flex flex-wrap items-center gap-2 text-xs flex-1 min-w-0">
            {/* 1. Supplier Bill / Invoice No. */}
            <div className="flex items-center gap-1 min-w-[130px]">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider shrink-0">
                Bill #:
              </label>
              <input
                type="text"
                value={billNo}
                disabled={Boolean(editingPurchaseId)}
                onChange={(e) => setBillNo(e.target.value)}
                placeholder="e.g. INV-2026"
                className={`w-full px-2 py-1 rounded-lg border text-xs font-bold ${
                  editingPurchaseId
                    ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white'
                }`}
              />
            </div>

            {/* 2. Purchase Date */}
            <div className="flex items-center gap-1 min-w-[130px]">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider shrink-0">
                Date:
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-xs"
              />
            </div>

            {/* 3. Supplier / Party Selector with Quick Add */}
            <div className="flex items-center gap-1 flex-1 min-w-[200px]">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider shrink-0">
                Supplier:
              </label>
              <select
                value={supplierId}
                onChange={(e) => {
                  if (e.target.value === '__add_new__') {
                    setInlineSupplierOpen(true);
                  } else {
                    setSupplierId(e.target.value);
                  }
                }}
                className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-xs truncate"
              >
                <option value="">-- Select Supplier / Party --</option>
                <option value="__add_new__" className="text-indigo-600 font-bold">
                  + Add New Supplier...
                </option>
                {partiesList.map((p) => {
                  const isAdvance = p.current_balance < -0.01;
                  const isDue = p.current_balance > 0.01;
                  const balTag = isAdvance
                    ? ` • [₹${Math.abs(p.current_balance)} Advance]`
                    : isDue
                    ? ` • [₹${p.current_balance} Due]`
                    : '';
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.party_type}){balTag}
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                onClick={() => setInlineSupplierOpen(true)}
                title="Add New Supplier (Alt+P / Ctrl+U)"
                className="p-1 px-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold hover:bg-indigo-100 transition shrink-0 cursor-pointer"
              >
                + Party
              </button>
            </div>

            {/* 4. Payment Mode */}
            <div className="flex items-center gap-1 min-w-[130px]">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider shrink-0">
                Mode:
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as any)}
                className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-xs"
              >
                <option value="Bank">Bank / NEFT / RTGS</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
                <option value="Credit / Due (Khata)">Credit / Due (Khata)</option>
              </select>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleClearBill}
              title="Clear Bill"
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold transition cursor-pointer flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold transition cursor-pointer"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleSavePurchase}
              title="Save Purchase Invoice (Ctrl+S)"
              className="px-3.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save (Ctrl+S)</span>
            </button>
          </div>
        </div>

        {/* FULL-SCREEN PURCHASED PRODUCTS & PACK SIZE GRID */}
        <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {/* Table Toolbar */}
          <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Layers className="w-3.5 h-3.5" />
              </div>
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100">
                  Purchased Products & Pack Size
                </h4>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                  {items.length} {items.length === 1 ? 'row' : 'rows'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenProductModal('', activeSearchIdx !== null ? activeSearchIdx : items.length - 1)}
                title="Add New Inventory Item (Ctrl+I)"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 font-semibold text-xs shadow-2xs transition cursor-pointer"
              >
                <Plus className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>+ New Item (Ctrl+I)</span>
              </button>
              <button
                type="button"
                onClick={addItemRow}
                title="Add Purchase Row (Ctrl+Q)"
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-2xs transition cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Row (Ctrl+Q)</span>
              </button>
            </div>
          </div>

          {/* Spacious Full-Height Line Items Table */}
          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin overflow-x-auto w-full relative">
            <table className="w-full text-left text-xs min-w-[950px] border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700 select-none">
                <tr>
                  <th className="py-2.5 px-2 w-10 text-center">#</th>
                  <th className="py-2.5 px-3 w-80">Product Description & Pack Size</th>
                  <th className="py-2.5 px-2 w-28">Category</th>
                  <th className="py-2.5 px-2 w-20">HSN</th>
                  <th className="py-2.5 px-2 w-32">Pack / Unit</th>
                  <th className="py-2.5 px-2 w-24 text-center">Qty</th>
                  <th className="py-2.5 px-2 w-28 text-right">Purchase Cost (₹)</th>
                  <th className="py-2.5 px-2 w-28 text-right">Selling Rate / MRP (₹)</th>
                  <th className="py-2.5 px-2 w-20 text-center">GST %</th>
                  <th className="py-2.5 px-3 w-28 text-right">Line Total (₹)</th>
                  <th className="py-2.5 px-2 w-10 text-center"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {items.map((item, idx) => {
                  const currentProd = products.find((p) => p.id === item.product_id);
                  const currentVariant = currentProd?.variants.find((v) => v.id === item.variant_id);

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* # Col */}
                      <td className="py-2 px-2 text-center font-mono text-slate-400 select-none">
                        {idx + 1}
                      </td>

                      {/* Product Description with Live Autocomplete Search */}
                      <td className="py-2 px-3 relative">
                        <div className="relative flex items-center">
                          <input
                            ref={(el) => (inputRefs.current[`${idx}_name`] = el)}
                            type="text"
                            value={activeSearchIdx === idx ? searchQuery : (item.product_name || '')}
                            onFocus={() => {
                              setActiveSearchIdx(idx);
                              setSearchQuery(item.product_name || '');
                              setShowItemDropdown(true);
                              setHighlightedSearchIndex(0);
                            }}
                            onChange={(e) => {
                              setSearchQuery(e.target.value);
                              if (activeSearchIdx !== idx) setActiveSearchIdx(idx);
                              setShowItemDropdown(true);
                              setHighlightedSearchIndex(0);
                            }}
                            onKeyDown={(e) => {
                              if (showItemDropdown) {
                                if (e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  setHighlightedSearchIndex((prev) => Math.min(filteredProducts.length - 1, prev + 1));
                                  return;
                                } else if (e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  setHighlightedSearchIndex((prev) => Math.max(0, prev - 1));
                                  return;
                                } else if (e.key === 'Enter') {
                                  e.preventDefault();
                                  if (filteredProducts.length > 0) {
                                    const picked = filteredProducts[highlightedSearchIndex] || filteredProducts[0];
                                    handleSelectSearchResult(idx, picked);
                                  } else if (searchQuery.trim()) {
                                    handleOpenProductModal(searchQuery, idx);
                                  }
                                  return;
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setShowItemDropdown(false);
                                  return;
                                }
                              }

                              if (e.key === 'Enter') {
                                e.preventDefault();
                                focusField(idx, 'unit');
                              } else if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                if (idx < items.length - 1) focusField(idx + 1, 'name');
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                if (idx > 0) focusField(idx - 1, 'name');
                              } else if (e.key === 'ArrowRight') {
                                focusField(idx, 'unit');
                              } else if (e.key === 'Tab') {
                                setShowItemDropdown(false);
                              }
                            }}
                            placeholder="Type product, shade, SKU..."
                            className="w-full pl-7 pr-7 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-xs focus:ring-2 focus:ring-emerald-500"
                          />
                          <Search className="w-3.5 h-3.5 absolute left-2 text-slate-400 pointer-events-none" />
                          {activeSearchIdx === idx && searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              className="absolute right-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Dropdown Menu */}
                        {showItemDropdown && activeSearchIdx === idx && (
                          <>
                            <div
                              className="fixed inset-0 z-40"
                              onClick={() => {
                                setShowItemDropdown(false);
                                setActiveSearchIdx(null);
                              }}
                            />
                            <div
                              ref={searchDropdownRef}
                              className="absolute left-0 top-full mt-1 w-96 max-h-72 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xl z-50 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
                            >
                              {/* Direct + Add New Item to Inventory Button in Search Dropdown */}
                              <div
                                onClick={() => handleOpenProductModal(searchQuery, idx)}
                                className="p-2.5 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer transition flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-300"
                              >
                                <span className="flex items-center gap-1.5">
                                  <Plus className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>+ Add "{searchQuery || 'New Product'}" to Inventory</span>
                                </span>
                                <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-[10px] font-mono">
                                  Ctrl+I
                                </kbd>
                              </div>

                              {filteredProducts.length === 0 ? (
                                <div className="p-3 text-xs text-slate-400 text-center">
                                  No items matching "{searchQuery}". Click above to create this product.
                                </div>
                              ) : (
                                filteredProducts.map((p, pIdx) => {
                                  const isHighlighted = pIdx === highlightedSearchIndex;
                                  return (
                                    <div
                                      key={p.id}
                                      onClick={() => handleSelectSearchResult(idx, p)}
                                      className={`p-2.5 cursor-pointer transition text-xs ${
                                        isHighlighted
                                          ? 'bg-emerald-100/80 dark:bg-emerald-950/70 ring-1 ring-emerald-500'
                                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/80'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="font-bold text-slate-900 dark:text-white">
                                          {p.name}
                                        </span>
                                        {p.category_name && (
                                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 font-semibold">
                                            {p.category_name}
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center justify-between mt-1 text-[11px] text-slate-500">
                                        <span>
                                          HSN: <strong className="font-mono">{p.hsn_code || '—'}</strong> • GST: {purchaseMode === 'NON_GST' ? '0%' : `${p.gst_rate}%`}
                                        </span>
                                        <div className="flex gap-1 flex-wrap">
                                          {p.variants.map((v) => (
                                            <span
                                              key={v.id}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleSelectSearchResult(idx, p, v);
                                              }}
                                              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-slate-700 dark:text-slate-300 font-mono text-[10px] transition cursor-pointer"
                                              title={`Select ${v.pack_size} (Cost: ₹${v.purchase_price}, MRP: ₹${v.retail_price || 0})`}
                                            >
                                              {v.pack_size} (₹{v.purchase_price})
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </>
                        )}
                      </td>

                      {/* Category */}
                      <td className="py-2 px-2 text-slate-600 dark:text-slate-400 truncate">
                        {item.category_name ? (
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate block max-w-[105px]">
                            {item.category_name}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </td>

                      {/* HSN Code */}
                      <td className="py-2 px-2 font-mono text-slate-600 dark:text-slate-400 text-xs">
                        {item.hsn_code || '—'}
                      </td>

                      {/* Pack / Unit Selector */}
                      <td className="py-2 px-2">
                        <select
                          ref={(el) => (inputRefs.current[`${idx}_unit`] = el)}
                          value={
                            item.variant_id
                              ? (currentVariant && item.unit === currentVariant.base_unit && currentVariant.has_secondary_unit !== false && (currentVariant.conversion_factor || 1) > 1
                                  ? `${item.variant_id}__loose`
                                  : (currentVariant && currentVariant.has_secondary_unit !== false && (currentVariant.conversion_factor || 1) > 1
                                      ? `${item.variant_id}__carton`
                                      : item.variant_id))
                              : item.unit
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val.includes('__loose')) {
                              handleVariantChange(idx, val.replace('__loose', ''), 'loose');
                            } else if (val.includes('__carton')) {
                              handleVariantChange(idx, val.replace('__carton', ''), 'carton');
                            } else if (currentProd && currentProd.variants.some((v) => v.id === val)) {
                              handleVariantChange(idx, val);
                            } else {
                              updateItem(idx, 'unit', val);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (e.shiftKey) {
                                focusField(idx, 'name');
                              } else {
                                focusField(idx, 'qty');
                              }
                            } else if (e.key === 'ArrowLeft') {
                              e.preventDefault();
                              focusField(idx, 'name');
                            } else if (e.key === 'ArrowRight') {
                              e.preventDefault();
                              focusField(idx, 'qty');
                            } else if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              if (idx < items.length - 1) focusField(idx + 1, 'unit');
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              if (idx > 0) focusField(idx - 1, 'unit');
                            }
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-xs truncate"
                        >
                          {currentProd && currentProd.variants.length > 0 ? (
                            currentProd.variants.map((v) => {
                              const hasSec = v.has_secondary_unit !== false && (v.conversion_factor || 1) > 1;
                              if (hasSec) {
                                return (
                                  <React.Fragment key={v.id}>
                                    <option value={`${v.id}__carton`}>
                                      {v.pack_size} - {v.secondary_unit || 'Carton'} ({v.conversion_factor} {v.base_unit})
                                    </option>
                                    <option value={`${v.id}__loose`}>
                                      {v.pack_size} - Single Loose ({v.base_unit || 'Piece'})
                                    </option>
                                  </React.Fragment>
                                );
                              }
                              return (
                                <option key={v.id} value={v.id}>
                                  {v.pack_size} ({v.base_unit || 'Pieces'})
                                </option>
                              );
                            })
                          ) : (
                            <>
                              <option value="Carton">Carton</option>
                              <option value="Pieces">Pieces</option>
                              <option value="1 L">1 L</option>
                              <option value="4 L">4 L</option>
                              <option value="10 L">10 L</option>
                              <option value="20 L">20 L</option>
                              <option value="1 KG">1 KG</option>
                              <option value="5 KG">5 KG</option>
                              <option value="Bag">Bag</option>
                              <option value="Box">Box</option>
                            </>
                          )}
                        </select>
                      </td>

                      {/* Qty with Enter Navigation */}
                      <td className="py-2 px-2">
                        <NumericInput
                          ref={(el) => (inputRefs.current[`${idx}_qty`] = el)}
                          min={0.01}
                          value={item.quantity}
                          fallbackOnBlur={1}
                          onChange={(val) => updateItem(idx, 'quantity', val === '' ? 1 : Number(val))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (e.shiftKey) {
                                focusField(idx, 'unit');
                              } else {
                                focusField(idx, 'rate');
                              }
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              if (idx > 0) focusField(idx - 1, 'qty');
                            } else if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              if (idx < items.length - 1) {
                                focusField(idx + 1, 'qty');
                              } else {
                                addItemRow();
                              }
                            } else if (e.key === 'ArrowLeft') {
                              focusField(idx, 'unit');
                            } else if (e.key === 'ArrowRight') {
                              focusField(idx, 'rate');
                            }
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-center text-xs focus:ring-2 focus:ring-emerald-500"
                        />
                      </td>

                      {/* Purchase Rate / Cost with Enter Navigation */}
                      <td className="py-2 px-2">
                        <NumericInput
                          ref={(el) => (inputRefs.current[`${idx}_rate`] = el)}
                          min={0}
                          value={item.rate}
                          fallbackOnBlur={0}
                          onChange={(val) => updateItem(idx, 'rate', val === '' ? 0 : Number(val))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (e.shiftKey) {
                                focusField(idx, 'qty');
                              } else {
                                focusField(idx, 'selling_rate');
                              }
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              if (idx > 0) focusField(idx - 1, 'rate');
                            } else if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              if (idx < items.length - 1) {
                                focusField(idx + 1, 'rate');
                              } else {
                                addItemRow();
                              }
                            } else if (e.key === 'ArrowLeft') {
                              focusField(idx, 'qty');
                            } else if (e.key === 'ArrowRight') {
                              focusField(idx, 'selling_rate');
                            }
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-right text-xs focus:ring-2 focus:ring-emerald-500"
                        />
                      </td>

                      {/* Selling Rate / MRP with Enter Navigation */}
                      <td className="py-2 px-2">
                        <NumericInput
                          ref={(el) => (inputRefs.current[`${idx}_selling_rate`] = el)}
                          min={0}
                          value={item.selling_rate || 0}
                          fallbackOnBlur={0}
                          onChange={(val) => updateItem(idx, 'selling_rate', val === '' ? 0 : Number(val))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (e.shiftKey) {
                                focusField(idx, 'rate');
                              } else if (purchaseMode === 'GST') {
                                focusField(idx, 'gst');
                              } else {
                                if (idx < items.length - 1) {
                                  focusField(idx + 1, 'name');
                                } else {
                                  addItemRow();
                                }
                              }
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              if (idx > 0) focusField(idx - 1, 'selling_rate');
                            } else if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              if (idx < items.length - 1) {
                                focusField(idx + 1, 'selling_rate');
                              } else {
                                addItemRow();
                              }
                            } else if (e.key === 'ArrowLeft') {
                              focusField(idx, 'rate');
                            } else if (e.key === 'ArrowRight') {
                              if (purchaseMode === 'GST') {
                                focusField(idx, 'gst');
                              } else {
                                if (idx < items.length - 1) focusField(idx + 1, 'name');
                              }
                            }
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-300 font-bold text-right text-xs focus:ring-2 focus:ring-indigo-500"
                        />
                      </td>

                      {/* GST % with Enter Navigation & Auto Add Row */}
                      <td className="py-2 px-2 text-center">
                        {purchaseMode === 'NON_GST' ? (
                          <span className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-400 block whitespace-nowrap">
                            0% (Non-GST)
                          </span>
                        ) : (
                          <NumericInput
                            ref={(el) => (inputRefs.current[`${idx}_gst`] = el)}
                            min={0}
                            max={100}
                            value={item.gst_rate}
                            fallbackOnBlur={18}
                            onChange={(val) => updateItem(idx, 'gst_rate', val === '' ? 18 : Number(val))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (e.shiftKey) {
                                  focusField(idx, 'selling_rate');
                                } else {
                                  if (idx < items.length - 1) {
                                    focusField(idx + 1, 'name');
                                  } else {
                                    addItemRow();
                                  }
                                }
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                if (idx > 0) focusField(idx - 1, 'gst');
                              } else if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                if (idx < items.length - 1) {
                                  focusField(idx + 1, 'gst');
                                } else {
                                  addItemRow();
                                }
                              } else if (e.key === 'ArrowLeft') {
                                focusField(idx, 'selling_rate');
                              } else if (e.key === 'ArrowRight') {
                                if (idx < items.length - 1) {
                                  focusField(idx + 1, 'name');
                                } else {
                                  addItemRow();
                                }
                              }
                            }}
                            className="w-full px-1.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center font-mono font-bold text-xs focus:ring-2 focus:ring-emerald-500"
                          />
                        )}
                      </td>

                      {/* Line Total */}
                      <td className="py-2 px-3 text-right font-bold text-slate-900 dark:text-white font-mono text-xs">
                        {formatCurrency(item.quantity * item.rate)}
                      </td>

                      {/* Delete Icon */}
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeItemRow(idx)}
                          title="Delete Row"
                          className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* RIGHT-SIDE COLLAPSIBLE SUMMARY SIDEBAR */}
      {!isSidebarOpen ? (
        <div className="shrink-0 h-full border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col items-center justify-between py-4 px-1 select-none z-20">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="flex flex-col items-center gap-2 p-2 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-emerald-600 transition cursor-pointer"
            title="Open Purchase Summary (Ctrl+B)"
          >
            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-xs">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="[writing-mode:vertical-rl] flex items-center gap-1.5 text-xs font-black tracking-wider uppercase mt-3">
              <span className="text-emerald-600 dark:text-emerald-400">Total: ₹{formatCurrency(roundedGrandTotal)}</span>
              <span>◀</span>
            </div>
          </button>
        </div>
      ) : (
        <aside className="w-80 sm:w-88 shrink-0 h-full border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-0 z-20 shadow-xs">
          {/* Sidebar Header with Minimize Button */}
          <div className="p-3 px-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Receipt className="w-3.5 h-3.5" />
              </div>
              <h3 className="font-extrabold text-xs text-slate-900 dark:text-white truncate">
                Purchase Summary
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              title="Minimize Sidebar (Ctrl+B) to expand Line Items grid"
              className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Summary Controls Body */}
          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-3.5 space-y-3.5 text-xs">
            {/* 1. Taxable Subtotal */}
            <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
              <span className="font-medium">Taxable Purchases:</span>
              <span className="font-bold text-slate-900 dark:text-white font-mono">
                {formatCurrency(calculatedTaxable)}
              </span>
            </div>

            {/* 2. DEDICATED GST INPUT FIELD (ITC Tracking) or NON-GST NOTICE */}
            {purchaseMode === 'GST' ? (
              <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1 text-[11px]">
                    <span>Total GST Input (₹)</span>
                    <span className="text-[9px] text-emerald-600 font-normal">(ITC Claim)</span>
                  </label>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Auto: {formatCurrency(autoCalculatedGst)}
                  </span>
                </div>
                <input
                  type="number"
                  step="any"
                  value={manualGstInput}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setManualGstInput(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder={`Auto: ₹${autoCalculatedGst.toFixed(2)}`}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 font-bold text-sm text-right focus:ring-2 focus:ring-emerald-500 font-mono"
                />
                <div className="flex justify-between text-[10px] text-emerald-700 dark:text-emerald-400 font-mono">
                  <span>CGST: ₹{(finalGstInput / 2).toFixed(2)}</span>
                  <span>SGST: ₹{(finalGstInput / 2).toFixed(2)}</span>
                </div>
              </div>
            ) : (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-center space-y-0.5">
                <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 block">
                  Without GST (Non-GST / Cash Bill)
                </span>
                <span className="text-[10px] text-amber-600/80 dark:text-amber-500/80 block">
                  GST is ₹0.00 • Net cost recorded without ITC claim
                </span>
              </div>
            )}

            {/* 3. Discount & Extra Charges */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  Discount (-₹)
                </label>
                <NumericInput
                  min={0}
                  value={discountInput}
                  fallbackOnBlur={0}
                  onChange={(val) => setDiscountInput(val === '' ? '' : Number(val))}
                  placeholder="0.00"
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-right font-mono font-bold text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  Extra Charges (+₹)
                </label>
                <NumericInput
                  min={0}
                  value={extraChargesInput}
                  fallbackOnBlur={0}
                  onChange={(val) => setExtraChargesInput(val === '' ? '' : Number(val))}
                  placeholder="Freight/etc."
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-right font-mono font-bold text-xs"
                />
              </div>
            </div>

            {/* 4. Grand Total Amount with Round Off */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="font-extrabold text-xs text-slate-900 dark:text-white block">
                    Total Bill Amount:
                  </span>
                  {Math.abs(roundOff) > 0.001 && (
                    <span className="text-[10px] text-slate-400 font-mono">
                      Round Off: {roundOff >= 0 ? '+' : ''}{roundOff.toFixed(2)}
                    </span>
                  )}
                </div>
                <span className="font-black text-xl text-emerald-600 dark:text-emerald-400 font-mono">
                  {formatCurrency(roundedGrandTotal)}
                </span>
              </div>
            </div>

            {/* 5. Payment Settlement: Paid & Due */}
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Payment Status:
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  balanceDue <= 0.01
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                }`}>
                  {balanceDue <= 0.01 ? 'PAID' : (finalPaid > 0 ? 'PARTIAL' : 'UNPAID')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex items-center justify-between mb-0.5">
                    <label className="text-[10px] font-bold text-slate-500 uppercase">
                      Amount Paid (₹)
                    </label>
                    <button
                      type="button"
                      onClick={() => setAmountPaidInput(roundedGrandTotal)}
                      className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Full
                    </button>
                  </div>
                  <NumericInput
                    min={0}
                    value={amountPaidInput}
                    fallbackOnBlur={0}
                    onChange={(val) => setAmountPaidInput(val === '' ? '' : Number(val))}
                    placeholder={`Full: ₹${roundedGrandTotal}`}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-right font-mono font-bold text-xs"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-0.5">
                    Balance Due (₹)
                  </label>
                  <div className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-right font-mono font-bold text-xs text-rose-600 dark:text-rose-400">
                    {formatCurrency(balanceDue)}
                  </div>
                </div>
              </div>

              {balanceDue > 0 && (
                <div>
                  <label className="text-[10px] font-bold text-rose-600 dark:text-rose-400 block mb-1">
                    Target Payment Due Date:
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-xs font-medium"
                  />
                </div>
              )}
            </div>

            {/* 6. Purchase Notes / Remarks */}
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Purchase Notes / Remarks
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Transporter, LR number, delivery notes..."
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs resize-none"
              />
            </div>

            {/* 7. Primary Action Button */}
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleSavePurchase}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Save Purchase Invoice</span>
                <kbd className="ml-1 px-1.5 py-0.2 bg-emerald-800/60 rounded text-[9px] font-mono">
                  Ctrl+S
                </kbd>
              </button>

              <button
                type="button"
                onClick={handleClearBill}
                className="w-full py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs transition cursor-pointer flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear & Start Fresh</span>
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* QUICK INLINE "+ ADD NEW PRODUCT TO INVENTORY" MODAL */}
      {showAddProductModal && (
        <ProductModal
          categories={categories}
          units={units}
          locations={locations}
          defaultCategoryId={categories[0]?.id || ''}
          product={addProductInitialName ? ({
            id: '',
            name: addProductInitialName,
            category_id: categories[0]?.id || '',
            hsn_code: categories[0]?.hsn_code || '3208',
            gst_rate: 18,
            tax_inclusive: true,
            variants: [{
              id: '',
              product_id: '',
              pack_size: '1 L',
              base_unit: 'Pieces',
              secondary_unit: 'Carton',
              conversion_factor: 1,
              purchase_price: 0,
              wholesale_price: 0,
              retail_price: 0,
              low_stock_threshold: 5,
              location_stocks: {}
            }]
          } as any) : null}
          onSave={handleSaveNewProduct}
          onClose={() => {
            setShowAddProductModal(false);
            setAddProductInitialName('');
            setActiveAddProductRowIdx(null);
          }}
        />
      )}

      {/* QUICK INLINE "+ ADD NEW SUPPLIER / PARTY" MODAL */}
      {inlineSupplierOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Building className="w-5 h-5 text-indigo-500" />
                <span>Add New Supplier / Party</span>
              </h4>
              <button
                type="button"
                onClick={() => setInlineSupplierOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveInlineSupplier} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Supplier / Company / Party Name *
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={newSupplierName}
                    onChange={(e) => setNewSupplierName(e.target.value)}
                    placeholder="e.g. Berger Paints India Ltd / Asian Paints"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Party Category
                  </label>
                  <select
                    value={newSupplierType}
                    onChange={(e) => setNewSupplierType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
                  >
                    {partyService.getPartyCategories().map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={newSupplierPhone}
                    onChange={(e) => setNewSupplierPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Supplier GSTIN
                  </label>
                  <input
                    type="text"
                    value={newSupplierGstin}
                    onChange={(e) => setNewSupplierGstin(e.target.value.toUpperCase())}
                    placeholder="e.g. 19AAAAA0000A1Z5"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono uppercase font-bold"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Opening Balance (₹)
                  </label>
                  <NumericInput
                    value={newSupplierOpeningBal}
                    fallbackOnBlur={0}
                    onChange={(val) => setNewSupplierOpeningBal(val === '' ? '' : val)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Address / Depot Location
                  </label>
                  <input
                    type="text"
                    value={newSupplierAddress}
                    onChange={(e) => setNewSupplierAddress(e.target.value)}
                    placeholder="City, State, Pin code"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setInlineSupplierOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md cursor-pointer"
                >
                  Save & Select Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
