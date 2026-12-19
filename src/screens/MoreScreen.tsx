import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  DatabaseBackup,
  Globe,
  KeyRound,
  LogOut,
  Moon,
  Smartphone,
  Store,
  Sun,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { BottomSheet } from '../components/BottomSheet';
import { useApp } from '../context/AppContext';
import { LANGUAGE_LABELS } from '../i18n/translations';
import type { LanguageCode, WorkspaceSummary } from '../types/api';

export function MoreScreen() {
  const {
    user,
    workspaceRole,
    canEditWorkspace,
    sharedWorkspaces,
    activeWorkspaceId,
    switchWorkspace,
    refreshMe,
    logout,
    theme,
    toggleTheme,
    language,
    setLanguage,
    showToast,
    t,
  } = useApp();

  const [summary, setSummary] = useState<WorkspaceSummary | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [partnersOpen, setPartnersOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [expoGuideOpen, setExpoGuideOpen] = useState(false);

  // Profile form
  const [name, setName] = useState(user?.name || '');
  const [businessName, setBusinessName] = useState(user?.businessName || '');
  const [brandName, setBrandName] = useState(user?.brandName || '');
  const [gstNumber, setGstNumber] = useState(user?.gstNumber || '');

  // Password & PIN
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [recoveryPin, setRecoveryPin] = useState('');

  // Partner invite
  const [partnerEmail, setPartnerEmail] = useState('');
  const [partnerRole, setPartnerRole] = useState<'viewer' | 'editor' | 'manager'>('viewer');

  // Backup JSON
  const [restoreJson, setRestoreJson] = useState('');

  const loadSummary = useCallback(async () => {
    try {
      const res = await apiRequest<WorkspaceSummary>('/api/workspace/summary');
      setSummary(res);
    } catch {
      // ignore if offline
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary, activeWorkspaceId]);

  useEffect(() => {
    setName(user?.name || '');
    setBusinessName(user?.businessName || '');
    setBrandName(user?.brandName || '');
    setGstNumber(user?.gstNumber || '');
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: {
          name: name.trim(),
          businessName: businessName.trim(),
          brandName: brandName.trim(),
          gstNumber: gstNumber.trim().toUpperCase(),
        },
      });
      await refreshMe();
      showToast('Shop profile updated', 'success');
      setProfileOpen(false);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleChangePassword = async () => {
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      });
      showToast('Password updated', 'success');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleUpdatePin = async () => {
    try {
      await apiRequest('/api/auth/recovery-pin', {
        method: 'PUT',
        body: { recoveryPin },
      });
      showToast('Recovery PIN saved', 'success');
      setRecoveryPin('');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleInvitePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/workspace/partners', {
        method: 'POST',
        body: { email: partnerEmail.trim(), role: partnerRole },
      });
      showToast('Partner access granted', 'success');
      setPartnerEmail('');
      await loadSummary();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleUpdatePartnerRole = async (id: string, role: 'viewer' | 'editor' | 'manager') => {
    try {
      await apiRequest(`/api/workspace/partners/${id}`, {
        method: 'PATCH',
        body: { role },
      });
      showToast('Partner role updated', 'success');
      await loadSummary();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleRemovePartner = async (id: string) => {
    try {
      await apiRequest(`/api/workspace/partners/${id}`, { method: 'DELETE' });
      showToast('Partner removed', 'success');
      await loadSummary();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleLeaveShop = async (ownerId: string) => {
    try {
      await apiRequest(`/api/workspace/leave/${ownerId}`, { method: 'DELETE' });
      if (activeWorkspaceId === ownerId) {
        await switchWorkspace(null);
      }
      await refreshMe();
      await loadSummary();
      showToast('Left shared shop', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const data = await apiRequest<unknown>('/api/workspace/backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `neststyle-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Workspace backup downloaded', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleRestoreBackup = async () => {
    try {
      const parsed = JSON.parse(restoreJson);
      await apiRequest('/api/workspace/restore', { method: 'POST', body: parsed });
      showToast('Workspace restored', 'success');
      setBackupOpen(false);
    } catch (err) {
      showToast((err as Error).message || 'Invalid JSON backup', 'error');
    }
  };

  const handleResetWorkspace = async () => {
    try {
      await apiRequest('/api/auth/reset-workspace', { method: 'POST' });
      showToast('Workspace reset complete', 'success');
      await loadSummary();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold tracking-tight">{t.tabMore}</h2>

      {/* Account Card */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-bold truncate">{user?.businessName || user?.name}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {user?.email} · Role: {workspaceRole}
              {!canEditWorkspace ? ` · ${t.readOnlyMode}` : ''}
            </p>
          </div>
          {summary && (
            <span className="text-xs font-mono-num text-slate-500 shrink-0">
              {summary.recordCounts.totalRecords} records
            </span>
          )}
        </div>
      </div>

      {/* Theme & 5 Languages */}
      <section className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
        <h3 className="text-sm font-semibold">{t.appearance}</h3>

        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-700 dark:text-slate-300">Theme Mode</span>
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold flex items-center gap-2"
          >
            {theme === 'dark' ? (
              <>
                <Moon className="w-4 h-4 text-indigo-400" />
                Dark Mode
              </>
            ) : (
              <>
                <Sun className="w-4 h-4 text-amber-500" />
                Light Mode
              </>
            )}
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Globe className="w-3.5 h-3.5" />
            <span>App Language (5 Languages)</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLanguage(code)}
                className={`min-h-[40px] px-2 rounded-xl border text-xs font-semibold transition-colors ${
                  language === code
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900'
                }`}
              >
                {LANGUAGE_LABELS[code]}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Action Rows */}
      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="w-full min-h-[56px] px-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <KeyRound className="w-4 h-4 text-indigo-500" />
            {t.profileSettings}
          </span>
          <span className="text-xs text-slate-400 font-mono-num">
            {user?.gstNumber || 'Edit'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setPartnersOpen(true)}
          className="w-full min-h-[56px] px-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Users className="w-4 h-4 text-indigo-500" />
            {t.partnersAccess}
          </span>
          <span className="text-xs text-slate-400 font-mono-num">
            {(summary?.partners.length || 0) + sharedWorkspaces.length} linked
          </span>
        </button>

        <button
          type="button"
          onClick={() => setBackupOpen(true)}
          className="w-full min-h-[56px] px-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <DatabaseBackup className="w-4 h-4 text-indigo-500" />
            {t.backupRestore}
          </span>
          <span className="text-xs text-slate-400">JSON</span>
        </button>

        <button
          type="button"
          onClick={() => setExpoGuideOpen(true)}
          className="w-full min-h-[56px] px-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Smartphone className="w-4 h-4 text-emerald-500" />
            {t.expoMobileGuide}
          </span>
          <span className="text-xs text-slate-400 font-mono-num">/expo-app</span>
        </button>
      </div>

      <button
        type="button"
        onClick={logout}
        className="w-full min-h-[48px] rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-sm font-semibold flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        {t.signOut}
      </button>

      {/* Profile & Security Sheet */}
      <BottomSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title={t.profileSettings}
      >
        <div className="space-y-5">
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.name}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <input
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder={t.businessName}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder={t.brandName}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
              <input
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value)}
                placeholder="GSTIN"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num uppercase"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-indigo-600 text-white text-sm font-semibold"
            >
              {t.save}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <p className="text-xs font-semibold">Change Password</p>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current Password"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Password"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <button
              type="button"
              onClick={handleChangePassword}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Update Password
            </button>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <p className="text-xs font-semibold">Set / Update Recovery PIN</p>
            <div className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                value={recoveryPin}
                onChange={(e) => setRecoveryPin(e.target.value)}
                placeholder="4-6 digit PIN"
                className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num"
              />
              <button
                type="button"
                onClick={handleUpdatePin}
                className="min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
              >
                Save PIN
              </button>
            </div>
          </div>
        </div>
      </BottomSheet>

      {/* Partner Access Sheet */}
      <BottomSheet
        open={partnersOpen}
        onClose={() => setPartnersOpen(false)}
        title={t.partnersAccess}
        subtitle="Manage multi-shop team access & switch workspaces"
      >
        <div className="space-y-5">
          {canEditWorkspace && workspaceRole === 'owner' && (
            <form onSubmit={handleInvitePartner} className="space-y-2.5">
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-indigo-500" />
                Add Partner by Email
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  value={partnerEmail}
                  onChange={(e) => setPartnerEmail(e.target.value)}
                  placeholder="partner@email.com"
                  className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                />
                <select
                  value={partnerRole}
                  onChange={(e) =>
                    setPartnerRole(e.target.value as 'viewer' | 'editor' | 'manager')
                  }
                  className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  <option value="viewer">Viewer</option>
                  <option value="editor">Editor</option>
                  <option value="manager">Manager</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Grant Partner Access
              </button>
            </form>
          )}

          {/* Team on my shop */}
          {summary && summary.partners.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500">Partners on This Shop</p>
              {summary.partners.map((p) => (
                <div
                  key={p._id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      {p.partnerName || p.partnerEmail}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{p.partnerEmail}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={p.role}
                      onChange={(e) =>
                        handleUpdatePartnerRole(
                          p._id,
                          e.target.value as 'viewer' | 'editor' | 'manager'
                        )
                      }
                      className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                    >
                      <option value="viewer">Viewer</option>
                      <option value="editor">Editor</option>
                      <option value="manager">Manager</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleRemovePartner(p._id)}
                      className="p-1.5 text-rose-500"
                      aria-label="Remove partner"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Shared with me */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-500">Shared Shops Available</p>
            <button
              type="button"
              onClick={() => {
                switchWorkspace(null);
                setPartnersOpen(false);
              }}
              className={`w-full p-3 rounded-xl border text-left flex items-center justify-between ${
                !activeWorkspaceId
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <span className="text-xs font-semibold flex items-center gap-2">
                <Store className="w-4 h-4" />
                My Primary Shop
              </span>
              <span className="text-[11px] text-slate-500">Owner</span>
            </button>

            {sharedWorkspaces.map((ws) => (
              <div
                key={ws.ownerId}
                className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                  activeWorkspaceId === ws.ownerId
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    switchWorkspace(ws.ownerId);
                    setPartnersOpen(false);
                  }}
                  className="text-left min-w-0 flex-1"
                >
                  <p className="text-xs font-semibold truncate">
                    {ws.businessName || ws.ownerName || ws.email}
                  </p>
                  <p className="text-[11px] text-slate-500">Role: {ws.role}</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleLeaveShop(ws.ownerId)}
                  className="min-h-[34px] px-2.5 rounded-lg text-rose-500 text-xs font-medium"
                >
                  Leave
                </button>
              </div>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* Backup & Restore Sheet */}
      <BottomSheet
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        title={t.backupRestore}
      >
        <div className="space-y-4">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="w-full min-h-[48px] rounded-xl bg-indigo-600 text-white text-sm font-semibold"
          >
            Download Full Workspace Backup (JSON)
          </button>

          {canEditWorkspace && (
            <>
              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <label className="block text-xs font-semibold">Restore from Backup JSON</label>
                <textarea
                  rows={4}
                  value={restoreJson}
                  onChange={(e) => setRestoreJson(e.target.value)}
                  placeholder="Paste backup JSON here..."
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono-num"
                />
                <button
                  type="button"
                  onClick={handleRestoreBackup}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Restore Workspace
                </button>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleResetWorkspace}
                  className="w-full min-h-[44px] rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <AlertTriangle className="w-4 h-4" />
                  Reset Workspace Data
                </button>
              </div>
            </>
          )}
        </div>
      </BottomSheet>

      {/* Native Expo Project Info Sheet */}
      <BottomSheet
        open={expoGuideOpen}
        onClose={() => setExpoGuideOpen(false)}
        title="React Native + Expo Native App"
        subtitle="Included in /expo-app for Android APK & iOS builds"
      >
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            A complete React Native + Expo TypeScript project is included in the{' '}
            <code className="font-mono-num px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
              /expo-app
            </code>{' '}
            directory with Expo SecureStore JWT persistence, native Bottom Tabs, Camera Barcode/QR
            scanner, Gesture Handler swipeable cards, and EAS APK/IPA build configuration.
          </p>
          <div className="p-3 rounded-xl bg-slate-950 text-slate-100 font-mono-num text-[11px] space-y-1">
            <p>cd expo-app</p>
            <p>npm install</p>
            <p>npx expo start</p>
            <p>eas build -p android --profile preview</p>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
