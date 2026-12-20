import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { CheckCircle2, Droplets, Plus, ShieldAlert } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { useApp } from '../context/AppContext';
import type { ReturnHold, ReturnHoldStatus } from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';

interface Props {
  onOpenDailyReturn: () => void;
  focusedHoldId: string | null;
  onClearFocus: () => void;
}

const QC_TABS: ReturnHoldStatus[] = ['Pending QC', 'Needs Wash', 'Damaged', 'Restocked'];

export function ReturnsScreen({ onOpenDailyReturn, focusedHoldId, onClearFocus }: Props) {
  const { colors, canEditWorkspace, showToast, refreshSignal, activeWorkspaceId, triggerGlobalRefresh, t } =
    useApp();

  const [items, setItems] = useState<ReturnHold[]>([]);
  const [activeTab, setActiveTab] = useState<ReturnHoldStatus>('Pending QC');
  const [qtySplits, setQtySplits] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadHolds = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest<{ items: ReturnHold[] }>('/api/return-holds');
        const list = res.items || [];
        setItems(list);
        const defaults: Record<string, string> = {};
        list.forEach((h) => {
          defaults[h._id] = String(h.remainingQty || 1);
        });
        setQtySplits(defaults);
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
    if (focusedHoldId) {
      const target = items.find((i) => i._id === focusedHoldId);
      if (target) setActiveTab(target.status);
      onClearFocus();
    }
  }, [focusedHoldId, items, onClearFocus]);

  const counts = useMemo(() => {
    const map: Record<ReturnHoldStatus, number> = {
      'Pending QC': 0,
      'Needs Wash': 0,
      Damaged: 0,
      Restocked: 0,
    };
    items.forEach((h) => {
      const q = h.status === 'Restocked' || h.status === 'Damaged' ? h.qty : h.remainingQty;
      map[h.status] = (map[h.status] || 0) + (q || 0);
    });
    return map;
  }, [items]);

  const filtered = useMemo(
    () => items.filter((h) => h.status === activeTab),
    [items, activeTab]
  );

  const handleResolve = async (
    hold: ReturnHold,
    action: 'ADD_TO_STOCK' | 'MOVE_TO_WASH' | 'MARK_DAMAGED' | 'WASHED_ADD_TO_STOCK'
  ) => {
    const rawQty = Math.floor(Number(qtySplits[hold._id]) || hold.remainingQty || 1);
    const qty = Math.min(Math.max(1, rawQty), hold.remainingQty || hold.qty || 1);
    try {
      await apiRequest(`/api/return-holds/${hold._id}/resolve`, {
        method: 'PATCH',
        body: { action, qty },
      });
      showToast(`Resolved ${qty} pcs (${action.replace(/_/g, ' ')})`, 'success');
      await loadHolds(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Top 4 QC Status Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.tabBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}
        contentContainerStyle={{ padding: 8, gap: 6 }}
      >
        {QC_TABS.map((tab) => {
          const active = activeTab === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: active ? colors.primarySoft : colors.cardAlt,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? colors.primary : colors.text,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                {tab} ({counts[tab] || 0})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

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
        {canEditWorkspace && (
          <Pressable
            onPress={onOpenDailyReturn}
            style={[styles.primaryBtn, { backgroundColor: colors.warning }]}
          >
            <Plus size={15} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>{t.logReturnRto}</Text>
          </Pressable>
        )}

        {loading && items.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 28 }} />
        ) : filtered.length === 0 ? (
          <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24 }}>
            No garments in {activeTab}.
          </Text>
        ) : (
          filtered.map((h) => {
            const canAct =
              canEditWorkspace && (h.status === 'Pending QC' || h.status === 'Needs Wash');
            return (
              <View
                key={h._id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>
                      {h.productTitle}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {h.color} / {h.size} · {h.sku} · #{h.orderNumber}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {h.platform} · {h.returnType} · {formatShortDate(h.returnDate)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: colors.primary, fontSize: 16, fontWeight: '800' }}>
                      {h.status === 'Restocked' || h.status === 'Damaged'
                        ? h.qty
                        : h.remainingQty}{' '}
                      pcs
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 10 }}>
                      Cost {formatINR(h.unitCost)}/pc
                    </Text>
                  </View>
                </View>

                {canAct && (
                  <View style={styles.resolveRow}>
                    <View style={{ width: 72 }}>
                      <Text style={{ color: colors.muted, fontSize: 10 }}>Split Qty</Text>
                      <TextInput
                        keyboardType="numeric"
                        value={qtySplits[h._id] || String(h.remainingQty)}
                        onChangeText={(val) =>
                          setQtySplits((prev) => ({ ...prev, [h._id]: val }))
                        }
                        style={[
                          styles.qtyInput,
                          {
                            backgroundColor: colors.cardAlt,
                            color: colors.text,
                            borderColor: colors.border,
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.actionBtns}>
                      {h.status === 'Pending QC' ? (
                        <>
                          <Pressable
                            onPress={() => handleResolve(h, 'ADD_TO_STOCK')}
                            style={[styles.actBtn, { backgroundColor: colors.successSoft }]}
                          >
                            <CheckCircle2 size={13} color={colors.success} />
                            <Text style={{ color: colors.success, fontSize: 11, fontWeight: '700' }}>
                              Add Stock
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => handleResolve(h, 'MOVE_TO_WASH')}
                            style={[styles.actBtn, { backgroundColor: colors.infoSoft }]}
                          >
                            <Droplets size={13} color={colors.info} />
                            <Text style={{ color: colors.info, fontSize: 11, fontWeight: '700' }}>
                              Wash
                            </Text>
                          </Pressable>
                        </>
                      ) : (
                        <Pressable
                          onPress={() => handleResolve(h, 'WASHED_ADD_TO_STOCK')}
                          style={[styles.actBtn, { backgroundColor: colors.successSoft }]}
                        >
                          <CheckCircle2 size={13} color={colors.success} />
                          <Text style={{ color: colors.success, fontSize: 11, fontWeight: '700' }}>
                            Washed → Stock
                          </Text>
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => handleResolve(h, 'MARK_DAMAGED')}
                        style={[styles.actBtn, { backgroundColor: colors.dangerSoft }]}
                      >
                        <ShieldAlert size={13} color={colors.danger} />
                        <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '700' }}>
                          Damaged
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabBar: { maxHeight: 54, borderBottomWidth: 1 },
  tabBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  container: { padding: 14, paddingBottom: 32, gap: 10 },
  primaryBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  card: { padding: 13, borderRadius: 16, borderWidth: 1, gap: 10 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  resolveRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  qtyInput: {
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 13,
    marginTop: 2,
  },
  actionBtns: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
  },
});
