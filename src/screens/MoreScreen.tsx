import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import {
  BookOpen,
  Building2,
  ChevronRight,
  Download,
  KeyRound,
  LogOut,
  RotateCcw,
  Settings,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
} from 'lucide-react-native';
import { apiRequest, shareJsonFile } from '../api/client';
import { useApp } from '../context/AppContext';
import { LANGUAGE_LABELS } from '../i18n/translations';
import type { DashboardOverview, LanguageCode, WorkspaceSummary } from '../types/api';
import { formatINR } from '../utils/format';

interface Props {
  onOpenReturnQc: () => void;
}

type MoreView = 'hub' | 'settings' | 'guide';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function MoreScreen({ onOpenReturnQc }: Props) {
  const {
    colors,
    theme,
    toggleTheme,
    language,
    setLanguage,
    user,
    workspaceUser,
    canEditWorkspace,
    activeWorkspaceId,
    switchWorkspace,
    refreshMe,
    logout,
    showToast,
    refreshSignal,
    triggerGlobalRefresh,
    t,
  } = useApp();

  const [view, setView] = useState<MoreView>('hub');
  const [returnQcHoldQty, setReturnQcHoldQty] = useState(0);
  const [wsSummary, setWsSummary] = useState<WorkspaceSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Business Profile & Buffers
  const [ownerName, setOwnerName] = useState(user?.name || '');
  const [bizName, setBizName] = useState(user?.businessName || '');
  const [brand, setBrand] = useState(user?.brandName || '');
  const [gstin, setGstin] = useState(user?.gstNumber || '');
  const [bufPack, setBufPack] = useState(
    String(user?.defaultBufferSettings?.packagingCostPerOrder ?? 8)
  );
  const [bufReturnPct, setBufReturnPct] = useState(
    String(user?.defaultBufferSettings?.returnBufferPct ?? 12)
  );
  const [bufMarginPct, setBufMarginPct] = useState(
    String(user?.defaultBufferSettings?.targetMarginPct ?? 20)
  );

  // Partner Sharing
  const [partnerEmail, setPartnerEmail] = useState('');
  const [partnerPerm, setPartnerPerm] = useState<'read' | 'edit'>('read');

  // Restore Backup State
  const [backupJson, setBackupJson] = useState<Record<string, unknown> | null>(null);
  const [backupPreview, setBackupPreview] = useState<Record<string, number> | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [applyProfileSettings, setApplyProfileSettings] = useState(false);

  // Security & Danger Zone
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [pinCurPass, setPinCurPass] = useState('');
  const [newPin, setNewPin] = useState('');
  const [resetPass, setResetPass] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');

  const loadSummary = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [ov, ws] = await Promise.all([
        apiRequest<DashboardOverview>('/api/dashboard/overview?period=30d').catch(() => null),
        apiRequest<WorkspaceSummary>('/api/workspace/summary').catch(() => null),
      ]);
      if (ov?.metrics) setReturnQcHoldQty(ov.metrics.returnQcHoldQty || 0);
      if (ws) setWsSummary(ws);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary, activeWorkspaceId, refreshSignal]);

  useEffect(() => {
    setOwnerName(user?.name || '');
    setBizName(user?.businessName || '');
    setBrand(user?.brandName || '');
    setGstin(user?.gstNumber || '');
    setBufPack(String(user?.defaultBufferSettings?.packagingCostPerOrder ?? 8));
    setBufReturnPct(String(user?.defaultBufferSettings?.returnBufferPct ?? 12));
    setBufMarginPct(String(user?.defaultBufferSettings?.targetMarginPct ?? 20));
  }, [user]);

  const simulatorPrice = useMemo(() => {
    const base = 160;
    const pack = Math.max(0, Number(bufPack) || 0);
    const retPct = Math.min(70, Math.max(0, Number(bufReturnPct) || 0));
    const margin = Math.min(60, Math.max(0, Number(bufMarginPct) || 0));
    const deliveredShare = Math.max(0.2, 1 - retPct / 100);
    const unitCost = base + pack + ((retPct / 100) * (pack + 50)) / deliveredShare;
    const recPrice = Math.ceil(unitCost / Math.max(0.15, 1 - 0.05 - margin / 100));
    return {
      recPrice,
      profit: Math.round(recPrice - unitCost - recPrice * 0.0476),
    };
  }, [bufPack, bufReturnPct, bufMarginPct]);

  const handleSaveProfile = async () => {
    const cleanGst = gstin.trim().toUpperCase();
    if (cleanGst && !GSTIN_REGEX.test(cleanGst)) {
      showToast('Invalid 15-character GSTIN format.', 'error');
      return;
    }
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: {
          name: ownerName.trim(),
          businessName: bizName.trim(),
          brandName: brand.trim(),
          gstNumber: cleanGst,
          defaultBufferSettings: {
            packagingCostPerOrder: Math.max(0, Number(bufPack) || 0),
            returnBufferPct: Math.max(0, Number(bufReturnPct) || 0),
            targetMarginPct: Math.max(0, Number(bufMarginPct) || 0),
          },
        },
      });
      await refreshMe();
      showToast('Profile & buffer defaults saved', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleInvitePartner = async () => {
    if (!partnerEmail.trim()) {
      showToast('Enter partner email address.', 'error');
      return;
    }
    try {
      await apiRequest('/api/workspace/partners', {
        method: 'POST',
        body: {
          partnerEmail: partnerEmail.trim(),
          permission: partnerPerm,
        },
      });
      setPartnerEmail('');
      showToast('Partner added to workspace', 'success');
      await loadSummary(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleExportBackup = async () => {
    try {
      const backup = await apiRequest<Record<string, unknown>>('/api/workspace/backup');
      await shareJsonFile(`neststyle-backup-${Date.now()}.json`, backup);
      showToast('Workspace JSON backup ready', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handlePickBackup = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets[0]?.uri) return;
      const raw = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      setBackupJson(parsed);
      const dataObj = (parsed.data as Record<string, unknown>) || parsed;
      setBackupPreview({
        products: Array.isArray(dataObj.products) ? dataObj.products.length : 0,
        orders: Array.isArray(dataObj.orders) ? dataObj.orders.length : 0,
        expenses: Array.isArray(dataObj.expenses) ? dataObj.expenses.length : 0,
        settlements: Array.isArray(dataObj.settlements) ? dataObj.settlements.length : 0,
      });
      showToast('Backup file loaded for preview', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Invalid JSON backup file', 'error');
    }
  };

  const handleRestoreBackup = async () => {
    if (!backupJson) return;
    try {
      await apiRequest('/api/workspace/restore', {
        method: 'POST',
        body: {
          mode: restoreMode,
          applyProfileSettings,
          backup: backupJson,
          data: (backupJson.data as Record<string, unknown>) || backupJson,
        },
      });
      showToast('Workspace restored from backup', 'success');
      setBackupJson(null);
      setBackupPreview(null);
      triggerGlobalRefresh();
      await loadSummary(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleChangePassword = async () => {
    if (!curPass || newPass.length < 8) {
      showToast('Current password & new password (min 8 chars) required.', 'error');
      return;
    }
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword: curPass, newPassword: newPass },
      });
      setCurPass('');
      setNewPass('');
      showToast('Password changed successfully', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSetRecoveryPin = async () => {
    const p = newPin.trim();
    if (!pinCurPass || p.length < 4 || p.length > 8) {
      showToast('Enter current password and 4-8 character Recovery PIN.', 'error');
      return;
    }
    try {
      await apiRequest('/api/auth/recovery-pin', {
        method: 'POST',
        body: { currentPassword: pinCurPass, recoveryPin: p },
      });
      setPinCurPass('');
      setNewPin('');
      showToast('Recovery PIN updated', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleWorkspaceReset = async () => {
    if (!resetPass || resetConfirm.trim() !== 'RESET') {
      showToast('Enter password and type RESET to confirm workspace wipe.', 'error');
      return;
    }
    try {
      await apiRequest('/api/workspace/reset', {
        method: 'POST',
        body: { password: resetPass, confirmation: 'RESET' },
      });
      setResetPass('');
      setResetConfirm('');
      showToast('Workspace data reset cleanly', 'success');
      triggerGlobalRefresh();
      await loadSummary(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const GUIDE_STEPS = [
    {
      title: 'Step 1: Setup Packaging & Kits',
      desc: 'Load the Garment Starter Kit in Inventory → Packaging and auto-create platform packing recipes for Meesho, Flipkart, Amazon & Offline.',
    },
    {
      title: 'Step 2: Add Designs & Receiving Lots',
      desc: 'Create Color × Size matrix designs with HSN, GST % and cost price, then receive wholesale lots (+ Lot) & optionally auto-log supplier bills.',
    },
    {
      title: 'Step 3: Check Calculator & Meesho Studio',
      desc: 'Use Dashboard → Listing Price Calculator + 12-Style Catalog Studio to ensure your listing price covers returns, RTO/DTO buffers & GST.',
    },
    {
      title: 'Step 4: Log Daily Dispatches',
      desc: 'Use Orders → Log Daily Orders once per evening per platform with your packing kit & size quantities; stock deducts cleanly per variant.',
    },
    {
      title: 'Step 5: Inspect Returns in Return QC',
      desc: 'Route RTO / Customer Returns into Pending QC or Needs Wash, split damaged vs good pieces, and only restock sellable units.',
    },
    {
      title: 'Step 6: Reconcile Bank Payouts & Supplier Khata',
      desc: 'Match UTR payouts against unsettled delivered orders in Finance → Settlements, log daily overheads, and track supplier dues in Khata.',
    },
    {
      title: 'Step 7: Download Monthly CA & GST Reports',
      desc: 'Export GSTR-1 / ITC / TDS summary CSV or CA PDF statement every month from Finance → GST & CA Summary.',
    },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadSummary(true);
          }}
          tintColor={colors.primary}
        />
      }
    >
      {/* Top Sub-Navigation inside More */}
      <View style={[styles.subNav, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {(
          [
            { key: 'hub', label: 'Menu Hub' },
            { key: 'settings', label: t.settings },
            { key: 'guide', label: t.sellerGuide },
          ] as const
        ).map((tab) => {
          const active = view === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setView(tab.key)}
              style={[styles.subBtn, active && { backgroundColor: colors.primary }]}
            >
              <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? <ActivityIndicator color={colors.primary} style={{ marginVertical: 10 }} /> : null}

      {/* VIEW 1: HUB */}
      {view === 'hub' && (
        <>
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>
              {workspaceUser?.businessName || user?.businessName || 'NestStyle Shop'}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {user?.name} ({user?.email}) · Brand: {workspaceUser?.brandName || user?.brandName || '-'}
            </Text>
            {wsSummary?.recordCounts && (
              <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700', marginTop: 4 }}>
                {wsSummary.recordCounts.products} Designs · {wsSummary.recordCounts.orders} Orders ·{' '}
                {wsSummary.recordCounts.totalRecords} Total Records
              </Text>
            )}
          </View>

          <Pressable
            onPress={onOpenReturnQc}
            style={[styles.hubRow, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={[styles.hubIcon, { backgroundColor: colors.warningSoft }]}>
              <RotateCcw size={18} color={colors.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>{t.returnQc}</Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>
                Pending QC, Needs Wash, Damaged & Restocked
              </Text>
            </View>
            <View style={[styles.countBadge, { backgroundColor: colors.warning }]}>
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                {returnQcHoldQty}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </Pressable>

          <Pressable
            onPress={() => setView('settings')}
            style={[styles.hubRow, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={[styles.hubIcon, { backgroundColor: colors.primarySoft }]}>
              <Settings size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>{t.settings}</Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>
                Business Profile, 11 Languages, Partners, JSON Backup & Security
              </Text>
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </Pressable>

          <Pressable
            onPress={() => setView('guide')}
            style={[styles.hubRow, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={[styles.hubIcon, { backgroundColor: colors.infoSoft }]}>
              <BookOpen size={18} color={colors.info} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>{t.sellerGuide}</Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>
                7-Step Garment Workflow & View Mode Guide
              </Text>
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </Pressable>

          <Pressable
            onPress={() =>
              Alert.alert(t.signOut, 'Sign out of NestStyle?', [
                { text: t.cancel, style: 'cancel' },
                { text: t.signOut, style: 'destructive', onPress: () => void logout() },
              ])
            }
            style={[styles.logoutBtn, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
          >
            <LogOut size={16} color={colors.danger} />
            <Text style={{ color: colors.danger, fontWeight: '800', fontSize: 14 }}>{t.signOut}</Text>
          </Pressable>
        </>
      )}

      {/* VIEW 2: SETTINGS */}
      {view === 'settings' && (
        <>
          {/* 1. Business Profile & Buffers + Simulator */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.secTitle, { color: colors.text }]}>{t.profileBuffers}</Text>
            <TextInput
              value={ownerName}
              onChangeText={setOwnerName}
              placeholder="Owner Name"
              placeholderTextColor={colors.muted}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
            <TextInput
              value={bizName}
              onChangeText={setBizName}
              placeholder="Business Name"
              placeholderTextColor={colors.muted}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
            <View style={styles.rowTwo}>
              <TextInput
                value={brand}
                onChangeText={setBrand}
                placeholder="Brand Name"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
              />
              <TextInput
                value={gstin}
                onChangeText={setGstin}
                autoCapitalize="characters"
                maxLength={15}
                placeholder="GSTIN (15 char)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
              />
            </View>
            <View style={styles.rowThree}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.muted, fontSize: 10 }}>Pack ₹</Text>
                <TextInput
                  keyboardType="numeric"
                  value={bufPack}
                  onChangeText={setBufPack}
                  style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.muted, fontSize: 10 }}>Return %</Text>
                <TextInput
                  keyboardType="numeric"
                  value={bufReturnPct}
                  onChangeText={setBufReturnPct}
                  style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.muted, fontSize: 10 }}>Margin %</Text>
                <TextInput
                  keyboardType="numeric"
                  value={bufMarginPct}
                  onChangeText={setBufMarginPct}
                  style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                />
              </View>
            </View>

            <View style={[styles.simBox, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
              <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>
                Live Meesho Simulator (₹160 Garment): Rec Price {formatINR(simulatorPrice.recPrice)} · Est. Net +{formatINR(simulatorPrice.profit)}
              </Text>
            </View>

            {canEditWorkspace && (
              <Pressable onPress={handleSaveProfile} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                <Text style={styles.primaryBtnText}>{t.save}</Text>
              </Pressable>
            )}
          </View>

          {/* 2. Appearance & 11 Languages */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.secTitle, { color: colors.text }]}>{t.appearanceLang}</Text>
            <View style={styles.rowBetween}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>
                Dark Mode ({theme === 'dark' ? 'On' : 'Off'})
              </Text>
              <Switch value={theme === 'dark'} onValueChange={toggleTheme} />
            </View>
            <View style={styles.chipRow}>
              {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
                <Pressable
                  key={code}
                  onPress={() => setLanguage(code)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: language === code ? colors.primary : colors.cardAlt,
                      borderColor: language === code ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: language === code ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '600' }}>
                    {LANGUAGE_LABELS[code]}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* 3. Team & Partner Shops */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.secTitle, { color: colors.text }]}>{t.teamPartners}</Text>
            {canEditWorkspace && !activeWorkspaceId && (
              <>
                <View style={styles.rowTwo}>
                  <TextInput
                    value={partnerEmail}
                    onChangeText={setPartnerEmail}
                    placeholder="Partner Email"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholderTextColor={colors.muted}
                    style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                  />
                </View>
                <View style={styles.chipRow}>
                  {(['read', 'edit'] as const).map((perm) => (
                    <Pressable
                      key={perm}
                      onPress={() => setPartnerPerm(perm)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: partnerPerm === perm ? colors.primary : colors.cardAlt,
                          borderColor: partnerPerm === perm ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ color: partnerPerm === perm ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '700' }}>
                        {perm === 'read' ? 'Read-Only' : 'Can Edit'}
                      </Text>
                    </Pressable>
                  ))}
                  <Pressable onPress={handleInvitePartner} style={[styles.chip, { backgroundColor: colors.success, borderColor: colors.success }]}>
                    <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>+ Add Partner</Text>
                  </Pressable>
                </View>
              </>
            )}

            {(wsSummary?.partners || []).map((p) => (
              <View key={p._id} style={[styles.itemRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{p.partnerEmail}</Text>
                  <Text style={{ color: colors.muted, fontSize: 10 }}>
                    Access: {p.permission || p.role || 'read'}
                  </Text>
                </View>
                {canEditWorkspace && !activeWorkspaceId && (
                  <Pressable
                    onPress={async () => {
                      await apiRequest(`/api/workspace/partners/${p._id}`, { method: 'DELETE' });
                      showToast('Partner removed', 'success');
                      await loadSummary(true);
                    }}
                  >
                    <Trash2 size={15} color={colors.danger} />
                  </Pressable>
                )}
              </View>
            ))}

            {(wsSummary?.sharedWithMe || []).length > 0 && (
              <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', marginTop: 4 }}>
                Shops Shared With Me
              </Text>
            )}
            {(wsSummary?.sharedWithMe || []).map((sw) => (
              <Pressable
                key={sw.ownerId}
                onPress={() => switchWorkspace(activeWorkspaceId === sw.ownerId ? null : sw.ownerId)}
                style={[
                  styles.itemRow,
                  {
                    backgroundColor: activeWorkspaceId === sw.ownerId ? colors.primarySoft : colors.cardAlt,
                    borderColor: activeWorkspaceId === sw.ownerId ? colors.primary : colors.border,
                  },
                ]}
              >
                <Building2 size={15} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                    {sw.businessName || sw.brandName || sw.email}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 10 }}>{sw.role}</Text>
                </View>
                <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                  {activeWorkspaceId === sw.ownerId ? 'Active (Tap Back)' : 'Switch'}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* 4. Backup & Restore JSON */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.secTitle, { color: colors.text }]}>{t.backupRestore}</Text>
            <View style={styles.rowTwo}>
              <Pressable onPress={handleExportBackup} style={[styles.secAction, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
                <Download size={14} color={colors.primary} />
                <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Export JSON</Text>
              </Pressable>
              {canEditWorkspace && (
                <Pressable onPress={handlePickBackup} style={[styles.secAction, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                  <Upload size={14} color={colors.text} />
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Pick JSON</Text>
                </Pressable>
              )}
            </View>

            {backupPreview && (
              <View style={[styles.itemRow, { flexDirection: 'column', alignItems: 'stretch', backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                  Preview: {backupPreview.products} Products · {backupPreview.orders} Orders · {backupPreview.expenses} Expenses · {backupPreview.settlements} Settlements
                </Text>
                <View style={styles.chipRow}>
                  {(['merge', 'replace'] as const).map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => setRestoreMode(m)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: restoreMode === m ? colors.primary : colors.card,
                          borderColor: restoreMode === m ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ color: restoreMode === m ? '#FFFFFF' : colors.text, fontSize: 11 }}>
                        Mode: {m}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <View style={styles.rowBetween}>
                  <Text style={{ color: colors.text, fontSize: 11 }}>Apply Profile Settings</Text>
                  <Switch value={applyProfileSettings} onValueChange={setApplyProfileSettings} />
                </View>
                <Pressable onPress={handleRestoreBackup} style={[styles.primaryBtn, { backgroundColor: colors.success }]}>
                  <Text style={styles.primaryBtnText}>Restore Backup Now</Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* 5. Security & Danger Zone */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.secTitle, { color: colors.text }]}>{t.securityZone}</Text>
            <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>Change Password</Text>
            <TextInput
              secureTextEntry
              value={curPass}
              onChangeText={setCurPass}
              placeholder="Current Password"
              placeholderTextColor={colors.muted}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
            <TextInput
              secureTextEntry
              value={newPass}
              onChangeText={setNewPass}
              placeholder="New Password (min 8 chars)"
              placeholderTextColor={colors.muted}
              style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
            />
            <Pressable onPress={handleChangePassword} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
              <Text style={styles.primaryBtnText}>Update Password</Text>
            </Pressable>

            <View style={{ height: 6 }} />
            <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>Set / Update Recovery PIN</Text>
            <View style={styles.rowTwo}>
              <TextInput
                secureTextEntry
                value={pinCurPass}
                onChangeText={setPinCurPass}
                placeholder="Password"
                placeholderTextColor={colors.muted}
                style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
              />
              <TextInput
                value={newPin}
                onChangeText={setNewPin}
                maxLength={8}
                placeholder="PIN (4-8)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { width: 110, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
              />
            </View>
            <Pressable onPress={handleSetRecoveryPin} style={[styles.secAction, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
              <KeyRound size={14} color={colors.primary} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Save Recovery PIN</Text>
            </Pressable>

            {canEditWorkspace && !activeWorkspaceId && (
              <>
                <View style={{ height: 8 }} />
                <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '800' }}>
                  Danger Zone: Reset Workspace Data
                </Text>
                <View style={styles.rowTwo}>
                  <TextInput
                    secureTextEntry
                    value={resetPass}
                    onChangeText={setResetPass}
                    placeholder="Password"
                    placeholderTextColor={colors.muted}
                    style={[styles.input, { flex: 1, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                  />
                  <TextInput
                    value={resetConfirm}
                    onChangeText={setResetConfirm}
                    placeholder="Type RESET"
                    autoCapitalize="characters"
                    placeholderTextColor={colors.muted}
                    style={[styles.input, { width: 115, backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                  />
                </View>
                <Pressable onPress={handleWorkspaceReset} style={[styles.primaryBtn, { backgroundColor: colors.danger }]}>
                  <Text style={styles.primaryBtnText}>Reset Entire Shop Data</Text>
                </Pressable>
              </>
            )}
          </View>
        </>
      )}

      {/* VIEW 3: SELLER GUIDE */}
      {view === 'guide' && (
        <View style={{ gap: 10 }}>
          <View style={[styles.card, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
            <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 15 }}>
              7-Step Daily Seller Operating Playbook
            </Text>
            <Text style={{ color: colors.text, fontSize: 12 }}>
              Built for Indian garment brands selling on Meesho, Flipkart, Amazon & Offline wholesale. Use Simple View for daily speed or Detailed View for GST, ITC & TDS reconciliation.
            </Text>
          </View>
          {GUIDE_STEPS.map((st) => (
            <View key={st.title} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>{st.title}</Text>
              <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>{st.desc}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 34, gap: 10 },
  subNav: { flexDirection: 'row', padding: 4, borderRadius: 12, borderWidth: 1, gap: 4 },
  subBtn: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 8 },
  secTitle: { fontSize: 15, fontWeight: '800' },
  hubRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
  hubIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  countBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  logoutBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  input: { height: 42, borderRadius: 11, borderWidth: 1, paddingHorizontal: 12, fontSize: 13 },
  rowTwo: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rowThree: { flexDirection: 'row', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  simBox: { padding: 10, borderRadius: 11, borderWidth: 1 },
  primaryBtn: { height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secAction: {
    flex: 1,
    height: 42,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 11,
    borderWidth: 1,
  },
});
