import React, { useState } from 'react';
import { Bell, X, Calendar, ArrowRight, Eye, CheckCircle2, Clock, Trash2, Edit2, FileText, FileCheck2 } from 'lucide-react';
import { Invoice } from '../../types';
import { salesService } from '../../services/salesService';
import { formatCurrency } from '../../utils/formatters';

interface EstimateRemindersModalProps {
  isOpen: boolean;
  onClose: () => void;
  onViewEstimate: (estimate: Invoice) => void;
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export const EstimateRemindersModal: React.FC<EstimateRemindersModalProps> = ({
  isOpen,
  onClose,
  onViewEstimate,
  onRefresh,
  onToast,
}) => {
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });

  if (!isOpen) return null;

  const dueEstimates = salesService.getDueEstimateReminders();

  const handleDismiss = (id: string, estNum: string) => {
    try {
      salesService.dismissEstimateReminder(id);
      onToast(`Follow-up reminder for Estimate #${estNum} dismissed`, 'success');
      onRefresh();
    } catch (e: any) {
      onToast('Failed to dismiss reminder: ' + e.message, 'error');
    }
  };

  const handleReschedule = (id: string, estNum: string, dateStr: string) => {
    try {
      salesService.rescheduleEstimateReminder(id, dateStr);
      setReschedulingId(null);
      onToast(`Estimate #${estNum} rescheduled to ${dateStr}`, 'success');
      onRefresh();
    } catch (e: any) {
      onToast('Failed to reschedule: ' + e.message, 'error');
    }
  };

  const handleConvert = (estId: string, targetType: 'SALES_INVOICE' | 'TAX_INVOICE') => {
    try {
      const converted = salesService.convertEstimate(estId, targetType);
      onToast(
        `Estimate converted to ${targetType === 'TAX_INVOICE' ? 'Tax Invoice' : 'Sales Invoice'} #${converted.invoice_number}! Stock deducted.`,
        'success'
      );
      onViewEstimate(converted);
      onRefresh();
      onClose();
    } catch (e: any) {
      onToast('Conversion failed: ' + e.message, 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-purple-50/50 dark:bg-purple-950/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-100 dark:bg-purple-900/60 text-purple-600 dark:text-purple-300 flex items-center justify-center font-bold">
              <Bell className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <span>Estimate Follow-Up Reminders</span>
                <span className="px-2 py-0.5 rounded-full bg-purple-200 dark:bg-purple-800 text-purple-900 dark:text-purple-200 text-xs font-black">
                  {dueEstimates.length} Due
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Contact customers regarding their pending quotation / estimate
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* List Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-3">
          {dueEstimates.length === 0 ? (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-2 opacity-80" />
              <p className="font-bold text-sm text-slate-700 dark:text-slate-300">All caught up!</p>
              <p className="text-xs text-slate-400 mt-1">No pending estimate follow-up reminders due today.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {dueEstimates.map((est) => {
                const isReschedulingThis = reschedulingId === est.id;

                return (
                  <div
                    key={est.id}
                    className="p-4 rounded-2xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/30 dark:bg-purple-950/20 flex flex-col gap-3 text-xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            #{est.invoice_number}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-bold uppercase text-[10px]">
                            Estimate
                          </span>
                          <span className="text-slate-400 font-mono">Date: {est.date}</span>
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-bold text-[10px] flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Due: {est.follow_up_date}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 mt-1">
                          Customer: <span className="font-semibold">{est.party_name}</span>
                          {est.party_phone ? ` (${est.party_phone})` : ''} • {est.items?.length || 0} items
                        </p>
                        {est.follow_up_note && (
                          <p className="text-purple-700 dark:text-purple-300 font-medium italic mt-0.5 bg-purple-100/60 dark:bg-purple-900/40 p-1.5 px-2.5 rounded-lg">
                            "{est.follow_up_note}"
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-black text-base text-slate-900 dark:text-white mr-2">
                          {formatCurrency(est.grand_total)}
                        </span>
                      </div>
                    </div>

                    {/* Reschedule inline drawer if active */}
                    {isReschedulingThis && (
                      <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-purple-300 dark:border-purple-700 flex flex-wrap items-center gap-2 animate-in fade-in">
                        <span className="font-bold text-slate-600 dark:text-slate-300 text-xs">New Date:</span>
                        {[3, 7, 15, 30].map((days) => {
                          const target = new Date();
                          target.setDate(target.getDate() + days);
                          const targetStr = target.toISOString().slice(0, 10);
                          return (
                            <button
                              key={days}
                              type="button"
                              onClick={() => handleReschedule(est.id, est.invoice_number, targetStr)}
                              className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-bold hover:bg-purple-100 transition cursor-pointer"
                            >
                              +{days}d
                            </button>
                          );
                        })}
                        <input
                          type="date"
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          className="px-2 py-1 rounded-lg border border-purple-300 dark:border-purple-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => handleReschedule(est.id, est.invoice_number, rescheduleDate)}
                          className="px-3 py-1 rounded-lg bg-purple-600 text-white font-bold text-xs hover:bg-purple-700 transition cursor-pointer shadow-sm"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setReschedulingId(null)}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {/* Actions Toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-purple-200/60 dark:border-purple-800/40">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Convert to Sales Invoice */}
                        <button
                          type="button"
                          onClick={() => handleConvert(est.id, 'SALES_INVOICE')}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                          title="Convert directly to Sales Invoice"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Convert to Sales Invoice</span>
                        </button>

                        {/* Convert to Tax Invoice */}
                        <button
                          type="button"
                          onClick={() => handleConvert(est.id, 'TAX_INVOICE')}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                          title="Convert directly to Tax Invoice (GST)"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>Convert to Tax Invoice</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* View Estimate */}
                        <button
                          type="button"
                          onClick={() => onViewEstimate(est)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-50 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>

                        {/* Reschedule Button */}
                        <button
                          type="button"
                          onClick={() => setReschedulingId(isReschedulingThis ? null : est.id)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-800 text-purple-700 dark:text-purple-300 font-bold hover:bg-purple-50 transition cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Reschedule</span>
                        </button>

                        {/* Dismiss Reminder */}
                        <button
                          type="button"
                          onClick={() => handleDismiss(est.id, est.invoice_number)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                          title="Dismiss reminder"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
