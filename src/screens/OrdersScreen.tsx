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
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  CheckSquare,
  Download,
  FileUp,
  Plus,
  Printer,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { NativeSheetModal } from '../components/NativeSheetModal';
import { useApp } from '../context/AppContext';
import { getPlatformAccent } from '../theme/colors';
import type { DashboardOverview, Order, OrderStatus } from '../types/api';
import { formatINR, formatShortDate } from '../utils/format';

interface Props {
  onOpenDailyDispatch: () => void;
  onOpenDailyReturn: () => void;
  onOpenReturnQc: () => void;
}

const PLATFORMS = ['All', 'Meesho', 'Flipkart', 'Amazon', 'Offline/Other'] as const;
const STATUS_FILTERS: Array<'All' | OrderStatus> = [
  'All',
  'Packed/Dispatched',
  'Delivered',
  'RTO (Courier Return)',
  'Customer Return',
  'Pending',
  'Cancelled',
];
const MUTABLE_STATUSES: OrderStatus[] = [
  'Packed/Dispatched',
  'Delivered',
  'RTO (Courier Return)',
  'Customer Return',
  'Pending',
  'Cancelled',
];

const SAMPLE_ORDER_CSV =
  'orderNumber,platform,orderDate,sku,quantity,sellingPrice,expectedSettlement,status\n' +
  'MSH-1001,Meesho,2026-12-01,TEE-BLK-M,1,399,340,Packed/Dispatched\n' +
  'FLK-2002,Flipkart,2026-12-01,TEE-BLK-L,2,899,710,Delivered\n';

export function OrdersScreen({ onOpenDailyDispatch, onOpenDailyReturn, onOpenReturnQc }: Props) {
  const {
    colors,
    canEditWorkspace,
    workspaceUser,
    showToast,
    refreshSignal,
    activeWorkspaceId,
    triggerGlobalRefresh,
    t,
  } = useApp();

  const [orders, setOrders] = useState<Order[]>([]);
  const [returnHoldQty, setReturnHoldQty] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Multi-select
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Return Status Modal
  const [retModalOrder, setRetModalOrder] = useState<Order | null>(null);
  const [retStatus, setRetStatus] = useState<'RTO (Courier Return)' | 'Customer Return'>(
    'RTO (Courier Return)'
  );
  const [retCondition, setRetCondition] = useState<'Pending QC' | 'Needs Wash' | 'Damaged'>(
    'Pending QC'
  );
  const [retRestock, setRetRestock] = useState(false);
  const [retPenalty, setRetPenalty] = useState('0');
  const [retNotes, setRetNotes] = useState('');

  // CSV Import Modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvPlatform, setCsvPlatform] = useState('Meesho');
  const [csvDeductStock, setCsvDeductStock] = useState(true);
  const [csvText, setCsvText] = useState(SAMPLE_ORDER_CSV);
  const [importing, setImporting] = useState(false);

  const loadOrders = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [oRes, ovRes] = await Promise.all([
          apiRequest<{ orders: Order[] }>('/api/orders'),
          apiRequest<DashboardOverview>('/api/dashboard/overview?period=30d').catch(() => null),
        ]);
        setOrders(oRes.orders || []);
        setReturnHoldQty(ovRes?.metrics?.returnQcHoldQty || 0);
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
    loadOrders();
  }, [loadOrders, activeWorkspaceId, refreshSignal]);

  const kpis = useMemo(() => {
    let activeUnits = 0;
    let inTransit = 0;
    let delivered = 0;
    let returns = 0;
    orders.forEach((o) => {
      const qty = o.items.reduce((s, it) => s + (it.quantity || 0), 0);
      if (o.status !== 'Cancelled') activeUnits += qty;
      if (o.status === 'Packed/Dispatched' || o.status === 'Dispatched' || o.status === 'In Transit') {
        inTransit += qty;
      } else if (o.status === 'Delivered') {
        delivered += qty;
      } else if (
        o.status === 'RTO (Courier Return)' ||
        o.status === 'Customer Return' ||
        o.status === 'RTO'
      ) {
        returns += qty;
      }
    });
    return { activeUnits, inTransit, delivered, returns };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (platformFilter !== 'All') {
        const p = o.platform.toLowerCase();
        const want = platformFilter === 'Offline/Other' ? 'offline' : platformFilter.toLowerCase();
        if (!p.includes(want)) return false;
      }
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (fromDate.trim() && o.orderDate.slice(0, 10) < fromDate.trim()) return false;
      if (toDate.trim() && o.orderDate.slice(0, 10) > toDate.trim()) return false;
      if (q) {
        const hit =
          o.orderNumber.toLowerCase().includes(q) ||
          o.items.some(
            (it) => it.sku.toLowerCase().includes(q) || it.productTitle.toLowerCase().includes(q)
          );
        if (!hit) return false;
      }
      return true;
    });
  }, [orders, platformFilter, statusFilter, fromDate, toDate, searchQuery]);

  const handleQuickStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      showToast(`Order marked ${status}`, 'success');
      await loadOrders(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleConfirmReturnStatus = async () => {
    if (!retModalOrder) return;
    try {
      await apiRequest(`/api/orders/${retModalOrder._id}/status`, {
        method: 'PATCH',
        body: {
          status: retStatus,
          initialCondition: retCondition,
          restockGarment: retRestock,
          returnPenaltyFee: Math.max(0, Number(retPenalty) || 0),
          notes: retNotes.trim(),
        },
      });
      showToast(`Marked ${retStatus}`, 'success');
      setRetModalOrder(null);
      await loadOrders(true);
      triggerGlobalRefresh();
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
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDeleteOrder = (order: Order) => {
    Alert.alert('Delete Order?', `Delete #${order.orderNumber}?`, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/orders/${order._id}`, { method: 'DELETE' });
            showToast('Order deleted', 'success');
            await loadOrders(true);
            triggerGlobalRefresh();
          } catch (err) {
            showToast((err as Error).message, 'error');
          }
        },
      },
    ]);
  };

  const handlePrintSlip = async (order: Order) => {
    const html = `
      <html><body style="font-family:sans-serif;padding:20px;color:#0F172A;">
        <h2 style="margin:0;">${workspaceUser?.businessName || 'NestStyle Seller'}</h2>
        <p style="margin:4px 0;color:#475569;">Brand: ${workspaceUser?.brandName || '-'} | GSTIN: ${workspaceUser?.gstNumber || 'N/A'}</p>
        <hr/>
        <p><b>Order #:</b> ${order.orderNumber} &nbsp; <b>Platform:</b> ${order.platform} &nbsp; <b>Date:</b> ${formatShortDate(order.orderDate)}</p>
        <p><b>Status:</b> ${order.status}</p>
        <table style="width:100%;border-collapse:collapse;margin-top:12px;">
          <thead><tr style="background:#F1F5F9;text-align:left;">
            <th style="padding:8px;border:1px solid #CBD5E1;">SKU</th>
            <th style="padding:8px;border:1px solid #CBD5E1;">Garment</th>
            <th style="padding:8px;border:1px solid #CBD5E1;">Qty</th>
          </tr></thead>
          <tbody>
            ${order.items
              .map(
                (it) =>
                  `<tr>
                    <td style="padding:8px;border:1px solid #CBD5E1;">${it.sku}</td>
                    <td style="padding:8px;border:1px solid #CBD5E1;">${it.productTitle} (${it.color}/${it.size})</td>
                    <td style="padding:8px;border:1px solid #CBD5E1;">${it.quantity}</td>
                  </tr>`
              )
              .join('')}
          </tbody>
        </table>
        <p style="margin-top:14px;"><b>Selling Price:</b> ${formatINR(order.financials?.sellingPrice)} | <b>GST:</b> ${formatINR(order.financials?.gstAmount)} | <b>Est. Payout:</b> ${formatINR(order.financials?.expectedSettlement)}</p>
      </body></html>
    `;
    try {
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handlePickCsv = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets[0]?.uri) return;
      const content = await FileSystem.readAsStringAsync(res.assets[0].uri);
      setCsvText(content);
      showToast('CSV file loaded', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleShareSampleCsv = async () => {
    try {
      const base = FileSystem.cacheDirectory || FileSystem.documentDirectory;
      if (!base) return;
      const uri = `${base}neststyle-sample-orders.csv`;
      await FileSystem.writeAsStringAsync(uri, SAMPLE_ORDER_CSV);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'text/csv' });
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleBulkImport = async () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      showToast('Paste or select a valid CSV file.', 'error');
      return;
    }
    const startIdx = lines[0].toLowerCase().includes('ordernumber') ? 1 : 0;
    const rows = lines.slice(startIdx).map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      return {
        orderNumber: cols[0],
        platform: cols[1] || csvPlatform,
        orderDate: cols[2] || undefined,
        sku: cols[3],
        quantity: Number(cols[4]) || 1,
        sellingPrice: Number(cols[5]) || 0,
        expectedSettlement: Number(cols[6]) || Number(cols[5]) || 0,
        status: cols[7] || 'Packed/Dispatched',
      };
    });

    setImporting(true);
    try {
      await apiRequest('/api/orders/bulk-import', {
        method: 'POST',
        body: {
          defaultPlatform: csvPlatform,
          deductStock: csvDeductStock,
          orders: rows,
          csvText,
        },
      });
      showToast(`Imported ${rows.length} orders`, 'success');
      setCsvOpen(false);
      await loadOrders(true);
      triggerGlobalRefresh();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setImporting(false);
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
              loadOrders(true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        {/* Top Action Buttons */}
        <View style={styles.actionRow}>
          {canEditWorkspace && (
            <>
              <Pressable
                onPress={onOpenDailyDispatch}
                style={[styles.primaryBtn, { flex: 1.3, backgroundColor: colors.primary }]}
              >
                <Plus size={15} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>{t.logDailyOrders}</Text>
              </Pressable>
              <Pressable
                onPress={onOpenDailyReturn}
                style={[styles.secBtn, { backgroundColor: colors.warningSoft, borderColor: colors.warning }]}
              >
                <RotateCcw size={14} color={colors.warning} />
                <Text style={{ color: colors.warning, fontSize: 11, fontWeight: '800' }}>
                  Return
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setCsvOpen(true)}
                style={[styles.secBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <FileUp size={14} color={colors.text} />
                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>CSV</Text>
              </Pressable>
            </>
          )}
          <Pressable
            onPress={onOpenReturnQc}
            style={[styles.secBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>
              QC ({returnHoldQty})
            </Text>
          </Pressable>
        </View>

        {/* 4 KPIs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {[
            { label: 'Active Units', val: String(kpis.activeUnits), col: colors.text },
            { label: 'In Transit', val: String(kpis.inTransit), col: colors.primary },
            { label: 'Delivered', val: String(kpis.delivered), col: colors.success },
            { label: 'Returns / RTO', val: String(kpis.returns), col: colors.danger },
          ].map((k) => (
            <View
              key={k.label}
              style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>{k.label}</Text>
              <Text style={{ color: k.col, fontSize: 17, fontWeight: '800' }}>{k.val}</Text>
            </View>
          ))}
        </ScrollView>

        {/* Search + Date Filters */}
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search #Order #, SKU or Garment Title..."
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
        />
        <View style={styles.rowTwo}>
          <TextInput
            value={fromDate}
            onChangeText={setFromDate}
            placeholder="From YYYY-MM-DD"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
          />
          <TextInput
            value={toDate}
            onChangeText={setToDate}
            placeholder="To YYYY-MM-DD"
            placeholderTextColor={colors.muted}
            style={[styles.input, { flex: 1, backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
          />
        </View>

        {/* Platform & Status Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {PLATFORMS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setPlatformFilter(p)}
              style={[
                styles.chip,
                {
                  backgroundColor: platformFilter === p ? colors.primary : colors.card,
                  borderColor: platformFilter === p ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: platformFilter === p ? '#FFFFFF' : colors.text, fontSize: 11, fontWeight: '700' }}>
                {p}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {STATUS_FILTERS.map((st) => (
            <Pressable
              key={st}
              onPress={() => setStatusFilter(st)}
              style={[
                styles.chip,
                {
                  backgroundColor: statusFilter === st ? colors.primarySoft : colors.card,
                  borderColor: statusFilter === st ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: statusFilter === st ? colors.primary : colors.text, fontSize: 11, fontWeight: '600' }}>
                {st}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Multi-Select Bulk Action Bar */}
        {canEditWorkspace && selectedIds.length > 0 && (
          <View style={[styles.bulkBar, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
            <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12 }}>
              {selectedIds.length} Selected
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {MUTABLE_STATUSES.map((st) => (
                <Pressable
                  key={st}
                  onPress={() => handleBulkStatus(st)}
                  style={[styles.chip, { backgroundColor: colors.card, borderColor: colors.primary }]}
                >
                  <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '700' }}>{st}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {loading && orders.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 28 }} />
        ) : filteredOrders.length === 0 ? (
          <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 24 }}>{t.noData}</Text>
        ) : (
          filteredOrders.map((o) => {
            const selected = selectedIds.includes(o._id);
            const platBadge = getPlatformAccent(o.platform);
            const profit = o.financials?.netProfit ?? 0;
            return (
              <View
                key={o._id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={styles.orderHeader}>
                  {canEditWorkspace && (
                    <Pressable
                      onPress={() =>
                        setSelectedIds((prev) =>
                          prev.includes(o._id) ? prev.filter((id) => id !== o._id) : [...prev, o._id]
                        )
                      }
                      hitSlop={8}
                    >
                      {selected ? (
                        <CheckSquare size={18} color={colors.primary} />
                      ) : (
                        <Square size={18} color={colors.muted} />
                      )}
                    </Pressable>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>
                      #{o.orderNumber}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      {formatShortDate(o.orderDate)} · {o.settlementStatus || 'Pending'}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: platBadge.bg }]}>
                    <Text style={{ color: platBadge.fg, fontSize: 10, fontWeight: '800' }}>
                      {o.platform}
                    </Text>
                  </View>
                </View>

                {o.items.map((it, idx) => (
                  <Text key={idx} style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
                    {it.quantity}× {it.productTitle} ({it.color} / {it.size}) · {it.sku}
                  </Text>
                ))}

                <View style={styles.finRow}>
                  <Text style={{ color: colors.muted, fontSize: 11 }}>
                    Status: <Text style={{ color: colors.text, fontWeight: '700' }}>{o.status}</Text>
                  </Text>
                  <Text
                    style={{
                      color: profit >= 0 ? colors.success : colors.danger,
                      fontWeight: '800',
                      fontSize: 13,
                    }}
                  >
                    Est: {formatINR(o.financials?.expectedSettlement)} · Net: {formatINR(profit)}
                  </Text>
                </View>

                <View style={styles.rowActions}>
                  {canEditWorkspace && o.status !== 'Delivered' && (
                    <Pressable
                      onPress={() => handleQuickStatus(o._id, 'Delivered')}
                      style={[styles.miniBtn, { backgroundColor: colors.successSoft }]}
                    >
                      <Text style={{ color: colors.success, fontSize: 11, fontWeight: '700' }}>
                        Delivered
                      </Text>
                    </Pressable>
                  )}
                  {canEditWorkspace && (
                    <Pressable
                      onPress={() => {
                        setRetModalOrder(o);
                        setRetStatus('RTO (Courier Return)');
                        setRetCondition('Pending QC');
                        setRetRestock(false);
                        setRetPenalty('0');
                        setRetNotes('');
                      }}
                      style={[styles.miniBtn, { backgroundColor: colors.warningSoft }]}
                    >
                      <Text style={{ color: colors.warning, fontSize: 11, fontWeight: '700' }}>
                        Return / RTO
                      </Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => handlePrintSlip(o)}
                    style={[styles.miniBtn, { backgroundColor: colors.cardAlt }]}
                  >
                    <Printer size={12} color={colors.text} />
                    <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                      {t.printSlip}
                    </Text>
                  </Pressable>
                  {canEditWorkspace && (
                    <Pressable
                      onPress={() => handleDeleteOrder(o)}
                      style={[styles.miniBtn, { backgroundColor: colors.dangerSoft }]}
                    >
                      <Trash2 size={12} color={colors.danger} />
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* RETURN STATUS MODAL */}
      <NativeSheetModal
        visible={Boolean(retModalOrder)}
        onClose={() => setRetModalOrder(null)}
        title={`Return / RTO${retModalOrder ? `: #${retModalOrder.orderNumber}` : ''}`}
        subtitle="Route garment to Return QC or restock directly"
      >
        <View style={styles.chipRow}>
          {(['RTO (Courier Return)', 'Customer Return'] as const).map((st) => (
            <Pressable
              key={st}
              onPress={() => setRetStatus(st)}
              style={[
                styles.chip,
                {
                  backgroundColor: retStatus === st ? colors.warning : colors.cardAlt,
                  borderColor: retStatus === st ? colors.warning : colors.border,
                },
              ]}
            >
              <Text style={{ color: retStatus === st ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                {st}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.muted }]}>Initial QC Condition</Text>
        <View style={styles.chipRow}>
          {(['Pending QC', 'Needs Wash', 'Damaged'] as const).map((cond) => (
            <Pressable
              key={cond}
              onPress={() => setRetCondition(cond)}
              style={[
                styles.chip,
                {
                  backgroundColor: retCondition === cond ? colors.primary : colors.cardAlt,
                  borderColor: retCondition === cond ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: retCondition === cond ? '#FFFFFF' : colors.text, fontSize: 12 }}>
                {cond}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.switchRow}>
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', flex: 1 }}>
            Restock Garment Directly (Skip QC Hold)
          </Text>
          <Switch value={retRestock} onValueChange={setRetRestock} />
        </View>

        <TextInput
          keyboardType="numeric"
          value={retPenalty}
          onChangeText={setRetPenalty}
          placeholder="Return Penalty / Shipping Fee (₹)"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />

        <TextInput
          value={retNotes}
          onChangeText={setRetNotes}
          placeholder="Return reason / notes"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
        />

        <Pressable onPress={handleConfirmReturnStatus} style={[styles.primaryBtn, { backgroundColor: colors.warning }]}>
          <Text style={styles.primaryBtnText}>Confirm Return Status</Text>
        </Pressable>
      </NativeSheetModal>

      {/* CSV ORDER IMPORT MODAL */}
      <NativeSheetModal
        visible={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Bulk Import Orders (CSV)"
        subtitle="Upload Meesho / Flipkart / Amazon CSV or paste rows"
      >
        <View style={styles.rowTwo}>
          <Pressable
            onPress={handlePickCsv}
            style={[styles.secBtn, { flex: 1, backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
          >
            <FileUp size={15} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Pick .CSV File</Text>
          </Pressable>
          <Pressable
            onPress={handleShareSampleCsv}
            style={[styles.secBtn, { flex: 1, backgroundColor: colors.cardAlt, borderColor: colors.border }]}
          >
            <Download size={15} color={colors.text} />
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Sample CSV</Text>
          </Pressable>
        </View>

        <View style={styles.chipRow}>
          {(['Meesho', 'Flipkart', 'Amazon', 'Offline/Other'] as const).map((p) => (
            <Pressable
              key={p}
              onPress={() => setCsvPlatform(p)}
              style={[
                styles.chip,
                {
                  backgroundColor: csvPlatform === p ? colors.primary : colors.cardAlt,
                  borderColor: csvPlatform === p ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: csvPlatform === p ? '#FFFFFF' : colors.text, fontSize: 11 }}>{p}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.switchRow}>
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', flex: 1 }}>
            Deduct Garment Stock Automatically
          </Text>
          <Switch value={csvDeductStock} onValueChange={setCsvDeductStock} />
        </View>

        <TextInput
          multiline
          value={csvText}
          onChangeText={setCsvText}
          style={[
            styles.csvArea,
            { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border },
          ]}
        />

        <Pressable
          onPress={handleBulkImport}
          disabled={importing}
          style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: importing ? 0.6 : 1 }]}
        >
          <Text style={styles.primaryBtnText}>{importing ? 'Importing...' : 'Import Orders'}</Text>
        </Pressable>
      </NativeSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 32, gap: 10 },
  actionRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  primaryBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secBtn: {
    height: 44,
    paddingHorizontal: 11,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  kpiCard: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1, minWidth: 104 },
  input: { height: 42, borderRadius: 11, borderWidth: 1, paddingHorizontal: 12, fontSize: 13 },
  rowTwo: { flexDirection: 'row', gap: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  bulkBar: { padding: 10, borderRadius: 12, borderWidth: 1, gap: 6 },
  card: { padding: 13, borderRadius: 16, borderWidth: 1, gap: 8 },
  orderHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  finRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  miniBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  label: { fontSize: 12, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  csvArea: { minHeight: 130, borderRadius: 12, borderWidth: 1, padding: 10, fontSize: 11, textAlignVertical: 'top' },
});
