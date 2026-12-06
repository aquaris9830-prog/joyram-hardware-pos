import React, { useState } from 'react';
import {
  Folder,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  Edit2,
  Trash2,
  Plus,
  Layers,
  Scissors,
  CheckCircle2,
  X,
  FolderInput
} from 'lucide-react';
import { Category } from '../../types';
import { inventoryService } from '../../services/inventoryService';
import { dialogService } from '../../services/dialogService';
import { undoService } from '../../services/undoService';

interface CategoryTreeViewProps {
  categories: Category[];
  selectedCategoryId: string | null;
  onSelectCategory: (id: string | null) => void;
  onAddCategory: (name: string, parentId: string | null, hsnCode?: string) => void;
  onEditCategory: (id: string, name: string, parentId: string | null, hsnCode?: string) => void;
  onDeleteCategory: (id: string) => void;
  onRefresh?: () => void;
}

export const CategoryTreeView: React.FC<CategoryTreeViewProps> = ({
  categories,
  selectedCategoryId,
  onSelectCategory,
  onAddCategory,
  onEditCategory,
  onDeleteCategory,
  onRefresh,
}) => {
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    cat_paint_items: true,
    cat_hardware_items: true,
    cat_pipe_items: true,
  });

  const [cutCategory, setCutCategory] = useState<Category | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [targetParentId, setTargetParentId] = useState<string | null>(null);
  const [targetCatId, setTargetCatId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryHsn, setCategoryHsn] = useState('');

  const flatCategories = inventoryService.getAllFlatCategories();

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openAdd = (parentId: string | null, e: React.MouseEvent) => {
    e.stopPropagation();
    setModalMode('add');
    setTargetParentId(parentId);
    setCategoryName('');
    setCategoryHsn('');
    setModalOpen(true);
  };

  const openEdit = (cat: Category, e: React.MouseEvent) => {
    e.stopPropagation();
    setModalMode('edit');
    setTargetCatId(cat.id);
    setTargetParentId(cat.parent_id);
    setCategoryName(cat.name);
    setCategoryHsn(cat.hsn_code || '');
    setModalOpen(true);
  };

  const handlePasteCategory = (newParentId: string | null, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!cutCategory) return;
    const origParentId = cutCategory.parent_id;
    const catName = cutCategory.name;
    const catId = cutCategory.id;

    try {
      inventoryService.moveCategory(catId, newParentId);
      undoService.push({
        type: 'MOVE_CATEGORY',
        description: `Moved category "${catName}"`,
        undo: () => {
          inventoryService.moveCategory(catId, origParentId);
          if (onRefresh) onRefresh();
        },
      });
      setCutCategory(null);
      if (onRefresh) onRefresh();
    } catch (err: any) {
      dialogService.alert({ title: 'Move Failed', message: err.message || 'Cannot move category.' });
    }
  };

  const handleDelete = async (cat: Category, e: React.MouseEvent) => {
    e.stopPropagation();
    const confirmed = await dialogService.confirm({
      title: 'Delete Category',
      message: `Delete category "${cat.name}" and all sub-categories and items inside it?\nStock and variants under this category will be removed.`,
      variant: 'danger',
      confirmLabel: 'Delete Category',
    });
    if (!confirmed) return;

    const snapshot = inventoryService.getCategorySnapshot(cat.id);
    onDeleteCategory(cat.id);
    if (snapshot) {
      undoService.push({
        type: 'DELETE_CATEGORY',
        description: `Deleted category "${cat.name}"`,
        undo: () => {
          inventoryService.restoreCategory(snapshot);
          if (onRefresh) onRefresh();
        },
      });
    }
    if (onRefresh) onRefresh();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;

    if (modalMode === 'add') {
      onAddCategory(categoryName.trim(), targetParentId, categoryHsn.trim());
    } else if (targetCatId) {
      onEditCategory(targetCatId, categoryName.trim(), targetParentId, categoryHsn.trim());
    }
    setModalOpen(false);
  };

  const renderCategoryNode = (cat: Category, depth: number = 0) => {
    const hasChildren = cat.children && cat.children.length > 0;
    const isExpanded = expandedNodes[cat.id];
    const isSelected = selectedCategoryId === cat.id;

    const isBeingCut = cutCategory?.id === cat.id;
    const canPasteInside =
      cutCategory &&
      cutCategory.id !== cat.id &&
      !inventoryService.getDescendantCategoryIds(cutCategory.id).includes(cat.id);

    return (
      <div key={cat.id} className="select-none">
        <div
          onClick={() => onSelectCategory(isSelected ? null : cat.id)}
          className={`flex items-center justify-between py-1.5 px-2 rounded-lg text-xs cursor-pointer transition-all group ${
            isBeingCut
              ? 'opacity-60 bg-amber-100/70 dark:bg-amber-950/40 border border-dashed border-amber-400'
              : isSelected
              ? 'bg-indigo-600 text-white font-semibold shadow-sm'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300'
          }`}
          style={{ paddingLeft: `${Math.max(8, depth * 16)}px` }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {hasChildren ? (
              <button
                onClick={(e) => toggleExpand(cat.id, e)}
                className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
              >
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span className="w-3.5 h-3.5 inline-block" />
            )}
            <Folder className={`w-3.5 h-3.5 flex-shrink-0 ${isSelected ? 'text-white' : 'text-indigo-500'}`} />
            <span className="truncate">{cat.name}</span>
          </div>

          <div className="flex items-center gap-1">
            {canPasteInside && (
              <button
                onClick={(e) => handlePasteCategory(cat.id, e)}
                title={`Paste "${cutCategory.name}" inside "${cat.name}"`}
                className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-0.5 shadow-xs cursor-pointer"
              >
                <span>Paste</span>
              </button>
            )}

            <div className="hidden group-hover:flex items-center gap-0.5 opacity-90">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setCutCategory(cat);
                }}
                title="Cut / Move Category"
                className="p-1 hover:bg-white/20 rounded cursor-pointer text-indigo-400 hover:text-indigo-600"
              >
                <Scissors className="w-3 h-3" />
              </button>
              <button
                onClick={(e) => openAdd(cat.id, e)}
                title="Add child sub-category"
                className="p-1 hover:bg-white/20 rounded cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
              <button
                onClick={(e) => openEdit(cat, e)}
                title="Edit category"
                className="p-1 hover:bg-white/20 rounded cursor-pointer"
              >
                <Edit2 className="w-3 h-3" />
              </button>
              <button
                onClick={(e) => handleDelete(cat, e)}
                title="Delete"
                className="p-1 hover:bg-rose-500/30 text-rose-300 rounded cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="space-y-0.5">
            {cat.children!.map((child) => renderCategoryNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-64 bg-slate-50 dark:bg-slate-900/50 border-r border-slate-200 dark:border-slate-800 p-3 flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-500" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Categories Tree
          </span>
        </div>
        <button
          onClick={(e) => openAdd(null, e)}
          title="Add Root Category"
          className="flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-600 text-white text-[11px] font-medium hover:bg-indigo-700 transition cursor-pointer"
        >
          <FolderPlus className="w-3 h-3" />
          <span>New Root</span>
        </button>
      </div>

      {/* Floating Cut/Move Notification Banner */}
      {cutCategory && (
        <div className="mb-2 p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/80 text-xs shadow-xs animate-in fade-in">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-bold text-indigo-700 dark:text-indigo-300 truncate text-[11px]">
              ✂️ Moving: {cutCategory.name}
            </span>
            <button
              onClick={() => setCutCategory(null)}
              className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              title="Cancel Move"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            onClick={(e) => handlePasteCategory(null, e)}
            className="w-full py-1 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold text-center shadow-xs cursor-pointer"
          >
            Paste at Root (Top Level)
          </button>
        </div>
      )}

      {/* Prominent "All Products" Master View Button */}
      <button
        onClick={() => onSelectCategory(null)}
        className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold mb-2.5 transition flex items-center justify-between shadow-xs cursor-pointer ${
          selectedCategoryId === null
            ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 text-white shadow-indigo-500/25 ring-2 ring-indigo-500/30'
            : 'bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
        }`}
      >
        <div className="flex items-center gap-2">
          <Layers className={`w-4 h-4 ${selectedCategoryId === null ? 'text-white' : 'text-indigo-500'}`} />
          <span>All Products (Store Inventory)</span>
        </div>
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
            selectedCategoryId === null
              ? 'bg-white/20 text-white'
              : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
          }`}
        >
          Master
        </span>
      </button>

      {/* Category Tree Nodes */}
      <div className="flex-1 overflow-y-auto space-y-0.5 scrollbar-thin">
        {categories.map((cat) => renderCategoryNode(cat, 0))}
      </div>

      {/* Category Modal with Parent Category Selector */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xl w-80">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white mb-3">
              {modalMode === 'add'
                ? targetParentId
                  ? 'Add Nested Sub-Category'
                  : 'Add Root Category'
                : 'Edit Category'}
            </h4>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  autoFocus
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="e.g. Oil Paints, Stainers..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                  Default HSN / SAC Code
                </label>
                <input
                  type="text"
                  value={categoryHsn}
                  onChange={(e) => setCategoryHsn(e.target.value)}
                  placeholder="e.g. 3208, 3209, 3210... (Auto-applies to products)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono focus:ring-2 focus:ring-indigo-500"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Automatically populates on new products & updates existing items in category
                </span>
              </div>

              <div>
                <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                  Parent Category
                </label>
                <select
                  value={targetParentId || ''}
                  onChange={(e) => setTargetParentId(e.target.value || null)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">(None - Top Level Root Category)</option>
                  {flatCategories
                    .filter((c) => {
                      if (modalMode === 'edit' && targetCatId) {
                        if (c.id === targetCatId) return false;
                        if (inventoryService.getDescendantCategoryIds(targetCatId).includes(c.id)) return false;
                      }
                      return true;
                    })
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-sm"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
