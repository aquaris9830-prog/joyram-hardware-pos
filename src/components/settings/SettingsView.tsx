import React, { useState, useEffect } from 'react';
import {
  Settings,
  Store,
  Shield,
  KeyRound,
  Database,
  Palette,
  Check,
  FileText,
  Upload,
  Download,
  RotateCcw,
  QrCode,
  Landmark,
  Building2,
  RefreshCw,
  Zap,
  Cloud,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { AppSettings } from '../../types';
import { settingsService } from '../../services/settingsService';
import { configService } from '../../services/configService';
import { dbService } from '../../database/db';
import { dialogService } from '../../services/dialogService';
import { supabaseSync, CloudSyncState } from '../../services/supabaseSync';

interface SettingsViewProps {
  settings: AppSettings;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  theme,
  onToggleTheme,
  onRefresh,
  onToast,
}) => {
  // Business Profile state
  const [shopName, setShopName] = useState(settings.shop_name);
  const [address, setAddress] = useState(settings.address);
  const [phone1, setPhone1] = useState(settings.phone1);
  const [phone2, setPhone2] = useState(settings.phone2 || '');
  const [email, setEmail] = useState(settings.email || '');
  const [gstin, setGstin] = useState(settings.gstin);
  const [stateName, setStateName] = useState(settings.state_name || 'West Bengal');
  const [stateCode, setStateCode] = useState(settings.state_code || '19');
  const [gstinApiKey, setGstinApiKey] = useState(settings.gstin_api_key || '');
  const [bankName, setBankName] = useState(settings.bank_name || 'State Bank of India');
  const [bankAccountNo, setBankAccountNo] = useState(settings.bank_account_no || '389201948201');
  const [bankIfsc, setBankIfsc] = useState(settings.bank_ifsc || 'SBIN0001234');
  const [bankBranch, setBankBranch] = useState(settings.bank_branch || 'Main Road Branch');
  const [upiId, setUpiId] = useState(settings.upi_id);
  const [terms, setTerms] = useState(settings.terms);

  // Numbering prefixes
  const [prefixSi, setPrefixSi] = useState(settings.prefix_sales_invoice);
  const [prefixTi, setPrefixTi] = useState(settings.prefix_tax_invoice);
  const [prefixOrd, setPrefixOrd] = useState(settings.prefix_order);
  const [prefixEst, setPrefixEst] = useState(settings.prefix_estimate);

  // Security Credentials state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [securityQuestion, setSecurityQuestion] = useState(settings.security_question);
  const [securityAnswer, setSecurityAnswer] = useState(settings.security_answer);
  const [securityError, setSecurityError] = useState('');

  // Performance (Low-Spec / CPU Mode) state
  const [optimizeLowSpecMode, setOptimizeLowSpecMode] = useState(false);

  // Supabase Cloud Sync & Migration state
  const [cloudState, setCloudState] = useState<CloudSyncState>(() => supabaseSync.getState());
  const [uploadProgress, setUploadProgress] = useState<{ table: string; step: number; total: number } | null>(null);

  useEffect(() => {
    configService.getConfig().then((cfg) => {
      setOptimizeLowSpecMode(Boolean(cfg.optimizeLowSpecMode));
    });
    const unsub = supabaseSync.subscribeStatus((st) => setCloudState(st));
    return unsub;
  }, []);

  const handleToggleLowSpec = async (checked: boolean) => {
    setOptimizeLowSpecMode(checked);
    await configService.setConfig({ optimizeLowSpecMode: checked });
    onToast(
      checked
        ? 'Optimize (Low-Spec Mode) enabled: UI blur, shadows, and transitions disabled for ultra-smooth responsiveness.'
        : 'Standard Graphics restored.',
      'success'
    );
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    settingsService.updateSettings({
      shop_name: shopName.trim(),
      address: address.trim(),
      phone1: phone1.trim(),
      phone2: phone2.trim(),
      email: email.trim(),
      gstin: gstin.trim(),
      state_name: stateName.trim(),
      state_code: stateCode.trim(),
      gstin_api_key: gstinApiKey.trim(),
      bank_name: bankName.trim(),
      bank_account_no: bankAccountNo.trim(),
      bank_ifsc: bankIfsc.trim(),
      bank_branch: bankBranch.trim(),
      upi_id: upiId.trim(),
      terms: terms.trim(),
      prefix_sales_invoice: prefixSi.trim(),
      prefix_tax_invoice: prefixTi.trim(),
      prefix_order: prefixOrd.trim(),
      prefix_estimate: prefixEst.trim(),
    });
    onToast('Business profile, bank details and invoice prefixes updated', 'success');
    onRefresh();
  };

  const handleUpdateSecurity = (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityError('');

    if (!settingsService.verifyPassword(currentPassword)) {
      setSecurityError('Current master password does not match.');
      return;
    }

    if (newPassword && newPassword !== confirmPassword) {
      setSecurityError('New password and confirm password do not match.');
      return;
    }

    const finalPass = newPassword ? newPassword.trim() : currentPassword.trim();
    settingsService.updateSecurity(finalPass, securityQuestion, securityAnswer);

    onToast('Security credentials and password recovery question updated!', 'success');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    onRefresh();
  };

  const handleExportBackup = async () => {
    try {
      const data = dbService.exportBinary();
      const blob = new Blob([data as any], { type: 'application/x-sqlite3' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `colorcraft_cloud_backup_${new Date().toISOString().slice(0, 10)}.sqlite`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Portable SQLite backup downloaded successfully', 'success');
    } catch (err: any) {
      onToast('Backup failed: ' + err.message, 'error');
    }
  };

  const handleExportJsonSnapshot = () => {
    try {
      const snap = dbService.exportJsonSnapshot();
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `colorcraft_cloud_snapshot_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Cloud JSON snapshot downloaded!', 'success');
    } catch (err: any) {
      onToast('JSON export failed: ' + err.message, 'error');
    }
  };

  const handleForceCloudPull = async () => {
    const res = await dbService.forceCloudPull();
    onRefresh();
    onToast(res.message, res.success ? 'success' : 'error');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      setUploadProgress({ table: 'Reading backup...', step: 0, total: 22 });
      const res = await dbService.importBackupAndSyncCloud(file, (table, step, total) => {
        setUploadProgress({ table, step, total });
      });
      setUploadProgress(null);

      if (res.success) {
        const totalRows = Object.values(res.counts).reduce((sum, n) => sum + (Number(n) || 0), 0);
        onToast(`Synced ${totalRows} records to Supabase Cloud successfully!`, 'success');
        onRefresh();
      } else {
        onToast(res.message || 'Partial sync warning', 'error');
        onRefresh();
      }
    } catch (err: any) {
      setUploadProgress(null);
      onToast('Failed to import backup to cloud: ' + err.message, 'error');
    }
  };

  const handleResetDefaults = async () => {
    const confirmed = await dialogService.confirm({
      title: 'Reset Application Data',
      message: 'Are you sure you want to reset all data and tables to factory default state?\nAll transactions, products, and khata entries will be restored to clean demo state.',
      variant: 'danger',
      confirmLabel: 'Factory Reset',
    });
    if (!confirmed) return;

    await dbService.resetToDefaults();
    onToast('Application reset to factory defaults', 'success');
    onRefresh();
    window.location.reload();
  };

  return (
    <div className="h-full min-h-0 flex-1 overflow-y-auto scrollbar-thin bg-slate-50/50 dark:bg-slate-950 p-6 space-y-6 pb-36">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Settings className="w-6 h-6 text-indigo-600" />
            <span>Application Settings & Store Configuration</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage business profile, GSTIN, Bank details, UPI QR payments, security questions & SQLite database backups
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onRefresh();
              onToast('Settings refreshed from local database!', 'success');
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 text-indigo-500" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={(e) => handleSaveProfile(e as any)}
            className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Save Settings</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols): Store Profile, Bank Details & Numbering */}
        <div className="lg:col-span-2 space-y-6">
          {/* Business Profile Card */}
          <form
            onSubmit={handleSaveProfile}
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5"
          >
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
              <Store className="w-5 h-5 text-indigo-600" />
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Store Business Profile & GST Details
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Shop / Business Name *
                </label>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Complete Shop Address
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Primary Contact Phone *
                </label>
                <input
                  type="text"
                  value={phone1}
                  onChange={(e) => setPhone1(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Secondary Phone
                </label>
                <input
                  type="text"
                  value={phone2}
                  onChange={(e) => setPhone2(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  placeholder="store@colorcraft.com"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Official GSTIN Number
                </label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  placeholder="19AAAAA0000A1Z5"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  State Name (for GST Invoices)
                </label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  placeholder="West Bengal"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  State Code (2-Digit GST Code)
                </label>
                <input
                  type="text"
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  placeholder="19"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1 flex items-center justify-between">
                  <span>GSTIN Lookup API Key (Optional)</span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-normal">Supports gstincheck.co.in / gstinapi.in</span>
                </label>
                <input
                  type="password"
                  value={gstinApiKey}
                  onChange={(e) => setGstinApiKey(e.target.value)}
                  placeholder="Paste your custom GSTIN API Key (leave blank for default public lookup)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Enables enhanced high-speed live lookups when clicking the <strong>[ FETCH ]</strong> button in GST Billing. Defaults to built-in public and local registries if empty.
                </p>
              </div>

              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1 flex items-center gap-1">
                  <QrCode className="w-3.5 h-3.5 text-indigo-500" />
                  Store UPI ID (For Dynamic Bill Payment QR)
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  placeholder="shopname@upi or okaxis"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-indigo-600 dark:text-indigo-400 font-bold"
                />
              </div>
            </div>

            {/* Bank Details Section */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 mb-3">
                <Landmark className="w-4 h-4 text-emerald-600" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Bank Account Details (Printed on Tax & Sales Invoices)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    placeholder="State Bank of India"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                    Account Number
                  </label>
                  <input
                    type="text"
                    value={bankAccountNo}
                    onChange={(e) => setBankAccountNo(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    placeholder="123456789012"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                    IFSC Code
                  </label>
                  <input
                    type="text"
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    placeholder="SBIN0001234"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                    Branch Name
                  </label>
                  <input
                    type="text"
                    value={bankBranch}
                    onChange={(e) => setBankBranch(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    placeholder="Main Market Branch"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
            </div>

            {/* Terms and Conditions */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1 text-xs">
                Terms & Conditions Printed on Bills
              </label>
              <textarea
                rows={2}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
              />
            </div>

            {/* Bill Series Prefixes */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-2">
                Sequential Numbering Prefixes
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Sales Invoice</label>
                  <input
                    type="text"
                    value={prefixSi}
                    onChange={(e) => setPrefixSi(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Tax Invoice</label>
                  <input
                    type="text"
                    value={prefixTi}
                    onChange={(e) => setPrefixTi(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Order</label>
                  <input
                    type="text"
                    value={prefixOrd}
                    onChange={(e) => setPrefixOrd(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Estimate</label>
                  <input
                    type="text"
                    value={prefixEst}
                    onChange={(e) => setPrefixEst(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition cursor-pointer"
              >
                Save Profile, Bank & Invoice Settings
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Security & Data Management */}
        <div className="space-y-6">
          {/* Performance Optimization Card (Low-Spec / CPU Mode) */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
              <Zap className="w-5 h-5 text-amber-500" />
              <div>
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  System Performance (Low-Spec Mode)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ideal for older desktops, budget laptops & low-RAM PCs
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <div className="pr-4">
                <span className="font-bold text-slate-800 dark:text-slate-200 block">
                  Optimize (Low-Spec / CPU Mode)
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed block mt-0.5">
                  Removes heavy blur effects, multi-layer shadows, and UI animations for instantaneous, zero-lag typing. Disables GPU hardware acceleration on restart.
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                <input
                  type="checkbox"
                  checked={optimizeLowSpecMode}
                  onChange={(e) => handleToggleLowSpec(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-amber-500"></div>
              </label>
            </div>

            {optimizeLowSpecMode && (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-300">
                ⚡ <strong>Low-Spec Mode is Active:</strong> Pure lightweight rendering enabled. GPU acceleration will also be completely bypassed on app launch.
              </div>
            )}
          </div>

          {/* Appearance Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
              <Palette className="w-5 h-5 text-indigo-500" />
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Appearance & Theme
              </h3>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400 font-medium">
                Current Mode: <strong className="capitalize">{theme}</strong>
              </span>
              <button
                onClick={onToggleTheme}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold transition cursor-pointer"
              >
                Switch to {theme === 'light' ? 'Dark' : 'Light'} Mode
              </button>
            </div>
          </div>

          {/* Security & Password Settings Card */}
          <form
            onSubmit={handleUpdateSecurity}
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4 text-xs"
          >
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
              <Shield className="w-5 h-5 text-indigo-500" />
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Launch Security & Password
              </h3>
            </div>

            {securityError && (
              <p className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-semibold">
                {securityError}
              </p>
            )}

            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Current Password *
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                onFocus={(e) => e.target.select()}
                placeholder="Enter current password..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  placeholder="Leave empty to keep current"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  placeholder="Confirm new password"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Security Question (For Forgot Password) *
              </label>
              <input
                type="text"
                value={securityQuestion}
                onChange={(e) => setSecurityQuestion(e.target.value)}
                onFocus={(e) => e.target.select()}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Security Answer *
              </label>
              <input
                type="text"
                value={securityAnswer}
                onChange={(e) => setSecurityAnswer(e.target.value)}
                onFocus={(e) => e.target.select()}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </div>

            <div className="pt-1">
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold transition cursor-pointer"
              >
                Update Security Credentials
              </button>
            </div>
          </form>

          {/* Supabase Cloud Sync & Backup Migration Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Cloud className="w-5 h-5 text-emerald-500" />
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  Supabase Cloud & Backup Import
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  cloudState.status === 'LIVE'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : cloudState.status === 'SCHEMA_MISSING'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {cloudState.status}
              </span>
            </div>

            {cloudState.status === 'SCHEMA_MISSING' ? (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 space-y-1 text-[11px]">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Supabase Schema Setup Needed</span>
                </div>
                <p>
                  Run <code className="font-mono font-bold">supabase_schema.sql</code> in your Supabase SQL Editor, then click <strong>Pull Latest from Cloud</strong>.
                </p>
              </div>
            ) : (
              <p className="text-slate-500 text-[11px] leading-relaxed">
                Real-time Supabase PostgreSQL sync active. Safely upload a copy of your Desktop DB (<code className="font-mono">release/win-unpacked/data/colorcraft_store.sqlite</code>) or JSON backup without modifying the original desktop files.
              </p>
            )}

            {uploadProgress && (
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-1.5">
                <div className="flex justify-between text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                  <span>Uploading: {uploadProgress.table}</span>
                  <span>{uploadProgress.step}/{uploadProgress.total}</span>
                </div>
                <div className="w-full h-1.5 bg-indigo-100 dark:bg-indigo-900 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all"
                    style={{ width: `${Math.round((uploadProgress.step / Math.max(1, uploadProgress.total)) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <label className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-sm">
                <Upload className="w-4 h-4" />
                <span>Import / Upload Backup to Cloud (.sqlite / .json)</span>
                <input
                  type="file"
                  accept=".sqlite,.db,.json"
                  onChange={handleImportBackup}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={handleForceCloudPull}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Pull Latest Data from Cloud</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Export .sqlite</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJsonSnapshot}
                  className="py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Export .json</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleResetDefaults}
                className="w-full py-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Fresh Factory Seeds</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Anchored Bottom Sticky Action Bar (Never hidden or pushed off-screen) */}
      <div className="sticky bottom-0 -mx-6 -mb-6 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 p-4 px-8 flex items-center justify-between shadow-2xl z-30">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Check className="w-4 h-4 text-emerald-500 flex-shrink-0" />
          <span>Save profile, bank remittance details, UPI ID and sequential invoice numbering</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onRefresh();
              onToast('Settings reloaded from SQLite', 'success');
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>Discard Changes</span>
          </button>
          <button
            type="button"
            onClick={(e) => handleSaveProfile(e as any)}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 transition cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Save All Changes</span>
          </button>
        </div>
      </div>
    </div>
  );
};
