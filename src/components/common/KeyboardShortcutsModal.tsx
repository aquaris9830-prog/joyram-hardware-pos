import React from 'react';
import { X, Keyboard, Zap, Sparkles } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  const shortcuts = [
    {
      category: 'Fast-POS Line Item Navigation',
      items: [
        {
          keys: ['Enter'],
          description:
            'Move focus sequentially to next field in active billing row (Search ➔ Variant ➔ Qty ➔ Unit ➔ Rate ➔ Discount ➔ Next Row). In open dropdown, selects highlighted item.',
        },
        {
          keys: ['Shift', 'Enter'],
          alias: ['Shift', 'Tab'],
          description: 'Move focus back to the previous input field in the billing row.',
        },
        {
          keys: ['↑', '↓'],
          description: 'Navigate up and down through live search dropdown results (Items, Variants, Parties).',
        },
        {
          keys: ['Ctrl', 'Q'],
          description: 'Add a new item row to the active bill / Trigger "+ Add New Item".',
        },
        {
          keys: ['Ctrl', 'D'],
          description: 'Delete / remove the currently focused item row from the bill.',
        },
        {
          keys: ['Ctrl', 'F'],
          alias: ['F2'],
          description: 'Jump cursor focus immediately to the Billing Item Search box.',
        },
      ],
    },
    {
      category: 'Bill Actions & Modals',
      items: [
        {
          keys: ['Ctrl', 'S'],
          description: 'Save the current bill as a Draft and open the A4 Printable Preview modal.',
        },
        {
          keys: ['Ctrl', 'Enter'],
          alias: ['F10'],
          description: 'Finalize & Save the active bill (deducts stock for Tax/Sales Invoices).',
        },
        {
          keys: ['Ctrl', 'P'],
          description: 'Open standard A4 Printable Preview / Direct Print of the active bill.',
        },
        {
          keys: ['Ctrl', 'U'],
          alias: ['Alt', 'P'],
          description: 'Open "+ Add New Customer / Party" modal directly from the billing screen.',
        },
        {
          keys: ['Ctrl', 'I'],
          description: 'Open the "Add New Inventory Item" modal from anywhere in the app.',
        },
        {
          keys: ['Esc'],
          description: 'Safely close any open modal, preview window, or search dropdown.',
        },
      ],
    },
    {
      category: 'Billing Sub-Modes & Global Navigation',
      items: [
        {
          keys: ['Alt', '1'],
          description: 'Switch to Sales Invoice (Non-GST retail mode).',
        },
        {
          keys: ['Alt', '2'],
          description: 'Switch to Tax Invoice (GST compliant B2B/B2C mode).',
        },
        {
          keys: ['Alt', '3'],
          description: 'Switch to Order mode.',
        },
        {
          keys: ['Alt', '4'],
          description: 'Switch to Estimate / Quotation mode.',
        },
        {
          keys: ['Ctrl', 'R'],
          alias: ['F5'],
          description: 'Trigger top-bar Refresh button to reload live database records.',
        },
        {
          keys: ['Ctrl', 'Z'],
          description: 'Global Undo: Immediately restore the last deleted bill, product, variant, category, party, or expense.',
        },
        {
          keys: ['Ctrl', 'K'],
          description: 'Open / toggle this Keyboard Shortcuts Cheat-Sheet Modal.',
        },
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                Fast-POS Keyboard Shortcuts Cheat-Sheet
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] uppercase font-bold tracking-wider">
                  Zero-Latency POS
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Operate the entire POS terminal using pure keyboard input
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 scrollbar-thin text-xs">
          {shortcuts.map((group, gIdx) => (
            <div key={gIdx} className="space-y-2.5">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-indigo-500" />
                <span>{group.category}</span>
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {group.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-1.5"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {item.keys.map((k, kidx) => (
                        <React.Fragment key={kidx}>
                          <kbd className="px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono font-bold text-[11px] text-slate-800 dark:text-slate-200 shadow-sm">
                            {k}
                          </kbd>
                          {kidx < item.keys.length - 1 && (
                            <span className="text-slate-400 font-bold">+</span>
                          )}
                        </React.Fragment>
                      ))}

                      {item.alias && (
                        <>
                          <span className="text-slate-400 text-[10px] font-semibold">or</span>
                          {item.alias.map((k, kidx) => (
                            <React.Fragment key={kidx}>
                              <kbd className="px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono font-bold text-[11px] text-slate-800 dark:text-slate-200 shadow-sm">
                                {k}
                              </kbd>
                              {kidx < item.alias.length - 1 && (
                                <span className="text-slate-400 font-bold">+</span>
                              )}
                            </React.Fragment>
                          ))}
                        </>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between text-xs text-slate-400">
          <span>Tip: Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-[10px]">Ctrl + K</kbd> anytime to toggle this modal</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition cursor-pointer"
          >
            Got it (Esc)
          </button>
        </div>
      </div>
    </div>
  );
};
