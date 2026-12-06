import React, { useState, useEffect, useRef } from 'react';
import { dialogService, DialogState } from '../../services/dialogService';
import { AlertCircle, AlertTriangle, Info, CheckCircle2, X } from 'lucide-react';

export const GlobalDialog: React.FC = () => {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [promptInput, setPromptInput] = useState('');
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubscribe = dialogService.subscribe((state) => {
      setDialog(state);
      if (state?.type === 'prompt') {
        setPromptInput(state.defaultValue || '');
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (dialog?.isOpen && dialog.type !== 'prompt') {
      setTimeout(() => {
        confirmButtonRef.current?.focus();
      }, 50);
    }
  }, [dialog?.isOpen]);

  if (!dialog || !dialog.isOpen) return null;

  const handleConfirm = () => {
    if (dialog.type === 'prompt') {
      dialog.resolve(promptInput.trim() || null);
    } else {
      dialog.resolve(true);
    }
    setDialog(null);
  };

  const handleCancel = () => {
    if (dialog.type === 'prompt') {
      dialog.resolve(null);
    } else {
      dialog.resolve(false);
    }
    setDialog(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      handleCancel();
    } else if (e.key === 'Enter') {
      e.stopPropagation();
      handleConfirm();
    }
  };

  const isDanger = dialog.variant === 'danger';
  const isWarning = dialog.variant === 'warning';

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in duration-150"
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden p-6 space-y-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`p-2.5 rounded-xl shrink-0 ${
              isDanger
                ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                : isWarning
                ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
                : 'bg-indigo-100 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400'
            }`}
          >
            {isDanger ? (
              <AlertCircle className="w-6 h-6" />
            ) : isWarning ? (
              <AlertTriangle className="w-6 h-6" />
            ) : (
              <Info className="w-6 h-6" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              {dialog.title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 whitespace-pre-line leading-relaxed">
              {dialog.message}
            </p>
            {dialog.type === 'prompt' && (
              <div className="mt-3">
                <input
                  ref={inputRef}
                  type="text"
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder={dialog.placeholder || 'Enter value...'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>
            )}
          </div>
          <button
            onClick={handleCancel}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          {(dialog.type === 'confirm' || dialog.type === 'prompt') && (
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              {dialog.cancelLabel}
            </button>
          )}
          <button
            ref={confirmButtonRef}
            type="button"
            onClick={handleConfirm}
            className={`px-4 py-2 text-xs font-bold rounded-xl text-white transition shadow-sm cursor-pointer ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-700'
                : isWarning
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
