import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertTriangle,
  DatabaseBackup,
  KeyRound,
  LogOut,
  Moon,
  Store,
  Sun,
  Trash2,
  Users,
} from 'lucide-react-native';
import { apiRequest, shareJsonFile } from '../api/client';
import { NativeSheetModal } from '../components/NativeSheetModal';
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
    colors,
    toggleTheme,
    language,
    setLanguage,
    showToast,
    triggerGlobalRefresh,
    t,
  } = useApp();

  const [summary, setSummary] = useState<WorkspaceSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [profileOpen, setProfileOpen] = useState(false);
  const [partnersOpen, setPartnersOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);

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

  // Restore JSON
  const [restoreJson, setRestoreJson] = useState('');

  const loadSummary = useCallback(async () => {
    try {
      const res = await apiRequest<WorkspaceSummary>('/api/workspace/summary');
      setSummary(res);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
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

  const handleSaveProfile = async () => {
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

  const handleInvitePartner = async () => {
    if (!partnerEmail.trim()) return;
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
      await shareJsonFile(
        `neststyle-backup-${new Date().toISOString().slice(0, 10)}.json`,
        data
      );
      showToast('Backup JSON ready to share/save', 'success');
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
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message || 'Invalid JSON backup', 'error');
    }
  };

  const handleResetWorkspace = () => {
    Alert.alert(
      'Reset Workspace Data',
      'This deletes all stock, orders, expenses, and payouts in your shop. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest('/api/auth/reset-workspace', { method: 'POST' });
              showToast('Workspace reset complete', 'success');
              await loadSummary();
              triggerGlobalRefresh();
            } catch (err) {
              showToast((err as Error).message, 'error');
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadSummary();
          }}
          tintColor={colors.primary}
        />
      }
    >
      {/* Account Summary */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>
              {user?.businessName || user?.name}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
              {user?.email} · Role: {workspaceRole}
              {!canEditWorkspace ? ` · ${t.readOnlyMode}` : ''}
            </Text>
          </View>
          {summary && (
            <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>
              {summary.recordCounts.totalRecords} records
            </Text>
          )}
        </View>
      </View>

      {/* Theme & 5 Languages */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>{t.appearance}</Text>

        <View style={styles.rowBetween}>
          <Text style={{ color: colors.text, fontSize: 13 }}>Theme Mode</Text>
          <Pressable
            onPress={toggleTheme}
            style={[styles.themeBtn, { borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          >
            {theme === 'dark' ? (
              <>
                <Moon size={15} color="#818CF8" />
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Dark</Text>
              </>
            ) : (
              <>
                <Sun size={15} color="#F59E0B" />
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Light</Text>
              </>
            )}
          </Pressable>
        </View>

        <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>
          App Language (5 Languages)
        </Text>
        <View style={styles.langGrid}>
          {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => {
            const active = language === code;
            return (
              <Pressable
                key={code}
                onPress={() => setLanguage(code)}
                style={[
                  styles.langBtn,
                  {
                    backgroundColor: active ? colors.primary : colors.cardAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? '#FFFFFF' : colors.text,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {LANGUAGE_LABELS[code]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Settings Menu */}
      <View style={[styles.menuCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Pressable
          onPress={() => setProfileOpen(true)}
          style={[styles.menuRow, { borderBottomColor: colors.border }]}
        >
          <View style={styles.menuLeft}>
            <KeyRound size={17} color={colors.primary} />
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
              {t.profileSettings}
            </Text>
          </View>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{user?.gstNumber || 'Edit'}</Text>
        </Pressable>

        <Pressable
          onPress={() => setPartnersOpen(true)}
          style={[styles.menuRow, { borderBottomColor: colors.border }]}
        >
          <View style={styles.menuLeft}>
            <Users size={17} color={colors.primary} />
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
              {t.partnersAccess}
            </Text>
          </View>
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            {(summary?.partners.length || 0) + sharedWorkspaces.length} linked
          </Text>
        </Pressable>

        <Pressable onPress={() => setBackupOpen(true)} style={styles.menuRow}>
          <View style={styles.menuLeft}>
            <DatabaseBackup size={17} color={colors.primary} />
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
              {t.backupRestore}
            </Text>
          </View>
          <Text style={{ color: colors.muted, fontSize: 12 }}>JSON</Text>
        </Pressable>
      </View>

      {/* Sign Out */}
      <Pressable
        onPress={logout}
        style={[styles.logoutBtn, { borderColor: colors.danger, backgroundColor: colors.dangerSoft }]}
      >
        <LogOut size={16} color={colors.danger} />
        <Text style={{ color: colors.danger, fontSize: 14, fontWeight: '700' }}>{t.signOut}</Text>
      </Pressable>

      {/* Profile Modal */}
      <NativeSheetModal
        visible={profileOpen}
        onClose={() => setProfileOpen(false)}
        title={t.profileSettings}
      >
        <View style={{ gap: 10 }}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t.name}
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <TextInput
            value={businessName}
            onChangeText={setBusinessName}
            placeholder={t.businessName}
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <View style={styles.rowTwo}>
            <TextInput
              value={brandName}
              onChangeText={setBrandName}
              placeholder={t.brandName}
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              value={gstNumber}
              onChangeText={setGstNumber}
              placeholder="GSTIN"
              autoCapitalize="characters"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
          </View>
          <Pressable
            onPress={handleSaveProfile}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.primaryBtnText}>{t.save}</Text>
          </Pressable>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Change Password</Text>
          <TextInput
            secureTextEntry
            value={currentPassword}
            onChangeText={setCurrentPassword}
            placeholder="Current Password"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <TextInput
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="New Password"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <Pressable
            onPress={handleChangePassword}
            style={[styles.outlineBtn, { borderColor: colors.border }]}
          >
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>Update Password</Text>
          </Pressable>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Recovery PIN</Text>
          <View style={styles.rowTwo}>
            <TextInput
              keyboardType="numeric"
              secureTextEntry
              value={recoveryPin}
              onChangeText={setRecoveryPin}
              placeholder="4-6 digit PIN"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <Pressable
              onPress={handleUpdatePin}
              style={[styles.primaryBtn, { paddingHorizontal: 18, backgroundColor: colors.primary }]}
            >
              <Text style={styles.primaryBtnText}>Save PIN</Text>
            </Pressable>
          </View>
        </View>
      </NativeSheetModal>

      {/* Partners Modal */}
      <NativeSheetModal
        visible={partnersOpen}
        onClose={() => setPartnersOpen(false)}
        title={t.partnersAccess}
      >
        <View style={{ gap: 12 }}>
          {canEditWorkspace && workspaceRole === 'owner' && (
            <View style={{ gap: 8 }}>
              <TextInput
                keyboardType="email-address"
                autoCapitalize="none"
                value={partnerEmail}
                onChangeText={setPartnerEmail}
                placeholder="partner@email.com"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
              />
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {(['viewer', 'editor', 'manager'] as const).map((r) => {
                  const active = partnerRole === r;
                  return (
                    <Pressable
                      key={r}
                      onPress={() => setPartnerRole(r)}
                      style={[
                        styles.langBtn,
                        {
                          flex: 1,
                          alignItems: 'center',
                          backgroundColor: active ? colors.primary : colors.cardAlt,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#FFFFFF' : colors.text,
                          fontSize: 12,
                          fontWeight: '600',
                          textTransform: 'capitalize',
                        }}
                      >
                        {r}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable
                onPress={handleInvitePartner}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.primaryBtnText}>Grant Partner Access</Text>
              </Pressable>
            </View>
          )}

          {summary && summary.partners.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>
                Partners on This Shop
              </Text>
              {summary.partners.map((p) => (
                <View
                  key={p._id}
                  style={[styles.partnerRow, { borderColor: colors.border, backgroundColor: colors.cardAlt }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                      {p.partnerName || p.partnerEmail}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {p.partnerEmail} · {p.role}
                    </Text>
                  </View>
                  <Pressable onPress={() => handleRemovePartner(p._id)}>
                    <Trash2 size={16} color={colors.danger} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>
            Shared Shops Available
          </Text>
          <Pressable
            onPress={() => {
              switchWorkspace(null);
              setPartnersOpen(false);
            }}
            style={[
              styles.partnerRow,
              {
                borderColor: !activeWorkspaceId ? colors.primary : colors.border,
                backgroundColor: !activeWorkspaceId ? colors.primarySoft : colors.cardAlt,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Store size={16} color={colors.primary} />
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                My Primary Shop
              </Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 11 }}>Owner</Text>
          </Pressable>

          {sharedWorkspaces.map((ws) => {
            const active = activeWorkspaceId === ws.ownerId;
            return (
              <View
                key={ws.ownerId}
                style={[
                  styles.partnerRow,
                  {
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.primarySoft : colors.cardAlt,
                  },
                ]}
              >
                <Pressable
                  onPress={() => {
                    switchWorkspace(ws.ownerId);
                    setPartnersOpen(false);
                  }}
                  style={{ flex: 1 }}
                >
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                    {ws.businessName || ws.ownerName || ws.email}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 11 }}>Role: {ws.role}</Text>
                </Pressable>
                <Pressable onPress={() => handleLeaveShop(ws.ownerId)}>
                  <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '700' }}>Leave</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      </NativeSheetModal>

      {/* Backup & Restore Modal */}
      <NativeSheetModal
        visible={backupOpen}
        onClose={() => setBackupOpen(false)}
        title={t.backupRestore}
      >
        <View style={{ gap: 10 }}>
          <Pressable
            onPress={handleDownloadBackup}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.primaryBtnText}>Share / Save Backup JSON</Text>
          </Pressable>

          {canEditWorkspace && (
            <>
              <TextInput
                multiline
                numberOfLines={4}
                value={restoreJson}
                onChangeText={setRestoreJson}
                placeholder="Paste backup JSON here..."
                placeholderTextColor={colors.muted}
                style={[styles.textArea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
              />
              <Pressable
                onPress={handleRestoreBackup}
                style={[styles.outlineBtn, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
                  Restore Workspace
                </Text>
              </Pressable>

              <Pressable
                onPress={handleResetWorkspace}
                style={[styles.logoutBtn, { borderColor: colors.danger, backgroundColor: colors.dangerSoft }]}
              >
                <AlertTriangle size={15} color={colors.danger} />
                <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '700' }}>
                  Reset Workspace Data
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </NativeSheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 32, gap: 12 },
  card: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  themeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  langGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  langBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  menuCard: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  menuRow: {
    minHeight: 54,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoutBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  textArea: {
    minHeight: 90,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 12,
    textAlignVertical: 'top',
  },
  rowTwo: { flexDirection: 'row', gap: 8 },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  outlineBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { height: 1, marginVertical: 4 },
  partnerRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});
