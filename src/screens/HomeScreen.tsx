import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  ArrowLeftRight,
  Download,
  FileSpreadsheet,
  Layers,
  PackageCheck,
  QrCode,
  RotateCcw,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import { apiRequest, downloadAndShareFile } from '../api/client';
import { NativeSheetModal } from '../components/NativeSheetModal';
import { useApp } from '../context/AppContext';
import { getPlatformAccent } from '../theme/colors';
import type { DashboardOverview, GstSummary } from '../types/api';
import { currentMonthKey, formatINR, formatMonthLabel } from '../utils/format';

interface Props {
  onOpenScanner: () => void;
  onOpenDispatch: () => void;
  onOpenReturn: () => void;
}

const PERIODS = [
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
  { key: 'all', label: 'All' },
] as const;

export function HomeScreen({ onOpenScanner, onOpenDispatch, onOpenReturn }: Props) {
  const {
    colors,
    workspaceUser,
    canEditWorkspace,
    sharedWorkspaces,
    activeWorkspaceId,
    switchWorkspace,
    showToast,
    refreshSignal,
    t,
  } = useApp();

  const [period, setPeriod] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [gstVisible, setGstVisible] = useState(false);
  const [gstLoading, setGstLoading] = useState(false);
  const [gstMonth, setGstMonth] = useState(currentMonthKey());
  const [gstData, setGstData] = useState<GstSummary | null>(null);

  const [shopVisible, setShopVisible] = useState(false);

  const loadOverview = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest<DashboardOverview>(
          `/api/dashboard/overview?period=${period}`
        );
        setOverview(res);
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [period, showToast]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview, activeWorkspaceId, refreshSignal]);

  const loadGst = useCallback(
    async (month: string) => {
      setGstLoading(true);
      try {
        const data = await apiRequest<GstSummary>(`/api/dashboard/gst-summary?month=${month}`);
        setGstData(data);
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setGstLoading(false);
      }
    },
    [showToast]
  );

  const handleOpenGst = () => {
    setGstVisible(true);
    loadGst(gstMonth);
  };

  const handleExportCsv = async (type: 'orders' | 'products' | 'expenses' | 'settlements') => {
    try {
      await downloadAndShareFile(`/api/dashboard/export/${type}`, `neststyle-${type}.csv`);
      showToast(`${type.toUpperCase()} CSV ready`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const m = overview?.metrics;
  const totalDisp = m?.totalDispatchedUnits || 0;
  const deliveryRate = totalDisp > 0 ? Math.round(((m?.totalDeliveredUnits || 0) / totalDisp) * 100) : 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadOverview(true);
          }}
          tintColor={colors.primary}
        />
      }
    >
      {/* Hero Banner */}
      <View style={[styles.hero, { backgroundColor: colors.primary }]}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroBrand}>
              {workspaceUser?.brandName || 'NESTSTYLE SELLER'}
            </Text>
            <Text style={styles.heroTitle} numberOfLines={1}>
              {workspaceUser?.businessName || workspaceUser?.name || 'My Shop'}
            </Text>
          </View>
          <View style={styles.heroActions}>
            {sharedWorkspaces.length > 0 && (
              <Pressable onPress={() => setShopVisible(true)} style={styles.heroChip}>
                <ArrowLeftRight size={14} color="#FFFFFF" />
                <Text style={styles.heroChipText}>{t.switchShop}</Text>
              </Pressable>
            )}
            <Pressable onPress={onOpenScanner} style={styles.heroChip}>
              <QrCode size={15} color="#FFFFFF" />
              <Text style={styles.heroChipText}>Scan</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.heroStats}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroStatLabel}>{t.netProfit}</Text>
            <Text style={styles.heroBigNum}>{formatINR(m?.trueNetProfit)}</Text>
            <Text style={styles.heroSub}>
              {m?.totalDispatchedUnits ?? 0} dispatched · {m?.totalDeliveredUnits ?? 0} delivered ·{' '}
              {deliveryRate}% rate
            </Text>
          </View>
        </View>
      </View>

      {/* Period Filter */}
      <View style={[styles.periodBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {PERIODS.map((p) => {
          const active = period === p.key;
          return (
            <Pressable
              key={p.key}
              onPress={() => setPeriod(p.key)}
              style={[
                styles.periodBtn,
                active && { backgroundColor: colors.primary },
              ]}
            >
              <Text
                style={{
                  color: active ? '#FFFFFF' : colors.muted,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading && !overview ? (
        <ActivityIndicator color={colors.primary} style={{ marginVertical: 24 }} />
      ) : (
        <>
          {/* 4 KPI Cards (2x2) */}
          <View style={styles.kpiGrid}>
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.kpiHead}>
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>{t.netProfit}</Text>
                <TrendingUp size={15} color={colors.primary} />
              </View>
              <Text
                style={[
                  styles.kpiVal,
                  { color: (m?.trueNetProfit || 0) >= 0 ? colors.success : colors.danger },
                ]}
              >
                {formatINR(m?.trueNetProfit)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                Overheads {formatINR(m?.operatingOverheads)}
              </Text>
            </View>

            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.kpiHead}>
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>{t.bankReceived}</Text>
                <Wallet size={15} color={colors.success} />
              </View>
              <Text style={[styles.kpiVal, { color: colors.text }]}>
                {formatINR(m?.totalBankReceived)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                Sales {formatINR(m?.totalRevenue)}
              </Text>
            </View>

            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.kpiHead}>
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>{t.pendingPayout}</Text>
                <FileSpreadsheet size={15} color={colors.warning} />
              </View>
              <Text style={[styles.kpiVal, { color: colors.warning }]}>
                {formatINR(m?.pendingReceivable)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                {m?.unsettledDeliveredCount ?? 0} unsettled
              </Text>
            </View>

            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.kpiHead}>
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>{t.inventoryValue}</Text>
                <Layers size={15} color={colors.info} />
              </View>
              <Text style={[styles.kpiVal, { color: colors.text }]}>
                {formatINR(m?.totalInventoryValue)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                {m?.garmentStockUnits ?? 0} pcs + pack
              </Text>
            </View>
          </View>

          {/* Operational Summary */}
          <View style={[styles.opsStrip, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.opsCell}>
              <Text style={[styles.opsNum, { color: colors.text }]}>{m?.totalDispatchedUnits ?? 0}</Text>
              <Text style={[styles.opsLabel, { color: colors.muted }]}>{t.dispatchedUnits}</Text>
            </View>
            <View style={styles.opsCell}>
              <Text style={[styles.opsNum, { color: colors.success }]}>{m?.totalDeliveredUnits ?? 0}</Text>
              <Text style={[styles.opsLabel, { color: colors.muted }]}>{t.deliveredUnits}</Text>
            </View>
            <View style={styles.opsCell}>
              <Text style={[styles.opsNum, { color: colors.danger }]}>{m?.totalReturnedUnits ?? 0}</Text>
              <Text style={[styles.opsLabel, { color: colors.muted }]}>{t.returnedUnits}</Text>
            </View>
            <View style={styles.opsCell}>
              <Text style={[styles.opsNum, { color: colors.warning }]}>{m?.returnQcHoldQty ?? 0}</Text>
              <Text style={[styles.opsLabel, { color: colors.muted }]}>{t.returnQcHold}</Text>
            </View>
          </View>

          {/* Quick Actions */}
          <View style={styles.quickRow}>
            {canEditWorkspace && (
              <>
                <Pressable
                  onPress={onOpenDispatch}
                  style={[styles.quickBtn, { backgroundColor: colors.primary }]}
                >
                  <PackageCheck size={16} color="#FFFFFF" />
                  <Text style={styles.quickBtnPrimaryText}>{t.quickDispatch}</Text>
                </Pressable>
                <Pressable
                  onPress={onOpenReturn}
                  style={[styles.quickBtn, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}
                >
                  <RotateCcw size={16} color={colors.warning} />
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                    {t.quickReturn}
                  </Text>
                </Pressable>
              </>
            )}
            <Pressable
              onPress={handleOpenGst}
              style={[styles.quickBtn, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}
            >
              <FileSpreadsheet size={16} color={colors.success} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                {t.gstSummary}
              </Text>
            </Pressable>
          </View>

          {/* Platform Scorecard */}
          <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t.platformScorecard}</Text>
            {(overview?.platformPerformance || []).length === 0 ? (
              <Text style={{ color: colors.muted, fontSize: 12 }}>{t.noData}</Text>
            ) : (
              overview?.platformPerformance.map((p) => {
                const accent = getPlatformAccent(p.platform);
                return (
                  <View key={p.platform} style={[styles.listRow, { borderTopColor: colors.border }]}>
                    <View style={[styles.platformTag, { backgroundColor: accent.bg }]}>
                      <Text style={{ color: accent.fg, fontSize: 11, fontWeight: '800' }}>
                        {p.platform.slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
                        {p.platform}
                      </Text>
                      <Text style={{ color: colors.muted, fontSize: 11 }}>
                        {p.dispatchedUnits} disp · {p.returnRatePct.toFixed(1)}% ret · Bank{' '}
                        {formatINR(p.bankReceived)}
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: p.netProfit >= 0 ? colors.success : colors.danger,
                        fontWeight: '700',
                        fontSize: 13,
                      }}
                    >
                      {formatINR(p.netProfit)}
                    </Text>
                  </View>
                );
              })
            )}
          </View>

          {/* Top Garments */}
          <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t.topProducts}</Text>
            {(overview?.productPerformance || []).slice(0, 5).map((prod) => (
              <View key={prod.productId} style={[styles.listRow, { borderTopColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                    {prod.title}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 11 }}>
                    {prod.dispatchedUnits} pcs · {prod.returnRatePct.toFixed(1)}% ret · Rev{' '}
                    {formatINR(prod.totalRevenue)}
                  </Text>
                </View>
                <Text
                  style={{
                    color: prod.estimatedProfit >= 0 ? colors.success : colors.danger,
                    fontWeight: '700',
                    fontSize: 13,
                  }}
                >
                  {formatINR(prod.estimatedProfit)}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}

      {/* GST & Tax Summary Modal */}
      <NativeSheetModal
        visible={gstVisible}
        onClose={() => setGstVisible(false)}
        title={t.gstSummary}
        subtitle={`GSTIN: ${gstData?.gstNumber || workspaceUser?.gstNumber || 'Not Configured'}`}
      >
        {gstData?.availableMonths && gstData.availableMonths.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {gstData.availableMonths.map((mo) => {
                const active = gstMonth === mo;
                return (
                  <Pressable
                    key={mo}
                    onPress={() => {
                      setGstMonth(mo);
                      loadGst(mo);
                    }}
                    style={[
                      styles.monthChip,
                      {
                        backgroundColor: active ? colors.primary : colors.cardAlt,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '600' }}>
                      {formatMonthLabel(mo)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        )}

        {gstLoading || !gstData ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: 20 }} />
        ) : (
          <View style={{ gap: 12 }}>
            <View style={styles.kpiGrid}>
              <View style={[styles.kpiCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>Taxable Sales</Text>
                <Text style={[styles.kpiVal, { color: colors.text }]}>
                  {formatINR(gstData.summary.taxableSales)}
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>Output GST</Text>
                <Text style={[styles.kpiVal, { color: colors.text }]}>
                  {formatINR(gstData.summary.outputGst)}
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.successSoft, borderColor: colors.border }]}>
                <Text style={[styles.kpiLabel, { color: colors.success }]}>Input GST (ITC)</Text>
                <Text style={[styles.kpiVal, { color: colors.success }]}>
                  {formatINR(gstData.summary.inputGstItc)}
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}>
                <Text style={[styles.kpiLabel, { color: colors.primary }]}>Net GST Payable</Text>
                <Text style={[styles.kpiVal, { color: colors.primary }]}>
                  {formatINR(gstData.summary.netGstPayable)}
                </Text>
              </View>
            </View>

            {gstData.hsnBreakdown.map((h) => (
              <View
                key={`${h.hsnCode}-${h.gstPct}`}
                style={[styles.hsnRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                  HSN {h.hsnCode} ({h.gstPct}%) · {h.units} pcs
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
                  CGST {formatINR(h.cgst)} + SGST {formatINR(h.sgst)}
                </Text>
              </View>
            ))}

            <Text style={[styles.sectionTitle, { color: colors.text, fontSize: 13 }]}>
              Share CSV Reports
            </Text>
            <View style={styles.kpiGrid}>
              {(['orders', 'products', 'expenses', 'settlements'] as const).map((csvType) => (
                <Pressable
                  key={csvType}
                  onPress={() => handleExportCsv(csvType)}
                  style={[styles.csvBtn, { borderColor: colors.border, backgroundColor: colors.cardAlt }]}
                >
                  <Download size={14} color={colors.primary} />
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600', textTransform: 'capitalize' }}>
                    {csvType} CSV
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </NativeSheetModal>

      {/* Switch Shop Modal */}
      <NativeSheetModal
        visible={shopVisible}
        onClose={() => setShopVisible(false)}
        title={t.switchShop}
        subtitle="Switch between your primary shop and partner workspaces"
      >
        <Pressable
          onPress={() => {
            switchWorkspace(null);
            setShopVisible(false);
          }}
          style={[
            styles.shopRow,
            {
              backgroundColor: !activeWorkspaceId ? colors.primarySoft : colors.cardAlt,
              borderColor: !activeWorkspaceId ? colors.primary : colors.border,
            },
          ]}
        >
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>My Primary Shop</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>Owner</Text>
        </Pressable>
        {sharedWorkspaces.map((ws) => {
          const active = activeWorkspaceId === ws.ownerId;
          return (
            <Pressable
              key={ws.ownerId}
              onPress={() => {
                switchWorkspace(ws.ownerId);
                setShopVisible(false);
              }}
              style={[
                styles.shopRow,
                {
                  backgroundColor: active ? colors.primarySoft : colors.cardAlt,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
                {ws.businessName || ws.ownerName || ws.email}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>Role: {ws.role}</Text>
            </Pressable>
          );
        })}
      </NativeSheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 30, gap: 12 },
  hero: {
    borderRadius: 22,
    padding: 16,
    gap: 14,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  heroBrand: { color: '#C7D2FE', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  heroTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginTop: 2 },
  heroActions: { flexDirection: 'row', gap: 6 },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  heroChipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  heroStats: { flexDirection: 'row', alignItems: 'center' },
  heroStatLabel: { color: '#E0E7FF', fontSize: 11, fontWeight: '600' },
  heroBigNum: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', marginTop: 2 },
  heroSub: { color: '#E0E7FF', fontSize: 11, marginTop: 4 },
  periodBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  periodBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.4%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 4,
  },
  kpiHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kpiLabel: { fontSize: 11, fontWeight: '600' },
  kpiVal: { fontSize: 19, fontWeight: '800', marginTop: 2 },
  kpiSub: { fontSize: 11 },
  opsStrip: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
  },
  opsCell: { flex: 1, alignItems: 'center', gap: 2 },
  opsNum: { fontSize: 18, fontWeight: '800' },
  opsLabel: { fontSize: 10, fontWeight: '600' },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 13,
    minHeight: 42,
    borderRadius: 12,
  },
  quickBtnPrimaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  sectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  platformTag: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  hsnRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  csvBtn: {
    width: '48.4%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
  },
  shopRow: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
