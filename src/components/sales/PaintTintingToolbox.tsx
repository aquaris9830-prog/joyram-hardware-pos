import React from 'react';
import { Palette, Sparkles, Plus, AlertCircle, Info, X } from 'lucide-react';
import { InvoiceItem } from '../../types';
import { formatCurrency } from '../../utils/formatters';

interface PaintTintingToolboxProps {
  selectedItem: InvoiceItem | null;
  onUpdateSelectedItem: (updates: Partial<InvoiceItem>) => void;
  width?: number;
  onStartResize?: (e: React.MouseEvent) => void;
  isOpen?: boolean;
  onToggleOpen?: () => void;
}

export const PaintTintingToolbox: React.FC<PaintTintingToolboxProps> = ({
  selectedItem,
  onUpdateSelectedItem,
  width = 320,
  onStartResize,
  isOpen = true,
  onToggleOpen,
}) => {
  // If drawer is collapsed, return null (toggled via Billing Controls action button)
  if (!isOpen) {
    return null;
  }

  if (!selectedItem) {
    return (
      <div
        style={{ width: `${width}px` }}
        className="relative bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 p-5 flex flex-col items-center justify-between text-center text-slate-400 select-none flex-shrink-0"
      >
        {onStartResize && (
          <div
            onMouseDown={onStartResize}
            className="absolute left-0 top-0 bottom-0 w-2 cursor-col-resize hover:bg-indigo-500/50 transition z-20"
            title="Drag to resize toolbox"
          />
        )}
        <div className="w-full flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <Palette className="w-4 h-4 text-purple-500" />
            <span>Tinting Drawer</span>
          </span>
          {onToggleOpen && (
            <button
              type="button"
              onClick={onToggleOpen}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Collapse Drawer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-col items-center justify-center py-16">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-3">
            <Palette className="w-6 h-6" />
          </div>
          <h4 className="font-bold text-sm text-slate-700 dark:text-slate-300">
            Paint Tinting Toolbox
          </h4>
          <p className="text-xs text-slate-400 mt-1 max-w-[200px]">
            Select any billing row to configure custom shade tinting, color codes & stainer costs.
          </p>
        </div>

        <div className="w-full pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
          Auto-expands on Paint Base selection
        </div>
      </div>
    );
  }

  const isBase = Boolean(selectedItem.is_paint_base);
  const baseRate = selectedItem.rate || 0;
  const stainerPrice = selectedItem.stainer_price || 0;
  const bundledRate = baseRate + stainerPrice;

  return (
    <div
      style={{ width: `${width}px` }}
      className="relative bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between overflow-y-auto flex-shrink-0 scrollbar-thin"
    >
      {onStartResize && (
        <div
          onMouseDown={onStartResize}
          className="absolute left-0 top-0 bottom-0 w-2 cursor-col-resize hover:bg-indigo-500/50 transition z-20"
          title="Drag to resize toolbox"
        />
      )}
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isBase
                  ? 'bg-purple-100 dark:bg-purple-950/70 text-purple-600 dark:text-purple-400'
                  : 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400'
              }`}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>Paint Tinting Engine</span>
                {isBase && (
                  <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
                )}
              </h4>
              <p className="text-[11px] text-slate-400 truncate max-w-[170px]">
                {selectedItem.product_name} ({selectedItem.pack_size})
              </p>
            </div>
          </div>
          {onToggleOpen && (
            <button
              type="button"
              onClick={onToggleOpen}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Collapse Drawer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {isBase ? (
          <div className="p-3 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/80 space-y-1">
            <span className="text-[10px] uppercase font-extrabold tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Paint Base Product Active</span>
            </span>
            <p className="text-[11px] text-purple-900 dark:text-purple-200 leading-tight">
              Enter color code/shade name and stainer charge below. The bill will bundle them cleanly.
            </p>
          </div>
        ) : (
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-[10px] uppercase font-extrabold tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              <span>Standard Hardware / Non-Base Item</span>
            </span>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-tight">
              You can still specify a shade name or tinting surcharge for this line item.
            </p>
          </div>
        )}

        {/* Color Code / Shade Name Input */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
            Color Code / Shade Name
          </label>
          <input
            type="text"
            value={selectedItem.color_code || ''}
            onChange={(e) => onUpdateSelectedItem({ color_code: e.target.value })}
            placeholder="e.g. Royale Luxury 7412 Morning Glory"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition"
          />
        </div>

        {/* Stainer Tinting Cost (₹) */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Stainer / Colorant Cost (₹)
            </label>
            <span className="text-[10px] text-purple-600 dark:text-purple-400 font-semibold">
              Added to Rate
            </span>
          </div>
          <input
            type="number"
            min="0"
            step="any"
            value={stainerPrice || ''}
            onFocus={(e) => e.target.select()}
            onChange={(e) =>
              onUpdateSelectedItem({ stainer_price: Number(e.target.value) || 0 })
            }
            placeholder="0.00"
            className="w-full px-3 py-2 rounded-xl border border-purple-300 dark:border-purple-800 bg-purple-50/30 dark:bg-purple-950/20 text-xs font-bold text-purple-900 dark:text-purple-200 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition"
          />
        </div>

        {/* Bundled Rate Breakdown */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
          <div className="flex justify-between text-slate-500">
            <span>Base Retail Rate:</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {formatCurrency(baseRate)}
            </span>
          </div>
          <div className="flex justify-between text-purple-600 dark:text-purple-400 font-semibold">
            <span>+ Stainer Tinting:</span>
            <span>+{formatCurrency(stainerPrice)}</span>
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between font-bold text-slate-900 dark:text-white">
            <span>Bundled Rate / Unit:</span>
            <span className="text-sm font-black text-purple-600 dark:text-purple-400">
              {formatCurrency(bundledRate)}
            </span>
          </div>
        </div>
      </div>

      {/* Footer Info */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-400 space-y-1">
        <p className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>Rates are auto-bundled on customer invoices</span>
        </p>
        <p className="text-[10px]">
          Customer sees: {selectedItem.product_name} - {selectedItem.color_code || 'Base'} @ {formatCurrency(bundledRate)}
        </p>
      </div>
    </div>
  );
};
