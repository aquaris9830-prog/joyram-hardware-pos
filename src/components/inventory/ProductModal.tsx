import React, { useState, useEffect, useRef } from 'react';
import { X, Plus, Trash2, Package, Sparkles, AlertCircle, Layers } from 'lucide-react';
import { Category, Location, Product, Unit } from '../../types';
import { NumericInput } from '../common/NumericInput';
import { dialogService } from '../../services/dialogService';

interface ProductModalProps {
  product?: Product | null;
  categories: Category[];
  units: Unit[];
  locations: Location[];
  onSave: (data: any) => void;
  onClose: () => void;
  defaultCategoryId?: string | null;
}

export const DEFAULT_PACK_SIZES = ['900 ml', '1 L', '3.6 L', '4 L', '9 L', '10 L', '18 L', '20 L'];

interface VariantFormState {
  id?: string;
  pack_size: string;
  base_unit: string;
  secondary_unit: string;
  conversion_factor: number;
  has_secondary_unit: boolean;
  low_stock_alert_enabled: boolean;
  purchase_price: number;
  wholesale_price: number;
  retail_price: number;
  tax_inclusive?: boolean;
  low_stock_threshold: number;
  sku_barcode: string;
  initial_stocks: Record<string, number>;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  product,
  categories,
  units,
  locations,
  onSave,
  onClose,
  defaultCategoryId,
}) => {
  const initialCatId = product?.category_id || defaultCategoryId || categories[0]?.id || '';
  const initialCatHsn = categories.find((c) => c.id === initialCatId)?.hsn_code;

  const [name, setName] = useState(product?.name || '');
  const [categoryId, setCategoryId] = useState(initialCatId);
  const [hsnCode, setHsnCode] = useState(product?.hsn_code || initialCatHsn || '3208');
  const [gstRate, setGstRate] = useState(product?.gst_rate || 18);
  const [taxInclusive, setTaxInclusive] = useState<boolean>(product?.tax_inclusive !== undefined ? Boolean(product.tax_inclusive) : true);
  const [description, setDescription] = useState(product?.description || '');
  const [isPaintBase, setIsPaintBase] = useState(Boolean(product?.is_paint_base));
  const [error, setError] = useState('');

  const [variants, setVariants] = useState<VariantFormState[]>(
    product && product.variants.length > 0
      ? product.variants.map((v) => ({
          id: v.id,
          pack_size: v.pack_size,
          base_unit: v.base_unit,
          secondary_unit: v.secondary_unit,
          conversion_factor: v.conversion_factor,
          has_secondary_unit: v.has_secondary_unit !== undefined && v.has_secondary_unit !== null ? Boolean(v.has_secondary_unit) : true,
          low_stock_alert_enabled: v.low_stock_alert_enabled !== undefined && v.low_stock_alert_enabled !== null ? Boolean(v.low_stock_alert_enabled) : true,
          purchase_price: v.purchase_price,
          wholesale_price: v.wholesale_price,
          retail_price: v.retail_price,
          tax_inclusive: v.tax_inclusive !== undefined ? Boolean(v.tax_inclusive) : true,
          low_stock_threshold: v.low_stock_threshold,
          sku_barcode: v.sku_barcode || '',
          initial_stocks: v.location_stocks || {},
        }))
      : [
          {
            pack_size: '1 L',
            base_unit: 'Pieces',
            secondary_unit: 'Carton',
            conversion_factor: 6,
            has_secondary_unit: true,
            low_stock_alert_enabled: true,
            purchase_price: 0,
            wholesale_price: 0,
            retail_price: 0,
            tax_inclusive: true,
            low_stock_threshold: 5,
            sku_barcode: '',
            initial_stocks: {},
          },
        ]
  );

  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      {
        pack_size: '500 ml',
        base_unit: 'Pieces',
        secondary_unit: 'Carton',
        conversion_factor: 8,
        has_secondary_unit: true,
        low_stock_alert_enabled: true,
        purchase_price: 0,
        wholesale_price: 0,
        retail_price: 0,
        tax_inclusive: taxInclusive,
        low_stock_threshold: 5,
        sku_barcode: '',
        initial_stocks: {},
      },
    ]);
  };

  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTimeout(() => {
      nameInputRef.current?.focus();
    }, 50);
  }, []);

  const removeVariant = (idx: number) => {
    if (variants.length <= 1) {
      dialogService.alert('Product must have at least one pack size variant.');
      return;
    }
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateVariant = (idx: number, field: keyof VariantFormState, val: any) => {
    setVariants((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: val };
      return next;
    });
  };

  const updateVariantStock = (idx: number, locId: string, val: number) => {
    setVariants((prev) => {
      const next = [...prev];
      const curStocks = { ...next[idx].initial_stocks };
      curStocks[locId] = val;
      next[idx].initial_stocks = curStocks;
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Product Name is required');
      return;
    }
    if (!categoryId) {
      setError('Please select a Category');
      return;
    }
    if (variants.some((v) => !v.pack_size.trim())) {
      setError('All variants must have a pack size specified (e.g. 4 L, 500 ml)');
      return;
    }

    onSave({
      id: product?.id,
      name: name.trim(),
      category_id: categoryId,
      hsn_code: hsnCode.trim(),
      gst_rate: Number(gstRate) || 18,
      tax_inclusive: taxInclusive,
      description: description.trim(),
      is_paint_base: isPaintBase,
      variants,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                {product ? 'Edit Product & Variants' : 'Add New Inventory Product'}
              </h3>
              <p className="text-xs text-slate-400">
                Multi-Pack Variant Architecture with editable unit conversions
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Core Master Info */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-1">
                Product Name *
              </label>
              <input
                ref={nameInputRef}
                type="text"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Snow White Gloss Enamel"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-1">
                Category *
              </label>
              <select
                value={categoryId}
                onChange={(e) => {
                  const newCatId = e.target.value;
                  setCategoryId(newCatId);
                  const foundCat = categories.find((c) => c.id === newCatId);
                  if (foundCat?.hsn_code) {
                    setHsnCode(foundCat.hsn_code);
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-indigo-500"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-1">
                HSN / SAC Code
              </label>
              <input
                type="text"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="e.g. 3208"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  GST Rate
                </label>
                <select
                  value={taxInclusive ? 'INCL' : 'EXCL'}
                  onChange={(e) => {
                    const isInc = e.target.value === 'INCL';
                    setTaxInclusive(isInc);
                    setVariants((prev) => prev.map((v) => ({ ...v, tax_inclusive: isInc })));
                  }}
                  title="Default tax mode for prices"
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 cursor-pointer"
                >
                  <option value="INCL">Incl. GST ▾</option>
                  <option value="EXCL">Excl. GST ▾</option>
                </select>
              </div>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-indigo-500"
              >
                <option value={0}>0% (Exempt)</option>
                <option value={5}>5%</option>
                <option value={12}>12%</option>
                <option value={18}>18% (Standard Paint)</option>
                <option value={28}>28%</option>
              </select>
            </div>

            {/* Paint Base Toggle */}
            <div className="md:col-span-3 flex items-center gap-3 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20">
              <input
                type="checkbox"
                id="paint_base_check"
                checked={isPaintBase}
                onChange={(e) => setIsPaintBase(e.target.checked)}
                className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
              />
              <label htmlFor="paint_base_check" className="text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                <span className="font-bold text-indigo-700 dark:text-indigo-400">
                  Is this a Tintable Paint Base?
                </span>{' '}
                <span className="text-slate-500 dark:text-slate-400">
                  (Enables automatic Color Code & Stainer Tinting price calculator in Sales & Billing)
                </span>
              </label>
            </div>
          </div>

          {/* Variants Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-500" />
                  Pack Size / Quantity Variants ({variants.length})
                </h4>
                <p className="text-xs text-slate-400">
                  Configure 4 L, 1 L, 500 ml, 200 ml, etc. with per-variant unit conversions & rates.
                </p>
              </div>
              <button
                type="button"
                onClick={addVariant}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Variant</span>
              </button>
            </div>

            {/* Variants Card List */}
            <div className="space-y-4">
              {variants.map((v, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                        Variant #{idx + 1}
                      </span>
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={v.has_secondary_unit}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            updateVariant(idx, 'has_secondary_unit', checked);
                            if (!checked) {
                              updateVariant(idx, 'conversion_factor', 1);
                              updateVariant(idx, 'secondary_unit', v.base_unit);
                            }
                          }}
                          className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span>Enable Secondary Unit (Carton Conversion)</span>
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeVariant(idx)}
                      className="text-slate-400 hover:text-rose-500 p-1 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                          Pack Size *
                        </label>
                        <select
                          value={DEFAULT_PACK_SIZES.includes(v.pack_size) ? v.pack_size : ''}
                          onChange={(e) => {
                            if (e.target.value) {
                              updateVariant(idx, 'pack_size', e.target.value);
                            }
                          }}
                          className="text-[9px] font-bold px-1 py-0.2 rounded border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 cursor-pointer"
                          title="Quick select standard size"
                        >
                          <option value="">Presets ▾</option>
                          {DEFAULT_PACK_SIZES.map((sz) => (
                            <option key={sz} value={sz}>{sz}</option>
                          ))}
                        </select>
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          list={`pack-sizes-${idx}`}
                          value={v.pack_size}
                          onChange={(e) => updateVariant(idx, 'pack_size', e.target.value)}
                          placeholder="e.g. 4 L, 500 ml"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:ring-1 focus:ring-indigo-500"
                        />
                        <datalist id={`pack-sizes-${idx}`}>
                          {DEFAULT_PACK_SIZES.map((size) => (
                            <option key={size} value={size} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                        Base Unit
                      </label>
                      <select
                        value={v.base_unit}
                        onChange={(e) => updateVariant(idx, 'base_unit', e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs focus:ring-1 focus:ring-indigo-500"
                      >
                        {units.map((u) => (
                          <option key={u.id} value={u.name}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {v.has_secondary_unit ? (
                      <>
                        <div>
                          <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                            Secondary Unit
                          </label>
                          <select
                            value={v.secondary_unit}
                            onChange={(e) => updateVariant(idx, 'secondary_unit', e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs focus:ring-1 focus:ring-indigo-500"
                          >
                            {units.map((u) => (
                              <option key={u.id} value={u.name}>
                                {u.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                            1 {v.secondary_unit} = ?
                          </label>
                          <div className="flex items-center gap-1">
                            <NumericInput
                              value={v.conversion_factor}
                              fallbackOnBlur={1}
                              min={0.01}
                              onChange={(val) =>
                                updateVariant(idx, 'conversion_factor', val === '' ? '' : val)
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold text-center focus:ring-1 focus:ring-indigo-500"
                            />
                            <span className="text-[10px] text-slate-400">{v.base_unit}</span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="col-span-2 flex items-center justify-center p-2 rounded-lg bg-slate-100/70 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 text-[11px]">
                        <span>Primary Unit Only (No Carton Conversion)</span>
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Purchase (Cost) ₹
                        </label>
                        <select
                          value={v.tax_inclusive !== false ? 'INCL' : 'EXCL'}
                          onChange={(e) => updateVariant(idx, 'tax_inclusive', e.target.value === 'INCL')}
                          className="text-[9px] font-bold px-1 py-0.2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          <option value="INCL">Incl. GST ▾</option>
                          <option value="EXCL">Excl. GST ▾</option>
                        </select>
                      </div>
                      <NumericInput
                        value={v.purchase_price}
                        fallbackOnBlur={0}
                        onChange={(val) =>
                          updateVariant(idx, 'purchase_price', val === '' ? '' : val)
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold text-indigo-600 dark:text-indigo-400 focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Retail Price ₹
                        </label>
                        <select
                          value={v.tax_inclusive !== false ? 'INCL' : 'EXCL'}
                          onChange={(e) => updateVariant(idx, 'tax_inclusive', e.target.value === 'INCL')}
                          className="text-[9px] font-bold px-1 py-0.2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          <option value="INCL">Incl. GST ▾</option>
                          <option value="EXCL">Excl. GST ▾</option>
                        </select>
                      </div>
                      <NumericInput
                        value={v.retail_price}
                        fallbackOnBlur={0}
                        onChange={(val) =>
                          updateVariant(idx, 'retail_price', val === '' ? '' : val)
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold text-emerald-600 dark:text-emerald-400 focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Second row: Wholesale, Low stock threshold, Location initial stock */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] font-semibold text-slate-400">
                          Wholesale Price ₹
                        </label>
                        <select
                          value={v.tax_inclusive !== false ? 'INCL' : 'EXCL'}
                          onChange={(e) => updateVariant(idx, 'tax_inclusive', e.target.value === 'INCL')}
                          className="text-[8px] font-bold px-1 py-0.2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          <option value="INCL">Incl ▾</option>
                          <option value="EXCL">Excl ▾</option>
                        </select>
                      </div>
                      <NumericInput
                        value={v.wholesale_price}
                        fallbackOnBlur={0}
                        onChange={(val) =>
                          updateVariant(idx, 'wholesale_price', val === '' ? '' : val)
                        }
                        className="w-full px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] font-semibold text-slate-400">
                          Low Stock Alert At
                        </label>
                        <label className="flex items-center gap-1 text-[9px] font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={v.low_stock_alert_enabled}
                            onChange={(e) => updateVariant(idx, 'low_stock_alert_enabled', e.target.checked)}
                            className="w-3 h-3 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                          />
                          <span>Alert {v.low_stock_alert_enabled ? 'ON' : 'OFF'}</span>
                        </label>
                      </div>
                      <NumericInput
                        value={v.low_stock_threshold}
                        fallbackOnBlur={5}
                        onChange={(val) =>
                          updateVariant(idx, 'low_stock_threshold', val === '' ? '' : val)
                        }
                        className={`w-full px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold ${
                          v.low_stock_alert_enabled ? 'text-slate-800 dark:text-slate-200' : 'text-slate-400 opacity-60'
                        }`}
                      />
                    </div>

                    {/* Location stock inputs with DIRECT TYPING */}
                    {locations.map((loc) => (
                      <div key={loc.id}>
                        <label className="text-[10px] font-semibold text-slate-400 block mb-0.5 truncate">
                          Stock @ {loc.name}
                        </label>
                        <NumericInput
                          value={v.initial_stocks[loc.id] ?? 0}
                          fallbackOnBlur={0}
                          onChange={(val) =>
                            updateVariantStock(idx, loc.id, val === '' ? 0 : Number(val))
                          }
                          className="w-full px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-black text-indigo-600 dark:text-indigo-400"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/20 transition cursor-pointer"
          >
            {product ? 'Save Changes' : 'Create Product'}
          </button>
        </div>
      </div>
    </div>
  );
};
