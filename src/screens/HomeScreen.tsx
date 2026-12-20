import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  IndianRupee,
  Layers,
  Package,
  Plus,
  ShoppingBag,
  Sparkles,
  TrendingUp,
} from 'lucide-react-native';
import { apiRequest, downloadAndShareFile } from '../api/client';
import { MeeshoStrategyModal, type MeeshoCalcSnapshot } from '../components/MeeshoStrategyModal';
import { useApp } from '../context/AppContext';
import { getPlatformAccent } from '../theme/colors';
import type { DashboardOverview, Product } from '../types/api';
import { formatINR } from '../utils/format';

interface Props {
  onOpenDispatch: () => void;
  onNavigateInventory: (opts?: { openAddLot?: boolean }) => void;
  onNavigateOrders: () => void;
  onNavigateReturns: () => void;
  onNavigateFinance: (opts?: { tab?: 'settlements' | 'gst' }) => void;
}

const PERIODS = [
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
  { key: 'all', label: 'All' },
] as const;

const MEESHO_SLABS = {
  '0-250g': { tight: 48, loose: 65, rto: 0, dto: 135 },
  '250-500g': { tight: 61, loose: 79, rto: 0, dto: 155 },
  '500g-1kg': { tight: 86, loose: 105, rto: 0, dto: 185 },
} as const;

export function HomeScreen({
  onOpenDispatch,
  onNavigateInventory,
  onNavigateOrders,
  onNavigateReturns,
  onNavigateFinance,
}: Props) {
  const {
    colors,
    canEditWorkspace,
    dashboardViewMode,
    setDashboardViewMode,
    activeWorkspaceId,
    refreshSignal,
    showToast,
    t,
  } = useApp();

  const [period, setPeriod] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(true);

  // Listing Price & Margin Calculator state
  const [calcPlatform, setCalcPlatform] = useState<'Meesho' | 'Flipkart' | 'Amazon'>('Meesho');
  const [calcVariantKey, setCalcVariantKey] = useState<string>('custom');
  const [baseCostInput, setBaseCostInput] = useState('160');
  const [extraTagInput, setExtraTagInput] = useState('6');
  const [packCostInput, setPackCostInput] = useState('8');
  const [targetMarginInput, setTargetMarginInput] = useState('20');
  const [gstPctInput, setGstPctInput] = useState('5');
  const [rtoPctInput, setRtoPctInput] = useState('12');
  const [dtoPctInput, setDtoPctInput] = useState('8');

  // Meesho-specific vs Flipkart/Amazon fees
  const [shipDeducted, setShipDeducted] = useState(false);
  const [weightSlab, setWeightSlab] = useState<'0-250g' | '250-500g' | '500g-1kg'>('0-250g');
  const [imageMode, setImageMode] = useState<'tight' | 'loose'>('tight');
  const [commissionPctInput, setCommissionPctInput] = useState('0');
  const [closingFeeInput, setClosingFeeInput] = useState('0');
  const [fixedShipFeeInput, setFixedShipFeeInput] = useState('65');
  const [reverseReturnFeeInput, setReverseReturnFeeInput] = useState('135');

  const [strategyOpen, setStrategyOpen] = useState(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [ov, pRes] = await Promise.all([
          apiRequest<DashboardOverview>(`/api/dashboard/overview?period=${period}`),
          apiRequest<{ products: Product[] }>('/api/products').catch(() => ({ products: [] })),
        ]);
        setOverview(ov);
        setProducts(pRes.products || []);
        if (ov.calculatorDefaults) {
          if (ov.calculatorDefaults.packagingCostPerOrder !== undefined) {
            setPackCostInput(String(ov.calculatorDefaults.packagingCostPerOrder));
          }
          if (ov.calculatorDefaults.targetMarginPct !== undefined) {
            setTargetMarginInput(String(ov.calculatorDefaults.targetMarginPct));
          }
        }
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
    loadData();
  }, [loadData, activeWorkspaceId, refreshSignal]);

  const selectCalcPlatform = (plat: 'Meesho' | 'Flipkart' | 'Amazon') => {
    setCalcPlatform(plat);
    if (plat === 'Meesho') {
      setCommissionPctInput('0');
      setClosingFeeInput('0');
      setShipDeducted(false);
      setReverseReturnFeeInput(String(MEESHO_SLABS[weightSlab].dto));
    } else if (plat === 'Flipkart') {
      setCommissionPctInput('0');
      setClosingFeeInput('18');
      setShipDeducted(true);
      setFixedShipFeeInput('65');
      setReverseReturnFeeInput('120');
    } else {
      setCommissionPctInput('15');
      setClosingFeeInput('20');
      setShipDeducted(true);
      setFixedShipFeeInput('65');
      setReverseReturnFeeInput('140');
    }
  };

  const selectVariantPreset = (key: string) => {
    setCalcVariantKey(key);
    if (key === 'custom') return;
    const [pid, vid] = key.split(':');
    const prod = products.find((p) => p._id === pid);
    const v = prod?.variants.find((item) => item._id === vid);
    if (prod && v) {
      setBaseCostInput(String(v.costPrice || 0));
      setExtraTagInput(String(prod.extraTagPackingCost || 0));
      setGstPctInput(String(prod.gstPct ?? 5));
    }
  };

  const calcResult = useMemo(() => {
    const baseCost = Math.max(0, Number(baseCostInput) || 0);
    const extraTagCost = Math.max(0, Number(extraTagInput) || 0);
    const packCost = Math.max(0, Number(packCostInput) || 0);
    const targetMarginPct = Math.min(70, Math.max(0, Number(targetMarginInput) || 0));
    const gstPct = Math.max(0, Number(gstPctInput) || 0);
    const rtoPct = Math.min(80, Math.max(0, Number(rtoPctInput) || 0));
    const dtoPct = Math.min(80, Math.max(0, Number(dtoPctInput) || 0));

    const slab = MEESHO_SLABS[weightSlab];
    const meeshoShip = shipDeducted ? slab[imageMode] : 0;
    const fixedShipFee =
      calcPlatform === 'Meesho'
        ? meeshoShip
        : shipDeducted
        ? Math.max(0, Number(fixedShipFeeInput) || 0)
        : 0;

    const commissionPct = Math.max(0, Number(commissionPctInput) || 0);
    const closingFee = Math.max(0, Number(closingFeeInput) || 0);
    const reverseReturnFee =
      calcPlatform === 'Meesho'
        ? slab.dto
        : Math.max(0, Number(reverseReturnFeeInput) || 0);

    const feeGst = 1.18;
    const deliveredShare = Math.max(0.1, 1 - (rtoPct + dtoPct) / 100);
    const rtoLossEach = packCost;
    const dtoLossEach = fixedShipFee + reverseReturnFee + packCost * 0.5;
    const avgReturnLoss =
      ((rtoPct / 100) * rtoLossEach + (dtoPct / 100) * dtoLossEach) / deliveredShare;

    const gstShare = gstPct / (100 + gstPct);
    const feeShare = (commissionPct / 100) * feeGst;
    const fixedFees = (fixedShipFee + closingFee) * feeGst;
    const unitDirectCost = baseCost + extraTagCost + packCost + avgReturnLoss;

    const denom = Math.max(0.1, 1 - feeShare - gstShare - targetMarginPct / 100);
    const recommendedPrice = Math.ceil((unitDirectCost + fixedFees) / denom);
    const gstOut = recommendedPrice * gstShare;
    const netPayout = recommendedPrice - recommendedPrice * feeShare - fixedFees;
    const netProfit = netPayout - (unitDirectCost + gstOut);
    const breakEvenPrice = Math.ceil(
      (unitDirectCost + fixedFees) / Math.max(0.1, 1 - feeShare - gstShare)
    );

    return {
      baseCost,
      extraTagCost,
      packCost,
      gstPct,
      rtoPct,
      dtoPct,
      reverseReturnFee,
      meeshoShipFee: slab[imageMode],
      recommendedPrice,
      breakEvenPrice,
      netPayout: Math.round(netPayout),
      netProfit: Math.round(netProfit),
      netMarginPct: recommendedPrice > 0 ? Number(((netProfit / recommendedPrice) * 100).toFixed(1)) : 0,
      avgReturnLoss: Math.round(avgReturnLoss),
    };
  }, [
    baseCostInput,
    extraTagInput,
    packCostInput,
    targetMarginInput,
    gstPctInput,
    rtoPctInput,
    dtoPctInput,
    calcPlatform,
    weightSlab,
    imageMode,
    shipDeducted,
    fixedShipFeeInput,
    commissionPctInput,
    closingFeeInput,
    reverseReturnFeeInput,
  ]);

  const handleExport = async (
    type: 'orders' | 'inventory' | 'packaging' | 'expenses' | 'settlements'
  ) => {
    try {
      await downloadAndShareFile(`/api/dashboard/export/${type}`, `neststyle-${type}.csv`);
      showToast(`${type.toUpperCase()} CSV exported`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const m = overview?.metrics;
  const alerts = overview?.alerts;
  const checklist = overview?.setupChecklist;
  const checklistDone = [
    checklist?.hasPackaging,
    checklist?.hasProducts,
    checklist?.hasOrders,
    checklist?.hasSettlements,
  ].filter(Boolean).length;

  const winners = (overview?.productPerformance || [])
    .filter((p) => p.estimatedProfit > 0)
    .sort((a, b) => b.estimatedProfit - a.estimatedProfit)
    .slice(0, 4);

  const highRto = (overview?.productPerformance || [])
    .filter((p) => p.returnRatePct >= 20 && p.dispatchedUnits > 0)
    .sort((a, b) => b.returnRatePct - a.returnRatePct)
    .slice(0, 4);

  const trend = (overview?.trendSeries || []).slice(-14);
  const maxTrendVal = Math.max(
    1,
    ...trend.map((d) => Math.abs(d.profit ?? d.netProfit ?? d.bankReceived ?? d.dispatchedUnits ?? 0))
  );

  const strategySnap: MeeshoCalcSnapshot = {
    baseCost: calcResult.baseCost,
    packCost: calcResult.packCost,
    extraTagCost: calcResult.extraTagCost,
    recommendedPrice: calcResult.recommendedPrice,
    netProfit: calcResult.netProfit,
    netMarginPct: calcResult.netMarginPct,
    rtoPct: calcResult.rtoPct,
    dtoPct: calcResult.dtoPct,
    gstPct: calcResult.gstPct,
    reverseReturnFee: calcResult.reverseReturnFee,
    meeshoShipFee: calcResult.meeshoShipFee,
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
            loadData(true);
          }}
          tintColor={colors.primary}
        />
      }
    >
      {/* Mode + Period Header */}
      <View style={styles.controlsRow}>
        <View style={[styles.modeSwitch, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {(['simple', 'detailed'] as const).map((mode) => {
            const active = dashboardViewMode === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => setDashboardViewMode(mode)}
                style={[
                  styles.modeBtn,
                  active && { backgroundColor: colors.primary },
                ]}
              >
                <Text
                  style={{
                    color: active ? '#FFFFFF' : colors.muted,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  {mode === 'simple' ? t.simpleView : t.detailedView}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.periodRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {PERIODS.map((p) => {
            const active = period === p.key;
            return (
              <Pressable
                key={p.key}
                onPress={() => setPeriod(p.key)}
                style={[
                  styles.periodBtn,
                  active && { backgroundColor: colors.primarySoft },
                ]}
              >
                <Text
                  style={{
                    color: active ? colors.primary : colors.muted,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Quick Actions Bar */}
      {canEditWorkspace && (
        <View style={styles.quickRow}>
          <Pressable
            onPress={onOpenDispatch}
            style={[styles.quickBtn, { backgroundColor: colors.primary }]}
          >
            <Plus size={15} color="#FFFFFF" />
            <Text style={styles.quickBtnText}>{t.logOrders}</Text>
          </Pressable>
          <Pressable
            onPress={() => onNavigateInventory({ openAddLot: true })}
            style={[styles.quickBtn, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}
          >
            <Layers size={15} color={colors.primary} />
            <Text style={[styles.quickBtnTextDark, { color: colors.text }]}>{t.addLot}</Text>
          </Pressable>
          {dashboardViewMode === 'detailed' && (
            <Pressable
              onPress={() => onNavigateFinance({ tab: 'settlements' })}
              style={[styles.quickBtn, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}
            >
              <IndianRupee size={15} color={colors.success} />
              <Text style={[styles.quickBtnTextDark, { color: colors.text }]}>{t.recordPayout}</Text>
            </Pressable>
          )}
        </View>
      )}

      {loading && !overview ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
      ) : (
        <>
          {/* 4-Step Setup Checklist Card */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Pressable
              onPress={() => setChecklistOpen((o) => !o)}
              style={styles.cardHeader}
            >
              <View>
                <Text style={[styles.cardTitle, { color: colors.text }]}>{t.setupChecklist}</Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  {checklistDone}/4 completed for accurate live P&L
                </Text>
              </View>
              {checklistOpen ? (
                <ChevronUp size={18} color={colors.muted} />
              ) : (
                <ChevronDown size={18} color={colors.muted} />
              )}
            </Pressable>

            {checklistOpen && (
              <View style={{ gap: 6, marginTop: 6 }}>
                {[
                  {
                    done: Boolean(checklist?.hasPackaging),
                    label: '1. Packaging & Recipes',
                    onPress: () => onNavigateInventory(),
                  },
                  {
                    done: Boolean(checklist?.hasProducts),
                    label: '2. First Product Design',
                    onPress: () => onNavigateInventory({ openAddLot: true }),
                  },
                  {
                    done: Boolean(checklist?.hasOrders),
                    label: '3. Daily Dispatch',
                    onPress: onNavigateOrders,
                  },
                  {
                    done: Boolean(checklist?.hasSettlements),
                    label: '4. Record Bank Payout',
                    onPress: () => onNavigateFinance({ tab: 'settlements' }),
                  },
                ].map((stepItem) => (
                  <Pressable
                    key={stepItem.label}
                    onPress={stepItem.onPress}
                    style={[styles.checkRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
                  >
                    {stepItem.done ? (
                      <CheckCircle2 size={16} color={colors.success} />
                    ) : (
                      <Circle size={16} color={colors.muted} />
                    )}
                    <Text
                      style={{
                        flex: 1,
                        color: colors.text,
                        fontSize: 12,
                        fontWeight: '600',
                        textDecorationLine: stepItem.done ? 'line-through' : 'none',
                      }}
                    >
                      {stepItem.label}
                    </Text>
                    <ArrowRight size={14} color={colors.muted} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* 4 Core KPI Cards */}
          <View style={styles.kpiGrid}>
            {/* Card 1: Real Net Profit */}
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>{t.realNetProfit}</Text>
              <Text
                style={[
                  styles.kpiVal,
                  { color: (m?.trueNetProfit || 0) >= 0 ? colors.success : colors.danger },
                ]}
              >
                {formatINR(m?.trueNetProfit)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                Order Profit {formatINR(m?.grossOrderProfit)} - Overheads {formatINR(m?.extraExpenses)}
              </Text>
            </View>

            {/* Card 2: Bank Received */}
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>{t.bankReceived}</Text>
              <Text style={[styles.kpiVal, { color: colors.text }]}>
                {formatINR(m?.totalBankReceived)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.warning }]}>
                Pending: {formatINR(m?.pendingReceivable)} ({m?.unsettledDeliveredCount || 0})
              </Text>
            </View>

            {/* Card 3: Inventory Value */}
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>{t.inventoryValue}</Text>
              <Text style={[styles.kpiVal, { color: colors.text }]}>
                {formatINR(m?.totalInventoryValue)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                {m?.garmentStockUnits || 0} pcs · Pkg {formatINR(m?.packagingStockValue)}
              </Text>
            </View>

            {/* Card 4: Simple vs Detailed */}
            {dashboardViewMode === 'simple' ? (
              <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>{t.ordersReturns}</Text>
                <Text style={[styles.kpiVal, { color: colors.text }]}>
                  {m?.totalDispatchedUnits || 0} pcs
                </Text>
                <Text style={[styles.kpiSub, { color: colors.muted }]}>
                  Del: {m?.totalDeliveredUnits || 0} · Ret: {m?.totalReturnedUnits || 0} · QC: {m?.returnQcHoldQty || 0}
                </Text>
              </View>
            ) : (
              <Pressable
                onPress={() => onNavigateFinance({ tab: 'gst' })}
                style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>{t.gstTaxSummary}</Text>
                <Text style={[styles.kpiVal, { color: colors.primary }]}>
                  {formatINR((m?.totalGstCollected || 0) - (m?.totalGstItc || 0))}
                </Text>
                <Text style={[styles.kpiSub, { color: colors.muted }]}>
                  Out {formatINR(m?.totalGstCollected)} · ITC {formatINR(m?.totalGstItc)} · TDS {formatINR(m?.totalTdsDeducted)}
                </Text>
              </Pressable>
            )}
          </View>

          {/* Low Stock & Action Alerts Card */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{t.lowStockAlerts}</Text>
              <AlertTriangle size={16} color={colors.warning} />
            </View>
            <View style={styles.alertRow}>
              <Pressable
                onPress={() => onNavigateInventory()}
                style={[styles.alertPill, { backgroundColor: colors.dangerSoft }]}
              >
                <Text style={{ color: colors.danger, fontWeight: '800', fontSize: 13 }}>
                  {(alerts?.lowStockProducts || 0) + (alerts?.lowStockPackaging || 0)}
                </Text>
                <Text style={{ color: colors.text, fontSize: 10, fontWeight: '600' }}>
                  Low SKU/Pkg
                </Text>
              </Pressable>
              <Pressable
                onPress={onNavigateReturns}
                style={[styles.alertPill, { backgroundColor: colors.warningSoft }]}
              >
                <Text style={{ color: colors.warning, fontWeight: '800', fontSize: 13 }}>
                  {alerts?.returnQcHoldQty ?? m?.returnQcHoldQty ?? 0}
                </Text>
                <Text style={{ color: colors.text, fontSize: 10, fontWeight: '600' }}>
                  Return QC
                </Text>
              </Pressable>
              <Pressable
                onPress={() => onNavigateFinance({ tab: 'settlements' })}
                style={[styles.alertPill, { backgroundColor: colors.infoSoft }]}
              >
                <Text style={{ color: colors.info, fontWeight: '800', fontSize: 13 }}>
                  {alerts?.unsettledDeliveredCount ?? m?.unsettledDeliveredCount ?? 0}
                </Text>
                <Text style={{ color: colors.text, fontSize: 10, fontWeight: '600' }}>
                  Unsettled
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Marketplace Summary / Platform Comparison */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>{t.marketplaceSummary}</Text>
            {(overview?.platformPerformance || []).length === 0 ? (
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                Dispatch daily orders to view Meesho, Flipkart, Amazon & Offline comparison.
              </Text>
            ) : (
              (overview?.platformPerformance || []).map((plat) => {
                const badge = getPlatformAccent(plat.platform);
                return (
                  <View
                    key={plat.platform}
                    style={[styles.platRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
                  >
                    <View style={styles.platTop}>
                      <View style={[styles.platBadge, { backgroundColor: badge.bg }]}>
                        <Text style={{ color: badge.fg, fontSize: 11, fontWeight: '800' }}>
                          {plat.platform}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: plat.netProfit >= 0 ? colors.success : colors.danger,
                          fontSize: 14,
                          fontWeight: '800',
                        }}
                      >
                        {formatINR(plat.netProfit)}
                      </Text>
                    </View>
                    <Text style={{ color: colors.muted, fontSize: 11 }}>
                      Dispatched: {plat.dispatchedUnits} · Del: {plat.deliveredUnits} · Ret: {plat.returnUnits} ({plat.returnRatePct}%)
                    </Text>
                    {dashboardViewMode === 'detailed' && (
                      <Text style={{ color: colors.muted, fontSize: 11 }}>
                        Garment Cost: {formatINR(plat.garmentCostUsed)} · Pkg: {formatINR(plat.totalPackagingCost)} · Bank: {formatINR(plat.bankReceived)}
                      </Text>
                    )}
                  </View>
                );
              })
            )}
          </View>

          {/* 14-Day Profit Trend Bar Chart */}
          {trend.length > 0 && (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>14-Day Performance</Text>
                <TrendingUp size={16} color={colors.primary} />
              </View>
              <View style={styles.chartWrap}>
                {trend.map((pt) => {
                  const val = pt.profit ?? pt.netProfit ?? pt.bankReceived ?? pt.dispatchedUnits ?? 0;
                  const h = Math.max(8, Math.round((Math.abs(val) / maxTrendVal) * 64));
                  const positive = val >= 0;
                  return (
                    <View key={pt.date} style={styles.barCol}>
                      <View
                        style={[
                          styles.bar,
                          {
                            height: h,
                            backgroundColor: positive ? colors.success : colors.danger,
                          },
                        ]}
                      />
                      <Text style={{ color: colors.muted, fontSize: 8 }}>
                        {pt.date.slice(8, 10)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Top Winning Designs vs High RTO Alert (>=20%) */}
          {(winners.length > 0 || highRto.length > 0) && (
            <View style={styles.twoCol}>
              <View style={[styles.halfCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.cardTitle, { color: colors.success, fontSize: 13 }]}>
                  {t.topWinningDesigns}
                </Text>
                {winners.length === 0 ? (
                  <Text style={{ color: colors.muted, fontSize: 11 }}>No winners yet</Text>
                ) : (
                  winners.map((w) => (
                    <View key={w.productId} style={styles.miniRow}>
                      <Text style={{ color: colors.text, fontSize: 11, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                        {w.title}
                      </Text>
                      <Text style={{ color: colors.success, fontSize: 11, fontWeight: '800' }}>
                        {formatINR(w.estimatedProfit)}
                      </Text>
                    </View>
                  ))
                )}
              </View>

              <View style={[styles.halfCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.cardTitle, { color: colors.danger, fontSize: 13 }]}>
                  {t.highRtoAlert}
                </Text>
                {highRto.length === 0 ? (
                  <Text style={{ color: colors.muted, fontSize: 11 }}>All SKUs below 20% RTO</Text>
                ) : (
                  highRto.map((r) => (
                    <View key={r.productId} style={styles.miniRow}>
                      <Text style={{ color: colors.text, fontSize: 11, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                        {r.title}
                      </Text>
                      <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '800' }}>
                        {r.returnRatePct}%
                      </Text>
                    </View>
                  ))
                )}
              </View>
            </View>
          )}

          {/* CSV Export Suite */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>CSV Reports & Tally Export</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {(['orders', 'inventory', 'packaging', 'expenses', 'settlements'] as const).map((type) => (
                <Pressable
                  key={type}
                  onPress={() => handleExport(type)}
                  style={[styles.exportChip, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
                >
                  <Download size={13} color={colors.primary} />
                  <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                    {type.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* Listing Price & Margin Calculator */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Calculator size={17} color={colors.primary} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>{t.profitCalculator}</Text>
              </View>
              {calcPlatform === 'Meesho' && (
                <Pressable
                  onPress={() => setStrategyOpen(true)}
                  style={[styles.strategyChip, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
                >
                  <Sparkles size={13} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                    Studio & Ladder
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Platform Switcher */}
            <View style={styles.chipRow}>
              {(['Meesho', 'Flipkart', 'Amazon'] as const).map((plat) => {
                const active = calcPlatform === plat;
                return (
                  <Pressable
                    key={plat}
                    onPress={() => selectCalcPlatform(plat)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.cardAlt,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '700' }}>
                      {plat}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Pick Product/Variant Preset */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <Pressable
                onPress={() => selectVariantPreset('custom')}
                style={[
                  styles.chip,
                  {
                    backgroundColor: calcVariantKey === 'custom' ? colors.primarySoft : colors.cardAlt,
                    borderColor: calcVariantKey === 'custom' ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>Custom SKU</Text>
              </Pressable>
              {products.slice(0, 8).map((prod) => {
                const v = prod.variants[0];
                if (!v) return null;
                const key = `${prod._id}:${v._id}`;
                const active = calcVariantKey === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => selectVariantPreset(key)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.cardAlt,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>
                      {prod.title} ({formatINR(v.costPrice)})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.inputGrid}>
              <View style={styles.inputCol}>
                <Text style={[styles.inpLabel, { color: colors.muted }]}>Garment Cost (₹)</Text>
                <TextInput
                  keyboardType="numeric"
                  value={baseCostInput}
                  onChangeText={setBaseCostInput}
                  style={[styles.inp, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={[styles.inpLabel, { color: colors.muted }]}>Tag/Press (₹)</Text>
                <TextInput
                  keyboardType="numeric"
                  value={extraTagInput}
                  onChangeText={setExtraTagInput}
                  style={[styles.inp, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={[styles.inpLabel, { color: colors.muted }]}>Packing (₹)</Text>
                <TextInput
                  keyboardType="numeric"
                  value={packCostInput}
                  onChangeText={setPackCostInput}
                  style={[styles.inp, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                />
              </View>
            </View>

            <View style={styles.inputGrid}>
              <View style={styles.inputCol}>
                <Text style={[styles.inpLabel, { color: colors.muted }]}>Target Margin %</Text>
                <TextInput
                  keyboardType="numeric"
                  value={targetMarginInput}
                  onChangeText={setTargetMarginInput}
                  style={[styles.inp, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={[styles.inpLabel, { color: colors.muted }]}>RTO %</Text>
                <TextInput
                  keyboardType="numeric"
                  value={rtoPctInput}
                  onChangeText={setRtoPctInput}
                  style={[styles.inp, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={[styles.inpLabel, { color: colors.muted }]}>DTO %</Text>
                <TextInput
                  keyboardType="numeric"
                  value={dtoPctInput}
                  onChangeText={setDtoPctInput}
                  style={[styles.inp, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                />
              </View>
            </View>

            {calcPlatform === 'Meesho' ? (
              <View style={{ gap: 8 }}>
                <View style={styles.switchRow}>
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600', flex: 1 }}>
                    Deduct Shipping from Payout? (Off = Meesho Buyer Pays)
                  </Text>
                  <Switch value={shipDeducted} onValueChange={setShipDeducted} />
                </View>

                <View style={styles.chipRow}>
                  {(['0-250g', '250-500g', '500g-1kg'] as const).map((slab) => (
                    <Pressable
                      key={slab}
                      onPress={() => setWeightSlab(slab)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: weightSlab === slab ? colors.primarySoft : colors.cardAlt,
                          borderColor: weightSlab === slab ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>{slab}</Text>
                    </Pressable>
                  ))}
                  {(['tight', 'loose'] as const).map((im) => (
                    <Pressable
                      key={im}
                      onPress={() => setImageMode(im)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: imageMode === im ? colors.primarySoft : colors.cardAlt,
                          borderColor: imageMode === im ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                        {im === 'tight' ? 'Tight Fit' : 'Loose Crop'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : (
              <View style={styles.inputGrid}>
                <View style={styles.inputCol}>
                  <Text style={[styles.inpLabel, { color: colors.muted }]}>Comm %</Text>
                  <TextInput
                    keyboardType="numeric"
                    value={commissionPctInput}
                    onChangeText={setCommissionPctInput}
                    style={[styles.inp, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                  />
                </View>
                <View style={styles.inputCol}>
                  <Text style={[styles.inpLabel, { color: colors.muted }]}>Closing (₹)</Text>
                  <TextInput
                    keyboardType="numeric"
                    value={closingFeeInput}
                    onChangeText={setClosingFeeInput}
                    style={[styles.inp, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                  />
                </View>
                <View style={styles.inputCol}>
                  <Text style={[styles.inpLabel, { color: colors.muted }]}>Ship (₹)</Text>
                  <TextInput
                    keyboardType="numeric"
                    value={fixedShipFeeInput}
                    onChangeText={setFixedShipFeeInput}
                    style={[styles.inp, { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border }]}
                  />
                </View>
              </View>
            )}

            {/* Calculator Output */}
            <View style={[styles.calcOut, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>
                  Recommended Listing Price
                </Text>
                <Text style={{ color: colors.primary, fontSize: 22, fontWeight: '800' }}>
                  {formatINR(calcResult.recommendedPrice)}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  Break-even: {formatINR(calcResult.breakEvenPrice)} · Avg Return Buffer: {formatINR(calcResult.avgReturnLoss)}/order
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: colors.muted, fontSize: 11 }}>Est. Payout</Text>
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>
                  {formatINR(calcResult.netPayout)}
                </Text>
                <Text style={{ color: colors.success, fontSize: 12, fontWeight: '800' }}>
                  Net: +{formatINR(calcResult.netProfit)} ({calcResult.netMarginPct}%)
                </Text>
              </View>
            </View>
          </View>
        </>
      )}

      <MeeshoStrategyModal
        visible={strategyOpen}
        onClose={() => setStrategyOpen(false)}
        calc={strategySnap}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 32, gap: 12 },
  controlsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  modeSwitch: { flexDirection: 'row', padding: 3, borderRadius: 12, borderWidth: 1 },
  modeBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  periodRow: { flexDirection: 'row', padding: 3, borderRadius: 12, borderWidth: 1, gap: 2 },
  periodBtn: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8 },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  quickBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  quickBtnTextDark: { fontSize: 12, fontWeight: '700' },
  card: { padding: 14, borderRadius: 18, borderWidth: 1, gap: 10 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { width: '48.5%', padding: 13, borderRadius: 16, borderWidth: 1, gap: 4 },
  kpiLabel: { fontSize: 11, fontWeight: '700' },
  kpiVal: { fontSize: 19, fontWeight: '800' },
  kpiSub: { fontSize: 10, fontWeight: '600' },
  alertRow: { flexDirection: 'row', gap: 8 },
  alertPill: { flex: 1, padding: 10, borderRadius: 12, alignItems: 'center', gap: 2 },
  platRow: { padding: 11, borderRadius: 12, borderWidth: 1, gap: 4 },
  platTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  platBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  chartWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 82,
    paddingTop: 8,
  },
  barCol: { alignItems: 'center', gap: 4, flex: 1 },
  bar: { width: 8, borderRadius: 4 },
  twoCol: { flexDirection: 'row', gap: 10 },
  halfCard: { flex: 1, padding: 12, borderRadius: 16, borderWidth: 1, gap: 8 },
  miniRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  exportChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  strategyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  inputGrid: { flexDirection: 'row', gap: 8 },
  inputCol: { flex: 1 },
  inpLabel: { fontSize: 10, fontWeight: '700', marginBottom: 4 },
  inp: { height: 40, borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, fontSize: 13, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  calcOut: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
});
