import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Download,
  FileText,
  Layers,
  PackageCheck,
  QrCode,
  RefreshCw,
  RotateCcw,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile } from '../api/client';
import { BottomSheet } from '../components/BottomSheet';
import { MetricRing } from '../components/MetricRing';
import { useApp } from '../context/AppContext';
import type { DashboardOverview, GstSummary } from '../types/api';
import { currentMonthKey, formatINR, formatMonthLabel } from '../utils/format';
import { getPlatformStyle } from '../utils/platformTheme';

interface HomeScreenProps {
  onOpenScanner: () => void;
  onOpenDispatchStepper: () => void;
  onOpenDailyReturn: () => void;
  refreshSignal: number;
}

const PERIODS = [
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
  { key: 'all', label: 'All' },
] as const;

export function HomeScreen({
  onOpenScanner,
  onOpenDispatchStepper,
  onOpenDailyReturn,
  refreshSignal,
}: HomeScreenProps) {
  const {
    workspaceUser,
    canEditWorkspace,
    sharedWorkspaces,
    activeWorkspaceId,
    switchWorkspace,
    setActiveTab,
    showToast,
    t,
  } = useApp();

  const [period, setPeriod] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [gstOpen, setGstOpen] = useState(false);
  const [gstMonth, setGstMonth] = useState(currentMonthKey());
  const [gstData, setGstData] = useState<GstSummary | null>(null);
  const [gstLoading, setGstLoading] = useState(false);
  const [workspaceSheetOpen, setWorkspaceSheetOpen] = useState(false);

  const loadOverview = useCallback(
    async (isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoading(true);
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
    loadOverview(false);
  }, [loadOverview, activeWorkspaceId, refreshSignal]);

  const loadGst = async (month: string) => {
    setGstLoading(true);
    try {
      const data = await apiRequest<GstSummary>(`/api/dashboard/gst-summary?month=${month}`);
      setGstData(data);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setGstLoading(false);
    }
  };

  const handleOpenGst = () => {
    setGstOpen(true);
    loadGst(gstMonth);
  };

  const handleExport = async (type: string) => {
    try {
      await downloadAuthenticatedFile(
        `/api/dashboard/export/${type}`,
        `neststyle-${type}.csv`
      );
      showToast(`Exported ${type} CSV`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const m = overview?.metrics;
  const deliveryRate =
    m && m.totalDispatchedUnits > 0
      ? (m.totalDeliveredUnits / m.totalDispatchedUnits) * 100
      : 0;
  const maxPlatformUnits = Math.max(
    1,
    ...(overview?.platformPerformance || []).map((p) => p.dispatchedUnits || 0)
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Vibrant Seller Command Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-600 text-white p-4 sm:p-5 shadow-lg shadow-indigo-600/20 animate-pop-in">
        <div
          aria-hidden="true"
          className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10 blur-2xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -left-10 -bottom-12 w-36 h-36 rounded-full bg-cyan-300/15 blur-2xl pointer-events-none"
        />

        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] sm:text-xs font-medium text-indigo-100 truncate">
              {workspaceUser?.brandName || 'Seller Workspace'}
              {workspaceUser?.gstNumber ? ` · GST ${workspaceUser.gstNumber}` : ''}
              {!canEditWorkspace ? ` · ${t.readOnlyMode}` : ''}
            </p>
            <h2 className="text-lg sm:text-2xl font-bold tracking-tight truncate mt-0.5">
              {workspaceUser?.businessName || workspaceUser?.name || 'My Shop'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {sharedWorkspaces.length > 0 && (
              <button
                type="button"
                onClick={() => setWorkspaceSheetOpen(true)}
                className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-all"
              >
                <Store className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.switchShop}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => loadOverview(true)}
              aria-label={t.refresh}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs text-white active:scale-95 transition-all"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="relative mt-4 pt-3.5 border-t border-white/15 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-indigo-100">{t.netProfit}</p>
            <p className="text-2xl sm:text-3xl font-bold font-mono-num tracking-tight mt-0.5 truncate">
              {formatINR(m?.trueNetProfit)}
            </p>
            <p className="text-[11px] text-indigo-100/90 font-mono-num mt-0.5 truncate">
              Sales {formatINR(m?.totalRevenue)} · Bank {formatINR(m?.totalBankReceived)}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 bg-white/10 rounded-2xl px-3 py-2 backdrop-blur-xs">
            <MetricRing
              valuePct={deliveryRate}
              size={46}
              strokeWidth={4.5}
              strokeColor="#6EE7B7"
              trackColor="rgba(255,255,255,0.22)"
            />
            <div className="hidden sm:block">
              <p className="text-[11px] font-semibold">Delivery Rate</p>
              <p className="text-[10px] text-indigo-100 font-mono-num">
                {m?.totalDeliveredUnits || 0}/{m?.totalDispatchedUnits || 0} pcs
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Period Segmented Filter + Quick Scanner */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-900 max-w-full overflow-x-auto no-scrollbar">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              className={`min-h-[36px] px-2.5 sm:px-3.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 active:scale-95 ${
                period === p.key
                  ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenScanner}
          className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs active:scale-95 transition-transform"
        >
          <QrCode className="w-4 h-4 shrink-0 text-indigo-400 dark:text-indigo-600" />
          <span className="sm:hidden">Scan SKU</span>
          <span className="hidden sm:inline">{t.scanSku}</span>
        </button>
      </div>

      {/* Primary KPI Grid */}
      {loading && !overview ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-white to-indigo-50/70 dark:from-[#111827] dark:to-indigo-950/25 border border-indigo-100 dark:border-indigo-900/50 min-w-0 transition-transform hover:-translate-y-0.5">
              <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
                <span className="truncate font-medium">{t.netProfit}</span>
                <span className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-3.5 h-3.5" />
                </span>
              </div>
              <p
                className={`text-base sm:text-xl font-bold font-mono-num mt-1.5 truncate ${
                  (m?.trueNetProfit || 0) >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatINR(m?.trueNetProfit)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                Overheads {formatINR(m?.operatingOverheads)}
              </p>
            </div>

            <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-white to-emerald-50/70 dark:from-[#111827] dark:to-emerald-950/25 border border-emerald-100 dark:border-emerald-900/50 min-w-0 transition-transform hover:-translate-y-0.5">
              <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
                <span className="truncate font-medium">{t.bankReceived}</span>
                <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-base sm:text-xl font-bold font-mono-num mt-1.5 truncate">
                {formatINR(m?.totalBankReceived)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                Sales {formatINR(m?.totalRevenue)}
              </p>
            </div>

            <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-white to-amber-50/70 dark:from-[#111827] dark:to-amber-950/25 border border-amber-100 dark:border-amber-900/50 min-w-0 transition-transform hover:-translate-y-0.5">
              <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
                <span className="truncate font-medium">{t.pendingPayout}</span>
                <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-base sm:text-xl font-bold font-mono-num mt-1.5 truncate">
                {formatINR(m?.pendingReceivable)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                {m?.unsettledDeliveredCount || 0} unsettled
              </p>
            </div>

            <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-white to-sky-50/70 dark:from-[#111827] dark:to-sky-950/25 border border-sky-100 dark:border-sky-900/50 min-w-0 transition-transform hover:-translate-y-0.5">
              <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
                <span className="truncate font-medium">{t.inventoryValue}</span>
                <span className="w-7 h-7 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Layers className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-base sm:text-xl font-bold font-mono-num mt-1.5 truncate">
                {formatINR(m?.totalInventoryValue)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                {m?.garmentStockUnits || 0} pcs + packing
              </p>
            </div>
          </div>

          {/* Operational 4-column Strip (2x2 on narrow phones, 4-col on sm+) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className="py-2 px-1 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/25 hover:bg-indigo-100/70 dark:hover:bg-indigo-950/40 active:scale-95 transition-all min-w-0"
            >
              <p className="text-lg font-bold font-mono-num text-indigo-600 dark:text-indigo-400">
                {m?.totalDispatchedUnits || 0}
              </p>
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                {t.dispatchedUnits}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className="py-2 px-1 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/40 active:scale-95 transition-all min-w-0"
            >
              <p className="text-lg font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
                {m?.totalDeliveredUnits || 0}
              </p>
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                {t.deliveredUnits}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('returns')}
              className="py-2 px-1 rounded-xl bg-rose-50/60 dark:bg-rose-950/25 hover:bg-rose-100/70 dark:hover:bg-rose-950/40 active:scale-95 transition-all min-w-0"
            >
              <p className="text-lg font-bold font-mono-num text-rose-600 dark:text-rose-400">
                {m?.totalReturnedUnits || 0}
              </p>
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                {t.returnedUnits}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('returns')}
              className="py-2 px-1 rounded-xl bg-amber-50/60 dark:bg-amber-950/25 hover:bg-amber-100/70 dark:hover:bg-amber-950/40 active:scale-95 transition-all min-w-0"
            >
              <p className="text-lg font-bold font-mono-num text-amber-600 dark:text-amber-400">
                {m?.returnQcHoldQty || 0}
              </p>
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                {t.returnQcHold}
              </p>
            </button>
          </div>

          {/* Mobile Quick Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {canEditWorkspace && (
              <>
                <button
                  type="button"
                  onClick={onOpenDispatchStepper}
                  className="min-h-[52px] px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-semibold flex items-center justify-between shadow-md shadow-indigo-600/20 active:scale-[0.98] transition-all"
                >
                  <span className="flex items-center gap-2.5">
                    <PackageCheck className="w-4 h-4" />
                    {t.quickDispatch}
                  </span>
                  <ArrowUpRight className="w-4 h-4 opacity-85" />
                </button>
                <button
                  type="button"
                  onClick={onOpenDailyReturn}
                  className="min-h-[52px] px-4 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/35 dark:to-orange-950/25 border border-amber-200/80 dark:border-amber-800/60 text-amber-950 dark:text-amber-100 text-sm font-semibold flex items-center justify-between active:scale-[0.98] transition-all"
                >
                  <span className="flex items-center gap-2.5">
                    <RotateCcw className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    {t.quickReturn}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-amber-600/70" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleOpenGst}
              className="min-h-[52px] px-4 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/35 dark:to-teal-950/25 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-950 dark:text-emerald-100 text-sm font-semibold flex items-center justify-between active:scale-[0.98] transition-all"
            >
              <span className="flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                {t.gstSummary}
              </span>
              <ArrowUpRight className="w-4 h-4 text-emerald-600/70" />
            </button>
          </div>

          {/* Platform Scorecard & Top Products (2-col on desktop) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">{t.platformScorecard}</h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Dispatched · Return % · Net
                </span>
              </div>
              <div className="space-y-2.5">
                {(overview?.platformPerformance || []).map((pf) => {
                  const pStyle = getPlatformStyle(pf.platform);
                  const barWidth = Math.max(
                    pf.dispatchedUnits > 0 ? 12 : 0,
                    Math.round((pf.dispatchedUnits / maxPlatformUnits) * 100)
                  );
                  return (
                    <div
                      key={pf.platform}
                      className={`p-3 rounded-xl border ${pStyle.softSurface} space-y-2 transition-transform hover:scale-[1.005]`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-xl ${pStyle.tileBg} flex items-center justify-center text-xs font-bold shrink-0 shadow-xs`}
                          >
                            {pStyle.letter}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate">{pf.platform}</p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono-num truncate">
                              {pf.dispatchedUnits} disp · {pf.returnRatePct.toFixed(1)}% ret · Bank{' '}
                              {formatINR(pf.bankReceived)}
                            </p>
                          </div>
                        </div>
                        <p
                          className={`text-sm font-bold font-mono-num shrink-0 ${
                            pf.netProfit >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatINR(pf.netProfit)}
                        </p>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${pStyle.barBg}`}
                          style={{
                            width: `${barWidth}%`,
                            transition: 'width 500ms cubic-bezier(0.16, 1, 0.3, 1)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">{t.topProducts}</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('stock')}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  View Stock
                </button>
              </div>
              {(overview?.productPerformance || []).length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                  {t.noData}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(overview?.productPerformance || []).slice(0, 6).map((prod, idx) => (
                    <div
                      key={prod.productId}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold font-mono-num flex items-center justify-center shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{prod.title}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num truncate">
                            {prod.dispatchedUnits} pcs · {prod.returnRatePct.toFixed(1)}% ret · Rev{' '}
                            {formatINR(prod.totalRevenue)}
                          </p>
                        </div>
                      </div>
                      <p
                        className={`text-sm font-bold font-mono-num shrink-0 ${
                          prod.estimatedProfit >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {formatINR(prod.estimatedProfit)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* GST & Exports Bottom Sheet */}
      <BottomSheet
        open={gstOpen}
        onClose={() => setGstOpen(false)}
        title={t.gstSummary}
        subtitle={gstData?.gstNumber ? `GSTIN: ${gstData.gstNumber}` : 'Monthly tax & CSV exports'}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Tax Month
            </label>
            <input
              type="month"
              value={gstMonth}
              onChange={(e) => {
                setGstMonth(e.target.value);
                loadGst(e.target.value);
              }}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono-num"
            />
          </div>

          {gstLoading ? (
            <p className="text-xs text-slate-500 py-8 text-center">{t.loading}</p>
          ) : gstData ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Taxable Sales</p>
                  <p className="text-base font-bold font-mono-num mt-1">
                    {formatINR(gstData.summary.taxableSales)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Output GST</p>
                  <p className="text-base font-bold font-mono-num mt-1">
                    {formatINR(gstData.summary.outputGst)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50">
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">Input GST (ITC)</p>
                  <p className="text-base font-bold font-mono-num text-emerald-600 dark:text-emerald-400 mt-1">
                    {formatINR(gstData.summary.inputGstItc)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/50">
                  <p className="text-xs text-indigo-700 dark:text-indigo-300">Net GST Payable</p>
                  <p className="text-base font-bold font-mono-num mt-1">
                    {formatINR(gstData.summary.netGstPayable)}
                  </p>
                </div>
              </div>

              {gstData.hsnBreakdown.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-900 text-xs font-semibold">
                    HSN Breakdown · {formatMonthLabel(gstData.month)}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {gstData.hsnBreakdown.map((row) => (
                      <div
                        key={row.hsnCode}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-1.5 text-xs"
                      >
                        <span className="font-mono-num font-medium">
                          HSN {row.hsnCode} ({row.gstPct}%) · {row.units} pcs
                        </span>
                        <span className="font-mono-num text-slate-600 dark:text-slate-300">
                          CGST {formatINR(row.cgst)} + SGST {formatINR(row.sgst)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold mb-2">Download CSV Reports</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['orders', 'products', 'expenses', 'settlements'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleExport(type)}
                      className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1.5 hover:border-indigo-500 capitalize whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>{type} CSV</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </BottomSheet>

      {/* Switch Shop Bottom Sheet */}
      <BottomSheet
        open={workspaceSheetOpen}
        onClose={() => setWorkspaceSheetOpen(false)}
        title={t.switchShop}
        subtitle="Switch between your primary shop and shared partner shops"
      >
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              switchWorkspace(null);
              setWorkspaceSheetOpen(false);
            }}
            className={`w-full p-3.5 rounded-2xl border text-left transition-colors ${
              !activeWorkspaceId
                ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <p className="text-sm font-semibold">My Primary Shop</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Owner · Full Access</p>
          </button>

          {sharedWorkspaces.map((ws) => (
            <button
              key={ws.ownerId}
              type="button"
              onClick={() => {
                switchWorkspace(ws.ownerId);
                setWorkspaceSheetOpen(false);
              }}
              className={`w-full p-3.5 rounded-2xl border text-left transition-colors ${
                activeWorkspaceId === ws.ownerId
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <p className="text-sm font-semibold">
                {ws.businessName || ws.ownerName || ws.email || ws.ownerId}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Role: {ws.role} · {ws.canEdit === false || ws.role === 'viewer' ? 'Read-Only' : 'Can Edit'}
              </p>
            </button>
          ))}
        </div>
      </BottomSheet>
    </div>
  );
}
