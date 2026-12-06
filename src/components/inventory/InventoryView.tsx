import React, { useState, useMemo, useEffect } from 'react';
import {
  Package,
  Plus,
  Search,
  Filter,
  AlertTriangle,
  History,
  Edit2,
  Trash2,
  MapPin,
  Sparkles,
  TrendingUp,
  Layers,
  ArrowUpDown,
  Check,
  RefreshCw,
  Folder,
  FolderInput,
  Scissors,
  Eye,
  EyeOff,
  Bell,
  BellOff
} from 'lucide-react';
import { Category, Location, Product, ProductVariant, Unit } from '../../types';
import { inventoryService } from '../../services/inventoryService';
import { formatCurrency } from '../../utils/formatters';
import { CategoryTreeView } from './CategoryTreeView';
import { ProductModal } from './ProductModal';
import { PriceHistoryModal } from './PriceHistoryModal';
import { LocationManagerModal } from './LocationManagerModal';
import { NumericInput } from '../common/NumericInput';
import { dialogService } from '../../services/dialogService';
import { undoService } from '../../services/undoService';
import { usePrivacy } from '../../services/privacyService';

interface InventoryViewProps {
  products: Product[];
  categories: Category[];
  units: Unit[];
  locations: Location[];
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  filterLowStockInitial?: boolean;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  categories,
  units,
  locations,
  onRefresh,
  onToast,
  filterLowStockInitial = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [showLowStockOnly, setShowLowStockOnly] = useState(filterLowStockInitial);

  // Debounce search query to keep typing responsive on low-spec hardware
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Modals state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [priceHistoryModalOpen, setPriceHistoryModalOpen] = useState(false);
  const [selectedHistProduct, setSelectedHistProduct] = useState<Product | null>(null);
  const [selectedHistVariant, setSelectedHistVariant] = useState<ProductVariant | null>(null);

  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const { isMasked, togglePrivacy } = usePrivacy();

  // Quick Multi-Location Stock Adjust Modal
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustVariantData, setAdjustVariantData] = useState<{
    product: Product;
    variant: ProductVariant;
    stocks: Record<string, number>;
  } | null>(null);

  // Move Product Modal State
  const [movingProduct, setMovingProduct] = useState<Product | null>(null);
  const [destinationCatId, setDestinationCatId] = useState<string>('');

  // Allowed category IDs (including all recursive child/sub-category IDs)
  const allowedCatIds = useMemo(() => {
    if (!selectedCategoryId) return null;
    return new Set([selectedCategoryId, ...inventoryService.getDescendantCategoryIds(selectedCategoryId)]);
  }, [selectedCategoryId]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((prod) => {
      // Category filter (recursive parent-to-children matching)
      if (allowedCatIds && !allowedCatIds.has(prod.category_id)) {
        return false;
      }

      // Search Query
      if (debouncedSearchQuery.trim()) {
        const q = debouncedSearchQuery.toLowerCase();
        const matchesName = prod.name.toLowerCase().includes(q);
        const matchesCat = (prod.category_name || '').toLowerCase().includes(q);
        const matchesHsn = prod.hsn_code.toLowerCase().includes(q);
        const matchesVariant = prod.variants.some((v) =>
          v.pack_size.toLowerCase().includes(q) || (v.sku_barcode && v.sku_barcode.toLowerCase().includes(q))
        );
        if (!matchesName && !matchesCat && !matchesHsn && !matchesVariant) {
          return false;
        }
      }

      // Low Stock filter
      if (showLowStockOnly) {
        const hasLowStockVariant = prod.variants.some(
          (v) => (v.low_stock_alert_enabled !== false && v.low_stock_alert_enabled !== 0) && (v.current_stock || 0) <= v.low_stock_threshold
        );
        if (!hasLowStockVariant) return false;
      }

      return true;
    });
  }, [products, allowedCatIds, debouncedSearchQuery, showLowStockOnly]);

  // Group filtered products by sub-category / category with stock count & valuation
  const groupedProducts = useMemo(() => {
    const flatCats = inventoryService.getAllFlatCategories();
    const catMap = new Map(flatCats.map((c) => [c.id, c]));

    // Helper to calculate full hierarchical breadcrumb path
    const getCategoryPath = (catId: string): string => {
      const cat = catMap.get(catId);
      if (!cat) return 'General Products';
      if (!cat.parent_id) return cat.name;
      const parent = catMap.get(cat.parent_id);
      return parent ? `${getCategoryPath(parent.id)} › ${cat.name}` : cat.name;
    };

    const groupMap: Record<
      string,
      {
        categoryId: string;
        categoryName: string;
        categoryPath: string;
        products: Product[];
        totalStock: number;
        totalValuation: number;
      }
    > = {};

    filteredProducts.forEach((prod) => {
      const catId = prod.category_id || 'general';
      if (!groupMap[catId]) {
        const catName = prod.category_name || catMap.get(catId)?.name || 'General / Uncategorized';
        groupMap[catId] = {
          categoryId: catId,
          categoryName: catName,
          categoryPath: getCategoryPath(catId),
          products: [],
          totalStock: 0,
          totalValuation: 0
        };
      }

      groupMap[catId].products.push(prod);

      prod.variants.forEach((v) => {
        const stock = v.current_stock || 0;
        groupMap[catId].totalStock += stock;
        const isTaxIncl = v.tax_inclusive !== undefined && v.tax_inclusive !== null ? Boolean(v.tax_inclusive) : true;
        const baseCost = v.purchase_price || 0;
        const gstRate = prod.gst_rate || 0;
        const costInclGst = isTaxIncl ? baseCost : baseCost * (1 + gstRate / 100);
        groupMap[catId].totalValuation += stock * costInclGst;
      });
    });

    return Object.values(groupMap).sort((a, b) => a.categoryPath.localeCompare(b.categoryPath));
  }, [filteredProducts]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    let totalSkus = 0;
    let totalStockPieces = 0;
    let totalCostValue = 0;
    let totalRetailValue = 0;
    let lowStockCount = 0;

    products.forEach((p) => {
      p.variants.forEach((v) => {
        totalSkus++;
        const stock = v.current_stock || 0;
        totalStockPieces += stock;
        const isTaxIncl = v.tax_inclusive !== undefined && v.tax_inclusive !== null ? Boolean(v.tax_inclusive) : true;
        const baseCost = v.purchase_price || 0;
        const gstRate = p.gst_rate || 0;
        const costInclGst = isTaxIncl ? baseCost : baseCost * (1 + gstRate / 100);
        totalCostValue += stock * costInclGst;
        totalRetailValue += stock * (v.retail_price || 0);
        const isAlertOn = v.low_stock_alert_enabled !== false && v.low_stock_alert_enabled !== 0;
        if (isAlertOn && stock <= v.low_stock_threshold) {
          lowStockCount++;
        }
      });
    });

    return { totalSkus, totalStockPieces, totalCostValue, totalRetailValue, lowStockCount };
  }, [products]);

  const handleToggleLowStockAlert = (variantId: string, enabled: boolean) => {
    try {
      inventoryService.toggleLowStockAlert(variantId, enabled);
      onToast(enabled ? 'Low stock alert unmuted' : 'Low stock alert muted', 'success');
      onRefresh();
    } catch (err: any) {
      onToast('Error toggling alert: ' + err.message, 'error');
    }
  };

  const handleOpenPriceHistory = (prod: Product, variant: ProductVariant) => {
    setSelectedHistProduct(prod);
    setSelectedHistVariant(variant);
    setPriceHistoryModalOpen(true);
  };

  const handleOpenStockAdjust = (prod: Product, variant: ProductVariant) => {
    const currentStocks: Record<string, number> = {};
    locations.forEach((loc) => {
      currentStocks[loc.id] = variant.location_stocks?.[loc.id] ?? 0;
    });

    setAdjustVariantData({
      product: prod,
      variant,
      stocks: currentStocks,
    });
    setAdjustModalOpen(true);
  };

  // Direct Inline Stock Typing on Variant Card
  const handleDirectLocationStockChange = (variantId: string, locationId: string, newQty: number) => {
    inventoryService.setStock(variantId, locationId, newQty);
    onRefresh();
  };

  const handleDeleteVariant = async (prod: Product, variant: ProductVariant) => {
    if (prod.variants.length <= 1) {
      await dialogService.alert({
        title: 'Cannot Delete Only Variant',
        message: `Product "${prod.name}" has only one pack size variant. Every product must have at least one pack size variant.\n\nTo remove this item entirely from inventory, use "Delete Product".`,
      });
      return;
    }

    const confirmed = await dialogService.confirm({
      title: 'Delete Pack Size Variant',
      message: `Delete pack size variant "${variant.pack_size}" from "${prod.name}"?\nAll associated location stock counts and price logs for this variant will be removed.`,
      variant: 'danger',
      confirmLabel: 'Delete Variant',
    });
    if (!confirmed) return;

    const snapshot = inventoryService.getVariantSnapshot(variant.id);
    inventoryService.deleteVariant(variant.id);
    if (snapshot) {
      undoService.push({
        type: 'DELETE_VARIANT',
        description: `Deleted variant "${variant.pack_size}" of "${prod.name}"`,
        undo: () => {
          inventoryService.restoreVariant(snapshot);
          onRefresh();
        },
      });
    }
    onRefresh();
    onToast(`Variant "${variant.pack_size}" deleted. (Press Ctrl+Z to undo)`, 'success');
  };

  const handleDeleteProduct = async (prod: Product) => {
    const confirmed = await dialogService.confirm({
      title: 'Delete Product',
      message: `Delete product "${prod.name}" and all its pack variants?\nStock records across all locations will be permanently deleted.`,
      variant: 'danger',
      confirmLabel: 'Delete Product',
    });
    if (!confirmed) return;

    const snapshot = inventoryService.getProductSnapshot(prod.id);
    inventoryService.deleteProduct(prod.id);
    if (snapshot) {
      undoService.push({
        type: 'DELETE_PRODUCT',
        description: `Deleted product "${prod.name}"`,
        undo: () => {
          inventoryService.restoreProduct(snapshot);
          onRefresh();
        },
      });
    }
    onRefresh();
    onToast(`Product "${prod.name}" deleted. (Press Ctrl+Z to undo)`, 'success');
  };

  const handleMoveProduct = (newCatId: string) => {
    if (!movingProduct || !newCatId) return;
    const oldCatId = movingProduct.category_id;
    const prodName = movingProduct.name;
    const prodId = movingProduct.id;
    inventoryService.moveProduct(prodId, newCatId);
    undoService.push({
      type: 'MOVE_PRODUCT',
      description: `Moved "${prodName}" to another category`,
      undo: () => {
        inventoryService.moveProduct(prodId, oldCatId);
        onRefresh();
      },
    });
    setMovingProduct(null);
    onRefresh();
    onToast(`Product "${prodName}" moved to new category. (Press Ctrl+Z to undo)`, 'success');
  };

  const handleSaveModalAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustVariantData) return;

    for (const [locId, qty] of Object.entries(adjustVariantData.stocks)) {
      inventoryService.setStock(adjustVariantData.variant.id, locId, Number(qty) || 0);
    }

    onToast(`Stock updated for ${adjustVariantData.variant.pack_size}`, 'success');
    setAdjustModalOpen(false);
    onRefresh();
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      {/* 1. Category Tree Sidebar (Unlimited Nesting) */}
      <CategoryTreeView
        categories={categories}
        selectedCategoryId={selectedCategoryId}
        onSelectCategory={(id) => setSelectedCategoryId(id)}
        onAddCategory={(name, parentId, hsnCode) => {
          inventoryService.addCategory(name, parentId, '', hsnCode || '');
          onRefresh();
          onToast('Category added with default HSN code', 'success');
        }}
        onEditCategory={(id, name, parentId, hsnCode) => {
          inventoryService.updateCategory(id, name, parentId, '', hsnCode || '', true);
          onRefresh();
          onToast('Category and associated product HSN codes updated', 'success');
        }}
        onDeleteCategory={(id) => {
          inventoryService.deleteCategory(id);
          onRefresh();
          onToast('Category deleted', 'success');
        }}
        onRefresh={onRefresh}
      />

      {/* 2. Main Product Inventory Panel */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-slate-50/50 dark:bg-slate-950 p-6 space-y-4">
        {/* Top Header & Actions */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <Package className="w-6 h-6 text-indigo-600" />
              <span>Inventory & Multi-Location Stock Typing</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Direct keyboard typing for all numbers, multi-location stock boxes, custom units & pricing
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Refresh Button */}
            <button
              onClick={() => {
                onRefresh();
                onToast('Inventory catalog refreshed from SQLite', 'success');
              }}
              title="Refresh Inventory state"
              className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60 text-slate-600 dark:text-slate-300 transition cursor-pointer shadow-sm"
            >
              <RefreshCw className="w-4 h-4 text-indigo-500" />
            </button>

            {/* Manage Storage Locations */}
            <button
              onClick={() => setLocationModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 text-xs font-semibold shadow-sm transition cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-indigo-500" />
              <span>Locations ({locations.length})</span>
            </button>

            {/* Add Product Button */}
            <button
              onClick={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Product</span>
            </button>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <span className="text-[11px] text-slate-400 font-medium block mb-0.5">Total Products / SKUs</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-black text-slate-900 dark:text-white">
                {products.length}
              </span>
              <span className="text-[11px] font-semibold text-slate-500">
                ({metrics.totalSkus} pack variants)
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <span className="text-[11px] text-slate-400 font-medium block mb-0.5">Total Stock Pieces</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-black text-indigo-600 dark:text-indigo-400">
                {metrics.totalStockPieces.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-500">units total</span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-transparent dark:from-emerald-950/40 dark:via-teal-950/20 border border-emerald-300/80 dark:border-emerald-800 shadow-sm">
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[11px] text-emerald-800 dark:text-emerald-300 font-bold block">
                Total Stock Value (₹)
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] px-1.5 py-0.2 rounded font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                  Incl. GST
                </span>
                <button
                  type="button"
                  onClick={togglePrivacy}
                  title="Toggle Privacy Mask"
                  className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 transition cursor-pointer"
                >
                  {isMasked ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 opacity-70" />}
                </button>
              </div>
            </div>
            <div className="text-xl font-black text-emerald-700 dark:text-emerald-300 font-mono">
              {isMasked ? '₹ ••••••' : formatCurrency(metrics.totalCostValue)}
            </div>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5 font-medium">
              Live Stock Valuation (Purchase Price Incl. GST)
            </span>
          </div>

          <div
            onClick={() => setShowLowStockOnly(!showLowStockOnly)}
            className={`p-3.5 rounded-2xl border shadow-sm cursor-pointer transition-all ${
              showLowStockOnly
                ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 ring-2 ring-amber-400'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[11px] text-slate-400 font-medium">Low Stock Alerts</span>
              {metrics.lowStockCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              )}
            </div>
            <div className="flex items-baseline gap-1.5">
              <span
                className={`text-xl font-black ${
                  metrics.lowStockCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'
                }`}
              >
                {metrics.lowStockCount}
              </span>
              <span className="text-[11px] text-slate-500">
                {showLowStockOnly ? 'Showing only low' : 'variants low'}
              </span>
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="relative flex-1 min-w-[280px]">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products by name, variant, HSN, barcode..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowLowStockOnly(!showLowStockOnly)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                showLowStockOnly
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Low Stock Warning</span>
            </button>
          </div>
        </div>

        {/* Product Table with Direct Typing per Location */}
        <div className="flex-1 overflow-y-auto scrollbar-thin rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          {groupedProducts.length === 0 ? (
            <div className="p-16 text-center text-slate-400 dark:text-slate-500">
              <Package className="w-12 h-12 mx-auto mb-3 opacity-30 text-indigo-500" />
              <p className="text-sm font-semibold">No products found matching your filters</p>
              <p className="text-xs mt-1">Try clearing search or category filter</p>
            </div>
          ) : (
            <div className="space-y-6 p-3">
              {groupedProducts.map((group) => (
                <div key={group.categoryId} className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
                  {/* Sticky Sub-Category Section Header */}
                  <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <Folder className="w-4 h-4 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                      <span className="font-extrabold text-xs text-slate-900 dark:text-white tracking-wide">
                        {group.categoryPath}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                        {group.products.length} {group.products.length === 1 ? 'Product' : 'Products'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <div className="flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
                        <span className="text-[11px] text-slate-400">Total Stock:</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {group.totalStock.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-slate-400">units</span>
                      </div>

                      <div className="h-3 w-px bg-slate-300 dark:bg-slate-600" />

                      <div className="flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                        <span className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80">Stock Valuation:</span>
                        <span className="font-mono font-black">
                          {isMasked ? '₹ ••••••' : formatCurrency(group.totalValuation)}
                        </span>
                        <span className="text-[9px] uppercase tracking-wider font-extrabold px-1 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                          Incl. GST
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Products belonging to this category */}
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80 bg-white dark:bg-slate-900">
                    {group.products.map((prod) => (
                <div
                  key={prod.id}
                  className="p-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  {/* Parent Product Row */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-50 to-indigo-100 dark:from-indigo-950 dark:to-slate-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-sm shadow-sm flex-shrink-0">
                        {prod.name.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                            {prod.name}
                          </h3>
                          {Boolean(prod.is_paint_base) && (
                            <span className="px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 text-[10px] font-extrabold tracking-wider uppercase border border-violet-200 dark:border-violet-800">
                              Paint Base
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-mono font-medium">
                            HSN: {prod.hsn_code}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                            GST {prod.gst_rate}%
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                          Category: <span className="text-slate-700 dark:text-slate-300 font-medium">{prod.category_name}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 self-end md:self-auto">
                      <button
                        onClick={() => {
                          setMovingProduct(prod);
                          setDestinationCatId(prod.category_id);
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-medium flex items-center gap-1 transition cursor-pointer"
                        title="Move Product to Another Category"
                      >
                        <FolderInput className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Move</span>
                      </button>
                      <button
                        onClick={() => {
                          setEditingProduct(prod);
                          setProductModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-medium flex items-center gap-1 transition cursor-pointer"
                        title="Edit Product & Variants"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(prod)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 text-xs transition cursor-pointer"
                        title="Delete Product"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Multi-Pack Variants Cards with DIRECT KEYBOARD TYPING per Location */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 pt-1">
                    {prod.variants.map((v) => {
                      const stock = v.current_stock || 0;
                      const isAlertOn = v.low_stock_alert_enabled !== false && v.low_stock_alert_enabled !== 0;
                      const isLow = isAlertOn && stock <= v.low_stock_threshold;
                      const isMutedLow = !isAlertOn && stock <= v.low_stock_threshold;

                      return (
                        <div
                          key={v.id}
                          className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between ${
                            isLow
                              ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60 shadow-sm'
                              : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/60'
                          }`}
                        >
                          <div>
                            {/* Card Top: Variant Pack Size & Action Buttons */}
                            <div className="flex items-center justify-between mb-2">
                              <span className="font-extrabold text-xs text-indigo-700 dark:text-indigo-400 px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-900 shadow-2xs">
                                {v.pack_size}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleToggleLowStockAlert(v.id, !isAlertOn)}
                                  title={isAlertOn ? "Low Stock Alert Active (Click to Mute)" : "Low Stock Alert Muted (Click to Unmute)"}
                                  className={`p-1 rounded-md transition cursor-pointer ${
                                    isAlertOn
                                      ? 'text-amber-500 hover:text-amber-600 dark:text-amber-400'
                                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 opacity-60'
                                  }`}
                                >
                                  {isAlertOn ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  onClick={() => handleOpenPriceHistory(prod, v)}
                                  title="View Purchase Price History Log"
                                  className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-md transition cursor-pointer"
                                >
                                  <History className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleOpenStockAdjust(prod, v)}
                                  title="Quick Multi-Location Stock Editor"
                                  className="p-1 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-md transition cursor-pointer"
                                >
                                  <ArrowUpDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteVariant(prod, v)}
                                  title={`Delete variant "${v.pack_size}"`}
                                  className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Rates breakdown */}
                            <div className="grid grid-cols-2 gap-1 text-[11px] mb-2 bg-white/60 dark:bg-slate-800/60 p-2 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
                              <div>
                                <span className="text-slate-400 block text-[10px]">Purchase Cost:</span>
                                <span className="font-bold text-slate-700 dark:text-slate-300">
                                  {formatCurrency(v.purchase_price)}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400 block text-[10px]">Retail Selling:</span>
                                <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                                  {formatCurrency(v.retail_price)}
                                </span>
                              </div>
                            </div>

                            {/* Conversion ratio */}
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-slate-800/80 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700/60 mb-2 truncate">
                              1 {v.secondary_unit} = {v.conversion_factor} {v.base_unit}
                            </div>
                          </div>

                          {/* DIRECT KEYBOARD-TYPABLE MULTI-LOCATION STOCK BOXES */}
                          <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              <span>Stock per Location</span>
                              <span
                                onClick={() => setLocationModalOpen(true)}
                                className="text-indigo-500 hover:underline cursor-pointer lowercase"
                              >
                                + location
                              </span>
                            </div>

                            {/* Typable stock input for every location */}
                            <div className="space-y-1">
                              {locations.map((loc) => {
                                const currentLocQty = v.location_stocks?.[loc.id] ?? 0;
                                return (
                                  <div
                                    key={loc.id}
                                    className="flex items-center justify-between gap-1 text-xs bg-white dark:bg-slate-900 px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700"
                                  >
                                    <span className="text-slate-600 dark:text-slate-300 font-semibold truncate max-w-[90px]">
                                      {loc.name}:
                                    </span>
                                    <div className="flex items-center gap-1">
                                      <NumericInput
                                        value={currentLocQty}
                                        fallbackOnBlur={0}
                                        onChange={(val) => {
                                          const parsed = val === '' ? 0 : Number(val);
                                          handleDirectLocationStockChange(v.id, loc.id, parsed);
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            (e.target as HTMLInputElement).blur();
                                          }
                                        }}
                                        className="w-16 px-1.5 py-0.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-right font-black text-xs text-indigo-600 dark:text-indigo-400 focus:ring-2 focus:ring-indigo-500"
                                      />
                                      <span className="text-[10px] text-slate-400 font-medium">
                                        {v.base_unit}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Total Stock Indicator */}
                            <div className="flex items-center justify-between text-xs pt-1.5 font-extrabold">
                              <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                                Total Stock:
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`text-sm ${
                                    isLow
                                      ? 'text-amber-600 dark:text-amber-400 font-black'
                                      : 'text-slate-900 dark:text-white font-black'
                                  }`}
                                >
                                  {stock} {v.base_unit}
                                </span>
                                {isLow && (
                                  <span className="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 text-[9px] font-black">
                                    LOW
                                  </span>
                                )}
                                {isMutedLow && (
                                  <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[9px] font-bold" title="Low stock alert muted by user">
                                    LOW (MUTED)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    )}
        </div>
      </div>

      {/* Modals */}
      {productModalOpen && (
        <ProductModal
          product={editingProduct}
          categories={categories}
          units={units}
          locations={locations}
          defaultCategoryId={selectedCategoryId}
          onSave={(data) => {
            inventoryService.saveProduct(data);
            setProductModalOpen(false);
            onRefresh();
            onToast(editingProduct ? 'Product updated' : 'Product created', 'success');
          }}
          onClose={() => setProductModalOpen(false)}
        />
      )}

      {priceHistoryModalOpen && selectedHistProduct && selectedHistVariant && (
        <PriceHistoryModal
          product={selectedHistProduct}
          variant={selectedHistVariant}
          history={inventoryService.getPriceHistory(selectedHistVariant.id)}
          onClose={() => setPriceHistoryModalOpen(false)}
        />
      )}

      {locationModalOpen && (
        <LocationManagerModal
          locations={locations}
          onAddLocation={(name) => {
            inventoryService.addLocation(name);
            onRefresh();
            onToast(`Location "${name}" added`, 'success');
          }}
          onUpdateLocation={(id, name) => {
            inventoryService.updateLocation(id, name);
            onRefresh();
            onToast('Location updated', 'success');
          }}
          onDeleteLocation={(id) => {
            inventoryService.deleteLocation(id);
            onRefresh();
            onToast('Location deleted', 'success');
          }}
          onClose={() => setLocationModalOpen(false)}
        />
      )}

      {/* Quick Multi-Location Stock Modal */}
      {adjustModalOpen && adjustVariantData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Direct Multi-Location Stock Allocation
            </h3>
            <p className="text-xs text-slate-500">
              {adjustVariantData.product.name} — <strong className="text-indigo-600">{adjustVariantData.variant.pack_size}</strong>
            </p>

            <form onSubmit={handleSaveModalAdjust} className="space-y-3">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Type Exact Stock per Storage Location ({adjustVariantData.variant.base_unit}):
              </label>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {locations.map((loc) => (
                  <div
                    key={loc.id}
                    className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                  >
                    <span className="font-bold text-xs text-slate-800 dark:text-slate-200">
                      {loc.name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <NumericInput
                        value={adjustVariantData.stocks[loc.id] ?? 0}
                        fallbackOnBlur={0}
                        onChange={(val) => {
                          const parsed = val === '' ? 0 : Number(val);
                          setAdjustVariantData((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  stocks: {
                                    ...prev.stocks,
                                    [loc.id]: parsed,
                                  },
                                }
                              : null
                          );
                        }}
                        className="w-24 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-black text-sm text-right text-indigo-600 dark:text-indigo-400 focus:ring-2 focus:ring-indigo-500"
                      />
                      <span className="text-xs text-slate-400 font-medium">
                        {adjustVariantData.variant.base_unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAdjustModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md"
                >
                  Save All Locations
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Move Product Modal */}
      {movingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FolderInput className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Move Product
                </h3>
              </div>
              <button
                onClick={() => setMovingProduct(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Move product <strong className="text-slate-900 dark:text-white font-extrabold">{movingProduct.name}</strong> to a different category:
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Destination Category:
                </label>
                <select
                  value={destinationCatId}
                  onChange={(e) => setDestinationCatId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.id === movingProduct.category_id ? '(Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-[11px] text-indigo-700 dark:text-indigo-300">
                All pack sizes, multi-location stock counts, and purchase price logs will stay 100% intact with zero data loss.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMovingProduct(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!destinationCatId || destinationCatId === movingProduct.category_id}
                onClick={() => handleMoveProduct(destinationCatId)}
                className="px-5 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50 cursor-pointer"
              >
                Confirm Move
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
