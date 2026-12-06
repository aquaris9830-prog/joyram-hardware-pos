import React, { useState, useEffect } from 'react';
import { Sun, Moon, Lock, Database, AlertTriangle, Bell, Store, RefreshCw, Keyboard, Undo2, Eye, EyeOff, Cloud, CloudOff } from 'lucide-react';
import { AppSettings } from '../../types';
import { dbService } from '../../database/db';
import { supabaseSync, CloudSyncState } from '../../services/supabaseSync';
import { KeyboardShortcutsModal } from '../common/KeyboardShortcutsModal';
import { undoService, UndoAction } from '../../services/undoService';
import { usePrivacy } from '../../services/privacyService';

interface HeaderProps {
  settings: AppSettings;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLockApp: () => void;
  lowStockCount: number;
  dueRemindersCount: number;
  estimateRemindersCount?: number;
  onOpenLowStock: () => void;
  onOpenReminders: () => void;
  onOpenEstimateReminders?: () => void;
  onRefresh?: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  theme,
  onToggleTheme,
  onLockApp,
  lowStockCount,
  dueRemindersCount,
  estimateRemindersCount = 0,
  onOpenLowStock,
  onOpenReminders,
  onOpenEstimateReminders,
  onRefresh,
  onToast
}) => {
  const [refreshing, setRefreshing] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [canUndo, setCanUndo] = useState(undoService.canUndo());
  const [lastUndoAction, setLastUndoAction] = useState<UndoAction | null>(undoService.getLastAction());
  const [cloudState, setCloudState] = useState<CloudSyncState>(() => supabaseSync.getState());
  const { isMasked, togglePrivacy } = usePrivacy();

  useEffect(() => {
    const unsubscribeUndo = undoService.subscribe(() => {
      setCanUndo(undoService.canUndo());
      setLastUndoAction(undoService.getLastAction());
    });
    const unsubscribeCloud = supabaseSync.subscribeStatus((st) => setCloudState(st));
    return () => {
      unsubscribeUndo();
      unsubscribeCloud();
    };
  }, []);

  const handleUndo = async () => {
    try {
      const desc = await undoService.undo();
      if (desc) {
        if (onRefresh) onRefresh();
        onToast(`Undone: ${desc}`, 'success');
      }
    } catch (e: any) {
      onToast(`Undo failed: ${e.message}`, 'error');
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setShortcutsModalOpen((prev) => !prev);
      } else if (e.key === 'Escape' && shortcutsModalOpen) {
        setShortcutsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [shortcutsModalOpen]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      const pullRes = await dbService.forceCloudPull();
      if (onRefresh) onRefresh();
      onToast(pullRes.message || 'Synced latest data from Supabase Cloud', pullRes.success ? 'success' : 'error');
    } catch {
      if (onRefresh) onRefresh();
      onToast('Application data refreshed', 'success');
    } finally {
      setTimeout(() => setRefreshing(false), 500);
    }
  };
  const handleQuickBackup = async () => {
    try {
      const data = dbService.exportBinary();
      const blob = new Blob([data as any], { type: 'application/x-sqlite3' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `colorcraft_cloud_backup_${new Date().toISOString().slice(0, 10)}.sqlite`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Snapshot SQLite backup downloaded!', 'success');
    } catch (err: any) {
      onToast('Failed to backup database: ' + err.message, 'error');
    }
  };

  return (
    <header className="h-16 px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between transition-colors z-20">
      {/* Store Info */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
          <Store className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            {settings.shop_name}
            {settings.gstin && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                GSTIN: {settings.gstin}
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-400 dark:text-slate-500 truncate max-w-md">
            {settings.address}
          </p>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2.5">
        {/* Low Stock Alert Button */}
        {lowStockCount > 0 && (
          <button
            onClick={onOpenLowStock}
            title={`${lowStockCount} items below threshold`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-all cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
            <span>{lowStockCount} Low Stock</span>
          </button>
        )}

        {/* Due Reminders Button */}
        {dueRemindersCount > 0 && (
          <button
            onClick={onOpenReminders}
            title={`${dueRemindersCount} pending payment reminders`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-all cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-rose-500" />
            <span>{dueRemindersCount} Reminders</span>
          </button>
        )}

        {/* Estimate Follow-Up Reminders Button */}
        {estimateRemindersCount > 0 && (
          <button
            onClick={onOpenEstimateReminders}
            title={`${estimateRemindersCount} Estimate follow-up reminder(s) due`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-semibold hover:bg-purple-100 dark:hover:bg-purple-900/50 transition-all cursor-pointer animate-in fade-in"
          >
            <Bell className="w-3.5 h-3.5 text-purple-500 animate-bounce" />
            <span>{estimateRemindersCount} Estimate Follow-Ups</span>
          </button>
        )}

        <div className="h-5 w-[1px] bg-slate-200 dark:bg-slate-800 mx-1" />

        {/* Global Undo Button */}
        {canUndo && (
          <button
            onClick={handleUndo}
            title={`Undo last action (Ctrl+Z): ${lastUndoAction?.description || ''}`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/60 transition shadow-xs cursor-pointer animate-in fade-in"
          >
            <Undo2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>↩ Undo</span>
          </button>
        )}

        {/* Universal Privacy Mode Toggle */}
        <button
          onClick={() => {
            const masked = togglePrivacy();
            onToast(masked ? 'Privacy Mode Enabled (Sensitive numbers hidden)' : 'Privacy Mode Disabled (Metrics visible)', 'success');
          }}
          title={isMasked ? 'Privacy Mode Active (Click to Reveal Metrics)' : 'Click to Mask Sensitive Numbers (Privacy Mode)'}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer shadow-sm ${
            isMasked
              ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
              : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          {isMasked ? <EyeOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> : <Eye className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />}
          <span>{isMasked ? '🙈 Masked' : '👁️ Privacy'}</span>
        </button>

        {/* Supabase Real-Time Cloud Badge */}
        <button
          onClick={handleManualRefresh}
          title={cloudState.errorMessage || (cloudState.lastSyncedAt ? `Last synced: ${new Date(cloudState.lastSyncedAt).toLocaleTimeString()}` : 'Click to sync with Supabase Cloud')}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
            cloudState.status === 'LIVE'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : cloudState.status === 'SYNCING' || cloudState.status === 'CONNECTING'
              ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
              : cloudState.status === 'SCHEMA_MISSING'
              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}
        >
          {cloudState.status === 'OFFLINE' || cloudState.status === 'ERROR' ? (
            <CloudOff className="w-3.5 h-3.5" />
          ) : (
            <Cloud className={`w-3.5 h-3.5 ${cloudState.status === 'SYNCING' ? 'animate-pulse' : ''}`} />
          )}
          <span>
            {cloudState.status === 'LIVE'
              ? 'Cloud Live'
              : cloudState.status === 'SYNCING'
              ? `Syncing${cloudState.pendingWrites > 0 ? ` (${cloudState.pendingWrites})` : '...'}`
              : cloudState.status === 'SCHEMA_MISSING'
              ? 'Run Schema SQL'
              : cloudState.status === 'CONNECTING'
              ? 'Connecting...'
              : 'Offline'}
          </span>
        </button>

        {/* Global Refresh Button */}
        <button
          onClick={handleManualRefresh}
          title="Sync & Refresh POS Data from Supabase Cloud"
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-xs font-semibold transition-all cursor-pointer shadow-sm ${refreshing ? 'opacity-80 scale-95' : ''}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>

        {/* Keyboard Shortcuts Helper Button */}
        <button
          onClick={() => setShortcutsModalOpen(true)}
          title="Keyboard Shortcuts Cheat-Sheet (Ctrl + K)"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 hover:bg-purple-100 text-xs font-bold transition-all cursor-pointer shadow-sm"
        >
          <Keyboard className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
          <span>⌨️ Shortcuts</span>
        </button>

        {/* 1-Click Backup */}
        <button
          onClick={handleQuickBackup}
          title="1-Click SQLite DB Backup"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium transition-all cursor-pointer"
        >
          <Database className="w-3.5 h-3.5 text-indigo-500" />
          <span>Backup DB</span>
        </button>

        {/* Theme Toggle */}
        <button
          onClick={onToggleTheme}
          title="Toggle Light / Dark Mode"
          className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>

        {/* Lock POS */}
        <button
          onClick={onLockApp}
          title="Lock POS Terminal"
          className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-colors cursor-pointer"
        >
          <Lock className="w-4 h-4" />
        </button>
      </div>

      {/* Keyboard Shortcuts Cheat-Sheet Modal */}
      <KeyboardShortcutsModal
        isOpen={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
      />
    </header>
  );
};
