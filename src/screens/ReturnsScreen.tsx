import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CheckCircle2, Droplets, QrCode, RotateCcw, XCircle } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { NativeSheetModal } from '../components/NativeSheetModal';
import { useApp } from '../context/AppContext';
import { getPlatformAccent } from '../theme/colors';
import type { ReturnHold } from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';

interface Props {
  onOpenScanner: () => void;
  onOpenDailyReturn: () => void;
  focusedHoldId?: string | null;
  onClearFocus?: () => void;
}

interface ReturnHoldsSummary {
  pendingQty: number;
  washQty: number;
  restockedQty: number;
  damagedQty: number;
  pendingCount: number;
}

export function ReturnsScreen({
  onOpenScanner,
  onOpenDailyReturn,
  focusedHoldId,
  onClearFocus,
}: Props) {
  const { colors, canEditWorkspace, showToast, refreshSignal, activeWorkspaceId, t } = useApp();

  const [items, setItems] = useState<ReturnHold[]>([]);
  const [summary, setSummary] = useState<ReturnHoldsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeHold, setActiveHold] = useState<ReturnHold | null>(null);
  const [resolveQty, setResolveQty] = useState('1');
  const [resolveNote, setResolveNote] = useState('');

  const loadHolds = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest<{ items: ReturnHold[]; summary: ReturnHoldsSummary }>(
          '/api/return-holds'
        );
        setItems(res.items || []);
        setSummary(res.summary || null);
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadHolds();
  }, [loadHolds, activeWorkspaceId, refreshSignal]);

  useEffect(() => {
    if (!focusedHoldId || items.length === 0) return;
    const found = items.find((h) => h._id === focusedHoldId);
    if (found) {
      setActiveHold(found);
      setResolveQty(String(found.remainingQty || found.qty || 1));
      setResolveNote('');
      onClearFocus?.();
    }
  }, [focusedHoldId, items, onClearFocus]);

  const handleResolve = async (
    hold: ReturnHold,
    action: 'Restock' | 'Needs Wash' | 'Damaged',
    qtyOverride?: number
  ) => {
    try {
      const qty = qtyOverride ?? hold.remainingQty ?? hold.qty ?? 1;
      await apiRequest(`/api/return-holds/${hold._id}/resolve`, {
        method: 'PATCH',
        body: {
          action,
          resolution: action,
          qty,
          notes: resolveNote.trim() || undefined,
        },
      });
      showToast(`QC updated: ${action} (${qty} pcs)`, 'success');
      setActiveHold(null);
      await loadHolds(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadHolds(true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        {/* Top Action Row */}
        <View style={styles.actionRow}>
          <Pressable
            onPress={onOpenScanner}
            style={[styles.outlineBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <QrCode size={15} color={colors.primary} />
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>QC Scan</Text>
          </Pressable>
          {canEditWorkspace && (
            <Pressable
              onPress={onOpenDailyReturn}
              style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}
            >
              <RotateCcw size={15} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>{t.quickReturn}</Text>
            </Pressable>
          )}
        </View>

        {/* Summary Strip (2x2) */}
        {summary && (
          <View style={styles.kpiGrid}>
            <View style={[styles.statBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statNum, { color: colors.warning }]}>{summary.pendingQty}</Text>
              <Text style={[styles.statLabel, { color: colors.muted }]}>Pending QC</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statNum, { color: colors.info }]}>{summary.washQty}</Text>
              <Text style={[styles.statLabel, { color: colors.muted }]}>Needs Wash</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statNum, { color: colors.success }]}>{summary.restockedQty}</Text>
              <Text style={[styles.statLabel, { color: colors.muted }]}>Restocked</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statNum, { color: colors.danger }]}>{summary.damagedQty}</Text>
              <Text style={[styles.statLabel, { color: colors.muted }]}>Damaged</Text>
            </View>
          </View>
        )}

        {loading && items.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        ) : items.length === 0 ? (
          <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24 }}>{t.noData}</Text>
        ) : (
          items.map((hold) => {
            const accent = getPlatformAccent(hold.platform);
            const open = hold.status === 'Pending QC' || hold.status === 'Needs Wash';
            return (
              <Pressable
                key={hold._id}
                onPress={() => {
                  if (!canEditWorkspace) return;
                  setActiveHold(hold);
                  setResolveQty(String(hold.remainingQty || hold.qty || 1));
                  setResolveNote('');
                }}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>
                      {hold.productTitle}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
                      #{hold.orderNumber} · {hold.color}/{hold.size} · {formatShortDate(hold.returnDate)}
                    </Text>
                  </View>
                  <View style={[styles.platBadge, { backgroundColor: accent.bg }]}>
                    <Text style={{ color: accent.fg, fontSize: 11, fontWeight: '700' }}>
                      {hold.platform}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardMid}>
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                    {hold.remainingQty || hold.qty} pcs · {hold.status}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 11 }}>
                    Cost {formatINR(hold.unitCost)}/pc
                  </Text>
                </View>

                {canEditWorkspace && open && (
                  <View style={styles.qcRow}>
                    <Pressable
                      onPress={() => handleResolve(hold, 'Restock')}
                      style={[styles.qcBtn, { backgroundColor: colors.successSoft }]}
                    >
                      <CheckCircle2 size={14} color={colors.success} />
                      <Text style={{ color: colors.success, fontSize: 11, fontWeight: '700' }}>
                        {t.restockGood}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleResolve(hold, 'Needs Wash')}
                      style={[styles.qcBtn, { backgroundColor: colors.infoSoft }]}
                    >
                      <Droplets size={14} color={colors.info} />
                      <Text style={{ color: colors.info, fontSize: 11, fontWeight: '700' }}>
                        {t.needsWash}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleResolve(hold, 'Damaged')}
                      style={[styles.qcBtn, { backgroundColor: colors.dangerSoft }]}
                    >
                      <XCircle size={14} color={colors.danger} />
                      <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '700' }}>
                        {t.markDamaged}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Resolve Hold Modal */}
      <NativeSheetModal
        visible={!!activeHold}
        onClose={() => setActiveHold(null)}
        title={t.resolveHold}
        subtitle={activeHold ? `${activeHold.productTitle} (#${activeHold.orderNumber})` : ''}
      >
        {activeHold && (
          <View style={{ gap: 10 }}>
            <Text style={{ color: colors.muted, fontSize: 12 }}>Quantity to Resolve</Text>
            <TextInput
              keyboardType="numeric"
              value={resolveQty}
              onChangeText={setResolveQty}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <Text style={{ color: colors.muted, fontSize: 12 }}>QC Note (Optional)</Text>
            <TextInput
              value={resolveNote}
              onChangeText={setResolveNote}
              placeholder="e.g. Slight dust, steam press needed"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <View style={{ gap: 8, marginTop: 4 }}>
              <Pressable
                onPress={() => handleResolve(activeHold, 'Restock', Number(resolveQty) || 1)}
                style={[styles.modalAction, { backgroundColor: colors.success }]}
              >
                <Text style={styles.primaryBtnText}>{t.restockGood}</Text>
              </Pressable>
              <Pressable
                onPress={() => handleResolve(activeHold, 'Needs Wash', Number(resolveQty) || 1)}
                style={[styles.modalAction, { backgroundColor: colors.info }]}
              >
                <Text style={styles.primaryBtnText}>{t.needsWash}</Text>
              </Pressable>
              <Pressable
                onPress={() => handleResolve(activeHold, 'Damaged', Number(resolveQty) || 1)}
                style={[styles.modalAction, { backgroundColor: colors.danger }]}
              >
                <Text style={styles.primaryBtnText}>{t.markDamaged}</Text>
              </Pressable>
            </View>
          </View>
        )}
      </NativeSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 30, gap: 10 },
  actionRow: { flexDirection: 'row', gap: 8 },
  outlineBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  primaryBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statBox: {
    width: '48.4%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
  },
  statNum: { fontSize: 20, fontWeight: '800' },
  statLabel: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  platBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  cardMid: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  qcRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  qcBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  modalAction: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
