import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { Swipeable } from 'react-native-gesture-handler';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { CheckSquare, Plus, Printer, Square, Trash2, Upload } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { NativeSheetModal } from '../components/NativeSheetModal';
import { useApp } from '../context/AppContext';
import { getPlatformAccent } from '../theme/colors';
import type { Order, OrderStatus, Product } from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';

interface Props {
  onOpenDailyDispatch: () => void;
}

const PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon', 'Offline'] as const;
const STATUSES: OrderStatus[] = [
  'Dispatched',
  'In Transit',
  'Delivered',
  'Customer Return',
  'RTO',
];

export function OrdersScreen({ onOpenDailyDispatch }: Props) {
  const { colors, canEditWorkspace, workspaceUser, showToast, refreshSignal, activeWorkspaceId, t } =
    useApp();

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Create order modal
  const [createOpen, setCreateOpen] = useState(false);
  const [orderNumber, setOrderNumber] = useState('');
  const [orderPlatform, setOrderPlatform] = useState('Meesho');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [orderQty, setOrderQty] = useState('1');
  const [sellingPrice, setSellingPrice] = useState('499');
  const [expectedSettlement, setExpectedSettlement] = useState('410');

  // Bulk import modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPlatform, setBulkPlatform] = useState('Meesho');
  const [bulkCsv, setBulkCsv] = useState('ORD-1001,SKU-01,1,499,410');

  const loadOrders = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [oRes, pRes] = await Promise.all([
          apiRequest<{ orders: Order[] }>('/api/orders'),
          apiRequest<{ products: Product[] }>('/api/products').catch(() => ({ products: [] })),
        ]);
        setOrders(oRes.orders || []);
        const prods = pRes.products || [];
        setProducts(prods);
        if (prods[0] && !selectedProductId) {
          setSelectedProductId(prods[0]._id);
          if (prods[0].variants[0]) setSelectedVariantId(prods[0].variants[0]._id);
        }
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedProductId, showToast]
  );

  useEffect(() => {
    loadOrders();
  }, [loadOrders, activeWorkspaceId, refreshSignal]);

  const filteredOrders = useMemo(() => {
    if (platformFilter === 'All') return orders;
    return orders.filter((o) =>
      o.platform.toLowerCase().includes(platformFilter.toLowerCase())
    );
  }, [orders, platformFilter]);

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    try {
      await apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      showToast(`Order marked ${status}`, 'success');
      await loadOrders(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleBulkStatus = async (status: OrderStatus) => {
    if (selectedIds.length === 0) return;
    try {
      await apiRequest('/api/orders/bulk-status', {
        method: 'PATCH',
        body: { orderIds: selectedIds, status },
      });
      showToast(`Updated ${selectedIds.length} orders`, 'success');
      setSelectedIds([]);
      await loadOrders(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteOrder = (id: string) => {
    Alert.alert('Delete Order', 'Delete this order record?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/orders/${id}`, { method: 'DELETE' });
            showToast('Order deleted', 'success');
            await loadOrders(true);
          } catch (err) {
            showToast((err as Error).message, 'error');
          }
        },
      },
    ]);
  };

  const handleCreateOrder = async () => {
    const prod = products.find((p) => p._id === selectedProductId);
    const variant = prod?.variants.find((v) => v._id === selectedVariantId);
    if (!prod || !variant) {
      showToast('Select a garment and variant.', 'error');
      return;
    }
    try {
      await apiRequest('/api/orders', {
        method: 'POST',
        body: {
          orderNumber: orderNumber.trim() || `ORD-${Date.now().toString().slice(-5)}`,
          platform: orderPlatform,
          items: [
            {
              product: prod._id,
              variantId: variant._id,
              sku: variant.sku,
              quantity: Number(orderQty) || 1,
            },
          ],
          financials: {
            sellingPrice: Number(sellingPrice) || 0,
            expectedSettlement: Number(expectedSettlement) || 0,
          },
          status: 'Dispatched',
        },
      });
      showToast('Order created', 'success');
      setCreateOpen(false);
      setOrderNumber('');
      await loadOrders(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleBulkImport = async () => {
    const rows = bulkCsv
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .filter((l, i) => !(i === 0 && l.toLowerCase().includes('ordernumber')))
      .map((line) => {
        const [orderNo, sku, qty = '1', sp = '0', exp = '0'] = line.split(',');
        return {
          orderNumber: orderNo?.trim(),
          sku: sku?.trim(),
          quantity: Number(qty) || 1,
          sellingPrice: Number(sp) || 0,
          expectedSettlement: Number(exp) || 0,
          platform: bulkPlatform,
        };
      })
      .filter((r) => r.orderNumber && r.sku);

    if (rows.length === 0) {
      showToast('Enter at least one CSV row.', 'error');
      return;
    }
    try {
      await apiRequest('/api/orders/bulk-import', {
        method: 'POST',
        body: { platform: bulkPlatform, orders: rows },
      });
      showToast(`Imported ${rows.length} orders`, 'success');
      setBulkOpen(false);
      await loadOrders(true);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const printSlip = async (ord: Order) => {
    const itemsHtml = ord.items
      .map(
        (it) =>
          `<li>${it.productTitle} (${it.color}/${it.size}) × ${it.quantity} — ${it.sku}</li>`
      )
      .join('');
    const html = `
      <html>
        <body style="font-family:sans-serif;padding:24px;color:#0F172A;">
          <h2>${workspaceUser?.businessName || 'NestStyle'} — Dispatch Slip</h2>
          <p><strong>Order:</strong> #${ord.orderNumber} (${ord.platform})</p>
          <p><strong>Date:</strong> ${formatShortDate(ord.orderDate)} | <strong>Status:</strong> ${ord.status}</p>
          <ul>${itemsHtml}</ul>
          <p><strong>Selling:</strong> ${formatINR(ord.financials.sellingPrice)} | <strong>Est. Payout:</strong> ${formatINR(ord.financials.expectedSettlement)}</p>
        </body>
      </html>
    `;
    try {
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri);
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const selectedProduct = products.find((p) => p._id === selectedProductId);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadOrders(true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        {/* Top Action Row */}
        {canEditWorkspace && (
          <View style={styles.actionRow}>
            <Pressable
              onPress={onOpenDailyDispatch}
              style={[styles.primaryChip, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.primaryChipText}>{t.quickDispatch}</Text>
            </Pressable>
            <Pressable
              onPress={() => setCreateOpen(true)}
              style={[styles.outlineChip, { borderColor: colors.border, backgroundColor: colors.card }]}
            >
              <Plus size={14} color={colors.primary} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{t.addOrder}</Text>
            </Pressable>
            <Pressable
              onPress={() => setBulkOpen(true)}
              style={[styles.outlineChip, { borderColor: colors.border, backgroundColor: colors.card }]}
            >
              <Upload size={14} color={colors.muted} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>CSV</Text>
            </Pressable>
          </View>
        )}

        {/* Platform Filter */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {PLATFORMS.map((p) => {
              const active = platformFilter === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setPlatformFilter(p)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primary : colors.card,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? '#FFFFFF' : colors.text,
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    {p}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {canEditWorkspace && selectedIds.length > 0 && (
          <View style={[styles.bulkBar, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
              {selectedIds.length} selected
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Pressable
                onPress={() => handleBulkStatus('Delivered')}
                style={[styles.miniBtn, { backgroundColor: colors.success }]}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>Delivered</Text>
              </Pressable>
              <Pressable
                onPress={() => handleBulkStatus('Customer Return')}
                style={[styles.miniBtn, { backgroundColor: colors.danger }]}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>Return</Text>
              </Pressable>
            </View>
          </View>
        )}

        <Text style={{ color: colors.muted, fontSize: 11 }}>{t.swipeHint}</Text>

        {loading && orders.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        ) : filteredOrders.length === 0 ? (
          <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24 }}>{t.noData}</Text>
        ) : (
          filteredOrders.map((ord) => {
            const accent = getPlatformAccent(ord.platform);
            const checked = selectedIds.includes(ord._id);
            return (
              <Swipeable
                key={ord._id}
                enabled={canEditWorkspace}
                renderLeftActions={() => (
                  <View style={[styles.swipeAction, { backgroundColor: colors.success }]}>
                    <Text style={styles.swipeText}>Delivered</Text>
                  </View>
                )}
                renderRightActions={() => (
                  <View style={[styles.swipeAction, { backgroundColor: colors.danger }]}>
                    <Text style={styles.swipeText}>Return</Text>
                  </View>
                )}
                onSwipeableOpen={(dir) => {
                  handleStatusChange(
                    ord._id,
                    dir === 'left' ? 'Delivered' : 'Customer Return'
                  );
                }}
              >
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.cardTop}>
                    {canEditWorkspace && (
                      <Pressable
                        onPress={() =>
                          setSelectedIds((prev) =>
                            prev.includes(ord._id)
                              ? prev.filter((x) => x !== ord._id)
                              : [...prev, ord._id]
                          )
                        }
                      >
                        {checked ? (
                          <CheckSquare size={18} color={colors.primary} />
                        ) : (
                          <Square size={18} color={colors.muted} />
                        )}
                      </Pressable>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>
                        #{ord.orderNumber}
                      </Text>
                      <Text style={{ color: colors.muted, fontSize: 11 }}>
                        {formatShortDate(ord.orderDate)} · {ord.items[0]?.productTitle || 'Garment'}
                      </Text>
                    </View>
                    <View style={[styles.platBadge, { backgroundColor: accent.bg }]}>
                      <Text style={{ color: accent.fg, fontSize: 11, fontWeight: '700' }}>
                        {ord.platform}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.cardFinRow}>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      Sell {formatINR(ord.financials.sellingPrice)} · Payout{' '}
                      {formatINR(ord.financials.expectedSettlement)}
                    </Text>
                    <Text
                      style={{
                        color:
                          ord.financials.netProfit >= 0 ? colors.success : colors.danger,
                        fontWeight: '800',
                        fontSize: 13,
                      }}
                    >
                      Net {formatINR(ord.financials.netProfit)}
                    </Text>
                  </View>

                  {canEditWorkspace && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {STATUSES.map((st) => {
                          const active = ord.status === st;
                          return (
                            <Pressable
                              key={st}
                              onPress={() => handleStatusChange(ord._id, st)}
                              style={[
                                styles.statusChip,
                                {
                                  backgroundColor: active ? colors.primary : colors.cardAlt,
                                  borderColor: active ? colors.primary : colors.border,
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  color: active ? '#FFFFFF' : colors.muted,
                                  fontSize: 10,
                                  fontWeight: '700',
                                }}
                              >
                                {st}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </ScrollView>
                  )}

                  <View style={styles.cardFooter}>
                    <Pressable onPress={() => printSlip(ord)} style={styles.slipBtn}>
                      <Printer size={14} color={colors.primary} />
                      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                        {t.printSlip}
                      </Text>
                    </Pressable>
                    {canEditWorkspace && (
                      <Pressable onPress={() => handleDeleteOrder(ord._id)} hitSlop={8}>
                        <Trash2 size={15} color={colors.danger} />
                      </Pressable>
                    )}
                  </View>
                </View>
              </Swipeable>
            );
          })
        )}
      </ScrollView>

      {/* Create Order Modal */}
      <NativeSheetModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t.addOrder}
      >
        <View style={{ gap: 10 }}>
          <TextInput
            value={orderNumber}
            onChangeText={setOrderNumber}
            placeholder="Order Number (auto if blank)"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <View style={styles.chipRow}>
            {(['Meesho', 'Flipkart', 'Amazon', 'Offline'] as const).map((p) => {
              const active = orderPlatform === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setOrderPlatform(p)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primary : colors.cardAlt,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 12 }}>{p}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>Garment</Text>
          {products.slice(0, 6).map((prod) => {
            const active = selectedProductId === prod._id;
            return (
              <Pressable
                key={prod._id}
                onPress={() => {
                  setSelectedProductId(prod._id);
                  if (prod.variants[0]) setSelectedVariantId(prod.variants[0]._id);
                }}
                style={[
                  styles.selectItem,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.cardAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{prod.title}</Text>
              </Pressable>
            );
          })}
          {selectedProduct && (
            <View style={styles.chipRow}>
              {selectedProduct.variants.map((v) => {
                const active = selectedVariantId === v._id;
                return (
                  <Pressable
                    key={v._id}
                    onPress={() => setSelectedVariantId(v._id)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.primary : colors.cardAlt,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 11 }}>
                      {v.color}/{v.size} ({v.stock})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              keyboardType="numeric"
              value={orderQty}
              onChangeText={setOrderQty}
              placeholder="Qty"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              keyboardType="numeric"
              value={sellingPrice}
              onChangeText={setSellingPrice}
              placeholder="Selling ₹"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
            <TextInput
              keyboardType="numeric"
              value={expectedSettlement}
              onChangeText={setExpectedSettlement}
              placeholder="Payout ₹"
              placeholderTextColor={colors.muted}
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            />
          </View>
          <Pressable
            onPress={handleCreateOrder}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.primaryBtnText}>Create Order</Text>
          </Pressable>
        </View>
      </NativeSheetModal>

      {/* Bulk CSV Import Modal */}
      <NativeSheetModal
        visible={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title={t.bulkImport}
        subtitle="Format: orderNumber,sku,qty,sellingPrice,expectedSettlement"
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
            numberOfLines={5}
            value={bulkCsv}
            onChangeText={setBulkCsv}
            style={[styles.textArea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardAlt }]}
          />
          <Pressable
            onPress={handleBulkImport}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.primaryBtnText}>Import Orders</Text>
          </Pressable>
        </View>
      </NativeSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 30, gap: 10 },
  actionRow: { flexDirection: 'row', gap: 8 },
  primaryChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  primaryChipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  outlineChip: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  bulkBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  miniBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  swipeAction: {
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 16,
    marginVertical: 2,
  },
  swipeText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  platBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  cardFinRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  slipBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  selectItem: { padding: 10, borderRadius: 10, borderWidth: 1 },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  textArea: {
    minHeight: 100,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
