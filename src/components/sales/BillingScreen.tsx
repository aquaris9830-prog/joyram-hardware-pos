import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Receipt,
  Plus,
  Trash2,
  Printer,
  FileText,
  FileCheck2,
  ClipboardList,
  Calculator,
  UserPlus,
  Search,
  Check,
  Eye,
  Percent,
  Sparkles,
  ArrowRight,
  TrendingUp,
  History,
  QrCode,
  Tag,
  DollarSign,
  Package,
  Layers,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Save,
  Bookmark,
  Edit2,
  Keyboard,
  X,
  CreditCard,
  ShieldCheck,
  Palette,
  AlertTriangle,
  Bell,
  Truck,
  EyeOff,
  Zap,
  ChevronRight,
  ChevronLeft
} from 'lucide-react';
import {
  AppSettings,
  BillingMode,
  Category,
  Invoice,
  InvoiceItem,
  Location,
  Party,
  Product,
  ProductVariant,
  Unit,
  AcknowledgementReceipt,
  ReturnItemEntry
} from '../../types';
import { salesService } from '../../services/salesService';
import { partyService } from '../../services/partyService';
import { inventoryService } from '../../services/inventoryService';
import { settingsService } from '../../services/settingsService';
import { gstinService } from '../../services/gstinService';
import { formatCurrency, numberToIndianWords, calculateLineItemTax } from '../../utils/formatters';
import { PaintTintingToolbox } from './PaintTintingToolbox';
import { InvoicePrintModal } from './InvoicePrintModal';
import { AcknowledgementReceiptModal } from './AcknowledgementReceiptModal';
import { ProductModal } from '../inventory/ProductModal';
import { KeyboardShortcutsModal } from '../common/KeyboardShortcutsModal';
import { NumericInput } from '../common/NumericInput';
import { dialogService } from '../../services/dialogService';
import { undoService } from '../../services/undoService';
import { usePrivacy } from '../../services/privacyService';

interface BillingColWidths {
  index: number;
  name: number;
  qty: number;
  cost: number;
  rate: number;
  shade: number;
  gst: number;
  total: number;
  actions: number;
}

const DEFAULT_COL_WIDTHS: BillingColWidths = {
  index: 38,
  name: 300,
  qty: 70,
  cost: 90,
  rate: 145,
  shade: 120,
  gst: 65,
  total: 100,
  actions: 38,
};

interface BillingScreenProps {
  initialMode: BillingMode;
  products: Product[];
  parties: Party[];
  settings: AppSettings;
  categories?: Category[];
  units?: Unit[];
  locations?: Location[];
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onNavigateToHistory?: () => void;
  editingInvoiceId?: string | null;
  onClearEditingInvoice?: () => void;
}

export const BillingScreen: React.FC<BillingScreenProps> = ({
  initialMode,
  products,
  parties,
  settings,
  categories = [],
  units = [],
  locations = [],
  onRefresh,
  onToast,
  onNavigateToHistory,
  editingInvoiceId,
  onClearEditingInvoice,
}) => {
  const [billingMode, setBillingMode] = useState<BillingMode>(initialMode);

  useEffect(() => {
    setBillingMode(initialMode);
    setInvoiceNumber(settingsService.getNextInvoiceNumber(initialMode));
  }, [initialMode]);

  // Invoice Headings
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editingFinalizedId, setEditingFinalizedId] = useState<string | null>(null);

  // Party info
  const [selectedPartyId, setSelectedPartyId] = useState<string>('');
  const [partyName, setPartyName] = useState('Cash Customer');
  const [partyPhone, setPartyPhone] = useState('');
  const [partyAddress, setPartyAddress] = useState('');
  const [partyGstin, setPartyGstin] = useState('');

  // Shipping Address State (GST Tax Invoice Mode only)
  const [shippingSameAsBilling, setShippingSameAsBilling] = useState<boolean>(true);
  const [shippingName, setShippingName] = useState<string>('');
  const [shippingPhone, setShippingPhone] = useState<string>('');
  const [shippingAddress, setShippingAddress] = useState<string>('');

  // GSTIN Fetch & Place of Supply States
  const [placeOfSupply, setPlaceOfSupply] = useState<string>('');
  const [isFetchingGstin, setIsFetchingGstin] = useState<boolean>(false);
  const [fetchedGstinInfo, setFetchedGstinInfo] = useState<{
    name?: string;
    address?: string;
    state?: string;
    stateCode?: string;
    status?: string;
    city?: string;
    pincode?: string;
    pan?: string;
    source: 'online' | 'local' | 'state_detected';
  } | null>(null);
  const [isSavedInKhata, setIsSavedInKhata] = useState<boolean>(false);

  // Estimate Follow-Up Reminder States (Estimate Mode only)
  const [enableEstimateReminder, setEnableEstimateReminder] = useState<boolean>(false);
  const [estimateReminderDays, setEstimateReminderDays] = useState<number>(7);
  const [estimateReminderCustomDate, setEstimateReminderCustomDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [estimateReminderNote, setEstimateReminderNote] = useState<string>('');

  // Settlement Checkboxes (Module #2)
  const [includePreviousDue, setIncludePreviousDue] = useState<boolean>(false);
  const [deductAdvanceCredit, setDeductAdvanceCredit] = useState<boolean>(true);

  // Discount & Round-off
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FLAT'>('FLAT');
  const [discountVal, setDiscountVal] = useState<number>(0);
  const [enableRoundOff, setEnableRoundOff] = useState<boolean>(true);

  // Return Item / Sales Return Deduction State
  const [showReturnModal, setShowReturnModal] = useState<boolean>(false);
  const [returnItems, setReturnItems] = useState<ReturnItemEntry[]>([]);
  const [adHocReturnAmount, setAdHocReturnAmount] = useState<number | ''>('');
  const [returnNotes, setReturnNotes] = useState<string>('');

  // Return Modal specific internal selection state
  const [retSearchQuery, setRetSearchQuery] = useState('');
  const [retSelectedProduct, setRetSelectedProduct] = useState<Product | null>(null);
  const [retSelectedVariant, setRetSelectedVariant] = useState<ProductVariant | null>(null);
  const [retQty, setRetQty] = useState<number | ''>(1);
  const [retRate, setRetRate] = useState<number | ''>('');
  const [retRestock, setRetRestock] = useState<boolean>(true);
  const [retAdHocDesc, setRetAdHocDesc] = useState('');
  const [retAdHocAmt, setRetAdHocAmt] = useState<number | ''>('');

  // Payments & Privacy
  const { isMasked, togglePrivacy } = usePrivacy();
  const [availablePaymentMethods, setAvailablePaymentMethods] = useState<string[]>(() => settingsService.getPaymentMethods());
  const [amountPaid, setAmountPaid] = useState<number | ''>('');
  const [paymentMode, setPaymentMode] = useState<string>('Cash');
  const [notes, setNotes] = useState('');

  // Line items
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [activeItemIndex, setActiveItemIndex] = useState<number | null>(null);

  // Collapsible Right-Side Paint Tinting Toolbox
  const [isToolboxOpen, setIsToolboxOpen] = useState<boolean>(false);

  // Collapsible Right-Side Billing Control Sidebar
  const [isControlSidebarOpen, setIsControlSidebarOpen] = useState<boolean>(true);

  // Smart Variant Autocomplete Popover
  const [smartSearchQuery, setSmartSearchQuery] = useState('');
  const [debouncedSmartSearchQuery, setDebouncedSmartSearchQuery] = useState('');

  // Debounce smartSearchQuery by 180ms for silky smooth typing on low-spec PCs
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSmartSearchQuery(smartSearchQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [smartSearchQuery]);

  const [showSmartSearch, setShowSmartSearch] = useState(false);
  const [smartSearchRowIndex, setSmartSearchRowIndex] = useState<number | null>(null);
  const [smartSearchHighlightIndex, setSmartSearchHighlightIndex] = useState(0);

  // Quick Inline "+ Add New Item to Inventory" Modal State
  const [showInlineProductModal, setShowInlineProductModal] = useState(false);
  const [inlineProductPreFill, setInlineProductPreFill] = useState<Partial<Product> | null>(null);
  const [inlineAddProductRowIndex, setInlineAddProductRowIndex] = useState<number | null>(null);

  // Quick Inline "+ Add New Customer / Party" Modal State
  const [showAddPartyModal, setShowAddPartyModal] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');
  const [newPartyType, setNewPartyType] = useState('Customer');
  const [newPartyAddress, setNewPartyAddress] = useState('');
  const [newPartyGstin, setNewPartyGstin] = useState('');
  const [newPartyOpeningBal, setNewPartyOpeningBal] = useState<number | ''>(0);
  const [newPartyOpeningBalType, setNewPartyOpeningBalType] = useState<'DUE' | 'ADVANCE'>('DUE');
  const [newPartyNotes, setNewPartyNotes] = useState('');
  const [newPartyDescription, setNewPartyDescription] = useState('');

  // Keyboard Shortcuts Modal State
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  // Delete Confirmation Modal State (Module #3)
  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);

  // Subsequent Due Collection Modal State on Saved Invoices
  const [showDuePaymentModal, setShowDuePaymentModal] = useState(false);
  const [collectingInvoice, setCollectingInvoice] = useState<Invoice | null>(null);
  const [dueCollectAmount, setDueCollectAmount] = useState<number | ''>('');
  const [dueCollectDate, setDueCollectDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [dueCollectMode, setDueCollectMode] = useState<string>('Cash');
  const [dueCollectNotes, setDueCollectNotes] = useState<string>('');

  // Past Invoices / Orders View for Conversion & Due Collection
  const [showOrderHistory, setShowOrderHistory] = useState(false);
  const [savedInvoicesList, setSavedInvoicesList] = useState<Invoice[]>([]);

  // Print Modals (Invoice & Payment Acknowledgement Receipt)
  const [printedInvoice, setPrintedInvoice] = useState<Invoice | null>(null);
  const [printedReceipt, setPrintedReceipt] = useState<AcknowledgementReceipt | null>(null);

  // Resizable Column Widths (Persisted in localStorage)
  const [colWidths, setColWidths] = useState<BillingColWidths>(() => {
    try {
      const saved = localStorage.getItem('billing_col_widths');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_COL_WIDTHS,
          ...parsed,
          rate: Math.max(140, parsed.rate || 140),
        };
      }
    } catch (e) {}
    return DEFAULT_COL_WIDTHS;
  });

  // Resizable Paint Tinting Toolbox Width (Persisted in localStorage)
  const [toolboxWidth, setToolboxWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('billing_toolbox_width');
      if (saved) return Math.max(260, Math.min(650, Number(saved)));
    } catch (e) {}
    return 320;
  });

  // Input Refs for Fast-POS Sequential Traversal
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const focusField = (rowIndex: number, field: string) => {
    setTimeout(() => {
      const el = inputRefs.current[`${rowIndex}_${field}`];
      if (el) {
        el.focus();
        el.select?.();
      }
    }, 40);
  };

  // Drag Resizing for Columns
  const resizingCol = useRef<{ col: keyof BillingColWidths; startX: number; startW: number } | null>(null);

  const startColResize = (col: keyof BillingColWidths, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    resizingCol.current = {
      col,
      startX: e.clientX,
      startW: colWidths[col]
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!resizingCol.current) return;
      const diff = moveEvent.clientX - resizingCol.current.startX;
      const newWidth = Math.max(35, resizingCol.current.startW + diff);
      setColWidths((prev) => {
        const next = { ...prev, [resizingCol.current!.col]: newWidth };
        try {
          localStorage.setItem('billing_col_widths', JSON.stringify(next));
        } catch (err) {}
        return next;
      });
    };

    const handleMouseUp = () => {
      resizingCol.current = null;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Drag Resizing for Toolbox
  const resizingToolbox = useRef<{ startX: number; startW: number } | null>(null);

  const startToolboxResize = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    resizingToolbox.current = {
      startX: e.clientX,
      startW: toolboxWidth
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!resizingToolbox.current) return;
      const diff = resizingToolbox.current.startX - moveEvent.clientX;
      const newWidth = Math.max(260, Math.min(650, resizingToolbox.current.startW + diff));
      setToolboxWidth(newWidth);
      try {
        localStorage.setItem('billing_toolbox_width', newWidth.toString());
      } catch (err) {}
    };

    const handleMouseUp = () => {
      resizingToolbox.current = null;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Initialize Invoice Number on mount or mode change
  useEffect(() => {
    setInvoiceNumber(settingsService.getNextInvoiceNumber(billingMode));
  }, [billingMode]);

  // Recalculate line items tax when billingMode changes
  useEffect(() => {
    setItems((prev) =>
      prev.map((it) => {
        const isTaxInv = billingMode === 'TAX_INVOICE';
        const gstRate = isTaxInv ? (it.gst_rate !== undefined && it.gst_rate !== null && it.gst_rate > 0 ? Number(it.gst_rate) : 18) : 0;
        const qty = it.quantity || 1;
        const rate = it.bundled_rate || it.rate || 0;
        const lineDisc = it.discount || 0;
        const isIncl = it.tax_inclusive !== false;

        const calc = calculateLineItemTax(qty, rate, lineDisc, gstRate, isIncl, isTaxInv);

        return {
          ...it,
          hsn_code: isTaxInv ? (it.hsn_code || '3208') : it.hsn_code,
          gst_rate: gstRate,
          gst_amount: calc.totalGstAmount,
          total: calc.finalLineTotal,
        };
      })
    );
  }, [billingMode]);

  // Load saved invoices for order conversion list
  useEffect(() => {
    setSavedInvoicesList(salesService.getInvoices());
  }, []);

  // Available Gap Numbers for Current Billing Mode (Module #3)
  const gapNumbers = React.useMemo(() => {
    return salesService.getAvailableInvoiceGaps(billingMode);
  }, [billingMode, savedInvoicesList]);

  // Selected party object & Advance / Previous Due balance calculations
  const selectedParty = parties.find((p) => p.id === selectedPartyId);
  const partyCurrentBalance = selectedParty ? selectedParty.current_balance : 0;
  const previousDue = partyCurrentBalance > 0.01 ? partyCurrentBalance : 0;
  const partyAdvance = partyCurrentBalance < -0.01 ? Math.abs(partyCurrentBalance) : 0;

  const handlePartySelect = (partyId: string) => {
    if (partyId === '__ADD_NEW__') {
      setShowAddPartyModal(true);
      return;
    }

    setSelectedPartyId(partyId);
    if (!partyId) {
      setPartyName('Cash Customer');
      setPartyPhone('');
      setPartyAddress('');
      setPartyGstin('');
      setPlaceOfSupply('');
      setFetchedGstinInfo(null);
      setIsSavedInKhata(false);
      setIncludePreviousDue(false);
      setDeductAdvanceCredit(true);
      return;
    }
    const p = parties.find((x) => x.id === partyId) || partyService.getPartyById(partyId);
    if (p) {
      setPartyName(p.name);
      setPartyPhone(p.phone || '');
      setPartyAddress(p.address || '');
      setPartyGstin(p.gstin || '');
      setIsSavedInKhata(true);
      setFetchedGstinInfo(null);
      if (p.gstin) {
        const valRes = gstinService.validateGstin(p.gstin);
        if (valRes.valid && valRes.stateName && valRes.stateCode) {
          setPlaceOfSupply(`${valRes.stateName} (Code: ${valRes.stateCode})`);
        } else {
          setPlaceOfSupply('');
        }
      } else {
        setPlaceOfSupply('');
      }
      // If party has advance balance, default deductAdvanceCredit to true
      // If party has previous due, allow user to tick includePreviousDue
      if (p.current_balance < -0.01) {
        setDeductAdvanceCredit(true);
        setIncludePreviousDue(false);
      } else if (p.current_balance > 0.01) {
        setIncludePreviousDue(false);
      }
    }
  };

  // Add initial BLANK row if empty (Strict requirement: NO pre-selected default product!)
  const addItemRow = () => {
    const newItem: InvoiceItem = {
      id: 'item_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
      product_id: '',
      variant_id: '',
      product_name: '',
      pack_size: '',
      hsn_code: billingMode === 'TAX_INVOICE' ? '3208' : '',
      quantity: 1,
      unit: 'Pieces',
      cost_price: 0,
      rate: 0,
      is_paint_base: false,
      color_code: '',
      stainer_price: 0,
      bundled_rate: 0,
      tax_inclusive: true,
      gst_rate: billingMode === 'TAX_INVOICE' ? 18 : 0,
      gst_amount: 0,
      discount: 0,
      total: 0,
    };

    setItems((prev) => {
      const next = [...prev, newItem];
      const newIdx = next.length - 1;
      setActiveItemIndex(newIdx);
      focusField(newIdx, 'name');
      return next;
    });
  };

  useEffect(() => {
    if (items.length === 0) {
      addItemRow();
    }
  }, []);

  const removeItemRow = (idx: number) => {
    setItems((prev) => {
      if (prev.length <= 1) {
        return [
          {
            id: 'item_' + Date.now(),
            product_id: '',
            variant_id: '',
            product_name: '',
            pack_size: '',
            hsn_code: billingMode === 'TAX_INVOICE' ? '3208' : '',
            quantity: 1,
            unit: 'Pieces',
            cost_price: 0,
            rate: 0,
            is_paint_base: false,
            color_code: '',
            stainer_price: 0,
            bundled_rate: 0,
            tax_inclusive: true,
            gst_rate: billingMode === 'TAX_INVOICE' ? 18 : 0,
            gst_amount: 0,
            discount: 0,
            total: 0,
          }
        ];
      }
      return prev.filter((_, i) => i !== idx);
    });
    if (activeItemIndex === idx) setActiveItemIndex(null);
  };

  const updateItem = (idx: number, updates: Partial<InvoiceItem>) => {
    setItems((prev) => {
      const next = [...prev];
      if (!next[idx]) return prev;
      const item = { ...next[idx], ...updates };

      // Calculate bundled rate
      const baseRate = item.rate || 0;
      const stainer = item.stainer_price || 0;
      item.bundled_rate = baseRate + stainer;

      // Calculate total & tax
      const qty = item.quantity || 1;
      const lineDiscount = item.discount || 0;
      const isTaxInvoice = billingMode === 'TAX_INVOICE';
      const isInclusive = item.tax_inclusive !== false; // default true
      const gstRate = isTaxInvoice ? (item.gst_rate !== undefined && item.gst_rate !== null ? Number(item.gst_rate) : 18) : 0;

      const calc = calculateLineItemTax(
        qty,
        item.bundled_rate,
        lineDiscount,
        gstRate,
        isInclusive,
        isTaxInvoice
      );

      item.gst_rate = gstRate;
      item.gst_amount = calc.totalGstAmount;
      item.total = calc.finalLineTotal;

      next[idx] = item;
      return next;
    });
  };

  const handleCostPriceChange = (idx: number, newCost: number) => {
    const it = items[idx];
    if (!it) return;
    updateItem(idx, { cost_price: newCost });
    if (it.variant_id) {
      try {
        inventoryService.updateVariantPurchasePrice(it.variant_id, newCost);
      } catch (err) {
        console.warn('Failed to sync variant purchase price to SQLite', err);
      }
    }
  };

  // Flattened Category Map for search lookup
  const categoryMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    const traverse = (cats: Category[]) => {
      cats.forEach((c) => {
        map[c.id] = c.name;
        if (c.children && c.children.length > 0) traverse(c.children);
      });
    };
    traverse(categories);
    return map;
  }, [categories]);

  // Full & partial live search matching product name, category, or variant pack size (Debounced & early-exit capped)
  const filteredProducts = React.useMemo(() => {
    const q = debouncedSmartSearchQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 15);
    const matches: Product[] = [];
    for (const p of products) {
      const nameMatch = p.name.toLowerCase().includes(q);
      const catName = categoryMap[p.category_id]?.toLowerCase() || '';
      const catMatch = catName.includes(q);
      const variantMatch = p.variants?.some((v) =>
        v.pack_size.toLowerCase().includes(q) || (v.sku_barcode && v.sku_barcode.toLowerCase().includes(q))
      );
      const hsnMatch = p.hsn_code?.toLowerCase().includes(q);
      if (nameMatch || catMatch || variantMatch || hsnMatch) {
        matches.push(p);
        if (matches.length >= 25) break; // Capped for fast DOM rendering
      }
    }
    return matches;
  }, [products, debouncedSmartSearchQuery, categoryMap]);

  // Smart Variant Autocomplete Selection
  const handleSelectProductVariant = (rowIndex: number, prod: Product, variant: ProductVariant) => {
    const isTaxInc =
      variant.tax_inclusive !== undefined
        ? Boolean(variant.tax_inclusive)
        : (prod.tax_inclusive !== undefined ? Boolean(prod.tax_inclusive) : true);

    updateItem(rowIndex, {
      product_id: prod.id,
      variant_id: variant.id,
      product_name: prod.name,
      pack_size: variant.pack_size,
      hsn_code: prod.hsn_code || '3208',
      unit: variant.base_unit || 'Pieces',
      cost_price: variant.purchase_price || 0,
      rate: variant.retail_price || 0,
      is_paint_base: Boolean(prod.is_paint_base),
      tax_inclusive: isTaxInc,
      gst_rate: billingMode === 'TAX_INVOICE' ? prod.gst_rate || 18 : 0,
      stainer_price: 0,
      bundled_rate: variant.retail_price || 0,
    });

    if (prod.is_paint_base) {
      setIsToolboxOpen(true);
    }

    setShowSmartSearch(false);
    setSmartSearchRowIndex(null);
    setSmartSearchQuery('');
    focusField(rowIndex, 'qty');
  };

  // Ad-Hoc / Custom Line Item Selection (Item not in inventory)
  const handleUseCustomItem = (rowIndex: number, customName: string) => {
    const name = customName.trim() || 'Custom Item';
    updateItem(rowIndex, {
      product_id: '',
      variant_id: '',
      product_name: name,
      pack_size: '1 Pc',
      hsn_code: billingMode === 'TAX_INVOICE' ? '99' : '',
      unit: 'Pieces',
      cost_price: 0,
      rate: 0,
      bundled_rate: 0,
      is_paint_base: false,
      stainer_price: 0,
      tax_inclusive: true,
      gst_rate: billingMode === 'TAX_INVOICE' ? 18 : 0,
    });
    setShowSmartSearch(false);
    setSmartSearchRowIndex(null);
    setSmartSearchQuery('');
    focusField(rowIndex, 'qty');
  };

  // Quick Inline "+ Add New Item to Inventory" Modal Handler
  const handleOpenInlineProductModal = (typedName: string, rowIndex: number) => {
    setInlineProductPreFill({
      name: typedName.trim(),
      category_id: categories?.[0]?.id || '',
      hsn_code: '3208',
      gst_rate: 18,
      is_paint_base: 0,
      variants: [
        {
          id: 'var_' + Date.now(),
          product_id: '',
          pack_size: '1 L',
          base_unit: 'Pieces',
          secondary_unit: 'Carton',
          conversion_factor: 6,
          purchase_price: 0,
          wholesale_price: 0,
          retail_price: 0,
          low_stock_threshold: 5,
          current_stock: 0,
          sku_barcode: '',
          location_stocks: {}
        }
      ]
    });
    setInlineAddProductRowIndex(rowIndex);
    setShowInlineProductModal(true);
    setShowSmartSearch(false);
  };

  const handleSaveInlineProduct = (productData: any) => {
    try {
      const saved = inventoryService.saveProduct(productData);
      onRefresh();
      if (inlineAddProductRowIndex !== null && saved.variants && saved.variants.length > 0) {
        handleSelectProductVariant(inlineAddProductRowIndex, saved, saved.variants[0]);
      }
      setShowInlineProductModal(false);
      setInlineProductPreFill(null);
      setInlineAddProductRowIndex(null);
      onToast(`Product "${saved.name}" saved to inventory and added to bill!`, 'success');
    } catch (e: any) {
      onToast(`Failed to save product: ${e.message}`, 'error');
    }
  };

  // Quick Inline "+ Add New Customer / Party" Handler
  const handleSaveQuickParty = async () => {
    if (!newPartyName.trim()) {
      await dialogService.alert('Please enter party / customer name');
      return;
    }
    try {
      const rawBal = Number(newPartyOpeningBal) || 0;
      const finalOpeningBal = newPartyOpeningBalType === 'ADVANCE' ? -Math.abs(rawBal) : Math.abs(rawBal);

      const saved = partyService.saveParty({
        name: newPartyName.trim(),
        phone: newPartyPhone.trim(),
        party_type: newPartyType,
        address: newPartyAddress.trim(),
        gstin: newPartyGstin.trim(),
        opening_balance: finalOpeningBal,
        notes: newPartyDescription.trim() || newPartyNotes.trim(),
        description: newPartyDescription.trim(),
      });
      onRefresh();
      setSelectedPartyId(saved.id);
      setPartyName(saved.name);
      setPartyPhone(saved.phone || '');
      setPartyAddress(saved.address || '');
      setPartyGstin(saved.gstin || '');
      if (finalOpeningBal < -0.01) {
        setDeductAdvanceCredit(true);
        setIncludePreviousDue(false);
      } else if (finalOpeningBal > 0.01) {
        setIncludePreviousDue(false);
      }
      setShowAddPartyModal(false);
      setNewPartyName('');
      setNewPartyPhone('');
      setNewPartyType('Customer');
      setNewPartyAddress('');
      setNewPartyGstin('');
      setNewPartyOpeningBal(0);
      setNewPartyOpeningBalType('DUE');
      setNewPartyNotes('');
      setNewPartyDescription('');
      onToast(`Party "${saved.name}" created and selected for this bill!`, 'success');
    } catch (err: any) {
      onToast('Failed to create party: ' + err.message, 'error');
    }
  };

  // 1-Click GSTIN Fetch Handler for Billing Screen
  const handleFetchGstin = async (rawGstin?: string) => {
    const gstinVal = (rawGstin || partyGstin || '').trim().toUpperCase();
    if (!gstinVal || gstinVal === 'UNREGISTERED') {
      onToast('Please enter a 15-character GSTIN number to fetch.', 'error');
      return;
    }

    setIsFetchingGstin(true);
    try {
      const res = await gstinService.fetchGstinDetails(gstinVal, settings.gstin_api_key);
      if (res.success) {
        if (res.name) setPartyName(res.name);
        if (res.address) setPartyAddress(res.address);
        if (res.phone && !partyPhone) setPartyPhone(res.phone);
        if (res.place_of_supply) setPlaceOfSupply(res.place_of_supply);

        // Auto-sync Shipping Address
        if (shippingSameAsBilling) {
          if (res.address) setShippingAddress(res.address);
          if (res.name) setShippingName(res.name);
        } else {
          if (!shippingAddress && res.address) setShippingAddress(res.address);
          if (!shippingName && res.name) setShippingName(res.name);
        }

        if (res.source === 'local' && res.party) {
          setSelectedPartyId(res.party.id);
          setIsSavedInKhata(true);
          onToast(res.message || `Matched existing party "${res.party.name}" in Khata!`, 'success');
        } else {
          setIsSavedInKhata(false);
          onToast(res.message || 'GSTIN details fetched successfully!', 'success');
        }

        setFetchedGstinInfo({
          name: res.name,
          address: res.address,
          state: res.state_name,
          stateCode: res.state_code,
          status: res.status,
          city: res.city,
          pincode: res.pincode,
          pan: res.pan,
          source: res.source
        });
      } else {
        if (res.place_of_supply) {
          setPlaceOfSupply(res.place_of_supply);
          setFetchedGstinInfo({
            name: '',
            address: '',
            state: res.state_name,
            stateCode: res.state_code,
            status: res.status,
            pan: res.pan,
            source: 'state_detected'
          });
          onToast(res.message || 'Could not fetch details online. Please enter manually.', 'error');
        } else {
          onToast(res.message || 'Invalid GSTIN format. Please enter a valid 15-character GSTIN.', 'error');
        }
      }
    } catch (err: any) {
      onToast(err?.message || 'Failed to fetch GSTIN details. Please enter manually.', 'error');
    } finally {
      setIsFetchingGstin(false);
    }
  };

  // Instant Save Fetched Party to Parties & Khata (#5)
  const handleSaveFetchedPartyToKhata = () => {
    if (!partyName.trim() || partyName.trim().toLowerCase() === 'cash customer') {
      onToast('Please enter a valid Customer / Party Name before saving.', 'error');
      return;
    }
    try {
      const savedParty = partyService.saveParty({
        name: partyName.trim(),
        phone: partyPhone.trim() || '',
        address: partyAddress.trim() || '',
        gstin: partyGstin.trim().toUpperCase() || '',
        party_type: 'Customer',
        opening_balance: 0,
        notes: `Auto-saved from GST Tax Invoice (${placeOfSupply || 'GST'})`
      });
      onRefresh();
      setSelectedPartyId(savedParty.id);
      setIsSavedInKhata(true);
      onToast(`Party "${savedParty.name}" permanently saved to Parties & Khata (#5)!`, 'success');
    } catch (err: any) {
      onToast('Failed to save party: ' + (err?.message || 'Unknown error'), 'error');
    }
  };

  // 1-Click GSTIN Fetch Handler for Add Party Modal
  const handleFetchNewPartyGstin = async (gstinVal: string) => {
    const clean = gstinVal.trim().toUpperCase();
    if (!clean) {
      onToast('Please enter a GSTIN number.', 'error');
      return;
    }
    setIsFetchingGstin(true);
    try {
      const res = await gstinService.fetchGstinDetails(clean, settings.gstin_api_key);
      if (res.success) {
        if (res.name) setNewPartyName(res.name);
        if (res.address) setNewPartyAddress(res.address);
        if (res.phone && !newPartyPhone) setNewPartyPhone(res.phone);
        onToast(res.message || 'GSTIN details fetched successfully!', 'success');
      } else {
        if (res.state_name) {
          onToast(res.message || `State detected: ${res.state_name}`, 'error');
        } else {
          onToast(res.message || 'Invalid GSTIN format.', 'error');
        }
      }
    } catch (e: any) {
      onToast(e?.message || 'Error fetching GSTIN', 'error');
    } finally {
      setIsFetchingGstin(false);
    }
  };

  // Subsequent Due Payment Collection Handlers
  const handleOpenDuePaymentModal = (inv: Invoice) => {
    setCollectingInvoice(inv);
    setDueCollectAmount(inv.balance_due);
    setDueCollectDate(new Date().toISOString().slice(0, 10));
    setDueCollectMode('Cash');
    setDueCollectNotes('');
    setShowDuePaymentModal(true);
  };

  const handleConfirmDuePayment = async () => {
    if (!collectingInvoice) return;
    const amount = Number(dueCollectAmount);
    if (!amount || amount <= 0) {
      await dialogService.alert('Please enter a valid payment amount');
      return;
    }

    try {
      const updatedInv = salesService.recordInvoiceDuePayment({
        invoice_id: collectingInvoice.id,
        amount,
        payment_date: dueCollectDate,
        payment_mode: dueCollectMode,
        notes: dueCollectNotes
      });
      setSavedInvoicesList(salesService.getInvoices());
      onRefresh();
      setShowDuePaymentModal(false);
      const prevBal = collectingInvoice.balance_due;
      const remBal = Math.max(0, Number((prevBal - amount).toFixed(2)));
      setCollectingInvoice(null);
      onToast(`Due payment of ₹${amount} recorded on ${dueCollectDate}!`, 'success');

      // Generate & open Acknowledgement Receipt Modal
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
        notes: dueCollectNotes || 'Subsequent Due Collection',
        receipt_type: 'DUE_COLLECTION'
      };
      setPrintedReceipt(rec);
    } catch (e: any) {
      onToast(`Failed to record payment: ${e.message}`, 'error');
    }
  };

  // Subtotals & Grand Total Calculations
  const isTaxInvoice = billingMode === 'TAX_INVOICE';
  const itemsGrossTotal = items.reduce((sum, it) => sum + (it.total || 0), 0);
  const discountAmount =
    discountType === 'PERCENT'
      ? (itemsGrossTotal * (discountVal || 0)) / 100
      : (discountVal || 0);

  const totalReturnAmount = useMemo(() => {
    const listTotal = returnItems.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
    const directTotal = Number(adHocReturnAmount) || 0;
    return Number((listTotal + directTotal).toFixed(2));
  }, [returnItems, adHocReturnAmount]);

  const rawGrandTotal = Number((itemsGrossTotal - discountAmount - totalReturnAmount).toFixed(2));
  const roundOff = enableRoundOff && rawGrandTotal !== 0 ? Number((Math.round(rawGrandTotal) - rawGrandTotal).toFixed(2)) : 0;
  const currentItemsGrandTotal = enableRoundOff && rawGrandTotal !== 0 ? Math.round(rawGrandTotal) : Number(rawGrandTotal.toFixed(2));

  // Compute Taxable, CGST, SGST from line items
  let totalTaxableBeforeDisc = 0;
  let totalCgstBeforeDisc = 0;
  let totalSgstBeforeDisc = 0;
  let totalTaxBeforeDisc = 0;

  items.forEach((it) => {
    const qty = it.quantity || 1;
    const rate = it.bundled_rate || it.rate || 0;
    const disc = it.discount || 0;
    const gstRate = it.gst_rate || 18;
    const isIncl = it.tax_inclusive !== false;

    const calc = calculateLineItemTax(qty, rate, disc, gstRate, isIncl, isTaxInvoice);
    totalTaxableBeforeDisc += calc.taxableAmount;
    totalCgstBeforeDisc += calc.cgstAmount;
    totalSgstBeforeDisc += calc.sgstAmount;
    totalTaxBeforeDisc += calc.totalGstAmount;
  });

  // Scale if there is an invoice-level discount
  const discountScale = itemsGrossTotal > 0 ? Math.max(0, (itemsGrossTotal - discountAmount) / itemsGrossTotal) : 1;
  const taxableAmount = Number((totalTaxableBeforeDisc * discountScale).toFixed(2));
  const cgst = Number((totalCgstBeforeDisc * discountScale).toFixed(2));
  const sgst = Number((totalSgstBeforeDisc * discountScale).toFixed(2));
  const totalTax = isTaxInvoice ? Number((cgst + sgst).toFixed(2)) : 0;

  const subtotal = isTaxInvoice ? taxableAmount : itemsGrossTotal;

  // Module #2: Settlement Checkboxes Calculations
  // 1. Previous Due Addition
  const previousDueToAdd = includePreviousDue && previousDue > 0 ? previousDue : 0;
  const combinedPayable = currentItemsGrandTotal + previousDueToAdd;

  // 2. Advance Credit Deduction
  const advanceDeduction =
    deductAdvanceCredit && partyAdvance > 0 && currentItemsGrandTotal > 0
      ? Math.min(partyAdvance, currentItemsGrandTotal)
      : 0;

  const netPayableToday = combinedPayable < 0 ? combinedPayable : Math.max(0, combinedPayable - advanceDeduction);

  // Amount Paid & Balance Due
  const effectivePaid = amountPaid === '' ? (netPayableToday < 0 ? 0 : netPayableToday) : Number(amountPaid);
  const totalCreditApplied = effectivePaid + advanceDeduction;
  const balanceDue = combinedPayable < 0 ? combinedPayable - effectivePaid : Math.max(0, combinedPayable - totalCreditApplied);
  const paymentStatus =
    currentItemsGrandTotal < 0
      ? 'PAID'
      : balanceDue <= 0.01
      ? 'PAID'
      : totalCreditApplied > 0
      ? 'PARTIAL'
      : 'UNPAID';

  // Total Cost Price and Margin (Visible to Shop Owner / Admin only on screen!)
  // Direct Gross Profit strictly as (Selling Rate - Purchase Price) * Qty - Discount (ignoring GST splits)
  const totalCostPrice = items.reduce((sum, it) => sum + ((Number(it.quantity) || 0) * (Number(it.cost_price) || 0)), 0);
  const totalGrossMargin = items.reduce((sum, it) => {
    const qty = Number(it.quantity) || 0;
    const sellRate = Number(it.bundled_rate) || Number(it.rate) || 0;
    const cost = Number(it.cost_price) || 0;
    const lineDiscount = Number(it.discount) || 0;
    return sum + ((sellRate - cost) * qty - lineDiscount);
  }, 0) - (Number(discountAmount) || 0) - (totalReturnAmount * 0.15);
  const marginPercentage = totalCostPrice > 0 ? (totalGrossMargin / totalCostPrice) * 100 : 0;

  const buildCurrentInvoice = (isDraft = false): Invoice => {
    const validItems = items.filter((it) => it.product_name && it.quantity > 0);

    const resolvedParty = selectedPartyId
      ? (parties.find((p) => p.id === selectedPartyId) || partyService.getPartyById(selectedPartyId))
      : null;

    const finalPartyName = (partyName && partyName.trim() && partyName.trim() !== 'Cash Customer')
      ? partyName.trim()
      : (resolvedParty?.name || (partyName.trim() ? partyName.trim() : 'Cash Customer'));

    const finalPartyPhone = partyPhone.trim() || resolvedParty?.phone || '';
    const finalPartyAddress = partyAddress.trim() || resolvedParty?.address || '';
    const finalPartyGstin = partyGstin.trim() || resolvedParty?.gstin || (billingMode === 'TAX_INVOICE' ? 'Unregistered' : '');

    const isCustomShipping = billingMode === 'TAX_INVOICE' && !shippingSameAsBilling;
    const finalShippingAddress =
      isCustomShipping && shippingAddress.trim()
        ? shippingAddress.trim()
        : (shippingSameAsBilling ? 'Same as Billing Address' : (finalPartyAddress || undefined));
    const finalShippingName =
      isCustomShipping && shippingName.trim()
        ? shippingName.trim()
        : finalPartyName;
    const finalShippingPhone =
      isCustomShipping && shippingPhone.trim()
        ? shippingPhone.trim()
        : finalPartyPhone;

    const finalFollowUpDate =
      billingMode === 'ESTIMATE' && enableEstimateReminder && estimateReminderCustomDate
        ? estimateReminderCustomDate
        : undefined;

    const finalFollowUpNote =
      billingMode === 'ESTIMATE' && enableEstimateReminder && estimateReminderNote.trim()
        ? estimateReminderNote.trim()
        : undefined;

    return {
      id: 'inv_preview_' + Date.now(),
      invoice_type: billingMode,
      invoice_number: invoiceNumber || 'PREVIEW',
      date,
      due_date: dueDate || undefined,
      due_amount: balanceDue,
      is_draft: isDraft,
      party_id: selectedPartyId || undefined,
      party_name: finalPartyName,
      party_phone: finalPartyPhone,
      party_address: finalPartyAddress,
      party_gstin: finalPartyGstin,
      place_of_supply: placeOfSupply || `${settings.state_name || 'West Bengal'} (${settings.state_code || '19'})`,
      shipping_name: finalShippingName,
      shipping_phone: finalShippingPhone,
      shipping_address: finalShippingAddress,
      follow_up_date: finalFollowUpDate,
      follow_up_note: finalFollowUpNote,
      follow_up_dismissed: 0,
      subtotal,
      discount_type: discountType,
      discount_val: discountVal,
      discount_amount: discountAmount,
      cgst_amount: cgst,
      sgst_amount: sgst,
      igst_amount: 0,
      total_tax: totalTax,
      round_off: roundOff,
      grand_total: currentItemsGrandTotal,
      return_amount: totalReturnAmount,
      return_items: returnItems,
      return_items_json: returnItems.length > 0 ? JSON.stringify(returnItems) : '',
      return_notes: returnNotes,
      previous_due_added: previousDueToAdd,
      amount_paid: totalCreditApplied,
      balance_due: balanceDue,
      payment_status: isDraft ? 'DRAFT' : paymentStatus,
      payment_mode: paymentMode,
      notes: [
        notes,
        previousDueToAdd > 0 ? `Includes ₹${previousDueToAdd.toFixed(2)} Previous Due Settlement` : '',
        advanceDeduction > 0 ? `Adjusted ₹${advanceDeduction.toFixed(2)} from Advance Balance` : '',
      ]
        .filter(Boolean)
        .join(' | '),
      items: validItems.length > 0 ? validItems : items,
      created_at: new Date().toISOString()
    };
  };

  const handlePreviewBill = async () => {
    const validItems = items.filter((it) => it.product_name && it.quantity > 0);
    if (validItems.length === 0 && totalReturnAmount <= 0) {
      await dialogService.alert('Please add at least one line item or a return item to preview');
      return;
    }
    const preview = buildCurrentInvoice(false);
    setPrintedInvoice(preview);
  };

  const handleEditDraft = (draft: Invoice) => {
    setEditingDraftId(draft.id);
    setBillingMode(draft.invoice_type);
    setInvoiceNumber(draft.invoice_number);
    setDate(draft.date);
    setDueDate(draft.due_date || '');
    setSelectedPartyId(draft.party_id || '');
    setPartyName(draft.party_name);
    setPartyPhone(draft.party_phone || '');
    setPartyAddress(draft.party_address || '');
    setPartyGstin(draft.party_gstin || '');
    setPlaceOfSupply(draft.place_of_supply || '');
    if (draft.shipping_address) {
      setShippingSameAsBilling(draft.shipping_address === draft.party_address && !draft.shipping_name);
      setShippingName(draft.shipping_name || '');
      setShippingPhone(draft.shipping_phone || '');
      setShippingAddress(draft.shipping_address);
    } else {
      setShippingSameAsBilling(true);
      setShippingName('');
      setShippingPhone('');
      setShippingAddress('');
    }
    if (draft.follow_up_date) {
      setEnableEstimateReminder(true);
      setEstimateReminderCustomDate(draft.follow_up_date);
      setEstimateReminderNote(draft.follow_up_note || '');
    } else {
      setEnableEstimateReminder(false);
      setEstimateReminderNote('');
    }
    setDiscountType(draft.discount_type || 'FLAT');
    setDiscountVal(draft.discount_val || 0);
    setReturnItems(draft.return_items || (draft.return_items_json ? JSON.parse(draft.return_items_json) : []));
    setAdHocReturnAmount(draft.return_amount ? draft.return_amount : '');
    setReturnNotes(draft.return_notes || '');
    setAmountPaid(draft.amount_paid > 0 ? draft.amount_paid : '');
    setPaymentMode((draft.payment_mode as any) || 'Cash');
    setNotes(draft.notes || '');
    setItems(draft.items && draft.items.length > 0 ? draft.items : []);
    setShowOrderHistory(false);
    onToast(`Draft #${draft.invoice_number} loaded into billing for editing`, 'success');
  };

  const handleCancelEditDraft = () => {
    setEditingDraftId(null);
    setInvoiceNumber(settingsService.getNextInvoiceNumber(billingMode));
    setReturnItems([]);
    setAdHocReturnAmount('');
    setReturnNotes('');
    setAmountPaid('');
    setDueDate('');
    setShippingSameAsBilling(true);
    setShippingAddress('');
    setEnableEstimateReminder(false);
    setEstimateReminderNote('');
    setItems([]);
    addItemRow();
    onToast('Draft editing canceled. Ready for new bill.', 'success');
  };

  const handleEditFinalizedInvoice = (inv: Invoice) => {
    setEditingDraftId(null);
    setEditingFinalizedId(inv.id);
    setBillingMode(inv.invoice_type);
    setInvoiceNumber(inv.invoice_number);
    setDate(inv.date);
    setDueDate(inv.due_date || '');
    setSelectedPartyId(inv.party_id || '');
    setPartyName(inv.party_name);
    setPartyPhone(inv.party_phone || '');
    setPartyAddress(inv.party_address || '');
    setPartyGstin(inv.party_gstin || '');
    setPlaceOfSupply(inv.place_of_supply || '');
    if (inv.shipping_address) {
      setShippingSameAsBilling(inv.shipping_address === inv.party_address && !inv.shipping_name);
      setShippingName(inv.shipping_name || '');
      setShippingPhone(inv.shipping_phone || '');
      setShippingAddress(inv.shipping_address);
    } else {
      setShippingSameAsBilling(true);
      setShippingName('');
      setShippingPhone('');
      setShippingAddress('');
    }
    setDiscountType(inv.discount_type || 'FLAT');
    setDiscountVal(inv.discount_val || 0);
    setReturnItems(inv.return_items || (inv.return_items_json ? JSON.parse(inv.return_items_json) : []));
    setAdHocReturnAmount(inv.return_amount ? inv.return_amount : '');
    setReturnNotes(inv.return_notes || '');
    setAmountPaid(inv.amount_paid !== undefined ? inv.amount_paid : '');
    setPaymentMode((inv.payment_mode as any) || 'Cash');
    setNotes(inv.notes || '');
    setItems(inv.items && inv.items.length > 0 ? inv.items : []);
    setShowOrderHistory(false);
    onToast(`Bill #${inv.invoice_number} loaded for in-place editing`, 'success');
  };

  const handleCancelEditFinalized = () => {
    setEditingFinalizedId(null);
    if (onClearEditingInvoice) onClearEditingInvoice();
    setInvoiceNumber(settingsService.getNextInvoiceNumber(billingMode));
    setReturnItems([]);
    setAdHocReturnAmount('');
    setReturnNotes('');
    setAmountPaid('');
    setDueDate('');
    setShippingSameAsBilling(true);
    setShippingAddress('');
    setItems([]);
    addItemRow();
    onToast('In-place bill editing canceled. Ready for new bill.', 'success');
  };

  useEffect(() => {
    if (editingInvoiceId) {
      const inv = salesService.getInvoiceById(editingInvoiceId);
      if (inv) {
        handleEditFinalizedInvoice(inv);
      }
    }
  }, [editingInvoiceId]);

  const handleSaveDraft = async () => {
    const validItems = items.filter((it) => it.product_name && it.quantity > 0);
    if (validItems.length === 0) {
      await dialogService.alert('Please add at least one line item to save as draft');
      return;
    }

    try {
      const finalNotes = [
        notes,
        previousDueToAdd > 0 ? `Includes ₹${previousDueToAdd.toFixed(2)} Previous Due Settlement` : '',
        advanceDeduction > 0 ? `Adjusted ₹${advanceDeduction.toFixed(2)} from Advance Balance` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const resolvedParty = selectedPartyId
        ? (parties.find((p) => p.id === selectedPartyId) || partyService.getPartyById(selectedPartyId))
        : null;

      const finalPartyName = (partyName && partyName.trim() && partyName.trim() !== 'Cash Customer')
        ? partyName.trim()
        : (resolvedParty?.name || (partyName.trim() ? partyName.trim() : 'Cash Customer'));

      const finalPartyPhone = partyPhone.trim() || resolvedParty?.phone || '';
      const finalPartyAddress = partyAddress.trim() || resolvedParty?.address || '';
      const finalPartyGstin = partyGstin.trim() || resolvedParty?.gstin || (billingMode === 'TAX_INVOICE' ? 'Unregistered' : '');

      const isCustomShipping = billingMode === 'TAX_INVOICE' && !shippingSameAsBilling;
      const finalShippingAddress =
        isCustomShipping && shippingAddress.trim()
          ? shippingAddress.trim()
          : (shippingSameAsBilling ? 'Same as Billing Address' : (finalPartyAddress || undefined));
      const finalShippingName =
        isCustomShipping && shippingName.trim()
          ? shippingName.trim()
          : finalPartyName;
      const finalShippingPhone =
        isCustomShipping && shippingPhone.trim()
          ? shippingPhone.trim()
          : finalPartyPhone;

      const finalFollowUpDate =
        billingMode === 'ESTIMATE' && enableEstimateReminder && estimateReminderCustomDate
          ? estimateReminderCustomDate
          : undefined;

      const finalFollowUpNote =
        billingMode === 'ESTIMATE' && enableEstimateReminder && estimateReminderNote.trim()
          ? estimateReminderNote.trim()
          : undefined;

      if (editingDraftId) {
        const updated = salesService.updateDraft(editingDraftId, {
          invoice_type: billingMode,
          invoice_number: invoiceNumber,
          date,
          due_date: dueDate || undefined,
          due_amount: balanceDue,
          party_id: selectedPartyId || undefined,
          party_name: finalPartyName,
          party_phone: finalPartyPhone,
          party_address: finalPartyAddress,
          party_gstin: finalPartyGstin,
          place_of_supply: placeOfSupply || `${settings.state_name || 'West Bengal'} (${settings.state_code || '19'})`,
          shipping_name: finalShippingName,
          shipping_phone: finalShippingPhone,
          shipping_address: finalShippingAddress,
          follow_up_date: finalFollowUpDate,
          follow_up_note: finalFollowUpNote,
          follow_up_dismissed: 0,
          subtotal,
          discount_type: discountType,
          discount_val: discountVal,
          discount_amount: discountAmount,
          cgst_amount: cgst,
          sgst_amount: sgst,
          igst_amount: 0,
          total_tax: totalTax,
          round_off: roundOff,
          grand_total: currentItemsGrandTotal,
          return_amount: totalReturnAmount,
          return_items: returnItems,
          return_items_json: returnItems.length > 0 ? JSON.stringify(returnItems) : '',
          return_notes: returnNotes,
          amount_paid: totalCreditApplied,
          balance_due: balanceDue,
          payment_mode: paymentMode,
          notes: finalNotes,
          items: validItems,
        });

        onToast(`Draft bill #${updated.invoice_number} updated successfully!`, 'success');
        setEditingDraftId(null);
      } else {
        const createdDraft = salesService.createInvoice({
          invoice_type: billingMode,
          invoice_number: invoiceNumber,
          date,
          due_date: dueDate || undefined,
          due_amount: balanceDue,
          is_draft: true,
          party_id: selectedPartyId || undefined,
          party_name: finalPartyName,
          party_phone: finalPartyPhone,
          party_address: finalPartyAddress,
          party_gstin: finalPartyGstin,
          place_of_supply: placeOfSupply || `${settings.state_name || 'West Bengal'} (${settings.state_code || '19'})`,
          shipping_name: finalShippingName,
          shipping_phone: finalShippingPhone,
          shipping_address: finalShippingAddress,
          follow_up_date: finalFollowUpDate,
          follow_up_note: finalFollowUpNote,
          follow_up_dismissed: 0,
          subtotal,
          discount_type: discountType,
          discount_val: discountVal,
          discount_amount: discountAmount,
          cgst_amount: cgst,
          sgst_amount: sgst,
          igst_amount: 0,
          total_tax: totalTax,
          round_off: roundOff,
          grand_total: currentItemsGrandTotal,
          return_amount: totalReturnAmount,
          return_items: returnItems,
          return_items_json: returnItems.length > 0 ? JSON.stringify(returnItems) : '',
          return_notes: returnNotes,
          previous_due_added: previousDueToAdd,
          amount_paid: totalCreditApplied,
          balance_due: balanceDue,
          payment_status: 'DRAFT',
          payment_mode: paymentMode,
          notes: finalNotes,
          items: validItems,
        });

        onToast(`Draft bill #${createdDraft.invoice_number} saved! (No inventory deducted)`, 'success');
      }

      setSavedInvoicesList(salesService.getInvoices());
      onRefresh();
      setInvoiceNumber(settingsService.getNextInvoiceNumber(billingMode));
      setAmountPaid('');
      setDueDate('');
      setShippingSameAsBilling(true);
      setShippingAddress('');
      setEnableEstimateReminder(false);
      setEstimateReminderNote('');
      setItems([]);
      addItemRow();
    } catch (err: any) {
      onToast('Error saving draft: ' + err.message, 'error');
    }
  };

  const handleFinalizeDraft = (draftId: string) => {
    try {
      const finalized = salesService.finalizeDraft(draftId);
      onToast(`Draft #${finalized.invoice_number} finalized and committed! Inventory stock deducted.`, 'success');
      if (editingDraftId === draftId) setEditingDraftId(null);
      setSavedInvoicesList(salesService.getInvoices());
      onRefresh();
      setPrintedInvoice(finalized);
    } catch (e: any) {
      onToast('Failed to finalize draft: ' + e.message, 'error');
    }
  };

  const handleConfirmDeleteInvoice = () => {
    if (!invoiceToDelete) return;
    try {
      const snapshot = salesService.getInvoiceSnapshot(invoiceToDelete.id);
      const invNum = invoiceToDelete.invoice_number;
      salesService.deleteInvoice(invoiceToDelete.id);
      if (editingDraftId === invoiceToDelete.id) setEditingDraftId(null);
      if (snapshot) {
        undoService.push({
          type: 'DELETE_INVOICE',
          description: `Deleted Invoice #${invNum}`,
          undo: () => {
            salesService.restoreInvoice(snapshot);
            onRefresh();
            setSavedInvoicesList(salesService.getInvoices());
          },
        });
      }
      setSavedInvoicesList(salesService.getInvoices());
      onRefresh();
      onToast(`Invoice #${invNum} deleted. Stock & ledger reversed. (Press Ctrl+Z to undo)`, 'success');
      setInvoiceToDelete(null);
    } catch (err: any) {
      onToast('Failed to delete invoice: ' + err.message, 'error');
    }
  };

  const handleSaveBill = async (action: 'save' | 'print') => {
    const validItems = items.filter((it) => it.product_name && it.quantity > 0);
    if (validItems.length === 0 && totalReturnAmount <= 0) {
      await dialogService.alert('Please add at least one line item or a return item');
      return;
    }

    // Check duplicate invoice number only when creating new or updating draft (not when editing finalized invoice in-place)
    if (!editingFinalizedId && salesService.isInvoiceNumberTaken(invoiceNumber, editingDraftId || undefined)) {
      await dialogService.alert(`Invoice number "${invoiceNumber}" is already in use by an existing finalized bill. Please change the invoice number to a unique number.`);
      return;
    }

    try {
      if (editingDraftId) {
        salesService.deleteInvoice(editingDraftId);
        setEditingDraftId(null);
      }

      const finalNotes = [
        notes,
        previousDueToAdd > 0 ? `Includes ₹${previousDueToAdd.toFixed(2)} Previous Due Settlement` : '',
        advanceDeduction > 0 ? `Adjusted ₹${advanceDeduction.toFixed(2)} from Advance Balance` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const resolvedParty = selectedPartyId
        ? (parties.find((p) => p.id === selectedPartyId) || partyService.getPartyById(selectedPartyId))
        : null;

      const finalPartyName = (partyName && partyName.trim() && partyName.trim() !== 'Cash Customer')
        ? partyName.trim()
        : (resolvedParty?.name || (partyName.trim() ? partyName.trim() : 'Cash Customer'));

      const finalPartyPhone = partyPhone.trim() || resolvedParty?.phone || '';
      const finalPartyAddress = partyAddress.trim() || resolvedParty?.address || '';
      const finalPartyGstin = partyGstin.trim() || resolvedParty?.gstin || (billingMode === 'TAX_INVOICE' ? 'Unregistered' : '');

      const isCustomShipping = billingMode === 'TAX_INVOICE' && !shippingSameAsBilling;
      const finalShippingAddress =
        isCustomShipping && shippingAddress.trim()
          ? shippingAddress.trim()
          : (shippingSameAsBilling ? 'Same as Billing Address' : (finalPartyAddress || undefined));
      const finalShippingName =
        isCustomShipping && shippingName.trim()
          ? shippingName.trim()
          : finalPartyName;
      const finalShippingPhone =
        isCustomShipping && shippingPhone.trim()
          ? shippingPhone.trim()
          : finalPartyPhone;

      const finalFollowUpDate =
        billingMode === 'ESTIMATE' && enableEstimateReminder && estimateReminderCustomDate
          ? estimateReminderCustomDate
          : undefined;

      const finalFollowUpNote =
        billingMode === 'ESTIMATE' && enableEstimateReminder && estimateReminderNote.trim()
          ? estimateReminderNote.trim()
          : undefined;

      if (editingFinalizedId) {
        const updated = salesService.updateFinalizedInvoice(editingFinalizedId, {
          invoice_type: billingMode,
          invoice_number: invoiceNumber,
          date,
          due_date: dueDate || undefined,
          due_amount: balanceDue,
          party_id: selectedPartyId || undefined,
          party_name: finalPartyName,
          party_phone: finalPartyPhone,
          party_address: finalPartyAddress,
          party_gstin: finalPartyGstin,
          place_of_supply: placeOfSupply || `${settings.state_name || 'West Bengal'} (${settings.state_code || '19'})`,
          shipping_name: finalShippingName,
          shipping_phone: finalShippingPhone,
          shipping_address: finalShippingAddress,
          follow_up_date: finalFollowUpDate,
          follow_up_note: finalFollowUpNote,
          follow_up_dismissed: 0,
          subtotal,
          discount_type: discountType,
          discount_val: discountVal,
          discount_amount: discountAmount,
          cgst_amount: cgst,
          sgst_amount: sgst,
          igst_amount: 0,
          total_tax: totalTax,
          round_off: roundOff,
          grand_total: currentItemsGrandTotal,
          return_amount: totalReturnAmount,
          return_items: returnItems,
          return_items_json: returnItems.length > 0 ? JSON.stringify(returnItems) : '',
          return_notes: returnNotes,
          previous_due_added: previousDueToAdd,
          amount_paid: totalCreditApplied,
          balance_due: balanceDue,
          payment_status: paymentStatus,
          payment_mode: paymentMode,
          notes: finalNotes,
          items: validItems,
        });

        if (selectedPartyId && dueDate && balanceDue > 0) {
          partyService.updatePartyDueSchedule(selectedPartyId, dueDate, balanceDue);
        }

        onToast(
          `${
            billingMode === 'TAX_INVOICE'
              ? 'Tax Invoice'
              : billingMode === 'ORDER'
              ? 'Order'
              : billingMode === 'ESTIMATE'
              ? 'Estimate'
              : 'Sales Invoice'
          } #${updated.invoice_number} updated in-place successfully!`,
          'success'
        );

        if (action === 'print') {
          setPrintedInvoice(updated);
        }

        setEditingFinalizedId(null);
        if (onClearEditingInvoice) onClearEditingInvoice();
        onRefresh();
        setSavedInvoicesList(salesService.getInvoices());
        setInvoiceNumber(settingsService.getNextInvoiceNumber(billingMode));
        setSelectedPartyId('');
        setPartyName('Cash Customer');
        setPartyPhone('');
        setPartyAddress('');
        setPartyGstin('');
        setReturnItems([]);
        setAdHocReturnAmount('');
        setReturnNotes('');
        setAmountPaid('');
        setDueDate('');
        setShippingSameAsBilling(true);
        setShippingAddress('');
        setEnableEstimateReminder(false);
        setEstimateReminderNote('');
        setIncludePreviousDue(false);
        setDeductAdvanceCredit(true);
        setPlaceOfSupply('');
        setFetchedGstinInfo(null);
        setIsSavedInKhata(false);
        setItems([]);
        addItemRow();
        return;
      }

      const created = salesService.createInvoice({
        invoice_type: billingMode,
        invoice_number: invoiceNumber,
        date,
        due_date: dueDate || undefined,
        due_amount: balanceDue,
        is_draft: false,
        party_id: selectedPartyId || undefined,
        party_name: finalPartyName,
        party_phone: finalPartyPhone,
        party_address: finalPartyAddress,
        party_gstin: finalPartyGstin,
        place_of_supply: placeOfSupply || `${settings.state_name || 'West Bengal'} (${settings.state_code || '19'})`,
        shipping_name: finalShippingName,
        shipping_phone: finalShippingPhone,
        shipping_address: finalShippingAddress,
        follow_up_date: finalFollowUpDate,
        follow_up_note: finalFollowUpNote,
        follow_up_dismissed: 0,
        subtotal,
        discount_type: discountType,
        discount_val: discountVal,
        discount_amount: discountAmount,
        cgst_amount: cgst,
        sgst_amount: sgst,
        igst_amount: 0,
        total_tax: totalTax,
        round_off: roundOff,
        grand_total: currentItemsGrandTotal,
        return_amount: totalReturnAmount,
        return_items: returnItems,
        return_items_json: returnItems.length > 0 ? JSON.stringify(returnItems) : '',
        return_notes: returnNotes,
        previous_due_added: previousDueToAdd,
        amount_paid: totalCreditApplied,
        balance_due: balanceDue,
        payment_status: paymentStatus,
        payment_mode: paymentMode,
        notes: finalNotes,
        items: validItems,
      });

      if (selectedPartyId && dueDate && balanceDue > 0) {
        partyService.updatePartyDueSchedule(selectedPartyId, dueDate, balanceDue);
      }

      onToast(
        `${
          billingMode === 'TAX_INVOICE'
            ? 'Tax Invoice'
            : billingMode === 'ORDER'
            ? 'Order'
            : billingMode === 'ESTIMATE'
            ? 'Estimate'
            : 'Sales Invoice'
        } #${created.invoice_number} generated successfully!`,
        'success'
      );

      if (action === 'print') {
        setPrintedInvoice(created);
      }

      onRefresh();
      setSavedInvoicesList(salesService.getInvoices());
      setInvoiceNumber(settingsService.getNextInvoiceNumber(billingMode));
      setSelectedPartyId('');
      setPartyName('Cash Customer');
      setPartyPhone('');
      setPartyAddress('');
      setPartyGstin('');
      setReturnItems([]);
      setAdHocReturnAmount('');
      setReturnNotes('');
      setAmountPaid('');
      setDueDate('');
      setShippingSameAsBilling(true);
      setShippingAddress('');
      setEnableEstimateReminder(false);
      setEstimateReminderNote('');
      setIncludePreviousDue(false);
      setDeductAdvanceCredit(true);
      setPlaceOfSupply('');
      setFetchedGstinInfo(null);
      setIsSavedInKhata(false);
      setItems([]);
      addItemRow();
    } catch (err: any) {
      onToast('Error creating invoice: ' + err.message, 'error');
    }
  };

  const handleConvertOrder = (orderId: string, targetType: 'SALES_INVOICE' | 'TAX_INVOICE') => {
    try {
      const converted = salesService.convertOrder(orderId, targetType);
      onToast(
        `Order converted to ${targetType === 'TAX_INVOICE' ? 'Tax Invoice' : 'Sales Invoice'} #${converted.invoice_number}! Stock deducted.`,
        'success'
      );
      setPrintedInvoice(converted);
      setShowOrderHistory(false);
      onRefresh();
      setSavedInvoicesList(salesService.getInvoices());
    } catch (err: any) {
      onToast('Conversion failed: ' + err.message, 'error');
    }
  };

  const handleConvertEstimate = (estimateId: string, targetType: 'SALES_INVOICE' | 'TAX_INVOICE') => {
    try {
      const converted = salesService.convertEstimate(estimateId, targetType);
      onToast(
        `Estimate converted to ${targetType === 'TAX_INVOICE' ? 'Tax Invoice' : 'Sales Invoice'} #${converted.invoice_number}! Stock deducted.`,
        'success'
      );
      setPrintedInvoice(converted);
      setShowOrderHistory(false);
      onRefresh();
      setSavedInvoicesList(salesService.getInvoices());
    } catch (err: any) {
      onToast('Estimate conversion failed: ' + err.message, 'error');
    }
  };

  // Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if any modal is active
      if (
        printedInvoice ||
        showShortcutsModal ||
        invoiceToDelete ||
        showAddPartyModal ||
        showInlineProductModal ||
        showOrderHistory ||
        showDuePaymentModal
      ) {
        if (e.key === 'Escape') {
          setShowAddPartyModal(false);
          setShowInlineProductModal(false);
          setInvoiceToDelete(null);
          setShowOrderHistory(false);
          setShowDuePaymentModal(false);
        }
        return;
      }

      const target = e.target as HTMLElement;
      const isInputFocused =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      // Ctrl+Q Add Row Shortcut: Unconditional capture-phase execution (never blocked by input focus)
      if (e.ctrlKey && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        e.stopPropagation();
        addItemRow();
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'i' && !isInputFocused) {
        e.preventDefault();
        const activeIdx = activeItemIndex !== null ? activeItemIndex : 0;
        handleOpenInlineProductModal(smartSearchQuery || '', activeIdx);
      } else if (((e.ctrlKey && e.key.toLowerCase() === 'u') || (e.altKey && e.key.toLowerCase() === 'p')) && !isInputFocused) {
        e.preventDefault();
        setShowAddPartyModal(true);
      } else if (e.ctrlKey && e.key.toLowerCase() === 'd' && !isInputFocused) {
        e.preventDefault();
        if (activeItemIndex !== null && items.length > 1) {
          removeItemRow(activeItemIndex);
        } else if (items.length > 1) {
          removeItemRow(items.length - 1);
        }
      } else if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveDraft();
      } else if ((e.ctrlKey && e.key === 'Enter') || e.key === 'F10') {
        e.preventDefault();
        handleSaveBill('print');
      } else if (e.ctrlKey && e.key.toLowerCase() === 'p' && !isInputFocused) {
        e.preventDefault();
        handlePreviewBill();
      } else if ((e.ctrlKey && e.key.toLowerCase() === 'f') || e.key === 'F2') {
        e.preventDefault();
        const targetIdx = activeItemIndex !== null ? activeItemIndex : 0;
        focusField(targetIdx, 'name');
      } else if ((e.ctrlKey && e.key.toLowerCase() === 'r') || e.key === 'F5') {
        e.preventDefault();
        onRefresh();
        setSavedInvoicesList(salesService.getInvoices());
        onToast('Catalog & saved invoices refreshed from SQLite', 'success');
      } else if (e.ctrlKey && e.key.toLowerCase() === 'b' && !isInputFocused) {
        e.preventDefault();
        setIsControlSidebarOpen((prev) => !prev);
      } else if (e.altKey && e.key === '1') {
        e.preventDefault();
        setBillingMode('SALES_INVOICE');
      } else if (e.altKey && e.key === '2') {
        e.preventDefault();
        setBillingMode('TAX_INVOICE');
      } else if (e.altKey && e.key === '3') {
        e.preventDefault();
        setBillingMode('ORDER');
      } else if (e.altKey && e.key === '4') {
        e.preventDefault();
        setBillingMode('ESTIMATE');
      } else if (e.key === 'Escape') {
        setShowSmartSearch(false);
        setShowAddPartyModal(false);
        setShowInlineProductModal(false);
        setInvoiceToDelete(null);
        setShowOrderHistory(false);
        setShowDuePaymentModal(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [
    activeItemIndex,
    items,
    billingMode,
    invoiceNumber,
    date,
    dueDate,
    selectedPartyId,
    partyName,
    partyPhone,
    partyAddress,
    partyGstin,
    discountType,
    discountVal,
    enableRoundOff,
    amountPaid,
    paymentMode,
    notes,
    editingDraftId,
    printedInvoice,
    showShortcutsModal,
    invoiceToDelete,
    includePreviousDue,
    deductAdvanceCredit,
    smartSearchQuery
  ]);

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-slate-100/70 dark:bg-slate-950">
      {/* Maximized Middle Area: Single-Line Party Bar + Full-Height Line Items Grid */}
      <div className="flex-1 min-w-0 h-full flex flex-col p-3 sm:p-4 gap-2.5 overflow-hidden">
        {/* Active Draft Editing Notification Banner */}
        {editingDraftId && (
          <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/80 p-3 px-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm animate-in fade-in">
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold flex-shrink-0">
                <Edit2 className="w-3.5 h-3.5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  Currently Editing Draft Bill #{invoiceNumber}
                </h4>
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                  Modify line items, quantities, or party info. Click <strong>"Update Draft"</strong> to save changes or <strong>"Save & Print"</strong> to finalize.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancelEditDraft}
              className="px-3 py-1 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-800 text-xs font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition cursor-pointer flex-shrink-0"
            >
              ✕ Cancel Editing / New Bill
            </button>
          </div>
        )}

        {/* Active Finalized Bill Editing Notification Banner */}
        {editingFinalizedId && (
          <div className="bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-700 p-3 px-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm animate-in fade-in">
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold flex-shrink-0">
                <Edit2 className="w-3.5 h-3.5" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-indigo-950 dark:text-indigo-200">
                  Editing Saved Bill #{invoiceNumber} In-Place (Locked Bill No.)
                </h4>
                <p className="text-[11px] text-indigo-800 dark:text-indigo-300">
                  Modifying this bill will overwrite the record under #{invoiceNumber}. Inventory stock delta and party Khata balances will recalculate automatically.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancelEditFinalized}
              className="px-3 py-1 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-800 text-xs font-bold text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition cursor-pointer flex-shrink-0"
            >
              ✕ Cancel Edit / New Bill
            </button>
          </div>
        )}

        {/* ROW 2: Single-Line Party Details Box */}
        <div className="bg-white dark:bg-slate-900 p-2.5 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-2">
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${billingMode === 'TAX_INVOICE' ? 'lg:grid-cols-6' : 'lg:grid-cols-5'} gap-2 text-xs items-end`}>
            {/* 1. Select Saved Party */}
            <div className="min-w-0">
              <div className="flex items-center justify-between mb-0.5">
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block truncate">
                  Select Saved Party
                </label>
                <button
                  type="button"
                  onClick={() => setShowAddPartyModal(true)}
                  title="Add New Customer / Party (Ctrl+U / Alt+P)"
                  className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-2.5 h-2.5" />
                  <span>New Party</span>
                </button>
              </div>
              <select
                value={selectedPartyId}
                onChange={(e) => handlePartySelect(e.target.value)}
                className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-xs truncate"
              >
                <option value="">Cash Customer (Walk-in)</option>
                <option value="__ADD_NEW__" className="text-indigo-600 font-bold">
                  + Add New Party...
                </option>
                {(parties || []).map((p) => {
                  const isAdvance = p.current_balance < -0.01;
                  const isDue = p.current_balance > 0.01;
                  const balTag = isAdvance
                    ? ` • [₹${Math.abs(p.current_balance)} Advance]`
                    : isDue
                    ? ` • [₹${p.current_balance} Due]`
                    : '';
                  const descTag = p.description ? ` — ${p.description.slice(0, 25)}` : '';
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.party_type}){descTag}{balTag}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* 2. Customer / Party Name */}
            <div className="min-w-0">
              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5 truncate">
                Customer / Party Name
              </label>
              <input
                type="text"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="Cash Customer (Walk-in)"
                className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-xs"
              />
            </div>

            {/* 3. Customer Phone */}
            <div className="min-w-0">
              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5 truncate">
                Customer Phone
              </label>
              <input
                type="text"
                value={partyPhone}
                onChange={(e) => setPartyPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
              />
            </div>

            {/* 4. Billing Address */}
            <div className="min-w-0">
              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5 truncate">
                Billing Address
              </label>
              <input
                type="text"
                value={partyAddress}
                onChange={(e) => setPartyAddress(e.target.value)}
                placeholder="Customer street / address"
                className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
              />
            </div>

            {/* 5. Customer GSTIN (Tax Invoice Only) */}
            {billingMode === 'TAX_INVOICE' && (
              <div className="min-w-0">
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider truncate">
                    Customer GSTIN
                  </label>
                  {placeOfSupply && (
                    <span className="text-[8px] font-semibold text-emerald-700 dark:text-emerald-300 truncate max-w-[90px]" title={placeOfSupply}>
                      📍 {placeOfSupply}
                    </span>
                  )}
                </div>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={partyGstin}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setPartyGstin(val);
                      if (val.length === 15) {
                        const valRes = gstinService.validateGstin(val);
                        if (valRes.valid && valRes.stateName && valRes.stateCode) {
                          setPlaceOfSupply(`${valRes.stateName} (Code: ${valRes.stateCode})`);
                        }
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && partyGstin.trim() && partyGstin.trim().toUpperCase() !== 'UNREGISTERED') {
                        e.preventDefault();
                        handleFetchGstin(partyGstin);
                      }
                    }}
                    placeholder="15-digit GSTIN"
                    maxLength={15}
                    className="w-full pl-2 pr-16 py-1 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50/30 dark:bg-emerald-950/20 text-slate-900 dark:text-white font-mono font-bold text-xs uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => handleFetchGstin(partyGstin)}
                    disabled={isFetchingGstin || !partyGstin.trim() || partyGstin.trim().toUpperCase() === 'UNREGISTERED'}
                    title="1-Click Fetch GST Details"
                    className="absolute right-0.5 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-[10px] shadow-2xs flex items-center gap-0.5 transition-all cursor-pointer"
                  >
                    {isFetchingGstin ? <RefreshCw className="w-2.5 h-2.5 animate-spin" /> : <Zap className="w-2.5 h-2.5" />}
                    <span>FETCH</span>
                  </button>
                </div>
              </div>
            )}

            {/* 6. Payment Due Date (Always present, inline!) */}
            <div className="min-w-0">
              <label className="text-[9px] font-bold text-rose-500 dark:text-rose-400 uppercase tracking-wider block mb-0.5 truncate">
                Payment Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-2 py-1 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50/30 dark:bg-rose-950/20 text-slate-900 dark:text-white font-medium text-xs"
              />
            </div>
          </div>

          {/* Extra row in Tax Invoice for Separate Shipping Address toggle and GST banner */}
          {billingMode === 'TAX_INVOICE' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-2">
                <Truck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <input
                  type="checkbox"
                  id="shipping_same_toggle"
                  checked={shippingSameAsBilling}
                  onChange={(e) => setShippingSameAsBilling(e.target.checked)}
                  className="w-3.5 h-3.5 text-blue-600 accent-blue-600 rounded cursor-pointer"
                />
                <label htmlFor="shipping_same_toggle" className="text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  Shipping Address same as Billing Address
                </label>
              </div>
              {!shippingSameAsBilling && (
                <span className="text-[10px] text-amber-600 font-semibold">
                  Custom delivery consignee/address active below
                </span>
              )}
            </div>
          )}

          {/* GSTIN Fetch Populated Status Banner */}
          {billingMode === 'TAX_INVOICE' && fetchedGstinInfo && (
            <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
              <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div className="text-emerald-900 dark:text-emerald-200 text-[11px]">
                    <span className="font-bold">
                      {fetchedGstinInfo.source === 'online'
                        ? '🌐 Live GSTIN Verified: '
                        : fetchedGstinInfo.source === 'local'
                        ? '📦 Khata Party Matched: '
                        : '📍 State Detected: '}
                    </span>
                    {fetchedGstinInfo.name ? <span className="font-semibold">{fetchedGstinInfo.name} • </span> : null}
                    <span>{fetchedGstinInfo.state} (Code: {fetchedGstinInfo.stateCode})</span>
                    {fetchedGstinInfo.status ? (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800/80 font-bold text-[10px] text-emerald-700 dark:text-emerald-300">
                        {fetchedGstinInfo.status}
                      </span>
                    ) : null}
                    {fetchedGstinInfo.pan ? (
                      <span className="ml-1.5 font-mono text-[10px] opacity-80">PAN: {fetchedGstinInfo.pan}</span>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!isSavedInKhata ? (
                    <button
                      type="button"
                      onClick={handleSaveFetchedPartyToKhata}
                      className="px-2.5 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      Save to Parties & Khata (#6)
                    </button>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1 bg-emerald-100 dark:bg-emerald-900/40 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-[11px]">
                      <Check className="w-3 h-3" /> Saved in Parties & Khata (#6)
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setFetchedGstinInfo(null)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs px-1 cursor-pointer"
                    title="Dismiss"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Clean settlements row (Previous Due & Advance Credit) */}
          {selectedParty && (previousDue > 0 || partyAdvance > 0) && (
            <div className="flex flex-wrap items-center gap-3 pt-1.5 border-t border-slate-100 dark:border-slate-800">
              {previousDue > 0 && (
                <div className="flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 px-2.5 py-1 rounded-xl shadow-2xs">
                  <input
                    type="checkbox"
                    id="include_prev_due_row"
                    checked={includePreviousDue}
                    onChange={(e) => setIncludePreviousDue(e.target.checked)}
                    className="w-3.5 h-3.5 text-amber-600 accent-amber-600 rounded cursor-pointer"
                  />
                  <label htmlFor="include_prev_due_row" className="text-xs font-bold text-amber-900 dark:text-amber-200 cursor-pointer flex items-center gap-1">
                    <span>Add Previous Due:</span>
                    <span className="px-1.5 py-0.2 rounded-md bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100 font-extrabold text-[10px]">
                      {formatCurrency(previousDue)} Due
                    </span>
                  </label>
                </div>
              )}

              {partyAdvance > 0 && (
                <div className="flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 px-2.5 py-1 rounded-xl shadow-2xs">
                  <input
                    type="checkbox"
                    id="deduct_advance_row"
                    checked={deductAdvanceCredit}
                    onChange={(e) => setDeductAdvanceCredit(e.target.checked)}
                    className="w-3.5 h-3.5 text-[#16a34a] accent-[#16a34a] rounded cursor-pointer"
                  />
                  <label htmlFor="deduct_advance_row" className="text-xs font-bold text-emerald-900 dark:text-emerald-200 cursor-pointer flex items-center gap-1">
                    <span>Deduct Advance:</span>
                    <span className="px-1.5 py-0.2 rounded-md bg-[#16a34a] text-white font-extrabold text-[10px] shadow-2xs">
                      {formatCurrency(partyAdvance)} Advance
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        {/* GST Tax Invoice Shipping Address Card (Strictly only in TAX_INVOICE mode) */}
        {billingMode === 'TAX_INVOICE' && (
          <div className="bg-white dark:bg-slate-900 p-3.5 px-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col gap-3 text-xs animate-in fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-blue-600 flex-shrink-0" />
                <input
                  type="checkbox"
                  id="shipping_same_toggle"
                  checked={shippingSameAsBilling}
                  onChange={(e) => setShippingSameAsBilling(e.target.checked)}
                  className="w-4 h-4 text-blue-600 accent-blue-600 rounded cursor-pointer"
                />
                <label htmlFor="shipping_same_toggle" className="font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  Shipping Address same as Default / Billing Address
                </label>
              </div>
              <span className="text-[10px] text-slate-400 font-medium">
                {shippingSameAsBilling ? 'Ship To mirrors Bill To' : 'Custom consignee & delivery site active'}
              </span>
            </div>

            {!shippingSameAsBilling && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Ship To / Consignee Name:
                  </label>
                  <input
                    type="text"
                    value={shippingName}
                    onChange={(e) => setShippingName(e.target.value)}
                    placeholder={partyName || 'Consignee Name'}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Ship To Phone:
                  </label>
                  <input
                    type="tel"
                    value={shippingPhone}
                    onChange={(e) => setShippingPhone(e.target.value)}
                    placeholder={partyPhone || 'Contact Number'}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Ship To Destination Address:
                  </label>
                  <input
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="Delivery site / destination address"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:border-blue-500"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Optional Follow-Up Reminder Setting Card (Strictly in ESTIMATE mode) */}
        {billingMode === 'ESTIMATE' && (
          <div className="bg-purple-50/70 dark:bg-purple-950/30 p-3.5 px-5 rounded-2xl border border-purple-200 dark:border-purple-800/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs animate-in fade-in">
            <div className="flex items-center gap-2.5">
              <Bell className="w-4 h-4 text-purple-600 flex-shrink-0" />
              <input
                type="checkbox"
                id="enable_estimate_reminder"
                checked={enableEstimateReminder}
                onChange={(e) => setEnableEstimateReminder(e.target.checked)}
                className="w-4 h-4 text-purple-600 accent-purple-600 rounded cursor-pointer"
              />
              <label htmlFor="enable_estimate_reminder" className="font-bold text-purple-900 dark:text-purple-200 cursor-pointer flex items-center gap-1.5">
                <span>Set Follow-Up Reminder for this Estimate</span>
              </label>
            </div>

            {enableEstimateReminder && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] text-purple-700 dark:text-purple-300 font-bold">Presets:</span>
                {[3, 7, 15, 30].map((days) => {
                  const target = new Date();
                  target.setDate(target.getDate() + days);
                  const targetStr = target.toISOString().slice(0, 10);
                  const isSelected = estimateReminderCustomDate === targetStr;
                  return (
                    <button
                      key={days}
                      type="button"
                      onClick={() => {
                        setEstimateReminderDays(days);
                        setEstimateReminderCustomDate(targetStr);
                      }}
                      className={`px-2 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        isSelected
                          ? 'bg-purple-600 text-white shadow-sm'
                          : 'bg-white dark:bg-slate-800 border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 hover:bg-purple-100'
                      }`}
                    >
                      +{days}d
                    </button>
                  );
                })}

                <input
                  type="date"
                  value={estimateReminderCustomDate}
                  onChange={(e) => setEstimateReminderCustomDate(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />

                <input
                  type="text"
                  value={estimateReminderNote}
                  onChange={(e) => setEstimateReminderNote(e.target.value)}
                  placeholder="Note (e.g. Call for approval)"
                  className="px-2.5 py-1 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium w-52"
                />
              </div>
            )}
          </div>
        )}

        {/* Maximized Full-Viewport Bill Items Grid Container */}
        <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {/* Header Toolbar */}
          <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <Receipt className="w-3.5 h-3.5" />
              </div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-xs text-slate-900 dark:text-slate-100">
                  Bill Line Items
                </h3>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenInlineProductModal('', activeItemIndex !== null ? activeItemIndex : 0)}
                title="Add New Inventory Item (Ctrl+I)"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 font-semibold text-xs shadow-2xs transition cursor-pointer"
              >
                <Plus className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                <span>+ New Item (Ctrl+I)</span>
              </button>
              <button
                type="button"
                onClick={addItemRow}
                title="Add Line Row (Ctrl+Q)"
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-2xs transition cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Row (Ctrl+Q)</span>
              </button>
            </div>
          </div>

          {/* Spacious Full-Height Line Items Table */}
          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin overflow-x-hidden w-full relative">
            <table className="w-full text-left text-xs table-fixed border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700 select-none">
                <tr>
                  {/* # Col */}
                  <th
                    style={{ width: `${colWidths.index}px` }}
                    className="relative py-2.5 px-2 text-center"
                  >
                    #
                    <div
                      onMouseDown={(e) => startColResize('index', e)}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 transition z-10"
                    />
                  </th>

                  {/* Name Col */}
                  <th
                    style={{ width: `${colWidths.name}px` }}
                    className="relative py-2.5 px-3"
                  >
                    Item Description & Pack
                    <div
                      onMouseDown={(e) => startColResize('name', e)}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 transition z-10"
                    />
                  </th>

                  {/* Qty Col */}
                  <th
                    style={{ width: `${colWidths.qty}px` }}
                    className="relative py-2.5 px-2 text-center"
                  >
                    Qty
                    <div
                      onMouseDown={(e) => startColResize('qty', e)}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 transition z-10"
                    />
                  </th>

                  {/* Cost Col */}
                  <th
                    style={{ width: `${colWidths.cost}px` }}
                    className="relative py-2.5 px-2 bg-blue-50/50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300 font-bold"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate">Cost (₹)</span>
                      <button
                        type="button"
                        onClick={togglePrivacy}
                        title="Toggle Cost Privacy"
                        className="text-blue-600 hover:text-blue-800 dark:hover:text-blue-300 transition cursor-pointer"
                      >
                        {isMasked ? <EyeOff className="w-3 h-3 text-amber-500" /> : <Eye className="w-3 h-3 opacity-60" />}
                      </button>
                    </div>
                    <div
                      onMouseDown={(e) => startColResize('cost', e)}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 transition z-10"
                    />
                  </th>

                  {/* Rate Col */}
                  <th
                    style={{ width: `${colWidths.rate}px` }}
                    className="relative py-2.5 px-2 text-right"
                  >
                    Rate (₹)
                    <div
                      onMouseDown={(e) => startColResize('rate', e)}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 transition z-10"
                    />
                  </th>

                  {/* Shade Col */}
                  <th
                    style={{ width: `${colWidths.shade}px` }}
                    className="relative py-2.5 px-3"
                  >
                    Color Code / Shade
                    <div
                      onMouseDown={(e) => startColResize('shade', e)}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 transition z-10"
                    />
                  </th>

                  {/* GST Col (Tax Invoice only) */}
                  {billingMode === 'TAX_INVOICE' && (
                    <th
                      style={{ width: `${colWidths.gst}px` }}
                      className="relative py-2.5 px-2 text-center"
                    >
                      GST %
                      <div
                        onMouseDown={(e) => startColResize('gst', e)}
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 transition z-10"
                      />
                    </th>
                  )}

                  {/* Total Col */}
                  <th
                    style={{ width: `${colWidths.total}px` }}
                    className="relative py-2.5 px-2 text-right"
                  >
                    Total (₹)
                    <div
                      onMouseDown={(e) => startColResize('total', e)}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 transition z-10"
                    />
                  </th>

                  {/* Actions Col */}
                  <th
                    style={{ width: `${colWidths.actions}px` }}
                    className="py-2.5 px-1 text-center"
                  ></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {items.map((it, idx) => {
                  const isActive = activeItemIndex === idx;

                  return (
                    <tr
                      key={it.id || idx}
                      onClick={() => {
                        setActiveItemIndex(idx);
                        if (it.is_paint_base) setIsToolboxOpen(true);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-blue-50/40 dark:bg-blue-950/20 ring-1 ring-inset ring-blue-500/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Row Index */}
                      <td
                        style={{ width: `${colWidths.index}px` }}
                        className="py-3 px-2 font-mono text-slate-400 text-center"
                      >
                        {idx + 1}
                      </td>

                      {/* Item Search & Autocomplete */}
                      <td
                        style={{ width: `${colWidths.name}px` }}
                        className="py-3 px-3 relative"
                      >
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <input
                              ref={(el) => (inputRefs.current[`${idx}_name`] = el)}
                              type="text"
                              value={it.product_name}
                              onFocus={() => {
                                setActiveItemIndex(idx);
                                setSmartSearchRowIndex(idx);
                                setSmartSearchQuery(it.product_name || '');
                                setSmartSearchHighlightIndex(0);
                                setShowSmartSearch(true);
                                if (it.is_paint_base) setIsToolboxOpen(true);
                              }}
                              onChange={(e) => {
                                updateItem(idx, { product_name: e.target.value });
                                setSmartSearchQuery(e.target.value);
                                setSmartSearchHighlightIndex(0);
                                setShowSmartSearch(true);
                                setSmartSearchRowIndex(idx);
                              }}
                              onKeyDown={(e) => {
                                if (showSmartSearch) {
                                  if (e.key === 'ArrowDown') {
                                    e.preventDefault();
                                    setSmartSearchHighlightIndex((prev) => Math.min(filteredProducts.length - 1, prev + 1));
                                    return;
                                  } else if (e.key === 'ArrowUp') {
                                    e.preventDefault();
                                    setSmartSearchHighlightIndex((prev) => Math.max(0, prev - 1));
                                    return;
                                  } else if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const selProd = filteredProducts[smartSearchHighlightIndex] || filteredProducts[0];
                                    if (selProd && selProd.variants?.length > 0) {
                                      handleSelectProductVariant(idx, selProd, selProd.variants[0]);
                                    } else if (smartSearchQuery.trim()) {
                                      handleUseCustomItem(idx, smartSearchQuery);
                                    } else {
                                      focusField(idx, 'qty');
                                    }
                                    return;
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setShowSmartSearch(false);
                                    return;
                                  }
                                }

                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  if (filteredProducts.length > 0 && filteredProducts[0].variants?.length > 0) {
                                    handleSelectProductVariant(idx, filteredProducts[0], filteredProducts[0].variants[0]);
                                  } else if (smartSearchQuery.trim()) {
                                    handleUseCustomItem(idx, smartSearchQuery);
                                  } else {
                                    focusField(idx, 'qty');
                                  }
                                } else if (e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  if (idx < items.length - 1) focusField(idx + 1, 'name');
                                } else if (e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  if (idx > 0) focusField(idx - 1, 'name');
                                } else if (e.key === 'ArrowRight') {
                                  focusField(idx, 'qty');
                                } else if (e.key === 'Escape') {
                                  setShowSmartSearch(false);
                                }
                              }}
                              placeholder="Search item or type custom name..."
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white shadow-2xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition"
                            />
                          </div>

                          {it.product_id ? (
                            <span className="font-extrabold text-[10px] px-2 py-1 rounded-md bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 whitespace-nowrap">
                              {it.pack_size || it.unit}
                            </span>
                          ) : (
                            <input
                              type="text"
                              value={it.pack_size}
                              onChange={(e) => updateItem(idx, { pack_size: e.target.value })}
                              placeholder="Pack / Unit"
                              className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-blue-600 dark:text-blue-400 focus:border-blue-500"
                            />
                          )}
                        </div>

                        {/* Smart Variant Selector & Catalog Popover */}
                        {showSmartSearch && smartSearchRowIndex === idx && (
                          <div className="absolute left-0 top-full mt-2 w-[580px] max-w-[90vw] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-4 z-50 max-h-[380px] overflow-y-auto scrollbar-thin space-y-3">
                            {/* Fast Actions: Add New Item to Inventory OR Use as Ad-Hoc Item */}
                            <div className="p-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 space-y-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenInlineProductModal(smartSearchQuery, idx);
                                }}
                                className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300 font-bold text-xs hover:bg-blue-50 dark:hover:bg-blue-900/40 transition cursor-pointer shadow-xs"
                              >
                                <span className="flex items-center gap-1.5 truncate">
                                  <Plus className="w-3.5 h-3.5 flex-shrink-0 text-blue-500" />
                                  <span>+ Add New Item {smartSearchQuery.trim() ? `"${smartSearchQuery.trim()}" ` : ''}to Inventory</span>
                                </span>
                                <span className="text-[10px] bg-blue-100 dark:bg-blue-900/60 px-1.5 py-0.5 rounded text-blue-700 dark:text-blue-300 whitespace-nowrap">
                                  Save to Catalog
                                </span>
                              </button>

                              {smartSearchQuery.trim() && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleUseCustomItem(idx, smartSearchQuery);
                                  }}
                                  className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                                >
                                  <span className="flex items-center gap-1.5 truncate">
                                    <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
                                    <span>Use as ad-hoc custom item: "{smartSearchQuery.trim()}"</span>
                                  </span>
                                  <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded ml-2 whitespace-nowrap">
                                    Instant Billing
                                  </span>
                                </button>
                              )}
                            </div>

                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[10px] uppercase font-bold text-slate-400">
                                  {smartSearchQuery.trim() ? 'Matching Inventory Items:' : 'Select Inventory Product & Pack Size:'}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {filteredProducts.length} items
                                </span>
                              </div>

                              {filteredProducts.length === 0 ? (
                                <div className="p-4 text-center text-xs text-slate-500 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                                  <p>No inventory products match "{smartSearchQuery}".</p>
                                  <p className="text-[11px] text-slate-400 mt-1">
                                    Click "+ Add New Item to Inventory" above to save it into stock!
                                  </p>
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {filteredProducts.map((prod, pIdx) => {
                                    const catName = categoryMap[prod.category_id];
                                    const isHighlighted = pIdx === smartSearchHighlightIndex;
                                    return (
                                      <div
                                        key={prod.id}
                                        className={`p-2.5 rounded-xl border transition ${
                                          isHighlighted
                                            ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-400 dark:border-blue-600 ring-2 ring-blue-500'
                                            : 'bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between mb-1.5">
                                          <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                                            <span>{prod.name}</span>
                                            {prod.is_paint_base ? (
                                              <span className="px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[9px] font-bold">
                                                Paint Base
                                              </span>
                                            ) : null}
                                          </div>
                                          {catName && (
                                            <span className="text-[10px] font-semibold text-slate-500 bg-slate-200 dark:bg-slate-700 px-1.5 py-0.5 rounded">
                                              {catName}
                                            </span>
                                          )}
                                        </div>

                                        <div className="flex flex-wrap gap-1.5">
                                          {prod.variants.map((v) => (
                                            <button
                                              key={v.id}
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleSelectProductVariant(idx, prod, v);
                                              }}
                                              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[11px] transition cursor-pointer shadow-xs"
                                            >
                                              <span className="font-extrabold text-blue-600 dark:text-blue-400">
                                                {v.pack_size}
                                              </span>
                                              <span className="text-emerald-600 font-bold">
                                                ₹{v.retail_price}
                                              </span>
                                              <span className="text-slate-400 font-mono text-[10px]">
                                                ({v.current_stock || 0} in stock)
                                              </span>
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Quantity Input */}
                      <td
                        style={{ width: `${colWidths.qty}px` }}
                        className="py-3 px-2 text-center"
                      >
                        <NumericInput
                          ref={(el) => (inputRefs.current[`${idx}_qty`] = el)}
                          min={0.01}
                          value={it.quantity}
                          fallbackOnBlur={1}
                          onChange={(val) =>
                            updateItem(idx, { quantity: val === '' ? 0 : Number(val) })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (e.shiftKey) {
                                focusField(idx, 'name');
                              } else {
                                focusField(idx, 'rate');
                              }
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              if (idx > 0) focusField(idx - 1, 'qty');
                            } else if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              if (idx < items.length - 1) focusField(idx + 1, 'qty');
                            } else if (e.key === 'ArrowLeft') {
                              focusField(idx, 'name');
                            } else if (e.key === 'ArrowRight') {
                              focusField(idx, 'rate');
                            }
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center font-bold text-slate-900 dark:text-white focus:border-blue-500"
                        />
                      </td>

                      {/* Cost Rate (Admin View Only - Directly Inline Editable) */}
                      <td
                        style={{ width: `${colWidths.cost}px` }}
                        className="py-3 px-2 bg-blue-50/30 dark:bg-blue-950/10"
                      >
                        {isMasked ? (
                          <div className="flex flex-col items-center justify-center">
                            <span className="font-mono font-bold text-blue-400 text-xs">₹ ••••••</span>
                            <span className="text-[9px] text-slate-400">••••••</span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-0.5">
                              <span className="text-[10px] text-blue-500 font-bold">₹</span>
                              <NumericInput
                                value={it.cost_price}
                                fallbackOnBlur={0}
                                onChange={(val) => {
                                  const newCost = val === '' ? 0 : Number(val);
                                  handleCostPriceChange(idx, newCost);
                                }}
                                className="w-full px-1.5 py-1 text-right font-mono font-bold text-xs rounded-md border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 focus:ring-1 focus:ring-blue-500"
                                min={0}
                                step={1}
                              />
                            </div>
                            <span className="text-[9px] text-slate-400 block truncate mt-0.5 text-right">
                              Margin: {formatCurrency(it.bundled_rate - it.cost_price)}
                            </span>
                          </>
                        )}
                      </td>

                      {/* Retail Rate with Compact Dropdown (▾) for Incl vs Excl GST */}
                      <td
                        style={{ width: `${colWidths.rate}px` }}
                        className="py-3 px-2 text-right"
                      >
                        <div className="flex items-center gap-1">
                          <NumericInput
                            ref={(el) => (inputRefs.current[`${idx}_rate`] = el)}
                            value={it.rate}
                            fallbackOnBlur={0}
                            onChange={(val) =>
                              updateItem(idx, { rate: val === '' ? 0 : Number(val) })
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (e.shiftKey) {
                                  focusField(idx, 'qty');
                                } else {
                                  focusField(idx, 'shade');
                                }
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                if (idx > 0) focusField(idx - 1, 'rate');
                              } else if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                if (idx < items.length - 1) focusField(idx + 1, 'rate');
                              } else if (e.key === 'ArrowLeft') {
                                focusField(idx, 'qty');
                              } else if (e.key === 'ArrowRight') {
                                focusField(idx, 'shade');
                              }
                            }}
                            className="w-full min-w-0 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-right font-bold text-slate-900 dark:text-white focus:border-blue-500"
                          />
                          <select
                            value={it.tax_inclusive !== false ? 'INCL' : 'EXCL'}
                            onChange={(e) =>
                              updateItem(idx, { tax_inclusive: e.target.value === 'INCL' })
                            }
                            title="Price GST mode: Inclusive vs Exclusive (Click to switch)"
                            className="px-1 py-1 rounded border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer flex-shrink-0 hover:bg-slate-200 dark:hover:bg-slate-600 transition"
                          >
                            <option value="INCL">Incl ▾</option>
                            <option value="EXCL">Excl ▾</option>
                          </select>
                        </div>
                      </td>

                      {/* Color Code / Shade */}
                      <td
                        style={{ width: `${colWidths.shade}px` }}
                        className="py-3 px-3"
                      >
                        <input
                          ref={(el) => (inputRefs.current[`${idx}_shade`] = el)}
                          type="text"
                          value={it.color_code || ''}
                          onChange={(e) => updateItem(idx, { color_code: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (e.shiftKey) {
                                focusField(idx, 'rate');
                              } else if (billingMode === 'TAX_INVOICE') {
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
                              if (idx > 0) focusField(idx - 1, 'shade');
                            } else if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              if (idx < items.length - 1) focusField(idx + 1, 'shade');
                            } else if (e.key === 'ArrowLeft') {
                              focusField(idx, 'rate');
                            } else if (e.key === 'ArrowRight') {
                              if (billingMode === 'TAX_INVOICE') {
                                focusField(idx, 'gst');
                              } else if (idx < items.length - 1) {
                                focusField(idx + 1, 'name');
                              }
                            }
                          }}
                          placeholder={it.is_paint_base ? 'Enter shade name...' : 'Optional'}
                          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                            it.is_paint_base
                              ? 'border-purple-300 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20 text-purple-700 dark:text-purple-300'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                          }`}
                        />
                      </td>

                      {/* GST % (Tax Invoice only) */}
                      {billingMode === 'TAX_INVOICE' && (
                        <td
                          style={{ width: `${colWidths.gst}px` }}
                          className="py-3 px-2 text-center"
                        >
                          <NumericInput
                            ref={(el) => (inputRefs.current[`${idx}_gst`] = el)}
                            value={it.gst_rate}
                            fallbackOnBlur={0}
                            onChange={(val) =>
                              updateItem(idx, { gst_rate: val === '' ? 0 : Number(val) })
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (e.shiftKey) {
                                  focusField(idx, 'shade');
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
                                if (idx < items.length - 1) focusField(idx + 1, 'gst');
                              } else if (e.key === 'ArrowLeft') {
                                focusField(idx, 'shade');
                              } else if (e.key === 'ArrowRight') {
                                if (idx < items.length - 1) focusField(idx + 1, 'name');
                              }
                            }}
                            className="w-14 px-1.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center font-bold font-mono focus:border-blue-500"
                          />
                        </td>
                      )}

                      {/* Bundled Total */}
                      <td
                        style={{ width: `${colWidths.total}px` }}
                        className="py-3 px-2 text-right font-black text-sm text-slate-900 dark:text-white tabular-nums"
                      >
                        {formatCurrency(it.total)}
                      </td>

                      {/* Remove Row */}
                      <td
                        style={{ width: `${colWidths.actions}px` }}
                        className="py-3 px-1 text-center"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeItemRow(idx);
                          }}
                          title="Delete row (Ctrl+D)"
                          className="text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-1 rounded-md cursor-pointer transition"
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

          {/* Bottom Table Toolbar Strip (Free-GST-Billing Style) */}
          <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Shortcuts:</span>
              <span className="font-mono bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300">
                Ctrl+Q: Add Row
              </span>
              <span className="font-mono bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300">
                Ctrl+I: New Item
              </span>
              <span className="font-mono bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300">
                Ctrl+D: Delete Row
              </span>
              <span className="font-mono bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300">
                Enter: Next Field
              </span>
            </div>
            <div className="font-semibold text-slate-600 dark:text-slate-300">
              Total {items.length} {items.length === 1 ? 'line item' : 'line items'}
            </div>
          </div>
        </div>
      </div>

      {/* Right-Side Collapsible Billing Control Sidebar */}
      {!isControlSidebarOpen ? (
        <div className="shrink-0 h-full border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col items-center justify-between py-4 px-1 select-none z-20">
          <button
            type="button"
            onClick={() => setIsControlSidebarOpen(true)}
            className="flex flex-col items-center gap-2 p-2 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition cursor-pointer"
            title="Open Billing Summary & Controls (Ctrl+B)"
          >
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-xs">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="[writing-mode:vertical-rl] flex items-center gap-1.5 text-xs font-black tracking-wider uppercase mt-3">
              <span className="text-indigo-600 dark:text-indigo-400">Total: ₹{formatCurrency(netPayableToday)}</span>
              <span>◀</span>
            </div>
          </button>
        </div>
      ) : (
        <aside className="w-80 sm:w-88 shrink-0 h-full border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-0 z-20 shadow-xs">
          {/* Sidebar Header with Toggle/Minimize Button */}
          <div className="p-3 px-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Receipt className="w-3.5 h-3.5" />
              </div>
              <h3 className="font-extrabold text-xs text-slate-900 dark:text-white truncate">
                Billing Controls
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsControlSidebarOpen(false)}
              title="Minimize Sidebar (Ctrl+B) to expand Bill Line Items grid"
              className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Controls Body */}
          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-3 space-y-3">
            {/* 1. Invoice Mode Pills */}
            <div className="rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => setBillingMode('SALES_INVOICE')}
                title="1. Sales Invoice (Alt + 1)"
                className={`flex-1 flex items-center justify-center gap-1 py-1 px-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  billingMode === 'SALES_INVOICE'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3 h-3 shrink-0" />
                <span>1. SI</span>
              </button>

              <button
                type="button"
                onClick={() => setBillingMode('TAX_INVOICE')}
                title="2. Tax Invoice (GST) (Alt + 2)"
                className={`flex-1 flex items-center justify-center gap-1 py-1 px-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  billingMode === 'TAX_INVOICE'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <FileCheck2 className="w-3 h-3 shrink-0" />
                <span>2. TAX</span>
              </button>

              <button
                type="button"
                onClick={() => setBillingMode('ORDER')}
                title="3. Order (Booking) (Alt + 3)"
                className={`flex-1 flex items-center justify-center gap-1 py-1 px-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  billingMode === 'ORDER'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <ClipboardList className="w-3 h-3 shrink-0" />
                <span>3. ORD</span>
              </button>

              <button
                type="button"
                onClick={() => setBillingMode('ESTIMATE')}
                title="4. Estimate (Alt + 4)"
                className={`flex-1 flex items-center justify-center gap-1 py-1 px-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  billingMode === 'ESTIMATE'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Calculator className="w-3 h-3 shrink-0" />
                <span>4. EST</span>
              </button>
            </div>

            {/* 2. Bill No, Date & Payment Mode */}
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-0.5">
                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                      {billingMode === 'TAX_INVOICE' ? 'TAX INV NO' : billingMode === 'ORDER' ? 'ORD NO' : billingMode === 'ESTIMATE' ? 'EST NO' : 'SALES INV NO'}
                    </label>
                    {editingFinalizedId ? (
                      <span className="text-[8px] font-black text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-950 px-1.5 py-0.2 rounded">
                        🔒 LOCKED (IN-PLACE)
                      </span>
                    ) : gapNumbers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceNumber(gapNumbers[0]);
                          onToast(`Invoice #${gapNumbers[0]} selected for reuse`, 'success');
                        }}
                        className="text-[8px] font-bold text-amber-600 dark:text-amber-400 underline cursor-pointer"
                        title="Reuse deleted bill gap number"
                      >
                        Gap:{gapNumbers[0]}
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={invoiceNumber}
                    disabled={Boolean(editingFinalizedId)}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setInvoiceNumber(e.target.value.trim())}
                    placeholder="e.g. SI-1001"
                    className={`w-full px-2 py-1 rounded-lg border font-mono font-bold text-xs ${
                      editingFinalizedId
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 cursor-not-allowed'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                    }`}
                  />
                </div>

                <div className="w-32 shrink-0">
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                    DATE
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-1.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                  PAYMENT METHOD
                </label>
                <select
                  value={paymentMode}
                  onChange={async (e) => {
                    if (e.target.value === '__ADD_NEW__') {
                      const custom = await dialogService.prompt('Enter new custom payment method:');
                      if (custom && custom.trim()) {
                        const updated = settingsService.addPaymentMethod(custom.trim());
                        setAvailablePaymentMethods(updated);
                        setPaymentMode(custom.trim());
                        onToast(`Added payment method: ${custom.trim()}`, 'success');
                      }
                    } else {
                      setPaymentMode(e.target.value);
                    }
                  }}
                  className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold"
                >
                  {(availablePaymentMethods || []).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  {!availablePaymentMethods.includes('Credit / Due') && (
                    <option value="Credit / Due">Credit / Due (Khata)</option>
                  )}
                  <option value="__ADD_NEW__" className="text-indigo-600 font-bold">
                    + Add Custom...
                  </option>
                </select>
              </div>
            </div>

            {/* 3. Action Buttons */}
            <div className="space-y-1.5">
              {/* Save & Print Primary Button */}
              <button
                type="button"
                onClick={() => handleSaveBill('print')}
                title={editingFinalizedId ? 'Update Bill In-Place and Print (Ctrl+Enter / F10)' : 'Finalize and Print (Ctrl+Enter / F10)'}
                className={`w-full py-2.5 px-3 rounded-xl active:scale-[0.99] text-white font-bold text-xs shadow-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                  editingFinalizedId
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                <Printer className="w-4 h-4" />
                <span>{editingFinalizedId ? 'Update & Print (In-Place)' : 'Save & Print (Ctrl+Enter / F10)'}</span>
              </button>

              {editingFinalizedId && (
                <button
                  type="button"
                  onClick={() => handleSaveBill('save')}
                  title="Save changes in-place without opening print dialog"
                  className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Update Bill (Save In-Place)</span>
                </button>
              )}

              {/* Secondary Buttons Grid (5 buttons) */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handlePreviewBill}
                  title="Preview Bill layout and data before finalizing (Ctrl+P)"
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 text-xs font-bold transition cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-amber-600" />
                  <span>Preview (Ctrl+P)</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveDraft}
                  title={editingDraftId ? 'Update existing draft bill (Ctrl+S)' : 'Save as Draft (Ctrl+S)'}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-xs font-bold transition cursor-pointer ${
                    editingDraftId
                      ? 'border-amber-400 bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
                      : 'border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{editingDraftId ? 'Update Draft' : 'Save Draft'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowOrderHistory(true)}
                  title="Drafts & Saved Bills History"
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  <History className="w-3.5 h-3.5 text-indigo-500" />
                  <span>History</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsToolboxOpen((prev) => !prev)}
                  title="Toggle Paint Tinting & Stainer Drawer"
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-xs font-bold transition cursor-pointer ${
                    isToolboxOpen
                      ? 'border-purple-300 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5 text-purple-500" />
                  <span>{isToolboxOpen ? 'Close Tint' : 'Tinting'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowShortcutsModal(true)}
                title="Keyboard Shortcuts Guide (Ctrl+K)"
                className="w-full flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 text-[11px] font-semibold transition cursor-pointer"
              >
                <Keyboard className="w-3 h-3 text-slate-500" />
                <span>Keyboard Shortcuts (Ctrl+K)</span>
              </button>
            </div>

            {/* 4. Admin Profit Margin Box (Hidden on Print/PDF) */}
            <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/80 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                  <span>Admin Margin</span>
                  <button
                    type="button"
                    onClick={togglePrivacy}
                    title="Toggle Margin Privacy"
                    className="text-indigo-500 hover:text-indigo-700 cursor-pointer ml-1"
                  >
                    {isMasked ? <EyeOff className="w-3 h-3 text-amber-500" /> : <Eye className="w-3 h-3 opacity-60" />}
                  </button>
                </span>
                <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                  {isMasked ? '••••••%' : `${marginPercentage.toFixed(1)}%`}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Cost: <strong className="text-slate-700 dark:text-slate-300">{isMasked ? '₹••••' : formatCurrency(totalCostPrice)}</strong></span>
                <span>Gross: <strong className="text-emerald-600 dark:text-emerald-400">{isMasked ? '₹••••' : formatCurrency(totalGrossMargin)}</strong></span>
              </div>
            </div>

            {/* 5. Subtotals, Discount, Tax, Round-off */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>{billingMode === 'TAX_INVOICE' ? 'Taxable Value:' : 'Subtotal:'}</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {formatCurrency(subtotal)}
                </span>
              </div>

              {/* Discount */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">Discount:</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    step="any"
                    value={discountVal}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setDiscountVal(Number(e.target.value) || 0)}
                    className="w-16 px-1.5 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-right font-bold text-rose-500 text-xs"
                  />
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as any)}
                    className="px-1 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px]"
                  >
                    <option value="FLAT">₹</option>
                    <option value="PERCENT">%</option>
                  </select>
                </div>
              </div>

              {/* Return Item / Sales Return Deduction */}
              <div className="flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg bg-rose-50/60 dark:bg-rose-950/30 border border-dashed border-rose-200 dark:border-rose-900/60">
                <div className="flex items-center gap-1.5">
                  <span className="text-rose-700 dark:text-rose-300 font-bold text-[11px]">Return Item:</span>
                  <button
                    type="button"
                    onClick={() => setShowReturnModal(true)}
                    className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-rose-700 dark:text-rose-300 font-bold text-[10px] border border-rose-300 dark:border-rose-700 hover:bg-rose-100 transition cursor-pointer"
                    title="Add Return Items or Ad-hoc Return Adjustment"
                  >
                    <span>{returnItems.length > 0 ? `(${returnItems.length}) Edit` : '+ Add'}</span>
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-rose-600 font-bold text-xs">-₹</span>
                  <input
                    type="number"
                    step="any"
                    placeholder="0.00"
                    value={adHocReturnAmount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setAdHocReturnAmount(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-16 px-1.5 py-0.5 rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-800 text-right font-bold text-rose-600 text-xs"
                    title="Direct ad-hoc return deduction amount"
                  />
                </div>
              </div>

              {/* GST if TAX_INVOICE */}
              {billingMode === 'TAX_INVOICE' && (
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>GST Total:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {formatCurrency(totalTax)}
                  </span>
                </div>
              )}

              {/* Round off toggle */}
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    id="round_off_chk_sidebar"
                    checked={enableRoundOff}
                    onChange={(e) => setEnableRoundOff(e.target.checked)}
                    className="w-3.5 h-3.5 text-indigo-600 rounded cursor-pointer"
                  />
                  <label htmlFor="round_off_chk_sidebar" className="cursor-pointer text-[11px]">
                    Auto Round-Off:
                  </label>
                </div>
                <span className="font-mono text-xs">{roundOff > 0 ? `+${roundOff.toFixed(2)}` : roundOff.toFixed(2)}</span>
              </div>

              {/* Previous Due Added */}
              {previousDueToAdd > 0 && (
                <div className="flex justify-between items-center text-amber-700 dark:text-amber-300 font-bold bg-amber-50 dark:bg-amber-950/40 p-1.5 rounded-lg border border-amber-200 dark:border-amber-800 text-[11px]">
                  <span>+ Previous Due Added:</span>
                  <span>+{formatCurrency(previousDueToAdd)}</span>
                </div>
              )}

              {/* Advance Credit Applied */}
              {advanceDeduction > 0 && (
                <div className="flex justify-between items-center text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/40 p-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-[11px]">
                  <span>- Advance Credit:</span>
                  <span>-{formatCurrency(advanceDeduction)}</span>
                </div>
              )}

              {/* Net Payable Today Header Card */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-col gap-0.5">
                <div className="flex justify-between items-baseline font-black">
                  <span className="text-slate-700 dark:text-slate-300 text-xs uppercase tracking-wide">
                    {netPayableToday < 0 ? 'Net Return / Refund:' : 'Net Payable:'}
                  </span>
                  <span className={`text-lg font-extrabold ${netPayableToday < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
                    {netPayableToday < 0 ? `-₹${formatCurrency(Math.abs(netPayableToday))}` : formatCurrency(netPayableToday)}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 italic line-clamp-1">
                  {numberToIndianWords(Math.abs(combinedPayable))}
                </p>
              </div>
            </div>

            {/* 6. Amount Paid Today & Balance Due */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div>
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Amount Paid Today (₹)
                  </label>
                  <button
                    type="button"
                    onClick={() => setAmountPaid(netPayableToday)}
                    className="text-[9px] font-bold text-emerald-600 hover:underline cursor-pointer"
                  >
                    Full (₹{formatCurrency(netPayableToday)})
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  value={amountPaid}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setAmountPaid(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="0.00"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-emerald-600 dark:text-emerald-400 text-sm"
                />
              </div>

              {/* Balance Due & Fully Paid Pill */}
              <div className="flex items-center justify-between pt-1 font-bold">
                <span className="text-slate-600 dark:text-slate-400 text-xs">Balance Due:</span>
                <div className="flex items-center gap-1.5">
                  <span className={`text-sm ${balanceDue === 0 ? 'text-emerald-600 dark:text-emerald-400 font-extrabold' : 'text-rose-600 dark:text-rose-400 font-bold'}`}>
                    {formatCurrency(balanceDue)}
                  </span>
                  {balanceDue === 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[9px] font-black tracking-wider uppercase">
                      FULLY PAID
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 7. Ledger Settlement Checkboxes (if party selected and has due or advance) */}
            {selectedParty && (previousDue > 0 || partyAdvance > 0) && (
              <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/80 space-y-1.5 text-xs">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Party Ledger Settlements
                </span>
                {previousDue > 0 && (
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-amber-800 dark:text-amber-200 text-[11px]">
                    <input
                      type="checkbox"
                      checked={includePreviousDue}
                      onChange={(e) => setIncludePreviousDue(e.target.checked)}
                      className="w-3.5 h-3.5 text-amber-600 accent-amber-600 rounded cursor-pointer"
                    />
                    <span>Add Previous Due ({formatCurrency(previousDue)})</span>
                  </label>
                )}
                {partyAdvance > 0 && (
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-[#16a34a] dark:text-emerald-300 text-[11px]">
                    <input
                      type="checkbox"
                      checked={deductAdvanceCredit}
                      onChange={(e) => setDeductAdvanceCredit(e.target.checked)}
                      className="w-3.5 h-3.5 text-[#16a34a] accent-[#16a34a] rounded cursor-pointer"
                    />
                    <span>Deduct Advance ({formatCurrency(partyAdvance)})</span>
                  </label>
                )}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Right-Side Contextual Toolbox for Paint Base + Stainer Tinting (Collapsible Drawer) */}
      <PaintTintingToolbox
        selectedItem={activeItemIndex !== null ? items[activeItemIndex] || null : null}
        width={toolboxWidth}
        isOpen={isToolboxOpen}
        onToggleOpen={() => setIsToolboxOpen((prev) => !prev)}
        onStartResize={startToolboxResize}
        onUpdateSelectedItem={(updates) => {
          if (activeItemIndex !== null) {
            updateItem(activeItemIndex, updates);
          }
        }}
      />

      {/* Print & PDF Modal */}
      {printedInvoice && (
        <InvoicePrintModal
          invoice={printedInvoice}
          settings={settings}
          onClose={() => setPrintedInvoice(null)}
          onToast={onToast}
          onEditInvoice={(inv) => handleEditFinalizedInvoice(inv)}
        />
      )}

      {/* Keyboard Shortcuts Cheat-sheet Modal */}
      {showShortcutsModal && (
        <KeyboardShortcutsModal isOpen={showShortcutsModal} onClose={() => setShowShortcutsModal(false)} />
      )}

      {/* Return Item / Sales Return Modal */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="px-6 py-4 bg-rose-50/60 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900/60 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-900/60 dark:text-rose-300 flex items-center justify-center font-bold">
                  ↩
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Return Items / Sales Return Adjustment
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Deduct returned items from bill total or log standalone return credit note
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* Option 1: Select Product from Catalog */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3">
                <span className="font-extrabold text-[11px] text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                  Option 1: Return Product From Inventory
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Search Product</label>
                    <input
                      type="text"
                      placeholder="Type product name to search..."
                      value={retSearchQuery}
                      onChange={(e) => setRetSearchQuery(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    {retSearchQuery.trim() && (
                      <div className="mt-1 max-h-32 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-md divide-y divide-slate-100 dark:divide-slate-800">
                        {products
                          .filter((p) => p.name.toLowerCase().includes(retSearchQuery.toLowerCase()))
                          .slice(0, 5)
                          .map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setRetSelectedProduct(p);
                                setRetSelectedVariant(p.variants[0] || null);
                                setRetRate(p.variants[0]?.retail_price || '');
                                setRetSearchQuery('');
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs flex justify-between cursor-pointer"
                            >
                              <span className="font-bold">{p.name}</span>
                              <span className="text-[10px] text-slate-400">{p.category_id}</span>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  {retSelectedProduct && (
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Pack Size / Variant</label>
                      <select
                        value={retSelectedVariant?.id || ''}
                        onChange={(e) => {
                          const v = retSelectedProduct.variants.find((vr) => vr.id === e.target.value) || null;
                          setRetSelectedVariant(v);
                          if (v) setRetRate(v.retail_price || '');
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                      >
                        {retSelectedProduct.variants.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.pack_size} — ₹{formatCurrency(v.retail_price)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {retSelectedProduct && retSelectedVariant && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 items-end">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Return Qty</label>
                      <input
                        type="number"
                        min="1"
                        value={retQty}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setRetQty(e.target.value === '' ? '' : Number(e.target.value))}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Return Rate (₹)</label>
                      <input
                        type="number"
                        step="any"
                        value={retRate}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setRetRate(e.target.value === '' ? '' : Number(e.target.value))}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={retRestock}
                          onChange={(e) => setRetRestock(e.target.checked)}
                          className="rounded text-emerald-600"
                        />
                        <span>Restock?</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          const qty = Number(retQty) || 1;
                          const rate = Number(retRate) || 0;
                          if (rate <= 0) return;
                          const item: ReturnItemEntry = {
                            id: 'ret_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
                            product_id: retSelectedProduct.id,
                            variant_id: retSelectedVariant.id,
                            product_name: `${retSelectedProduct.name} (${retSelectedVariant.pack_size})`,
                            pack_size: retSelectedVariant.pack_size,
                            quantity: qty,
                            rate,
                            amount: qty * rate,
                            restock: retRestock,
                          };
                          setReturnItems((prev) => [...prev, item]);
                          setRetSelectedProduct(null);
                          setRetSelectedVariant(null);
                          setRetQty(1);
                          setRetRate('');
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition cursor-pointer"
                      >
                        + Add Item
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Option 2: Quick Ad-hoc Return Entry */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
                <span className="font-extrabold text-[11px] text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                  Option 2: Ad-Hoc Return (Custom Description & Amount)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Return Description</label>
                    <input
                      type="text"
                      placeholder="e.g. 10L Weathercoat Emulsion Returned"
                      value={retAdHocDesc}
                      onChange={(e) => setRetAdHocDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Amount (₹)</label>
                      <input
                        type="number"
                        step="any"
                        placeholder="0.00"
                        value={retAdHocAmt}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setRetAdHocAmt(e.target.value === '' ? '' : Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold text-xs text-rose-600"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Number(retAdHocAmt) || 0;
                        if (amt <= 0) return;
                        const item: ReturnItemEntry = {
                          id: 'ret_adhoc_' + Date.now(),
                          product_name: retAdHocDesc.trim() || 'Returned Goods',
                          quantity: 1,
                          rate: amt,
                          amount: amt,
                          restock: false,
                        };
                        setReturnItems((prev) => [...prev, item]);
                        setRetAdHocDesc('');
                        setRetAdHocAmt('');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs transition cursor-pointer self-end"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              </div>

              {/* Table of Added Return Items */}
              {returnItems.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-[10px] uppercase font-bold text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Item / Description</th>
                        <th className="py-2 px-3 text-center">Qty</th>
                        <th className="py-2 px-3 text-right">Rate</th>
                        <th className="py-2 px-3 text-right">Deduction (₹)</th>
                        <th className="py-2 px-3 text-center">Restock</th>
                        <th className="py-2 px-3 text-center w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {returnItems.map((r, idx) => (
                        <tr key={r.id || idx}>
                          <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">{r.product_name}</td>
                          <td className="py-2 px-3 text-center font-mono">{r.quantity}</td>
                          <td className="py-2 px-3 text-right font-mono">₹{formatCurrency(r.rate)}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-rose-600">-₹{formatCurrency(r.amount)}</td>
                          <td className="py-2 px-3 text-center">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${r.restock ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                              {r.restock ? 'Restock' : 'No Restock'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => setReturnItems((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-500 hover:text-rose-700 cursor-pointer p-1"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Return Notes */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  Return Notes / Reason
                </label>
                <input
                  type="text"
                  placeholder="e.g. Excess paint returned unopened by painter, credited to account"
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-semibold">Total Return Deduction:</span>
                <span className="font-mono font-black text-sm text-rose-600 bg-rose-50 dark:bg-rose-950/60 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60">
                  -₹{formatCurrency(totalReturnAmount)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition cursor-pointer"
              >
                Done & Apply Return
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Invoice Deletion Safety Confirmation Modal (Module #3) */}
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
                onClick={handleConfirmDeleteInvoice}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Quick "+ Add New Customer / Party" Modal */}
      {showAddPartyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-indigo-500" />
                  <span>+ Add New Customer / Party</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Quick party registration directly from the billing screen
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddPartyModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Party / Customer Name *
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={newPartyName}
                    onChange={(e) => setNewPartyName(e.target.value)}
                    placeholder="e.g. Ramesh Kumar / Sai Painters"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={newPartyPhone}
                    onChange={(e) => setNewPartyPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Party Type
                  </label>
                  <select
                    value={newPartyType}
                    onChange={(e) => setNewPartyType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                  >
                    <option value="Customer">Customer (Retail)</option>
                    <option value="Painter (রং মিস্ত্রি)">Painter (রং মিস্ত্রি)</option>
                    <option value="Painter">Painter / Contractor</option>
                    <option value="Shopkeeper (B2B/Dealer)">Shopkeeper (B2B/Dealer)</option>
                    <option value="Supplier">Supplier / Manufacturer</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Address / City
                  </label>
                  <input
                    type="text"
                    value={newPartyAddress}
                    onChange={(e) => setNewPartyAddress(e.target.value)}
                    placeholder="Area / Market / City"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      GSTIN (Optional)
                    </label>
                    <span className="text-[10px] text-slate-400">15 chars</span>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={newPartyGstin}
                      onChange={(e) => setNewPartyGstin(e.target.value.toUpperCase())}
                      placeholder="22AAAAA0000A1Z5"
                      maxLength={15}
                      className="w-full pl-3 pr-20 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleFetchNewPartyGstin(newPartyGstin)}
                      disabled={isFetchingGstin || !newPartyGstin.trim()}
                      title="Fetch GST details for new party"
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

                <div className="col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Description & Keywords (Searchable)
                    </label>
                    <span className="text-[10px] text-slate-400">Site info, contractor remarks, notes</span>
                  </div>
                  <textarea
                    rows={2}
                    value={newPartyDescription}
                    onChange={(e) => setNewPartyDescription(e.target.value)}
                    placeholder="e.g. Master Painter for South Ext, site near Market, prefers Berger paints..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                  />
                </div>

                {/* Opening Balance Direction & Clearable Numeric Input */}
                <div className="col-span-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <label className="font-bold text-xs text-slate-700 dark:text-slate-300">
                      Opening Balance Direction:
                    </label>
                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900 text-xs">
                      <button
                        type="button"
                        onClick={() => setNewPartyOpeningBalType('DUE')}
                        className={`px-2 py-0.5 rounded-md font-bold transition flex items-center gap-1 cursor-pointer ${
                          newPartyOpeningBalType === 'DUE'
                            ? 'bg-rose-500 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span>🔴 Party Owes Me (Due)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewPartyOpeningBalType('ADVANCE')}
                        className={`px-2 py-0.5 rounded-md font-bold transition flex items-center gap-1 cursor-pointer ${
                          newPartyOpeningBalType === 'ADVANCE'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span>🟢 Party Paid Advance (Extra)</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <NumericInput
                      value={newPartyOpeningBal}
                      fallbackOnBlur={0}
                      onChange={(val) => {
                        if (typeof val === 'string' && val.includes('-')) {
                          setNewPartyOpeningBalType('DUE');
                          const clean = val.replace('-', '');
                          setNewPartyOpeningBal(clean === '' ? '' : Number(clean) || 0);
                        } else {
                          setNewPartyOpeningBal(val);
                        }
                      }}
                      placeholder="0.00"
                      className={`w-full px-3 py-2 rounded-xl border text-sm font-extrabold focus:ring-2 focus:ring-indigo-500 ${
                        newPartyOpeningBalType === 'DUE'
                          ? 'border-rose-300 dark:border-rose-900/60 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400'
                          : 'border-emerald-300 dark:border-emerald-900/60 bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400'
                      }`}
                    />
                  </div>

                  <p className="text-[11px] font-bold">
                    {newPartyOpeningBalType === 'DUE' ? (
                      <span className="text-rose-600 dark:text-rose-400">
                        🔴 Party owes ₹{Number(newPartyOpeningBal) || 0} to the shop (Receivable Due)
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        🟢 Party has deposited ₹{Number(newPartyOpeningBal) || 0} advance with shop (Advance Credit / Extra)
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddPartyModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveQuickParty}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-md shadow-indigo-600/20 transition cursor-pointer"
                >
                  Save & Select into Bill
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Order Conversion & Past Invoices Modal with Delete Option */}
      {showOrderHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Orders & Past Invoices Log
                </h3>
                <p className="text-xs text-slate-400">
                  Review, edit drafts, convert orders, view/print, or safely delete invoices
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onNavigateToHistory && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowOrderHistory(false);
                      onNavigateToHistory();
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-bold hover:bg-indigo-100 text-xs transition cursor-pointer"
                  >
                    <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Open Full Billing / Sales History (Tab #4)</span>
                  </button>
                )}
                <button
                  onClick={() => setShowOrderHistory(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-3">
              {savedInvoicesList.length === 0 ? (
                <div className="text-center py-12 text-slate-400">No invoices found.</div>
              ) : (
                <div className="space-y-2">
                  {savedInvoicesList.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            #{inv.invoice_number}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 font-bold uppercase text-[10px]">
                            {inv.invoice_type.replace('_', ' ')}
                          </span>
                          <span className="text-slate-400 font-mono">{inv.date}</span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-[10px] border border-slate-300 dark:border-slate-600">
                            {inv.payment_mode || 'Cash'}
                          </span>

                          {/* Draft or Live Payment Status Badge */}
                          {inv.is_draft || inv.payment_status === 'DRAFT' ? (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-black text-[10px] flex items-center gap-1 border border-indigo-200 dark:border-indigo-800">
                              <Bookmark className="w-3 h-3 text-indigo-500" /> Draft Bill
                            </span>
                          ) : inv.payment_status === 'PAID' || inv.balance_due <= 0.01 ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Fully Paid
                            </span>
                          ) : inv.payment_status === 'PARTIAL' || (inv.amount_paid > 0 && inv.balance_due > 0) ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 font-bold text-[10px] flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Partially Paid (Due: {formatCurrency(inv.balance_due)})
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-bold text-[10px] flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" /> Unpaid (Due: {formatCurrency(inv.balance_due)})
                            </span>
                          )}

                          {inv.due_date && (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold text-[10px] bg-rose-50 dark:bg-rose-950/30 px-2 py-0.5 rounded">
                              Target Due: {inv.due_date}
                            </span>
                          )}

                          {inv.follow_up_date && (
                            <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-bold text-[10px] flex items-center gap-1">
                              <Bell className="w-3 h-3" /> Remind: {inv.follow_up_date} {inv.follow_up_note ? `(${inv.follow_up_note})` : ''}
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 mt-1">
                          Customer: <span className="font-semibold">{inv.party_name}</span> ({inv.items?.length || 0} items) • Paid: <span className="font-semibold text-emerald-600">{formatCurrency(inv.amount_paid)}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm text-slate-900 dark:text-white mr-1">
                          {formatCurrency(inv.grand_total)}
                        </span>

                        {/* Draft Actions: 1. Finalize, 2. Edit */}
                        {(inv.is_draft || inv.payment_status === 'DRAFT') && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFinalizeDraft(inv.id)}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-sm transition cursor-pointer"
                              title="Commit Draft: deducts stock & updates ledger"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Finalize</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleEditDraft(inv)}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] shadow-sm transition cursor-pointer"
                              title="Load Draft back into billing screen to modify"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          </div>
                        )}

                        {/* Subsequent Due Payment Collection Button (for non-drafts) */}
                        {!inv.is_draft && inv.payment_status !== 'DRAFT' && inv.balance_due > 0.01 && (
                          <button
                            type="button"
                            onClick={() => handleOpenDuePaymentModal(inv)}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-sm transition cursor-pointer"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>Collect Due</span>
                          </button>
                        )}

                        {/* Order Conversion Buttons */}
                        {inv.invoice_type === 'ORDER' && inv.payment_status !== 'CONVERTED' && !inv.is_draft && (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleConvertOrder(inv.id, 'SALES_INVOICE')}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] shadow-sm transition cursor-pointer"
                            >
                              Convert to Sales Invoice
                            </button>
                            <button
                              onClick={() => handleConvertOrder(inv.id, 'TAX_INVOICE')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-sm transition cursor-pointer"
                            >
                              Convert to Tax Invoice
                            </button>
                          </div>
                        )}

                        {/* Estimate Conversion Buttons */}
                        {inv.invoice_type === 'ESTIMATE' && inv.payment_status !== 'CONVERTED' && !inv.is_draft && (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleConvertEstimate(inv.id, 'SALES_INVOICE')}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] shadow-sm transition cursor-pointer"
                            >
                              Convert to Sales Invoice
                            </button>
                            <button
                              onClick={() => handleConvertEstimate(inv.id, 'TAX_INVOICE')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-sm transition cursor-pointer"
                            >
                              Convert to Tax Invoice
                            </button>
                          </div>
                        )}

                        {inv.payment_status === 'CONVERTED' && (
                          <span className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-500 font-bold text-[10px]">
                            CONVERTED
                          </span>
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
                          className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-[11px] transition cursor-pointer flex items-center gap-1"
                          title="View & Print Payment Acknowledgement Receipt"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Receipt</span>
                        </button>

                        {!inv.is_draft && inv.payment_status !== 'DRAFT' && (
                          <button
                            type="button"
                            onClick={() => handleEditFinalizedInvoice(inv)}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] shadow-sm transition cursor-pointer flex items-center gap-1"
                            title="Edit this finalized bill in-place (updates stock & ledger)"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}

                        <button
                          onClick={() => setPrintedInvoice(inv)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                        >
                          View / Print
                        </button>

                        {/* Universal Delete Action Button (Module #3) */}
                        <button
                          type="button"
                          onClick={() => setInvoiceToDelete(inv)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                          title="Delete Invoice (Reverses stock & ledger)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Subsequent Due Payment Collection Modal */}
      {showDuePaymentModal && collectingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-emerald-500" />
                  <span>Collect Subsequent Due Payment</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Bill #{collectingInvoice.invoice_number} • {collectingInvoice.party_name}
                </p>
              </div>
              <button
                onClick={() => {
                  setShowDuePaymentModal(false);
                  setCollectingInvoice(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {/* Bill Summary */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-3 gap-2 text-center">
                <div>
                  <span className="text-[10px] text-slate-400 block">Total Bill</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{formatCurrency(collectingInvoice.grand_total)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Already Paid</span>
                  <span className="font-bold text-emerald-600">{formatCurrency(collectingInvoice.amount_paid)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Current Due</span>
                  <span className="font-black text-rose-600">{formatCurrency(collectingInvoice.balance_due)}</span>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">
                  Amount Collected Now (₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  value={dueCollectAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setDueCollectAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder={`Max ₹${collectingInvoice.balance_due}`}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-black text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 block mb-1">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    value={dueCollectDate}
                    onChange={(e) => setDueCollectDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 block mb-1">
                    Payment Mode *
                  </label>
                  <select
                    value={dueCollectMode}
                    onChange={async (e) => {
                      if (e.target.value === '__ADD_NEW__') {
                        const custom = await dialogService.prompt('Enter new custom payment method (e.g. Google Pay, NEFT, Cheque):');
                        if (custom && custom.trim()) {
                          const updated = settingsService.addPaymentMethod(custom.trim());
                          setAvailablePaymentMethods(updated);
                          setDueCollectMode(custom.trim());
                          onToast(`Added payment method: ${custom.trim()}`, 'success');
                        }
                      } else {
                        setDueCollectMode(e.target.value);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                  >
                    {(availablePaymentMethods || []).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    <option value="__ADD_NEW__" className="text-indigo-600 font-bold">
                      + Add Custom Method...
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">
                  Receipt Notes / Reference (Optional)
                </label>
                <input
                  type="text"
                  value={dueCollectNotes}
                  onChange={(e) => setDueCollectNotes(e.target.value)}
                  placeholder="e.g. Cleared pending balance via GPay"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDuePaymentModal(false);
                    setCollectingInvoice(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDuePayment}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md shadow-emerald-600/20 transition cursor-pointer"
                >
                  Record Payment (₹{dueCollectAmount || 0})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Inline "+ Add New Item to Inventory" Modal */}
      {showInlineProductModal && (
        <ProductModal
          product={inlineProductPreFill as any}
          categories={categories}
          units={units}
          locations={locations}
          onSave={handleSaveInlineProduct}
          onClose={() => {
            setShowInlineProductModal(false);
            setInlineProductPreFill(null);
            setInlineAddProductRowIndex(null);
          }}
        />
      )}

      {/* Acknowledgement Receipt Modal (Instant Dues & Advance Settlement) */}
      {printedReceipt && (
        <AcknowledgementReceiptModal
          receipt={printedReceipt}
          settings={settings}
          onClose={() => setPrintedReceipt(null)}
          onToast={onToast}
        />
      )}
    </div>
  );
};
