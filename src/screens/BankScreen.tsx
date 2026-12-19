import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CheckSquare, Plus, Square, Trash2, Upload } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { NativeSheetModal } from '../components/NativeSheetModal';
import { useApp } from '../context/AppContext';
import type {
  Expense,
  Order,
  SettlementsResponse,
  SupplierSummary,
} from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';

type BankTabKey = 'settlements' | 'expenses' | 'suppliers';

export function BankScreen() {
  const { colors, canEditWorkspace, showToast, refreshSignal, activeWorkspaceId, t } = useApp();

  const [subTab, setSubTab] = useState<BankTabKey>('settlements');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [settlementsData, setSettlementsData] = useState<SettlementsResponse | null>(null);
  const [unsettledOrders, setUnsettledOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);

  // Expense modal
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('Ads');
  const [expPlatform, setExpPlatform] = useState('Meesho');
  const [expAmount, setExpAmount] = useState('');
  const [expGstItc, setExpGstItc] = useState('0');
  const [expMode, setExpMode] = useState('UPI');

  // Settlement modal
  const [settleOpen, setSettleOpen] = useState(false);
  const [settlePlatform, setSettlePlatform] = useState('Meesho');
  const [settleRef, setSettleRef] = useState('');
  const [settleAmount, setSettleAmount] = useState('');
  const [settleTds, setSettleTds] = useState('0');
  const [settleAds, setSettleAds] = useState('0');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);

  // Bulk settlement modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPlatform, setBulkPlatform] = useState('Meesho');
  const [bulkCsv, setBulkCsv] = useState('NEFT-9012,12450,125,0');

  // Supplier modal
  const [activeSupplier, setActiveSupplier] = useState<SupplierSummary | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('UPI');
  const [payRef, setPayRef] = useState('');

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [sRes, uRes, eRes, supRes] = await Promise.all([
          apiRequest<SettlementsResponse>('/api/settlements'),
          apiRequest<{ orders: Order[] }>('/api/settlements/unsettled-orders').catch(() => ({
            orders: [],
          })),
          apiRequest<{ expenses: Expense[] }>('/api/expenses'),
          apiRequest<{ suppliers: SupplierSummary[] }>('/api/suppliers'),
        ]);
        setSettlementsData(sRes);
        setUnsettledOrders(uRes.orders || []);
        setExpenses(eRes.expenses || []);
        setSuppliers(supRes.suppliers || []);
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
    loadAll();
  }, [loadAll, activeWorkspaceId, refreshSignal]);

  const handleSaveExpense = async () => {
    if (!expTitle.trim() || !expAmount) {
      showToast('Enter expense title and amount.', 'error');
      return;
    }
    try {
      await apiRequest('/api/expenses', {
        method: 'POST',
        body: {
          title: expTitle.trim(),
          category: expCategory,
          platform: expPlatform,
          amount: Number(expAmount) || 0,
          gstInputCredit: Number(expGstItc) || 0,
          paymentMode: expMode,
        },
      });
      showToast('Expense recorded', 'success');
      setExpenseOpen(false);
      setExpTitle('');
      setExpAmount('');
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSaveSettlement = async () => {
    const total = Number(settleAmount) || 0;
    const linkedOrders = selectedOrderIds.map((oid) => {
      const ord = unsettledOrders.find((o) => o._id === oid);
      return {
        order: oid,
        orderNumber: ord?.orderNumber || '',
        settledAmount:
          ord?.financials.expectedSettlement || Math.round(total / selectedOrderIds.length),
      };
    });
    try {
      await apiRequest('/api/settlements', {
        method: 'POST',
        body: {
          platform: settlePlatform,
          settlementRef: settleRef.trim() || `UTR-${Date.now().toString().slice(-6)}`,
          totalAmount: total,
          tdsDeducted: Number(settleTds) || 0,
          adsOrPenaltyDeduction: Number(settleAds) || 0,
          linkedOrders,
        },
      });
      showToast('Bank payout reconciled', 'success');
      setSettleOpen(false);
      setSelectedOrderIds([]);
      setSettleRef('');
      setSettleAmount('');
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleBulkSettlement = async () => {
    const rows = bulkCsv
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [ref, amt = '0', tds = '0', ads = '0'] = line.split(',');
        return {
          platform: bulkPlatform,
          settlementRef: ref?.trim(),
          totalAmount: Number(amt) || 0,
          tdsDeducted: Number(tds) || 0,
          adsOrPenaltyDeduction: Number(ads) || 0,
        };
      })
      .filter((r) => r.settlementRef && r.totalAmount > 0);
    if (rows.length === 0) {
      showToast('Enter at least one valid row.', 'error');
      return;
    }
    try {
      await apiRequest('/api/settlements/bulk-import', {
        method: 'POST',
        body: { platform: bulkPlatform, settlements: rows },
      });
      showToast(`Imported ${rows.length} payouts`, 'success');
      setBulkOpen(false);
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleRecordSupplierPayment = async () => {
    if (!activeSupplier || !payAmount) return;
    try {
      await apiRequest('/api/suppliers/transactions', {
        method: 'POST',
        body: {
          supplierName: activeSupplier.supplierName,
          amount: Number(payAmount) || 0,
          paymentMode: payMode,
          reference: payRef.trim(),
        },
      });
      showToast('Supplier payment recorded', 'success');
      setActiveSupplier(null);
      setPayAmount('');
      setPayRef('');
      await loadAll(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const sum = settlementsData?.summary;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.subTabBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        {(
          [
            ['settlements', t.settlements],
            ['expenses', t.expenses],
            ['suppliers', t.suppliers],
          ] as Array<[BankTabKey, string]>
        ).map(([key, label]) => {
          const active = subTab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setSubTab(key)}
              style={[
                styles.subTabBtn,
                active && { borderBottomColor: colors.primary, borderBottomWidth: 2 },
              ]}
            >
              <Text
                style={{
                  color: active ? colors.primary : colors.muted,
                  fontSize: 12,
                  fontWeight: active ? '700' : '600',
                }}
                numberOfLines={1}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAll(true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        {loading && !settlementsData ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        ) : (
          <>
            {subTab === 'settlements' && (
              <>
                {sum && (
                  <View style={styles.kpiGrid}>
                    <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                      <Text style={{ color: colors.muted, fontSize: 11 }}>{t.bankReceived}</Text>
                      <Text style={{ color: colors.success, fontSize: 18, fontWeight: '800' }}>
                        {formatINR(sum.totalBankReceived)}
                      </Text>
                    </View>
                    <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                      <Text style={{ color: colors.muted, fontSize: 11 }}>{t.pendingPayout}</Text>
                      <Text style={{ color: colors.warning, fontSize: 18, fontWeight: '800' }}>
                        {formatINR(sum.pendingReceivable)}
                      </Text>
                    </View>
                  </View>
                )}

                {canEditWorkspace && (
                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => setSettleOpen(true)}
                      style={[styles.addBtn, { flex: 1, backgroundColor: colors.primary }]}
                    >
                      <Plus size={15} color="#FFFFFF" />
                      <Text style={styles.addBtnText}>{t.addSettlement}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setBulkOpen(true)}
                      style={[styles.outlineBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <Upload size={14} color={colors.muted} />
                      <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>CSV</Text>
                    </Pressable>
                  </View>
                )}

                {(settlementsData?.settlements || []).map((st) => (
                  <View
                    key={st._id}
                    style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>
                          {st.settlementRef}
                        </Text>
                        <Text style={{ color: colors.muted, fontSize: 11 }}>
                          {st.platform} · {formatShortDate(st.settlementDate)} · TDS{' '}
                          {formatINR(st.tdsDeducted)}
                        </Text>
                      </View>
                      <Text style={{ color: colors.success, fontWeight: '800', fontSize: 15 }}>
                        {formatINR(st.totalAmount)}
                      </Text>
                    </View>
                    {canEditWorkspace && (
                      <Pressable
                        onPress={() =>
                          Alert.alert('Delete Payout', 'Delete this settlement?', [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Delete',
                              style: 'destructive',
                              onPress: async () => {
                                await apiRequest(`/api/settlements/${st._id}`, { method: 'DELETE' });
                                loadAll(true);
                              },
                            },
                          ])
                        }
                        style={{ alignSelf: 'flex-end' }}
                      >
                        <Trash2 size={15} color={colors.danger} />
                      </Pressable>
                    )}
                  </View>
                ))}
              </>
            )}

            {subTab === 'expenses' && (
              <>
                {canEditWorkspace && (
                  <Pressable
                    onPress={() => setExpenseOpen(true)}
                    style={[styles.addBtn, { backgroundColor: colors.primary }]}
                  >
                    <Plus size={15} color="#FFFFFF" />
                    <Text style={styles.addBtnText}>{t.addExpense}</Text>
                  </Pressable>
                )}
                {expenses.map((ex) => (
                  <View
                    key={ex._id}
                    style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
                          {ex.title}
                        </Text>
                        <Text style={{ color: colors.muted, fontSize: 11 }}>
                          {ex.category} · {ex.platform} · {formatShortDate(ex.expenseDate)}
                        </Text>
                      </View>
                      <Text style={{ color: colors.danger, fontWeight: '800', fontSize: 14 }}>
                        -{formatINR(ex.amount)}
                      </Text>
                    </View>
                    {canEditWorkspace && (
                      <Pressable
                        onPress={async () => {
                          await apiRequest(`/api/expenses/${ex._id}`, { method: 'DELETE' });
                          loadAll(true);
                        }}
                        style={{ alignSelf: 'flex-end' }}
                      >
                        <Trash2 size={15} color={colors.danger} />
                      </Pressable>
                    )}
                  </View>
                ))}
              </>
            )}

            {subTab === 'suppliers' && (
              <>
                {suppliers.map((sup) => (
                  <Pressable
                    key={sup.supplierKey}
                    onPress={() => setActiveSupplier(sup)}
                    style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>
                          {sup.supplierName}
                        </Text>
                        <Text style={{ color: colors.muted, fontSize: 11 }}>
                          {t.totalPurchases}: {formatINR(sup.totalPurchases)} · {t.totalPaid}:{' '}
                          {formatINR(sup.totalPaid)}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text
                          style={{
                            color: sup.balanceDue > 0 ? colors.danger : colors.success,
                            fontWeight: '800',
                            fontSize: 15,
                          }}
                        >
                          {formatINR(sup.balanceDue)}
                        </Text>
                        <Text style={{ color: colors.muted, fontSize: 10 }}>{t.balanceDue}</Text>
                      </View>
                    </View>
                  </Pressable>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* Add Expense Modal */}
      <NativeSheetModal
        visible={expenseOpen}
        onClose={() => setExpenseOpen(false)}
        title={t.addExpense}
      >
        <View style={{ gap: 10 }}>
          <TextInput
            value={expTitle}
            onChangeText={setExpTitle}
            placeholder="Title (e.g. Meesho Ads)"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <View style={styles.rowTwo}>
            <TextInput
              value={expCategory}
              onChangeText={setExpCategory}
              placeholder="Category"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              value={expPlatform}
              onChangeText={setExpPlatform}
              placeholder="Platform"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
          </View>
          <View style={styles.rowTwo}>
            <TextInput
              keyboardType="numeric"
              value={expAmount}
              onChangeText={setExpAmount}
              placeholder="Amount ₹"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              keyboardType="numeric"
              value={expGstItc}
              onChangeText={setExpGstItc}
              placeholder="GST ITC ₹"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
          </View>
          <TextInput
            value={expMode}
            onChangeText={setExpMode}
            placeholder="Payment Mode (UPI / Bank / Cash)"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <Pressable
            onPress={handleSaveExpense}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.addBtnText}>{t.save}</Text>
          </Pressable>
        </View>
      </NativeSheetModal>

      {/* Add Settlement Modal */}
      <NativeSheetModal
        visible={settleOpen}
        onClose={() => setSettleOpen(false)}
        title={t.addSettlement}
      >
        <View style={{ gap: 10 }}>
          <TextInput
            value={settlePlatform}
            onChangeText={setSettlePlatform}
            placeholder="Platform (Meesho / Flipkart / Amazon)"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <TextInput
            value={settleRef}
            onChangeText={setSettleRef}
            placeholder="UTR / NEFT Reference"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <View style={styles.rowTwo}>
            <TextInput
              keyboardType="numeric"
              value={settleAmount}
              onChangeText={setSettleAmount}
              placeholder="Bank Credited ₹"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              keyboardType="numeric"
              value={settleTds}
              onChangeText={setSettleTds}
              placeholder="TDS ₹"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
          </View>
          <TextInput
            keyboardType="numeric"
            value={settleAds}
            onChangeText={setSettleAds}
            placeholder="Ads / Penalty Deduction ₹"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          {unsettledOrders.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>
                Link Unsettled Orders ({unsettledOrders.length})
              </Text>
              {unsettledOrders.slice(0, 6).map((ord) => {
                const checked = selectedOrderIds.includes(ord._id);
                return (
                  <Pressable
                    key={ord._id}
                    onPress={() =>
                      setSelectedOrderIds((prev) =>
                        prev.includes(ord._id)
                          ? prev.filter((x) => x !== ord._id)
                          : [...prev, ord._id]
                      )
                    }
                    style={[styles.unsettledRow, { borderColor: colors.border, backgroundColor: colors.cardAlt }]}
                  >
                    {checked ? (
                      <CheckSquare size={16} color={colors.primary} />
                    ) : (
                      <Square size={16} color={colors.muted} />
                    )}
                    <Text style={{ flex: 1, color: colors.text, fontSize: 12 }}>
                      #{ord.orderNumber} ({ord.platform})
                    </Text>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                      {formatINR(ord.financials.expectedSettlement)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <Pressable
            onPress={handleSaveSettlement}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.addBtnText}>Reconcile Payout</Text>
          </Pressable>
        </View>
      </NativeSheetModal>

      {/* Bulk Settlement CSV Modal */}
      <NativeSheetModal
        visible={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Settlement CSV"
        subtitle="Format: settlementRef,totalAmount,tds,adsDeduction"
      >
        <View style={{ gap: 10 }}>
          <TextInput
            value={bulkPlatform}
            onChangeText={setBulkPlatform}
            placeholder="Platform"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <TextInput
            multiline
            numberOfLines={4}
            value={bulkCsv}
            onChangeText={setBulkCsv}
            style={[styles.textArea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <Pressable
            onPress={handleBulkSettlement}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.addBtnText}>Import Payouts</Text>
          </Pressable>
        </View>
      </NativeSheetModal>

      {/* Supplier Khata Detail & Payment Modal */}
      <NativeSheetModal
        visible={!!activeSupplier}
        onClose={() => setActiveSupplier(null)}
        title={activeSupplier?.supplierName || 'Supplier'}
        subtitle={`Balance Due: ${formatINR(activeSupplier?.balanceDue)}`}
      >
        {activeSupplier && (
          <View style={{ gap: 10 }}>
            {canEditWorkspace && (
              <>
                <TextInput
                  keyboardType="numeric"
                  value={payAmount}
                  onChangeText={setPayAmount}
                  placeholder="Payment Amount ₹"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
                />
                <View style={styles.rowTwo}>
                  <TextInput
                    value={payMode}
                    onChangeText={setPayMode}
                    placeholder="Mode (UPI / Bank / Cash)"
                    placeholderTextColor={colors.muted}
                    style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
                  />
                  <TextInput
                    value={payRef}
                    onChangeText={setPayRef}
                    placeholder="UTR / Cheque #"
                    placeholderTextColor={colors.muted}
                    style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
                  />
                </View>
                <Pressable
                  onPress={handleRecordSupplierPayment}
                  style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={styles.addBtnText}>{t.recordPayment}</Text>
                </Pressable>
              </>
            )}

            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13, marginTop: 6 }}>
              Ledger Entries
            </Text>
            {activeSupplier.ledger.slice(0, 10).map((entry) => (
              <View
                key={entry.id}
                style={[styles.unsettledRow, { borderColor: colors.border, backgroundColor: colors.cardAlt }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
                    {entry.title}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 10 }}>
                    {entry.entryType.toUpperCase()} · {formatShortDate(entry.date)}
                  </Text>
                </View>
                <Text
                  style={{
                    color: entry.entryType === 'payment' ? colors.success : colors.danger,
                    fontWeight: '700',
                    fontSize: 12,
                  }}
                >
                  {formatINR(entry.amount)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </NativeSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  subTabBar: { flexDirection: 'row', borderBottomWidth: 1 },
  subTabBtn: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 14, paddingBottom: 30, gap: 10 },
  kpiGrid: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  actionRow: { flexDirection: 'row', gap: 8 },
  addBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  outlineBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
  },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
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
    fontSize: 13,
    textAlignVertical: 'top',
  },
  rowTwo: { flexDirection: 'row', gap: 8 },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unsettledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
});
